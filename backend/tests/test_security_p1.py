"""Pruebas de seguridad P1: SEC-05 a SEC-10."""

import datetime
import hashlib
import hmac
import time
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from app import bcrypt, create_app
from app.database import db
from app.models.persona import Persona
from app.models.cuenta import Cuenta
from app.models.pedido import Pedido
from app.models.enums import RolDeUsuario, EstadoPedido, MetodoDePago, EstadoPago
from app.services import authenticate_user, sync_order_payment_from_mp


def _make_account(db_session, email, telefono, rol=RolDeUsuario.CLIENTE, password="Password123!"):
    persona = Persona(nombre="Test", primer_apellido="P1", fecha_registro=datetime.date.today())
    db_session.add(persona)
    db_session.flush()
    cuenta = Cuenta(
        email=email.lower(),
        telefono=telefono,
        rol=rol,
        persona_id=persona.persona_id,
        activo=True,
    )
    cuenta.set_password(password)
    db_session.add(cuenta)
    db_session.commit()
    token, _ = authenticate_user(email, password)
    return cuenta, {"Authorization": f"Bearer {token}"}


def _sign_mp(secret, data_id, request_id="req-p1-1", ts=None):
    resolved_ts = str(ts if ts is not None else int(time.time()))
    manifest = f"id:{str(data_id).lower()};request-id:{request_id};ts:{resolved_ts};"
    v1 = hmac.new(secret.encode("utf-8"), manifest.encode("utf-8"), hashlib.sha256).hexdigest()
    return {"x-signature": f"ts={resolved_ts},v1={v1}", "x-request-id": request_id}


# ── SEC-05: Registro público seguro sin IDOR de persona_id ni contraseñas débiles ──

def test_sec05_public_register_prevents_persona_idor_role_escalation_and_weak_passwords(client, db_session):
    """Ignora persona_id/rol del payload, exige validación de correo/teléfono/contraseña y normaliza email."""
    victim_persona = Persona(nombre="Admin", primer_apellido="Victima", fecha_registro=datetime.date.today())
    db_session.add(victim_persona)
    db_session.commit()

    # Contraseña débil -> 400
    res_weak = client.post('/api/auth/register', json={
        "nombre": "Carlos",
        "primer_apellido": "Perez",
        "email": "carlos.sec05@azomalli.com",
        "telefono": "9211234567",
        "password": "123",
    })
    assert res_weak.status_code == 400

    # Teléfono inválido -> 400
    res_phone = client.post('/api/auth/register', json={
        "nombre": "Carlos",
        "primer_apellido": "Perez",
        "email": "carlos.sec05@azomalli.com",
        "telefono": "12345",
        "password": "Password123!",
    })
    assert res_phone.status_code == 400

    # Intento de pasar persona_id ajeno y rol ADMINISTRADOR -> se ignoran, crea Persona nueva y rol CLIENTE
    res_ok = client.post('/api/auth/register', json={
        "nombre": "Carlos",
        "primer_apellido": "Perez",
        "email": "Carlos.Sec05@Azomalli.COM",
        "telefono": "9211234567",
        "password": "Password123!",
        "persona_id": victim_persona.persona_id,
        "rol": "ADMINISTRADOR",
    })
    assert res_ok.status_code == 201
    cuenta_data = res_ok.get_json()["cuenta"]
    assert cuenta_data["email"] == "carlos.sec05@azomalli.com"
    assert cuenta_data["rol"] == "CLIENTE"
    assert cuenta_data["persona_id"] != victim_persona.persona_id

    # Duplicado con diferente capitalización -> 400
    res_dup = client.post('/api/auth/register', json={
        "nombre": "Otro",
        "primer_apellido": "Usuario",
        "email": "CARLOS.SEC05@azomalli.com",
        "telefono": "9211234568",
        "password": "Password123!",
    })
    assert res_dup.status_code == 400


# ── SEC-06: Webhook fail-closed, anti-replay y validación estricta de moneda/monto/estado ──

def test_sec06_webhook_fails_closed_without_secret_and_blocks_replay(client, app, db_session):
    """Sin MERCADOPAGO_WEBHOOK_SECRET responde 503; con timestamp vencido responde 401."""
    prev_secret = app.config.get("MERCADOPAGO_WEBHOOK_SECRET")
    prev_token = app.config.get("MERCADOPAGO_ACCESS_TOKEN")
    try:
        app.config["MERCADOPAGO_ACCESS_TOKEN"] = "TEST-token-sec06"
        app.config["MERCADOPAGO_WEBHOOK_SECRET"] = ""

        # Sin secreto configurado -> 503 fail-closed
        res_503 = client.post(
            "/api/payments/mercadopago/webhook?data.id=12345&type=payment",
            json={"type": "payment", "data": {"id": "12345"}},
        )
        assert res_503.status_code == 503

        # Con secreto configurado pero timestamp expirado (10 min atrás) -> 401
        app.config["MERCADOPAGO_WEBHOOK_SECRET"] = "sec06_secret_key"
        expired_headers = _sign_mp("sec06_secret_key", "12345", ts=int(time.time()) - 600)
        res_replay = client.post(
            "/api/payments/mercadopago/webhook?data.id=12345&type=payment",
            json={"type": "payment", "data": {"id": "12345"}},
            headers=expired_headers,
        )
        assert res_replay.status_code == 401
    finally:
        app.config["MERCADOPAGO_WEBHOOK_SECRET"] = prev_secret
        app.config["MERCADOPAGO_ACCESS_TOKEN"] = prev_token


