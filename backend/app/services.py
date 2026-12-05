"""Servicios de negocio de Azomalli — Consultas a la base de datos."""

import datetime
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
import hashlib
import os
import re
import secrets
from flask import current_app
from flask_jwt_extended import create_access_token
from sqlalchemy import func
from app.database import db
from app.models.producto import Producto
from app.models.persona import Persona
from app.models.cuenta import Cuenta
from app.models.pedido import Pedido
from app.models.detalle_pedido import DetallePedido
from app.models.token_recuperacion import TokenRecuperacion
from app.models.enums import CategoriaProducto, RolDeUsuario, EstadoPedido, MetodoDePago, EstadoPago
from app.mercadopago_service import map_mp_status_to_estado_pago
from app.email_service import get_frontend_base_url, send_password_recovery_email

# Estados que se consideran "en curso" (aún no entregados ni cancelados)
ESTADOS_EN_CURSO = (EstadoPedido.PENDIENTE, EstadoPedido.LISTO_PARA_RECOGER)
_ESTADOS_EN_CURSO_VALUES = {e.value for e in ESTADOS_EN_CURSO}


def get_products(filter_type=None, category=None, only_active=True, status=None, search=None):
    """
    Aplica filtros por estado activo, productos de temporada, categoría ENUM (DULCE/SALADO),
    estado ('active', 'archived', 'all') y término de búsqueda.
    """
    query = Producto.query

    if status:
        status_clean = str(status).strip().lower()
        if status_clean in ('active', 'activo', 'activos'):
            query = query.filter(Producto.activo == True)
        elif status_clean in ('archived', 'archivado', 'archivados', 'inactive', 'inactivo'):
            query = query.filter(Producto.activo == False)
        # si es 'all' o 'todos', no filtramos por activo
    elif only_active:
        query = query.filter_by(activo=True)

    if filter_type == 'seasonal':
        query = query.filter_by(es_temporada=True)

    if category and category.lower() != 'todos':
        cat_clean = category.strip().upper()
        if cat_clean in ('DULCE', 'DULCES', 'PAN DULCE'):
            query = query.filter_by(categoria=CategoriaProducto.DULCE)
        elif cat_clean in ('SALADO', 'SALADOS', 'PAN SALADO'):
            query = query.filter_by(categoria=CategoriaProducto.SALADO)

    if search and str(search).strip():
        term = str(search).strip()
        numeric_id = None
        if term.upper().startswith("PAN-"):
            clean_num = term[4:].strip()
            if clean_num.isdigit():
                numeric_id = int(clean_num)
        elif term.isdigit():
            numeric_id = int(term)

        if numeric_id is not None:
            query = query.filter((Producto.producto_id == numeric_id) | Producto.nombre.ilike(f"%{term}%"))
        else:
            query = query.filter(Producto.nombre.ilike(f"%{term}%") | Producto.descripcion.ilike(f"%{term}%"))

    products = query.order_by(Producto.producto_id.asc()).all()
    return [p.to_dict() for p in products]


def get_product_by_id(producto_id, only_active=False):
    """Obtiene un producto por ID. Si only_active es True, solo retorna si activo=True."""
    query = Producto.query.filter_by(producto_id=int(producto_id))
    if only_active:
        query = query.filter_by(activo=True)
    product = query.first()
    return product.to_dict() if product else None


def create_product(data):
    """Crea un nuevo producto en el catálogo."""
    if not data or not isinstance(data, dict):
        raise ValueError("Los datos del producto son requeridos.")

    nombre = str(data.get("nombre") or "").strip()
    if not nombre:
        raise ValueError("El nombre del producto es obligatorio.")

    descripcion = str(data.get("descripcion") or "").strip()
    if not descripcion:
        raise ValueError("La descripción del producto es obligatoria.")

    precio_raw = data.get("precio_unitario")
    if precio_raw is None:
        raise ValueError("El precio unitario es obligatorio.")
    try:
        precio_val = float(precio_raw)
        if precio_val <= 0:
            raise ValueError("El precio unitario debe ser mayor a 0.")
    except (TypeError, ValueError):
        raise ValueError("El precio unitario debe ser un número válido mayor a 0.")

    cat_raw = str(data.get("categoria") or "").strip().upper()
    if cat_raw in ("DULCE", "PAN DULCE", "DULCES"):
        categoria_enum = CategoriaProducto.DULCE
    elif cat_raw in ("SALADO", "PAN SALADO", "SALADOS"):
        categoria_enum = CategoriaProducto.SALADO
    else:
        raise ValueError(f"Categoría inválida: '{cat_raw}'. Debe ser DULCE o SALADO.")

    imagen_url = data.get("imagen_url")
    if imagen_url:
        imagen_url = str(imagen_url).strip()
    else:
        imagen_url = "/images/placeholder.svg"

    es_personalizable = bool(data.get("es_personalizable", False))
    es_temporada = bool(data.get("es_temporada", False))
    activo = bool(data.get("activo", True))

    sabor = data.get("sabor")
    extra_fields = {}
    for key in ("unidad", "peso", "ingredientes", "alergenos", "distintivos"):
        if key in data and data[key] is not None:
            extra_fields[key] = data[key]

    if extra_fields:
        if isinstance(sabor, dict):
            sabor = {**sabor, **extra_fields}
        elif isinstance(sabor, str):
            sabor = {"opciones": [sabor], **extra_fields}
        else:
            sabor = extra_fields

    nuevo_producto = Producto(
        nombre=nombre,
        descripcion=descripcion,
        precio_unitario=precio_val,
        imagen_url=imagen_url,
        es_personalizable=es_personalizable,
        sabor=sabor,
        topping=data.get("topping"),
        relleno=data.get("relleno"),
        activo=activo,
        categoria=categoria_enum,
        es_temporada=es_temporada
    )

    db.session.add(nuevo_producto)
    db.session.commit()
    return nuevo_producto.to_dict()


