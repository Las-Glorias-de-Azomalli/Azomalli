"""Script para poblar la base de datos con los productos iniciales si está vacía.

Reglas de seguridad (SEC-03):
- El sembrado de cuentas demo/E2E solo se habilita de forma explícita cuando
  ALLOW_DEMO_SEED=true y APP_ENV pertenece a entornos no productivos (development/dev/test/e2e).
- Para entornos productivos, el alta del administrador inicial debe realizarse mediante
  variables de entorno (INITIAL_ADMIN_EMAIL e INITIAL_ADMIN_PASSWORD), nunca con contraseñas fijas.
"""
import datetime
import os
import sys
import unicodedata
from app import create_app
from app.database import db
from app.models.producto import Producto
from app.models.persona import Persona
from app.models.cuenta import Cuenta
from app.models.enums import CategoriaProducto, RolDeUsuario
from app.services import _validate_client_password

_NON_PROD_ENVS = {"development", "dev", "test", "testing", "e2e"}


def is_demo_seed_allowed() -> bool:
    """Retorna True únicamente si el entorno es explícitamente no productivo y ALLOW_DEMO_SEED=true."""
    allow_flag = os.getenv("ALLOW_DEMO_SEED", "").strip().lower() in ("1", "true", "yes")
    app_env = os.getenv("APP_ENV", os.getenv("FLASK_ENV", "production")).strip().lower()
    return allow_flag and app_env in _NON_PROD_ENVS


