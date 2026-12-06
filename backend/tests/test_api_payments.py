"""Pruebas de integración de los endpoints /api/payments/mercadopago/*."""

import datetime
import hashlib
import hmac
import time
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from app.models.persona import Persona
from app.models.cuenta import Cuenta
from app.models.producto import Producto
from app.models.pedido import Pedido
from app.models.detalle_pedido import DetallePedido
from app.models.enums import (
    CategoriaProducto,
    RolDeUsuario,
    EstadoPedido,
    MetodoDePago,
    EstadoPago,
)
from app.services import authenticate_user


def _mock_response(status_code=200, json_data=None):
    resp = MagicMock()
    resp.status_code = status_code
    resp.json.return_value = json_data if json_data is not None else {}
    return resp


def _create_user(db_session, email, telefono, rol=RolDeUsuario.CLIENTE, nombre="Cliente"):
    persona = Persona(nombre=nombre, primer_apellido="MP", fecha_registro=datetime.date.today())
    db_session.add(persona)
    db_session.flush()

    cuenta = Cuenta(
        email=email,
        telefono=telefono,
        rol=rol,
        persona_id=persona.persona_id,
    )
    cuenta.set_password("Pass123!")
    db_session.add(cuenta)
    db_session.commit()

    token, _ = authenticate_user(email, "Pass123!")
    return cuenta, {"Authorization": f"Bearer {token}"}


def _create_order_record(
    db_session,
    cuenta_id,
    pago=MetodoDePago.TRANSFERENCIA,
    estado=EstadoPedido.PENDIENTE,
    estado_pago=EstadoPago.PENDIENTE,
    monto_total=120.00,
):
    prod = Producto(
        nombre="Concha Vainilla",
        descripcion="Pan dulce artesanal",
        precio_unitario=30.00,
        es_personalizable=False,
        activo=True,
        categoria=CategoriaProducto.DULCE,
        es_temporada=False,
    )
    db_session.add(prod)
    db_session.flush()

    pedido = Pedido(
        cuenta_id=cuenta_id,
        fecha_pedido=datetime.date.today(),
        fecha_entrega=datetime.date.today() + datetime.timedelta(days=2),
        lugar_entrega="Panadería · recogida sin costo",
        estado=estado,
        pago=pago,
        estado_pago=estado_pago,
        monto_total=monto_total,
    )
    db_session.add(pedido)
    db_session.flush()

    detalle = DetallePedido(
        Pedido_pedido_id=pedido.pedido_id,
        Producto_producto_id=prod.producto_id,
        cantidad=4,
        precio_unitario=30.00,
    )
    db_session.add(detalle)
    db_session.commit()
    return pedido


def _build_signature_headers(secret, data_id, request_id="req-mp-123", ts=None):
    resolved_ts = str(ts if ts is not None else int(time.time()))
    manifest = f"id:{str(data_id).lower()};request-id:{request_id};ts:{resolved_ts};"
    v1 = hmac.new(secret.encode("utf-8"), manifest.encode("utf-8"), hashlib.sha256).hexdigest()
    return {
        "x-signature": f"ts={resolved_ts},v1={v1}",
        "x-request-id": request_id,
    }


def test_preference_validation_auth_and_503(client, app, db_session):
    """Verifica 401 sin JWT, 403 pedido ajeno, 400 efectivo/aprobado/cancelado, y 503 sin config."""
    c1, h1 = _create_user(db_session, "mp_pref_u1@azomalli.com", "9217000001")
    _, h2 = _create_user(db_session, "mp_pref_u2@azomalli.com", "9217000002")

    ped_mp = _create_order_record(db_session, c1.cuenta_id)
    ped_cash = _create_order_record(
        db_session, c1.cuenta_id, pago=MetodoDePago.EFECTIVO, estado_pago=EstadoPago.NO_APLICA
    )
    ped_paid = _create_order_record(
        db_session, c1.cuenta_id, estado_pago=EstadoPago.APROBADO
    )
    ped_cancelled = _create_order_record(
        db_session, c1.cuenta_id, estado=EstadoPedido.CANCELADO
    )

    # 401 sin JWT
    res_unauth = client.post("/api/payments/mercadopago/preference", json={"pedido_id": ped_mp.pedido_id})
    assert res_unauth.status_code == 401

    # 403 otro usuario
    res_other = client.post(
        "/api/payments/mercadopago/preference",
        json={"pedido_id": ped_mp.pedido_id},
        headers=h2,
    )
    assert res_other.status_code == 403

    # 400 pedido en EFECTIVO
    res_cash = client.post(
        "/api/payments/mercadopago/preference",
        json={"pedido_id": ped_cash.pedido_id},
        headers=h1,
    )
    assert res_cash.status_code == 400

    # 400 pedido ya APROBADO
    res_paid = client.post(
        "/api/payments/mercadopago/preference",
        json={"pedido_id": ped_paid.pedido_id},
        headers=h1,
    )
    assert res_paid.status_code == 400

    # 400 pedido CANCELADO
    res_cancelled = client.post(
        "/api/payments/mercadopago/preference",
        json={"pedido_id": ped_cancelled.pedido_id},
        headers=h1,
    )
    assert res_cancelled.status_code == 400

    # 503 cuando MP no está configurado (sin simular URLs)
    res_503 = client.post(
        "/api/payments/mercadopago/preference",
        json={"pedido_id": ped_mp.pedido_id},
        headers=h1,
    )
    assert res_503.status_code == 503
    assert "configurado" in res_503.get_json()["error"].lower()


