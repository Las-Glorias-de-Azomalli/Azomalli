import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import {
  AdminDashboardPage,
  SalesBarChart,
  formatCompactCurrency,
  toIsoDate
} from '../pages/AdminDashboardPage';
import * as AuthContextModule from '../context/AuthContext';
import * as AdminServiceModule from '../services/adminService';

const SAMPLE_DASHBOARD = {
  success: true,
  rango: { desde: '2026-11-30', hasta: '2026-12-06' },
  operacion_actual: {
    en_curso: 5,
    en_preparacion: 3,
    listos_para_recoger: 2,
    entregas_hoy: 2,
    vencidos: 1,
    pagos_pendientes_mp: 1
  },
  kpis: {
    importe: 1540.0,
    importe_pendiente_pago: 320.0,
    pedidos: 4,
    piezas: 18,
    ticket_promedio: 385.0,
    cancelados: 1,
    en_curso: 5,
    en_preparacion: 3,
    listos_para_recoger: 2,
    clientes_compradores: 3,
    productos_distintos: 2
  },
  comparativa: {
    desde: '2026-11-23',
    hasta: '2026-11-29',
    importe_delta_pct: 25.0,
    pedidos_delta_pct: 33.3,
    clientes_delta_pct: 0.0
  },
  ventas_por_dia: [
    { fecha: '2026-11-30', importe: 0, pedidos: 0 },
    { fecha: '2026-12-01', importe: 420, pedidos: 1 },
    { fecha: '2026-12-02', importe: 0, pedidos: 0 },
    { fecha: '2026-12-03', importe: 600, pedidos: 2 },
    { fecha: '2026-12-04', importe: 520, pedidos: 1 },
    { fecha: '2026-12-05', importe: 0, pedidos: 0 },
    { fecha: '2026-12-06', importe: 0, pedidos: 0 }
  ],
  top_productos: [
    {
      producto_id: 2,
      nombre: 'Concha de mantequilla',
      imagen_url: '/images/concha.jpg',
      piezas: 12,
      importe: 960.0
    },
    {
      producto_id: 4,
      nombre: 'Roles de Canela',
      imagen_url: '/images/roles.jpg',
      piezas: 6,
      importe: 580.0
    }
  ],
  pedidos_recientes: [
    {
      pedido_id: 501,
      codigo_pedido: 'AG-0501',
      cliente_nombre: 'Ana García',
      fecha_pedido: '2026-12-04',
      fecha_entrega: '2026-12-04',
      estado: 'PENDIENTE',
      pago: 'TRANSFERENCIA',
      estado_pago: 'PENDIENTE',
      esta_vencido: true,
      vence_hoy: false,
      dias_retraso: 2,
      monto_total: 320.0,
      total_piezas: 6
    },
    {
      pedido_id: 502,
      codigo_pedido: 'AG-0502',
      cliente_nombre: 'Luis Pérez',
      fecha_pedido: '2026-12-05',
      fecha_entrega: '2026-12-06',
      estado: 'LISTO_PARA_RECOGER',
      pago: 'EFECTIVO',
      estado_pago: 'NO_APLICA',
      esta_vencido: false,
      vence_hoy: true,
      dias_retraso: 0,
      monto_total: 220.0,
      total_piezas: 4
    }
  ]
};

