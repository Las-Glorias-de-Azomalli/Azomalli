"""Rutas y controladores del módulo de Autenticación."""

from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity, get_jwt
from app import limiter
from app.database import db
from app.services import register_public_client, authenticate_user, revoke_user_sessions
from app.models.cuenta import Cuenta

auth_bp = Blueprint('auth', __name__)


@auth_bp.route('/register', methods=['POST'])
@limiter.limit("3 per minute; 10 per hour")
def register():
    """
    Registro público seguro de una nueva Cuenta de CLIENTE (crea Persona y Cuenta de forma atómica)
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
            - nombre
            - primer_apellido
            - email
            - telefono
            - password
          properties:
            nombre:
              type: string
              example: "Ana"
            primer_apellido:
              type: string
              example: "García"
            segundo_apellido:
              type: string
              example: "López"
            email:
              type: string
              example: cliente@azomalli.com
            telefono:
              type: string
              example: "9211234567"
            password:
              type: string
              example: "MiPasswordSeguro123"
    responses:
      201:
        description: Cuenta registrada exitosamente.
      400:
        description: Datos faltantes, inválidos o correo ya registrado.
      429:
        description: Límite de solicitudes excedido.
      500:
        description: Error interno del servidor.
    """
    data = request.get_json(silent=True) or {}

    required_fields = ['nombre', 'primer_apellido', 'email', 'telefono', 'password']
    missing = [field for field in required_fields if not str(data.get(field) or "").strip()]
    if missing:
        return jsonify({"error": f"Campos faltantes: {', '.join(missing)}"}), 400

    try:
        cuenta_creada = register_public_client(data)
        return jsonify({
            "message": "Cuenta creada exitosamente",
            "cuenta": cuenta_creada
        }), 201
    except ValueError as e:
        return jsonify({"error": str(e)}), 400
    except Exception:
        return jsonify({"error": "Error interno del servidor"}), 500


@auth_bp.route('/login', methods=['POST'])
@limiter.limit("5 per minute; 20 per hour")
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
      429:
        description: Límite de solicitudes excedido.
    """
    data = request.get_json(silent=True) or {}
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


@auth_bp.route('/logout', methods=['POST'])
@jwt_required()
def logout():
    """
    Cerrar sesión revocando los tokens JWT activos de la cuenta autenticada
    ---
    tags:
      - Autenticación
    security:
      - BearerAuth: []
    responses:
      200:
        description: Sesión cerrada y tokens revocados exitosamente.
      401:
        description: Token JWT faltante, revocado o inválido.
    """
    current_cuenta_id = get_jwt_identity()
    revoke_user_sessions(current_cuenta_id)
    return jsonify({
        "success": True,
        "message": "Sesión cerrada correctamente"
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
        description: Token JWT faltante, expirado, revocado o inválido.
      403:
        description: Cuenta desactivada.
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