"""Servicio desacoplado de notificaciones transaccionales por WhatsApp (Meta Cloud API).

Plantilla aprobada (categoría Utility):
    "Hola {{1}}, tu pedido {{2}} de Las Glorias de Azomalli cambió de estado a: {{3}}. Fecha de entrega: {{4}}. ¡Te esperamos!"

Variables de la plantilla:
    - {{1}}: Nombre del cliente
    - {{2}}: Código del pedido (ej. AG-0042)
    - {{3}}: Estado legible del pedido (En preparación, Listo para recoger, Entregado, Cancelado)
    - {{4}}: Fecha de entrega formateada (ej. 04 oct 2026)
"""

import datetime
import logging
import os
import re

from flask import current_app

try:
    import requests
except ImportError:  # pragma: no cover
    requests = None

logger = logging.getLogger(__name__)

DEFAULT_API_VERSION = "v21.0"
DEFAULT_TEMPLATE_NAME = "pedido_estado_actualizado"
DEFAULT_TEMPLATE_LANG = "es_MX"
DEFAULT_COUNTRY_CODE = "52"
DEFAULT_TIMEOUT_SECONDS = 5.0

_PLACEHOLDER_VALUES = {
    "",
    "tu_access_token",
    "tu_phone_number_id",
    "tu_token_permanente_meta",
    "tu_whatsapp_token",
    "tu_whatsapp_phone_number_id",
}

ORDER_STATUS_LABELS = {
    "PENDIENTE": "En preparación",
    "LISTO_PARA_RECOGER": "Listo para recoger",
    "ENTREGADO": "Entregado",
    "CANCELADO": "Cancelado",
}

SPANISH_MONTHS_SHORT = (
    "ene",
    "feb",
    "mar",
    "abr",
    "may",
    "jun",
    "jul",
    "ago",
    "sep",
    "oct",
    "nov",
    "dic",
)


def _get_config_value(key: str, default: str = "") -> str:
    """Lee un parámetro de configuración respetando current_app.config (incluso si es vacío)."""
    try:
        cfg = current_app.config
        if key in cfg:
            val = cfg.get(key)
            return default if val is None else str(val).strip()
    except RuntimeError:
        pass

    val = os.getenv(key)
    return default if val is None else str(val).strip()


def _parse_timeout(raw_timeout: str) -> float:
    """Convierte el timeout configurado a float positivo con respaldo seguro."""
    try:
        value = float(raw_timeout)
        return value if value > 0 else DEFAULT_TIMEOUT_SECONDS
    except (TypeError, ValueError):
        return DEFAULT_TIMEOUT_SECONDS


def get_whatsapp_config() -> dict:
    """Resuelve la configuración activa de Meta WhatsApp Cloud API."""
    api_version = _get_config_value("WHATSAPP_API_VERSION", DEFAULT_API_VERSION) or DEFAULT_API_VERSION
    template_name = (
        _get_config_value("WHATSAPP_TEMPLATE_ORDER_STATUS", DEFAULT_TEMPLATE_NAME)
        or DEFAULT_TEMPLATE_NAME
    )
    template_lang = _get_config_value("WHATSAPP_TEMPLATE_LANG", DEFAULT_TEMPLATE_LANG) or DEFAULT_TEMPLATE_LANG
    country_code = (
        re.sub(r"\D", "", _get_config_value("WHATSAPP_DEFAULT_COUNTRY_CODE", DEFAULT_COUNTRY_CODE))
        or DEFAULT_COUNTRY_CODE
    )
    timeout = _parse_timeout(_get_config_value("WHATSAPP_TIMEOUT_SECONDS", str(DEFAULT_TIMEOUT_SECONDS)))

    return {
        "access_token": _get_config_value("WHATSAPP_ACCESS_TOKEN", ""),
        "phone_number_id": _get_config_value("WHATSAPP_PHONE_NUMBER_ID", ""),
        "api_version": api_version,
        "template_name": template_name,
        "template_lang": template_lang,
        "default_country_code": country_code,
        "timeout": timeout,
    }


def is_whatsapp_configured() -> bool:
    """Indica si el backend cuenta con credenciales válidas para enviar mensajes por WhatsApp."""
    cfg = get_whatsapp_config()
    token = cfg["access_token"]
    phone_number_id = cfg["phone_number_id"]
    template_name = cfg["template_name"]

    return (
        token not in _PLACEHOLDER_VALUES
        and phone_number_id not in _PLACEHOLDER_VALUES
        and bool(template_name)
    )