def update_product(producto_id, data):
    """Actualiza la información de un producto existente."""
    producto = Producto.query.filter_by(producto_id=int(producto_id)).first()
    if not producto:
        return None

    if "nombre" in data:
        nombre = str(data["nombre"]).strip()
        if not nombre:
            raise ValueError("El nombre del producto no puede estar vacío.")
        producto.nombre = nombre

    if "descripcion" in data:
        desc = str(data["descripcion"]).strip()
        if not desc:
            raise ValueError("La descripción del producto no puede estar vacía.")
        producto.descripcion = desc

    if "precio_unitario" in data:
        try:
            precio = float(data["precio_unitario"])
            if precio <= 0:
                raise ValueError("El precio unitario debe ser mayor a 0.")
            producto.precio_unitario = precio
        except (TypeError, ValueError):
            raise ValueError("El precio unitario debe ser un número válido mayor a 0.")

    if "categoria" in data:
        cat_raw = str(data["categoria"]).strip().upper()
        if cat_raw in ("DULCE", "PAN DULCE", "DULCES"):
            producto.categoria = CategoriaProducto.DULCE
        elif cat_raw in ("SALADO", "PAN SALADO", "SALADOS"):
            producto.categoria = CategoriaProducto.SALADO
        else:
            raise ValueError(f"Categoría inválida: '{cat_raw}'. Debe ser DULCE o SALADO.")

    if "imagen_url" in data:
        producto.imagen_url = str(data["imagen_url"]).strip() if data["imagen_url"] else None

    if "es_personalizable" in data:
        producto.es_personalizable = bool(data["es_personalizable"])

    if "es_temporada" in data:
        producto.es_temporada = bool(data["es_temporada"])

    if "activo" in data:
        producto.activo = bool(data["activo"])

    sabor = data.get("sabor", producto.sabor)
    extra_fields = {}
    for key in ("unidad", "peso", "ingredientes", "alergenos", "distintivos"):
        if key in data and data[key] is not None:
            extra_fields[key] = data[key]

    if extra_fields:
        if isinstance(sabor, dict):
            sabor = {**sabor, **extra_fields}
        elif isinstance(sabor, str):
            sabor = {"opciones": [sabor], **extra_fields}
        else:
            sabor = extra_fields

    if sabor is not None or "sabor" in data or extra_fields:
        producto.sabor = sabor

    if "topping" in data:
        producto.topping = data["topping"]

    if "relleno" in data:
        producto.relleno = data["relleno"]

    db.session.commit()
    return producto.to_dict()


def archive_product(producto_id, archive=True):
    """Archiva (activo=False) o reactiva (activo=True) un producto del catálogo."""
    producto = Producto.query.filter_by(producto_id=int(producto_id)).first()
    if not producto:
        return None

    producto.activo = not bool(archive)
    db.session.commit()
    return producto.to_dict()

_DUMMY_BCRYPT_HASH = None


def _get_dummy_bcrypt_hash() -> str:
    """Genera (una sola vez) un hash bcrypt ficticio para mitigar timing side-channels en login (SEC-09)."""
    global _DUMMY_BCRYPT_HASH
    if _DUMMY_BCRYPT_HASH is None:
        from app import bcrypt
        _DUMMY_BCRYPT_HASH = bcrypt.generate_password_hash("azomalli-dummy-timing-guard").decode("utf-8")
    return _DUMMY_BCRYPT_HASH


def register_account(email, telefono, raw_password, persona_id, rol=RolDeUsuario.CLIENTE):
    """Crea una nueva cuenta validando formato de correo, teléfono, complejidad de contraseña y bcrypt."""
    email_clean = str(email or "").strip().lower()
    if not email_clean or not _EMAIL_REGEX.match(email_clean):
        raise ValueError("Ingresa un correo electrónico válido.")
    if len(email_clean) > 255:
        raise ValueError("El correo electrónico no puede exceder los 255 caracteres.")

    if Cuenta.query.filter(func.lower(Cuenta.email) == email_clean).first():
        raise ValueError("El correo electrónico ya se encuentra registrado.")

    telefono_clean = str(telefono or "").strip()
    if not _PHONE_REGEX.match(telefono_clean):
        raise ValueError("El teléfono debe tener exactamente 10 dígitos numéricos sin espacios ni guiones.")

    _validate_client_password(str(raw_password or ""))

    nueva_cuenta = Cuenta(
        email=email_clean,
        telefono=telefono_clean,
        persona_id=persona_id,
        rol=rol
    )
    nueva_cuenta.set_password(str(raw_password))

    db.session.add(nueva_cuenta)
    db.session.commit()
    return nueva_cuenta.to_dict()


def register_public_client(data: dict):
    """Autorregistro público seguro (SEC-05): crea Persona y Cuenta CLIENTE de forma atómica sin aceptar persona_id ni rol."""
    if not data or not isinstance(data, dict):
        raise ValueError("Los datos de registro son requeridos.")

    sanitized = {
        "nombre": data.get("nombre"),
        "primer_apellido": data.get("primer_apellido"),
        "segundo_apellido": data.get("segundo_apellido"),
        "email": data.get("email"),
        "telefono": data.get("telefono"),
        "password": data.get("password"),
    }
    created = create_client(sanitized)
    cuenta = db.session.get(Cuenta, int(created["cuenta_id"]))
    return cuenta.to_dict()


def revoke_user_sessions(cuenta_id) -> bool:
    """Revoca todos los tokens JWT activos de la cuenta incrementando su token_version (SEC-08)."""
    cuenta = db.session.get(Cuenta, int(cuenta_id))
    if not cuenta:
        return False
    cuenta.revoke_tokens()
    db.session.commit()
    return True


def authenticate_user(email, raw_password):
    """Valida credenciales (case-insensitive y resistente a timing attacks) y retorna el JWT junto con la cuenta."""
    from app import bcrypt

    email_clean = str(email or "").strip().lower()
    raw_pwd_str = str(raw_password or "")

    cuenta = (
        Cuenta.query.filter(func.lower(Cuenta.email) == email_clean).first()
        if email_clean
        else None
    )

    if cuenta is None:
        # Ejecutar bcrypt de respaldo para igualar el tiempo de respuesta cuando el correo no existe
        bcrypt.check_password_hash(_get_dummy_bcrypt_hash(), raw_pwd_str)
        return None, None

    password_valid = cuenta.check_password(raw_pwd_str)
    if not cuenta.activo or not password_valid:
        return None, None

    # Claims de rol y versión de token (tv) para revocación inmediata en BD
    rol_str = cuenta.rol.value if hasattr(cuenta.rol, "value") else str(cuenta.rol)
    additional_claims = {
        "rol": rol_str,
        "tv": int(cuenta.token_version or 1),
    }

    access_token = create_access_token(
        identity=str(cuenta.cuenta_id),
        additional_claims=additional_claims
    )

    return access_token, cuenta.to_dict()


# ── Recuperación de Contraseña ────────────────────────────────────────

DEFAULT_PASSWORD_RESET_TOKEN_MINUTES = 15


class RecoveryTokenError(ValueError):
    """Error específico para tokens de recuperación inválidos, usados o expirados."""

    def __init__(self, message: str, code: str = "INVALID_TOKEN"):
        super().__init__(message)
        self.code = code


class PasswordRecoveryEmailError(RuntimeError):
    """Error lanzado cuando falla el envío SMTP del correo de recuperación."""


def hash_recovery_token(raw_token: str) -> str:
    """Devuelve el hash SHA-256 hexadecimal de un token de recuperación en texto plano."""
    return hashlib.sha256(str(raw_token).encode("utf-8")).hexdigest()


def mask_email(email: str) -> str:
    """Enmascara parcialmente un correo electrónico para mostrar confirmación sin exponer PII."""
    raw = str(email or "").strip()
    if "@" not in raw:
        return "***"
    local, domain = raw.split("@", 1)
    if len(local) <= 1:
        masked_local = f"{local}***"
    elif len(local) <= 3:
        masked_local = f"{local[0]}***"
    else:
        masked_local = f"{local[:2]}***{local[-1]}"
    return f"{masked_local}@{domain}"


