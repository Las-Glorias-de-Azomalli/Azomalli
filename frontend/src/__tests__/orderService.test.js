import {
  updateOrderStatus,
  formatWhatsAppNotificationSummary
} from '../services/orderService';

describe('Servicio orderService — updateOrderStatus y WhatsApp', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  test('updateOrderStatus retorna pedido y whatsapp_notification desde la respuesta del backend', async () => {
    const mockPedido = { pedido_id: 42, codigo_pedido: 'AG-0042', estado: 'LISTO_PARA_RECOGER' };
    const mockWa = { sent: true, reason: null };

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        pedido: mockPedido,
        whatsapp_notification: mockWa
      })
    });

    const result = await updateOrderStatus(42, 'LISTO_PARA_RECOGER', 'admin-jwt');

    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/orders/42/status'),
      expect.objectContaining({
        method: 'PATCH',
        headers: expect.objectContaining({
          'Content-Type': 'application/json',
          Authorization: 'Bearer admin-jwt'
        }),
        body: JSON.stringify({ estado: 'LISTO_PARA_RECOGER' })
      })
    );
    expect(result).toEqual({
      pedido: mockPedido,
      whatsapp_notification: mockWa
    });
  });

  test('formatWhatsAppNotificationSummary formatea envío exitoso, fallo con motivo y ausencia sin simular', () => {
    expect(formatWhatsAppNotificationSummary(null)).toEqual({
      bannerSuffix: '',
      toastSuffix: ''
    });

    expect(formatWhatsAppNotificationSummary({ sent: true, reason: null })).toEqual({
      bannerSuffix: ' Se envió aviso por WhatsApp al cliente.',
      toastSuffix: ' · WhatsApp enviado'
    });

    expect(
      formatWhatsAppNotificationSummary({
        sent: false,
        reason: 'Notificaciones de WhatsApp no configuradas en el servidor.'
      })
    ).toEqual({
      bannerSuffix:
        ' No se envió aviso por WhatsApp: Notificaciones de WhatsApp no configuradas en el servidor.',
      toastSuffix:
        ' · WhatsApp no enviado (Notificaciones de WhatsApp no configuradas en el servidor.)'
    });
  });
});
