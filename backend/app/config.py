import os
from datetime import timedelta
from dotenv import load_dotenv

load_dotenv()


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

    SECRET_KEY = os.getenv("SECRET_KEY", "dev-secret-key")

    SQLALCHEMY_DATABASE_URI = _build_database_uri()
    SQLALCHEMY_TRACK_MODIFICATIONS = False

    # Neon requiere SSL; parámetro sslmode=require en URL,
    SQLALCHEMY_ENGINE_OPTIONS = {
        "pool_recycle": 300,    
        "pool_pre_ping": True,   
    }

    # Configuración de JWT
    JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY", os.getenv("SECRET_KEY", "jwt-dev-secret-key"))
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

    # Configuración de Mercado Pago (Checkout Pro)
    MERCADOPAGO_ACCESS_TOKEN = os.getenv("MERCADOPAGO_ACCESS_TOKEN", "")
    MERCADOPAGO_WEBHOOK_SECRET = os.getenv("MERCADOPAGO_WEBHOOK_SECRET", "")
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