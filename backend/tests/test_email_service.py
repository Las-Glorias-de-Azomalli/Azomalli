"""Pruebas unitarias para el servicio SMTP y la plantilla HTML de recuperación."""

import smtplib
from unittest.mock import MagicMock, patch

from app import email_service


def test_is_smtp_configured_defaults_false_in_tests(app):
    """En pruebas aisladas sin credenciales SMTP, is_smtp_configured debe ser False."""
    with app.app_context():
        assert email_service.is_smtp_configured() is False


def test_is_smtp_configured_true_with_valid_credentials(app):
    """Detecta configuración válida cuando host, usuario y contraseña están presentes."""
    with app.app_context():
        with patch.dict(
            app.config,
            {
                "SMTP_HOST": "smtp.gmail.com",
                "SMTP_PORT": "587",
                "SMTP_USERNAME": "lasgloriasdeazomalli@gmail.com",
                "SMTP_PASSWORD": "app-password-demo",
                "SMTP_FROM_EMAIL": "lasgloriasdeazomalli@gmail.com",
            },
        ):
            assert email_service.is_smtp_configured() is True
            cfg = email_service.get_smtp_config()
            assert cfg["host"] == "smtp.gmail.com"
            assert cfg["port"] == 587
            assert cfg["use_tls"] is True
            assert cfg["use_ssl"] is False


def test_render_password_recovery_html_uses_templates_folder(app):
    """Renderiza backend/templates/password_recovery_email.html con las variables y autoescaping."""
    reset_url = "http://localhost:3000/restablecer-contrasena?token=abc123token"
    with app.app_context():
        html = email_service.render_password_recovery_html(
            nombre="Ana <script>alert(1)</script>",
            email="ana@example.com",
            reset_url=reset_url,
            expiration_minutes=15,
        )

    assert "Las Glorias de Azomalli" in html
    assert "Restablecer contraseña" in html
    assert reset_url in html
    assert "ana@example.com" in html
    assert "15 minutos" in html
    # Jinja2 autoescaping protege contra XSS en el nombre del cliente
    assert "<script>alert(1)</script>" not in html
    assert "&lt;script&gt;alert(1)&lt;/script&gt;" in html


def test_build_password_recovery_plain_text():
    """Genera versión en texto plano con nombre, enlace y tiempo de expiración."""
    url = "http://localhost:3000/restablecer-contrasena?token=xyz789"
    body = email_service.build_password_recovery_plain_text(
        nombre="Carlos",
        email="carlos@example.com",
        reset_url=url,
        expiration_minutes=15,
    )

    assert "Hola Carlos," in body
    assert "carlos@example.com" in body
    assert url in body
    assert "15 minutos" in body


def test_send_password_recovery_email_returns_false_when_unconfigured(app):
    """Sin credenciales SMTP retorna sent=False sin abrir conexiones."""
    with app.app_context():
        result = email_service.send_password_recovery_email(
            to_email="cliente@example.com",
            nombre="Cliente",
            reset_url="http://localhost:3000/restablecer-contrasena?token=demo",
        )
    assert result["sent"] is False
    assert "no está configurado" in result["reason"]


def test_send_password_recovery_email_starttls_success(app):
    """Envía correo multipart (plain + html) vía STARTTLS cuando SMTP está configurado."""
    mock_server = MagicMock()
    mock_smtp_cls = MagicMock()
    mock_smtp_cls.return_value.__enter__.return_value = mock_server

    with app.app_context():
        with patch.dict(
            app.config,
            {
                "SMTP_HOST": "smtp.gmail.com",
                "SMTP_PORT": "587",
                "SMTP_USE_TLS": "true",
                "SMTP_USE_SSL": "false",
                "SMTP_USERNAME": "lasgloriasdeazomalli@gmail.com",
                "SMTP_PASSWORD": "secret-smtp-password",
                "SMTP_FROM_EMAIL": "lasgloriasdeazomalli@gmail.com",
            },
        ), patch("app.email_service.smtplib.SMTP", mock_smtp_cls):
            result = email_service.send_password_recovery_email(
                to_email="ana@example.com",
                nombre="Ana",
                reset_url="http://localhost:3000/restablecer-contrasena?token=tok123",
                expiration_minutes=15,
            )

    assert result == {"sent": True, "reason": None}
    mock_smtp_cls.assert_called_once_with("smtp.gmail.com", 587, timeout=10.0)
    mock_server.starttls.assert_called_once()
    mock_server.login.assert_called_once_with("lasgloriasdeazomalli@gmail.com", "secret-smtp-password")
    mock_server.sendmail.assert_called_once()
    from_addr, to_addrs, raw_msg = mock_server.sendmail.call_args[0]
    assert from_addr == "lasgloriasdeazomalli@gmail.com"
    assert to_addrs == ["ana@example.com"]
    assert "multipart/alternative" in raw_msg
    assert "text/html" in raw_msg


def test_send_password_recovery_email_ssl_success(app):
    """Soporta conexión SMTP_SSL cuando SMTP_USE_SSL=true."""
    mock_server = MagicMock()
    mock_ssl_cls = MagicMock()
    mock_ssl_cls.return_value.__enter__.return_value = mock_server

    with app.app_context():
        with patch.dict(
            app.config,
            {
                "SMTP_HOST": "smtp.gmail.com",
                "SMTP_PORT": "465",
                "SMTP_USE_TLS": "false",
                "SMTP_USE_SSL": "true",
                "SMTP_USERNAME": "lasgloriasdeazomalli@gmail.com",
                "SMTP_PASSWORD": "secret-smtp-password",
                "SMTP_FROM_EMAIL": "lasgloriasdeazomalli@gmail.com",
            },
        ), patch("app.email_service.smtplib.SMTP_SSL", mock_ssl_cls):
            result = email_service.send_password_recovery_email(
                to_email="ana@example.com",
                nombre="Ana",
                reset_url="http://localhost:3000/restablecer-contrasena?token=tok456",
            )

    assert result == {"sent": True, "reason": None}
    mock_ssl_cls.assert_called_once_with("smtp.gmail.com", 465, timeout=10.0)
    mock_server.login.assert_called_once()
    mock_server.sendmail.assert_called_once()


def test_send_password_recovery_email_handles_auth_error(app):
    """Captura SMTPAuthenticationError sin romper la aplicación."""
    mock_server = MagicMock()
    mock_server.login.side_effect = smtplib.SMTPAuthenticationError(535, b"Bad credentials")
    mock_smtp_cls = MagicMock()
    mock_smtp_cls.return_value.__enter__.return_value = mock_server

    with app.app_context():
        with patch.dict(
            app.config,
            {
                "SMTP_HOST": "smtp.gmail.com",
                "SMTP_PORT": "587",
                "SMTP_USERNAME": "lasgloriasdeazomalli@gmail.com",
                "SMTP_PASSWORD": "wrong-password",
                "SMTP_FROM_EMAIL": "lasgloriasdeazomalli@gmail.com",
            },
        ), patch("app.email_service.smtplib.SMTP", mock_smtp_cls):
            result = email_service.send_password_recovery_email(
                to_email="ana@example.com",
                nombre="Ana",
                reset_url="http://localhost:3000/restablecer-contrasena?token=tok789",
            )

    assert result["sent"] is False
    assert "autenticación" in result["reason"].lower()
