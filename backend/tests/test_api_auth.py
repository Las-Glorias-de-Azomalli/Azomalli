import datetime
from urllib.parse import parse_qs, urlparse
from unittest.mock import patch
import pytest
from app.models.persona import Persona
from app.models.cuenta import Cuenta
from app.models.token_recuperacion import TokenRecuperacion
from app.models.enums import RolDeUsuario
from app.services import hash_recovery_token


def test_register_missing_fields(client):
    """Verifica que el registro falle si faltan campos obligatorios."""
    res = client.post('/api/auth/register', json={"email": "incompleto@test.com"})
    assert res.status_code == 400
    assert "Campos faltantes" in res.get_json()["error"]


def test_login_missing_credentials(client):
    """Verifica validación de campos vacíos en login."""
    res = client.post('/api/auth/login', json={})
    assert res.status_code == 400


def test_login_invalid_credentials(client):
    """Verifica fallo con 401 si el usuario o contraseña no coinciden."""
    res = client.post('/api/auth/login', json={
        "email": "noexiste@test.com",
        "password": "PasswordInvalido123"
    })
    assert res.status_code == 401
    assert res.get_json()["error"] == "Credenciales inválidas"


def test_profile_requires_jwt_token(client):
    """Verifica que el acceso a /api/auth/profile sin token retorne 401."""
    res = client.get('/api/auth/profile')
    assert res.status_code == 401


def test_full_auth_flow(client, db_session):
    """Flujo completo de registro seguro (Persona + Cuenta atómicos), login case-insensitive, perfil y logout con revocación."""
    email_test = "erick.test@azomalli.com"
    pass_test = "ClaveSecreta123!"

    # 1. Registrar Cuenta (crea Persona y Cuenta CLIENTE atómicamente sin aceptar persona_id)
    res_reg = client.post('/api/auth/register', json={
        "nombre": "Erick",
        "primer_apellido": "Rodriguez",
        "email": "  Erick.Test@Azomalli.COM ",
        "telefono": "9210001122",
        "password": pass_test,
    })
    assert res_reg.status_code == 201
    reg_body = res_reg.get_json()
    assert reg_body["cuenta"]["email"] == email_test
    assert reg_body["cuenta"]["rol"] == "CLIENTE"

    # 2. Iniciar sesión con mayúsculas/minúsculas mixtas y obtener JWT
    res_login = client.post('/api/auth/login', json={
        "email": "ERICK.TEST@AZOMALLI.COM",
        "password": pass_test
    })
    assert res_login.status_code == 200
    login_data = res_login.get_json()
    token = login_data["access_token"]
    assert token is not None

    # 3. Consultar perfil con el token Bearer
    headers = {"Authorization": f"Bearer {token}"}
    res_profile = client.get('/api/auth/profile', headers=headers)
    assert res_profile.status_code == 200
    profile_data = res_profile.get_json()
    assert profile_data["cuenta"]["email"] == email_test

    # 4. Cerrar sesión -> revoca el token inmediatamente
    res_logout = client.post('/api/auth/logout', headers=headers)
    assert res_logout.status_code == 200

    res_profile_after_logout = client.get('/api/auth/profile', headers=headers)
    assert res_profile_after_logout.status_code == 401


def _create_account_for_recovery(db_session, email, password, activo=True, nombre="Lucia"):
    persona = Persona(
        nombre=nombre,
        primer_apellido="Mendez",
        fecha_registro=datetime.date.today()
    )
    db_session.add(persona)
    db_session.flush()

    cuenta = Cuenta(
        email=email,
        telefono="9215551234",
        rol=RolDeUsuario.CLIENTE,
        persona_id=persona.persona_id,
        activo=activo,
    )
    cuenta.set_password(password)
    db_session.add(cuenta)
    db_session.commit()
    return cuenta


def test_recover_password_validation_errors(client):
    """Rechaza correo faltante o con formato inválido."""
    res_empty = client.post('/api/auth/recover-password', json={})
    assert res_empty.status_code == 400

    res_bad = client.post('/api/auth/recover-password', json={"email": "correo-invalido"})
    assert res_bad.status_code == 400


def test_recover_password_unknown_and_inactive_accounts_return_generic_200(client, db_session):
    """Evita enumeración de correos respondiendo 200 sin enviar correo si la cuenta no existe o está inactiva."""
    _create_account_for_recovery(
        db_session,
        email="inactiva.rec@azomalli.com",
        password="Password123",
        activo=False,
    )

    with patch("app.services.send_password_recovery_email") as mock_send:
        res_unknown = client.post('/api/auth/recover-password', json={"email": "noexiste.rec@azomalli.com"})
        res_inactive = client.post('/api/auth/recover-password', json={"email": "inactiva.rec@azomalli.com"})

    assert res_unknown.status_code == 200
    assert res_inactive.status_code == 200
    assert res_unknown.get_json()["message"] == res_inactive.get_json()["message"]
    mock_send.assert_not_called()


def test_recover_password_smtp_failure_rolls_back_token(client, db_session):
    """Si el envío SMTP falla, retorna 503 y no deja tokens huérfanos en la base de datos."""
    cuenta = _create_account_for_recovery(
        db_session,
        email="smtpfail.rec@azomalli.com",
        password="Password123",
    )

    with patch(
        "app.services.send_password_recovery_email",
        return_value={"sent": False, "reason": "Error SMTP simulado"},
    ):
        res = client.post('/api/auth/recover-password', json={"email": cuenta.email})

    assert res.status_code == 503
    assert "Error SMTP simulado" in res.get_json()["error"]
    assert TokenRecuperacion.query.filter_by(cuenta_id=cuenta.cuenta_id).count() == 0