def test_preference_success_saves_mp_preference_id(client, app, db_session):
    """Crea la preferencia llamando a la API de MP, guarda mp_preference_id y retorna checkout_url."""
    c1, h1 = _create_user(db_session, "mp_pref_ok@azomalli.com", "9217000010")
    ped = _create_order_record(db_session, c1.cuenta_id)

    prev_token = app.config.get("MERCADOPAGO_ACCESS_TOKEN")
    try:
        app.config["MERCADOPAGO_ACCESS_TOKEN"] = "TEST-sandbox-token-123"
        mp_resp = _mock_response(
            201,
            {
                "id": "PREF-AZO-001",
                "init_point": "https://www.mercadopago.com.mx/checkout/v1/redirect?pref_id=PREF-AZO-001",
                "sandbox_init_point": "https://sandbox.mercadopago.com.mx/checkout/v1/redirect?pref_id=PREF-AZO-001",
            },
        )
        fake_requests = SimpleNamespace(post=MagicMock(return_value=mp_resp))

        with patch("app.mercadopago_service.requests", fake_requests):
            res = client.post(
                "/api/payments/mercadopago/preference",
                json={"pedido_id": ped.pedido_id},
                headers=h1,
            )

        assert res.status_code == 200
        body = res.get_json()
        assert body["success"] is True
        assert body["preference_id"] == "PREF-AZO-001"
        assert body["checkout_url"] == (
            "https://sandbox.mercadopago.com.mx/checkout/v1/redirect?pref_id=PREF-AZO-001"
        )

        # Verificar que mp_preference_id quedó persistido en BD
        res_order = client.get(f"/api/orders/{ped.pedido_id}", headers=h1)
        assert res_order.status_code == 200
        assert res_order.get_json()["pedido"]["mp_preference_id"] == "PREF-AZO-001"
    finally:
        app.config["MERCADOPAGO_ACCESS_TOKEN"] = prev_token