def normalize_phone_e164(phone, country_code: str | None = None) -> str | None:
    """Normaliza un teléfono al formato internacional E.164 sin '+' requerido por Meta Cloud API.

    - Teléfonos locales de 10 dígitos (validados en Cuenta.telefono) -> antepone country_code (ej. '52').
    - Teléfonos con prefijo internacional válido (11 a 15 dígitos) -> se conservan solo dígitos.
    - Retorna None si el número es vacío o inválido.
    """
    digits = re.sub(r"\D", "", str(phone or ""))
    if not digits:
        return None

    cc_source = country_code if country_code is not None else get_whatsapp_config()["default_country_code"]
    cc = re.sub(r"\D", "", str(cc_source or DEFAULT_COUNTRY_CODE)) or DEFAULT_COUNTRY_CODE

    if len(digits) == 10:
        return f"{cc}{digits}"

    if 11 <= len(digits) <= 15:
        return digits

    return None


def format_order_status_label(estado) -> str:
    """Convierte el estado ENUM del pedido a la etiqueta legible para el cliente."""
    raw = estado.value if hasattr(estado, "value") else str(estado or "")
    key = raw.strip().upper()
    return ORDER_STATUS_LABELS.get(key, raw.strip() or "Actualizado")


def format_delivery_date(fecha_entrega) -> str:
    """Formatea la fecha de entrega en español legible (ej. '04 oct 2026')."""
    if isinstance(fecha_entrega, datetime.datetime):
        fecha_entrega = fecha_entrega.date()

    if isinstance(fecha_entrega, datetime.date):
        month_name = SPANISH_MONTHS_SHORT[fecha_entrega.month - 1]
        return f"{fecha_entrega.day:02d} {month_name} {fecha_entrega.year}"

    raw = str(fecha_entrega or "").strip()
    if not raw:
        return "Por confirmar"

    date_part = raw.split("T")[0]
    try:
        parsed = datetime.date.fromisoformat(date_part)
        month_name = SPANISH_MONTHS_SHORT[parsed.month - 1]
        return f"{parsed.day:02d} {month_name} {parsed.year}"
    except ValueError:
        return _sanitize_template_param(raw, "Por confirmar")


def _sanitize_template_param(value, fallback: str) -> str:
    """Limpia saltos de línea, tabulaciones y espacios múltiples exigidos por Meta Cloud API."""
    cleaned = re.sub(r"\s+", " ", str(value or "")).strip()
    return cleaned if cleaned else fallback


def build_order_status_template_payload(
    to_phone: str,
    cliente_nombre: str | None,
    codigo_pedido: str | None,
    estado,
    fecha_entrega,
    template_name: str | None = None,
    template_lang: str | None = None,
) -> dict:
    """Construye el cuerpo JSON de plantilla Utility para Meta WhatsApp Cloud API."""
    cfg = get_whatsapp_config()
    resolved_template = (template_name or cfg["template_name"]).strip()
    resolved_lang = (template_lang or cfg["template_lang"]).strip()

    return {
        "messaging_product": "whatsapp",
        "recipient_type": "individual",
        "to": to_phone,
        "type": "template",
        "template": {
            "name": resolved_template,
            "language": {
                "code": resolved_lang,
            },
            "components": [
                {
                    "type": "body",
                    "parameters": [
                        {
                            "type": "text",
                            "text": _sanitize_template_param(cliente_nombre, "Cliente"),
                        },
                        {
                            "type": "text",
                            "text": _sanitize_template_param(codigo_pedido, "Pedido"),
                        },
                        {
                            "type": "text",
                            "text": _sanitize_template_param(
                                format_order_status_label(estado), "Actualizado"
                            ),
                        },
                        {
                            "type": "text",
                            "text": _sanitize_template_param(
                                format_delivery_date(fecha_entrega), "Por confirmar"
                            ),
                        },
                    ],
                }
            ],
        },
    }


def _extract_meta_error_reason(response) -> str:
    """Traduce errores HTTP de Meta Graph API a un motivo legible para el panel administrativo."""
    status_code = getattr(response, "status_code", "desconocido")
    error_code = None
    error_message = ""

    try:
        body = response.json()
        if isinstance(body, dict) and isinstance(body.get("error"), dict):
            error_obj = body["error"]
            error_code = error_obj.get("code")
            error_message = str(error_obj.get("message") or "").strip()
    except Exception:
        pass

    if error_code == 131030:
        return (
            "El teléfono del cliente no está en la lista de destinatarios permitidos "
            "en el entorno de prueba de Meta (código 131030)."
        )
    if error_code == 190:
        return "El token de acceso de WhatsApp es inválido o expiró (código 190)."
    if error_code == 132001:
        return (
            "La plantilla o el idioma configurado no existe o no está aprobado en Meta "
            "(código 132001)."
        )
    if error_code == 132000:
        return (
            "El número de parámetros enviados no coincide con la plantilla aprobada en Meta "
            "(código 132000)."
        )

    if error_message:
        return f"Error de WhatsApp API (HTTP {status_code}): {error_message}"
    return f"Error de WhatsApp API (HTTP {status_code})."


