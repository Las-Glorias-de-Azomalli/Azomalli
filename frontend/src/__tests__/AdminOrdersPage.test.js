import React from 'react';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { AdminOrdersPage } from '../pages/AdminOrdersPage';
import * as AuthContextModule from '../context/AuthContext';
import * as OrderServiceModule from '../services/orderService';

const SAMPLE_ORDERS = [
  {
    pedido_id: 201,
    codigo_pedido: 'AG-0201',
    cuenta_id: 1,
    cliente_nombre: 'Ana García',
    cliente_email: 'ana@example.com',
    cliente_telefono: '9211234567',
    fecha_pedido: '2026-12-01',
    fecha_entrega: '2026-12-03',
    lugar_entrega: 'Panadería',
    estado: 'PENDIENTE',
    pago: 'EFECTIVO',
    monto_total: 180.0,
    total_piezas: 4
  },
  {
    pedido_id: 202,
    codigo_pedido: 'AG-0202',
    cuenta_id: 2,
    cliente_nombre: 'Carlos Ruiz',
    cliente_email: 'carlos@example.com',
    cliente_telefono: '5511223344',
    fecha_pedido: '2026-11-30',
    fecha_entrega: '2026-12-02',
    lugar_entrega: 'Panadería',
    estado: 'LISTO_PARA_RECOGER',
    pago: 'EFECTIVO',
    monto_total: 240.0,
    total_piezas: 6
  },
  {
    pedido_id: 203,
    codigo_pedido: 'AG-0203',
    cuenta_id: 3,
    cliente_nombre: 'Elena Torres',
    cliente_email: 'elena@example.com',
    cliente_telefono: '5599887766',
    fecha_pedido: '2026-11-28',
    fecha_entrega: '2026-11-29',
    lugar_entrega: 'Panadería',
    estado: 'ENTREGADO',
    pago: 'EFECTIVO',
    monto_total: 120.0,
    total_piezas: 2
  },
  {
    pedido_id: 204,
    codigo_pedido: 'AG-0204',
    cuenta_id: 4,
    cliente_nombre: 'Luis Morales',
    cliente_email: 'luis@example.com',
    cliente_telefono: '5544332211',
    fecha_pedido: '2026-11-25',
    fecha_entrega: '2026-11-26',
    lugar_entrega: 'Panadería',
    estado: 'CANCELADO',
    pago: 'EFECTIVO',
    monto_total: 90.0,
    total_piezas: 3
  }
];

