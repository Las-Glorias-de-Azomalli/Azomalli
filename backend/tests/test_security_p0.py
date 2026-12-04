"""Pruebas de seguridad P0: SEC-03 (seeding seguro) y SEC-04 (validación fail-fast de secretos)."""

import pytest
from app import create_app
from app.config import validate_security_config
from app.models.cuenta import Cuenta
import seed as seed_module


# ── SEC-04: Validación fail-fast de SECRET_KEY y JWT_SECRET_KEY ───────

def test_validate_security_config_rejects_missing_or_weak_secrets():
    """Rechaza secretos ausentes, cortos, placeholders conocidos o duplicados fuera de TESTING."""
    strong_a = "A9x!mP4qR8vL2nK7wZ5tY1cB6hJ3fD0s"
    strong_b = "Z3q@kW7mN2pV9xL4rT8bC1yH6jF5gD0u"

    # Falta SECRET_KEY
    with pytest.raises(RuntimeError, match="SECRET_KEY"):
        validate_security_config({"TESTING": False, "SECRET_KEY": "", "JWT_SECRET_KEY": strong_b})

    # Falta JWT_SECRET_KEY
    with pytest.raises(RuntimeError, match="JWT_SECRET_KEY"):
        validate_security_config({"TESTING": False, "SECRET_KEY": strong_a, "JWT_SECRET_KEY": ""})

    # Claves cortas (< 32 caracteres)
    with pytest.raises(RuntimeError, match="SECRET_KEY"):
        validate_security_config({"TESTING": False, "SECRET_KEY": "demasiado-corta", "JWT_SECRET_KEY": strong_b})

    with pytest.raises(RuntimeError, match="JWT_SECRET_KEY"):
        validate_security_config({"TESTING": False, "SECRET_KEY": strong_a, "JWT_SECRET_KEY": "corta-jwt"})

    # Placeholders o claves filtradas conocidas
    for insecure in (
        "dev-secret-key",
        "jwt-dev-secret-key",
        "dev_azomalli_super_secret_key_123",
        "XBzOfcHVAAQFF9G0gZpPiMDk5HmHGmedk3xySi695q4",
        "reemplazar_con_clave_aleatoria_minimo_32_caracteres",
    ):
        with pytest.raises(RuntimeError):
            validate_security_config({"TESTING": False, "SECRET_KEY": insecure, "JWT_SECRET_KEY": strong_b})

    # SECRET_KEY y JWT_SECRET_KEY idénticas
    with pytest.raises(RuntimeError, match="distinta"):
        validate_security_config({"TESTING": False, "SECRET_KEY": strong_a, "JWT_SECRET_KEY": strong_a})

    # Claves fuertes e independientes -> válido
    validate_security_config({"TESTING": False, "SECRET_KEY": strong_a, "JWT_SECRET_KEY": strong_b})


def test_create_app_fails_fast_with_insecure_secrets_outside_testing():
    """create_app() debe lanzar RuntimeError si TESTING=False y los secretos son inseguros."""
    with pytest.raises(RuntimeError):
        create_app({
            "TESTING": False,
            "SECRET_KEY": "dev-secret-key",
            "JWT_SECRET_KEY": "jwt-dev-secret-key",
            "SQLALCHEMY_DATABASE_URI": "sqlite:///:memory:",
        })


# ── SEC-03: Protección de seed.py contra credenciales hardcoded en prod ─

def test_is_demo_seed_allowed_enforces_non_prod_and_explicit_flag(monkeypatch):
    """El seeding demo solo se permite con ALLOW_DEMO_SEED=true en entornos no productivos."""
    monkeypatch.delenv("ALLOW_DEMO_SEED", raising=False)
    monkeypatch.setenv("APP_ENV", "production")
    assert seed_module.is_demo_seed_allowed() is False

    # Incluso con ALLOW_DEMO_SEED=true, en production debe permanecer bloqueado
    monkeypatch.setenv("ALLOW_DEMO_SEED", "true")
    monkeypatch.setenv("APP_ENV", "production")
    assert seed_module.is_demo_seed_allowed() is False

    # En development sin flag explícito -> bloqueado
    monkeypatch.setenv("ALLOW_DEMO_SEED", "false")
    monkeypatch.setenv("APP_ENV", "development")
    assert seed_module.is_demo_seed_allowed() is False

    # En e2e / development con flag explícito -> permitido
    monkeypatch.setenv("ALLOW_DEMO_SEED", "true")
    monkeypatch.setenv("APP_ENV", "e2e")
    assert seed_module.is_demo_seed_allowed() is True


def test_seed_database_does_not_create_demo_accounts_in_production(app, db_session, monkeypatch):
    """En modo producción, seed_database() no crea cuentas demo ni admin hardcodeadas."""
    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.setenv("ALLOW_DEMO_SEED", "true")
    monkeypatch.delenv("INITIAL_ADMIN_EMAIL", raising=False)
    monkeypatch.delenv("INITIAL_ADMIN_PASSWORD", raising=False)

    # Asegurar que no existan previamente en la sesión de pruebas
    Cuenta.query.filter(Cuenta.email.in_(["ana@example.com", "admin@azomalli.com"])).delete(synchronize_session="fetch")
    db_session.commit()

    seed_module.seed_database(app=app)

    assert Cuenta.query.filter_by(email="ana@example.com").first() is None
    assert Cuenta.query.filter_by(email="admin@azomalli.com").first() is None


def test_bootstrap_admin_from_env_validates_password_and_creates_admin(app, db_session, monkeypatch):
    """bootstrap_admin_from_env() valida complejidad de contraseña y crea admin desde variables de entorno."""
    monkeypatch.setenv("INITIAL_ADMIN_EMAIL", "admin_env_sec03@azomalli.com")
    monkeypatch.setenv("INITIAL_ADMIN_PASSWORD", "debil")

    with app.app_context():
        with pytest.raises(ValueError):
            seed_module.bootstrap_admin_from_env()

        monkeypatch.setenv("INITIAL_ADMIN_PASSWORD", "SeguraAdmin2026!")
        created = seed_module.bootstrap_admin_from_env()
        assert created is True

        cuenta = Cuenta.query.filter_by(email="admin_env_sec03@azomalli.com").first()
        assert cuenta is not None
        assert cuenta.check_password("SeguraAdmin2026!") is True
