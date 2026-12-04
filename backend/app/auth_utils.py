"""Utilidades centralizadas de autenticación, autorización en BD y revocación JWT (SEC-08)."""

from flask import jsonify
from flask_jwt_extended import get_jwt_identity

from app.database import db
from app.models.cuenta import Cuenta
from app.models.enums import RolDeUsuario


def _load_account_by_id(raw_id) -> Cuenta | None:
    """Obtiene una instancia Cuenta desde base de datos a partir del subject del JWT."""
    try:
        cuenta_id = int(raw_id)
    except (TypeError, ValueError):
        return None
    return db.session.get(Cuenta, cuenta_id)


def get_current_active_account() -> Cuenta | None:
    """Retorna la Cuenta autenticada si existe y está activa en base de datos."""
    cuenta = _load_account_by_id(get_jwt_identity())
    if not cuenta or not cuenta.activo:
        return None
    return cuenta


def is_current_user_admin() -> bool:
    """Verifica en base de datos que la cuenta autenticada esté activa y tenga rol ADMINISTRADOR."""
    cuenta = get_current_active_account()
    if not cuenta:
        return False
    rol_str = cuenta.rol.value if hasattr(cuenta.rol, "value") else str(cuenta.rol)
    return rol_str == RolDeUsuario.ADMINISTRADOR.value


def require_admin():
    """Valida en modo fail-closed que el usuario autenticado esté activo y sea ADMINISTRADOR.

    Retorna None si está autorizado, o una tupla (response, status_code) en caso contrario.
    """
    cuenta = _load_account_by_id(get_jwt_identity())
    if not cuenta:
        return jsonify({
            "success": False,
            "error": "Acceso denegado: sesión inválida",
        }), 401

    if not cuenta.activo:
        return jsonify({
            "success": False,
            "error": "Acceso denegado: la cuenta se encuentra desactivada",
        }), 403

    rol_str = cuenta.rol.value if hasattr(cuenta.rol, "value") else str(cuenta.rol)
    if rol_str != RolDeUsuario.ADMINISTRADOR.value:
        return jsonify({
            "success": False,
            "error": "Acceso denegado: se requieren permisos de administrador",
        }), 403

    return None


def register_jwt_callbacks(jwt_manager):
    """Registra callbacks globales de revocación y validación de estado de cuenta en BD."""

    @jwt_manager.token_in_blocklist_loader
    def check_if_token_revoked(_jwt_header, jwt_payload):
        cuenta = _load_account_by_id(jwt_payload.get("sub"))
        if not cuenta:
            return True
        if not cuenta.activo:
            return True

        token_tv = jwt_payload.get("tv")
        current_tv = int(cuenta.token_version or 1)
        if token_tv is None:
            return current_tv > 1
        try:
            return int(token_tv) != current_tv
        except (TypeError, ValueError):
            return True

    @jwt_manager.revoked_token_loader
    def revoked_token_response(_jwt_header, jwt_payload):
        cuenta = _load_account_by_id(jwt_payload.get("sub"))
        if cuenta is not None and not cuenta.activo:
            return jsonify({
                "success": False,
                "error": "La cuenta se encuentra desactivada",
            }), 403

        return jsonify({
            "success": False,
            "error": "La sesión ha sido revocada o expiró. Inicia sesión nuevamente.",
        }), 401