def _get_recovery_token_ttl_minutes() -> int:
    """Obtiene la vigencia en minutos de los tokens de recuperación."""
    raw = None
    try:
        raw = current_app.config.get("PASSWORD_RESET_TOKEN_MINUTES")
    except RuntimeError:
        raw = None
    if raw is None:
        raw = os.getenv("PASSWORD_RESET_TOKEN_MINUTES", str(DEFAULT_PASSWORD_RESET_TOKEN_MINUTES))
    try:
        minutes = int(str(raw).strip())
        return minutes if minutes > 0 else DEFAULT_PASSWORD_RESET_TOKEN_MINUTES
    except (TypeError, ValueError):
        return DEFAULT_PASSWORD_RESET_TOKEN_MINUTES


def _ensure_utc(dt: datetime.datetime) -> datetime.datetime:
    """Normaliza un datetime a UTC aware (compatible con PostgreSQL y SQLite)."""
    if dt.tzinfo is None:
        return dt.replace(tzinfo=datetime.timezone.utc)
    return dt.astimezone(datetime.timezone.utc)


def _is_recovery_token_expired(fecha_expiracion: datetime.datetime, now: datetime.datetime | None = None) -> bool:
    """Determina si la fecha de expiración del token ya venció."""
    now_utc = _ensure_utc(now or datetime.datetime.now(datetime.timezone.utc))
    exp_utc = _ensure_utc(fecha_expiracion)
    return exp_utc <= now_utc


def _get_active_recovery_token_record(raw_token: str) -> TokenRecuperacion:
    """Busca y valida un registro activo de TokenRecuperacion a partir del token en claro."""
    clean_token = str(raw_token or "").strip()
    if not clean_token:
        raise RecoveryTokenError("El enlace de recuperación no es válido.", code="INVALID_TOKEN")

    token_hash = hash_recovery_token(clean_token)
    record = TokenRecuperacion.query.filter_by(token=token_hash).first()
    if not record:
        raise RecoveryTokenError(
            "El enlace de recuperación no es válido o no existe.",
            code="INVALID_TOKEN",
        )

    if record.utilizado:
        raise RecoveryTokenError(
            "Este enlace de recuperación ya fue utilizado. Solicita uno nuevo.",
            code="USED_TOKEN",
        )

    if _is_recovery_token_expired(record.fecha_expiracion):
        raise RecoveryTokenError(
            "El enlace de recuperación ha expirado. Solicita uno nuevo.",
            code="EXPIRED_TOKEN",
        )

    cuenta = record.cuenta
    if not cuenta or not cuenta.activo:
        raise RecoveryTokenError(
            "La cuenta asociada no se encuentra disponible para recuperación.",
            code="INACTIVE_ACCOUNT",
        )

    return record


def request_password_recovery(email: str, frontend_base_url: str | None = None) -> dict:
    """Inicia el flujo de recuperación de contraseña generando un token de un solo uso y enviando correo.

    Para evitar enumeración de correos, si la cuenta no existe o está inactiva no lanza error
    y retorna ``{"email_sent": False}``.
    """
    normalized_email = str(email or "").strip().lower()
    if not normalized_email or not _EMAIL_REGEX.match(normalized_email):
        raise ValueError("Ingresa un correo electrónico válido.")

    cuenta = Cuenta.query.filter(func.lower(Cuenta.email) == normalized_email).first()
    if not cuenta or not cuenta.activo:
        return {"email_sent": False}

    # Invalidar tokens previos no utilizados de esta misma cuenta
    TokenRecuperacion.query.filter_by(
        cuenta_id=cuenta.cuenta_id,
        utilizado=False,
    ).update({"utilizado": True}, synchronize_session="fetch")

    ttl_minutes = _get_recovery_token_ttl_minutes()
    raw_token = secrets.token_urlsafe(32)
    token_hash = hash_recovery_token(raw_token)
    expires_at = datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(minutes=ttl_minutes)

    nuevo_token = TokenRecuperacion(
        token=token_hash,
        fecha_expiracion=expires_at,
        utilizado=False,
        cuenta_id=cuenta.cuenta_id,
    )
    db.session.add(nuevo_token)
    db.session.flush()

    base_url = (frontend_base_url or get_frontend_base_url()).rstrip("/")
    reset_url = f"{base_url}/restablecer-contrasena?token={raw_token}"

    nombre = (
        cuenta.persona.nombre
        if (cuenta.persona and cuenta.persona.nombre)
        else cuenta.email.split("@")[0]
    )

    send_result = send_password_recovery_email(
        to_email=cuenta.email,
        nombre=nombre,
        reset_url=reset_url,
        expiration_minutes=ttl_minutes,
    )

    if not send_result.get("sent"):
        db.session.rollback()
        raise PasswordRecoveryEmailError(
            send_result.get("reason")
            or "No fue posible enviar el correo de recuperación en este momento."
        )

    db.session.commit()
    return {
        "email_sent": True,
        "expires_in_minutes": ttl_minutes,
    }


def validate_recovery_token(raw_token: str) -> dict:
    """Valida si un token de recuperación sigue vigente y listo para usarse."""
    record = _get_active_recovery_token_record(raw_token)
    return {
        "valid": True,
        "email_masked": mask_email(record.cuenta.email),
        "expires_at": _ensure_utc(record.fecha_expiracion).isoformat(),
    }


def reset_password_with_token(raw_token: str, new_password: str, confirm_password: str | None = None) -> dict:
    """Valida el token de recuperación, actualiza la contraseña con Bcrypt, revoca JWT previos y quema el token."""
    record = _get_active_recovery_token_record(raw_token)

    password_str = str(new_password or "")
    _validate_client_password(password_str)

    if confirm_password is not None and password_str != str(confirm_password):
        raise ValueError("Las contraseñas no coinciden.")

    cuenta = record.cuenta
    cuenta.set_password(password_str)
    # Revocar sesiones JWT previas al restablecer la contraseña (SEC-08 / SEC-19)
    cuenta.revoke_tokens()
    record.utilizado = True

    # Invalidar cualquier otro token pendiente de esta cuenta
    TokenRecuperacion.query.filter(
        TokenRecuperacion.cuenta_id == cuenta.cuenta_id,
        TokenRecuperacion.utilizado == False,
    ).update({"utilizado": True}, synchronize_session="fetch")

    db.session.commit()
    return {
        "cuenta_id": cuenta.cuenta_id,
        "email": cuenta.email,
    }


_PRODUCT_METADATA_KEYS = {"unidad", "peso", "ingredientes", "alergenos", "distintivos"}

# Catálogo oficial de respaldo para productos personalizables sin configuración propia por campo
DEFAULT_CUSTOMIZATION_OPTIONS = {
    "sabor": {
        "vainilla": ("Vainilla", Decimal("0.00")),
        "chocolate": ("Chocolate", Decimal("0.00")),
        "fresa": ("Fresa", Decimal("0.00")),
    },
    "topping": {
        "sin topping": ("Sin topping", Decimal("0.00")),
        "chispas": ("Chispas", Decimal("3.00")),
        "nuez": ("Nuez", Decimal("6.00")),
        "coco": ("Coco", Decimal("4.00")),
    },
    "relleno": {
        "sin relleno": ("Sin relleno", Decimal("0.00")),
        "crema pastelera": ("Crema pastelera", Decimal("7.00")),
        "chocolate": ("Chocolate", Decimal("7.00")),
    },
}


