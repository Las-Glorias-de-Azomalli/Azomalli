"""Rutas y controladores del módulo de Autenticación."""

from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity, get_jwt
from app.database import db
from app.services import (
    register_account,
    authenticate_user,
    request_password_recovery,
    validate_recovery_token,
    reset_password_with_token,
    RecoveryTokenError,
    PasswordRecoveryEmailError,
)
from app.models.cuenta import Cuenta

auth_bp = Blueprint('auth', __name__)


@auth_bp.route('/register', methods=['POST'])
def register():
    """
    Registro de una nueva Cuenta
    ---
    tags:
      - Autenticación
    parameters:
      - in: body
        name: body
        required: true
        schema:
          type: object
          required:
            - email
            - telefono
            - password
            - persona_id
          properties:
            email:
              type: string
              example: cliente@azomalli.com
            telefono:
              type: string
              example: "9211234567"
            password:
              type: string
              example: "MiPasswordSeguro123"
            persona_id:
              type: integer
              example: 1
    responses:
      201:
        description: Cuenta registrada exitosamente.
      400:
        description: Datos faltantes o correo ya registrado.
      500:
        description: Error interno del servidor.
    """
    data = request.get_json() or {}

    required_fields = ['email', 'telefono', 'password', 'persona_id']
    missing = [field for field in required_fields if field not in data]
    if missing:
        return jsonify({"error": f"Campos faltantes: {', '.join(missing)}"}), 400

    try:
        cuenta_creada = register_account(
            email=data['email'],
            telefono=data['telefono'],
            raw_password=data['password'],
            persona_id=data['persona_id']
        )
        return jsonify({
            "message": "Cuenta creada exitosamente",
            "cuenta": cuenta_creada
        }), 201
    except ValueError as e:
        return jsonify({"error": str(e)}), 400
    except Exception as e:
        return jsonify({"error": "Error interno del servidor", "details": str(e)}), 500


@auth_bp.route('/login', methods=['POST'])
def login():
    """
    Inicio de sesión de usuario
    ---
    tags:
      - Autenticación
    parameters:
      - in: body
        name: body
        required: true
        schema:
          type: object
          required:
            - email
            - password
          properties:
            email:
              type: string
              example: cliente@azomalli.com
            password:
              type: string
              example: "MiPasswordSeguro123"
    responses:
      200:
        description: Inicio de sesión correcto. Retorna el access_token JWT.
      400:
        description: Faltan credenciales.
      401:
        description: Credenciales inválidas.
    """
    data = request.get_json() or {}
    email = data.get('email')
    password = data.get('password')

    if not email or not password:
        return jsonify({"error": "Correo y contraseña son requeridos"}), 400

    token, cuenta = authenticate_user(email, password)

    if not token:
        return jsonify({"error": "Credenciales inválidas"}), 401

    return jsonify({
        "message": "Inicio de sesión exitoso",
        "access_token": token,
        "cuenta": cuenta
    }), 200


@auth_bp.route('/profile', methods=['GET'])
@jwt_required()
def profile():
    """
    Obtener perfil de la cuenta autenticada
    ---
    tags:
      - Autenticación
    security:
      - BearerAuth: []
    responses:
      200:
        description: Datos del perfil obtenidos correctamente.
      401:
        description: Token JWT faltante, expirado o inválido.
      404:
        description: Usuario no encontrado.
    """
    current_cuenta_id = get_jwt_identity()
    claims = get_jwt()

    cuenta = db.session.get(Cuenta, int(current_cuenta_id))
    if not cuenta:
        return jsonify({"error": "Usuario no encontrado"}), 404
    if not cuenta.activo:
        return jsonify({"error": "La cuenta se encuentra desactivada"}), 403

    return jsonify({
        "cuenta": cuenta.to_dict(),
        "rol_token": claims.get("rol")
    }), 200


@auth_bp.route('/recover-password', methods=['POST'])
def recover_password():
    """
    Solicitar enlace de recuperación de contraseña por correo electrónico
    ---
    tags:
      - Autenticación
    parameters:
      - in: body
        name: body
        required: true
        schema:
          type: object
          required:
            - email
          properties:
            email:
              type: string
              example: cliente@azomalli.com
    responses:
      200:
        description: Solicitud procesada. Si el correo existe y está activo, se envía el enlace de recuperación.
      400:
        description: Correo electrónico faltante o con formato inválido.
      503:
        description: Servicio de correo SMTP no disponible o error al enviar el mensaje.
    """
    data = request.get_json() or {}
    email = data.get('email')

    if not email or not str(email).strip():
        return jsonify({"error": "El correo electrónico es obligatorio."}), 400

    try:
        request_password_recovery(email=email)
        return jsonify({
            "message": (
                "Si el correo está registrado en Las Glorias de Azomalli, "
                "recibirás un enlace para restablecer tu contraseña en los próximos minutos."
            )
        }), 200
    except ValueError as e:
        return jsonify({"error": str(e)}), 400
    except PasswordRecoveryEmailError as e:
        return jsonify({"error": str(e)}), 503
    except Exception as e:
        return jsonify({"error": "Error interno del servidor", "details": str(e)}), 500


@auth_bp.route('/reset-password/validate', methods=['GET'])
def validate_reset_password_token():
    """
    Validar vigencia y estado de un token de recuperación de contraseña
    ---
    tags:
      - Autenticación
    parameters:
      - in: query
        name: token
        type: string
        required: true
        description: Token de recuperación recibido en el enlace por correo electrónico.
    responses:
      200:
        description: Token válido y vigente.
      400:
        description: Token faltante, inválido, ya utilizado o expirado.
    """
    token = request.args.get('token', '')

    try:
        result = validate_recovery_token(token)
        return jsonify(result), 200
    except RecoveryTokenError as e:
        return jsonify({
            "valid": False,
            "code": e.code,
            "error": str(e),
        }), 400


@auth_bp.route('/reset-password', methods=['POST'])
def reset_password():
    """
    Restablecer la contraseña de una cuenta usando un token de recuperación válido
    ---
    tags:
      - Autenticación
    parameters:
      - in: body
        name: body
        required: true
        schema:
          type: object
          required:
            - token
            - password
          properties:
            token:
              type: string
              example: "token_url_safe_generado"
            password:
              type: string
              example: "NuevaClave2026"
            confirm_password:
              type: string
              example: "NuevaClave2026"
    responses:
      200:
        description: Contraseña actualizada exitosamente.
      400:
        description: Token inválido/expirado/usado o contraseña que no cumple las reglas de seguridad.
    """
    data = request.get_json() or {}
    token = data.get('token')
    password = data.get('password')
    confirm_password = data.get('confirm_password')

    if not token or not str(token).strip():
        return jsonify({"error": "El token de recuperación es obligatorio.", "code": "INVALID_TOKEN"}), 400

    if not password:
        return jsonify({"error": "La nueva contraseña es obligatoria."}), 400

    try:
        reset_password_with_token(
            raw_token=token,
            new_password=password,
            confirm_password=confirm_password,
        )
        return jsonify({
            "message": "Tu contraseña ha sido restablecida correctamente. Ya puedes iniciar sesión."
        }), 200
    except RecoveryTokenError as e:
        return jsonify({"error": str(e), "code": e.code}), 400
    except ValueError as e:
        return jsonify({"error": str(e)}), 400
    except Exception as e:
        return jsonify({"error": "Error interno del servidor", "details": str(e)}), 500