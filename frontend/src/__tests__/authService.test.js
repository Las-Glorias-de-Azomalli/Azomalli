import { authService } from '../services/authService';
import { API_ENDPOINTS } from '../config/api';

describe('Servicio authService — Recuperación de contraseña', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    global.fetch = jest.fn();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  test('requestPasswordRecovery envía POST con correo normalizado', async () => {
    global.fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ message: 'Enlace enviado.' })
    });

    const res = await authService.requestPasswordRecovery('  ana@example.com  ');
    expect(res).toEqual({ message: 'Enlace enviado.' });
    expect(global.fetch).toHaveBeenCalledWith(
      API_ENDPOINTS.AUTH.RECOVER_PASSWORD,
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ email: 'ana@example.com' })
      })
    );
  });

  test('validateRecoveryToken consulta GET con query param token y propaga error con código', async () => {
    global.fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ valid: true, email_masked: 'a***@example.com' })
    });

    const validRes = await authService.validateRecoveryToken('abc123');
    expect(validRes.valid).toBe(true);
    expect(global.fetch).toHaveBeenCalledWith(
      `${API_ENDPOINTS.AUTH.VALIDATE_RECOVERY_TOKEN}?token=abc123`,
      { method: 'GET' }
    );

    global.fetch.mockResolvedValueOnce({
      ok: false,
      json: async () => ({ valid: false, code: 'EXPIRED_TOKEN', error: 'Enlace expirado.' })
    });

    await expect(authService.validateRecoveryToken('old')).rejects.toMatchObject({
      message: 'Enlace expirado.',
      code: 'EXPIRED_TOKEN'
    });
  });

  test('resetPassword envía POST con token, password y confirm_password', async () => {
    global.fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ message: 'Contraseña actualizada.' })
    });

    const res = await authService.resetPassword('tok1', 'NuevaClave2026', 'NuevaClave2026');
    expect(res).toEqual({ message: 'Contraseña actualizada.' });
    expect(global.fetch).toHaveBeenCalledWith(
      API_ENDPOINTS.AUTH.RESET_PASSWORD,
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          token: 'tok1',
          password: 'NuevaClave2026',
          confirm_password: 'NuevaClave2026'
        })
      })
    );
  });
});
