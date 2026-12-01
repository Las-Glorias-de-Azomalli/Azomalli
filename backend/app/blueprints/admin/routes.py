"""Rutas y controladores del panel de Administración."""

from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity, get_jwt
from app.database import db
from app.models.cuenta import Cuenta
from app.models.enums import RolDeUsuario
from app.services import get_admin_dashboard

admin_bp = Blueprint("admin", __name__)


def _require_admin():
    """Verifica que el usuario autenticado tenga rol ADMINISTRADOR."""
    claims = get_jwt()
    if claims and claims.get("rol") == RolDeUsuario.ADMINISTRADOR.value:
        return None
    try:
        current_id = get_jwt_identity()
        cuenta = db.session.get(Cuenta, int(current_id))
        if cuenta:
            rol_str = cuenta.rol.value if hasattr(cuenta.rol, "value") else str(cuenta.rol)
            if rol_str == RolDeUsuario.ADMINISTRADOR.value:
                return None
    except Exception:
        pass
    return jsonify({
        "success": False,
        "error": "Acceso denegado: se requieren permisos de administrador"
    }), 403


@admin_bp.route("/dashboard", methods=["GET"])
@jwt_required()
def dashboard():
    """
    Dashboard administrativo
    KPIs, ventas por día, productos más pedidos y pedidos recientes del rango indicado.
    El rango se aplica sobre la fecha en que se recibió el pedido (fecha_pedido).
    Importe, pedidos, piezas, clientes compradores y top de productos excluyen pedidos CANCELADO.
    ---
    tags:
      - Administración
    security:
      - BearerAuth: []
    parameters:
      - name: desde
        in: query
        type: string
        required: false
        description: Fecha inicial YYYY-MM-DD (por defecto, 6 días antes de 'hasta').
        example: "2026-09-28"
      - name: hasta
        in: query
        type: string
        required: false
        description: Fecha final YYYY-MM-DD (por defecto, hoy). Rango máximo de 92 días.
        example: "2026-10-04"
    responses:
      200:
        description: Datos del dashboard.
      400:
        description: Fechas inválidas, 'desde' posterior a 'hasta' o rango mayor a 92 días.
      401:
        description: No autorizado.
      403:
        description: Permisos insuficientes (requiere ADMINISTRADOR).
    """
    denied = _require_admin()
    if denied:
        return denied

    try:
        data = get_admin_dashboard(
            desde=request.args.get("desde"),
            hasta=request.args.get("hasta"),
        )
    except ValueError as e:
        return jsonify({"success": False, "error": str(e)}), 400

    return jsonify({"success": True, **data}), 200
