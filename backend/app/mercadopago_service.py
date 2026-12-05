"""Servicio desacoplado de pagos en línea con Mercado Pago (Checkout Pro).

Consume directamente la API REST oficial de Mercado Pago mediante `requests`:
- Creación de preferencias: POST https://api.mercadopago.com/checkout/preferences
- Consulta de pagos reales: GET https://api.mercadopago.com/v1/payments/{payment_id}
- Verificación HMAC-SHA256 de firma `x-signature` para Webhooks.
"""

import hashlib
import hmac
import logging
import os
import re
import time

from flask import current_app

from app.models.enums import EstadoPago

try:
    import requests
except ImportError:  # pragma: no cover
    requests = None

logger = logging.getLogger(__name__)

MERCADOPAGO_API_BASE_URL = "https://api.mercadopago.com"
DEFAULT_FRONTEND_URL = "http://localhost:3000"
DEFAULT_EXCLUDED_PAYMENT_TYPES = "ticket"
DEFAULT_TIMEOUT_SECONDS = 10.0
DEFAULT_WEBHOOK_MAX_AGE_SECONDS = 300.0

_PLACEHOLDER_VALUES = {
    "",
    "tu_access_token",
    "tu_mercadopago_access_token",
    "tu_webhook_secret",
    "tu_mercadopago_webhook_secret",
    "TEST-xxxxxxxx",
    "APP_USR-xxxxxxxx",
}

_PAYMENT_ID_PATTERN = re.compile(r"^[A-Za-z0-9_-]{1,120}$")

_MP_STATUS_MAP = {
    "approved": EstadoPago.APROBADO,
    "pending": EstadoPago.PENDIENTE,
    "in_process": EstadoPago.PENDIENTE,
    "authorized": EstadoPago.PENDIENTE,
    "in_mediation": EstadoPago.PENDIENTE,
    "rejected": EstadoPago.RECHAZADO,
    "cancelled": EstadoPago.RECHAZADO,
    "refunded": EstadoPago.REEMBOLSADO,
    "charged_back": EstadoPago.REEMBOLSADO,
}


class MercadoPagoError(Exception):
    """Error base para la integración con Mercado Pago."""

    def __init__(self, message: str, status_code: int | None = None):
        super().__init__(message)
        self.status_code = status_code


class MercadoPagoNotConfiguredError(MercadoPagoError):
    """Se lanza cuando Mercado Pago no cuenta con credenciales configuradas."""


class MercadoPagoAPIError(MercadoPagoError):
    """Se lanza cuando la API de Mercado Pago responde con error o falla la conexión."""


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


def _parse_excluded_payment_types(raw_value: str) -> list[str]:
    """Convierte una cadena CSV de tipos de pago excluidos en lista limpia."""
    if not raw_value:
        return []
    result = []
    for part in str(raw_value).split(","):
        cleaned = part.strip().lower()
        if cleaned and cleaned not in result:
            result.append(cleaned)
    return result


def get_mercadopago_config() -> dict:
    """Resuelve la configuración activa de Mercado Pago Checkout Pro."""
    access_token = _get_config_value("MERCADOPAGO_ACCESS_TOKEN", "")
    webhook_secret = _get_config_value("MERCADOPAGO_WEBHOOK_SECRET", "")
    frontend_url = (
        _get_config_value("MERCADOPAGO_FRONTEND_URL", DEFAULT_FRONTEND_URL) or DEFAULT_FRONTEND_URL
    ).rstrip("/")
    backend_public_url = _get_config_value("MERCADOPAGO_BACKEND_PUBLIC_URL", "").rstrip("/")
    excluded_raw = _get_config_value(
        "MERCADOPAGO_EXCLUDED_PAYMENT_TYPES",
        DEFAULT_EXCLUDED_PAYMENT_TYPES,
    )
    timeout = _parse_timeout(
        _get_config_value("MERCADOPAGO_TIMEOUT_SECONDS", str(DEFAULT_TIMEOUT_SECONDS))
    )
    webhook_max_age = _parse_timeout(
        _get_config_value("MERCADOPAGO_WEBHOOK_MAX_AGE_SECONDS", str(DEFAULT_WEBHOOK_MAX_AGE_SECONDS))
    )

    return {
        "access_token": access_token,
        "webhook_secret": webhook_secret,
        "webhook_max_age_seconds": webhook_max_age,
        "frontend_url": frontend_url,
        "backend_public_url": backend_public_url,
        "excluded_payment_types": _parse_excluded_payment_types(excluded_raw),
        "timeout": timeout,
    }


