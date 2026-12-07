"""Pruebas unitarias del servicio de notificaciones por WhatsApp (Meta Cloud API)."""

import datetime
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from app import whatsapp_service


def _mock_response(status_code=200, json_data=None):
    resp = MagicMock()
    resp.status_code = status_code
    if json_data is not None:
        resp.json.return_value = json_data
    else:
        resp.json.side_effect = ValueError("No JSON")
    return resp


def test_normalize_phone_e164():
    """Verifica normalización de teléfonos locales (10 dígitos) e internacionales a E.164."""
    assert whatsapp_service.normalize_phone_e164("9211234567", country_code="52") == "529211234567"
    assert whatsapp_service.normalize_phone_e164("921-123 4567", country_code="52") == "529211234567"
    assert whatsapp_service.normalize_phone_e164("9211234567", country_code="521") == "5219211234567"
    assert whatsapp_service.normalize_phone_e164("+52 921 123 4567", country_code="52") == "529211234567"
    assert whatsapp_service.normalize_phone_e164("529211234567", country_code="52") == "529211234567"

    # Inválidos o vacíos
    assert whatsapp_service.normalize_phone_e164("") is None
    assert whatsapp_service.normalize_phone_e164(None) is None
    assert whatsapp_service.normalize_phone_e164("12345") is None
    assert whatsapp_service.normalize_phone_e164("1234567890123456") is None


def test_format_order_status_label_and_delivery_date():
    """Verifica el formateo legible en español para los parámetros {{3}} y {{4}}."""
    assert whatsapp_service.format_order_status_label("PENDIENTE") == "En preparación"
    assert whatsapp_service.format_order_status_label("LISTO_PARA_RECOGER") == "Listo para recoger"
    assert whatsapp_service.format_order_status_label("ENTREGADO") == "Entregado"
    assert whatsapp_service.format_order_status_label("CANCELADO") == "Cancelado"

    assert whatsapp_service.format_delivery_date("2026-10-04") == "04 oct 2026"
    assert whatsapp_service.format_delivery_date(datetime.date(2026, 12, 3)) == "03 dic 2026"
    assert whatsapp_service.format_delivery_date(None) == "Por confirmar"


def test_build_order_status_template_payload(app):
    """Verifica el armado exacto del payload de plantilla Utility de 4 variables para Meta Cloud API."""
    with app.app_context():
        payload = whatsapp_service.build_order_status_template_payload(
            to_phone="529211234567",
            cliente_nombre="Ana   García\nLópez",
            codigo_pedido="AG-0042",
            estado="LISTO_PARA_RECOGER",
            fecha_entrega="2026-12-03",
            template_name="pedido_estado_actualizado",
            template_lang="es_MX",
        )

    assert payload == {
        "messaging_product": "whatsapp",
        "recipient_type": "individual",
        "to": "529211234567",
        "type": "template",
        "template": {
            "name": "pedido_estado_actualizado",
            "language": {"code": "es_MX"},
            "components": [
                {
                    "type": "body",
                    "parameters": [
                        {"type": "text", "text": "Ana García López"},
                        {"type": "text", "text": "AG-0042"},
                        {"type": "text", "text": "Listo para recoger"},
                        {"type": "text", "text": "03 dic 2026"},
                    ],
                }
            ],
        },
    }


def test_is_whatsapp_configured(app):
    """Verifica detección de configuración real vs placeholders o variables vacías."""
    prev_token = app.config.get("WHATSAPP_ACCESS_TOKEN")
    prev_phone_id = app.config.get("WHATSAPP_PHONE_NUMBER_ID")
    try:
        with app.app_context():
            app.config["WHATSAPP_ACCESS_TOKEN"] = ""
            app.config["WHATSAPP_PHONE_NUMBER_ID"] = ""
            assert whatsapp_service.is_whatsapp_configured() is False

            app.config["WHATSAPP_ACCESS_TOKEN"] = "tu_access_token"
            app.config["WHATSAPP_PHONE_NUMBER_ID"] = "1234567890"
            assert whatsapp_service.is_whatsapp_configured() is False

            app.config["WHATSAPP_ACCESS_TOKEN"] = "EAAG_real_token_123"
            app.config["WHATSAPP_PHONE_NUMBER_ID"] = "10987654321"
            assert whatsapp_service.is_whatsapp_configured() is True
    finally:
        app.config["WHATSAPP_ACCESS_TOKEN"] = prev_token
        app.config["WHATSAPP_PHONE_NUMBER_ID"] = prev_phone_id