def _to_decimal_money(value) -> Decimal:
    """Convierte un valor numérico a Decimal monetario de 2 decimales finito y no negativo."""
    try:
        dec = Decimal(str(value))
    except (InvalidOperation, TypeError, ValueError):
        raise ValueError("Valor monetario inválido.")
    if not dec.is_finite() or dec < Decimal("0.00"):
        raise ValueError("El valor monetario debe ser un número finito mayor o igual a 0.")
    return dec.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def _extract_option_catalog(raw_field) -> dict[str, tuple[str, Decimal]]:
    """Extrae el catálogo oficial {clave_normalizada: (etiqueta_canonica, extra_decimal)} desde Producto JSONB."""
    catalog: dict[str, tuple[str, Decimal]] = {}

    def _register(entry):
        if isinstance(entry, str):
            label = entry.strip()
            if label:
                catalog[label.lower()] = (label, Decimal("0.00"))
        elif isinstance(entry, dict):
            label = str(
                entry.get("label") or entry.get("opcion") or entry.get("nombre") or ""
            ).strip()
            if label:
                extra_raw = entry.get("extra", 0)
                extra_val = _to_decimal_money(extra_raw if extra_raw is not None else 0)
                catalog[label.lower()] = (label, extra_val)

    if isinstance(raw_field, list):
        for entry in raw_field:
            _register(entry)
    elif isinstance(raw_field, dict):
        opts = raw_field.get("opciones") if isinstance(raw_field.get("opciones"), list) else (
            raw_field.get("options") if isinstance(raw_field.get("options"), list) else None
        )
        if opts is not None:
            for entry in opts:
                _register(entry)
        else:
            for key, val in raw_field.items():
                if key not in _PRODUCT_METADATA_KEYS and isinstance(val, str):
                    _register(val)

    return catalog


def _extract_selected_option_label(opt, field_name: str) -> str | None:
    """Obtiene la etiqueta elegida por el cliente ignorando precios/extras suministrados en la petición."""
    if opt is None or opt == "":
        return None
    if isinstance(opt, str):
        cleaned = opt.strip()
        return cleaned or None
    if isinstance(opt, dict):
        for key in ("opcion", field_name, "label", "nombre"):
            val = opt.get(key)
            if isinstance(val, str) and val.strip():
                return val.strip()
        return None
    cleaned = str(opt).strip()
    return cleaned or None


def _resolve_customization_option(producto_field, raw_selected, field_name: str, es_personalizable: bool):
    """Valida la opción seleccionada contra el catálogo oficial del producto y calcula su costo extra en servidor."""
    selected_label = _extract_selected_option_label(raw_selected, field_name)
    if selected_label is None:
        return None, Decimal("0.00")

    if not es_personalizable:
        raise ValueError(f"El producto no admite personalización de '{field_name}'.")

    catalog = _extract_option_catalog(producto_field)
    if not catalog:
        catalog = DEFAULT_CUSTOMIZATION_OPTIONS.get(field_name, {})

    matched = catalog.get(selected_label.lower())
    if matched is None:
        raise ValueError(f"Opción de {field_name} no válida para este producto: '{selected_label}'.")

    canonical_label, extra_cost = matched
    normalized = {field_name: canonical_label, "opcion": canonical_label}
    if extra_cost > Decimal("0.00"):
        normalized["extra"] = float(extra_cost)
    return normalized, extra_cost


def create_order(cuenta_id, items, fecha_entrega, lugar_entrega="Panadería · recogida sin costo", pago="EFECTIVO"):
    """
    Crea un nuevo pedido asociado a la cuenta del usuario logeado.
    Admite pago en EFECTIVO o TRANSFERENCIA (Mercado Pago Checkout Pro).
    Valida y almacena las opciones de personalización seleccionadas (JSONB) en DetallePedido.
    """
    cuenta = db.session.get(Cuenta, int(cuenta_id))
    if not cuenta or not cuenta.activo:
        raise ValueError("La cuenta de usuario no existe o se encuentra desactivada.")

    # Validar que el método de pago sea EFECTIVO o TRANSFERENCIA
    pago_str = str(pago).strip().upper() if pago else ""
    if hasattr(pago, "value"):
        pago_str = pago.value.upper()

    if pago_str == MetodoDePago.EFECTIVO.value:
        pago_enum = MetodoDePago.EFECTIVO
        estado_pago_inicial = EstadoPago.NO_APLICA
    elif pago_str == MetodoDePago.TRANSFERENCIA.value:
        pago_enum = MetodoDePago.TRANSFERENCIA
        estado_pago_inicial = EstadoPago.PENDIENTE
    else:
        raise ValueError("Método de pago no permitido. Usa EFECTIVO o TRANSFERENCIA.")

    if not items or not isinstance(items, list) or len(items) == 0:
        raise ValueError("El pedido debe contener al menos un producto.")

    # Validar fecha de entrega
    if not fecha_entrega:
        raise ValueError("La fecha de entrega es obligatoria.")

    if isinstance(fecha_entrega, str):
        try:
            parsed_fecha_entrega = datetime.date.fromisoformat(fecha_entrega.split("T")[0])
        except (ValueError, TypeError):
            raise ValueError("Formato de fecha de entrega inválido (se esperaba YYYY-MM-DD).")
    elif isinstance(fecha_entrega, datetime.date):
        parsed_fecha_entrega = fecha_entrega
    else:
        raise ValueError("Formato de fecha de entrega no válido.")

    lugar = (lugar_entrega or "Panadería · recogida sin costo").strip()
    if not lugar:
        raise ValueError("El lugar de entrega es obligatorio.")

    # Crear la cabecera del Pedido
    nuevo_pedido = Pedido(
        cuenta_id=cuenta.cuenta_id,
        fecha_pedido=datetime.date.today(),
        fecha_entrega=parsed_fecha_entrega,
        lugar_entrega=lugar,
        estado=EstadoPedido.PENDIENTE,
        pago=pago_enum,
        estado_pago=estado_pago_inicial,
        monto_total=Decimal("0.00")
    )
    db.session.add(nuevo_pedido)
    db.session.flush()

    total_calculado = Decimal("0.00")

    for item in items:
        if not isinstance(item, dict):
            raise ValueError("Cada elemento del pedido debe ser un objeto válido.")

        prod_id = item.get("producto_id")
        if not prod_id:
            raise ValueError("Cada elemento del pedido debe incluir un producto_id.")

        try:
            prod_id_int = int(prod_id)
        except (TypeError, ValueError):
            raise ValueError("El producto_id debe ser un entero válido.")

        producto = Producto.query.filter_by(producto_id=prod_id_int, activo=True).first()
        if not producto:
            raise ValueError(f"El producto con ID {prod_id} no existe o no está activo.")

        try:
            cantidad = int(item.get("cantidad", item.get("quantity", 1)))
        except (TypeError, ValueError):
            raise ValueError("La cantidad de cada producto debe ser un entero mayor a 0.")
        if cantidad < 1:
            raise ValueError("La cantidad de cada producto debe ser mayor a 0.")

        # Validar personalizaciones y calcular precio exclusivamente en servidor (ignorando precio_unitario del cliente)
        sabor_opt, sabor_extra = _resolve_customization_option(
            producto.sabor, item.get("sabor"), "sabor", bool(producto.es_personalizable)
        )
        topping_opt, topping_extra = _resolve_customization_option(
            producto.topping, item.get("topping"), "topping", bool(producto.es_personalizable)
        )
        relleno_opt, relleno_extra = _resolve_customization_option(
            producto.relleno, item.get("relleno"), "relleno", bool(producto.es_personalizable)
        )

        precio_base = _to_decimal_money(producto.precio_unitario)
        precio_unitario = (
            precio_base + sabor_extra + topping_extra + relleno_extra
        ).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

        notas_val = item.get("notas")
        if notas_val:
            notas_val = str(notas_val)[:1000]

        detalle = DetallePedido(
            Pedido_pedido_id=nuevo_pedido.pedido_id,
            Producto_producto_id=producto.producto_id,
            cantidad=cantidad,
            precio_unitario=precio_unitario,
            sabor=sabor_opt,
            topping=topping_opt,
            relleno=relleno_opt,
            notas=notas_val
        )
        db.session.add(detalle)
        total_calculado += precio_unitario * cantidad

    nuevo_pedido.monto_total = total_calculado.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    db.session.commit()

    return nuevo_pedido.to_dict()