def is_mercadopago_configured() -> bool:
    """Indica si el backend cuenta con un Access Token válido de Mercado Pago."""
    cfg = get_mercadopago_config()
    token = cfg["access_token"]
    return token not in _PLACEHOLDER_VALUES


def is_webhook_secret_configured() -> bool:
    """Indica si el secreto HMAC para validar webhooks de Mercado Pago está configurado."""
    cfg = get_mercadopago_config()
    secret = cfg["webhook_secret"]
    return secret not in _PLACEHOLDER_VALUES


def is_sandbox_token(access_token: str | None) -> bool:
    """Determina si el Access Token corresponde explícitamente al prefijo TEST-."""
    return str(access_token or "").strip().startswith("TEST-")


def map_mp_status_to_estado_pago(mp_status: str | None) -> EstadoPago:
    """Traduce el estado devuelto por la API de Mercado Pago al ENUM EstadoPago."""
    key = str(mp_status or "").strip().lower()
    return _MP_STATUS_MAP.get(key, EstadoPago.PENDIENTE)


def build_preference_payload(pedido: dict, config: dict | None = None) -> dict:
    """Construye el payload oficial de Checkout Pro para crear una preferencia de pago."""
    if not isinstance(pedido, dict) or pedido.get("pedido_id") is None:
        raise ValueError("Los datos del pedido son requeridos para crear la preferencia de pago.")

    cfg = config if config is not None else get_mercadopago_config()
    pedido_id = int(pedido["pedido_id"])
    codigo_pedido = pedido.get("codigo_pedido") or f"AG-{pedido_id:04d}"

    detalles = pedido.get("detalles") or []
    items = []
    for idx, detalle in enumerate(detalles, start=1):
        cantidad = int(detalle.get("cantidad") or 0)
        precio_unitario = round(float(detalle.get("precio_unitario") or 0), 2)
        if cantidad < 1 or precio_unitario <= 0:
            raise ValueError("Todos los productos del pedido deben tener cantidad y precio válidos.")
        prod_id = detalle.get("producto_id") or detalle.get("detalle_pedido_id") or idx
        title = str(detalle.get("producto_nombre") or f"Producto #{prod_id}").strip()
        items.append({
            "id": str(prod_id),
            "title": title,
            "quantity": cantidad,
            "unit_price": precio_unitario,
            "currency_id": "MXN",
        })

    if not items:
        monto_total = round(float(pedido.get("monto_total") or 0), 2)
        if monto_total <= 0:
            raise ValueError("El pedido no tiene un monto válido para generar el cobro.")
        items.append({
            "id": str(pedido_id),
            "title": f"Pedido {codigo_pedido} · Las Glorias de Azomalli",
            "quantity": 1,
            "unit_price": monto_total,
            "currency_id": "MXN",
        })

    frontend_url = (cfg.get("frontend_url") or DEFAULT_FRONTEND_URL).rstrip("/")
    order_return_base = f"{frontend_url}/pedidos/{pedido_id}"

    payload = {
        "items": items,
        "external_reference": str(pedido_id),
        "back_urls": {
            "success": f"{order_return_base}?mp_return=success",
            "pending": f"{order_return_base}?mp_return=pending",
            "failure": f"{order_return_base}?mp_return=failure",
        },
    }

    # Mercado Pago exige HTTPS para auto_return; omitirlo en http://localhost evita HTTP 400.
    if frontend_url.lower().startswith("https://"):
        payload["auto_return"] = "approved"

    backend_public_url = str(cfg.get("backend_public_url") or "").rstrip("/")
    if backend_public_url.lower().startswith("https://"):
        payload["notification_url"] = f"{backend_public_url}/api/payments/mercadopago/webhook"

    excluded_types = cfg.get("excluded_payment_types") or []
    if excluded_types:
        payload["payment_methods"] = {
            "excluded_payment_types": [{"id": pt} for pt in excluded_types],
        }

    return payload