def test_send_order_status_whatsapp_when_unconfigured(app):
    """Sin credenciales configuradas no dispara llamada HTTP y retorna motivo claro."""
    prev_token = app.config.get("WHATSAPP_ACCESS_TOKEN")
    prev_phone_id = app.config.get("WHATSAPP_PHONE_NUMBER_ID")
    mock_requests = SimpleNamespace(post=MagicMock())
    try:
        with app.app_context():
            app.config["WHATSAPP_ACCESS_TOKEN"] = ""
            app.config["WHATSAPP_PHONE_NUMBER_ID"] = ""
            with patch.object(whatsapp_service, "requests", mock_requests):
                result = whatsapp_service.send_order_status_whatsapp({
                    "pedido_id": 42,
                    "codigo_pedido": "AG-0042",
                    "cliente_nombre": "Sofía Méndez",
                    "cliente_telefono": "9212223344",
                    "estado": "LISTO_PARA_RECOGER",
                    "fecha_entrega": "2026-12-03",
                })

        assert result["sent"] is False
        assert "no configuradas" in result["reason"].lower()
        mock_requests.post.assert_not_called()
    finally:
        app.config["WHATSAPP_ACCESS_TOKEN"] = prev_token
        app.config["WHATSAPP_PHONE_NUMBER_ID"] = prev_phone_id


def test_send_order_status_whatsapp_success(app):
    """Envío exitoso a Graph API: valida endpoint, Bearer token, timeout y payload de plantilla."""
    prev_cfg = {
        k: app.config.get(k)
        for k in (
            "WHATSAPP_ACCESS_TOKEN",
            "WHATSAPP_PHONE_NUMBER_ID",
            "WHATSAPP_API_VERSION",
            "WHATSAPP_TEMPLATE_ORDER_STATUS",
            "WHATSAPP_TEMPLATE_LANG",
            "WHATSAPP_DEFAULT_COUNTRY_CODE",
            "WHATSAPP_TIMEOUT_SECONDS",
        )
    }
    mock_post = MagicMock(
        return_value=_mock_response(
            200,
            {
                "messaging_product": "whatsapp",
                "contacts": [{"input": "529212223344", "wa_id": "5219212223344"}],
                "messages": [{"id": "wamid.HBgLNTIxOTIxMjIyMzM0NBUAgA=="}],
            },
        )
    )
    mock_requests = SimpleNamespace(post=mock_post, Timeout=TimeoutError)
    try:
        with app.app_context():
            app.config["WHATSAPP_ACCESS_TOKEN"] = "EAAG_test_token"
            app.config["WHATSAPP_PHONE_NUMBER_ID"] = "9876543210"
            app.config["WHATSAPP_API_VERSION"] = "v21.0"
            app.config["WHATSAPP_TEMPLATE_ORDER_STATUS"] = "pedido_estado_actualizado"
            app.config["WHATSAPP_TEMPLATE_LANG"] = "es_MX"
            app.config["WHATSAPP_DEFAULT_COUNTRY_CODE"] = "52"
            app.config["WHATSAPP_TIMEOUT_SECONDS"] = "5"

            with patch.object(whatsapp_service, "requests", mock_requests):
                result = whatsapp_service.send_order_status_whatsapp({
                    "pedido_id": 42,
                    "codigo_pedido": "AG-0042",
                    "cliente_nombre": "Sofía Méndez",
                    "cliente_telefono": "9212223344",
                    "estado": "LISTO_PARA_RECOGER",
                    "fecha_entrega": "2026-12-03",
                })

        assert result == {"sent": True, "reason": None}
        mock_post.assert_called_once()
        args, kwargs = mock_post.call_args
        assert args[0] == "https://graph.facebook.com/v21.0/9876543210/messages"
        assert kwargs["headers"] == {
            "Authorization": "Bearer EAAG_test_token",
            "Content-Type": "application/json",
        }
        assert kwargs["timeout"] == 5.0
        assert kwargs["json"]["to"] == "529212223344"
        assert kwargs["json"]["template"]["name"] == "pedido_estado_actualizado"
        assert kwargs["json"]["template"]["language"] == {"code": "es_MX"}
        assert [p["text"] for p in kwargs["json"]["template"]["components"][0]["parameters"]] == [
            "Sofía Méndez",
            "AG-0042",
            "Listo para recoger",
            "03 dic 2026",
        ]
    finally:
        app.config.update(prev_cfg)


