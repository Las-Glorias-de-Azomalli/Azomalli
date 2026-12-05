"""Rutas y controladores del panel de Administración."""

from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required
from app.auth_utils import require_admin
from app.services import get_admin_dashboard

admin_bp = Blueprint("admin", __name__)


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
    denied = require_admin()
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