INITIAL_PRODUCTS = [
    {
        "nombre": "Pay de Frutos Rojos",
        "descripcion": (
            "Pay artesanal de masa quebrada dorada con enrejado tradicional y relleno "
            "jugoso de frutos rojos cocidos lentamente, equilibrado entre dulzor y acidez."
        ),
        "precio_unitario": 35.00,
        "imagen_url": "/images/panes/pay.jpg",
        "es_personalizable": True,
        "sabor": {
            "opciones": ["Frutos rojos", "Piña", "Manzana", "Zarzamora"],
            "unidad": "Pieza",
            "peso": "140 g por pieza",
            "ingredientes": "Harina de trigo, mantequilla, frutos rojos naturales, azúcar, huevo y toque de vainilla.",
            "alergenos": ["Gluten (trigo)", "Leche", "Huevo"],
            "distintivos": ["100% casero", "Hecho a mano"],
        },
        "topping": None,
        "relleno": None,
        "activo": True,
        "categoria": CategoriaProducto.DULCE,
        "es_temporada": False,
    },
    {
        "nombre": "Concha de mantequilla",
        "descripcion": (
            "Clásica concha de miga esponjosa y aromática elaborada con mantequilla pura, "
            "coronada con costra crujiente craquelada de vainilla horneada al punto."
        ),
        "precio_unitario": 22.00,
        "imagen_url": "/images/panes/concha.jpg",
        "es_personalizable": True,
        "sabor": {
            "opciones": ["Vainilla", "Chocolate", "Fresa"],
            "unidad": "Pieza",
            "peso": "95 g por pieza",
            "ingredientes": "Harina de trigo, mantequilla pura, leche entera, huevo, azúcar glass, levadura y extracto de vainilla.",
            "alergenos": ["Gluten (trigo)", "Leche", "Huevo"],
            "distintivos": ["100% casero", "Hecho a mano"],
        },
        "topping": {"opciones": ["Sin topping", "Chispas", "Nuez", "Coco"]},
        "relleno": {"opciones": ["Sin relleno", "Crema pastelera", "Chocolate"]},
        "activo": True,
        "categoria": CategoriaProducto.DULCE,
        "es_temporada": False,
    },
    {
        "nombre": "Pan Integral",
        "descripcion": (
            "Pan de caja artesanal de harina integral y semillas selectas de linaza, girasol "
            "y avena; corteza ligeramente dorada y miga tierna ideal para el desayuno diario."
        ),
        "precio_unitario": 60.00,
        "imagen_url": "/images/panes/pan_integral.jpg",
        "es_personalizable": False,
        "sabor": {
            "unidad": "Pieza",
            "peso": "550 g por hogaza",
            "ingredientes": "Harina integral de trigo, harina de trigo, mezcla de semillas (girasol, linaza, ajonjolí), avena, miel de abeja, aceite vegetal, levadura y sal de mar.",
            "alergenos": ["Gluten (trigo)"],
            "distintivos": ["100% casero", "Hecho a mano"],
        },
        "topping": None,
        "relleno": None,
        "activo": True,
        "categoria": CategoriaProducto.SALADO,
        "es_temporada": False,
    },
    {
        "nombre": "Roles de Canela",
        "descripcion": (
            "Espiral tierno de masa brioche enrollado con mantequilla, azúcar mascabado "
            "y canela de Ceilán, terminado con un baño sedoso de glaseado de vainilla."
        ),
        "precio_unitario": 24.00,
        "imagen_url": "/images/panes/rol_de_canela.jpg",
        "es_personalizable": False,
        "sabor": {
            "unidad": "Pieza",
            "peso": "115 g por pieza",
            "ingredientes": "Harina de trigo, mantequilla, azúcar mascabado, canela molida, leche, huevo, levadura y glaseado de vainilla.",
            "alergenos": ["Gluten (trigo)", "Leche", "Huevo"],
            "distintivos": ["100% casero", "Hecho a mano"],
        },
        "topping": None,
        "relleno": None,
        "activo": True,
        "categoria": CategoriaProducto.DULCE,
        "es_temporada": True,
    },
    {
        "nombre": "Bollitos Integrales",
        "descripcion": (
            "Par de bollitos suaves de masa integral artesanal, ligeramente dulces y "
            "espolvoreados con ajonjolí dorado tostado en horno de piedra."
        ),
        "precio_unitario": 18.00,
        "imagen_url": "/images/panes/bollos.jpg",
        "es_personalizable": False,
        "sabor": {
            "unidad": "Paquete",
            "peso": "150 g (2 piezas)",
            "ingredientes": "Harina integral de trigo, leche, mantequilla, huevo, azúcar morena, ajonjolí, levadura y sal.",
            "alergenos": ["Gluten (trigo)", "Leche", "Huevo"],
            "distintivos": ["100% casero", "Hecho a mano"],
        },
        "topping": None,
        "relleno": None,
        "activo": True,
        "categoria": CategoriaProducto.DULCE,
        "es_temporada": False,
    },
    {
        "nombre": "Garras de Oso",
        "descripcion": (
            "Hojaldre dorado en forma tradicional de garra, relleno de queso crema dulce "
            "y terminado con glaseado ligero y láminas crujientes de almendra tostada."
        ),
        "precio_unitario": 24.00,
        "imagen_url": "/images/panes/garra_de_oso.jpg",
        "es_personalizable": False,
        "sabor": {
            "unidad": "Pieza",
            "peso": "110 g por pieza",
            "ingredientes": "Harina de trigo, mantequilla laminada, queso crema, almendra fileteada, azúcar, huevo y vainilla.",
            "alergenos": ["Gluten (trigo)", "Leche", "Huevo", "Frutos secos"],
            "distintivos": ["100% casero", "Hecho a mano"],
        },
        "topping": None,
        "relleno": None,
        "activo": True,
        "categoria": CategoriaProducto.DULCE,
        "es_temporada": False,
    },
    {
        "nombre": "Pan de Mantequilla",
        "descripcion": (
            "Hogaza rebanada de brioche ultra suave preparada con mantequilla pura de rancho, "
            "coronada con una línea dorada de crema de mantequilla y cristales de azúcar."
        ),
        "precio_unitario": 45.00,
        "imagen_url": "/images/panes/pan_mantequilla.jpg",
        "es_personalizable": True,
        "sabor": {
            "opciones": ["Mantequilla", "Naranja"],
            "unidad": "Pieza",
            "peso": "320 g por pieza",
            "ingredientes": "Harina de trigo, mantequilla pura de rancho, huevo fresco, leche, azúcar refinada, levadura y esencia natural.",
            "alergenos": ["Gluten (trigo)", "Leche", "Huevo"],
            "distintivos": ["100% casero", "Hecho a mano"],
        },
        "topping": {"opciones": ["Sin topping", "Fresas", "Nuez", "Glaseado"]},
        "relleno": None,
        "activo": True,
        "categoria": CategoriaProducto.DULCE,
        "es_temporada": True,
    },
    {
        "nombre": "Sándwich Clásico",
        "descripcion": (
            "Emparedado fresco en rebanadas de nuestro pan integral con semillas, relleno de "
            "pechuga de pavo, queso suave, lechuga crujiente, jitomate maduro y pepino."
        ),
        "precio_unitario": 38.00,
        "imagen_url": "/images/panes/sandwich_clasico.jpg",
        "es_personalizable": False,
        "sabor": {
            "unidad": "Pieza",
            "peso": "220 g por pieza",
            "ingredientes": "Pan integral multigrano artesanal, pechuga de pavo, queso manchego suave, lechuga italiana, jitomate, pepino y aderezo ligero de la casa.",
            "alergenos": ["Gluten (trigo)", "Leche", "Huevo"],
            "distintivos": ["100% casero", "Hecho a mano"],
        },
        "topping": None,
        "relleno": None,
        "activo": True,
        "categoria": CategoriaProducto.SALADO,
        "es_temporada": False,
    },
    {
        "nombre": "Abanico de Chocolate",
        "descripcion": (
            "Hojaldre artesanal laminado y abierto en abanico, horneado hasta lograr capas "
            "doradas y crujientes con azúcar cristal y borde bañado en chocolate semiamargo."
        ),
        "precio_unitario": 24.00,
        "imagen_url": "/images/panes/abanico.jpg",
        "es_personalizable": False,
        "sabor": {
            "unidad": "Pieza",
            "peso": "85 g por pieza",
            "ingredientes": "Harina de trigo, mantequilla laminada, cobertura de chocolate semiamargo, azúcar cristal y sal.",
            "alergenos": ["Gluten (trigo)", "Leche"],
            "distintivos": ["100% casero", "Hecho a mano"],
        },
        "topping": None,
        "relleno": None,
        "activo": True,
        "categoria": CategoriaProducto.DULCE,
        "es_temporada": False,
    },
    {
        "nombre": "Corbata de Hojaldre",
        "descripcion": (
            "Crujiente moño de pasta hojaldrada trenzada a mano, caramelizado lentamente "
            "con azúcar gruesa hasta obtener un brillo dorado y textura delicada."
        ),
        "precio_unitario": 22.00,
        "imagen_url": "/images/panes/corbata.jpg",
        "es_personalizable": False,
        "sabor": {
            "unidad": "Pieza",
            "peso": "75 g por pieza",
            "ingredientes": "Harina de trigo, mantequilla pura, azúcar gruesa caramelizada y pizca de sal.",
            "alergenos": ["Gluten (trigo)", "Leche"],
            "distintivos": ["100% casero", "Hecho a mano"],
        },
        "topping": None,
        "relleno": None,
        "activo": True,
        "categoria": CategoriaProducto.DULCE,
        "es_temporada": False,
    },
    {
        "nombre": "Cuernito de Mantequilla",
        "descripcion": (
            "Clásico cuernito de masa laminada fermentada en frío con mantequilla pura; "
            "corteza fina y dorada brillante que revela un interior suave y aromático."
        ),
        "precio_unitario": 24.00,
        "imagen_url": "/images/panes/cuernito.jpg",
        "es_personalizable": False,
        "sabor": {
            "unidad": "Pieza",
            "peso": "80 g por pieza",
            "ingredientes": "Harina de trigo, mantequilla pura, leche entera, huevo, azúcar, levadura fresca y sal de mar.",
            "alergenos": ["Gluten (trigo)", "Leche", "Huevo"],
            "distintivos": ["100% casero", "Hecho a mano"],
        },
        "topping": None,
        "relleno": None,
        "activo": True,
        "categoria": CategoriaProducto.SALADO,
        "es_temporada": False,
    },
    {
        "nombre": "Dona Glaseada",
        "descripcion": (
            "Dona esponjosa de masa brioche recién hecha, cubierta con un glaseado cremoso "
            "de vainilla natural y un delicado toque de cristales de azúcar."
        ),
        "precio_unitario": 22.00,
        "imagen_url": "/images/panes/dona.jpg",
        "es_personalizable": True,
        "sabor": {
            "opciones": ["Vainilla", "Chocolate", "Fresa"],
            "unidad": "Pieza",
            "peso": "90 g por pieza",
            "ingredientes": "Harina de trigo, leche, mantequilla, huevo, azúcar glass, vainilla natural y levadura.",
            "alergenos": ["Gluten (trigo)", "Leche", "Huevo"],
            "distintivos": ["100% casero", "Hecho a mano"],
        },
        "topping": {"opciones": ["Sin topping", "Chispas", "Nuez", "Coco"]},
        "relleno": None,
        "activo": True,
        "categoria": CategoriaProducto.DULCE,
        "es_temporada": False,
    },
    {
        "nombre": "Galletas de Chocolate",
        "descripcion": (
            "Paquete de 3 galletas artesanales de cacao oscuro, de bordes ligeramente "
            "crujientes y centro suave repleto de trozos generosos de chocolate semiamargo."
        ),
        "precio_unitario": 28.00,
        "imagen_url": "/images/panes/galletas_chocolate.jpg",
        "es_personalizable": False,
        "sabor": {
            "unidad": "Paquete",
            "peso": "135 g (3 piezas)",
            "ingredientes": "Harina de trigo, cacao puro en polvo, trozos de chocolate semiamargo, mantequilla, azúcar mascabado, huevo y vainilla.",
            "alergenos": ["Gluten (trigo)", "Leche", "Huevo"],
            "distintivos": ["100% casero", "Hecho a mano"],
        },
        "topping": None,
        "relleno": None,
        "activo": True,
        "categoria": CategoriaProducto.DULCE,
        "es_temporada": False,
    },
    {
        "nombre": "Galletas de Mantequilla",
        "descripcion": (
            "Paquete de 3 galletas tradicionales de mantequilla pura con borde estriado "
            "y sello artesanal, horneadas hasta lograr un dorado suave que se deshace en boca."
        ),
        "precio_unitario": 26.00,
        "imagen_url": "/images/panes/galletas_mantequilla.jpg",
        "es_personalizable": False,
        "sabor": {
            "unidad": "Paquete",
            "peso": "120 g (3 piezas)",
            "ingredientes": "Harina de trigo, mantequilla pura, azúcar glass, yema de huevo, extracto de vainilla y pizca de sal.",
            "alergenos": ["Gluten (trigo)", "Leche", "Huevo"],
            "distintivos": ["100% casero", "Hecho a mano"],
        },
        "topping": None,
        "relleno": None,
        "activo": True,
        "categoria": CategoriaProducto.DULCE,
        "es_temporada": False,
    },
    {
        "nombre": "Laurel Hojaldrado",
        "descripcion": (
            "Rosca artesanal de hojaldre trenzado en espiral, horneada a fuego lento con "
            "mantequilla y azúcar gruesa hasta alcanzar un acabado dorado y crujiente."
        ),
        "precio_unitario": 22.00,
        "imagen_url": "/images/panes/laurel.jpg",
        "es_personalizable": False,
        "sabor": {
            "unidad": "Pieza",
            "peso": "85 g por pieza",
            "ingredientes": "Harina de trigo, mantequilla laminada, azúcar estándar, huevo para barniz y pizca de sal.",
            "alergenos": ["Gluten (trigo)", "Leche", "Huevo"],
            "distintivos": ["100% casero", "Hecho a mano"],
        },
        "topping": None,
        "relleno": None,
        "activo": True,
        "categoria": CategoriaProducto.DULCE,
        "es_temporada": False,
    },
    {
        "nombre": "Mantecadas Caseras",
        "descripcion": (
            "Par de mantecadas clásicas horneadas en capacillo tradicional; miga húmeda, "
            "esponjosa y aromática de mantequilla y vainilla con cúpula dorada."
        ),
        "precio_unitario": 26.00,
        "imagen_url": "/images/panes/mantecadas.jpg",
        "es_personalizable": False,
        "sabor": {
            "unidad": "Paquete",
            "peso": "150 g (2 piezas)",
            "ingredientes": "Harina de trigo, huevo fresco, mantequilla, leche entera, azúcar, extracto natural de vainilla y polvo para hornear.",
            "alergenos": ["Gluten (trigo)", "Leche", "Huevo"],
            "distintivos": ["100% casero", "Hecho a mano"],
        },
        "topping": None,
        "relleno": None,
        "activo": True,
        "categoria": CategoriaProducto.DULCE,
        "es_temporada": False,
    },
    {
        "nombre": "Ojo de Buey",
        "descripcion": (
            "Tradicional pieza mexicana que combina un anillo crujiente de pasta hojaldrada "
            "glaseada y azucarada con un centro tierno de bizcocho de mantequilla."
        ),
        "precio_unitario": 24.00,
        "imagen_url": "/images/panes/ojo_de_buey.jpg",
        "es_personalizable": False,
        "sabor": {
            "unidad": "Pieza",
            "peso": "105 g por pieza",
            "ingredientes": "Harina de trigo, mantequilla, huevo, azúcar cristal, leche, vainilla y polvo para hornear.",
            "alergenos": ["Gluten (trigo)", "Leche", "Huevo"],
            "distintivos": ["100% casero", "Hecho a mano"],
        },
        "topping": None,
        "relleno": None,
        "activo": True,
        "categoria": CategoriaProducto.DULCE,
        "es_temporada": False,
    },
    {
        "nombre": "Oreja de Hojaldre",
        "descripcion": (
            "Clásica palmera de hojaldre fino doblado con capas de mantequilla y azúcar "
            "caramelizada, crujiente de principio a fin y perfecta para acompañar el café."
        ),
        "precio_unitario": 20.00,
        "imagen_url": "/images/panes/oreja.jpg",
        "es_personalizable": False,
        "sabor": {
            "unidad": "Pieza",
            "peso": "75 g por pieza",
            "ingredientes": "Harina de trigo, mantequilla pura, azúcar refinada y pizca de sal.",
            "alergenos": ["Gluten (trigo)", "Leche"],
            "distintivos": ["100% casero", "Hecho a mano"],
        },
        "topping": None,
        "relleno": None,
        "activo": True,
        "categoria": CategoriaProducto.DULCE,
        "es_temporada": False,
    },
    {
        "nombre": "Pan de Muerto",
        "descripcion": (
            "Receta tradicional de temporada: brioche suave perfumado con ralladura de "
            "naranja fresca y esencia de azahar, decorado con huesitos y azúcar cristal."
        ),
        "precio_unitario": 32.00,
        "imagen_url": "/images/panes/pan_de_muerto.jpg",
        "es_personalizable": True,
        "sabor": {
            "opciones": ["Tradicional de azahar", "Naranja", "Chocolate"],
            "unidad": "Pieza",
            "peso": "130 g por pieza",
            "ingredientes": "Harina de trigo, mantequilla pura, huevo, leche, ralladura de naranja, agua de azahar, azúcar cristal y levadura.",
            "alergenos": ["Gluten (trigo)", "Leche", "Huevo"],
            "distintivos": ["100% casero", "Hecho a mano"],
        },
        "topping": None,
        "relleno": {"opciones": ["Sin relleno", "Crema pastelera", "Chocolate"]},
        "activo": True,
        "categoria": CategoriaProducto.DULCE,
        "es_temporada": True,
    },
    {
        "nombre": "Pan Simple Rústico",
        "descripcion": (
            "Hogaza individual de fermentación lenta con corteza crujiente greñada a mano "
            "y miga suave de sabor equilibrado, ideal para acompañar comidas o mermeladas."
        ),
        "precio_unitario": 28.00,
        "imagen_url": "/images/panes/pan_simple.jpg",
        "es_personalizable": False,
        "sabor": {
            "unidad": "Pieza",
            "peso": "260 g por pieza",
            "ingredientes": "Harina de trigo sin blanquear, agua filtrada, masa madre natural, levadura y sal de mar.",
            "alergenos": ["Gluten (trigo)"],
            "distintivos": ["100% casero", "Hecho a mano"],
        },
        "topping": None,
        "relleno": None,
        "activo": True,
        "categoria": CategoriaProducto.SALADO,
        "es_temporada": False,
    },
]