def test_send_order_status_whatsapp_handles_http_errors_and_timeouts(app):
    """Errores HTTP de Meta (131030, 190, 500) y timeouts nunca lanzan excepción."""
    prev_token = app.config.get("WHATSAPP_ACCESS_TOKEN")
    prev_phone_id = app.config.get("WHATSAPP_PHONE_NUMBER_ID")
    pedido = {
        "pedido_id": 7,
        "codigo_pedido": "AG-0007",
        "cliente_nombre": "Carlos Ruiz",
        "cliente_telefono": "5511223344",
        "estado": "ENTREGADO",
        "fecha_entrega": "2026-12-02",
    }

    try:
        with app.app_context():
            app.config["WHATSAPP_ACCESS_TOKEN"] = "EAAG_test_token"
            app.config["WHATSAPP_PHONE_NUMBER_ID"] = "9876543210"

            # 1. Error 131030 (número no autorizado en sandbox de Meta)
            mock_req_131030 = SimpleNamespace(
                post=MagicMock(
                    return_value=_mock_response(
                        400,
                        {"error": {"code": 131030, "message": "Recipient phone number not in allowed list"}},
                    )
                )
            )
            with patch.object(whatsapp_service, "requests", mock_req_131030):
                res_sandbox = whatsapp_service.send_order_status_whatsapp(pedido)
            assert res_sandbox["sent"] is False
            assert "131030" in res_sandbox["reason"]

            # 2. Error 190 (token expirado/inválido)
            mock_req_190 = SimpleNamespace(
                post=MagicMock(
                    return_value=_mock_response(
                        401,
                        {"error": {"code": 190, "message": "Error validating access token"}},
                    )
                )
            )
            with patch.object(whatsapp_service, "requests", mock_req_190):
                res_auth = whatsapp_service.send_order_status_whatsapp(pedido)
            assert res_auth["sent"] is False
            assert "190" in res_auth["reason"]

            # 3. Timeout de red
            class FakeTimeout(Exception):
                pass

            mock_req_timeout = SimpleNamespace(
                post=MagicMock(side_effect=FakeTimeout("timed out")),
                Timeout=FakeTimeout,
            )
            with patch.object(whatsapp_service, "requests", mock_req_timeout):
                res_timeout = whatsapp_service.send_order_status_whatsapp(pedido)
            assert res_timeout["sent"] is False
            assert "tiempo de espera" in res_timeout["reason"].lower()

            # 4. Teléfono inválido del cliente
            mock_req_unused = SimpleNamespace(post=MagicMock())
            with patch.object(whatsapp_service, "requests", mock_req_unused):
                res_bad_phone = whatsapp_service.send_order_status_whatsapp({
                    **pedido,
                    "cliente_telefono": "123",
                })
            assert res_bad_phone["sent"] is False
            assert "teléfono válido" in res_bad_phone["reason"].lower()
            mock_req_unused.post.assert_not_called()
    finally:
        app.config["WHATSAPP_ACCESS_TOKEN"] = prev_token
        app.config["WHATSAPP_PHONE_NUMBER_ID"] = prev_phone_id


def test_format_order_total():
    """Verifica el formateo monetario MXN para la plantilla de confirmación."""
    assert whatsapp_service.format_order_total(296) == "$296.00 MXN"
    assert whatsapp_service.format_order_total(1250.5) == "$1,250.50 MXN"
    assert whatsapp_service.format_order_total(None) == "$0.00 MXN"
    assert whatsapp_service.format_order_total(-10) == "$0.00 MXN"


