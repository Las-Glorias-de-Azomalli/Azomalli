"""Pruebas unitarias del servicio desacoplado de Mercado Pago (Checkout Pro)."""

import hashlib
import hmac
import time
from types import SimpleNamespace
from unittest.mock import MagicMock, patch
import pytest

from app import mercadopago_service
from app.models.enums import EstadoPago


def _mock_response(status_code=200, json_data=None):
    resp = MagicMock()
    resp.status_code = status_code
    if json_data is not None:
        resp.json.return_value = json_data
    else:
        resp.json.side_effect = ValueError("No JSON")
    return resp


def _sample_pedido():
    return {
        "pedido_id": 42,
        "codigo_pedido": "AG-0042",
        "monto_total": 176.00,
        "detalles": [
            {
                "detalle_pedido_id": 1,
                "producto_id": 10,
                "producto_nombre": "Conchas",
                "cantidad": 4,
                "precio_unitario": 25.00,
            },
            {
                "detalle_pedido_id": 2,
                "producto_id": 11,
                "producto_nombre": "Roles de canela",
                "cantidad": 2,
                "precio_unitario": 38.00,
            },
        ],
    }


def test_is_mercadopago_configured(app):
    """Detecta configuración válida e ignora vacíos o placeholders."""
    with app.app_context():
        prev = app.config.get("MERCADOPAGO_ACCESS_TOKEN")
        try:
            app.config["MERCADOPAGO_ACCESS_TOKEN"] = ""
            assert mercadopago_service.is_mercadopago_configured() is False

            app.config["MERCADOPAGO_ACCESS_TOKEN"] = "tu_access_token"
            assert mercadopago_service.is_mercadopago_configured() is False

            app.config["MERCADOPAGO_ACCESS_TOKEN"] = "TEST-1234567890-token"
            assert mercadopago_service.is_mercadopago_configured() is True
        finally:
            app.config["MERCADOPAGO_ACCESS_TOKEN"] = prev


def test_build_preference_payload_http_vs_https(app):
    """Verifica armado de items, external_reference, back_urls, auto_return, notification_url y exclusiones."""
    pedido = _sample_pedido()

    # Caso 1: Entorno local HTTP sin backend público -> omite auto_return y notification_url
    payload_http = mercadopago_service.build_preference_payload(
        pedido,
        config={
            "frontend_url": "http://localhost:3000/",
            "backend_public_url": "",
            "excluded_payment_types": ["ticket"],
        },
    )
    assert payload_http["external_reference"] == "42"
    assert len(payload_http["items"]) == 2
    assert payload_http["items"][0] == {
        "id": "10",
        "title": "Conchas",
        "quantity": 4,
        "unit_price": 25.0,
        "currency_id": "MXN",
    }
    assert payload_http["back_urls"] == {
        "success": "http://localhost:3000/pedidos/42?mp_return=success",
        "pending": "http://localhost:3000/pedidos/42?mp_return=pending",
        "failure": "http://localhost:3000/pedidos/42?mp_return=failure",
    }
    assert "auto_return" not in payload_http
    assert "notification_url" not in payload_http
    assert payload_http["payment_methods"] == {
        "excluded_payment_types": [{"id": "ticket"}]
    }

    # Caso 2: Producción/túnel HTTPS -> incluye auto_return y notification_url
    payload_https = mercadopago_service.build_preference_payload(
        pedido,
        config={
            "frontend_url": "https://azomalli.mx/",
            "backend_public_url": "https://api.azomalli.mx/",
            "excluded_payment_types": ["ticket", "atm"],
        },
    )
    assert payload_https["auto_return"] == "approved"
    assert payload_https["notification_url"] == "https://api.azomalli.mx/api/payments/mercadopago/webhook"
    assert payload_https["payment_methods"] == {
        "excluded_payment_types": [{"id": "ticket"}, {"id": "atm"}]
    }