# Mapeo de nombres históricos o personalizados en bases existentes hacia las entradas del catálogo
_LEGACY_NAME_ALIASES = {
    "paisito": "pay de frutos rojos",
    "pay": "pay de frutos rojos",
    "concha especial": "concha de mantequilla",
    "sandwich saludable": "sandwich clasico",
}


def _normalize_name(value: str) -> str:
    text = unicodedata.normalize("NFKD", (value or "").strip().lower())
    return "".join(ch for ch in text if not unicodedata.combining(ch))


def sync_catalog_products(app=None):
    """Sincroniza de forma idempotente el catálogo con las 20 piezas artesanales.

    - Preserva todos los productos existentes y sus IDs (sin romper pedidos históricos).
    - Actualiza las imágenes locales `/images/panes/*.jpg` y completa metadatos faltantes
      en productos existentes que coincidan por nombre o alias.
    - Inserta únicamente los productos nuevos que todavía no existen en la base de datos.
    """
    app_instance = app or create_app()
    with app_instance.app_context():
        existing_products = Producto.query.order_by(Producto.producto_id).all()
        catalog_by_key = {_normalize_name(item["nombre"]): item for item in INITIAL_PRODUCTS}
        matched_catalog_keys = set()
        updated_count = 0

        for prod in existing_products:
            norm = _normalize_name(prod.nombre)
            canonical_key = _LEGACY_NAME_ALIASES.get(norm, norm)
            item = catalog_by_key.get(canonical_key)
            if not item:
                continue

            matched_catalog_keys.add(canonical_key)
            changed = False

            if prod.imagen_url != item["imagen_url"]:
                prod.imagen_url = item["imagen_url"]
                changed = True

            # Enriquecer metadatos en `sabor` sin sobrescribir campos ya editados por el admin
            item_sabor = item.get("sabor") or {}
            if isinstance(item_sabor, dict) and item_sabor:
                current_sabor = dict(prod.sabor) if isinstance(prod.sabor, dict) else {}
                sabor_changed = False
                for meta_key in ("unidad", "peso", "ingredientes", "alergenos", "distintivos"):
                    if meta_key in item_sabor and not current_sabor.get(meta_key):
                        current_sabor[meta_key] = item_sabor[meta_key]
                        sabor_changed = True
                if prod.es_personalizable and "opciones" in item_sabor and not current_sabor.get("opciones"):
                    current_sabor["opciones"] = item_sabor["opciones"]
                    sabor_changed = True
                if sabor_changed:
                    prod.sabor = current_sabor
                    changed = True

            if changed:
                updated_count += 1

        inserted_count = 0
        for item in INITIAL_PRODUCTS:
            key = _normalize_name(item["nombre"])
            if key in matched_catalog_keys:
                continue
            db.session.add(Producto(**item))
            inserted_count += 1

        db.session.commit()
        total_now = Producto.query.count()
        print(
            f"Sincronización de catálogo completa: {updated_count} productos actualizados, "
            f"{inserted_count} productos nuevos agregados (total en BD: {total_now})."
        )
        return {"updated": updated_count, "inserted": inserted_count, "total": total_now}

