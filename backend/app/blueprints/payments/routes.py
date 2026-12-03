"""Rutas y controladores del módulo de Pagos (Mercado Pago Checkout Pro)."""

import logging
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity, get_jwt

from app.database import db
from app.models.cuenta import Cuenta
from app.models.enums import RolDeUsuario, MetodoDePago, EstadoPedido, EstadoPago
from app.services import (
    get_order_by_id,
    attach_mp_preference,
    sync_order_payment_from_mp,
)
from app.mercadopago_service import (
    get_mercadopago_config,
    is_mercadopago_configured,
    create_checkout_preference,
    get_payment_by_id,
    verify_webhook_signature,
    MercadoPagoNotConfiguredError,
    MercadoPagoAPIError,
)

logger = logging.getLogger(__name__)
payments_bp = Blueprint("payments", __name__)


def _is_admin_user(current_cuenta_id, claims):
    """Verifica si el usuario autenticado tiene rol ADMINISTRADOR en el token o en la BD."""
    if claims and claims.get("rol") == RolDeUsuario.ADMINISTRADOR.value:
        return True
    try:
        cuenta = db.session.get(Cuenta, int(current_cuenta_id))
        if cuenta:
            rol_str = cuenta.rol.value if hasattr(cuenta.rol, "value") else str(cuenta.rol)
            return rol_str == RolDeUsuario.ADMINISTRADOR.value
    except Exception:
        pass
    return False


@payments_bp.route("/mercadopago/preference", methods=["POST"])
@jwt_required()
def create_mp_preference():
    """
    Crea una preferencia de pago en Mercado Pago Checkout Pro para un pedido existente.
    ---
    tags:
      - Pagos
    security:
      - BearerAuth: []
    parameters:
      - in: body
        name: body
        required: true
        schema:
          type: object
          required:
            - pedido_id
          properties:
            pedido_id:
              type: integer
    responses:
      200:
        description: Preferencia creada con URL de Checkout Pro.
      400:
        description: Pedido inválido, método de pago en efectivo, cancelado o ya pagado.
      401:
        description: No autorizado.
      403:
        description: El pedido pertenece a otro usuario.
      404:
        description: Pedido no encontrado.
      502:
        description: Error al comunicarse con la API de Mercado Pago.
      503:
        description: Mercado Pago no está configurado en el servidor.
    """
    current_cuenta_id = get_jwt_identity()
    claims = get_jwt()
    is_admin = _is_admin_user(current_cuenta_id, claims)

    data = request.get_json(silent=True) or {}
    raw_pedido_id = data.get("pedido_id")
    try:
        pedido_id = int(raw_pedido_id)
    except (TypeError, ValueError):
        return jsonify({"success": False, "error": "El campo 'pedido_id' debe ser un entero válido."}), 400

    order = get_order_by_id(pedido_id)
    if not order:
        return jsonify({"success": False, "error": "Pedido no encontrado."}), 404

    if order["cuenta_id"] != int(current_cuenta_id) and not is_admin:
        return jsonify({"success": False, "error": "No tienes permiso para pagar este pedido."}), 403

    if order["pago"] != MetodoDePago.TRANSFERENCIA.value:
        return jsonify({
            "success": False,
            "error": "Este pedido fue registrado para pago en efectivo y no requiere Mercado Pago.",
        }), 400

    if order["estado"] in (EstadoPedido.CANCELADO.value, EstadoPedido.ENTREGADO.value):
        return jsonify({
            "success": False,
            "error": "No es posible iniciar el pago de un pedido cancelado o entregado.",
        }), 400

    if order.get("estado_pago") == EstadoPago.APROBADO.value:
        return jsonify({
            "success": False,
            "error": "Este pedido ya cuenta con un pago aprobado.",
        }), 400

    if not is_mercadopago_configured():
        return jsonify({
            "success": False,
            "error": "Mercado Pago no está configurado en el servidor.",
        }), 503

    try:
        preference = create_checkout_preference(order)
    except MercadoPagoNotConfiguredError as exc:
        return jsonify({"success": False, "error": str(exc)}), 503
    except ValueError as exc:
        return jsonify({"success": False, "error": str(exc)}), 400
    except MercadoPagoAPIError as exc:
        return jsonify({"success": False, "error": str(exc)}), 502

    attach_mp_preference(pedido_id, preference["preference_id"])

    return jsonify({
        "success": True,
        "preference_id": preference["preference_id"],
        "checkout_url": preference["checkout_url"],
        "is_sandbox": preference["is_sandbox"],
    }), 200


