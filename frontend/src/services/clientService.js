/**
 * Servicio de Clientes — Centraliza las peticiones HTTP del módulo administrativo de Clientes.
 */
import { API_ENDPOINTS, buildApiUrl } from '../config/api';

function getAuthHeaders(token = null, includeJsonContentType = false) {
  const headers = {};
  if (includeJsonContentType) {
    headers['Content-Type'] = 'application/json';
  }
  const authToken =
    token || (typeof localStorage !== 'undefined' ? localStorage.getItem('azomalli_token') : null);
  if (authToken) {
    headers['Authorization'] = `Bearer ${authToken}`;
  }
  return headers;
}

/**
 * Consulta la cartera de clientes con búsqueda, filtro y estado opcionales.
 *
 * @param {Object} [params]
 * @param {string} [params.search]
 * @param {string} [params.filter] - 'all' | 'with_orders' | 'without_orders' | 'in_progress'
 * @param {string} [params.status] - 'active' | 'inactive' | 'all'
 * @param {string} [token]
 * @returns {Promise<Array>}
 */
export async function fetchClients({ search, filter, status } = {}, token = null) {
  const url = buildApiUrl(API_ENDPOINTS.CLIENTS.LIST, {
    search: search ? search.trim() : undefined,
    filter: filter && filter !== 'all' ? filter : undefined,
    status: status && status !== 'all' ? status : undefined
  });

  const response = await fetch(url, {
    method: 'GET',
    headers: getAuthHeaders(token, false)
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Error al consultar clientes (${response.status})`);
  }

  return Array.isArray(data.clients) ? data.clients : [];
}

/**
 * Consulta el perfil completo de un cliente por su ID de cuenta.
 *
 * @param {number|string} id
 * @param {string} [token]
 * @returns {Promise<Object>}
 */
export async function fetchClientById(id, token = null) {
  const response = await fetch(API_ENDPOINTS.CLIENTS.BY_ID(id), {
    method: 'GET',
    headers: getAuthHeaders(token, false)
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Error al consultar cliente ${id} (${response.status})`);
  }

  return data.client || data;
}

/**
 * Crea un nuevo cliente en la cartera.
 *
 * @param {Object} clientData
 * @param {string} [token]
 * @returns {Promise<Object>}
 */
export async function createClient(clientData, token = null) {
  const response = await fetch(API_ENDPOINTS.CLIENTS.CREATE, {
    method: 'POST',
    headers: getAuthHeaders(token, true),
    body: JSON.stringify(clientData)
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Error al crear cliente (${response.status})`);
  }

  return data.client || data;
}

/**
 * Actualiza los datos de un cliente existente.
 *
 * @param {number|string} id
 * @param {Object} clientData
 * @param {string} [token]
 * @returns {Promise<Object>}
 */
export async function updateClient(id, clientData, token = null) {
  const response = await fetch(API_ENDPOINTS.CLIENTS.UPDATE(id), {
    method: 'PUT',
    headers: getAuthHeaders(token, true),
    body: JSON.stringify(clientData)
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Error al actualizar cliente (${response.status})`);
  }

  return data.client || data;
}

/**
 * Desactiva/archiva la cuenta de un cliente (activo = false) conservando su historial.
 *
 * @param {number|string} id
 * @param {string} [token]
 * @returns {Promise<Object>}
 */
export async function deactivateClient(id, token = null) {
  const response = await fetch(API_ENDPOINTS.CLIENTS.DEACTIVATE(id), {
    method: 'POST',
    headers: getAuthHeaders(token, false)
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Error al desactivar cliente (${response.status})`);
  }

  return data.client || data;
}

/**
 * Reactiva una cuenta de cliente previamente desactivada (activo = true).
 *
 * @param {number|string} id
 * @param {string} [token]
 * @returns {Promise<Object>}
 */
export async function activateClient(id, token = null) {
  const response = await fetch(API_ENDPOINTS.CLIENTS.ACTIVATE(id), {
    method: 'POST',
    headers: getAuthHeaders(token, false)
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Error al activar cliente (${response.status})`);
  }

  return data.client || data;
}