def _is_timeout_exception(exc: Exception) -> bool:
    """Detecta si una excepción corresponde a un timeout de red/HTTP."""
    if isinstance(exc, TimeoutError):
        return True
    if requests is not None:
        timeout_cls = getattr(requests, "Timeout", None)
        if timeout_cls is not None and isinstance(exc, timeout_cls):
            return True
        exceptions_mod = getattr(requests, "exceptions", None)
        if exceptions_mod is not None:
            exc_timeout_cls = getattr(exceptions_mod, "Timeout", None)
            if exc_timeout_cls is not None and isinstance(exc, exc_timeout_cls):
                return True
    return "timeout" in type(exc).__name__.lower()


def send_order_status_whatsapp(
    pedido: dict | None = None,
    *,
    cliente_telefono: str | None = None,
    cliente_nombre: str | None = None,
    codigo_pedido: str | None = None,
    estado=None,
    fecha_entrega=None,
) -> dict:
    """Envía la notificación de cambio de estado de pedido vía Meta WhatsApp Cloud API.

    Es tolerante a fallos: nunca lanza excepciones hacia el flujo de guardado en base de datos.
    Retorna siempre: ``{"sent": bool, "reason": str | None}``.
    """
    try:
        if not is_whatsapp_configured():
            return {
                "sent": False,
                "reason": "Notificaciones de WhatsApp no configuradas en el servidor.",
            }

        if requests is None:
            return {
                "sent": False,
                "reason": "La librería 'requests' no está instalada en el backend.",
            }

        pedido_data = pedido if isinstance(pedido, dict) else {}
        raw_phone = cliente_telefono if cliente_telefono is not None else pedido_data.get("cliente_telefono")
        resolved_name = cliente_nombre if cliente_nombre is not None else pedido_data.get("cliente_nombre")
        resolved_code = codigo_pedido if codigo_pedido is not None else pedido_data.get("codigo_pedido")
        if not resolved_code and pedido_data.get("pedido_id") is not None:
            resolved_code = f"AG-{int(pedido_data['pedido_id']):04d}"
        resolved_status = estado if estado is not None else pedido_data.get("estado")
        resolved_delivery_date = (
            fecha_entrega if fecha_entrega is not None else pedido_data.get("fecha_entrega")
        )

        cfg = get_whatsapp_config()
        to_phone = normalize_phone_e164(raw_phone, country_code=cfg["default_country_code"])
        if not to_phone:
            return {
                "sent": False,
                "reason": "El cliente no tiene un número de teléfono válido para WhatsApp.",
            }

        url = f"https://graph.facebook.com/{cfg['api_version']}/{cfg['phone_number_id']}/messages"
        headers = {
            "Authorization": f"Bearer {cfg['access_token']}",
            "Content-Type": "application/json",
        }
        payload = build_order_status_template_payload(
            to_phone=to_phone,
            cliente_nombre=resolved_name,
            codigo_pedido=resolved_code,
            estado=resolved_status,
            fecha_entrega=resolved_delivery_date,
            template_name=cfg["template_name"],
            template_lang=cfg["template_lang"],
        )

        response = requests.post(
            url,
            headers=headers,
            json=payload,
            timeout=cfg["timeout"],
        )

        status_code = getattr(response, "status_code", 0)
        if 200 <= status_code < 300:
            try:
                resp_json = response.json()
                messages = resp_json.get("messages") if isinstance(resp_json, dict) else None
                message_id = messages[0].get("id") if isinstance(messages, list) and messages else None
                logger.info(
                    "WhatsApp enviado para pedido %s (message_id=%s)",
                    resolved_code,
                    message_id,
                )
            except Exception:
                logger.info("WhatsApp enviado para pedido %s", resolved_code)
            return {"sent": True, "reason": None}

        reason = _extract_meta_error_reason(response)
        logger.warning("Fallo al enviar WhatsApp para pedido %s: %s", resolved_code, reason)
        return {"sent": False, "reason": reason}

    except Exception as exc:
        if _is_timeout_exception(exc):
            reason = "Tiempo de espera agotado al contactar la API de WhatsApp."
        else:
            reason = "No se pudo conectar con la API de WhatsApp."
        logger.warning("Excepción al enviar WhatsApp: %s", exc)
        return {"sent": False, "reason": reason}