def test_create_checkout_preference_sandbox_vs_prod_url(app):
    """Selecciona sandbox_init_point cuando el token inicia con TEST- e init_point en producción."""
    pedido = _sample_pedido()
    mp_response_data = {
        "id": "pref-999",
        "init_point": "https://www.mercadopago.com.mx/checkout/v1/redirect?pref_id=pref-999",
        "sandbox_init_point": "https://sandbox.mercadopago.com.mx/checkout/v1/redirect?pref_id=pref-999",
    }

    with app.app_context():
        prev_token = app.config.get("MERCADOPAGO_ACCESS_TOKEN")
        try:
            # Token TEST- -> sandbox_init_point
            app.config["MERCADOPAGO_ACCESS_TOKEN"] = "TEST-abc-123"
            fake_requests = SimpleNamespace(
                post=MagicMock(return_value=_mock_response(201, mp_response_data))
            )
            with patch("app.mercadopago_service.requests", fake_requests):
                res_sandbox = mercadopago_service.create_checkout_preference(pedido)

            assert res_sandbox["preference_id"] == "pref-999"
            assert res_sandbox["checkout_url"] == mp_response_data["sandbox_init_point"]
            assert res_sandbox["is_sandbox"] is True

            # Token APP_USR- -> init_point
            app.config["MERCADOPAGO_ACCESS_TOKEN"] = "APP_USR-xyz-789"
            fake_requests_prod = SimpleNamespace(
                post=MagicMock(return_value=_mock_response(201, mp_response_data))
            )
            with patch("app.mercadopago_service.requests", fake_requests_prod):
                res_prod = mercadopago_service.create_checkout_preference(pedido)

            assert res_prod["preference_id"] == "pref-999"
            assert res_prod["checkout_url"] == mp_response_data["init_point"]
            assert res_prod["is_sandbox"] is False
        finally:
            app.config["MERCADOPAGO_ACCESS_TOKEN"] = prev_token


def test_create_checkout_preference_errors(app):
    """Lanza excepciones claras cuando MP no está configurado, responde HTTP 400/500 o da timeout."""
    pedido = _sample_pedido()

    with app.app_context():
        prev_token = app.config.get("MERCADOPAGO_ACCESS_TOKEN")
        try:
            # Sin configurar
            app.config["MERCADOPAGO_ACCESS_TOKEN"] = ""
            with pytest.raises(mercadopago_service.MercadoPagoNotConfiguredError):
                mercadopago_service.create_checkout_preference(pedido)

            # Error HTTP 400 desde Mercado Pago
            app.config["MERCADOPAGO_ACCESS_TOKEN"] = "TEST-abc-123"
            err_resp = _mock_response(
                400,
                {"message": "invalid_back_urls", "cause": [{"description": "back_url invalid"}]},
            )
            with patch("app.mercadopago_service.requests", SimpleNamespace(post=MagicMock(return_value=err_resp))):
                with pytest.raises(mercadopago_service.MercadoPagoAPIError) as exc_info:
                    mercadopago_service.create_checkout_preference(pedido)
            assert "400" in str(exc_info.value)

            # Timeout
            with patch(
                "app.mercadopago_service.requests",
                SimpleNamespace(post=MagicMock(side_effect=TimeoutError("timeout"))),
            ):
                with pytest.raises(mercadopago_service.MercadoPagoAPIError) as exc_timeout:
                    mercadopago_service.create_checkout_preference(pedido)
            assert "tiempo de espera" in str(exc_timeout.value).lower()
        finally:
            app.config["MERCADOPAGO_ACCESS_TOKEN"] = prev_token


def test_get_payment_by_id_success_and_errors(app):
    """Consulta real de pago por ID y manejo de errores."""
    with app.app_context():
        prev_token = app.config.get("MERCADOPAGO_ACCESS_TOKEN")
        try:
            app.config["MERCADOPAGO_ACCESS_TOKEN"] = "TEST-abc-123"
            payment_json = {
                "id": 1312345678,
                "status": "approved",
                "external_reference": "42",
                "transaction_amount": 176.0,
            }
            fake_requests = SimpleNamespace(
                get=MagicMock(return_value=_mock_response(200, payment_json))
            )
            with patch("app.mercadopago_service.requests", fake_requests):
                data = mercadopago_service.get_payment_by_id("1312345678")
            assert data == payment_json

            # ID inválido con caracteres no permitidos
            with pytest.raises(ValueError):
                mercadopago_service.get_payment_by_id("../invalid")

            # Error HTTP 404
            fake_404 = SimpleNamespace(
                get=MagicMock(return_value=_mock_response(404, {"message": "Payment not found"}))
            )
            with patch("app.mercadopago_service.requests", fake_404):
                with pytest.raises(mercadopago_service.MercadoPagoAPIError) as exc_404:
                    mercadopago_service.get_payment_by_id("999999999")
            assert exc_404.value.status_code == 404
        finally:
            app.config["MERCADOPAGO_ACCESS_TOKEN"] = prev_token


