"""Servicio desacoplado de envío de correos transaccionales (SMTP) para Las Glorias de Azomalli.

Soporta envío seguro por STARTTLS (puerto 587, Gmail por defecto) o SSL (puerto 465),
renderizando las plantillas HTML alojadas en ``backend/templates/``.
"""

import logging
import os
import smtplib
from email.header import Header
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from email.utils import formataddr

from flask import current_app, render_template
from jinja2 import Environment, FileSystemLoader, select_autoescape

logger = logging.getLogger(__name__)

DEFAULT_SMTP_HOST = "smtp.gmail.com"
DEFAULT_SMTP_PORT = 587
DEFAULT_SMTP_FROM_NAME = "Las Glorias de Azomalli"
DEFAULT_SMTP_TIMEOUT_SECONDS = 10.0
DEFAULT_FRONTEND_URL = "http://localhost:3000"
DEFAULT_RECOVERY_TEMPLATE = "password_recovery_email.html"

_PLACEHOLDER_VALUES = {
    "",
    "tu_correo@gmail.com",
    "tu_password_correo",
    "tu_app_password",
    "correo@ejemplo.com",
}

_BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
_TEMPLATES_DIR = os.path.join(_BACKEND_DIR, "templates")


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


def _parse_bool(raw_value: str, default: bool = False) -> bool:
    """Convierte un valor textual de configuración en booleano."""
    cleaned = str(raw_value or "").strip().lower()
    if cleaned in ("1", "true", "yes", "si", "sí", "on"):
        return True
    if cleaned in ("0", "false", "no", "off"):
        return False
    return default


def _parse_int(raw_value: str, default: int) -> int:
    """Convierte un valor textual a entero positivo con respaldo seguro."""
    try:
        value = int(str(raw_value).strip())
        return value if value > 0 else default
    except (TypeError, ValueError):
        return default


def _parse_timeout(raw_value: str) -> float:
    """Convierte el timeout configurado a float positivo con respaldo seguro."""
    try:
        value = float(str(raw_value).strip())
        return value if value > 0 else DEFAULT_SMTP_TIMEOUT_SECONDS
    except (TypeError, ValueError):
        return DEFAULT_SMTP_TIMEOUT_SECONDS


def get_smtp_config() -> dict:
    """Resuelve la configuración activa del servidor SMTP."""
    host = _get_config_value("SMTP_HOST", DEFAULT_SMTP_HOST) or DEFAULT_SMTP_HOST
    port = _parse_int(_get_config_value("SMTP_PORT", str(DEFAULT_SMTP_PORT)), DEFAULT_SMTP_PORT)
    use_ssl = _parse_bool(_get_config_value("SMTP_USE_SSL", "false"), default=(port == 465))
    use_tls = _parse_bool(_get_config_value("SMTP_USE_TLS", "true"), default=(not use_ssl))
    username = _get_config_value("SMTP_USERNAME", "")
    password = _get_config_value("SMTP_PASSWORD", "")
    from_email = _get_config_value("SMTP_FROM_EMAIL", "") or username
    from_name = _get_config_value("SMTP_FROM_NAME", DEFAULT_SMTP_FROM_NAME) or DEFAULT_SMTP_FROM_NAME
    timeout = _parse_timeout(_get_config_value("SMTP_TIMEOUT_SECONDS", str(DEFAULT_SMTP_TIMEOUT_SECONDS)))

    return {
        "host": host,
        "port": port,
        "use_ssl": use_ssl,
        "use_tls": use_tls,
        "username": username,
        "password": password,
        "from_email": from_email,
        "from_name": from_name,
        "timeout": timeout,
    }


def get_frontend_base_url() -> str:
    """Obtiene la URL base del frontend para construir enlaces de recuperación."""
    url = (
        _get_config_value("FRONTEND_URL", "")
        or _get_config_value("MERCADOPAGO_FRONTEND_URL", "")
        or DEFAULT_FRONTEND_URL
    )
    return url.rstrip("/")


def is_smtp_configured() -> bool:
    """Indica si el backend cuenta con credenciales SMTP válidas para enviar correos."""
    cfg = get_smtp_config()
    return (
        bool(cfg["host"])
        and cfg["username"] not in _PLACEHOLDER_VALUES
        and cfg["password"] not in _PLACEHOLDER_VALUES
        and cfg["from_email"] not in _PLACEHOLDER_VALUES
    )