def get_orders_by_user(cuenta_id=None, estado=None, include_all=False):
    """Retorna el listado de pedidos realizados por una cuenta, o todos los pedidos si include_all=True."""
    query = Pedido.query
    if not include_all and cuenta_id is not None:
        query = query.filter_by(cuenta_id=int(cuenta_id))
    if estado:
        estado_clean = str(estado).strip().upper()
        if estado_clean in ("CURSO", "EN CURSO", "EN_CURSO"):
            query = query.filter(Pedido.estado.in_(ESTADOS_EN_CURSO))
        elif hasattr(EstadoPedido, estado_clean):
            query = query.filter(Pedido.estado == EstadoPedido[estado_clean])
    pedidos = (
        query
        .order_by(Pedido.fecha_entrega.desc(), Pedido.pedido_id.desc())
        .all()
    )
    return [p.to_dict() for p in pedidos]


def get_order_by_id(pedido_id, cuenta_id=None):
    """Obtiene un pedido por su identificador primario."""
    query = Pedido.query.filter_by(pedido_id=int(pedido_id))
    if cuenta_id is not None:
        query = query.filter_by(cuenta_id=int(cuenta_id))
    pedido = query.first()
    return pedido.to_dict() if pedido else None


# Estados desde los que ya no se permite cambiar (el pedido terminó su ciclo)
ESTADOS_TERMINALES = (EstadoPedido.ENTREGADO, EstadoPedido.CANCELADO)


class TransicionEstadoInvalida(Exception):
    """El pedido está en un estado terminal y no admite el cambio solicitado."""


def update_order_status(pedido_id, nuevo_estado):
    """
    Cambia el estado de un pedido (uso administrativo).

    - Lanza ValueError si `nuevo_estado` no es un valor válido de EstadoPedido.
    - Retorna None si el pedido no existe.
    - Si el estado solicitado es el actual, retorna el pedido sin cambios.
    - Lanza TransicionEstadoInvalida si el pedido está ENTREGADO o CANCELADO.
    """
    estado_clean = str(nuevo_estado or "").strip().upper()
    try:
        estado_enum = EstadoPedido(estado_clean)
    except ValueError:
        validos = ", ".join(e.value for e in EstadoPedido)
        raise ValueError(f"Estado inválido: '{nuevo_estado}'. Valores permitidos: {validos}.")

    pedido = db.session.get(Pedido, int(pedido_id))
    if not pedido:
        return None

    estado_actual = EstadoPedido(pedido.estado.value if hasattr(pedido.estado, "value") else str(pedido.estado))
    if estado_actual == estado_enum:
        return pedido.to_dict()

    if estado_actual in ESTADOS_TERMINALES:
        raise TransicionEstadoInvalida(
            f"El pedido AG-{pedido.pedido_id:04d} ya está {estado_actual.value} y no puede cambiar de estado."
        )

    pedido.estado = estado_enum
    db.session.commit()
    return pedido.to_dict()


def attach_mp_preference(pedido_id, preference_id):
    """Guarda el identificador de preferencia de Mercado Pago asociado a un pedido."""
    pedido = db.session.get(Pedido, int(pedido_id))
    if not pedido:
        return None
    pedido.mp_preference_id = str(preference_id).strip()
    db.session.commit()
    return pedido.to_dict()


def _parse_mp_datetime(raw_value):
    """Parsea una fecha ISO-8601 de Mercado Pago a datetime UTC naive para PostgreSQL."""
    if not raw_value:
        return None
    try:
        parsed = datetime.datetime.fromisoformat(str(raw_value).replace("Z", "+00:00"))
        if parsed.tzinfo is not None:
            parsed = parsed.astimezone(datetime.timezone.utc).replace(tzinfo=None)
        return parsed
    except (TypeError, ValueError):
        return None


