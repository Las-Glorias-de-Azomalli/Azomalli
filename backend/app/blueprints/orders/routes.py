"""Rutas y controladores del módulo de Pedidos."""

from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
from app import limiter
from app.auth_utils import is_current_user_admin, require_admin
from app.database import db
from app.services import (
    create_order,
    get_orders_by_user,
    get_order_by_id,
    update_order_status,
    reschedule_order,
    expire_overdue_unpaid_orders,
    TransicionEstadoInvalida,
)
from app.models.pedido import Pedido
from app.whatsapp_service import send_order_status_whatsapp

orders_bp = Blueprint('orders', __name__)


@orders_bp.route('', methods=['POST'], strict_slashes=False)
@jwt_required()
@limiter.limit("20 per minute")
def create():
    """
    Crear un nuevo pedido para el usuario autenticado.
    Admite pago en EFECTIVO o TRANSFERENCIA (Mercado Pago Checkout Pro).
    ---
    tags:
      - Pedidos
    security:
      - BearerAuth: []
    parameters:
      - in: body
        name: body
        required: true
        schema:
          type: object
          required:
            - items
            - fecha_entrega
          properties:
            items:
              type: array
              items:
                type: object
                required:
                  - producto_id
                  - cantidad
                properties:
                  producto_id:
                    type: integer
                  cantidad:
                    type: integer
                  sabor:
                    type: object
                  topping:
                    type: object
                  relleno:
                    type: object
                  notas:
                    type: string
            fecha_entrega:
              type: string
              example: "2026-10-26"
            lugar_entrega:
              type: string
              example: "Panadería · recogida sin costo"
            pago:
              type: string
              example: "EFECTIVO"
    responses:
      201:
        description: Pedido registrado exitosamente.
      400:
        description: Datos faltantes, método de pago no permitido o validación fallida.
      401:
        description: No autorizado.
    """
    current_cuenta_id = get_jwt_identity()
    data = request.get_json() or {}

    items = data.get('items')
    fecha_entrega = data.get('fecha_entrega')
    lugar_entrega = data.get('lugar_entrega', "Panadería · recogida sin costo")
    pago = data.get('pago', "EFECTIVO")

    if not items or not isinstance(items, list):
        return jsonify({"error": "El pedido debe contener una lista de items válidos."}), 400

    if not fecha_entrega:
        return jsonify({"error": "La fecha de entrega es obligatoria."}), 400

    try:
        nuevo_pedido = create_order(
            cuenta_id=current_cuenta_id,
            items=items,
            fecha_entrega=fecha_entrega,
            lugar_entrega=lugar_entrega,
            pago=pago
        )
        return jsonify({
            "success": True,
            "message": "¡Pedido realizado con éxito!",
            "pedido": nuevo_pedido,
            "order_id": f"GLO-{nuevo_pedido['pedido_id']:04d}"
        }), 201
    except ValueError as e:
        return jsonify({"error": str(e), "success": False}), 400
    except Exception as e:
        return jsonify({"error": "Error interno al procesar el pedido.", "details": str(e), "success": False}), 500


@orders_bp.route('', methods=['GET'], strict_slashes=False)
@jwt_required()
def list_orders():
    """
    Listar pedidos del usuario autenticado (o todos los pedidos del sistema si es administrador).
    ---
    tags:
      - Pedidos
    security:
      - BearerAuth: []
    parameters:
      - in: query
        name: estado
        type: string
        description: Filtro opcional por estado (PENDIENTE, LISTO_PARA_RECOGER, ENTREGADO, CANCELADO, EN_CURSO = PENDIENTE + LISTO_PARA_RECOGER)
    responses:
      200:
        description: Lista de pedidos.
      401:
        description: No autorizado.
    """
    current_cuenta_id = get_jwt_identity()
    is_admin = is_current_user_admin()
    estado = request.args.get('estado')
    situacion = request.args.get('situacion')
    estado_pago = request.args.get('estado_pago')
    orden = request.args.get('orden')
    orders = get_orders_by_user(
        current_cuenta_id,
        estado=estado,
        include_all=is_admin,
        situacion=situacion,
        estado_pago=estado_pago,
        orden=orden,
    )
    return jsonify({"success": True, "orders": orders}), 200


@orders_bp.route('/<int:pedido_id>', methods=['GET'])
@jwt_required()
def get_order(pedido_id):
    """
    Consultar detalles de un pedido específico.
    ---
    tags:
      - Pedidos
    security:
      - BearerAuth: []
    responses:
      200:
        description: Detalles del pedido.
      403:
        description: No autorizado para ver este pedido.
      404:
        description: Pedido no encontrado.
    """
    current_cuenta_id = get_jwt_identity()
    is_admin = is_current_user_admin()

    order = get_order_by_id(pedido_id)
    if not order:
        return jsonify({"error": "Pedido no encontrado"}), 404

    # Verificar que pertenezca al usuario logeado a menos que sea administrador
    if order["cuenta_id"] != int(current_cuenta_id) and not is_admin:
        return jsonify({"error": "No tienes permiso para consultar este pedido."}), 403

    return jsonify({"success": True, "pedido": order}), 200