def render_password_recovery_html(
    *,
    nombre: str,
    email: str,
    reset_url: str,
    expiration_minutes: int = 15,
) -> str:
    """Renderiza la plantilla HTML ``backend/templates/password_recovery_email.html``."""
    context = {
        "nombre": (nombre or "Cliente").strip() or "Cliente",
        "email": email,
        "reset_url": reset_url,
        "expiration_minutes": int(expiration_minutes),
    }

    try:
        return render_template(DEFAULT_RECOVERY_TEMPLATE, **context)
    except RuntimeError:
        env = Environment(
            loader=FileSystemLoader(_TEMPLATES_DIR),
            autoescape=select_autoescape(["html", "xml"]),
        )
        template = env.get_template(DEFAULT_RECOVERY_TEMPLATE)
        return template.render(**context)


def build_password_recovery_plain_text(
    *,
    nombre: str,
    email: str,
    reset_url: str,
    expiration_minutes: int = 15,
) -> str:
    """Genera la versión en texto plano del correo de recuperación de contraseña."""
    display_name = (nombre or "Cliente").strip() or "Cliente"
    return (
        f"Las Glorias de Azomalli — Recuperación de contraseña\n\n"
        f"Hola {display_name},\n\n"
        f"Recibimos una solicitud para restablecer la contraseña de tu cuenta ({email}).\n\n"
        f"Abre el siguiente enlace para crear una nueva contraseña:\n"
        f"{reset_url}\n\n"
        f"Por tu seguridad, este enlace es de un solo uso y expirará en {int(expiration_minutes)} minutos.\n\n"
        f"Si no solicitaste este cambio, puedes ignorar este correo de forma segura.\n\n"
        f"De nuestras manos a tu mesa.\n"
        f"Las Glorias de Azomalli"
    )


def send_password_recovery_email(
    *,
    to_email: str,
    nombre: str,
    reset_url: str,
    expiration_minutes: int = 15,
) -> dict:
    """Envía el correo de recuperación de contraseña usando SMTP.

    Retorna siempre ``{"sent": bool, "reason": str | None}`` sin lanzar excepciones no controladas.
    """
    if not is_smtp_configured():
        return {
            "sent": False,
            "reason": "El servicio de correo SMTP no está configurado en el servidor.",
        }

    cfg = get_smtp_config()

    try:
        html_body = render_password_recovery_html(
            nombre=nombre,
            email=to_email,
            reset_url=reset_url,
            expiration_minutes=expiration_minutes,
        )
        text_body = build_password_recovery_plain_text(
            nombre=nombre,
            email=to_email,
            reset_url=reset_url,
            expiration_minutes=expiration_minutes,
        )

        msg = MIMEMultipart("alternative")
        msg["Subject"] = str(Header("Restablece tu contraseña · Las Glorias de Azomalli", "utf-8"))
        msg["From"] = formataddr((str(Header(cfg["from_name"], "utf-8")), cfg["from_email"]))
        msg["To"] = to_email

        msg.attach(MIMEText(text_body, "plain", "utf-8"))
        msg.attach(MIMEText(html_body, "html", "utf-8"))

        if cfg["use_ssl"]:
            with smtplib.SMTP_SSL(cfg["host"], cfg["port"], timeout=cfg["timeout"]) as server:
                server.ehlo()
                server.login(cfg["username"], cfg["password"])
                server.sendmail(cfg["from_email"], [to_email], msg.as_string())
        else:
            with smtplib.SMTP(cfg["host"], cfg["port"], timeout=cfg["timeout"]) as server:
                server.ehlo()
                if cfg["use_tls"]:
                    server.starttls()
                    server.ehlo()
                server.login(cfg["username"], cfg["password"])
                server.sendmail(cfg["from_email"], [to_email], msg.as_string())

        logger.info("Correo de recuperación enviado exitosamente a %s", to_email)
        return {"sent": True, "reason": None}

    except smtplib.SMTPAuthenticationError as exc:
        logger.warning("Error de autenticación SMTP al enviar recuperación: %s", exc)
        return {
            "sent": False,
            "reason": "Error de autenticación con el servidor de correo SMTP.",
        }
    except (smtplib.SMTPException, OSError, TimeoutError) as exc:
        logger.warning("Error SMTP al enviar correo de recuperación a %s: %s", to_email, exc)
        return {
            "sent": False,
            "reason": "No se pudo enviar el correo de recuperación en este momento.",
        }
    except Exception as exc:
        logger.exception("Error inesperado al enviar correo de recuperación: %s", exc)
        return {
            "sent": False,
            "reason": "Error inesperado al procesar el envío del correo de recuperación.",
        }
