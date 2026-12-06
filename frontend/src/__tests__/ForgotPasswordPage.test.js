import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ForgotPasswordPage } from '../pages/ForgotPasswordPage';
import { authService } from '../services/authService';
import * as AuthContextModule from '../context/AuthContext';

describe('Componente ForgotPasswordPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: null,
      isAuthenticated: false,
      login: jest.fn(),
      logout: jest.fn()
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('renderiza el formulario de solicitud y permite volver al login', () => {
    const mockNavigate = jest.fn();
    render(<ForgotPasswordPage onNavigate={mockNavigate} onShowToast={jest.fn()} />);

    expect(screen.getByText('RECUPERACIÓN DE CUENTA')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /¿Olvidaste tu contraseña\?/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/Correo electrónico/i)).toBeInTheDocument();
    expect(document.getElementById('recover-submit-btn')).toBeInTheDocument();

    fireEvent.click(document.getElementById('recover-back-login-link'));
    expect(mockNavigate).toHaveBeenCalledWith('/login');
  });

  test('valida correo vacío o con formato incorrecto sin llamar al backend', () => {
    const spy = jest.spyOn(authService, 'requestPasswordRecovery');
    render(<ForgotPasswordPage onNavigate={jest.fn()} onShowToast={jest.fn()} />);

    fireEvent.click(document.getElementById('recover-submit-btn'));
    expect(screen.getByRole('alert')).toHaveTextContent(/ingresa tu correo electrónico/i);

    fireEvent.change(screen.getByLabelText(/Correo electrónico/i), {
      target: { value: 'correo-sin-arroba' }
    });
    fireEvent.click(document.getElementById('recover-submit-btn'));
    expect(screen.getByRole('alert')).toHaveTextContent(/correo electrónico válido/i);
    expect(spy).not.toHaveBeenCalled();
  });

  test('envía solicitud correctamente y muestra estado de confirmación con opciones', async () => {
    const mockNavigate = jest.fn();
    const mockToast = jest.fn();
    jest.spyOn(authService, 'requestPasswordRecovery').mockResolvedValueOnce({
      message: 'Si el correo está registrado, recibirás un enlace pronto.'
    });

    render(<ForgotPasswordPage onNavigate={mockNavigate} onShowToast={mockToast} />);

    fireEvent.change(screen.getByLabelText(/Correo electrónico/i), {
      target: { value: 'ana@example.com' }
    });
    fireEvent.click(document.getElementById('recover-submit-btn'));

    await waitFor(() => {
      expect(authService.requestPasswordRecovery).toHaveBeenCalledWith('ana@example.com');
      expect(screen.getByRole('heading', { name: /Revisa tu correo/i })).toBeInTheDocument();
      expect(screen.getByText('ana@example.com')).toBeInTheDocument();
    });
    expect(mockToast).not.toHaveBeenCalled();

    // Permite volver al formulario para intentar otro correo
    fireEvent.click(document.getElementById('recover-try-another-btn'));
    expect(screen.getByLabelText(/Correo electrónico/i)).toBeInTheDocument();
  });

  test('muestra alerta de error si el servidor falla al enviar el correo', async () => {
    jest
      .spyOn(authService, 'requestPasswordRecovery')
      .mockRejectedValueOnce(new Error('No se pudo enviar el correo en este momento.'));

    render(<ForgotPasswordPage onNavigate={jest.fn()} onShowToast={jest.fn()} />);

    fireEvent.change(screen.getByLabelText(/Correo electrónico/i), {
      target: { value: 'ana@example.com' }
    });
    fireEvent.click(document.getElementById('recover-submit-btn'));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'No se pudo enviar el correo en este momento.'
      );
    });
  });
});
