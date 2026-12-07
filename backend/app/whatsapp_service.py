"""Servicio desacoplado de notificaciones transaccionales por WhatsApp (Meta Cloud API).

Plantillas soportadas (categoría Utility):

1. Cambio de estado de pedido (`WHATSAPP_TEMPLATE_ORDER_STATUS`, por defecto ``pedido_estado_actualizado``):
    "Hola {{1}}, tu pedido {{2}} de Las Glorias de Azomalli cambió de estado a: {{3}}. Fecha de entrega: {{4}}. ¡Te esperamos!"
    - {{1}}: Nombre del cliente
    - {{2}}: Código del pedido (ej. AG-0042)
    - {{3}}: Estado legible del pedido (En preparación, Listo para recoger, Entregado, Cancelado)
    - {{4}}: Fecha de entrega formateada (ej. 04 oct 2026)

2. Confirmación de pedido (`WHATSAPP_TEMPLATE_ORDER_CONFIRMED`, por defecto ``confirmacion_pedido``):
    Encabezado estático: "Confirmación de pedido"
    "¡Hola {{1}}! Recibimos tu pedido {{2}} en Las Glorias de Azomalli. Total: {{3}}. Fecha estimada de entrega: {{4}}. Te avisaremos cuando esté listo."
    - {{1}}: Nombre del cliente
    - {{2}}: Código del pedido (ej. AG-0042)
    - {{3}}: Total formateado en MXN (ej. $296.00 MXN)
    - {{4}}: Fecha estimada de entrega formateada (ej. 04 oct 2026)

3. Pedido cancelado (`WHATSAPP_TEMPLATE_ORDER_CANCELLED`, por defecto ``pedido_cancelado``):
    Encabezado estático: "Pedido Cancelado"
    "Hola {{1}}, te informamos que tu pedido {{2}} en Las Glorias de Azomalli ha sido cancelado. Motivo: {{3}}. Si tienes dudas, contáctanos por este medio."
    - {{1}}: Nombre del cliente
    - {{2}}: Código del pedido (ej. AG-0042)
    - {{3}}: Motivo de cancelación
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
DEFAULT_CONFIRMED_TEMPLATE_NAME = DEFAULT_TEMPLATE_NAME
DEFAULT_CANCELLED_TEMPLATE_NAME = DEFAULT_TEMPLATE_NAME
DEFAULT_TEMPLATE_LANG = "es_MX"
DEFAULT_COUNTRY_CODE = "52"
DEFAULT_TIMEOUT_SECONDS = 5.0
DEFAULT_CANCEL_REASON = "Cancelado por la panadería"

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
    template_confirmed = (
        _get_config_value("WHATSAPP_TEMPLATE_ORDER_CONFIRMED", "")
        or template_name
    )
    template_cancelled = (
        _get_config_value("WHATSAPP_TEMPLATE_ORDER_CANCELLED", "")
        or template_name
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
        "template_confirmed": template_confirmed,
        "template_cancelled": template_cancelled,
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


def format_order_total(monto_total) -> str:
    """Formatea el total del pedido en pesos mexicanos (ej. '$296.00 MXN')."""
    try:
        amount = float(monto_total)
        if amount < 0:
            amount = 0.0
    except (TypeError, ValueError):
        amount = 0.0
    return f"${amount:,.2f} MXN"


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


def _build_body_template_payload(
    *,
    to_phone: str,
    template_name: str,
    template_lang: str,
    body_params: list[str],
) -> dict:
    """Construye el payload estándar de plantilla Meta Cloud API con parámetros en el cuerpo."""
    return {
        "messaging_product": "whatsapp",
        "recipient_type": "individual",
        "to": to_phone,
        "type": "template",
        "template": {
            "name": template_name.strip(),
            "language": {
                "code": template_lang.strip(),
            },
            "components": [
                {
                    "type": "body",
                    "parameters": [
                        {"type": "text", "text": text_val}
                        for text_val in body_params
                    ],
                }
            ],
        },
    }


def build_order_status_template_payload(
    to_phone: str,
    cliente_nombre: str | None,
    codigo_pedido: str | None,
    estado,
    fecha_entrega,
    template_name: str | None = None,
    template_lang: str | None = None,
) -> dict:
    """Construye el cuerpo JSON de la plantilla de cambio de estado para Meta WhatsApp Cloud API."""
    cfg = get_whatsapp_config()
    resolved_template = (template_name or cfg["template_name"]).strip()
    resolved_lang = (template_lang or cfg["template_lang"]).strip()

    return _build_body_template_payload(
        to_phone=to_phone,
        template_name=resolved_template,
        template_lang=resolved_lang,
        body_params=[
            _sanitize_template_param(cliente_nombre, "Cliente"),
            _sanitize_template_param(codigo_pedido, "Pedido"),
            _sanitize_template_param(format_order_status_label(estado), "Actualizado"),
            _sanitize_template_param(format_delivery_date(fecha_entrega), "Por confirmar"),
        ],
    )


def build_order_confirmed_template_payload(
    to_phone: str,
    cliente_nombre: str | None,
    codigo_pedido: str | None,
    monto_total,
    fecha_entrega,
    template_name: str | None = None,
    template_lang: str | None = None,
) -> dict:
    """Construye el payload JSON de la plantilla 'Confirmación de pedido' (4 variables en el cuerpo).

    Cuerpo en Meta:
        "¡Hola {{1}}! Recibimos tu pedido {{2}} en Las Glorias de Azomalli. Total: {{3}}.
        Fecha estimada de entrega: {{4}}. Te avisaremos cuando esté listo."
    """
    cfg = get_whatsapp_config()
    resolved_template = (template_name or cfg["template_confirmed"]).strip()
    resolved_lang = (template_lang or cfg["template_lang"]).strip()

    return _build_body_template_payload(
        to_phone=to_phone,
        template_name=resolved_template,
        template_lang=resolved_lang,
        body_params=[
            _sanitize_template_param(cliente_nombre, "Cliente"),
            _sanitize_template_param(codigo_pedido, "Pedido"),
            _sanitize_template_param(format_order_total(monto_total), "$0.00 MXN"),
            _sanitize_template_param(format_delivery_date(fecha_entrega), "Por confirmar"),
        ],
    )


def build_order_cancelled_template_payload(
    to_phone: str,
    cliente_nombre: str | None,
    codigo_pedido: str | None,
    motivo: str | None = None,
    template_name: str | None = None,
    template_lang: str | None = None,
) -> dict:
    """Construye el payload JSON de la plantilla 'Pedido Cancelado' (3 variables en el cuerpo).

    Cuerpo en Meta:
        "Hola {{1}}, te informamos que tu pedido {{2}} en Las Glorias de Azomalli ha sido cancelado.
        Motivo: {{3}}. Si tienes dudas, contáctanos por este medio."
    """
    cfg = get_whatsapp_config()
    resolved_template = (template_name or cfg["template_cancelled"]).strip()
    resolved_lang = (template_lang or cfg["template_lang"]).strip()

    return _build_body_template_payload(
        to_phone=to_phone,
        template_name=resolved_template,
        template_lang=resolved_lang,
        body_params=[
            _sanitize_template_param(cliente_nombre, "Cliente"),
            _sanitize_template_param(codigo_pedido, "Pedido"),
            _sanitize_template_param(motivo, DEFAULT_CANCEL_REASON),
        ],
    )


def _extract_meta_error_reason(response) -> str:
    """Traduce errores HTTP de Meta Graph API a un motivo legible para bitácora y diagnóstico."""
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


def _resolve_common_order_fields(
    pedido: dict | None,
    *,
    cliente_telefono: str | None = None,
    cliente_nombre: str | None = None,
    codigo_pedido: str | None = None,
) -> tuple[dict, str | None, str | None, str | None]:
    pedido_data = pedido if isinstance(pedido, dict) else {}
    raw_phone = cliente_telefono if cliente_telefono is not None else pedido_data.get("cliente_telefono")
    resolved_name = cliente_nombre if cliente_nombre is not None else pedido_data.get("cliente_nombre")
    resolved_code = codigo_pedido if codigo_pedido is not None else pedido_data.get("codigo_pedido")
    if not resolved_code and pedido_data.get("pedido_id") is not None:
        resolved_code = f"AG-{int(pedido_data['pedido_id']):04d}"
    return pedido_data, raw_phone, resolved_name, resolved_code


def _dispatch_whatsapp_payload(payload: dict, cfg: dict, resolved_code: str | None) -> dict:
    """Ejecuta el envío HTTP tolerante a fallos hacia Meta Graph API."""
    url = f"https://graph.facebook.com/{cfg['api_version']}/{cfg['phone_number_id']}/messages"
    headers = {
        "Authorization": f"Bearer {cfg['access_token']}",
        "Content-Type": "application/json",
    }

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
                "WhatsApp enviado para pedido %s (template=%s, message_id=%s)",
                resolved_code,
                payload.get("template", {}).get("name"),
                message_id,
            )
        except Exception:
            logger.info("WhatsApp enviado para pedido %s", resolved_code)
        return {"sent": True, "reason": None}

    reason = _extract_meta_error_reason(response)
    template_info = payload.get("template") if isinstance(payload, dict) else {}
    template_name = template_info.get("name") if isinstance(template_info, dict) else None
    template_lang = (
        template_info.get("language", {}).get("code")
        if isinstance(template_info, dict) and isinstance(template_info.get("language"), dict)
        else None
    )
    logger.warning(
        "Fallo al enviar WhatsApp para pedido %s (template=%s, lang=%s): %s",
        resolved_code,
        template_name,
        template_lang,
        reason,
    )
    return {"sent": False, "reason": reason}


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
            reason = "Notificaciones de WhatsApp no configuradas en el servidor."
            logger.warning("WhatsApp omitido (cambio de estado): %s", reason)
            return {"sent": False, "reason": reason}

        if requests is None:
            reason = "La librería 'requests' no está instalada en el backend."
            logger.warning("WhatsApp omitido (cambio de estado): %s", reason)
            return {"sent": False, "reason": reason}

        pedido_data, raw_phone, resolved_name, resolved_code = _resolve_common_order_fields(
            pedido,
            cliente_telefono=cliente_telefono,
            cliente_nombre=cliente_nombre,
            codigo_pedido=codigo_pedido,
        )
        resolved_status = estado if estado is not None else pedido_data.get("estado")
        resolved_delivery_date = (
            fecha_entrega if fecha_entrega is not None else pedido_data.get("fecha_entrega")
        )

        cfg = get_whatsapp_config()
        to_phone = normalize_phone_e164(raw_phone, country_code=cfg["default_country_code"])
        if not to_phone:
            reason = "El cliente no tiene un número de teléfono válido para WhatsApp."
            logger.warning("WhatsApp omitido para pedido %s: %s", resolved_code, reason)
            return {"sent": False, "reason": reason}

        payload = build_order_status_template_payload(
            to_phone=to_phone,
            cliente_nombre=resolved_name,
            codigo_pedido=resolved_code,
            estado=resolved_status,
            fecha_entrega=resolved_delivery_date,
            template_name=cfg["template_name"],
            template_lang=cfg["template_lang"],
        )
        return _dispatch_whatsapp_payload(payload, cfg, resolved_code)

    except Exception as exc:
        if _is_timeout_exception(exc):
            reason = "Tiempo de espera agotado al contactar la API de WhatsApp."
        else:
            reason = "No se pudo conectar con la API de WhatsApp."
        logger.warning("Excepción al enviar WhatsApp: %s", exc)
        return {"sent": False, "reason": reason}


def send_order_confirmed_whatsapp(
    pedido: dict | None = None,
    *,
    cliente_telefono: str | None = None,
    cliente_nombre: str | None = None,
    codigo_pedido: str | None = None,
    monto_total=None,
    fecha_entrega=None,
) -> dict:
    """Envía la notificación de confirmación de pedido recién creado vía Meta WhatsApp Cloud API.

    Es tolerante a fallos: nunca lanza excepciones hacia el flujo de creación del pedido.
    Retorna siempre: ``{"sent": bool, "reason": str | None}``.
    """
    try:
        if not is_whatsapp_configured():
            reason = "Notificaciones de WhatsApp no configuradas en el servidor."
            logger.warning("WhatsApp omitido (confirmación): %s", reason)
            return {"sent": False, "reason": reason}

        if requests is None:
            reason = "La librería 'requests' no está instalada en el backend."
            logger.warning("WhatsApp omitido (confirmación): %s", reason)
            return {"sent": False, "reason": reason}

        pedido_data, raw_phone, resolved_name, resolved_code = _resolve_common_order_fields(
            pedido,
            cliente_telefono=cliente_telefono,
            cliente_nombre=cliente_nombre,
            codigo_pedido=codigo_pedido,
        )
        resolved_total = monto_total if monto_total is not None else pedido_data.get("monto_total")
        resolved_delivery_date = (
            fecha_entrega if fecha_entrega is not None else pedido_data.get("fecha_entrega")
        )

        cfg = get_whatsapp_config()
        to_phone = normalize_phone_e164(raw_phone, country_code=cfg["default_country_code"])
        if not to_phone:
            reason = "El cliente no tiene un número de teléfono válido para WhatsApp."
            logger.warning("WhatsApp omitido para pedido %s: %s", resolved_code, reason)
            return {"sent": False, "reason": reason}

        if cfg["template_confirmed"] == cfg["template_name"]:
            payload = build_order_status_template_payload(
                to_phone=to_phone,
                cliente_nombre=resolved_name,
                codigo_pedido=resolved_code,
                estado="Confirmado (En preparación)",
                fecha_entrega=resolved_delivery_date,
                template_name=cfg["template_confirmed"],
                template_lang=cfg["template_lang"],
            )
        else:
            payload = build_order_confirmed_template_payload(
                to_phone=to_phone,
                cliente_nombre=resolved_name,
                codigo_pedido=resolved_code,
                monto_total=resolved_total,
                fecha_entrega=resolved_delivery_date,
                template_name=cfg["template_confirmed"],
                template_lang=cfg["template_lang"],
            )
        return _dispatch_whatsapp_payload(payload, cfg, resolved_code)

    except Exception as exc:
        if _is_timeout_exception(exc):
            reason = "Tiempo de espera agotado al contactar la API de WhatsApp."
        else:
            reason = "No se pudo conectar con la API de WhatsApp."
        logger.warning("Excepción al enviar WhatsApp de confirmación: %s", exc)
        return {"sent": False, "reason": reason}


def send_order_cancelled_whatsapp(
    pedido: dict | None = None,
    *,
    cliente_telefono: str | None = None,
    cliente_nombre: str | None = None,
    codigo_pedido: str | None = None,
    motivo: str | None = None,
    fecha_entrega=None,
) -> dict:
    """Envía la notificación de pedido cancelado vía Meta WhatsApp Cloud API.

    Es tolerante a fallos: nunca lanza excepciones hacia el flujo de guardado en base de datos.
    Retorna siempre: ``{"sent": bool, "reason": str | None}``.
    """
    try:
        if not is_whatsapp_configured():
            reason = "Notificaciones de WhatsApp no configuradas en el servidor."
            logger.warning("WhatsApp omitido (cancelación): %s", reason)
            return {"sent": False, "reason": reason}

        if requests is None:
            reason = "La librería 'requests' no está instalada en el backend."
            logger.warning("WhatsApp omitido (cancelación): %s", reason)
            return {"sent": False, "reason": reason}

        pedido_data, raw_phone, resolved_name, resolved_code = _resolve_common_order_fields(
            pedido,
            cliente_telefono=cliente_telefono,
            cliente_nombre=cliente_nombre,
            codigo_pedido=codigo_pedido,
        )
        resolved_reason = (
            motivo
            if motivo is not None
            else pedido_data.get("motivo_cancelacion") or pedido_data.get("motivo")
        )
        resolved_delivery_date = (
            fecha_entrega if fecha_entrega is not None else pedido_data.get("fecha_entrega")
        )

        cfg = get_whatsapp_config()
        to_phone = normalize_phone_e164(raw_phone, country_code=cfg["default_country_code"])
        if not to_phone:
            reason = "El cliente no tiene un número de teléfono válido para WhatsApp."
            logger.warning("WhatsApp omitido para pedido %s: %s", resolved_code, reason)
            return {"sent": False, "reason": reason}

        if cfg["template_cancelled"] == cfg["template_name"]:
            cleaned_reason = _sanitize_template_param(resolved_reason, "")
            status_text = f"Cancelado ({cleaned_reason})" if cleaned_reason else "CANCELADO"
            payload = build_order_status_template_payload(
                to_phone=to_phone,
                cliente_nombre=resolved_name,
                codigo_pedido=resolved_code,
                estado=status_text,
                fecha_entrega=resolved_delivery_date,
                template_name=cfg["template_cancelled"],
                template_lang=cfg["template_lang"],
            )
        else:
            payload = build_order_cancelled_template_payload(
                to_phone=to_phone,
                cliente_nombre=resolved_name,
                codigo_pedido=resolved_code,
                motivo=resolved_reason,
                template_name=cfg["template_cancelled"],
                template_lang=cfg["template_lang"],
            )
        return _dispatch_whatsapp_payload(payload, cfg, resolved_code)

    except Exception as exc:
        if _is_timeout_exception(exc):
            reason = "Tiempo de espera agotado al contactar la API de WhatsApp."
        else:
            reason = "No se pudo conectar con la API de WhatsApp."
        logger.warning("Excepción al enviar WhatsApp de cancelación: %s", exc)
        return {"sent": False, "reason": reason}
