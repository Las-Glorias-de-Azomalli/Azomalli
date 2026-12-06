import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { OrderDetailPage } from '../pages/OrderDetailPage';
import { DEMO_ORDERS } from '../pages/OrdersPage';
import * as AuthContextModule from '../context/AuthContext';
import * as OrderServiceModule from '../services/orderService';
import * as PaymentServiceModule from '../services/paymentService';

describe('Pantalla OrderDetailPage (Figma 81:1829)', () => {
  beforeEach(() => {
    jest.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: { nombre: 'Ana', primer_apellido: 'García', email: 'ana@example.com' },
      token: 'fake-jwt-token',
      isAuthenticated: true
    });
    jest.spyOn(OrderServiceModule, 'fetchOrderById').mockImplementation(async (id) => {
      return DEMO_ORDERS.find((o) => o.pedido_id === Number(id)) || DEMO_ORDERS[0];
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('Renderiza encabezado del pedido AG-1048, banner y botón Volver a Mis pedidos', async () => {
    const handleNavigate = jest.fn();
    render(<OrderDetailPage orderId={1048} onNavigate={handleNavigate} />);

    await waitFor(() => {
      expect(screen.getByText('Pedido AG-1048')).toBeInTheDocument();
    });

    expect(screen.getByText('CADA DETALLE, HECHO CON CARIÑO')).toBeInTheDocument();
    expect(
      screen.getByText('Tu selección y los detalles de entrega, en un solo lugar.')
    ).toBeInTheDocument();

    // Botón Volver a Mis pedidos
    const btnBack = screen.getByRole('button', { name: /Volver a Mis pedidos/i });
    expect(btnBack).toBeInTheDocument();
    fireEvent.click(btnBack);
    expect(handleNavigate).toHaveBeenCalledWith('/pedidos');

    // Banner de preparación
    expect(screen.getByText('ENTREGA REGISTRADA')).toBeInTheDocument();
    expect(screen.getAllByText('En preparación').length).toBeGreaterThanOrEqual(1);
  });

  test('Renderiza tarjeta de Información del pedido con comprador, fechas y método de pago', async () => {
    render(<OrderDetailPage orderId={1048} />);

    await waitFor(() => {
      expect(screen.getByText('Información del pedido')).toBeInTheDocument();
    });

    expect(screen.getByText('Cuenta del comprador')).toBeInTheDocument();
    expect(screen.getByText('Ana · Demo')).toBeInTheDocument();

    expect(screen.getByText('Fecha de pedido')).toBeInTheDocument();
    expect(screen.getByText('Fecha de entrega')).toBeInTheDocument();
    expect(screen.getAllByText('04 oct 2026').length).toBeGreaterThanOrEqual(2);

    expect(screen.getByText('Lugar de entrega')).toBeInTheDocument();
    expect(screen.getByText('Panadería')).toBeInTheDocument();
    expect(screen.getByText('Recogida sin costo')).toBeInTheDocument();

    expect(screen.getByText('Método de pago')).toBeInTheDocument();
    expect(screen.getByText('Tarjeta')).toBeInTheDocument();

    expect(screen.getByText('Contenido del pedido')).toBeInTheDocument();
    expect(screen.getByText('3 productos · 7 piezas')).toBeInTheDocument();
  });

  test('Renderiza productos elegidos con personalizaciones (Conchas con sabor, topping, notas)', async () => {
    render(<OrderDetailPage orderId={1048} />);

    await waitFor(() => {
      expect(screen.getByText('Lo que elegiste')).toBeInTheDocument();
    });

    expect(
      screen.getByText('Personalización conservada por producto')
    ).toBeInTheDocument();

    // Productos presentes
    expect(screen.getByText('Conchas')).toBeInTheDocument();
    expect(screen.getByText('Roles de canela')).toBeInTheDocument();
    expect(screen.getByText('Panqué casero')).toBeInTheDocument();

    // Desglose de personalización de Conchas
    expect(screen.getByText('Vainilla')).toBeInTheDocument();
    expect(screen.getByText('Chispas')).toBeInTheDocument();
    expect(screen.getByText('Sin relleno')).toBeInTheDocument();
    expect(screen.getByText('Demo: sin azúcar extra en la superficie.')).toBeInTheDocument();

    // Cantidades e importes
    expect(screen.getByText('4')).toBeInTheDocument();
    expect(screen.getByText('$100.00')).toBeInTheDocument();
    expect(screen.getByText('$76.00')).toBeInTheDocument();
    expect(screen.getAllByText('$120.00').length).toBeGreaterThanOrEqual(1);
  });

  test('Renderiza resumen financiero y total general ($296.00 MXN)', async () => {
    render(<OrderDetailPage orderId={1048} />);

    await waitFor(() => {
      expect(screen.getByText('Un pequeño gusto. Un gran momento.')).toBeInTheDocument();
    });

    expect(screen.getByText('Subtotal · 7 piezas')).toBeInTheDocument();
    expect(screen.getByText('Recogida en panadería')).toBeInTheDocument();
    expect(screen.getByText('Total general')).toBeInTheDocument();
    expect(screen.getAllByText('$296.00').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('MXN')).toBeInTheDocument();
  });

  test('Redirige a /login y no muestra detalle si el usuario no está autenticado', () => {
    jest.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: null,
      token: null,
      isAuthenticated: false
    });

    const handleNavigate = jest.fn();
    render(<OrderDetailPage orderId={1048} onNavigate={handleNavigate} />);

    expect(handleNavigate).toHaveBeenCalledWith('/login');
    expect(screen.queryByText('Pedido AG-1048')).not.toBeInTheDocument();
  });

  test('Muestra estado no encontrado cuando la API falla o no existe el pedido', async () => {
    jest.spyOn(OrderServiceModule, 'fetchOrderById').mockRejectedValue(new Error('Pedido no encontrado en backend'));

    render(<OrderDetailPage orderId={9999} />);

    await waitFor(() => {
      expect(screen.getByText('Pedido no encontrado')).toBeInTheDocument();
    });

    expect(screen.getByText('Pedido no encontrado en backend')).toBeInTheDocument();
    expect(screen.queryByText('AG-1048')).not.toBeInTheDocument();
  });

  test('Cliente no ve controles administrativos y visualiza estado LISTO_PARA_RECOGER', async () => {
    jest.spyOn(OrderServiceModule, 'fetchOrderById').mockResolvedValue({
      ...DEMO_ORDERS[0],
      estado: 'LISTO_PARA_RECOGER'
    });

    render(<OrderDetailPage orderId={1048} />);

    await waitFor(() => {
      expect(screen.getAllByText('Listo para recoger').length).toBeGreaterThanOrEqual(1);
    });

    expect(
      screen.getByText('Tu pedido ya está listo para recoger en panadería.')
    ).toBeInTheDocument();
    expect(document.getElementById('admin-order-status-control')).not.toBeInTheDocument();
  });

  test('Administrador puede actualizar el estado desde el detalle y confirma estados terminales', async () => {
    jest.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: { nombre: 'Administradora', rol: 'ADMINISTRADOR', email: 'admin@azomalli.com' },
      token: 'fake-admin-jwt',
      isAuthenticated: true
    });
    jest.spyOn(OrderServiceModule, 'fetchOrderById').mockResolvedValue({
      ...DEMO_ORDERS[0],
      estado: 'PENDIENTE'
    });
    jest.spyOn(OrderServiceModule, 'updateOrderStatus').mockImplementation(async (id, estado) => ({
      ...DEMO_ORDERS[0],
      pedido_id: Number(id),
      estado
    }));

    const handleToast = jest.fn();
    const handleNavigate = jest.fn();
    render(
      <OrderDetailPage
        orderId={1048}
        isAdminView={true}
        onNavigate={handleNavigate}
        onShowToast={handleToast}
      />
    );

    await waitFor(() => {
      expect(document.getElementById('admin-order-status-control')).toBeInTheDocument();
    });

    // Cambiar a LISTO_PARA_RECOGER (no terminal)
    const select = screen.getByLabelText('Nuevo estado del pedido');
    fireEvent.change(select, { target: { value: 'LISTO_PARA_RECOGER' } });
    fireEvent.click(screen.getByRole('button', { name: 'Actualizar estado' }));

    await waitFor(() => {
      expect(OrderServiceModule.updateOrderStatus).toHaveBeenCalledWith(
        1048,
        'LISTO_PARA_RECOGER',
        'fake-admin-jwt'
      );
      expect(screen.getAllByText('Listo para recoger').length).toBeGreaterThanOrEqual(1);
    });

    // Cambiar a ENTREGADO (terminal -> requiere confirmación en modal)
    fireEvent.change(select, { target: { value: 'ENTREGADO' } });
    fireEvent.click(screen.getByRole('button', { name: 'Actualizar estado' }));

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar cambio' }));

    await waitFor(() => {
      expect(OrderServiceModule.updateOrderStatus).toHaveBeenCalledWith(
        1048,
        'ENTREGADO',
        'fake-admin-jwt'
      );
      expect(
        screen.getByText('Este pedido está finalizado y no admite cambios de estado.')
      ).toBeInTheDocument();
    });

    // Botón volver en modo admin lleva a /admin/pedidos
    fireEvent.click(screen.getByRole('button', { name: /Volver a Pedidos e historial/i }));
    expect(handleNavigate).toHaveBeenCalledWith('/admin/pedidos');
  });

  test('Muestra estado real de notificación por WhatsApp al actualizar desde el detalle', async () => {
    jest.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: { nombre: 'Administradora', rol: 'ADMINISTRADOR', email: 'admin@azomalli.com' },
      token: 'fake-admin-jwt',
      isAuthenticated: true
    });
    jest.spyOn(OrderServiceModule, 'fetchOrderById').mockResolvedValue({
      ...DEMO_ORDERS[0],
      estado: 'PENDIENTE'
    });
    jest.spyOn(OrderServiceModule, 'updateOrderStatus').mockResolvedValueOnce({
      pedido: { ...DEMO_ORDERS[0], estado: 'LISTO_PARA_RECOGER' },
      whatsapp_notification: { sent: true, reason: null }
    }).mockResolvedValueOnce({
      pedido: { ...DEMO_ORDERS[0], estado: 'ENTREGADO' },
      whatsapp_notification: {
        sent: false,
        reason: 'El teléfono del cliente no está en la lista de destinatarios permitidos en el entorno de prueba de Meta (código 131030).'
      }
    });

    const handleToast = jest.fn();
    render(<OrderDetailPage orderId={1048} isAdminView={true} onShowToast={handleToast} />);

    await waitFor(() => {
      expect(document.getElementById('admin-order-status-control')).toBeInTheDocument();
    });

    const select = screen.getByLabelText('Nuevo estado del pedido');
    fireEvent.change(select, { target: { value: 'LISTO_PARA_RECOGER' } });
    fireEvent.click(screen.getByRole('button', { name: 'Actualizar estado' }));

    await waitFor(() => {
      expect(document.getElementById('detail-status-feedback')).toHaveTextContent(
        'Se envió aviso por WhatsApp al cliente.'
      );
    });
    expect(handleToast).toHaveBeenCalledWith(
      'Estado del pedido AG-1048 actualizado a Listo para recoger · WhatsApp enviado'
    );

    // Segundo cambio (terminal) con rechazo sandbox 131030
    fireEvent.change(select, { target: { value: 'ENTREGADO' } });
    fireEvent.click(screen.getByRole('button', { name: 'Actualizar estado' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar cambio' }));

    await waitFor(() => {
      expect(document.getElementById('detail-status-feedback')).toHaveTextContent(
        'No se envió aviso por WhatsApp:'
      );
      expect(document.getElementById('detail-status-feedback')).toHaveTextContent('131030');
    });
  });

  test('Confirma automáticamente el pago al volver de Mercado Pago con ?payment_id=... y limpia query params', async () => {
    window.history.replaceState({}, '', '/pedidos/1048?mp_return=success&payment_id=987654321');
    const confirmSpy = jest
      .spyOn(PaymentServiceModule, 'confirmMercadoPagoPayment')
      .mockResolvedValueOnce({
        success: true,
        pedido: {
          ...DEMO_ORDERS[0],
          pago: 'TRANSFERENCIA',
          estado_pago: 'APROBADO',
          mp_payment_id: '987654321'
        }
      });

    const handleToast = jest.fn();
    render(<OrderDetailPage orderId={1048} onShowToast={handleToast} />);

    await waitFor(() => {
      expect(confirmSpy).toHaveBeenCalledWith(1048, '987654321', 'fake-jwt-token');
      expect(document.getElementById('order-payment-status-badge')).toHaveTextContent('Pagado');
    });

    expect(window.location.search).toBe('');
    expect(document.getElementById('order-payment-feedback')).toHaveTextContent(
      'Pago confirmado por Mercado Pago.'
    );
    expect(document.getElementById('btn-pay-mercadopago')).not.toBeInTheDocument();
  });

  test('Muestra badge de estado de pago y botón de reintento para pedidos TRANSFERENCIA pendientes o rechazados', async () => {
    jest.spyOn(OrderServiceModule, 'fetchOrderById').mockResolvedValueOnce({
      ...DEMO_ORDERS[0],
      estado: 'PENDIENTE',
      pago: 'TRANSFERENCIA',
      estado_pago: 'RECHAZADO'
    });
    const prefSpy = jest
      .spyOn(PaymentServiceModule, 'createMercadoPagoPreference')
      .mockResolvedValueOnce({
        success: true,
        preference_id: 'PREF-RETRY',
        checkout_url: 'https://sandbox.mercadopago.com.mx/checkout/v1/redirect?pref_id=PREF-RETRY'
      });
    const redirectSpy = jest
      .spyOn(PaymentServiceModule, 'redirectToCheckout')
      .mockImplementation(() => {});

    render(<OrderDetailPage orderId={1048} />);

    await waitFor(() => {
      expect(document.getElementById('order-payment-status-badge')).toHaveTextContent(
        'Pago rechazado'
      );
    });

    const payBtn = document.getElementById('btn-pay-mercadopago');
    expect(payBtn).toBeInTheDocument();
    expect(payBtn).toHaveTextContent('Pagar ahora con Mercado Pago');

    fireEvent.click(payBtn);

    await waitFor(() => {
      expect(prefSpy).toHaveBeenCalledWith(1048, 'fake-jwt-token');
      expect(redirectSpy).toHaveBeenCalledWith(
        'https://sandbox.mercadopago.com.mx/checkout/v1/redirect?pref_id=PREF-RETRY'
      );
    });
  });

  test('Bloquea pago en Mercado Pago, muestra aviso contextual en pedido vencido y calcula desglose real de extras', async () => {
    jest.spyOn(OrderServiceModule, 'fetchOrderById').mockResolvedValueOnce({
      ...DEMO_ORDERS[0],
      estado: 'PENDIENTE',
      pago: 'TRANSFERENCIA',
      estado_pago: 'PENDIENTE',
      esta_vencido: true,
      dias_retraso: 3,
      fecha_entrega_original: '2026-10-01',
      detalles: [
        {
          ...DEMO_ORDERS[0].detalles[0],
          producto_precio_base: 22.0,
          precio_unitario: 35.0,
          topping: { opcion: 'Nuez', extra: 6.0 },
          relleno: { opcion: 'Crema pastelera', extra: 7.0 }
        }
      ]
    });

    render(<OrderDetailPage orderId={1048} />);

    await waitFor(() => {
      expect(document.getElementById('detail-overdue-badge')).toHaveTextContent(
        'Fecha vencida · hace 3 días'
      );
    });

    expect(
      screen.getByText(/La fecha de entrega marcada ya pasó/i)
    ).toBeInTheDocument();
    expect(document.getElementById('order-overdue-payment-blocked')).toBeInTheDocument();
    expect(document.getElementById('btn-pay-mercadopago')).not.toBeInTheDocument();
    expect(document.getElementById('detail-original-delivery-date')).toHaveTextContent(
      'Original: 01 oct 2026'
    );
    expect(
      screen.getByText(/Base \$22\.00 · topping Nuez \+\$6\.00 · relleno Crema pastelera \+\$7\.00/i)
    ).toBeInTheDocument();
  });
});