def test_full_password_recovery_flow(client, db_session):
    """Flujo completo: solicitar recuperación, validar token, restablecer contraseña, revocar JWT previo y login con nueva clave."""
    email = "recuperacion.completa@azomalli.com"
    old_pass = "ClaveAnterior123"
    new_pass = "ClaveNueva2026"
    cuenta = _create_account_for_recovery(db_session, email=email, password=old_pass, nombre="Sofía")

    # Iniciar sesión antes de restablecer para verificar revocación inmediata del JWT previo
    res_pre_login = client.post('/api/auth/login', json={"email": email, "password": old_pass})
    assert res_pre_login.status_code == 200
    pre_reset_headers = {"Authorization": f"Bearer {res_pre_login.get_json()['access_token']}"}
    assert client.get('/api/auth/profile', headers=pre_reset_headers).status_code == 200

    captured = {}

    def _fake_send(**kwargs):
        captured.update(kwargs)
        return {"sent": True, "reason": None}

    # 1. Solicitar recuperación
    with patch("app.services.send_password_recovery_email", side_effect=_fake_send):
        res_req = client.post('/api/auth/recover-password', json={"email": email.upper()})

    assert res_req.status_code == 200
    assert captured["to_email"] == email
    assert captured["nombre"] == "Sofía"
    assert "/restablecer-contrasena?token=" in captured["reset_url"]

    raw_token = parse_qs(urlparse(captured["reset_url"]).query)["token"][0]
    assert len(raw_token) >= 20

    # El token en base de datos debe estar cifrado con SHA-256 (nunca en texto plano)
    token_row = TokenRecuperacion.query.filter_by(cuenta_id=cuenta.cuenta_id).first()
    assert token_row is not None
    assert token_row.token != raw_token
    assert token_row.token == hash_recovery_token(raw_token)
    assert token_row.utilizado is False

    # 2. Validar token antes de restablecer
    res_val = client.get(f'/api/auth/reset-password/validate?token={raw_token}')
    assert res_val.status_code == 200
    val_data = res_val.get_json()
    assert val_data["valid"] is True
    assert "@azomalli.com" in val_data["email_masked"]

    # 3. Rechazar contraseñas débiles o que no coinciden
    res_weak = client.post('/api/auth/reset-password', json={
        "token": raw_token,
        "password": "corta",
        "confirm_password": "corta",
    })
    assert res_weak.status_code == 400

    res_mismatch = client.post('/api/auth/reset-password', json={
        "token": raw_token,
        "password": new_pass,
        "confirm_password": "OtraPassword999",
    })
    assert res_mismatch.status_code == 400
    assert "no coinciden" in res_mismatch.get_json()["error"].lower()

    # 4. Restablecer contraseña correctamente
    res_reset = client.post('/api/auth/reset-password', json={
        "token": raw_token,
        "password": new_pass,
        "confirm_password": new_pass,
    })
    assert res_reset.status_code == 200
    assert "restablecida" in res_reset.get_json()["message"].lower()

    # El JWT emitido antes del restablecimiento debe quedar revocado (401)
    assert client.get('/api/auth/profile', headers=pre_reset_headers).status_code == 401

    # 5. Reutilizar el mismo token debe fallar (un solo uso)
    res_reuse_val = client.get(f'/api/auth/reset-password/validate?token={raw_token}')
    assert res_reuse_val.status_code == 400
    assert res_reuse_val.get_json()["code"] == "USED_TOKEN"

    res_reuse_post = client.post('/api/auth/reset-password', json={
        "token": raw_token,
        "password": "OtraClaveNueva2027",
        "confirm_password": "OtraClaveNueva2027",
    })
    assert res_reuse_post.status_code == 400
    assert res_reuse_post.get_json()["code"] == "USED_TOKEN"

    # 6. Login con contraseña anterior falla y con la nueva funciona
    res_old_login = client.post('/api/auth/login', json={"email": email, "password": old_pass})
    assert res_old_login.status_code == 401

    res_new_login = client.post('/api/auth/login', json={"email": email, "password": new_pass})
    assert res_new_login.status_code == 200
    assert res_new_login.get_json()["access_token"] is not None


def test_recovery_token_expired_and_replaced(client, db_session):
    """Un token expirado es rechazado y solicitar uno nuevo invalida los anteriores."""
    email = "expirado.rec@azomalli.com"
    cuenta = _create_account_for_recovery(db_session, email=email, password="Password123")

    # Insertar token ya expirado
    expired_raw = "token-expirado-de-prueba-123456"
    expired_row = TokenRecuperacion(
        token=hash_recovery_token(expired_raw),
        fecha_expiracion=datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(minutes=5),
        utilizado=False,
        cuenta_id=cuenta.cuenta_id,
    )
    db_session.add(expired_row)
    db_session.commit()

    res_exp = client.get(f'/api/auth/reset-password/validate?token={expired_raw}')
    assert res_exp.status_code == 400
    assert res_exp.get_json()["code"] == "EXPIRED_TOKEN"

    # Emitir dos solicitudes consecutivas: la primera debe quedar invalidada
    urls = []

    def _capture(**kwargs):
        urls.append(kwargs["reset_url"])
        return {"sent": True, "reason": None}

    with patch("app.services.send_password_recovery_email", side_effect=_capture):
        assert client.post('/api/auth/recover-password', json={"email": email}).status_code == 200
        assert client.post('/api/auth/recover-password', json={"email": email}).status_code == 200

    first_token = parse_qs(urlparse(urls[0]).query)["token"][0]
    second_token = parse_qs(urlparse(urls[1]).query)["token"][0]

    assert client.get(f'/api/auth/reset-password/validate?token={first_token}').status_code == 400
    assert client.get(f'/api/auth/reset-password/validate?token={second_token}').status_code == 200