def test_webhook_signature_update_and_idempotency(client, app, db_session):
    """Verifica rechazo 401 con firma inválida, actualización a APROBADO e idempotencia ante reenvíos."""
    c1, h1 = _create_user(db_session, "mp_wh@azomalli.com", "9217000020")
    ped = _create_order_record(db_session, c1.cuenta_id, monto_total=120.00)

    prev_token = app.config.get("MERCADOPAGO_ACCESS_TOKEN")
    prev_secret = app.config.get("MERCADOPAGO_WEBHOOK_SECRET")
    try:
        app.config["MERCADOPAGO_ACCESS_TOKEN"] = "TEST-sandbox-token-123"
        app.config["MERCADOPAGO_WEBHOOK_SECRET"] = "wh_secret_azomalli_2026"

        # 1. Firma inválida -> 401
        res_bad_sig = client.post(
            "/api/payments/mercadopago/webhook",
            json={"type": "payment", "data": {"id": "777000111"}},
            headers={"x-signature": "ts=1700000000,v1=invalid", "x-request-id": "req-1"},
        )
        assert res_bad_sig.status_code == 401

        # 2. Evento no-payment con firma válida -> 200 ignored
        hdr_other = _build_signature_headers("wh_secret_azomalli_2026", "55555")
        res_other = client.post(
            "/api/payments/mercadopago/webhook?data.id=55555&type=merchant_order",
            json={"type": "merchant_order", "data": {"id": "55555"}},
            headers=hdr_other,
        )
        assert res_other.status_code == 200
        assert res_other.get_json()["ignored"] is True

        # 3. Webhook payment con firma válida -> consulta pago real y actualiza a APROBADO
        payment_id = "777000111"
        hdr_valid = _build_signature_headers("wh_secret_azomalli_2026", payment_id)
        mp_payment_resp = _mock_response(
            200,
            {
                "id": payment_id,
                "status": "approved",
                "external_reference": str(ped.pedido_id),
                "transaction_amount": 120.00,
                "currency_id": "MXN",
                "date_approved": "2026-12-03T18:00:00Z",
            },
        )
        fake_requests = SimpleNamespace(get=MagicMock(return_value=mp_payment_resp))

        with patch("app.mercadopago_service.requests", fake_requests):
            res_ok = client.post(
                f"/api/payments/mercadopago/webhook?data.id={payment_id}&type=payment",
                json={"type": "payment", "data": {"id": payment_id}},
                headers=hdr_valid,
            )

        assert res_ok.status_code == 200
        assert res_ok.get_json()["estado_pago"] == "APROBADO"

        order_after_1 = client.get(f"/api/orders/{ped.pedido_id}", headers=h1).get_json()["pedido"]
        assert order_after_1["estado_pago"] == "APROBADO"
        assert order_after_1["mp_payment_id"] == payment_id
        assert order_after_1["mp_payment_status"] == "approved"
        first_fecha_pago = order_after_1["fecha_pago"]
        assert first_fecha_pago is not None

        # 4. Webhook repetido (idempotencia) -> no sobrescribe fecha_pago
        mp_payment_resp_2 = _mock_response(
            200,
            {
                "id": payment_id,
                "status": "approved",
                "external_reference": str(ped.pedido_id),
                "transaction_amount": 120.00,
                "currency_id": "MXN",
                "date_approved": "2026-12-04T20:00:00Z",
            },
        )
        with patch(
            "app.mercadopago_service.requests",
            SimpleNamespace(get=MagicMock(return_value=mp_payment_resp_2)),
        ):
            res_dup = client.post(
                f"/api/payments/mercadopago/webhook?data.id={payment_id}&type=payment",
                json={"type": "payment", "data": {"id": payment_id}},
                headers=hdr_valid,
            )
        assert res_dup.status_code == 200
        order_after_2 = client.get(f"/api/orders/{ped.pedido_id}", headers=h1).get_json()["pedido"]
        assert order_after_2["fecha_pago"] == first_fecha_pago
    finally:
        app.config["MERCADOPAGO_ACCESS_TOKEN"] = prev_token
        app.config["MERCADOPAGO_WEBHOOK_SECRET"] = prev_secret


