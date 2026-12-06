/**
 * Configuración centralizada de la API.
 * 
 * Cambio de URL base en un solo lugar mediante variables de entorno
 */

// Si está definida la variable de entorno la usa, de lo contrario usa ruta relativa (útil con proxy en desarrollo)
export const API_BASE_URL = (process.env.REACT_APP_API_BASE_URL || '').replace(/\/+$/, '');

/**
 * Diccionario centralizado de endpoints.
 */
export const API_ENDPOINTS = {
  BASE_URL: API_BASE_URL,

  // Catálogo de Productos
  PRODUCTS: {
    LIST: `${API_BASE_URL}/api/products`,
    BY_ID: (id) => `${API_BASE_URL}/api/products/${id}`,
    CREATE: `${API_BASE_URL}/api/products`,
    UPDATE: (id) => `${API_BASE_URL}/api/products/${id}`,
    UPLOAD_IMAGE: `${API_BASE_URL}/api/products/upload-image`,
    ARCHIVE: (id) => `${API_BASE_URL}/api/products/${id}/archive`,
    RESTORE: (id) => `${API_BASE_URL}/api/products/${id}/restore`,
    DELETE: (id) => `${API_BASE_URL}/api/products/${id}`,
  },

  // Pedidos / Encargos
  ORDERS: {
    CREATE: `${API_BASE_URL}/api/orders`,
    LIST: `${API_BASE_URL}/api/orders`,
    BY_ID: (id) => `${API_BASE_URL}/api/orders/${id}`,
    BY_USER: (userId) => `${API_BASE_URL}/api/orders/user/${userId}`,
    UPDATE_STATUS: (id) => `${API_BASE_URL}/api/orders/${id}/status`,
    RESCHEDULE: (id) => `${API_BASE_URL}/api/orders/${id}/reschedule`,
    EXPIRE_UNPAID: `${API_BASE_URL}/api/orders/expire-unpaid`,
  },

  // Pagos en línea (Mercado Pago Checkout Pro)
  PAYMENTS: {
    MP_PREFERENCE: `${API_BASE_URL}/api/payments/mercadopago/preference`,
    MP_CONFIRM: `${API_BASE_URL}/api/payments/mercadopago/confirm`,
  },

  // Autenticación y Cuentas
  AUTH: {
    LOGIN: `${API_BASE_URL}/api/auth/login`,
    LOGOUT: `${API_BASE_URL}/api/auth/logout`,
    REGISTER: `${API_BASE_URL}/api/auth/register`,
    RECOVER_PASSWORD: `${API_BASE_URL}/api/auth/recover-password`,
    VALIDATE_RECOVERY_TOKEN: `${API_BASE_URL}/api/auth/reset-password/validate`,
    RESET_PASSWORD: `${API_BASE_URL}/api/auth/reset-password`,
    PROFILE: `${API_BASE_URL}/api/auth/profile`,
  },

  // Panel de Administración
  ADMIN: {
    DASHBOARD: `${API_BASE_URL}/api/admin/dashboard`,
  },

  // Cartera de Clientes (Administración)
  CLIENTS: {
    LIST: `${API_BASE_URL}/api/clients`,
    BY_ID: (id) => `${API_BASE_URL}/api/clients/${id}`,
    CREATE: `${API_BASE_URL}/api/clients`,
    UPDATE: (id) => `${API_BASE_URL}/api/clients/${id}`,
    DEACTIVATE: (id) => `${API_BASE_URL}/api/clients/${id}/deactivate`,
    ACTIVATE: (id) => `${API_BASE_URL}/api/clients/${id}/activate`,
    DELETE: (id) => `${API_BASE_URL}/api/clients/${id}`,
  }
};

/**
 * Construir URL con query parameters a partir de un objeto.
 * 
 * @param {string} endpoint - URL base del endpoint
 * @param {Object} [params] - Parámetros clave-valor para la consulta
 * @returns {string} URL formateada con query params
 */
export function buildApiUrl(endpoint, params = {}) {
  const query = Object.entries(params)
    .filter(([_, value]) => value !== undefined && value !== null && value !== '')
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .join('&');

  return query ? `${endpoint}?${query}` : endpoint;
}