def test_build_order_confirmed_and_cancelled_template_payloads(app):
    """Verifica los payloads exactos para las plantillas 'Confirmación de pedido' y 'Pedido Cancelado'."""
    with app.app_context():
        confirmed_payload = whatsapp_service.build_order_confirmed_template_payload(
            to_phone="529211234567",
            cliente_nombre="Ana\nGarcía",
            codigo_pedido="AG-0099",
            monto_total=345.5,
            fecha_entrega="2026-12-15",
            template_name="confirmacion_pedido",
            template_lang="es_MX",
        )
        cancelled_payload = whatsapp_service.build_order_cancelled_template_payload(
            to_phone="529211234567",
            cliente_nombre="Ana García",
            codigo_pedido="AG-0099",
            motivo="Producto   agotado\npor temporada",
            template_name="pedido_cancelado",
            template_lang="es_MX",
        )
        cancelled_default_payload = whatsapp_service.build_order_cancelled_template_payload(
            to_phone="529211234567",
            cliente_nombre="Ana García",
            codigo_pedido="AG-0099",
            motivo=None,
            template_name="pedido_cancelado",
            template_lang="es_MX",
        )

    assert confirmed_payload == {
        "messaging_product": "whatsapp",
        "recipient_type": "individual",
        "to": "529211234567",
        "type": "template",
        "template": {
            "name": "confirmacion_pedido",
            "language": {"code": "es_MX"},
            "components": [
                {
                    "type": "body",
                    "parameters": [
                        {"type": "text", "text": "Ana García"},
                        {"type": "text", "text": "AG-0099"},
                        {"type": "text", "text": "$345.50 MXN"},
                        {"type": "text", "text": "15 dic 2026"},
                    ],
                }
            ],
        },
    }

    assert cancelled_payload == {
        "messaging_product": "whatsapp",
        "recipient_type": "individual",
        "to": "529211234567",
        "type": "template",
        "template": {
            "name": "pedido_cancelado",
            "language": {"code": "es_MX"},
            "components": [
                {
                    "type": "body",
                    "parameters": [
                        {"type": "text", "text": "Ana García"},
                        {"type": "text", "text": "AG-0099"},
                        {"type": "text", "text": "Producto agotado por temporada"},
                    ],
                }
            ],
        },
    }

    assert cancelled_default_payload["template"]["components"][0]["parameters"][2]["text"] == (
        whatsapp_service.DEFAULT_CANCEL_REASON
    )


def test_send_order_confirmed_and_cancelled_whatsapp_success(app):
    """Envía correctamente las plantillas confirmacion_pedido y pedido_cancelado a Graph API."""
    prev_cfg = {
        k: app.config.get(k)
        for k in (
            "WHATSAPP_ACCESS_TOKEN",
            "WHATSAPP_PHONE_NUMBER_ID",
            "WHATSAPP_TEMPLATE_ORDER_CONFIRMED",
            "WHATSAPP_TEMPLATE_ORDER_CANCELLED",
            "WHATSAPP_TEMPLATE_LANG",
        )
    }
    mock_post = MagicMock(
        return_value=_mock_response(
            200,
            {"messaging_product": "whatsapp", "messages": [{"id": "wamid.test123"}]},
        )
    )
    mock_requests = SimpleNamespace(post=mock_post, Timeout=TimeoutError)

    try:
        with app.app_context():
            app.config["WHATSAPP_ACCESS_TOKEN"] = "EAAG_test_token"
            app.config["WHATSAPP_PHONE_NUMBER_ID"] = "9876543210"
            app.config["WHATSAPP_TEMPLATE_ORDER_CONFIRMED"] = "confirmacion_pedido"
            app.config["WHATSAPP_TEMPLATE_ORDER_CANCELLED"] = "pedido_cancelado"
            app.config["WHATSAPP_TEMPLATE_LANG"] = "es_MX"

            pedido = {
                "pedido_id": 55,
                "codigo_pedido": "AG-0055",
                "cliente_nombre": "María López",
                "cliente_telefono": "9214445566",
                "monto_total": 180.0,
                "fecha_entrega": "2026-12-20",
            }

            with patch.object(whatsapp_service, "requests", mock_requests):
                res_confirmed = whatsapp_service.send_order_confirmed_whatsapp(pedido)
                res_cancelled = whatsapp_service.send_order_cancelled_whatsapp(
                    pedido,
                    motivo="A solicitud del cliente",
                )

        assert res_confirmed == {"sent": True, "reason": None}
        assert res_cancelled == {"sent": True, "reason": None}
        assert mock_post.call_count == 2

        confirmed_body = mock_post.call_args_list[0].kwargs["json"]
        assert confirmed_body["template"]["name"] == "confirmacion_pedido"
        assert [p["text"] for p in confirmed_body["template"]["components"][0]["parameters"]] == [
            "María López",
            "AG-0055",
            "$180.00 MXN",
            "20 dic 2026",
        ]

        cancelled_body = mock_post.call_args_list[1].kwargs["json"]
        assert cancelled_body["template"]["name"] == "pedido_cancelado"
        assert [p["text"] for p in cancelled_body["template"]["components"][0]["parameters"]] == [
            "María López",
            "AG-0055",
            "A solicitud del cliente",
        ]
    finally:
        app.config.update(prev_cfg)


