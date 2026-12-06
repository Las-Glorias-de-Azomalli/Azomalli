import os
from datetime import timedelta
from dotenv import load_dotenv

load_dotenv()

MIN_SECRET_KEY_LENGTH = 32

# Valores de ejemplo, desarrollo o filtrados que nunca deben usarse fuera de pruebas
INSECURE_SECRET_KEYS = {
    "",
    "dev-secret-key",
    "jwt-dev-secret-key",
    "dev_azomalli_super_secret_key_123",
    "change-me",
    "changeme",
    "secret",
    "xbzofchvaaqff9g0gzppimdk5hmhgmedk3xysi695q4",
    "reemplazar_con_clave_aleatoria_minimo_32_caracteres",
    "reemplazar_con_otra_clave_aleatoria_distinta_min_32_caracteres",
}


def _is_weak_secret(value: str | None) -> bool:
    """Retorna True si el secreto está vacío, es un placeholder conocido o es demasiado corto."""
    cleaned = str(value or "").strip()
    if len(cleaned) < MIN_SECRET_KEY_LENGTH:
        return True
    if cleaned.lower() in INSECURE_SECRET_KEYS:
        return True
    return False


def validate_security_config(config: dict) -> None:
    """Valida en modo fail-fast que SECRET_KEY y JWT_SECRET_KEY sean seguras e independientes.

    En modo TESTING=True permite configuración controlada de pruebas.
    En cualquier otro entorno rechaza el arranque si faltan claves, son débiles o coinciden.
    """
    if config.get("TESTING"):
        return

    secret_key = str(config.get("SECRET_KEY") or "").strip()
    jwt_secret_key = str(config.get("JWT_SECRET_KEY") or "").strip()

    if _is_weak_secret(secret_key):
        raise RuntimeError(
            "Configuración insegura: SECRET_KEY es obligatoria, debe tener al menos "
            f"{MIN_SECRET_KEY_LENGTH} caracteres aleatorios y no puede usar un valor por defecto."
        )

    if _is_weak_secret(jwt_secret_key):
        raise RuntimeError(
            "Configuración insegura: JWT_SECRET_KEY es obligatoria, debe tener al menos "
            f"{MIN_SECRET_KEY_LENGTH} caracteres aleatorios y no puede usar un valor por defecto."
        )

    if secret_key == jwt_secret_key:
        raise RuntimeError(
            "Configuración insegura: JWT_SECRET_KEY debe ser distinta de SECRET_KEY."
        )


def _parse_cors_origins(raw_value: str | None) -> list[str]:
    """Convierte CORS_ALLOWED_ORIGINS en lista limpia de orígenes explícitos (sin comodín '*')."""
    raw = str(raw_value or "").strip()
    if not raw:
        return ["http://localhost:3000", "http://127.0.0.1:3000"]
    origins = []
    for part in raw.split(","):
        cleaned = part.strip().rstrip("/")
        if cleaned and cleaned != "*" and cleaned not in origins:
            origins.append(cleaned)
    return origins or ["http://localhost:3000", "http://127.0.0.1:3000"]


def _build_database_uri() -> str:
    """Construye la URI de conexión a la base de datos.

    Neon provee URLs con el scheme ``postgresql://``, pero SQLAlchemy
    necesita ``postgresql+psycopg://`` para usar el adaptador psycopg 3.
    Esta función realiza la conversión automáticamente y da soporte
    tanto a DATABASE_URL como a DATABASE_URL_POOLED (priorizando pooled
    para la app si está disponible).
    """
    url = os.getenv("DATABASE_URL_POOLED") or os.getenv("DATABASE_URL", "")
    if url.startswith("postgresql://"):
        url = url.replace("postgresql://", "postgresql+psycopg://", 1)
    elif url.startswith("postgres://"):
        url = url.replace("postgres://", "postgresql+psycopg://", 1)
    return url


