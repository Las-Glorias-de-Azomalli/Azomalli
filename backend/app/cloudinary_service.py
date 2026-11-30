"""Servicio de validación y subida de imágenes de productos a Cloudinary."""

import io
import os
from urllib.parse import urlparse

from flask import current_app

try:
    import cloudinary
    import cloudinary.uploader
except ImportError:  # pragma: no cover
    cloudinary = None

MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024  # 5 MB
ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
ALLOWED_MIME_TYPES = {"image/jpeg", "image/jpg", "image/png", "image/webp"}
_PLACEHOLDER_VALUES = {"", "tu_cloud_name", "tu_api_key", "tu_api_secret"}


class CloudinaryConfigError(RuntimeError):
    """Error cuando Cloudinary no está configurado en el backend."""


class ImageValidationError(ValueError):
    """Error cuando el archivo adjunto no cumple las reglas de validación."""


def _resolve_cloudinary_credentials():
    """Resuelve credenciales desde CLOUDINARY_URL o variables individuales."""
    cfg = current_app.config if current_app else {}

    cloudinary_url = (cfg.get("CLOUDINARY_URL") or os.getenv("CLOUDINARY_URL") or "").strip()
    if cloudinary_url:
        parsed = urlparse(cloudinary_url)
        if parsed.scheme != "cloudinary" or not parsed.hostname or not parsed.username or not parsed.password:
            raise CloudinaryConfigError(
                "La variable CLOUDINARY_URL tiene un formato inválido. "
                "Debe seguir el formato cloudinary://<api_key>:<api_secret>@<cloud_name>."
            )
        cloud_name = parsed.hostname
        api_key = parsed.username
        api_secret = parsed.password
    else:
        cloud_name = (cfg.get("CLOUDINARY_CLOUD_NAME") or os.getenv("CLOUDINARY_CLOUD_NAME") or "").strip()
        api_key = (cfg.get("CLOUDINARY_API_KEY") or os.getenv("CLOUDINARY_API_KEY") or "").strip()
        api_secret = (cfg.get("CLOUDINARY_API_SECRET") or os.getenv("CLOUDINARY_API_SECRET") or "").strip()

    if (
        cloud_name in _PLACEHOLDER_VALUES
        or api_key in _PLACEHOLDER_VALUES
        or api_secret in _PLACEHOLDER_VALUES
    ):
        raise CloudinaryConfigError(
            "Cloudinary no está configurado en el backend. "
            "Define CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY y CLOUDINARY_API_SECRET "
            "(o CLOUDINARY_URL) en el archivo .env."
        )

    folder = (cfg.get("CLOUDINARY_FOLDER") or os.getenv("CLOUDINARY_FOLDER") or "azomalli/productos").strip()
    return {
        "cloud_name": cloud_name,
        "api_key": api_key,
        "api_secret": api_secret,
        "folder": folder or "azomalli/productos",
    }


def _has_valid_image_signature(file_bytes: bytes) -> bool:
    """Valida firma binaria (magic bytes) para JPEG, PNG o WEBP."""
    if len(file_bytes) < 12:
        return False
    # JPEG
    if file_bytes[:3] == b"\xff\xd8\xff":
        return True
    # PNG
    if file_bytes[:8] == b"\x89PNG\r\n\x1a\n":
        return True
    # WEBP (RIFF....WEBP)
    if file_bytes[:4] == b"RIFF" and file_bytes[8:12] == b"WEBP":
        return True
    return False


def validate_image_file(file_storage) -> bytes:
    """Valida extensión, tipo MIME, tamaño máximo (5 MB) y cabecera binaria del archivo."""
    if file_storage is None or not getattr(file_storage, "filename", ""):
        raise ImageValidationError("Debes adjuntar una imagen para subirla.")

    filename = str(file_storage.filename).strip()
    _, ext = os.path.splitext(filename.lower())
    if ext not in ALLOWED_EXTENSIONS:
        raise ImageValidationError("Formato no soportado. Usa una imagen JPG, PNG o WEBP.")

    mimetype = (getattr(file_storage, "mimetype", "") or "").lower().strip()
    if mimetype and mimetype not in ALLOWED_MIME_TYPES and mimetype != "application/octet-stream":
        raise ImageValidationError("Tipo de archivo inválido. Solo se permiten imágenes JPG, PNG o WEBP.")

    file_bytes = file_storage.read(MAX_IMAGE_SIZE_BYTES + 1)
    if not file_bytes:
        raise ImageValidationError("El archivo de imagen está vacío.")

    if len(file_bytes) > MAX_IMAGE_SIZE_BYTES:
        raise ImageValidationError("La imagen excede el tamaño máximo permitido de 5 MB.")

    if not _has_valid_image_signature(file_bytes):
        raise ImageValidationError("El archivo no corresponde a una imagen JPG, PNG o WEBP válida.")

    return file_bytes


def upload_product_image(file_storage) -> dict:
    """Valida el archivo adjunto y lo sube a Cloudinary retornando su secure_url."""
    file_bytes = validate_image_file(file_storage)
    creds = _resolve_cloudinary_credentials()

    if cloudinary is None:
        raise CloudinaryConfigError(
            "El paquete 'cloudinary' no está instalado en el backend. "
            "Ejecuta 'pip install -r requirements.txt'."
        )

    result = cloudinary.uploader.upload(
        io.BytesIO(file_bytes),
        cloud_name=creds["cloud_name"],
        api_key=creds["api_key"],
        api_secret=creds["api_secret"],
        folder=creds["folder"],
        resource_type="image",
        unique_filename=True,
        overwrite=False,
    )

    secure_url = result.get("secure_url") or result.get("url")
    if not secure_url:
        raise RuntimeError("Cloudinary no devolvió una URL válida para la imagen subida.")

    return {
        "url": secure_url,
        "public_id": result.get("public_id"),
    }
