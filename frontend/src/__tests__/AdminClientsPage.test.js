import React from 'react';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { AdminClientsPage } from '../pages/AdminClientsPage';
import * as AuthContextModule from '../context/AuthContext';
import * as ClientServiceModule from '../services/clientService';

const MOCK_CLIENTS = [
  {
    cuenta_id: 1,
    codigo_cliente: 'CLI-001',
    persona_id: 10,
    nombre: 'Ana',
    primer_apellido: 'García',
    segundo_apellido: null,
    nombre_completo: 'Ana García',
    email: 'ana@example.com',
    telefono: '5548201936',
    activo: true,
    fecha_registro: '2026-09-20',
    total_pedidos: 2,
    pedidos_en_curso: 1,
    importe_total: 536.0,
    ultimo_pedido: '2026-10-04',
    pedidos: [
      {
        pedido_id: 1048,
        codigo_pedido: 'AG-1048',
        fecha_pedido: '2026-10-04',
        fecha_entrega: '2026-10-06',
        estado: 'PENDIENTE',
        monto_total: 296.0
      },
      {
        pedido_id: 1044,
        codigo_pedido: 'AG-1044',
        fecha_pedido: '2026-09-28',
        fecha_entrega: '2026-09-30',
        estado: 'ENTREGADO',
        monto_total: 240.0
      }
    ]
  },
  {
    cuenta_id: 2,
    codigo_cliente: 'CLI-002',
    persona_id: 11,
    nombre: 'Elena',
    primer_apellido: 'Castro',
    segundo_apellido: 'Ruiz',
    nombre_completo: 'Elena Castro Ruiz',
    email: 'elena@example.com',
    telefono: '5511223344',
    activo: true,
    fecha_registro: '2026-10-01',
    total_pedidos: 0,
    pedidos_en_curso: 0,
    importe_total: 0.0,
    ultimo_pedido: null,
    pedidos: []
  },
  {
    cuenta_id: 3,
    codigo_cliente: 'CLI-003',
    persona_id: 12,
    nombre: 'Luis',
    primer_apellido: 'Morales',
    segundo_apellido: null,
    nombre_completo: 'Luis Morales',
    email: 'luis@example.com',
    telefono: '5588776655',
    activo: false,
    fecha_registro: '2026-09-10',
    total_pedidos: 1,
    pedidos_en_curso: 0,
    importe_total: 126.0,
    ultimo_pedido: '2026-09-15',
    pedidos: []
  }
];