describe('Pantalla AdminDashboardPage (/admin)', () => {
  beforeEach(() => {
    jest.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: { nombre: 'Administradora', rol: 'ADMINISTRADOR', email: 'admin@azomalli.com' },
      token: 'fake-admin-jwt',
      isAuthenticated: true,
      isLoading: false
    });
    jest.spyOn(AdminServiceModule, 'fetchDashboard').mockResolvedValue(SAMPLE_DASHBOARD);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('Renderiza alertas operativas, KPIs con comparativa, tabla enriquecida y navegación drill-down', async () => {
    const handleNavigate = jest.fn();
    render(<AdminDashboardPage onNavigate={handleNavigate} />);

    await waitFor(() => {
      expect(document.getElementById('dashboard-ops-alerts')).toBeInTheDocument();
    });

    // Alertas operativas accionables
    fireEvent.click(document.getElementById('alert-chip-overdue'));
    expect(handleNavigate).toHaveBeenCalledWith('/admin/pedidos?tab=VENCIDOS');

    fireEvent.click(document.getElementById('alert-chip-today'));
    expect(handleNavigate).toHaveBeenCalledWith('/admin/pedidos?tab=HOY');

    fireEvent.click(document.getElementById('alert-chip-pending-mp'));
    expect(handleNavigate).toHaveBeenCalledWith('/admin/pedidos?pago=PENDIENTE');

    // KPIs con ticket promedio, importe MP pendiente, comparativa y global en curso
    expect(document.getElementById('kpi-importe')).toHaveTextContent('$1,540.00');
    expect(document.getElementById('kpi-importe')).toHaveTextContent('+25% vs. ant.');
    expect(document.getElementById('kpi-importe')).toHaveTextContent('$385.00');
    expect(document.getElementById('kpi-importe')).toHaveTextContent('+$320.00 por confirmar en MP');

    expect(document.getElementById('kpi-en-curso')).toHaveTextContent('5');
    expect(document.getElementById('kpi-en-curso')).toHaveTextContent('1 vencido');
    fireEvent.click(document.getElementById('kpi-en-curso'));
    expect(handleNavigate).toHaveBeenCalledWith('/admin/pedidos?tab=EN_CURSO');

    // Tabla de pedidos recientes incluye fecha_entrega, pago y badges de vencido / hoy
    expect(screen.getByText('AG-0501')).toBeInTheDocument();
    expect(screen.getByText('Vencido')).toBeInTheDocument();
    expect(screen.getByText('Pago pendiente')).toBeInTheDocument();
    expect(screen.getByText('AG-0502')).toBeInTheDocument();
    expect(screen.getByText('Hoy')).toBeInTheDocument();
    expect(screen.getByText('Efectivo')).toBeInTheDocument();
  });

  test('Los presets de rango siempre usan hoy como fecha final, valida > 92 días y cierra con Escape', async () => {
    // Cargar inicialmente con un rango histórico (agosto 2025)
    const historicalData = {
      ...SAMPLE_DASHBOARD,
      rango: { desde: '2025-08-01', hasta: '2025-08-15' }
    };
    render(<AdminDashboardPage initialData={historicalData} />);

    // Abrir popover
    fireEvent.click(document.getElementById('dashboard-range-btn'));
    expect(document.getElementById('dashboard-range-popover')).toBeInTheDocument();

    // Validar rango > 92 días en cliente antes de llamar API
    fireEvent.change(document.getElementById('dashboard-desde'), { target: { value: '2025-01-01' } });
    fireEvent.change(document.getElementById('dashboard-hasta'), { target: { value: '2025-06-01' } });
    fireEvent.click(document.getElementById('dashboard-range-apply'));

    expect(document.getElementById('dashboard-range-error')).toHaveTextContent(
      'El rango máximo permitido es de 92 días.'
    );
    expect(AdminServiceModule.fetchDashboard).not.toHaveBeenCalled();

    // Presionar preset "Últimos 7 días" debe usar HOY (no 2025-08-15)
    fireEvent.click(screen.getByRole('button', { name: 'Últimos 7 días' }));
    const todayIso = toIsoDate(new Date());
    await waitFor(() => {
      expect(AdminServiceModule.fetchDashboard).toHaveBeenCalledWith(
        expect.objectContaining({ hasta: todayIso }),
        null,
        expect.any(Object)
      );
    });

    // Volver a abrir y cerrar con Escape
    fireEvent.click(document.getElementById('dashboard-range-btn'));
    expect(document.getElementById('dashboard-range-popover')).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(document.getElementById('dashboard-range-popover')).not.toBeInTheDocument();
  });

  test('SalesBarChart muestra tooltip interactivo al pasar el cursor y formatea montos grandes sin recorte', () => {
    expect(formatCompactCurrency(0)).toBe('$0');
    expect(formatCompactCurrency(1500)).toBe('$1.5k');
    expect(formatCompactCurrency(15000)).toBe('$15k');

    const handleSelectDay = jest.fn();
    render(
      <SalesBarChart
        data={[
          { fecha: '2026-12-03', importe: 15000, pedidos: 5 },
          { fecha: '2026-12-04', importe: 5000, pedidos: 2 }
        ]}
        onSelectDay={handleSelectDay}
      />
    );

    const bars = screen.getAllByTestId('chart-bar');
    fireEvent.mouseEnter(bars[0]);
    expect(document.getElementById('sales-chart-tooltip')).toHaveTextContent('$15,000.00');
    expect(document.getElementById('sales-chart-tooltip')).toHaveTextContent('5 pedidos');

    fireEvent.click(bars[0]);
    expect(handleSelectDay).toHaveBeenCalledWith('2026-12-03');
  });
});
