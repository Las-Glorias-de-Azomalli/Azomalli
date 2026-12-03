/**
 * Servicio de Pagos — Centraliza las peticiones HTTP de Mercado Pago Checkout Pro.
 */
import { API_ENDPOINTS } from '../config/api';

/**
 * Crea una preferencia de pago en Mercado Pago para un pedido existente.
 *
 * @param {number|string} pedidoId
 * @param {string} [token]
 * @returns {Promise<{ success: boolean, preference_id: string, checkout_url: string, is_sandbox?: boolean }>}
 */
export async function createMercadoPagoPreference(pedidoId, token = null) {
  const authToken = token || localStorage.getItem('azomalli_token');
  const headers = {
    'Content-Type': 'application/json',
  };

  if (authToken) {
    headers['Authorization'] = `Bearer ${authToken}`;
  }

  const response = await fetch(API_ENDPOINTS.PAYMENTS.MP_PREFERENCE, {
    method: 'POST',
    headers,
    body: JSON.stringify({ pedido_id: Number(pedidoId) }),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      data.error || `Error al iniciar el pago con Mercado Pago (${response.status})`
    );
  }

  return data;
}

/**
 * Verifica y sincroniza en el backend el estado real de un pago al regresar de Mercado Pago.
 *
 * @param {number|string} pedidoId
 * @param {string|number} paymentId
 * @param {string} [token]
 * @returns {Promise<{ success: boolean, pedido: Object }>}
 */
export async function confirmMercadoPagoPayment(pedidoId, paymentId, token = null) {
  const authToken = token || localStorage.getItem('azomalli_token');
  const headers = {
    'Content-Type': 'application/json',
  };

  if (authToken) {
    headers['Authorization'] = `Bearer ${authToken}`;
  }

  const response = await fetch(API_ENDPOINTS.PAYMENTS.MP_CONFIRM, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      pedido_id: Number(pedidoId),
      payment_id: String(paymentId),
    }),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      data.error || `Error al confirmar el pago con Mercado Pago (${response.status})`
    );
  }

  return data;
}

/**
 * Redirige el navegador hacia la URL real de Checkout Pro devuelta por Mercado Pago.
 *
 * @param {string} checkoutUrl
 */
export function redirectToCheckout(checkoutUrl) {
  window.location.assign(checkoutUrl);
}

/**
 * Traduce el ENUM estado_pago a etiqueta y clase visual para pedidos pagados en línea.
 *
 * @param {string} estadoPago
 * @returns {{ label: string, badgeClass: string } | null}
 */
export function getPaymentStatusInfo(estadoPago) {
  const status = String(estadoPago || '').trim().toUpperCase();
  if (status === 'APROBADO') {
    return { label: 'Pagado', badgeClass: 'payment-badge-approved' };
  }
  if (status === 'PENDIENTE') {
    return { label: 'Pago pendiente', badgeClass: 'payment-badge-pending' };
  }
  if (status === 'RECHAZADO') {
    return { label: 'Pago rechazado', badgeClass: 'payment-badge-rejected' };
  }
  if (status === 'REEMBOLSADO') {
    return { label: 'Reembolsado', badgeClass: 'payment-badge-refunded' };
  }
  return null;
}

/**
 * Devuelve la etiqueta legible del método de pago registrado en el pedido.
 *
 * @param {string} pago
 * @returns {string}
 */
export function getPaymentMethodLabel(pago) {
  const raw = String(pago || '').trim();
  const upper = raw.toUpperCase();
  if (upper === 'EFECTIVO') return 'Efectivo';
  if (upper === 'TRANSFERENCIA') return 'Transferencia / Tarjeta (Mercado Pago)';
  return raw || 'Efectivo';
}