def test_verify_webhook_signature():
    """Valida firma HMAC-SHA256 oficial de Mercado Pago (válida, inválida, ausente, anti-replay)."""
    secret = "mi_secreto_webhook_mp_123"
    data_id = "1312345678"
    request_id = "req-uuid-0001"
    now_ts = int(time.time())
    ts = str(now_ts)

    manifest = f"id:{data_id};request-id:{request_id};ts:{ts};"
    valid_v1 = hmac.new(
        secret.encode("utf-8"),
        manifest.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    valid_header = f"ts={ts},v1={valid_v1}"

    assert mercadopago_service.verify_webhook_signature(
        valid_header, request_id, data_id, secret=secret, now=now_ts
    ) is True

    # Timestamp expirado (> 300s) -> False (anti-replay SEC-06)
    old_ts = str(now_ts - 600)
    old_manifest = f"id:{data_id};request-id:{request_id};ts:{old_ts};"
    old_v1 = hmac.new(secret.encode("utf-8"), old_manifest.encode("utf-8"), hashlib.sha256).hexdigest()
    assert mercadopago_service.verify_webhook_signature(
        f"ts={old_ts},v1={old_v1}", request_id, data_id, secret=secret, now=now_ts
    ) is False

    # Falta x-request-id o data_id -> False
    assert mercadopago_service.verify_webhook_signature(
        valid_header, "", data_id, secret=secret, now=now_ts
    ) is False
    assert mercadopago_service.verify_webhook_signature(
        valid_header, request_id, "", secret=secret, now=now_ts
    ) is False

    # Firma alterada -> False
    assert mercadopago_service.verify_webhook_signature(
        f"ts={ts},v1={'0' * 64}", request_id, data_id, secret=secret, now=now_ts
    ) is False

    # Header ausente o malformado -> False
    assert mercadopago_service.verify_webhook_signature("", request_id, data_id, secret=secret, now=now_ts) is False
    assert mercadopago_service.verify_webhook_signature("ts=12345", request_id, data_id, secret=secret, now=now_ts) is False

    # Secreto ausente -> False
    assert mercadopago_service.verify_webhook_signature(valid_header, request_id, data_id, secret="", now=now_ts) is False


def test_map_mp_status_to_estado_pago():
    """Mapea todos los estados documentados de Mercado Pago hacia EstadoPago."""
    assert mercadopago_service.map_mp_status_to_estado_pago("approved") == EstadoPago.APROBADO
    assert mercadopago_service.map_mp_status_to_estado_pago("pending") == EstadoPago.PENDIENTE
    assert mercadopago_service.map_mp_status_to_estado_pago("in_process") == EstadoPago.PENDIENTE
    assert mercadopago_service.map_mp_status_to_estado_pago("authorized") == EstadoPago.PENDIENTE
    assert mercadopago_service.map_mp_status_to_estado_pago("rejected") == EstadoPago.RECHAZADO
    assert mercadopago_service.map_mp_status_to_estado_pago("cancelled") == EstadoPago.RECHAZADO
    assert mercadopago_service.map_mp_status_to_estado_pago("refunded") == EstadoPago.REEMBOLSADO
    assert mercadopago_service.map_mp_status_to_estado_pago("charged_back") == EstadoPago.REEMBOLSADO
    assert mercadopago_service.map_mp_status_to_estado_pago("desconocido") == EstadoPago.PENDIENTE
