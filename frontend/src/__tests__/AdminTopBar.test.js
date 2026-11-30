import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { AdminTopBar } from '../components/AdminTopBar';
import * as AuthContextModule from '../context/AuthContext';

describe('Componente AdminTopBar', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('abre el dropdown de administrador y permite cerrar sesión redirigiendo a /login', () => {
    const mockLogout = jest.fn();
    const handleNavigate = jest.fn();
    jest.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: { nombre: 'Elena', email: 'admin@azomalli.com', rol: 'ADMINISTRADOR' },
      isAuthenticated: true,
      logout: mockLogout
    });

    render(
      <AdminTopBar
        breadcrumb="Panel de gestión / Catálogo"
        onNavigate={handleNavigate}
      />
    );

    expect(screen.getByText('Panel de gestión / Catálogo')).toBeInTheDocument();
    const triggerBtn = screen.getByRole('button', { name: /Menú de Elena/i });
    expect(triggerBtn).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(triggerBtn);
    expect(triggerBtn).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('admin@azomalli.com')).toBeInTheDocument();
    expect(screen.getByText('Cerrar sesión')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Cerrar sesión'));
    expect(mockLogout).toHaveBeenCalledTimes(1);
    expect(handleNavigate).toHaveBeenCalledWith('/login');
  });

  test('permite ir a la tienda pública desde el dropdown de administrador', () => {
    const handleNavigate = jest.fn();
    jest.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: { nombre: 'Elena', email: 'admin@azomalli.com', rol: 'ADMINISTRADOR' },
      isAuthenticated: true,
      logout: jest.fn()
    });

    render(<AdminTopBar onNavigate={handleNavigate} />);

    fireEvent.click(screen.getByRole('button', { name: /Menú de Elena/i }));
    fireEvent.click(screen.getByText('Ver tienda pública'));
    expect(handleNavigate).toHaveBeenCalledWith('/');
  });
});
