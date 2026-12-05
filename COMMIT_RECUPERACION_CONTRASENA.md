feat(auth): implementar recuperación de contraseña completa con servicio SMTP

Implementa el flujo completo de recuperación y restablecimiento de contraseña en backend y frontend:

- Backend:
  - Servicio SMTP desacoplado (`backend/app/email_service.py`) con soporte STARTTLS/SSL y correos `multipart/alternative` (HTML + texto plano).
  - Plantilla HTML artesanal en `backend/templates/password_recovery_email.html` renderizada vía Jinja2.
  - Lógica de tokens de un solo uso almacenados como hash SHA-256 en `TokenRecuperacion` (vigencia configurable de 15 min, invalidación de tokens previos y prevención de enumeración de cuentas).
  - Endpoints REST documentados en Swagger: `POST /api/auth/recover-password`, `GET /api/auth/reset-password/validate` y `POST /api/auth/reset-password`.
  - Configuración de variables `SMTP_*`, `FRONTEND_URL` y `PASSWORD_RESET_TOKEN_MINUTES` en `config.py`, `docker-compose.yml` y `.env.example`.

- Frontend:
  - Pantallas `ForgotPasswordPage` (`/recuperar-contrasena`) y `ResetPasswordPage` (`/restablecer-contrasena`) integradas al sistema de diseño y enrutamiento de `App.js`.
  - Enlace directo desde `LoginPage`, validación de token al cargar, verificación en vivo de requisitos de contraseña y manejo de estados de carga, error y éxito.
  - Métodos `requestPasswordRecovery`, `validateRecoveryToken` y `resetPassword` en `authService.js` y rutas en `api.js`.

- Pruebas y documentación:
  - Pruebas unitarias e integración en backend (`test_email_service.py`, `test_api_auth.py`) y frontend (`ForgotPasswordPage.test.js`, `ResetPasswordPage.test.js`, `authService.test.js`, `LoginPage.test.js`).
  - Documentación del servicio de correo SMTP añadida en `README.md`.
