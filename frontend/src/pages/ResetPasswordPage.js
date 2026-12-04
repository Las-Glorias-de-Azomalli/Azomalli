import React, { useEffect, useState } from 'react';
import { Navbar } from '../components/Navbar';
import { authService } from '../services/authService';

function getTokenFromLocation(propToken) {
  if (propToken !== undefined && propToken !== null) {
    return String(propToken).trim();
  }
  if (typeof window === 'undefined') {
    return '';
  }
  const params = new URLSearchParams(window.location.search);
  return String(params.get('token') || '').trim();
}

export function ResetPasswordPage({
  token: propToken,
  cartCount = 0,
  onOpenCart,
  onNavigate,
  onShowToast
}) {
  const token = getTokenFromLocation(propToken);

  const [status, setStatus] = useState(token ? 'validating' : 'invalid');
  const [tokenError, setTokenError] = useState(
    token ? '' : 'El enlace de recuperación está incompleto o no incluye un token válido.'
  );
  const [maskedEmail, setMaskedEmail] = useState('');

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const navigateTo = (path) => {
    if (onNavigate) {
      onNavigate(path);
    } else {
      window.history.pushState({}, '', path);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  useEffect(() => {
    let isMounted = true;

    if (!token) {
      setStatus('invalid');
      setTokenError('El enlace de recuperación está incompleto o no incluye un token válido.');
      return () => {
        isMounted = false;
      };
    }

    setStatus('validating');
    setTokenError('');

    authService
      .validateRecoveryToken(token)
      .then((data) => {
        if (!isMounted) return;
        setMaskedEmail(data?.email_masked || '');
        setStatus('ready');
      })
      .catch((err) => {
        if (!isMounted) return;
        setStatus('invalid');
        setTokenError(
          err.message || 'El enlace de recuperación no es válido o ha expirado. Solicita uno nuevo.'
        );
      });

    return () => {
      isMounted = false;
    };
  }, [token]);

  const hasMinLength = password.length >= 8;
  const hasLetter = /[A-Za-zÁÉÍÓÚáéíóúÑñ]/.test(password);
  const hasDigit = /\d/.test(password);
  const passwordsMatch = Boolean(confirmPassword) && password === confirmPassword;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');

    if (!password || !confirmPassword) {
      setErrorMessage('Por favor completa ambos campos de contraseña.');
      return;
    }

    if (!hasMinLength) {
      setErrorMessage('La contraseña debe tener al menos 8 caracteres.');
      return;
    }

    if (!hasLetter || !hasDigit) {
      setErrorMessage('La contraseña debe incluir letras y números.');
      return;
    }

    if (password !== confirmPassword) {
      setErrorMessage('Las contraseñas no coinciden.');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await authService.resetPassword(token, password, confirmPassword);
      setSuccessMessage(
        result?.message ||
          'Tu contraseña ha sido restablecida correctamente. Ya puedes iniciar sesión.'
      );
      setStatus('success');
      if (onShowToast) {
        onShowToast('Contraseña actualizada correctamente', 'success');
      }
    } catch (err) {
      if (
        err.code === 'EXPIRED_TOKEN' ||
        err.code === 'USED_TOKEN' ||
        err.code === 'INVALID_TOKEN' ||
        err.code === 'INACTIVE_ACCOUNT'
      ) {
        setStatus('invalid');
        setTokenError(err.message || 'El enlace de recuperación ya no es válido.');
      } else {
        setErrorMessage(err.message || 'No fue posible actualizar tu contraseña.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="login-page-wrapper">
      <Navbar cartCount={cartCount} onOpenCart={onOpenCart} onNavigate={onNavigate} />

      <main className="login-main-container">
        <section className="login-card-layout">
          {/* Tarjeta Visual Izquierda */}
          <div className="login-visual-card">
            <img
              src="/images/hero_conchas.png"
              alt="Conchas recién horneadas artesanales"
              className="login-visual-bg"
            />
            <div className="login-visual-overlay" />

            <div className="login-stamp-badge">
              <span className="stamp-percent">100%</span>
              <span className="stamp-label">CASERO</span>
            </div>

            <div className="login-visual-welcome">
              <h2 className="welcome-headline">
                Crea una nueva<br />contraseña.
              </h2>
              <p className="welcome-subline">
                Protege tu cuenta y continúa disfrutando nuestros panes recién horneados.
              </p>
            </div>
          </div>

          {/* Tarjeta del Formulario */}
          <div className="login-form-card">
            {status === 'validating' && (
              <div className="recovery-loading-box" id="reset-validating-state" role="status">
                <span className="recovery-spinner" aria-hidden="true" />
                <p className="recovery-loading-title">Verificando enlace de recuperación...</p>
                <p className="login-description">
                  Estamos comprobando que tu enlace sea válido y continúe vigente.
                </p>
              </div>
            )}

            {status === 'invalid' && (
              <div className="recovery-status-card" id="reset-invalid-state" role="alert">
                <div className="recovery-status-icon is-error" aria-hidden="true">
                  <svg
                    width="28"
                    height="28"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <circle cx="12" cy="12" r="10" />
                    <line x1="12" y1="8" x2="12" y2="12" />
                    <line x1="12" y1="16" x2="12.01" y2="16" />
                  </svg>
                </div>

                <header className="login-header-group">
                  <span className="eyebrow-accent">ENLACE NO DISPONIBLE</span>
                  <h1 className="login-title recovery-title-sm">Enlace inválido o expirado</h1>
                  <p className="login-description">{tokenError}</p>
                </header>

                <div className="recovery-actions-stack">
                  <button
                    type="button"
                    id="reset-request-new-btn"
                    className="btn-login-action"
                    onClick={() => navigateTo('/recuperar-contrasena')}
                  >
                    <span>Solicitar un nuevo enlace</span>
                  </button>

                  <button
                    type="button"
                    id="reset-invalid-login-btn"
                    className="recovery-secondary-btn"
                    onClick={() => navigateTo('/login')}
                  >
                    Volver a iniciar sesión
                  </button>
                </div>
              </div>
            )}

            {status === 'ready' && (
              <>
                <header className="login-header-group">
                  <span className="eyebrow-accent">NUEVA CONTRASEÑA</span>
                  <h1 className="login-title recovery-title-sm">Restablecer contraseña</h1>
                  <p className="login-description">
                    Elige una nueva contraseña segura para volver a ingresar a tu cuenta.
                  </p>
                </header>

                {maskedEmail && (
                  <div className="recovery-account-pill" id="reset-masked-email">
                    <span>Cuenta:</span>
                    <strong>{maskedEmail}</strong>
                  </div>
                )}

                {errorMessage && (
                  <div
                    className="login-error-banner"
                    id="reset-error-message"
                    role="alert"
                  >
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <circle cx="12" cy="12" r="10" />
                      <line x1="12" y1="8" x2="12" y2="12" />
                      <line x1="12" y1="16" x2="12.01" y2="16" />
                    </svg>
                    <span>{errorMessage}</span>
                  </div>
                )}

                <form onSubmit={handleSubmit} className="login-form" noValidate>
                  <div className="form-group">
                    <label htmlFor="reset-password" className="form-label">
                      Nueva contraseña
                    </label>
                    <div className="input-icon-wrapper">
                      <input
                        id="reset-password"
                        name="password"
                        type={showPassword ? 'text' : 'password'}
                        className="form-input"
                        placeholder="Mínimo 8 caracteres"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        autoComplete="new-password"
                      />
                      <button
                        type="button"
                        className="password-toggle-btn"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                      >
                        {showPassword ? (
                          <svg
                            width="18"
                            height="18"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
                            <circle cx="12" cy="12" r="3" />
                          </svg>
                        ) : (
                          <svg
                            width="18"
                            height="18"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
                            <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
                            <path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
                            <line x1="2" x2="22" y1="2" y2="22" />
                          </svg>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Lista reactiva de requisitos de contraseña */}
                  <ul className="recovery-rules-list" id="reset-password-rules">
                    <li className={`recovery-rule-item ${hasMinLength ? 'is-valid' : ''}`}>
                      <span className="recovery-rule-dot" aria-hidden="true">
                        {hasMinLength ? '✓' : '•'}
                      </span>
                      <span>Al menos 8 caracteres</span>
                    </li>
                    <li className={`recovery-rule-item ${hasLetter ? 'is-valid' : ''}`}>
                      <span className="recovery-rule-dot" aria-hidden="true">
                        {hasLetter ? '✓' : '•'}
                      </span>
                      <span>Incluye al menos una letra</span>
                    </li>
                    <li className={`recovery-rule-item ${hasDigit ? 'is-valid' : ''}`}>
                      <span className="recovery-rule-dot" aria-hidden="true">
                        {hasDigit ? '✓' : '•'}
                      </span>
                      <span>Incluye al menos un número</span>
                    </li>
                  </ul>

                  <div className="form-group">
                    <label htmlFor="reset-confirm-password" className="form-label">
                      Confirmar nueva contraseña
                    </label>
                    <div className="input-icon-wrapper">
                      <input
                        id="reset-confirm-password"
                        name="confirm_password"
                        type={showConfirmPassword ? 'text' : 'password'}
                        className="form-input"
                        placeholder="Repite tu nueva contraseña"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        required
                        autoComplete="new-password"
                      />
                      <button
                        type="button"
                        className="password-toggle-btn"
                        onClick={() => setShowConfirmPassword((prev) => !prev)}
                        aria-label={
                          showConfirmPassword
                            ? 'Ocultar confirmación de contraseña'
                            : 'Ver confirmación de contraseña'
                        }
                      >
                        {showConfirmPassword ? (
                          <svg
                            width="18"
                            height="18"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
                            <circle cx="12" cy="12" r="3" />
                          </svg>
                        ) : (
                          <svg
                            width="18"
                            height="18"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
                            <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
                            <path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
                            <line x1="2" x2="22" y1="2" y2="22" />
                          </svg>
                        )}
                      </button>
                    </div>
                    {confirmPassword && (
                      <span
                        className={`recovery-match-hint ${passwordsMatch ? 'is-valid' : 'is-mismatch'}`}
                      >
                        {passwordsMatch ? 'Las contraseñas coinciden.' : 'Las contraseñas no coinciden.'}
                      </span>
                    )}
                  </div>

                  <button
                    type="submit"
                    id="reset-submit-btn"
                    className="btn-login-action"
                    disabled={isSubmitting}
                  >
                    <span>
                      {isSubmitting ? 'Guardando contraseña...' : 'Guardar nueva contraseña'}
                    </span>
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <line x1="7" y1="17" x2="17" y2="7" />
                      <polyline points="7 7 17 7 17 17" />
                    </svg>
                  </button>
                </form>
              </>
            )}

            {status === 'success' && (
              <div className="recovery-status-card" id="reset-success-panel" role="status">
                <div className="recovery-status-icon is-success" aria-hidden="true">
                  <svg
                    width="28"
                    height="28"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                    <polyline points="22 4 12 14.01 9 11.01" />
                  </svg>
                </div>

                <header className="login-header-group">
                  <span className="eyebrow-accent">CAMBIO COMPLETADO</span>
                  <h1 className="login-title recovery-title-sm">¡Contraseña actualizada!</h1>
                  <p className="login-description">{successMessage}</p>
                </header>

                <div className="recovery-actions-stack">
                  <button
                    type="button"
                    id="reset-go-login-btn"
                    className="btn-login-action"
                    onClick={() => navigateTo('/login')}
                  >
                    <span>Ir a iniciar sesión</span>
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <line x1="7" y1="17" x2="17" y2="7" />
                      <polyline points="7 7 17 7 17 17" />
                    </svg>
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
      </main>

      <footer className="login-footer-bar">
        <span className="footer-bar-headline">De nuestras manos a tu mesa.</span>
        <span className="footer-bar-subtext">Las Glorias de Azomalli · MXN</span>
      </footer>
    </div>
  );
}
