/**
 * Servicio de Autenticación — Gestiona llamadas a los endpoints de auth y almacenamiento local.
 */
import { API_ENDPOINTS, buildApiUrl } from '../config/api';

const TOKEN_KEY = 'azomalli_token';
const USER_KEY = 'azomalli_user';

async function parseJsonSafe(response) {
  try {
    return await response.json();
  } catch {
    return {};
  }
}

export const authService = {
  /**
   * Inicia sesión con correo y contraseña.
   * @param {string} email
   * @param {string} password
   * @returns {Promise<{ access_token: string, cuenta: object, message: string }>}
   */
  async login(email, password) {
    const response = await fetch(API_ENDPOINTS.AUTH.LOGIN, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ email, password })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'Credenciales inválidas');
    }

    if (data.access_token) {
      localStorage.setItem(TOKEN_KEY, data.access_token);
    }
    if (data.cuenta) {
      localStorage.setItem(USER_KEY, JSON.stringify(data.cuenta));
    }

    return data;
  },

  /**
   * Cierra sesión revocando el token en el backend (best-effort) y limpiando localStorage.
   */
  logout() {
    const storedToken = localStorage.getItem(TOKEN_KEY);
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);

    if (storedToken && typeof fetch === 'function') {
      fetch(API_ENDPOINTS.AUTH.LOGOUT, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${storedToken}`
        }
      }).catch(() => {});
    }
  },

  /**
   * Obtiene el token guardado en localStorage.
   * @returns {string|null}
   */
  getStoredToken() {
    return localStorage.getItem(TOKEN_KEY);
  },

  /**
   * Obtiene los datos del usuario guardados en localStorage.
   * @returns {object|null}
   */
  getStoredUser() {
    const raw = localStorage.getItem(USER_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  },

  /**
   * Consulta el perfil del usuario autenticado con el token JWT.
   * @param {string} token
   * @returns {Promise<object>}
   */
  async fetchProfile(token) {
    const response = await fetch(API_ENDPOINTS.AUTH.PROFILE, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });

    if (!response.ok) {
      throw new Error('Token inválido o expirado');
    }

    const data = await response.json();
    if (data.cuenta) {
      localStorage.setItem(USER_KEY, JSON.stringify(data.cuenta));
    }
    return data;
  },

  /**
   * Solicita el envío de un enlace de recuperación de contraseña al correo indicado.
   * @param {string} email
   * @returns {Promise<{ message: string }>}
   */
  async requestPasswordRecovery(email) {
    const response = await fetch(API_ENDPOINTS.AUTH.RECOVER_PASSWORD, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ email: String(email || '').trim() })
    });

    const data = await parseJsonSafe(response);
    if (!response.ok) {
      throw new Error(data.error || 'No fue posible procesar la solicitud de recuperación.');
    }

    return data;
  },

  /**
   * Verifica si un token de recuperación es válido y sigue vigente.
   * @param {string} token
   * @returns {Promise<{ valid: boolean, email_masked?: string, expires_at?: string }>}
   */
  async validateRecoveryToken(token) {
    const url = buildApiUrl(API_ENDPOINTS.AUTH.VALIDATE_RECOVERY_TOKEN, { token });
    const response = await fetch(url, { method: 'GET' });
    const data = await parseJsonSafe(response);

    if (!response.ok || !data.valid) {
      const error = new Error(data.error || 'El enlace de recuperación no es válido o ha expirado.');
      error.code = data.code || 'INVALID_TOKEN';
      throw error;
    }

    return data;
  },

  /**
   * Restablece la contraseña de la cuenta usando el token de recuperación.
   * @param {string} token
   * @param {string} password
   * @param {string} confirmPassword
   * @returns {Promise<{ message: string }>}
   */
  async resetPassword(token, password, confirmPassword) {
    const response = await fetch(API_ENDPOINTS.AUTH.RESET_PASSWORD, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        token,
        password,
        confirm_password: confirmPassword
      })
    });

    const data = await parseJsonSafe(response);
    if (!response.ok) {
      const error = new Error(data.error || 'No fue posible actualizar tu contraseña.');
      if (data.code) {
        error.code = data.code;
      }
      throw error;
    }

    return data;
  }
};