def sync_order_payment_from_mp(payment_data, expected_pedido_id=None):
    """Sincroniza el estado de pago de un Pedido a partir de los datos reales de Mercado Pago.

    - Verifica que ``external_reference`` corresponda a un pedido válido (y coincida con
      ``expected_pedido_id`` si se proporciona).
    - Valida consistencia del monto pagado cuando ``transaction_amount`` está presente.
    - Es idempotente: no sobrescribe ``fecha_pago`` ni degrada un pago ya aprobado ante
      notificaciones repetidas o intentos rechazados previos.
    """
    if not isinstance(payment_data, dict):
        raise ValueError("Los datos del pago de Mercado Pago son inválidos.")

    ext_ref = str(payment_data.get("external_reference") or "").strip()
    if not ext_ref or not ext_ref.isdigit():
        raise ValueError("El pago de Mercado Pago no contiene una referencia de pedido válida.")

    pedido_id = int(ext_ref)
    if expected_pedido_id is not None and pedido_id != int(expected_pedido_id):
        raise ValueError("El pago consultado no corresponde al pedido especificado.")

    pedido = db.session.get(Pedido, pedido_id)
    if not pedido:
        return None

    pago_actual = pedido.pago.value if hasattr(pedido.pago, "value") else str(pedido.pago)
    if pago_actual != MetodoDePago.TRANSFERENCIA.value:
        raise ValueError("El pedido no corresponde a un pago en línea con Mercado Pago.")

    currency_id = str(payment_data.get("currency_id") or "").strip().upper()
    if currency_id != "MXN":
        raise ValueError("La moneda del pago reportado por Mercado Pago no corresponde a MXN.")

    tx_amount = payment_data.get("transaction_amount")
    if tx_amount is None:
        raise ValueError("El pago de Mercado Pago no incluye el monto de la transacción.")
    try:
        paid_amount = _to_decimal_money(tx_amount)
    except ValueError:
        raise ValueError("El monto reportado por Mercado Pago no es válido.")

    expected_amount = _to_decimal_money(pedido.monto_total or 0)
    if abs(paid_amount - expected_amount) > Decimal("0.01"):
        raise ValueError("El monto del pago no coincide con el total del pedido.")

    mp_payment_id = str(payment_data.get("id") or "").strip() or None
    mp_status = str(payment_data.get("status") or "").strip().lower() or None
    nuevo_estado_pago = map_mp_status_to_estado_pago(mp_status)

    estado_pedido_actual = (
        pedido.estado.value if hasattr(pedido.estado, "value") else str(pedido.estado)
    )
    if (
        estado_pedido_actual == EstadoPedido.CANCELADO.value
        and nuevo_estado_pago != EstadoPago.REEMBOLSADO
    ):
        raise ValueError("No se puede aplicar o actualizar un pago sobre un pedido cancelado.")

    estado_actual_raw = (
        pedido.estado_pago.value
        if hasattr(pedido.estado_pago, "value")
        else (str(pedido.estado_pago) if pedido.estado_pago is not None else EstadoPago.NO_APLICA.value)
    )
    estado_actual = EstadoPago(estado_actual_raw)

    # Idempotencia: si ya está aprobado con el mismo pago, no sobrescribir fecha_pago
    if (
        estado_actual == EstadoPago.APROBADO
        and nuevo_estado_pago == EstadoPago.APROBADO
        and mp_payment_id
        and pedido.mp_payment_id == mp_payment_id
    ):
        return pedido.to_dict()

    # Proteger un pago ya aprobado contra webhooks tardíos de intentos anteriores fallidos/pendientes
    if estado_actual == EstadoPago.APROBADO and nuevo_estado_pago in (
        EstadoPago.PENDIENTE,
        EstadoPago.RECHAZADO,
    ):
        return pedido.to_dict()

    pedido.estado_pago = nuevo_estado_pago
    if mp_payment_id:
        pedido.mp_payment_id = mp_payment_id
    if mp_status:
        pedido.mp_payment_status = mp_status

    if nuevo_estado_pago == EstadoPago.APROBADO and pedido.fecha_pago is None:
        pedido.fecha_pago = (
            _parse_mp_datetime(payment_data.get("date_approved"))
            or datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None)
        )

    db.session.commit()
    return pedido.to_dict()


# ── Dashboard de Administración ───────────────────────────────────────

DASHBOARD_DIAS_POR_DEFECTO = 7
DASHBOARD_MAX_DIAS = 92


def _parse_iso_date(value, field_name):
    """Convierte 'YYYY-MM-DD' en date o lanza ValueError con un mensaje claro."""
    try:
        return datetime.date.fromisoformat(str(value).strip())
    except (TypeError, ValueError):
        raise ValueError(f"El parámetro '{field_name}' debe tener formato YYYY-MM-DD.")


def parse_dashboard_range(desde=None, hasta=None, today=None):
    """
    Resuelve el rango del dashboard.
    Por defecto: los últimos 7 días terminando hoy. Valida formato, orden y tamaño máximo.
    """
    today = today or datetime.date.today()
    fecha_hasta = _parse_iso_date(hasta, "hasta") if hasta else today
    fecha_desde = (
        _parse_iso_date(desde, "desde")
        if desde
        else fecha_hasta - datetime.timedelta(days=DASHBOARD_DIAS_POR_DEFECTO - 1)
    )

    if fecha_desde > fecha_hasta:
        raise ValueError("La fecha 'desde' no puede ser posterior a 'hasta'.")
    if (fecha_hasta - fecha_desde).days + 1 > DASHBOARD_MAX_DIAS:
        raise ValueError(f"El rango no puede exceder {DASHBOARD_MAX_DIAS} días.")

    return fecha_desde, fecha_hasta


def _estado_str(estado):
    return estado.value if hasattr(estado, "value") else str(estado)


def get_admin_dashboard(desde=None, hasta=None, today=None):
    """
    Construye los datos del dashboard administrativo para el rango [desde, hasta]
    tomando como referencia la fecha en que se recibió el pedido (fecha_pedido).

    Importe, pedidos, piezas, clientes compradores y top de productos excluyen CANCELADO.
    "En curso" = PENDIENTE + LISTO_PARA_RECOGER.
    """
    fecha_desde, fecha_hasta = parse_dashboard_range(desde, hasta, today=today)

    en_rango = (Pedido.fecha_pedido >= fecha_desde, Pedido.fecha_pedido <= fecha_hasta)
    no_cancelado = Pedido.estado != EstadoPedido.CANCELADO

    # Ventas agrupadas por día (sin cancelados)
    filas_dia = (
        db.session.query(
            Pedido.fecha_pedido,
            func.coalesce(func.sum(Pedido.monto_total), 0),
            func.count(Pedido.pedido_id),
        )
        .filter(*en_rango, no_cancelado)
        .group_by(Pedido.fecha_pedido)
        .all()
    )
    ventas_map = {fecha: (float(importe or 0), int(n or 0)) for fecha, importe, n in filas_dia}

    ventas_por_dia = []
    dia = fecha_desde
    while dia <= fecha_hasta:
        importe, n = ventas_map.get(dia, (0.0, 0))
        ventas_por_dia.append({"fecha": dia.isoformat(), "importe": round(importe, 2), "pedidos": n})
        dia += datetime.timedelta(days=1)

    importe_total = round(sum(v["importe"] for v in ventas_por_dia), 2)
    pedidos_total = sum(v["pedidos"] for v in ventas_por_dia)

    # Conteo por estado (todos los estados del rango)
    conteo_estados = {e.value: 0 for e in EstadoPedido}
    for estado, n in (
        db.session.query(Pedido.estado, func.count(Pedido.pedido_id))
        .filter(*en_rango)
        .group_by(Pedido.estado)
        .all()
    ):
        conteo_estados[_estado_str(estado)] = int(n)

    piezas_total = (
        db.session.query(func.coalesce(func.sum(DetallePedido.cantidad), 0))
        .join(Pedido, DetallePedido.Pedido_pedido_id == Pedido.pedido_id)
        .filter(*en_rango, no_cancelado)
        .scalar()
    )

    clientes_compradores = (
        db.session.query(func.count(func.distinct(Pedido.cuenta_id)))
        .filter(*en_rango, no_cancelado)
        .scalar()
    )

    # Productos más pedidos (por piezas; desempate por importe)
    piezas_col = func.sum(DetallePedido.cantidad)
    importe_col = func.sum(DetallePedido.cantidad * DetallePedido.precio_unitario)
    productos_q = (
        db.session.query(
            Producto.producto_id,
            Producto.nombre,
            Producto.imagen_url,
            piezas_col.label("piezas"),
            importe_col.label("importe"),
        )
        .join(DetallePedido, DetallePedido.Producto_producto_id == Producto.producto_id)
        .join(Pedido, DetallePedido.Pedido_pedido_id == Pedido.pedido_id)
        .filter(*en_rango, no_cancelado)
        .group_by(Producto.producto_id, Producto.nombre, Producto.imagen_url)
    )
    productos_distintos = productos_q.count()
    top_productos = [
        {
            "producto_id": pid,
            "nombre": nombre,
            "imagen_url": imagen_url,
            "piezas": int(piezas or 0),
            "importe": round(float(importe or 0), 2),
        }
        for pid, nombre, imagen_url, piezas, importe in (
            productos_q
            .order_by(piezas_col.desc(), importe_col.desc(), Producto.producto_id.asc())
            .limit(3)
            .all()
        )
    ]

    # Pedidos más recientes del rango (cualquier estado)
    recientes = (
        Pedido.query
        .filter(*en_rango)
        .order_by(Pedido.fecha_pedido.desc(), Pedido.pedido_id.desc())
        .limit(5)
        .all()
    )
    pedidos_recientes = []
    for p in recientes:
        d = p.to_dict()
        pedidos_recientes.append({
            key: d[key]
            for key in (
                "pedido_id", "codigo_pedido", "cliente_nombre", "fecha_pedido",
                "fecha_entrega", "estado", "monto_total", "total_piezas",
            )
        })

    en_preparacion = conteo_estados[EstadoPedido.PENDIENTE.value]
    listos = conteo_estados[EstadoPedido.LISTO_PARA_RECOGER.value]

    return {
        "rango": {"desde": fecha_desde.isoformat(), "hasta": fecha_hasta.isoformat()},
        "kpis": {
            "importe": importe_total,
            "pedidos": pedidos_total,
            "piezas": int(piezas_total or 0),
            "cancelados": conteo_estados[EstadoPedido.CANCELADO.value],
            "en_curso": en_preparacion + listos,
            "en_preparacion": en_preparacion,
            "listos_para_recoger": listos,
            "clientes_compradores": int(clientes_compradores or 0),
            "productos_distintos": int(productos_distintos or 0),
        },
        "ventas_por_dia": ventas_por_dia,
        "top_productos": top_productos,
        "pedidos_recientes": pedidos_recientes,
    }