def _extract_mp_error_reason(response) -> str:
    """Extrae un mensaje legible desde una respuesta de error HTTP de Mercado Pago."""
    status_code = getattr(response, "status_code", "desconocido")
    message = ""
    cause_desc = ""

    try:
        body = response.json()
        if isinstance(body, dict):
            message = str(body.get("message") or body.get("error") or "").strip()
            causes = body.get("cause")
            if isinstance(causes, list) and causes:
                first_cause = causes[0]
                if isinstance(first_cause, dict):
                    cause_desc = str(first_cause.get("description") or "").strip()
    except Exception:
        pass

    if cause_desc and message and cause_desc.lower() != message.lower():
        return f"Error de Mercado Pago (HTTP {status_code}): {message} ({cause_desc})."
    if cause_desc:
        return f"Error de Mercado Pago (HTTP {status_code}): {cause_desc}."
    if message:
        return f"Error de Mercado Pago (HTTP {status_code}): {message}."
    return f"Error de Mercado Pago (HTTP {status_code})."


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


def create_checkout_preference(pedido: dict) -> dict:
    """Crea una preferencia de pago en Mercado Pago Checkout Pro y retorna su URL real."""
    if not is_mercadopago_configured():
        raise MercadoPagoNotConfiguredError(
            "Mercado Pago no está configurado en el servidor.",
            status_code=503,
        )

    if requests is None:
        raise MercadoPagoAPIError(
            "La librería 'requests' no está instalada en el backend.",
            status_code=503,
        )

    cfg = get_mercadopago_config()
    payload = build_preference_payload(pedido, config=cfg)
    url = f"{MERCADOPAGO_API_BASE_URL}/checkout/preferences"
    headers = {
        "Authorization": f"Bearer {cfg['access_token']}",
        "Content-Type": "application/json",
    }

    try:
        response = requests.post(
            url,
            headers=headers,
            json=payload,
            timeout=cfg["timeout"],
        )
    except Exception as exc:
        if _is_timeout_exception(exc):
            raise MercadoPagoAPIError(
                "Tiempo de espera agotado al contactar a Mercado Pago.",
                status_code=504,
            ) from exc
        raise MercadoPagoAPIError(
            "No se pudo conectar con Mercado Pago.",
            status_code=502,
        ) from exc

    status_code = getattr(response, "status_code", 0)
    if not (200 <= status_code < 300):
        reason = _extract_mp_error_reason(response)
        logger.warning("Fallo al crear preferencia de Mercado Pago: %s", reason)
        raise MercadoPagoAPIError(reason, status_code=status_code)

    try:
        body = response.json()
    except Exception as exc:
        raise MercadoPagoAPIError(
            "Respuesta inválida recibida desde Mercado Pago.",
            status_code=502,
        ) from exc

    if not isinstance(body, dict):
        raise MercadoPagoAPIError(
            "Respuesta inesperada al crear la preferencia de Mercado Pago.",
            status_code=502,
        )

    preference_id = str(body.get("id") or "").strip()
    sandbox = is_sandbox_token(cfg["access_token"])
    checkout_url = str(
        (body.get("sandbox_init_point") or body.get("init_point"))
        if sandbox
        else (body.get("init_point") or "")
    ).strip()

    if not preference_id or not checkout_url:
        raise MercadoPagoAPIError(
            "Mercado Pago no devolvió una URL de checkout válida.",
            status_code=502,
        )

    return {
        "preference_id": preference_id,
        "checkout_url": checkout_url,
        "is_sandbox": sandbox,
    }


