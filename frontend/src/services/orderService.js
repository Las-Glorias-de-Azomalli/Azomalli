/**
 * Servicio de Pedidos — Centraliza las peticiones HTTP relacionadas con encargos.
 */
import { API_ENDPOINTS } from '../config/api';

/**
 * Crea un nuevo pedido en el backend para el usuario autenticado.
 * 
 * @param {Object} orderData
 * @param {Array} orderData.items - Lista de productos en el carrito
 * @param {string} orderData.fecha_entrega - Fecha en formato YYYY-MM-DD
 * @param {string} [orderData.lugar_entrega] - Dirección o lugar de recogida
 * @param {string} [orderData.pago] - Método de pago ('EFECTIVO' o 'TRANSFERENCIA')
 * @param {string} [token] - Token JWT de autenticación opcional
 * @returns {Promise<Object>} Respuesta del servidor con los detalles del pedido creado
 */
export async function createOrder(orderData, token = null) {
  const authToken = token || localStorage.getItem('azomalli_token');
  const headers = {
    'Content-Type': 'application/json',
  };

  if (authToken) {
    headers['Authorization'] = `Bearer ${authToken}`;
  }

  const response = await fetch(API_ENDPOINTS.ORDERS.CREATE, {
    method: 'POST',
    headers,
    body: JSON.stringify(orderData)
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || `Error en el servidor al procesar el pedido (${response.status})`);
  }

  return data;
}

/**
 * Consulta la lista de pedidos realizados por el usuario actual.
 * 
 * @param {string} [token]
 * @returns {Promise<Array>} Lista de pedidos
 */
export async function fetchUserOrders(token = null, status = null) {
  const authToken = token || localStorage.getItem('azomalli_token');
  const headers = {
    'Content-Type': 'application/json',
  };

  if (authToken) {
    headers['Authorization'] = `Bearer ${authToken}`;
  }

  const endpoint = API_ENDPOINTS.ORDERS.LIST || API_ENDPOINTS.ORDERS.CREATE;
  const url = status ? `${endpoint}?estado=${encodeURIComponent(status)}` : endpoint;

  const response = await fetch(url, {
    method: 'GET',
    headers
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || `Error al obtener pedidos (${response.status})`);
  }

  return data.orders || [];
}

/**
 * Consulta los detalles de un pedido específico por ID.
 * 
 * @param {number|string} orderId
 * @param {string} [token]
 * @returns {Promise<Object>} Datos del pedido
 */
export async function fetchOrderById(orderId, token = null) {
  const authToken = token || localStorage.getItem('azomalli_token');
  const headers = {
    'Content-Type': 'application/json',
  };

  if (authToken) {
    headers['Authorization'] = `Bearer ${authToken}`;
  }

  const response = await fetch(API_ENDPOINTS.ORDERS.BY_ID(orderId), {
    method: 'GET',
    headers
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || `Error al consultar pedido (${response.status})`);
  }

  return data.pedido;
}

/**
 * Cambia el estado de un pedido (solo ADMINISTRADOR).
 *
 * @param {number|string} orderId
 * @param {string} estado - 'PENDIENTE' | 'LISTO_PARA_RECOGER' | 'ENTREGADO' | 'CANCELADO'
 * @param {string} [token]
 * @returns {Promise<{ pedido: Object, whatsapp_notification: { sent: boolean, reason: string | null } | null }>}
 */
export async function updateOrderStatus(orderId, estado, token = null, motivoResolucion = null) {
  const authToken = token || localStorage.getItem('azomalli_token');
  const headers = {
    'Content-Type': 'application/json',
  };

  if (authToken) {
    headers['Authorization'] = `Bearer ${authToken}`;
  }

  const payload = { estado };
  if (motivoResolucion && String(motivoResolucion).trim()) {
    payload.motivo_resolucion = String(motivoResolucion).trim();
  }

  const response = await fetch(API_ENDPOINTS.ORDERS.UPDATE_STATUS(orderId), {
    method: 'PATCH',
    headers,
    body: JSON.stringify(payload)
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || `Error al actualizar el estado del pedido (${response.status})`);
  }

  return {
    pedido: data.pedido,
    whatsapp_notification: data.whatsapp_notification || null
  };
}

/**
 * Reprograma la fecha de entrega de un pedido no terminal (solo ADMINISTRADOR).
 *
 * @param {number|string} orderId
 * @param {string} fechaEntrega - Nueva fecha YYYY-MM-DD
 * @param {string|null} [motivo]
 * @param {string|null} [token]
 * @returns {Promise<{ pedido: Object, whatsapp_notification: { sent: boolean, reason: string | null } | null }>}
 */
export async function rescheduleOrder(orderId, fechaEntrega, motivo = null, token = null) {
  const authToken = token || localStorage.getItem('azomalli_token');
  const headers = {
    'Content-Type': 'application/json',
  };

  if (authToken) {
    headers['Authorization'] = `Bearer ${authToken}`;
  }

  const payload = { fecha_entrega: fechaEntrega };
  if (motivo && String(motivo).trim()) {
    payload.motivo = String(motivo).trim();
  }

  const response = await fetch(API_ENDPOINTS.ORDERS.RESCHEDULE(orderId), {
    method: 'PATCH',
    headers,
    body: JSON.stringify(payload)
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || `Error al reprogramar el pedido (${response.status})`);
  }

  return {
    pedido: data.pedido,
    whatsapp_notification: data.whatsapp_notification || null
  };
}

/**
 * Cancela de forma segura pedidos vencidos cuyo pago en línea (Mercado Pago) nunca fue aprobado.
 *
 * @param {string|null} [token]
 * @returns {Promise<{ cancelled_count: number, cancelled_orders: Array }>}
 */
export async function expireUnpaidOrders(token = null) {
  const authToken = token || localStorage.getItem('azomalli_token');
  const headers = {
    'Content-Type': 'application/json',
  };

  if (authToken) {
    headers['Authorization'] = `Bearer ${authToken}`;
  }

  const response = await fetch(API_ENDPOINTS.ORDERS.EXPIRE_UNPAID, {
    method: 'POST',
    headers
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || `Error al cancelar pedidos impagos vencidos (${response.status})`);
  }

  return {
    cancelled_count: data.cancelled_count || 0,
    cancelled_orders: data.cancelled_orders || []
  };
}

/**
 * Formatea el resultado real de la notificación por WhatsApp devuelto por el backend
 * para mostrarlo en avisos y toasts administrativos sin simular envíos.
 *
 * @param {{ sent?: boolean, reason?: string | null } | null | undefined} whatsappNotification
 * @returns {{ bannerSuffix: string, toastSuffix: string }}
 */
export function formatWhatsAppNotificationSummary(whatsappNotification) {
  if (!whatsappNotification || typeof whatsappNotification !== 'object') {
    return { bannerSuffix: '', toastSuffix: '' };
  }

  if (whatsappNotification.sent === true) {
    return {
      bannerSuffix: ' Se envió aviso por WhatsApp al cliente.',
      toastSuffix: ' · WhatsApp enviado'
    };
  }

  const reason = String(whatsappNotification.reason || '').trim();
  return {
    bannerSuffix: reason
      ? ` No se envió aviso por WhatsApp: ${reason}`
      : ' No se envió aviso por WhatsApp.',
    toastSuffix: reason
      ? ` · WhatsApp no enviado (${reason})`
      : ' · WhatsApp no enviado'
  };
}