describe('Pantalla AdminOrdersPage (/admin/pedidos)', () => {
  beforeEach(() => {
    jest.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: { nombre: 'Administradora', rol: 'ADMINISTRADOR', email: 'admin@azomalli.com' },
      token: 'fake-admin-jwt',
      isAuthenticated: true,
      isLoading: false
    });
    jest.spyOn(OrderServiceModule, 'fetchUserOrders').mockResolvedValue(SAMPLE_ORDERS);
    jest.spyOn(OrderServiceModule, 'updateOrderStatus').mockImplementation(async (id, estado) => {
      const found = SAMPLE_ORDERS.find((o) => o.pedido_id === Number(id));
      return { ...found, estado };
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('Renderiza encabezado, métricas, pestañas y tabla de pedidos con estados reales', async () => {
    const handleNavigate = jest.fn();
    render(<AdminOrdersPage onNavigate={handleNavigate} />);

    expect(screen.getByRole('heading', { name: 'Pedidos e historial' })).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('AG-0201')).toBeInTheDocument();
      expect(screen.getByText('AG-0202')).toBeInTheDocument();
      expect(screen.getByText('AG-0203')).toBeInTheDocument();
      expect(screen.getByText('AG-0204')).toBeInTheDocument();
    });

    // Métricas: 2 en curso (1 pendiente + 1 listo), 1 entregado
    expect(document.getElementById('count-orders-in-progress')).toHaveTextContent('2');
    expect(document.getElementById('count-orders-pending')).toHaveTextContent('1');
    expect(document.getElementById('count-orders-ready')).toHaveTextContent('1');
    expect(document.getElementById('count-orders-delivered')).toHaveTextContent('1');

    // Pedidos no terminales tienen select; terminales (203, 204) no tienen select editable
    expect(screen.getByLabelText('Cambiar estado del pedido AG-0201')).toBeInTheDocument();
    expect(screen.getByLabelText('Cambiar estado del pedido AG-0202')).toBeInTheDocument();
    expect(screen.queryByLabelText('Cambiar estado del pedido AG-0203')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Cambiar estado del pedido AG-0204')).not.toBeInTheDocument();

    // Botón Ver detalle navega a /admin/pedidos/:id
    fireEvent.click(document.getElementById('btn-admin-order-detail-201'));
    expect(handleNavigate).toHaveBeenCalledWith('/admin/pedidos/201');
  });

  test('Filtra por pestañas de estado y por búsqueda de cliente/código', async () => {
    render(<AdminOrdersPage initialOrders={SAMPLE_ORDERS} />);

    fireEvent.click(screen.getByRole('tab', { name: /Listos para recoger \(1\)/i }));
    expect(screen.getByText('AG-0202')).toBeInTheDocument();
    expect(screen.queryByText('AG-0201')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Todos \(4\)/i }));
    const searchInput = screen.getByPlaceholderText(/Buscar por código, cliente o correo/i);
    fireEvent.change(searchInput, { target: { value: 'ana@example.com' } });

    expect(screen.getByText('AG-0201')).toBeInTheDocument();
    expect(screen.queryByText('AG-0202')).not.toBeInTheDocument();
  });

  test('Actualiza directamente un estado no terminal (PENDIENTE -> LISTO_PARA_RECOGER)', async () => {
    const handleToast = jest.fn();
    render(<AdminOrdersPage initialOrders={SAMPLE_ORDERS} onShowToast={handleToast} />);

    const select = screen.getByLabelText('Cambiar estado del pedido AG-0201');
    fireEvent.change(select, { target: { value: 'LISTO_PARA_RECOGER' } });

    await waitFor(() => {
      expect(OrderServiceModule.updateOrderStatus).toHaveBeenCalledWith(
        201,
        'LISTO_PARA_RECOGER',
        'fake-admin-jwt'
      );
    });

    await waitFor(() => {
      expect(screen.getByText('Estado del pedido AG-0201 actualizado')).toBeInTheDocument();
    });
    expect(handleToast).toHaveBeenCalledWith(
      'Estado del pedido AG-0201 actualizado a Listo para recoger'
    );

    const row = document.getElementById('admin-order-row-201');
    expect(within(row).getAllByText('Listo para recoger').length).toBeGreaterThanOrEqual(1);
  });

  test('Solicita confirmación en modal antes de cambiar a estado terminal (ENTREGADO)', async () => {
    const handleToast = jest.fn();
    render(<AdminOrdersPage initialOrders={SAMPLE_ORDERS} onShowToast={handleToast} />);

    const select = screen.getByLabelText('Cambiar estado del pedido AG-0202');
    fireEvent.change(select, { target: { value: 'ENTREGADO' } });

    // Se abre el modal y aún NO se llama al endpoint
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText(/¿Marcar pedido AG-0202 como Entregado\?/i)).toBeInTheDocument();
    expect(OrderServiceModule.updateOrderStatus).not.toHaveBeenCalled();

    // Cancelar cierra modal sin llamar API
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(OrderServiceModule.updateOrderStatus).not.toHaveBeenCalled();

    // Reintentar y confirmar
    fireEvent.change(select, { target: { value: 'ENTREGADO' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar cambio' }));

    await waitFor(() => {
      expect(OrderServiceModule.updateOrderStatus).toHaveBeenCalledWith(
        202,
        'ENTREGADO',
        'fake-admin-jwt'
      );
    });

    // Ahora la fila 202 queda finalizada (sin select editable)
    await waitFor(() => {
      expect(screen.queryByLabelText('Cambiar estado del pedido AG-0202')).not.toBeInTheDocument();
    });
  });

  test('Muestra error real si falla la carga sin aplicar fallback mock', async () => {
    jest.spyOn(OrderServiceModule, 'fetchUserOrders').mockRejectedValue(
      new Error('Error de conexión con el servidor')
    );

    render(<AdminOrdersPage />);

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Error de conexión con el servidor');
    });
    expect(screen.queryByText('AG-1048')).not.toBeInTheDocument();
  });

  test('Restringe acceso si el usuario autenticado es CLIENTE', () => {
    jest.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: { nombre: 'Ana', rol: 'CLIENTE', email: 'ana@example.com' },
      token: 'fake-client-jwt',
      isAuthenticated: true,
      isLoading: false
    });

    const handleNavigate = jest.fn();
    render(<AdminOrdersPage initialOrders={SAMPLE_ORDERS} onNavigate={handleNavigate} />);

    expect(handleNavigate).toHaveBeenCalledWith('/');
    expect(screen.queryByText('Pedidos e historial')).not.toBeInTheDocument();
  });

  test('Informa en banner y toast cuando la notificación de WhatsApp se envía correctamente', async () => {
    jest.spyOn(OrderServiceModule, 'updateOrderStatus').mockResolvedValue({
      pedido: { ...SAMPLE_ORDERS[0], estado: 'LISTO_PARA_RECOGER' },
      whatsapp_notification: { sent: true, reason: null }
    });

    const handleToast = jest.fn();
    render(<AdminOrdersPage initialOrders={SAMPLE_ORDERS} onShowToast={handleToast} />);

    fireEvent.change(screen.getByLabelText('Cambiar estado del pedido AG-0201'), {
      target: { value: 'LISTO_PARA_RECOGER' }
    });

    await waitFor(() => {
      expect(document.getElementById('orders-success-banner')).toHaveTextContent(
        'Se envió aviso por WhatsApp al cliente.'
      );
    });
    expect(handleToast).toHaveBeenCalledWith(
      'Estado del pedido AG-0201 actualizado a Listo para recoger · WhatsApp enviado'
    );
  });

  test('Informa el motivo real cuando WhatsApp no está configurado o falla sin simular envío', async () => {
    const reason = 'Notificaciones de WhatsApp no configuradas en el servidor.';
    jest.spyOn(OrderServiceModule, 'updateOrderStatus').mockResolvedValue({
      pedido: { ...SAMPLE_ORDERS[0], estado: 'LISTO_PARA_RECOGER' },
      whatsapp_notification: { sent: false, reason }
    });

    const handleToast = jest.fn();
    render(<AdminOrdersPage initialOrders={SAMPLE_ORDERS} onShowToast={handleToast} />);

    fireEvent.change(screen.getByLabelText('Cambiar estado del pedido AG-0201'), {
      target: { value: 'LISTO_PARA_RECOGER' }
    });

    await waitFor(() => {
      expect(document.getElementById('orders-success-banner')).toHaveTextContent(
        `No se envió aviso por WhatsApp: ${reason}`
      );
    });
    expect(handleToast).toHaveBeenCalledWith(
      `Estado del pedido AG-0201 actualizado a Listo para recoger · WhatsApp no enviado (${reason})`
    );
  });

  test('Muestra badges reales de estado_pago para pedidos en línea (TRANSFERENCIA)', () => {
    const ordersWithPayments = [
      {
        ...SAMPLE_ORDERS[0],
        pedido_id: 301,
        codigo_pedido: 'AG-0301',
        pago: 'TRANSFERENCIA',
        estado_pago: 'APROBADO'
      },
      {
        ...SAMPLE_ORDERS[1],
        pedido_id: 302,
        codigo_pedido: 'AG-0302',
        pago: 'TRANSFERENCIA',
        estado_pago: 'PENDIENTE'
      },
      {
        ...SAMPLE_ORDERS[2],
        pedido_id: 303,
        codigo_pedido: 'AG-0303',
        pago: 'TRANSFERENCIA',
        estado_pago: 'RECHAZADO'
      },
      {
        ...SAMPLE_ORDERS[3],
        pedido_id: 304,
        codigo_pedido: 'AG-0304',
        pago: 'EFECTIVO',
        estado_pago: 'NO_APLICA'
      }
    ];

    render(<AdminOrdersPage initialOrders={ordersWithPayments} />);

    expect(screen.getByTestId('payment-status-badge-301')).toHaveTextContent('Pagado');
    expect(screen.getByTestId('payment-status-badge-302')).toHaveTextContent('Pago pendiente');
    expect(screen.getByTestId('payment-status-badge-303')).toHaveTextContent('Pago rechazado');
    expect(screen.queryByTestId('payment-status-badge-304')).not.toBeInTheDocument();
  });

  test('Detecta pedidos vencidos, permite reprogramar, cancelar impagos vencidos y muestra advertencias financieras', async () => {
    const overdueOrders = [
      {
        ...SAMPLE_ORDERS[0],
        pedido_id: 401,
        codigo_pedido: 'AG-0401',
        fecha_entrega: '2026-12-02',
        estado: 'PENDIENTE',
        pago: 'TRANSFERENCIA',
        estado_pago: 'PENDIENTE',
        esta_vencido: true,
        vence_hoy: false,
        dias_retraso: 4
      },
      {
        ...SAMPLE_ORDERS[1],
        pedido_id: 402,
        codigo_pedido: 'AG-0402',
        fecha_entrega: '2026-12-03',
        estado: 'LISTO_PARA_RECOGER',
        pago: 'TRANSFERENCIA',
        estado_pago: 'APROBADO',
        esta_vencido: true,
        vence_hoy: false,
        dias_retraso: 3
      }
    ];

    jest.spyOn(OrderServiceModule, 'rescheduleOrder').mockResolvedValueOnce({
      pedido: {
        ...overdueOrders[0],
        fecha_entrega: '2026-12-12',
        fecha_entrega_original: '2026-12-02',
        esta_vencido: false,
        dias_retraso: 0
      },
      whatsapp_notification: { sent: true, reason: null }
    });
    jest.spyOn(OrderServiceModule, 'expireUnpaidOrders').mockResolvedValueOnce({
      cancelled_count: 1,
      cancelled_orders: [
        { ...overdueOrders[0], estado: 'CANCELADO', esta_vencido: false, dias_retraso: 0 }
      ]
    });

    render(<AdminOrdersPage initialOrders={overdueOrders} onShowToast={jest.fn()} />);

    // Banner de alerta de vencidos y badges de retraso
    expect(document.getElementById('orders-overdue-alert')).toHaveTextContent(
      '2 pedidos tienen la fecha de entrega vencida'
    );
    expect(screen.getByTestId('overdue-badge-401')).toHaveTextContent('Vencido · hace 4 días');
    expect(screen.getByTestId('overdue-badge-402')).toHaveTextContent('Vencido · hace 3 días');

    // Al intentar cancelar un pedido pagado (402) muestra advertencia de reembolso MP
    fireEvent.change(screen.getByLabelText('Cambiar estado del pedido AG-0402'), {
      target: { value: 'CANCELADO' }
    });
    expect(document.getElementById('modal-refund-warning')).toHaveTextContent(
      'aprobado en Mercado Pago'
    );
    fireEvent.click(document.getElementById('btn-cancel-order-status'));

    // Al intentar entregar un pedido MP impago (401) muestra advertencia de pago no aprobado
    fireEvent.change(screen.getByLabelText('Cambiar estado del pedido AG-0401'), {
      target: { value: 'ENTREGADO' }
    });
    expect(document.getElementById('modal-unpaid-delivery-warning')).toHaveTextContent(
      'aún no figura como aprobado'
    );
    fireEvent.click(document.getElementById('btn-cancel-order-status'));

    // Reprogramar pedido 401 desde el modal
    fireEvent.click(document.getElementById('btn-admin-order-reschedule-401'));
    expect(document.getElementById('reschedule-order-modal')).toBeInTheDocument();
    fireEvent.change(document.getElementById('input-reschedule-date'), {
      target: { value: '2026-12-12' }
    });
    fireEvent.change(document.getElementById('input-reschedule-reason'), {
      target: { value: 'Acordado con el cliente' }
    });
    fireEvent.click(document.getElementById('btn-confirm-reschedule'));

    await waitFor(() => {
      expect(OrderServiceModule.rescheduleOrder).toHaveBeenCalledWith(
        401,
        '2026-12-12',
        'Acordado con el cliente',
        'fake-admin-jwt'
      );
    });

    // Ahora solo queda 1 vencido (402)
    await waitFor(() => {
      expect(document.getElementById('orders-overdue-alert')).toHaveTextContent(
        '1 pedido tiene la fecha de entrega vencida'
      );
    });
  });
});