def test_sec06_sync_payment_enforces_currency_amount_method_and_state(db_session):
    """Exige MXN, transaction_amount presente, pago TRANSFERENCIA y bloquea aprobar pedidos CANCELADOS."""
    cuenta, _ = _make_account(db_session, "sec06_sync@azomalli.com", "9216000001")

    ped_mp = Pedido(
        cuenta_id=cuenta.cuenta_id,
        fecha_pedido=datetime.date.today(),
        fecha_entrega=datetime.date.today() + datetime.timedelta(days=1),
        lugar_entrega="Panadería",
        estado=EstadoPedido.PENDIENTE,
        pago=MetodoDePago.TRANSFERENCIA,
        estado_pago=EstadoPago.PENDIENTE,
        monto_total=100.00,
    )
    ped_cash = Pedido(
        cuenta_id=cuenta.cuenta_id,
        fecha_pedido=datetime.date.today(),
        fecha_entrega=datetime.date.today() + datetime.timedelta(days=1),
        lugar_entrega="Panadería",
        estado=EstadoPedido.PENDIENTE,
        pago=MetodoDePago.EFECTIVO,
        estado_pago=EstadoPago.NO_APLICA,
        monto_total=100.00,
    )
    ped_cancelled = Pedido(
        cuenta_id=cuenta.cuenta_id,
        fecha_pedido=datetime.date.today(),
        fecha_entrega=datetime.date.today() + datetime.timedelta(days=1),
        lugar_entrega="Panadería",
        estado=EstadoPedido.CANCELADO,
        pago=MetodoDePago.TRANSFERENCIA,
        estado_pago=EstadoPago.PENDIENTE,
        monto_total=100.00,
    )
    db_session.add_all([ped_mp, ped_cash, ped_cancelled])
    db_session.commit()

    # Falta transaction_amount -> ValueError
    try:
        sync_order_payment_from_mp({
            "id": "p1", "status": "approved", "external_reference": str(ped_mp.pedido_id), "currency_id": "MXN"
        })
        assert False, "Debió fallar sin transaction_amount"
    except ValueError as exc:
        assert "monto" in str(exc).lower()

    # Moneda distinta a MXN -> ValueError
    try:
        sync_order_payment_from_mp({
            "id": "p2", "status": "approved", "external_reference": str(ped_mp.pedido_id),
            "transaction_amount": 100.00, "currency_id": "USD"
        })
        assert False, "Debió fallar con currency_id=USD"
    except ValueError as exc:
        assert "mxn" in str(exc).lower()

    # Pedido en EFECTIVO -> ValueError
    try:
        sync_order_payment_from_mp({
            "id": "p3", "status": "approved", "external_reference": str(ped_cash.pedido_id),
            "transaction_amount": 100.00, "currency_id": "MXN"
        })
        assert False, "Debió fallar en pedido EFECTIVO"
    except ValueError as exc:
        assert "en línea" in str(exc).lower()

    # Pedido CANCELADO con status approved -> ValueError
    try:
        sync_order_payment_from_mp({
            "id": "p4", "status": "approved", "external_reference": str(ped_cancelled.pedido_id),
            "transaction_amount": 100.00, "currency_id": "MXN"
        })
        assert False, "Debió fallar en pedido CANCELADO"
    except ValueError as exc:
        assert "cancelado" in str(exc).lower()

    # Pedido CANCELADO sí permite sincronizar REEMBOLSADO
    refunded = sync_order_payment_from_mp({
        "id": "p5", "status": "refunded", "external_reference": str(ped_cancelled.pedido_id),
        "transaction_amount": 100.00, "currency_id": "MXN"
    })
    assert refunded["estado_pago"] == "REEMBOLSADO"


# ── SEC-07: Política CORS restringida ──────────────────────────────────────────

