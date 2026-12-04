"""Rutas y controladores del módulo administrativo de Clientes."""

from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity, get_jwt
from app.database import db
from app.models.cuenta import Cuenta
from app.models.enums import RolDeUsuario
from app.services import (
    get_clients as get_clients_service,
    get_client_by_id as get_client_by_id_service,
    create_client as create_client_service,
    update_client as update_client_service,
    set_client_active as set_client_active_service,
)

clients_bp = Blueprint("clients", __name__)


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


@clients_bp.route("", methods=["GET"], strict_slashes=False)
@jwt_required()
def list_clients():
    """
    Listar cartera de clientes
    Retorna las cuentas con rol CLIENTE, con conteo de pedidos, importe acumulado, último pedido y estado activo/desactivado.
    ---
    tags:
      - Clientes
    security:
      - BearerAuth: []
    parameters:
      - name: search
        in: query
        type: string
        required: false
        description: Búsqueda por nombre, correo, teléfono o código CLI-XXX.
      - name: filter
        in: query
        type: string
        required: false
        description: Filtro ('all', 'with_orders', 'without_orders', 'in_progress').
      - name: status
        in: query
        type: string
        required: false
        description: Estado de la cuenta ('active', 'inactive', 'all').
    responses:
      200:
        description: Directorio de clientes obtenido exitosamente.
      401:
        description: Token JWT faltante o inválido.
      403:
        description: Acceso restringido a administradores.
    """
    forbidden = _require_admin()
    if forbidden:
        return forbidden

    search = request.args.get("search")
    filter_type = request.args.get("filter")
    status = request.args.get("status")

    try:
        clients = get_clients_service(search=search, filter_type=filter_type, status=status)
        return jsonify({
            "success": True,
            "count": len(clients),
            "clients": clients,
        }), 200
    except Exception as err:
        return jsonify({
            "success": False,
            "error": "Error al consultar la cartera de clientes",
            "details": str(err),
        }), 500


@clients_bp.route("/<int:cuenta_id>", methods=["GET"])
@jwt_required()
def get_client(cuenta_id):
    """Obtener detalle de un cliente por ID."""
    forbidden = _require_admin()
    if forbidden:
        return forbidden

    try:
        client = get_client_by_id_service(cuenta_id)
        if not client:
            return jsonify({
                "success": False,
                "error": f"No se encontró ningún cliente con el ID {cuenta_id}",
            }), 404

        return jsonify({
            "success": True,
            "client": client,
        }), 200
    except Exception as err:
        return jsonify({
            "success": False,
            "error": "Error al consultar el cliente",
            "details": str(err),
        }), 500


@clients_bp.route("", methods=["POST"], strict_slashes=False)
@jwt_required()
def create_client():
    """Crear una nueva cuenta de cliente."""
    forbidden = _require_admin()
    if forbidden:
        return forbidden

    data = request.get_json() or {}
    try:
        created = create_client_service(data)
        return jsonify({
            "success": True,
            "message": "Cliente agregado correctamente",
            "client": created,
        }), 201
    except ValueError as err:
        return jsonify({
            "success": False,
            "error": str(err),
        }), 400
    except Exception as err:
        return jsonify({
            "success": False,
            "error": "Error interno al crear el cliente",
            "details": str(err),
        }), 500


@clients_bp.route("/<int:cuenta_id>", methods=["PUT", "PATCH"])
@jwt_required()
def update_client(cuenta_id):
    """Actualizar datos de un cliente existente."""
    forbidden = _require_admin()
    if forbidden:
        return forbidden

    data = request.get_json() or {}
    try:
        updated = update_client_service(cuenta_id, data)
        if not updated:
            return jsonify({
                "success": False,
                "error": f"No se encontró ningún cliente con el ID {cuenta_id}",
            }), 404

        return jsonify({
            "success": True,
            "message": "Cliente actualizado correctamente",
            "client": updated,
        }), 200
    except ValueError as err:
        return jsonify({
            "success": False,
            "error": str(err),
        }), 400
    except Exception as err:
        return jsonify({
            "success": False,
            "error": "Error interno al actualizar el cliente",
            "details": str(err),
        }), 500


@clients_bp.route("/<int:cuenta_id>/deactivate", methods=["POST", "PATCH"])
@jwt_required()
def deactivate_client(cuenta_id):
    """Desactivar/archivar la cuenta de un cliente (activo = False) conservando sus pedidos."""
    forbidden = _require_admin()
    if forbidden:
        return forbidden

    try:
        updated = set_client_active_service(cuenta_id, active=False)
        if not updated:
            return jsonify({
                "success": False,
                "error": f"No se encontró ningún cliente con el ID {cuenta_id}",
            }), 404

        return jsonify({
            "success": True,
            "message": "Cliente desactivado correctamente",
            "client": updated,
        }), 200
    except Exception as err:
        return jsonify({
            "success": False,
            "error": "Error interno al desactivar el cliente",
            "details": str(err),
        }), 500


@clients_bp.route("/<int:cuenta_id>/activate", methods=["POST", "PATCH"])
@jwt_required()
def activate_client(cuenta_id):
    """Reactivar la cuenta de un cliente previamente desactivada (activo = True)."""
    forbidden = _require_admin()
    if forbidden:
        return forbidden

    try:
        updated = set_client_active_service(cuenta_id, active=True)
        if not updated:
            return jsonify({
                "success": False,
                "error": f"No se encontró ningún cliente con el ID {cuenta_id}",
            }), 404

        return jsonify({
            "success": True,
            "message": "Cliente activado correctamente",
            "client": updated,
        }), 200
    except Exception as err:
        return jsonify({
            "success": False,
            "error": "Error interno al activar el cliente",
            "details": str(err),
        }), 500


@clients_bp.route("/<int:cuenta_id>", methods=["DELETE"])
@jwt_required()
def delete_client(cuenta_id):
    """Desactivar cuenta vía DELETE para compatibilidad REST (activo = False)."""
    forbidden = _require_admin()
    if forbidden:
        return forbidden

    try:
        updated = set_client_active_service(cuenta_id, active=False)
        if not updated:
            return jsonify({
                "success": False,
                "error": f"No se encontró ningún cliente con el ID {cuenta_id}",
            }), 404

        return jsonify({
            "success": True,
            "message": "Cliente desactivado correctamente",
            "client": updated,
        }), 200
    except Exception as err:
        return jsonify({
            "success": False,
            "error": "Error interno al desactivar el cliente",
            "details": str(err),
        }), 500
