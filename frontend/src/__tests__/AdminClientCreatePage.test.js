import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { AdminClientCreatePage } from '../pages/AdminClientCreatePage';
import * as AuthContextModule from '../context/AuthContext';
import * as ClientServiceModule from '../services/clientService';

describe('Pantalla AdminClientCreatePage (Figma 228:7)', () => {
  beforeEach(() => {
    jest.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: { nombre: 'Administradora', rol: 'ADMINISTRADOR', email: 'admin@azomalli.com' },
      token: 'fake-admin-jwt',
      isAuthenticated: true,
      isLoading: false
    });
    jest.spyOn(ClientServiceModule, 'createClient').mockResolvedValue({
      cuenta_id: 7,
      codigo_cliente: 'CLI-007',
      nombre: 'Lucía',
      primer_apellido: 'Torres',
      segundo_apellido: 'Rivera',
      nombre_completo: 'Lucía Torres Rivera',
      email: 'lucia@example.com',
      telefono: '5548201936',
      total_pedidos: 0,
      importe_total: 0
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('Renderiza formulario de agregar cliente y guía lateral', () => {
    render(<AdminClientCreatePage />);

    expect(screen.getByRole('heading', { name: 'Agregar cliente' })).toBeInTheDocument();
    expect(screen.getByLabelText(/Nombre \*/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Primer apellido \*/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Segundo apellido/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Email \*/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Teléfono \*/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Contraseña \*/i)).toBeInTheDocument();
    expect(screen.getByText('Todo listo para recibirle')).toBeInTheDocument();
    expect(screen.getByText('Antes de guardar')).toBeInTheDocument();
  });

  test('Valida campos obligatorios y formato de teléfono/contraseña antes de enviar', async () => {
    render(<AdminClientCreatePage />);

    fireEvent.change(screen.getByLabelText(/Nombre \*/i), { target: { value: 'Lucía' } });
    fireEvent.change(screen.getByLabelText(/Primer apellido \*/i), { target: { value: 'Torres' } });
    fireEvent.change(screen.getByLabelText(/Email \*/i), { target: { value: 'lucia@example.com' } });
    fireEvent.change(screen.getByLabelText(/Teléfono \*/i), { target: { value: '12345' } });
    fireEvent.change(screen.getByLabelText(/Contraseña \*/i), { target: { value: 'Password123' } });

    fireEvent.click(screen.getByRole('button', { name: /Agregar cliente/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/10 dígitos/i);
    expect(ClientServiceModule.createClient).not.toHaveBeenCalled();
  });

  test('Envía datos válidos, invoca onCreateSuccess y regresa al directorio de clientes', async () => {
    const handleNavigate = jest.fn();
    const handleCreateSuccess = jest.fn();
    const handleToast = jest.fn();

    render(
      <AdminClientCreatePage
        onNavigate={handleNavigate}
        onCreateSuccess={handleCreateSuccess}
        onShowToast={handleToast}
      />
    );

    fireEvent.change(screen.getByLabelText(/Nombre \*/i), { target: { value: 'Lucía' } });
    fireEvent.change(screen.getByLabelText(/Primer apellido \*/i), { target: { value: 'Torres' } });
    fireEvent.change(screen.getByLabelText(/Segundo apellido/i), { target: { value: 'Rivera' } });
    fireEvent.change(screen.getByLabelText(/Email \*/i), { target: { value: 'lucia@example.com' } });
    fireEvent.change(screen.getByLabelText(/Teléfono \*/i), { target: { value: '5548201936' } });
    fireEvent.change(screen.getByLabelText(/Contraseña \*/i), { target: { value: 'Password123' } });

    fireEvent.click(screen.getByRole('button', { name: /Agregar cliente/i }));

    await waitFor(() => {
      expect(ClientServiceModule.createClient).toHaveBeenCalledWith({
        nombre: 'Lucía',
        primer_apellido: 'Torres',
        segundo_apellido: 'Rivera',
        email: 'lucia@example.com',
        telefono: '5548201936',
        password: 'Password123'
      });
      expect(handleCreateSuccess).toHaveBeenCalled();
      expect(handleNavigate).toHaveBeenCalledWith('/admin/clientes');
    });
  });
});