# ── Módulo de Clientes (Administración) ───────────────────────────────

_EMAIL_REGEX = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
_PHONE_REGEX = re.compile(r"^\d{10}$")


def _validate_client_password(raw_password: str):
    """Valida que la contraseña tenga al menos 8 caracteres con letras y números."""
    if not raw_password or len(raw_password) < 8:
        raise ValueError("La contraseña debe tener al menos 8 caracteres.")
    has_letter = any(ch.isalpha() for ch in raw_password)
    has_digit = any(ch.isdigit() for ch in raw_password)
    if not (has_letter and has_digit):
        raise ValueError("La contraseña debe incluir letras y números.")


def _serialize_client(cuenta: Cuenta, include_orders: bool = True):
    """Construye la representación completa de un cliente junto con el resumen de sus pedidos."""
    persona = cuenta.persona
    nombre = persona.nombre if persona else ""
    primer_apellido = persona.primer_apellido if persona else ""
    segundo_apellido = persona.segundo_apellido if persona else None
    nombre_completo = " ".join(
        part for part in (nombre, primer_apellido, segundo_apellido) if part
    ).strip() or cuenta.email

    pedidos_ordenados = sorted(
        list(cuenta.pedidos or []),
        key=lambda p: (p.fecha_pedido or datetime.date.min, p.pedido_id),
        reverse=True,
    )

    total_pedidos = len(pedidos_ordenados)
    pedidos_en_curso = sum(
        1
        for p in pedidos_ordenados
        if (p.estado.value if hasattr(p.estado, "value") else str(p.estado)) in _ESTADOS_EN_CURSO_VALUES
    )
    importe_total = round(
        sum(
            float(p.monto_total or 0.0)
            for p in pedidos_ordenados
            if (p.estado.value if hasattr(p.estado, "value") else str(p.estado)) != EstadoPedido.CANCELADO.value
        ),
        2,
    )

    ultimo_pedido = None
    if pedidos_ordenados:
        latest = pedidos_ordenados[0]
        fecha_ref = latest.fecha_pedido or latest.fecha_entrega
        ultimo_pedido = fecha_ref.isoformat() if fecha_ref else None

    data = {
        "cuenta_id": cuenta.cuenta_id,
        "codigo_cliente": f"CLI-{cuenta.cuenta_id:03d}",
        "persona_id": cuenta.persona_id,
        "nombre": nombre,
        "primer_apellido": primer_apellido,
        "segundo_apellido": segundo_apellido,
        "nombre_completo": nombre_completo,
        "email": cuenta.email,
        "telefono": cuenta.telefono,
        "rol": cuenta.rol.value if hasattr(cuenta.rol, "value") else str(cuenta.rol),
        "activo": bool(cuenta.activo) if cuenta.activo is not None else True,
        "fecha_registro": persona.fecha_registro.isoformat() if (persona and persona.fecha_registro) else None,
        "total_pedidos": total_pedidos,
        "pedidos_en_curso": pedidos_en_curso,
        "importe_total": importe_total,
        "ultimo_pedido": ultimo_pedido,
    }

    if include_orders:
        data["pedidos"] = [
            {
                "pedido_id": p.pedido_id,
                "codigo_pedido": f"AG-{p.pedido_id:04d}",
                "fecha_pedido": p.fecha_pedido.isoformat() if p.fecha_pedido else None,
                "fecha_entrega": p.fecha_entrega.isoformat() if p.fecha_entrega else None,
                "lugar_entrega": p.lugar_entrega,
                "estado": p.estado.value if hasattr(p.estado, "value") else str(p.estado),
                "pago": p.pago.value if hasattr(p.pago, "value") else str(p.pago),
                "estado_pago": (
                    p.estado_pago.value
                    if hasattr(p.estado_pago, "value")
                    else (str(p.estado_pago) if p.estado_pago is not None else EstadoPago.NO_APLICA.value)
                ),
                "monto_total": float(p.monto_total) if p.monto_total is not None else 0.0,
                "total_piezas": sum(d.cantidad for d in p.detalles) if p.detalles else 0,
            }
            for p in pedidos_ordenados
        ]

    return data


