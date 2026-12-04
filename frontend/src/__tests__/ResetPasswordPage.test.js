import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ResetPasswordPage } from '../pages/ResetPasswordPage';
import { authService } from '../services/authService';
import * as AuthContextModule from '../context/AuthContext';

describe('Componente ResetPasswordPage', () => {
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

  test('muestra pantalla de enlace inválido cuando no se proporciona token', () => {
    const mockNavigate = jest.fn();
    render(<ResetPasswordPage token="" onNavigate={mockNavigate} onShowToast={jest.fn()} />);

    expect(screen.getByRole('heading', { name: /Enlace inválido o expirado/i })).toBeInTheDocument();

    fireEvent.click(document.getElementById('reset-request-new-btn'));
    expect(mockNavigate).toHaveBeenCalledWith('/recuperar-contrasena');
  });

  test('muestra estado expirado si validateRecoveryToken rechaza el token', async () => {
    const err = new Error('El enlace de recuperación ha expirado. Solicita uno nuevo.');
    err.code = 'EXPIRED_TOKEN';
    jest.spyOn(authService, 'validateRecoveryToken').mockRejectedValueOnce(err);

    render(<ResetPasswordPage token="expired-tok" onNavigate={jest.fn()} onShowToast={jest.fn()} />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Enlace inválido o expirado/i })).toBeInTheDocument();
      expect(screen.getByText(/ha expirado/i)).toBeInTheDocument();
    });
  });

  test('valida reglas de contraseña y completa el restablecimiento exitosamente', async () => {
    const mockNavigate = jest.fn();
    const mockToast = jest.fn();

    jest.spyOn(authService, 'validateRecoveryToken').mockResolvedValueOnce({
      valid: true,
      email_masked: 'an***@example.com'
    });
    jest.spyOn(authService, 'resetPassword').mockResolvedValueOnce({
      message: 'Tu contraseña ha sido restablecida correctamente. Ya puedes iniciar sesión.'
    });

    render(
      <ResetPasswordPage token="valid-token-123" onNavigate={mockNavigate} onShowToast={mockToast} />
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Restablecer contraseña/i })).toBeInTheDocument();
      expect(screen.getByText('an***@example.com')).toBeInTheDocument();
    });

    const passInput = document.getElementById('reset-password');
    const confirmInput = document.getElementById('reset-confirm-password');
    const submitBtn = document.getElementById('reset-submit-btn');

    // Contraseña corta -> error cliente sin llamar API
    fireEvent.change(passInput, { target: { value: 'abc12' } });
    fireEvent.change(confirmInput, { target: { value: 'abc12' } });
    fireEvent.click(submitBtn);
    expect(screen.getByRole('alert')).toHaveTextContent(/al menos 8 caracteres/i);
    expect(authService.resetPassword).not.toHaveBeenCalled();

    // Contraseñas distintas -> error cliente
    fireEvent.change(passInput, { target: { value: 'NuevaClave2026' } });
    fireEvent.change(confirmInput, { target: { value: 'OtraClave2026' } });
    fireEvent.click(submitBtn);
    expect(screen.getByRole('alert')).toHaveTextContent(/no coinciden/i);
    expect(authService.resetPassword).not.toHaveBeenCalled();

    // Envío válido
    fireEvent.change(confirmInput, { target: { value: 'NuevaClave2026' } });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(authService.resetPassword).toHaveBeenCalledWith(
        'valid-token-123',
        'NuevaClave2026',
        'NuevaClave2026'
      );
      expect(screen.getByRole('heading', { name: /¡Contraseña actualizada!/i })).toBeInTheDocument();
      expect(mockToast).toHaveBeenCalled();
    });

    fireEvent.click(document.getElementById('reset-go-login-btn'));
    expect(mockNavigate).toHaveBeenCalledWith('/login');
  });

  test('cambia a estado inválido si el token expira o se usa al enviar el formulario', async () => {
    jest.spyOn(authService, 'validateRecoveryToken').mockResolvedValueOnce({
      valid: true,
      email_masked: 'a***@example.com'
    });
    const usedErr = new Error('Este enlace de recuperación ya fue utilizado.');
    usedErr.code = 'USED_TOKEN';
    jest.spyOn(authService, 'resetPassword').mockRejectedValueOnce(usedErr);

    render(<ResetPasswordPage token="used-tok" onNavigate={jest.fn()} onShowToast={jest.fn()} />);

    await waitFor(() => {
      expect(document.getElementById('reset-password')).toBeInTheDocument();
    });

    fireEvent.change(document.getElementById('reset-password'), {
      target: { value: 'NuevaClave2026' }
    });
    fireEvent.change(document.getElementById('reset-confirm-password'), {
      target: { value: 'NuevaClave2026' }
    });
    fireEvent.click(document.getElementById('reset-submit-btn'));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Enlace inválido o expirado/i })).toBeInTheDocument();
      expect(screen.getByText(/ya fue utilizado/i)).toBeInTheDocument();
    });
  });
});
