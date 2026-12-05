"""Script para poblar la base de datos con los productos iniciales si está vacía.

Reglas de seguridad (SEC-03):
- El sembrado de cuentas demo/E2E solo se habilita de forma explícita cuando
  ALLOW_DEMO_SEED=true y APP_ENV pertenece a entornos no productivos (development/dev/test/e2e).
- Para entornos productivos, el alta del administrador inicial debe realizarse mediante
  variables de entorno (INITIAL_ADMIN_EMAIL e INITIAL_ADMIN_PASSWORD), nunca con contraseñas fijas.
"""
import datetime
import os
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
        "nombre": "Pay",
        "descripcion": "Delicioso pay artesanal de piña.",
        "precio_unitario": 30.00,
        "imagen_url": "https://res.cloudinary.com/du7fghgi8/image/upload/v1792981331/pay_pina.jpg",
        "es_personalizable": True,
        "sabor": {"opciones": ["Piña", "Manzana", "Zarzamora"]},
        "topping": None,
        "relleno": None,
        "activo": True,
        "categoria": CategoriaProducto.DULCE,
        "es_temporada": False,
    },
    {
        "nombre": "Concha de mantequilla",
        "descripcion": "Concha suave tradicional con costra dulce.",
        "precio_unitario": 22.00,
        "imagen_url": "https://res.cloudinary.com/du7fghgi8/image/upload/v1792981331/concha_mantequilla.jpg",
        "es_personalizable": True,
        "sabor": {"opciones": ["Vainilla", "Chocolate", "Fresa"]},
        "topping": {"opciones": ["Sin topping", "Chispas", "Nuez", "Coco"]},
        "relleno": {"opciones": ["Sin relleno", "Crema pastelera", "Chocolate"]},
        "activo": True,
        "categoria": CategoriaProducto.DULCE,
        "es_temporada": False,
    },
    {
        "nombre": "Pan Integral",
        "descripcion": "Pan de caja de masa integral y corteza rústica.",
        "precio_unitario": 60.00,
        "imagen_url": "https://res.cloudinary.com/du7fghgi8/image/upload/v1792981332/pan_integral.jpg",
        "es_personalizable": False,
        "sabor": None,
        "topping": None,
        "relleno": None,
        "activo": True,
        "categoria": CategoriaProducto.SALADO,
        "es_temporada": False,
    },
    {
        "nombre": "Roles de Canela",
        "descripcion": "Deliciosos roles de canela con glaseado artesanal.",
        "precio_unitario": 20.00,
        "imagen_url": "https://res.cloudinary.com/du7fghgi8/image/upload/v1792981332/roles_canela.jpg",
        "es_personalizable": False,
        "sabor": None,
        "topping": None,
        "relleno": None,
        "activo": True,
        "categoria": CategoriaProducto.DULCE,
        "es_temporada": True,
    },
    {
        "nombre": "Bollitos Integrales",
        "descripcion": "Bollitos hechos de masa integral tierna y esponjosa.",
        "precio_unitario": 15.00,
        "imagen_url": "https://res.cloudinary.com/du7fghgi8/image/upload/v1792981331/bollito_relleno.jpg",
        "es_personalizable": False,
        "sabor": None,
        "topping": None,
        "relleno": None,
        "activo": True,
        "categoria": CategoriaProducto.DULCE,
        "es_temporada": False,
    },
    {
        "nombre": "Garras de Oso",
        "descripcion": "Garras de oso rellenas de queso crema dulce.",
        "precio_unitario": 20.00,
        "imagen_url": "https://res.cloudinary.com/du7fghgi8/image/upload/v1792981331/garras_oso.jpg",
        "es_personalizable": False,
        "sabor": None,
        "topping": None,
        "relleno": None,
        "activo": True,
        "categoria": CategoriaProducto.DULCE,
        "es_temporada": False,
    },
    {
        "nombre": "Pan de Mantequilla",
        "descripcion": "Pan suave hecho con mantequilla pura de rancho.",
        "precio_unitario": 50.00,
        "imagen_url": "https://res.cloudinary.com/du7fghgi8/image/upload/v1792981332/pan_mantequilla.jpg",
        "es_personalizable": True,
        "sabor": {"opciones": ["Mantequilla", "Naranja"]},
        "topping": {"opciones": ["Fresas", "Nuez", "Glaseado"]},
        "relleno": None,
        "activo": True,
        "categoria": CategoriaProducto.DULCE,
        "es_temporada": True,
    },
]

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
    seed_database()