def test_sec07_cors_allows_configured_origin_and_blocks_unknown(client):
    """Solo los orígenes en CORS_ALLOWED_ORIGINS reciben Access-Control-Allow-Origin."""
    res_allowed = client.get('/api/products', headers={"Origin": "http://localhost:3000"})
    assert res_allowed.status_code == 200
    assert res_allowed.headers.get("Access-Control-Allow-Origin") == "http://localhost:3000"

    res_blocked = client.get('/api/products', headers={"Origin": "https://attacker.example"})
    assert res_blocked.status_code == 200
    assert res_blocked.headers.get("Access-Control-Allow-Origin") is None


# ── SEC-08: Autorización en BD (rol/activo) y revocación inmediata vía token_version ──

def test_sec08_role_demotion_deactivation_and_password_change_revoke_tokens(client, db_session):
    """Verifica revocación inmediata al degradar rol, desactivar cuenta o cambiar contraseña."""
    c_admin, h_admin = _make_account(db_session, "sec08_adm@azomalli.com", "9218000001", RolDeUsuario.ADMINISTRADOR)
    c_cli, h_cli = _make_account(db_session, "sec08_cli@azomalli.com", "9218000002", RolDeUsuario.CLIENTE)

    # 1. Admin inicialmente puede consultar dashboard
    assert client.get('/api/admin/dashboard', headers=h_admin).status_code == 200

    # 2. Degradar rol de admin a CLIENTE en BD -> su JWT previo (con claim rol=ADMINISTRADOR) recibe 403
    c_admin.rol = RolDeUsuario.CLIENTE
    db_session.commit()
    assert client.get('/api/admin/dashboard', headers=h_admin).status_code == 403

    # Restaurar admin para probar gestión de cliente
    c_admin.rol = RolDeUsuario.ADMINISTRADOR
    db_session.commit()

    # 3. Cliente desactivado pierde acceso a /api/orders (403); al reactivar, su JWT viejo sigue revocado (401)
    assert client.get('/api/orders', headers=h_cli).status_code == 200
    assert client.post(f'/api/clients/{c_cli.cuenta_id}/deactivate', headers=h_admin).status_code == 200
    assert client.get('/api/orders', headers=h_cli).status_code == 403

    assert client.post(f'/api/clients/{c_cli.cuenta_id}/activate', headers=h_admin).status_code == 200
    assert client.get('/api/orders', headers=h_cli).status_code == 401

    # 4. Nuevo login funciona; cambiar contraseña del cliente revoca ese nuevo JWT (401)
    new_tok, _ = authenticate_user("sec08_cli@azomalli.com", "Password123!")
    h_cli_new = {"Authorization": f"Bearer {new_tok}"}
    assert client.get('/api/orders', headers=h_cli_new).status_code == 200

    res_pwd = client.put(
        f'/api/clients/{c_cli.cuenta_id}',
        json={"password": "NuevaPassword2026!"},
        headers=h_admin,
    )
    assert res_pwd.status_code == 200
    assert client.get('/api/orders', headers=h_cli_new).status_code == 401


# ── SEC-09: Rate Limiting (429) y mitigación de timing side-channel en login ──

def test_sec09_rate_limit_blocks_brute_force_on_login():
    """Al superar 5 intentos/minuto en /api/auth/login retorna 429 Too Many Requests."""
    from sqlalchemy.pool import StaticPool

    rl_app = create_app({
        "TESTING": True,
        "SECRET_KEY": "test-rl-secret-key-32bytes-secure-key-1!",
        "JWT_SECRET_KEY": "test-rl-jwt-key-32bytes-secure-key-2!",
        "SQLALCHEMY_DATABASE_URI": "sqlite:///:memory:",
        "SQLALCHEMY_ENGINE_OPTIONS": {
            "connect_args": {"check_same_thread": False},
            "poolclass": StaticPool,
        },
        "RATELIMIT_ENABLED": True,
        "RATELIMIT_STORAGE_URI": "memory://",
    })
    with rl_app.app_context():
        db.create_all()
        rl_client = rl_app.test_client()
        statuses = []
        for _ in range(6):
            res = rl_client.post(
                '/api/auth/login',
                json={"email": "bruteforce@azomalli.com", "password": "WrongPassword1"},
                environ_base={"REMOTE_ADDR": "10.99.99.99"},
            )
            statuses.append(res.status_code)
        assert statuses[:5] == [401, 401, 401, 401, 401]
        assert statuses[5] == 429
        assert "demasiadas solicitudes" in res.get_json()["error"].lower()


def test_sec09_login_executes_bcrypt_even_for_nonexistent_email(db_session):
    """Mitigación de timing side-channel: ejecuta bcrypt.check_password_hash incluso si el email no existe."""
    with patch.object(bcrypt, "check_password_hash", wraps=bcrypt.check_password_hash) as spy_bcrypt:
        token, cuenta = authenticate_user("correo_que_no_existe_sec09@azomalli.com", "CualquierClave123")
    assert token is None
    assert cuenta is None
    assert spy_bcrypt.call_count == 1