def bootstrap_admin_from_env() -> bool:
    """Crea la cuenta administradora inicial desde variables de entorno seguras si se proporcionan.

    Variables esperadas:
      - INITIAL_ADMIN_EMAIL
      - INITIAL_ADMIN_PASSWORD (mínimo 8 caracteres con letras y números)
      - INITIAL_ADMIN_TELEFONO (opcional, 10 dígitos; default '9210000000')
      - INITIAL_ADMIN_NOMBRE (opcional; default 'Administración')
      - INITIAL_ADMIN_APELLIDO (opcional; default 'Azomalli')
    """
    admin_email = os.getenv("INITIAL_ADMIN_EMAIL", "").strip().lower()
    admin_password = os.getenv("INITIAL_ADMIN_PASSWORD", "")

    if not admin_email or not admin_password:
        return False

    _validate_client_password(admin_password)

    existing = Cuenta.query.filter_by(email=admin_email).first()
    if existing:
        print(f"La cuenta administradora ({admin_email}) ya existe. Omitiendo creación.")
        return False

    nombre = os.getenv("INITIAL_ADMIN_NOMBRE", "Administración").strip() or "Administración"
    apellido = os.getenv("INITIAL_ADMIN_APELLIDO", "Azomalli").strip() or "Azomalli"
    telefono = os.getenv("INITIAL_ADMIN_TELEFONO", "9210000000").strip() or "9210000000"

    persona_admin = Persona(
        nombre=nombre,
        primer_apellido=apellido,
        fecha_registro=datetime.date.today(),
    )
    db.session.add(persona_admin)
    db.session.flush()

    cuenta_admin = Cuenta(
        email=admin_email,
        telefono=telefono,
        rol=RolDeUsuario.ADMINISTRADOR,
        persona_id=persona_admin.persona_id,
    )
    cuenta_admin.set_password(admin_password)
    db.session.add(cuenta_admin)
    db.session.commit()
    print(f"Cuenta administradora inicial ({admin_email}) creada desde variables de entorno.")
    return True