def get_clients(search=None, filter_type=None, status=None):
    """Lista las cuentas con rol CLIENTE con métricas de pedidos, estado (activo/desactivado), búsqueda y filtros."""
    query = (
        Cuenta.query
        .join(Persona, Cuenta.persona_id == Persona.persona_id)
        .filter(Cuenta.rol == RolDeUsuario.CLIENTE)
    )

    if status and str(status).strip():
        st = str(status).strip().lower()
        if st in ("active", "activo", "activos"):
            query = query.filter(Cuenta.activo == True)
        elif st in ("inactive", "archived", "desactivado", "desactivados", "archivado", "archivados"):
            query = query.filter(Cuenta.activo == False)

    cuentas = query.order_by(Cuenta.cuenta_id.desc()).all()

    clients = [_serialize_client(c, include_orders=True) for c in cuentas]

    if search and str(search).strip():
        term = str(search).strip().lower()
        clients = [
            c for c in clients
            if (
                term in c["nombre_completo"].lower()
                or term in c["email"].lower()
                or term in str(c["telefono"] or "").lower()
                or term in c["codigo_cliente"].lower()
                or term == str(c["cuenta_id"])
            )
        ]

    if filter_type and str(filter_type).strip():
        flt = str(filter_type).strip().lower()
        if flt in ("with_orders", "con_pedidos"):
            clients = [c for c in clients if c["total_pedidos"] > 0]
        elif flt in ("without_orders", "sin_pedidos"):
            clients = [c for c in clients if c["total_pedidos"] == 0]
        elif flt in ("in_progress", "en_curso"):
            clients = [c for c in clients if c["pedidos_en_curso"] > 0]

    return clients


def get_client_by_id(cuenta_id):
    """Obtiene el perfil detallado de un cliente por su cuenta_id."""
    cuenta = (
        Cuenta.query
        .filter_by(cuenta_id=int(cuenta_id), rol=RolDeUsuario.CLIENTE)
        .first()
    )
    if not cuenta:
        return None
    return _serialize_client(cuenta, include_orders=True)


def create_client(data):
    """Crea una nueva Persona y Cuenta con rol CLIENTE validando todos los campos."""
    if not data or not isinstance(data, dict):
        raise ValueError("Los datos del cliente son requeridos.")

    nombre = str(data.get("nombre") or "").strip()
    if not nombre:
        raise ValueError("El nombre es obligatorio.")
    if len(nombre) > 100:
        raise ValueError("El nombre no puede exceder los 100 caracteres.")

    primer_apellido = str(data.get("primer_apellido") or "").strip()
    if not primer_apellido:
        raise ValueError("El primer apellido es obligatorio.")
    if len(primer_apellido) > 50:
        raise ValueError("El primer apellido no puede exceder los 50 caracteres.")

    segundo_apellido_raw = data.get("segundo_apellido")
    segundo_apellido = str(segundo_apellido_raw).strip() if segundo_apellido_raw is not None else ""
    segundo_apellido = segundo_apellido or None
    if segundo_apellido and len(segundo_apellido) > 50:
        raise ValueError("El segundo apellido no puede exceder los 50 caracteres.")

    email = str(data.get("email") or "").strip().lower()
    if not email or not _EMAIL_REGEX.match(email):
        raise ValueError("Ingresa un correo electrónico válido.")
    if len(email) > 255:
        raise ValueError("El correo electrónico no puede exceder los 255 caracteres.")

    if Cuenta.query.filter(func.lower(Cuenta.email) == email).first():
        raise ValueError("El correo electrónico ya se encuentra registrado.")

    telefono = str(data.get("telefono") or "").strip()
    if not _PHONE_REGEX.match(telefono):
        raise ValueError("El teléfono debe tener exactamente 10 dígitos numéricos sin espacios ni guiones.")

    raw_password = str(data.get("password") or "")
    _validate_client_password(raw_password)

    nueva_persona = Persona(
        nombre=nombre,
        primer_apellido=primer_apellido,
        segundo_apellido=segundo_apellido,
        fecha_registro=datetime.date.today(),
    )
    db.session.add(nueva_persona)
    db.session.flush()

    nueva_cuenta = Cuenta(
        email=email,
        telefono=telefono,
        rol=RolDeUsuario.CLIENTE,
        persona_id=nueva_persona.persona_id,
    )
    nueva_cuenta.set_password(raw_password)

    db.session.add(nueva_cuenta)
    db.session.commit()
    return _serialize_client(nueva_cuenta, include_orders=True)


def update_client(cuenta_id, data):
    """Actualiza los datos personales y de contacto de un cliente existente sin alterar sus pedidos."""
    if not data or not isinstance(data, dict):
        raise ValueError("Los datos a actualizar son requeridos.")

    cuenta = (
        Cuenta.query
        .filter_by(cuenta_id=int(cuenta_id), rol=RolDeUsuario.CLIENTE)
        .first()
    )
    if not cuenta:
        return None

    persona = cuenta.persona

    if "nombre" in data:
        nombre = str(data.get("nombre") or "").strip()
        if not nombre:
            raise ValueError("El nombre es obligatorio.")
        if len(nombre) > 100:
            raise ValueError("El nombre no puede exceder los 100 caracteres.")
        persona.nombre = nombre

    if "primer_apellido" in data:
        primer_apellido = str(data.get("primer_apellido") or "").strip()
        if not primer_apellido:
            raise ValueError("El primer apellido es obligatorio.")
        if len(primer_apellido) > 50:
            raise ValueError("El primer apellido no puede exceder los 50 caracteres.")
        persona.primer_apellido = primer_apellido

    if "segundo_apellido" in data:
        seg_raw = data.get("segundo_apellido")
        seg_clean = str(seg_raw).strip() if seg_raw is not None else ""
        if len(seg_clean) > 50:
            raise ValueError("El segundo apellido no puede exceder los 50 caracteres.")
        persona.segundo_apellido = seg_clean or None

    if "email" in data:
        email = str(data.get("email") or "").strip().lower()
        if not email or not _EMAIL_REGEX.match(email):
            raise ValueError("Ingresa un correo electrónico válido.")
        if len(email) > 255:
            raise ValueError("El correo electrónico no puede exceder los 255 caracteres.")
        existing = (
            Cuenta.query
            .filter(func.lower(Cuenta.email) == email, Cuenta.cuenta_id != cuenta.cuenta_id)
            .first()
        )
        if existing:
            raise ValueError("El correo electrónico ya se encuentra registrado.")
        cuenta.email = email

    if "telefono" in data:
        telefono = str(data.get("telefono") or "").strip()
        if not _PHONE_REGEX.match(telefono):
            raise ValueError("El teléfono debe tener exactamente 10 dígitos numéricos sin espacios ni guiones.")
        cuenta.telefono = telefono

    if "password" in data and data.get("password") is not None and str(data.get("password")) != "":
        raw_password = str(data.get("password"))
        _validate_client_password(raw_password)
        cuenta.set_password(raw_password)
        cuenta.revoke_tokens()

    db.session.commit()
    return _serialize_client(cuenta, include_orders=True)


def set_client_active(cuenta_id, active: bool):
    """
    Desactiva (activo=False) o reactiva (activo=True) la cuenta de un cliente.
    Conserva intactos todos sus pedidos y datos para poder restablecer la cuenta en el futuro.
    """
    cuenta = (
        Cuenta.query
        .filter_by(cuenta_id=int(cuenta_id), rol=RolDeUsuario.CLIENTE)
        .first()
    )
    if not cuenta:
        return None

    cuenta.activo = bool(active)
    if not cuenta.activo:
        cuenta.revoke_tokens()
        TokenRecuperacion.query.filter_by(cuenta_id=cuenta.cuenta_id).delete(synchronize_session="fetch")

    db.session.commit()
    return _serialize_client(cuenta, include_orders=True)
