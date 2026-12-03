import {
  createMercadoPagoPreference,
  confirmMercadoPagoPayment,
  getPaymentStatusInfo,
  getPaymentMethodLabel
} from '../services/paymentService';
import { API_ENDPOINTS } from '../config/api';

describe('Servicio paymentService (Mercado Pago)', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    localStorage.clear();
    global.fetch = jest.fn();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  test('createMercadoPagoPreference envía pedido_id con Authorization Bearer y retorna preferencia', async () => {
    global.fetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        preference_id: 'PREF-123',
        checkout_url: 'https://sandbox.mercadopago.com.mx/checkout/v1/redirect?pref_id=PREF-123',
        is_sandbox: true
      })
    });

    const data = await createMercadoPagoPreference(42, 'jwt-token-abc');

    expect(global.fetch).toHaveBeenCalledWith(
      API_ENDPOINTS.PAYMENTS.MP_PREFERENCE,
      expect.objectContaining({
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer jwt-token-abc'
        },
        body: JSON.stringify({ pedido_id: 42 })
      })
    );
    expect(data.preference_id).toBe('PREF-123');
    expect(data.checkout_url).toContain('mercadopago.com.mx');
  });

  test('createMercadoPagoPreference propaga el error real del servidor (ej. 503)', async () => {
    global.fetch.mockResolvedValueOnce({
      ok: false,
      status: 503,
      json: async () => ({
        success: false,
        error: 'Mercado Pago no está configurado en el servidor.'
      })
    });

    await expect(createMercadoPagoPreference(42, 'jwt-token-abc')).rejects.toThrow(
      'Mercado Pago no está configurado en el servidor.'
    );
  });

  test('confirmMercadoPagoPayment envía pedido_id y payment_id al backend', async () => {
    global.fetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        pedido: {
          pedido_id: 42,
          estado_pago: 'APROBADO',
          mp_payment_id: '99887766'
        }
      })
    });

    const data = await confirmMercadoPagoPayment(42, '99887766', 'jwt-token-abc');

    expect(global.fetch).toHaveBeenCalledWith(
      API_ENDPOINTS.PAYMENTS.MP_CONFIRM,
      expect.objectContaining({
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer jwt-token-abc'
        },
        body: JSON.stringify({ pedido_id: 42, payment_id: '99887766' })
      })
    );
    expect(data.pedido.estado_pago).toBe('APROBADO');
  });

  test('getPaymentStatusInfo y getPaymentMethodLabel devuelven etiquetas esperadas', () => {
    expect(getPaymentStatusInfo('PENDIENTE')).toEqual({
      label: 'Pago pendiente',
      badgeClass: 'payment-badge-pending'
    });
    expect(getPaymentStatusInfo('APROBADO')).toEqual({
      label: 'Pagado',
      badgeClass: 'payment-badge-approved'
    });
    expect(getPaymentStatusInfo('RECHAZADO')).toEqual({
      label: 'Pago rechazado',
      badgeClass: 'payment-badge-rejected'
    });
    expect(getPaymentStatusInfo('REEMBOLSADO')).toEqual({
      label: 'Reembolsado',
      badgeClass: 'payment-badge-refunded'
    });
    expect(getPaymentStatusInfo('NO_APLICA')).toBeNull();

    expect(getPaymentMethodLabel('EFECTIVO')).toBe('Efectivo');
    expect(getPaymentMethodLabel('TRANSFERENCIA')).toBe('Transferencia / Tarjeta (Mercado Pago)');
  });
});