def _seed_demo_accounts():
    """Pobla cuentas de demostración/E2E exclusivamente en entornos no productivos autorizados."""
    if not is_demo_seed_allowed():
        print(
            "Omitiendo creación de cuentas demo/E2E (requiere ALLOW_DEMO_SEED=true "
            "en APP_ENV=development|test|e2e)."
        )
        return

    demo_client_pwd = os.getenv("DEMO_CLIENT_PASSWORD") or "Panaderia123!"
    demo_admin_pwd = os.getenv("DEMO_ADMIN_PASSWORD") or "Admin123!"

    cuenta_demo = Cuenta.query.filter_by(email="ana@example.com").first()
    if not cuenta_demo:
        print("[DEV/E2E] Poblando cuenta de demostración (ana@example.com)...")
        persona_ana = Persona(
            nombre="Ana",
            primer_apellido="García",
            fecha_registro=datetime.date.today()
        )
        db.session.add(persona_ana)
        db.session.flush()

        cuenta_ana = Cuenta(
            email="ana@example.com",
            telefono="9211234567",
            rol=RolDeUsuario.CLIENTE,
            persona_id=persona_ana.persona_id
        )
        cuenta_ana.set_password(demo_client_pwd)
        db.session.add(cuenta_ana)
        db.session.commit()
        print("[DEV/E2E] Cuenta de demostración creada exitosamente.")
    else:
        print("La cuenta demo ya existe. Omitiendo seed de cuenta.")

    cuenta_admin = Cuenta.query.filter_by(email="admin@azomalli.com").first()
    if not cuenta_admin:
        print("[DEV/E2E] Poblando cuenta administradora de pruebas (admin@azomalli.com)...")
        persona_admin = Persona(
            nombre="Administradora",
            primer_apellido="Azomalli",
            fecha_registro=datetime.date.today()
        )
        db.session.add(persona_admin)
        db.session.flush()

        cuenta_admin = Cuenta(
            email="admin@azomalli.com",
            telefono="9219876543",
            rol=RolDeUsuario.ADMINISTRADOR,
            persona_id=persona_admin.persona_id
        )
        cuenta_admin.set_password(demo_admin_pwd)
        db.session.add(cuenta_admin)
        db.session.commit()
        print("[DEV/E2E] Cuenta administradora de pruebas creada exitosamente.")
    else:
        print("La cuenta administradora de pruebas ya existe. Omitiendo seed de admin.")


def seed_database(app=None):
    app_instance = app or create_app()
    with app_instance.app_context():
        total = Producto.query.count()
        if total == 0:
            print("Poblando tabla Producto con datos iniciales...")
            for item in INITIAL_PRODUCTS:
                prod = Producto(**item)
                db.session.add(prod)
            db.session.commit()
            print(f"Se crearon {len(INITIAL_PRODUCTS)} productos exitosamente.")
        else:
            print(f"La base de datos ya contiene {total} productos. Omitiendo seed de productos.")

        # 1. Alta segura de administrador inicial desde variables de entorno (producción/staging)
        bootstrap_admin_from_env()

        # 2. Cuentas demo/E2E estrictamente condicionadas a entornos no productivos
        _seed_demo_accounts()

if __name__ == "__main__":
    if "--sync-catalog" in sys.argv:
        sync_catalog_products()
    else:
        seed_database()
