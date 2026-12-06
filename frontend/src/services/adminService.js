/**
 * Servicio de Administración — Peticiones HTTP del panel administrativo (dashboard).
 */
import { API_ENDPOINTS, buildApiUrl } from '../config/api';

function getAuthHeaders(token = null) {
  const headers = {};
  const authToken =
    token || (typeof localStorage !== 'undefined' ? localStorage.getItem('azomalli_token') : null);
  if (authToken) {
    headers['Authorization'] = `Bearer ${authToken}`;
  }
  return headers;
}

/**
 * Consulta los datos del dashboard administrativo para un rango de fechas.
 * Sin fechas, el backend usa los últimos 7 días terminando hoy.
 *
 * @param {Object} [params]
 * @param {string} [params.desde] - Fecha inicial YYYY-MM-DD
 * @param {string} [params.hasta] - Fecha final YYYY-MM-DD
 * @param {string} [token]
 * @returns {Promise<Object>} { rango, kpis, ventas_por_dia, top_productos, pedidos_recientes }
 */
export async function fetchDashboard({ desde, hasta } = {}, token = null, options = {}) {
  const url = buildApiUrl(API_ENDPOINTS.ADMIN.DASHBOARD, { desde, hasta });

  const fetchOptions = {
    method: 'GET',
    headers: getAuthHeaders(token)
  };
  if (options && options.signal) {
    fetchOptions.signal = options.signal;
  }

  const response = await fetch(url, fetchOptions);

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Error al consultar el dashboard (${response.status})`);
  }

  return data;
}
