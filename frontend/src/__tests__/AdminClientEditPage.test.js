import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { AdminClientEditPage } from '../pages/AdminClientEditPage';
import * as AuthContextModule from '../context/AuthContext';
import * as ClientServiceModule from '../services/clientService';

const MOCK_CLIENT = {
  cuenta_id: 1,
  codigo_cliente: 'CLI-001',
  nombre: 'Ana',
  primer_apellido: 'García',
  segundo_apellido: null,
  nombre_completo: 'Ana García',
  email: 'ana@example.com',
  telefono: '5548201936'
};

describe('Pantalla AdminClientEditPage (Figma 228:195)', () => {
  beforeEach(() => {
    jest.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: { nombre: 'Administradora', rol: 'ADMINISTRADOR', email: 'admin@azomalli.com' },
      token: 'fake-admin-jwt',
      isAuthenticated: true,
      isLoading: false
    });
    jest.spyOn(ClientServiceModule, 'updateClient').mockResolvedValue({
      ...MOCK_CLIENT,
      email: 'ana.actualizada@example.com',
      segundo_apellido: 'Mendoza',
      nombre_completo: 'Ana García Mendoza'
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('Pre-carga los datos del cliente y muestra guía lateral de edición', () => {
    render(<AdminClientEditPage clientId={1} initialClient={MOCK_CLIENT} />);

    expect(screen.getByRole('heading', { name: 'Editar cliente' })).toBeInTheDocument();
    expect(screen.getByLabelText(/Nombre \*/i)).toHaveValue('Ana');
    expect(screen.getByLabelText(/Primer apellido \*/i)).toHaveValue('García');
    expect(screen.getByLabelText(/Email \*/i)).toHaveValue('ana@example.com');
    expect(screen.getByLabelText(/Teléfono \*/i)).toHaveValue('5548201936');
    expect(screen.getByText('Una cuenta al día')).toBeInTheDocument();
    expect(screen.getByText('CLI-001 · Ana García')).toBeInTheDocument();
  });

  test('Actualiza sin enviar contraseña cuando Nueva contraseña se deja en blanco', async () => {
    const handleNavigate = jest.fn();
    const handleUpdateSuccess = jest.fn();

    render(
      <AdminClientEditPage
        clientId={1}
        initialClient={MOCK_CLIENT}
        onNavigate={handleNavigate}
        onUpdateSuccess={handleUpdateSuccess}
      />
    );

    fireEvent.change(screen.getByLabelText(/Segundo apellido/i), { target: { value: 'Mendoza' } });
    fireEvent.change(screen.getByLabelText(/Email \*/i), {
      target: { value: 'ana.actualizada@example.com' }
    });

    fireEvent.click(screen.getByRole('button', { name: /Guardar cambios/i }));

    await waitFor(() => {
      expect(ClientServiceModule.updateClient).toHaveBeenCalledWith(1, {
        nombre: 'Ana',
        primer_apellido: 'García',
        segundo_apellido: 'Mendoza',
        email: 'ana.actualizada@example.com',
        telefono: '5548201936'
      });
      expect(handleUpdateSuccess).toHaveBeenCalled();
      expect(handleNavigate).toHaveBeenCalledWith('/admin/clientes');
    });
  });

  test('Valida la nueva contraseña si el administrador ingresa una débil', async () => {
    render(<AdminClientEditPage clientId={1} initialClient={MOCK_CLIENT} />);

    fireEvent.change(screen.getByLabelText(/Nueva contraseña/i), { target: { value: 'corta' } });
    fireEvent.click(screen.getByRole('button', { name: /Guardar cambios/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/al menos 8 caracteres/i);
    expect(ClientServiceModule.updateClient).not.toHaveBeenCalled();
  });
});