@payments_bp.route("/mercadopago/webhook", methods=["POST"])
def mercadopago_webhook():
    """
    Recibe notificaciones Webhook oficiales desde los servidores de Mercado Pago.
    ---
    tags:
      - Pagos
    responses:
      200:
        description: Notificación procesada o ignorada correctamente.
      401:
        description: Firma x-signature inválida o ausente cuando MERCADOPAGO_WEBHOOK_SECRET está configurado.
      502:
        description: Error al consultar el pago en Mercado Pago.
      503:
        description: Mercado Pago no está configurado en el servidor.
    """
    payload = request.get_json(silent=True) or {}
    if not isinstance(payload, dict):
        payload = {}

    event_type = str(
        payload.get("type")
        or payload.get("topic")
        or request.args.get("type")
        or request.args.get("topic")
        or ""
    ).strip().lower()

    query_data_id = request.args.get("data.id") or request.args.get("id")
    body_data = payload.get("data") if isinstance(payload.get("data"), dict) else {}
    body_data_id = body_data.get("id") or payload.get("id")
    data_id = query_data_id or body_data_id

    cfg = get_mercadopago_config()
    if cfg["webhook_secret"]:
        x_signature = request.headers.get("x-signature", "")
        x_request_id = request.headers.get("x-request-id", "")
        if not verify_webhook_signature(
            x_signature=x_signature,
            x_request_id=x_request_id,
            data_id=data_id,
            secret=cfg["webhook_secret"],
        ):
            logger.warning("Webhook de Mercado Pago rechazado por firma inválida.")
            return jsonify({"success": False, "error": "Firma de webhook inválida."}), 401

    # Solo procesamos notificaciones de pagos; otros tópicos (merchant_order, etc.) se confirman con 200
    if event_type != "payment" or not data_id:
        return jsonify({"success": True, "ignored": True}), 200

    if not is_mercadopago_configured():
        return jsonify({
            "success": False,
            "error": "Mercado Pago no está configurado en el servidor.",
        }), 503

    try:
        payment_data = get_payment_by_id(data_id)
    except MercadoPagoNotConfiguredError as exc:
        return jsonify({"success": False, "error": str(exc)}), 503
    except ValueError as exc:
        logger.warning("Webhook recibido con payment_id inválido (%s): %s", data_id, exc)
        return jsonify({"success": True, "ignored": True}), 200
    except MercadoPagoAPIError as exc:
        logger.warning("Error consultando pago %s desde webhook: %s", data_id, exc)
        return jsonify({"success": False, "error": str(exc)}), 502

    try:
        pedido = sync_order_payment_from_mp(payment_data)
    except ValueError as exc:
        logger.warning("Pago %s ignorado al sincronizar pedido: %s", data_id, exc)
        return jsonify({"success": True, "ignored": True, "reason": str(exc)}), 200

    return jsonify({
        "success": True,
        "updated": pedido is not None,
        "pedido_id": pedido["pedido_id"] if pedido else None,
        "estado_pago": pedido["estado_pago"] if pedido else None,
    }), 200


@payments_bp.route("/mercadopago/confirm", methods=["POST"])
@jwt_required()
def confirm_mp_payment():
    """
    Confirma server-side el estado real de un pago al regresar del Checkout Pro.
    ---
    tags:
      - Pagos
    security:
      - BearerAuth: []
    parameters:
      - in: body
        name: body
        required: true
        schema:
          type: object
          required:
            - pedido_id
            - payment_id
          properties:
            pedido_id:
              type: integer
            payment_id:
              type: string
    responses:
      200:
        description: Estado del pago sincronizado directamente desde Mercado Pago.
      400:
        description: Datos faltantes o el pago no corresponde al pedido.
      401:
        description: No autorizado.
      403:
        description: El pedido pertenece a otro usuario.
      404:
        description: Pedido no encontrado.
      502:
        description: Error al consultar la API de Mercado Pago.
      503:
        description: Mercado Pago no está configurado en el servidor.
    """
    current_cuenta_id = get_jwt_identity()
    claims = get_jwt()
    is_admin = _is_admin_user(current_cuenta_id, claims)

    data = request.get_json(silent=True) or {}
    raw_pedido_id = data.get("pedido_id")
    raw_payment_id = str(data.get("payment_id") or "").strip()

    try:
        pedido_id = int(raw_pedido_id)
    except (TypeError, ValueError):
        return jsonify({"success": False, "error": "El campo 'pedido_id' debe ser un entero válido."}), 400

    if not raw_payment_id:
        return jsonify({"success": False, "error": "El campo 'payment_id' es obligatorio."}), 400

    order = get_order_by_id(pedido_id)
    if not order:
        return jsonify({"success": False, "error": "Pedido no encontrado."}), 404

    if order["cuenta_id"] != int(current_cuenta_id) and not is_admin:
        return jsonify({"success": False, "error": "No tienes permiso para confirmar este pedido."}), 403

    if order["pago"] != MetodoDePago.TRANSFERENCIA.value:
        return jsonify({
            "success": False,
            "error": "Este pedido no corresponde a un pago en línea con Mercado Pago.",
        }), 400

    if not is_mercadopago_configured():
        return jsonify({
            "success": False,
            "error": "Mercado Pago no está configurado en el servidor.",
        }), 503

    try:
        payment_data = get_payment_by_id(raw_payment_id)
        updated_order = sync_order_payment_from_mp(payment_data, expected_pedido_id=pedido_id)
    except MercadoPagoNotConfiguredError as exc:
        return jsonify({"success": False, "error": str(exc)}), 503
    except ValueError as exc:
        return jsonify({"success": False, "error": str(exc)}), 400
    except MercadoPagoAPIError as exc:
        return jsonify({"success": False, "error": str(exc)}), 502

    if not updated_order:
        return jsonify({"success": False, "error": "Pedido no encontrado."}), 404

    return jsonify({
        "success": True,
        "pedido": updated_order,
    }), 200