def test_send_order_confirmed_and_cancelled_with_unified_status_template(app):
    """Cuando solo existe la plantilla única pedido_estado_actualizado, confirmación y cancelación envían sus 4 variables."""
    prev_cfg = {
        k: app.config.get(k)
        for k in (
            "WHATSAPP_ACCESS_TOKEN",
            "WHATSAPP_PHONE_NUMBER_ID",
            "WHATSAPP_TEMPLATE_ORDER_STATUS",
            "WHATSAPP_TEMPLATE_ORDER_CONFIRMED",
            "WHATSAPP_TEMPLATE_ORDER_CANCELLED",
            "WHATSAPP_TEMPLATE_LANG",
        )
    }
    mock_post = MagicMock(
        return_value=_mock_response(
            200,
            {"messaging_product": "whatsapp", "messages": [{"id": "wamid.unified123"}]},
        )
    )
    mock_requests = SimpleNamespace(post=mock_post, Timeout=TimeoutError)

    try:
        with app.app_context():
            app.config["WHATSAPP_ACCESS_TOKEN"] = "EAAG_test_token"
            app.config["WHATSAPP_PHONE_NUMBER_ID"] = "9876543210"
            app.config["WHATSAPP_TEMPLATE_ORDER_STATUS"] = "pedido_estado_actualizado"
            app.config["WHATSAPP_TEMPLATE_ORDER_CONFIRMED"] = "pedido_estado_actualizado"
            app.config["WHATSAPP_TEMPLATE_ORDER_CANCELLED"] = "pedido_estado_actualizado"
            app.config["WHATSAPP_TEMPLATE_LANG"] = "es_MX"

            pedido = {
                "pedido_id": 27,
                "codigo_pedido": "AG-0027",
                "cliente_nombre": "María López",
                "cliente_telefono": "9214445566",
                "monto_total": 180.0,
                "fecha_entrega": "2026-12-22",
            }

            with patch.object(whatsapp_service, "requests", mock_requests):
                res_confirmed = whatsapp_service.send_order_confirmed_whatsapp(pedido)
                res_cancelled_reason = whatsapp_service.send_order_cancelled_whatsapp(
                    pedido,
                    motivo="Producto agotado",
                )
                res_cancelled_no_reason = whatsapp_service.send_order_cancelled_whatsapp(pedido)

        assert res_confirmed == {"sent": True, "reason": None}
        assert res_cancelled_reason == {"sent": True, "reason": None}
        assert res_cancelled_no_reason == {"sent": True, "reason": None}
        assert mock_post.call_count == 3

        confirmed_body = mock_post.call_args_list[0].kwargs["json"]
        assert confirmed_body["template"]["name"] == "pedido_estado_actualizado"
        assert confirmed_body["template"]["language"] == {"code": "es_MX"}
        assert [p["text"] for p in confirmed_body["template"]["components"][0]["parameters"]] == [
            "María López",
            "AG-0027",
            "Confirmado (En preparación)",
            "22 dic 2026",
        ]

        cancelled_reason_body = mock_post.call_args_list[1].kwargs["json"]
        assert cancelled_reason_body["template"]["name"] == "pedido_estado_actualizado"
        assert [p["text"] for p in cancelled_reason_body["template"]["components"][0]["parameters"]] == [
            "María López",
            "AG-0027",
            "Cancelado (Producto agotado)",
            "22 dic 2026",
        ]

        cancelled_plain_body = mock_post.call_args_list[2].kwargs["json"]
        assert cancelled_plain_body["template"]["name"] == "pedido_estado_actualizado"
        assert [p["text"] for p in cancelled_plain_body["template"]["components"][0]["parameters"]] == [
            "María López",
            "AG-0027",
            "Cancelado",
            "22 dic 2026",
        ]
    finally:
        app.config.update(prev_cfg)