@orders_bp.route('/<int:pedido_id>/status', methods=['PATCH'])
@jwt_required()
def change_order_status(pedido_id):
    """
    Cambiar el estado de un pedido (solo ADMINISTRADOR).
    Los pedidos ENTREGADO o CANCELADO ya no pueden cambiar de estado.
    ---
    tags:
      - Pedidos
    security:
      - BearerAuth: []
    parameters:
      - in: path
        name: pedido_id
        type: integer
        required: true
      - in: body
        name: body
        required: true
        schema:
          type: object
          required:
            - estado
          properties:
            estado:
              type: string
              enum: [PENDIENTE, LISTO_PARA_RECOGER, ENTREGADO, CANCELADO]
              example: "LISTO_PARA_RECOGER"
    responses:
      200:
        description: Estado actualizado (o sin cambios si ya tenía ese estado).
      400:
        description: Estado faltante o inválido.
      401:
        description: No autorizado.
      403:
        description: Permisos insuficientes (requiere ADMINISTRADOR).
      404:
        description: Pedido no encontrado.
      409:
        description: El pedido está ENTREGADO o CANCELADO y no admite cambios.
    """
    forbidden = require_admin()
    if forbidden:
        return forbidden

    data = request.get_json(silent=True) or {}
    nuevo_estado = data.get('estado')
    motivo_resolucion = data.get('motivo_resolucion')
    if not nuevo_estado:
        return jsonify({"success": False, "error": "El campo 'estado' es obligatorio."}), 400

    pedido_previo = db.session.get(Pedido, int(pedido_id))
    estado_anterior = (
        (
            pedido_previo.estado.value
            if hasattr(pedido_previo.estado, "value")
            else str(pedido_previo.estado)
        )
        if pedido_previo
        else None
    )

    try:
        pedido = update_order_status(pedido_id, nuevo_estado, motivo_resolucion=motivo_resolucion)
    except TransicionEstadoInvalida as e:
        return jsonify({"success": False, "error": str(e)}), 409
    except ValueError as e:
        return jsonify({"success": False, "error": str(e)}), 400

    if pedido is None:
        return jsonify({"success": False, "error": "Pedido no encontrado"}), 404

    estado_cambio = estado_anterior is not None and estado_anterior != pedido["estado"]
    if estado_cambio:
        try:
            whatsapp_notification = send_order_status_whatsapp(pedido)
        except Exception:
            whatsapp_notification = {
                "sent": False,
                "reason": "Error inesperado al enviar la notificación de WhatsApp.",
            }
    else:
        whatsapp_notification = {
            "sent": False,
            "reason": "El pedido ya se encontraba en ese estado.",
        }

    return jsonify({
        "success": True,
        "pedido": pedido,
        "whatsapp_notification": whatsapp_notification,
    }), 200


@orders_bp.route('/<int:pedido_id>/reschedule', methods=['PATCH'])
@jwt_required()
def reschedule_order_route(pedido_id):
    """
    Reprogramar la fecha de entrega de un pedido no terminal (solo ADMINISTRADOR).
    ---
    tags:
      - Pedidos
    security:
      - BearerAuth: []
    """
    forbidden = require_admin()
    if forbidden:
        return forbidden

    data = request.get_json(silent=True) or {}
    nueva_fecha = data.get('fecha_entrega')
    motivo = data.get('motivo') or data.get('motivo_resolucion')
    if not nueva_fecha:
        return jsonify({"success": False, "error": "El campo 'fecha_entrega' es obligatorio."}), 400

    pedido_previo = db.session.get(Pedido, int(pedido_id))
    fecha_anterior = pedido_previo.fecha_entrega.isoformat() if (pedido_previo and pedido_previo.fecha_entrega) else None

    try:
        pedido = reschedule_order(pedido_id, nueva_fecha, motivo=motivo)
    except TransicionEstadoInvalida as e:
        return jsonify({"success": False, "error": str(e)}), 409
    except ValueError as e:
        return jsonify({"success": False, "error": str(e)}), 400

    if pedido is None:
        return jsonify({"success": False, "error": "Pedido no encontrado"}), 404

    fecha_cambio = fecha_anterior is not None and fecha_anterior != pedido["fecha_entrega"]
    if fecha_cambio:
        try:
            whatsapp_notification = send_order_status_whatsapp(pedido)
        except Exception:
            whatsapp_notification = {
                "sent": False,
                "reason": "Error inesperado al enviar la notificación de WhatsApp.",
            }
    else:
        whatsapp_notification = {
            "sent": False,
            "reason": "La fecha de entrega no cambió.",
        }

    return jsonify({
        "success": True,
        "pedido": pedido,
        "whatsapp_notification": whatsapp_notification,
    }), 200


@orders_bp.route('/expire-unpaid', methods=['POST'])
@jwt_required()
def expire_unpaid_orders_route():
    """
    Cancela de forma segura los pedidos vencidos cuyo pago en línea nunca se aprobó (solo ADMINISTRADOR).
    ---
    tags:
      - Pedidos
    security:
      - BearerAuth: []
    """
    forbidden = require_admin()
    if forbidden:
        return forbidden

    cancelados = expire_overdue_unpaid_orders()
    return jsonify({
        "success": True,
        "cancelled_count": len(cancelados),
        "cancelled_orders": cancelados,
    }), 200


@orders_bp.route('/user/<int:user_id>', methods=['GET'])
@jwt_required()
def get_user_orders(user_id):
    """
    Consultar pedidos de un usuario dado.
    ---
    tags:
      - Pedidos
    security:
      - BearerAuth: []
    responses:
      200:
        description: Lista de pedidos.
      403:
        description: No autorizado.
    """
    current_cuenta_id = get_jwt_identity()
    is_admin = is_current_user_admin()

    if int(current_cuenta_id) != user_id and not is_admin:
        return jsonify({"error": "No tienes permiso para consultar estos pedidos."}), 403

    orders = get_orders_by_user(user_id)
    return jsonify({"success": True, "orders": orders}), 200