def test_confirm_payment_syncs_and_validates_reference(client, app, db_session):
    """Verifica POST /api/payments/mercadopago/confirm consultando API real y validando external_reference."""
    c1, h1 = _create_user(db_session, "mp_confirm@azomalli.com", "9217000030")
    ped = _create_order_record(db_session, c1.cuenta_id, monto_total=120.00)

    prev_token = app.config.get("MERCADOPAGO_ACCESS_TOKEN")
    try:
        app.config["MERCADOPAGO_ACCESS_TOKEN"] = "TEST-sandbox-token-123"

        # 1. external_reference de otro pedido -> 400
        wrong_ref_resp = _mock_response(
            200,
            {
                "id": "8880001",
                "status": "approved",
                "external_reference": "999999",
                "transaction_amount": 120.00,
                "currency_id": "MXN",
            },
        )
        with patch(
            "app.mercadopago_service.requests",
            SimpleNamespace(get=MagicMock(return_value=wrong_ref_resp)),
        ):
            res_mismatch = client.post(
                "/api/payments/mercadopago/confirm",
                json={"pedido_id": ped.pedido_id, "payment_id": "8880001"},
                headers=h1,
            )
        assert res_mismatch.status_code == 400
        assert "no corresponde" in res_mismatch.get_json()["error"].lower()

        # 2. Pago rechazado -> sincroniza a RECHAZADO
        rejected_resp = _mock_response(
            200,
            {
                "id": "8880002",
                "status": "rejected",
                "external_reference": str(ped.pedido_id),
                "transaction_amount": 120.00,
                "currency_id": "MXN",
            },
        )
        with patch(
            "app.mercadopago_service.requests",
            SimpleNamespace(get=MagicMock(return_value=rejected_resp)),
        ):
            res_rej = client.post(
                "/api/payments/mercadopago/confirm",
                json={"pedido_id": ped.pedido_id, "payment_id": "8880002"},
                headers=h1,
            )
        assert res_rej.status_code == 200
        assert res_rej.get_json()["pedido"]["estado_pago"] == "RECHAZADO"

        # 3. Reintento aprobado -> sincroniza a APROBADO
        approved_resp = _mock_response(
            200,
            {
                "id": "8880003",
                "status": "approved",
                "external_reference": str(ped.pedido_id),
                "transaction_amount": 120.00,
                "currency_id": "MXN",
            },
        )
        with patch(
            "app.mercadopago_service.requests",
            SimpleNamespace(get=MagicMock(return_value=approved_resp)),
        ):
            res_ok = client.post(
                "/api/payments/mercadopago/confirm",
                json={"pedido_id": ped.pedido_id, "payment_id": "8880003"},
                headers=h1,
            )
        assert res_ok.status_code == 200
        pedido_ok = res_ok.get_json()["pedido"]
        assert pedido_ok["estado_pago"] == "APROBADO"
        assert pedido_ok["mp_payment_id"] == "8880003"
        assert pedido_ok["fecha_pago"] is not None
    finally:
        app.config["MERCADOPAGO_ACCESS_TOKEN"] = prev_token


def test_create_mp_preference_blocks_overdue_order(client, app, db_session):
    """Verifica que POST /api/payments/mercadopago/preference bloquee con 409 un pedido con fecha vencida."""
    from app.time_utils import get_business_today

    c1, h1 = _create_user(
        db_session, "cli_mp_overdue@azomalli.com", "9218000011", RolDeUsuario.CLIENTE
    )
    _, h_admin = _create_user(
        db_session, "admin_mp_overdue@azomalli.com", "9218000099", RolDeUsuario.ADMINISTRADOR
    )
    hoy = get_business_today()
    ped = Pedido(
        cuenta_id=c1.cuenta_id,
        fecha_pedido=hoy - datetime.timedelta(days=4),
        fecha_entrega=hoy - datetime.timedelta(days=1),
        lugar_entrega="Panadería",
        estado=EstadoPedido.PENDIENTE,
        pago=MetodoDePago.TRANSFERENCIA,
        estado_pago=EstadoPago.PENDIENTE,
        monto_total=150.00,
    )
    db_session.add(ped)
    db_session.commit()

    prev_token = app.config.get("MERCADOPAGO_ACCESS_TOKEN")
    try:
        app.config["MERCADOPAGO_ACCESS_TOKEN"] = "TEST-token-overdue"

        # 1. Vencido -> 409 Conflict
        res_blocked = client.post(
            "/api/payments/mercadopago/preference",
            json={"pedido_id": ped.pedido_id},
            headers=h1,
        )
        assert res_blocked.status_code == 409
        assert "venció" in res_blocked.get_json()["error"].lower()

        # 2. Tras reprogramar a fecha futura -> vuelve a permitir crear preferencia
        res_resch = client.patch(
            f"/api/orders/{ped.pedido_id}/reschedule",
            json={"fecha_entrega": (hoy + datetime.timedelta(days=2)).isoformat()},
            headers=h_admin,
        )
        assert res_resch.status_code == 200

        fake_pref = _mock_response(
            201,
            {
                "id": "PREF-RESCH-1",
                "init_point": "https://www.mercadopago.com.mx/checkout/v1/redirect?pref_id=PREF-RESCH-1",
                "sandbox_init_point": "https://sandbox.mercadopago.com.mx/checkout/v1/redirect?pref_id=PREF-RESCH-1",
            },
        )
        with patch(
            "app.mercadopago_service.requests",
            SimpleNamespace(post=MagicMock(return_value=fake_pref)),
        ):
            res_ok = client.post(
                "/api/payments/mercadopago/preference",
                json={"pedido_id": ped.pedido_id},
                headers=h1,
            )
        assert res_ok.status_code == 200
        assert res_ok.get_json()["preference_id"] == "PREF-RESCH-1"
    finally:
        app.config["MERCADOPAGO_ACCESS_TOKEN"] = prev_token