describe('Pantalla AdminClientsPage (Activos, Desactivados, Desactivar y Activar)', () => {
  beforeEach(() => {
    jest.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: { nombre: 'Administradora', rol: 'ADMINISTRADOR', email: 'admin@azomalli.com' },
      token: 'fake-admin-jwt',
      isAuthenticated: true,
      isLoading: false
    });
    jest.spyOn(ClientServiceModule, 'fetchClients').mockResolvedValue(MOCK_CLIENTS);
    jest.spyOn(ClientServiceModule, 'deactivateClient').mockResolvedValue({
      ...MOCK_CLIENTS[0],
      activo: false
    });
    jest.spyOn(ClientServiceModule, 'activateClient').mockResolvedValue({
      ...MOCK_CLIENTS[2],
      activo: true
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('Renderiza encabezado, pestañas Activos/Desactivados, perfil seleccionado y botón Agregar cliente', () => {
    const handleNavigate = jest.fn();
    render(<AdminClientsPage initialClients={MOCK_CLIENTS} onNavigate={handleNavigate} />);

    expect(screen.getByRole('heading', { name: 'Nuestros clientes' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Activos \(2\)/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Desactivados \(1\)/i })).toBeInTheDocument();

    const btnAdd = screen.getByRole('button', { name: /Agregar cliente/i });
    fireEvent.click(btnAdd);
    expect(handleNavigate).toHaveBeenCalledWith('/admin/clientes/nuevo');

    // Perfil seleccionado por defecto (Ana García)
    expect(screen.getByRole('heading', { name: 'Ana García' })).toBeInTheDocument();
    expect(screen.getByText('1 pedido en curso')).toBeInTheDocument();
    expect(screen.getByText('AG-1048')).toBeInTheDocument();

    // Luis Morales (inactivo) no debe aparecer en la pestaña Activos
    const table = screen.getByRole('table');
    expect(within(table).queryByText('Luis Morales')).not.toBeInTheDocument();
  });

  test('Permite seleccionar otro cliente sin pedidos y muestra el estado vacío de pedidos', () => {
    render(<AdminClientsPage initialClients={MOCK_CLIENTS} />);

    fireEvent.click(screen.getByText('Elena Castro Ruiz'));

    expect(screen.getByRole('heading', { name: 'Elena Castro Ruiz' })).toBeInTheDocument();
    expect(screen.getByText('Aún no tiene pedidos')).toBeInTheDocument();
    expect(screen.getByText('0 pedidos · $0.00 MXN')).toBeInTheDocument();
  });

  test('Filtra clientes por búsqueda y por selector de filtro', () => {
    render(<AdminClientsPage initialClients={MOCK_CLIENTS} />);

    const table = screen.getByRole('table');
    const searchInput = screen.getByPlaceholderText(/Buscar por nombre o correo/i);
    fireEvent.change(searchInput, { target: { value: 'elena@example.com' } });

    expect(within(table).getByText('Elena Castro Ruiz')).toBeInTheDocument();
    expect(within(table).queryByText('ana@example.com')).not.toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: '' } });

    const selectFilter = screen.getByLabelText(/Filtrar clientes/i);
    fireEvent.change(selectFilter, { target: { value: 'with_orders' } });
    expect(within(table).queryByText('Elena Castro Ruiz')).not.toBeInTheDocument();
    expect(within(table).getByText('Ana García')).toBeInTheDocument();
  });

  test('Navega a Editar cliente al presionar Editar datos', () => {
    const handleNavigate = jest.fn();
    render(<AdminClientsPage initialClients={MOCK_CLIENTS} onNavigate={handleNavigate} />);

    fireEvent.click(screen.getByRole('button', { name: /Editar datos/i }));
    expect(handleNavigate).toHaveBeenCalledWith('/admin/clientes/editar/1');
  });

  test('Abre el modal de confirmación de desactivación y desactiva al confirmar', async () => {
    const handleToast = jest.fn();
    render(<AdminClientsPage initialClients={MOCK_CLIENTS} onShowToast={handleToast} />);

    fireEvent.click(screen.getByRole('button', { name: /^Desactivar$/i }));

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('¿Desactivar a Ana García?')).toBeInTheDocument();
    expect(screen.getByText('Sus 2 pedidos se conservarán intactos.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Sí, desactivar cliente/i }));

    await waitFor(() => {
      expect(ClientServiceModule.deactivateClient).toHaveBeenCalledWith(1);
      expect(screen.getByText('Cliente desactivado correctamente')).toBeInTheDocument();
      expect(screen.getByText('Selecciona un cliente')).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: /Desactivados \(2\)/i })).toBeInTheDocument();
    });
  });

  test('Permite cambiar a la pestaña Desactivados y reactivar una cuenta', async () => {
    const handleToast = jest.fn();
    render(<AdminClientsPage initialClients={MOCK_CLIENTS} onShowToast={handleToast} />);

    fireEvent.click(screen.getByRole('tab', { name: /Desactivados \(1\)/i }));

    const table = screen.getByRole('table');
    expect(within(table).getByText('Luis Morales')).toBeInTheDocument();

    fireEvent.click(within(table).getByText('Luis Morales'));
    fireEvent.click(screen.getByRole('button', { name: /^Activar$/i }));

    await waitFor(() => {
      expect(ClientServiceModule.activateClient).toHaveBeenCalledWith(3);
      expect(screen.getByText('Cliente activado correctamente')).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: /Activos \(3\)/i })).toBeInTheDocument();
    });
  });

  test('Restringe el acceso si el usuario no es ADMINISTRADOR', () => {
    jest.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: { nombre: 'Cliente', rol: 'CLIENTE', email: 'cliente@example.com' },
      token: 'fake-client-jwt',
      isAuthenticated: true,
      isLoading: false
    });

    const handleNavigate = jest.fn();
    render(<AdminClientsPage initialClients={MOCK_CLIENTS} onNavigate={handleNavigate} />);
    expect(handleNavigate).toHaveBeenCalledWith('/');
    expect(screen.queryByText('Nuestros clientes')).not.toBeInTheDocument();
  });
});
