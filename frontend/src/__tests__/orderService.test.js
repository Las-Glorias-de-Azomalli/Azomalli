import { updateOrderStatus } from '../services/orderService';

describe('Servicio orderService — updateOrderStatus', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  test('updateOrderStatus envía PATCH con estado y retorna pedido y whatsapp_notification', async () => {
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

  test('updateOrderStatus incluye motivo recortado cuando se cancela un pedido con motivo', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        pedido: { pedido_id: 42, estado: 'CANCELADO' },
        whatsapp_notification: { sent: true, reason: null }
      })
    });

    await updateOrderStatus(42, 'CANCELADO', 'admin-jwt', '  Producto agotado  ');

    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/orders/42/status'),
      expect.objectContaining({
        method: 'PATCH',
        body: JSON.stringify({ estado: 'CANCELADO', motivo: 'Producto agotado' })
      })
    );
  });
});