def get_payment_by_id(payment_id: str | int) -> dict:
    """Consulta el estado real de un pago directamente en la API de Mercado Pago."""
    cleaned_id = str(payment_id or "").strip()
    if not cleaned_id or not _PAYMENT_ID_PATTERN.match(cleaned_id):
        raise ValueError("El identificador de pago proporcionado no es válido.")

    if not is_mercadopago_configured():
        raise MercadoPagoNotConfiguredError(
            "Mercado Pago no está configurado en el servidor.",
            status_code=503,
        )

    if requests is None:
        raise MercadoPagoAPIError(
            "La librería 'requests' no está instalada en el backend.",
            status_code=503,
        )

    cfg = get_mercadopago_config()
    url = f"{MERCADOPAGO_API_BASE_URL}/v1/payments/{cleaned_id}"
    headers = {
        "Authorization": f"Bearer {cfg['access_token']}",
    }

    try:
        response = requests.get(
            url,
            headers=headers,
            timeout=cfg["timeout"],
        )
    except Exception as exc:
        if _is_timeout_exception(exc):
            raise MercadoPagoAPIError(
                "Tiempo de espera agotado al consultar el pago en Mercado Pago.",
                status_code=504,
            ) from exc
        raise MercadoPagoAPIError(
            "No se pudo consultar el pago en Mercado Pago.",
            status_code=502,
        ) from exc

    status_code = getattr(response, "status_code", 0)
    if not (200 <= status_code < 300):
        reason = _extract_mp_error_reason(response)
        logger.warning("Fallo al consultar pago %s en Mercado Pago: %s", cleaned_id, reason)
        raise MercadoPagoAPIError(reason, status_code=status_code)

    try:
        body = response.json()
    except Exception as exc:
        raise MercadoPagoAPIError(
            "Respuesta inválida al consultar el pago en Mercado Pago.",
            status_code=502,
        ) from exc

    if not isinstance(body, dict):
        raise MercadoPagoAPIError(
            "Formato inesperado en la respuesta del pago de Mercado Pago.",
            status_code=502,
        )

    return body


def verify_webhook_signature(
    x_signature: str | None,
    x_request_id: str | None,
    data_id: str | int | None,
    secret: str | None = None,
    max_age_seconds: float | None = None,
    now: float | None = None,
) -> bool:
    """Valida la firma HMAC-SHA256 oficial enviada por Mercado Pago en el header x-signature.

    Manifest oficial: ``id:{data_id};request-id:{x_request_id};ts:{ts};``
    Exige ``data_id``, ``x_request_id``, ``ts`` dentro de la ventana anti-replay y firma ``v1`` válida.
    """
    cfg = get_mercadopago_config()
    resolved_secret = str(secret).strip() if secret is not None else cfg["webhook_secret"]
    if not resolved_secret or resolved_secret in _PLACEHOLDER_VALUES:
        return False

    if not x_signature:
        return False

    data_id_clean = str(data_id or "").strip().lower()
    req_id_clean = str(x_request_id or "").strip()
    if not data_id_clean or not req_id_clean:
        return False

    parts = {}
    for segment in str(x_signature).split(","):
        if "=" not in segment:
            continue
        key, value = segment.split("=", 1)
        key_clean = key.strip().lower()
        val_clean = value.strip()
        if key_clean and val_clean:
            parts[key_clean] = val_clean

    ts = parts.get("ts")
    v1 = parts.get("v1")
    if not ts or not v1 or not ts.isdigit():
        return False

    # Validar ventana anti-replay (soporta segundos o milisegundos Unix)
    ts_value = float(int(ts))
    if ts_value >= 1e12:
        ts_value = ts_value / 1000.0
    current_ts = float(now) if now is not None else time.time()
    resolved_max_age = (
        float(max_age_seconds)
        if max_age_seconds is not None
        else float(cfg["webhook_max_age_seconds"])
    )
    if resolved_max_age > 0 and abs(current_ts - ts_value) > resolved_max_age:
        return False

    manifest = f"id:{data_id_clean};request-id:{req_id_clean};ts:{ts};"
    expected = hmac.new(
        resolved_secret.encode("utf-8"),
        manifest.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()

    return hmac.compare_digest(expected.lower(), v1.lower())