class Config:
    """Configuración central"""

    APP_ENV = os.getenv("APP_ENV", os.getenv("FLASK_ENV", "production")).strip().lower()

    SECRET_KEY = os.getenv("SECRET_KEY", "").strip()

    SQLALCHEMY_DATABASE_URI = _build_database_uri()
    SQLALCHEMY_TRACK_MODIFICATIONS = False

    # Neon requiere SSL; parámetro sslmode=require en URL,
    SQLALCHEMY_ENGINE_OPTIONS = {
        "pool_recycle": 300,    
        "pool_pre_ping": True,   
    }

    # Configuración de JWT (clave obligatoria e independiente de SECRET_KEY)
    JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY", "").strip()
    JWT_ACCESS_TOKEN_EXPIRES = timedelta(hours=2)

    # Configuración de Cloudinary para subida de imágenes de productos
    CLOUDINARY_URL = os.getenv("CLOUDINARY_URL", "")
    CLOUDINARY_CLOUD_NAME = os.getenv("CLOUDINARY_CLOUD_NAME", "")
    CLOUDINARY_API_KEY = os.getenv("CLOUDINARY_API_KEY", "")
    CLOUDINARY_API_SECRET = os.getenv("CLOUDINARY_API_SECRET", "")
    CLOUDINARY_FOLDER = os.getenv("CLOUDINARY_FOLDER", "azomalli/productos")

    # Configuración de WhatsApp Cloud API (Meta)
    WHATSAPP_ACCESS_TOKEN = os.getenv("WHATSAPP_ACCESS_TOKEN", "")
    WHATSAPP_PHONE_NUMBER_ID = os.getenv("WHATSAPP_PHONE_NUMBER_ID", "")
    WHATSAPP_API_VERSION = os.getenv("WHATSAPP_API_VERSION", "v21.0")
    WHATSAPP_TEMPLATE_ORDER_STATUS = os.getenv(
        "WHATSAPP_TEMPLATE_ORDER_STATUS",
        "pedido_estado_actualizado",
    )
    WHATSAPP_TEMPLATE_LANG = os.getenv("WHATSAPP_TEMPLATE_LANG", "es_MX")
    WHATSAPP_DEFAULT_COUNTRY_CODE = os.getenv("WHATSAPP_DEFAULT_COUNTRY_CODE", "52")
    WHATSAPP_TIMEOUT_SECONDS = os.getenv("WHATSAPP_TIMEOUT_SECONDS", "5")

    # Configuración de CORS restringido a orígenes permitidos (SEC-07)
    CORS_ALLOWED_ORIGINS = _parse_cors_origins(
        os.getenv("CORS_ALLOWED_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000")
    )

    # Configuración de Rate Limiting y Proxy inverso (SEC-09)
    RATELIMIT_ENABLED = os.getenv("RATELIMIT_ENABLED", "true").strip().lower() in ("1", "true", "yes")
    RATELIMIT_STORAGE_URI = os.getenv("RATELIMIT_STORAGE_URI", "memory://").strip() or "memory://"
    RATELIMIT_DEFAULT = os.getenv("RATELIMIT_DEFAULT", "200 per hour").strip()
    TRUST_PROXY_HOPS = int(os.getenv("TRUST_PROXY_HOPS", "0") or 0)

    # Configuración de Mercado Pago (Checkout Pro)
    MERCADOPAGO_ACCESS_TOKEN = os.getenv("MERCADOPAGO_ACCESS_TOKEN", "")
    MERCADOPAGO_WEBHOOK_SECRET = os.getenv("MERCADOPAGO_WEBHOOK_SECRET", "")
    MERCADOPAGO_WEBHOOK_MAX_AGE_SECONDS = os.getenv("MERCADOPAGO_WEBHOOK_MAX_AGE_SECONDS", "300")
    MERCADOPAGO_FRONTEND_URL = os.getenv("MERCADOPAGO_FRONTEND_URL", "http://localhost:3000")
    MERCADOPAGO_BACKEND_PUBLIC_URL = os.getenv("MERCADOPAGO_BACKEND_PUBLIC_URL", "")
    MERCADOPAGO_EXCLUDED_PAYMENT_TYPES = os.getenv("MERCADOPAGO_EXCLUDED_PAYMENT_TYPES", "ticket")
    MERCADOPAGO_TIMEOUT_SECONDS = os.getenv("MERCADOPAGO_TIMEOUT_SECONDS", "10")

    # Configuración de Correo Electrónico (SMTP) y Recuperación de Contraseña
    SMTP_HOST = os.getenv("SMTP_HOST", "smtp.gmail.com")
    SMTP_PORT = os.getenv("SMTP_PORT", "587")
    SMTP_USE_TLS = os.getenv("SMTP_USE_TLS", "true")
    SMTP_USE_SSL = os.getenv("SMTP_USE_SSL", "false")
    SMTP_USERNAME = os.getenv("SMTP_USERNAME", "")
    SMTP_PASSWORD = os.getenv("SMTP_PASSWORD", "")
    SMTP_FROM_EMAIL = os.getenv("SMTP_FROM_EMAIL", os.getenv("SMTP_USERNAME", ""))
    SMTP_FROM_NAME = os.getenv("SMTP_FROM_NAME", "Las Glorias de Azomalli")
    SMTP_TIMEOUT_SECONDS = os.getenv("SMTP_TIMEOUT_SECONDS", "10")
    FRONTEND_URL = os.getenv("FRONTEND_URL", os.getenv("MERCADOPAGO_FRONTEND_URL", "http://localhost:3000"))
    PASSWORD_RESET_TOKEN_MINUTES = os.getenv("PASSWORD_RESET_TOKEN_MINUTES", "15")

    # Límite de tamaño de carga HTTP (6 MB para dar margen a overhead multipart sobre 5 MB)
    MAX_CONTENT_LENGTH = 6 * 1024 * 1024

    # Zona horaria operativa del negocio y reglas de fecha de entrega
    APP_TIMEZONE = os.getenv("APP_TIMEZONE", "America/Mexico_City").strip() or "America/Mexico_City"
    ORDER_MIN_LEAD_DAYS = int(os.getenv("ORDER_MIN_LEAD_DAYS", "0") or 0)
    ORDER_MAX_ADVANCE_DAYS = int(os.getenv("ORDER_MAX_ADVANCE_DAYS", "90") or 90)