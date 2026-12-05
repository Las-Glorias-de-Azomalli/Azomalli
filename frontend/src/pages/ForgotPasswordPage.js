import React, { useState } from 'react';
import { Navbar } from '../components/Navbar';
import { authService } from '../services/authService';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function ForgotPasswordPage({ cartCount = 0, onOpenCart, onNavigate, onShowToast }) {
  const [email, setEmail] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [submittedEmail, setSubmittedEmail] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const navigateTo = (path) => {
    if (onNavigate) {
      onNavigate(path);
    } else {
      window.history.pushState({}, '', path);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setErrorMessage('Por favor ingresa tu correo electrónico.');
      return;
    }

    if (!EMAIL_PATTERN.test(cleanEmail)) {
      setErrorMessage('Ingresa un correo electrónico válido.');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await authService.requestPasswordRecovery(cleanEmail);
      setSubmittedEmail(cleanEmail);
      setSuccessMessage(
        result?.message ||
          'Si el correo está registrado en Las Glorias de Azomalli, recibirás un enlace para restablecer tu contraseña en los próximos minutos.'
      );
      if (onShowToast) {
        onShowToast('Solicitud de recuperación enviada', 'success');
      }
    } catch (err) {
      setErrorMessage(
        err.message || 'No fue posible enviar el correo de recuperación. Intenta nuevamente.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleTryAnotherEmail = () => {
    setSubmittedEmail('');
    setSuccessMessage('');
    setErrorMessage('');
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
                Recupera el acceso<br />a tu cuenta.
              </h2>
              <p className="welcome-subline">
                Te enviaremos un enlace seguro para que vuelvas a disfrutar tu pan favorito.
              </p>
            </div>
          </div>

          {/* Tarjeta del Formulario */}
          <div className="login-form-card">
            <a
              href="/login"
              id="recover-back-login-link"
              className="recovery-back-link"
              onClick={(e) => {
                e.preventDefault();
                navigateTo('/login');
              }}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <line x1="19" y1="12" x2="5" y2="12" />
                <polyline points="12 19 5 12 12 5" />
              </svg>
              <span>Volver a iniciar sesión</span>
            </a>

            {!submittedEmail ? (
              <>
                <header className="login-header-group">
                  <span className="eyebrow-accent">RECUPERACIÓN DE CUENTA</span>
                  <h1 className="login-title">¿Olvidaste tu contraseña?</h1>
                  <p className="login-description">
                    Ingresa el correo electrónico de tu cuenta y te enviaremos un enlace válido
                    por 15 minutos para crear una nueva contraseña.
                  </p>
                </header>

                {errorMessage && (
                  <div
                    className="login-error-banner"
                    id="recover-error-message"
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
                    <label htmlFor="recover-email" className="form-label">
                      Correo electrónico
                    </label>
                    <div className="input-icon-wrapper">
                      <input
                        id="recover-email"
                        name="email"
                        type="email"
                        className="form-input"
                        placeholder="ana@example.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                        autoComplete="email"
                      />
                      <svg
                        className="input-icon"
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <rect width="20" height="16" x="2" y="4" rx="2" />
                        <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
                      </svg>
                    </div>
                  </div>

                  <button
                    type="submit"
                    id="recover-submit-btn"
                    className="btn-login-action"
                    disabled={isSubmitting}
                  >
                    <span>
                      {isSubmitting ? 'Enviando enlace...' : 'Enviar enlace de recuperación'}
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

                <div className="login-divider" />

                <footer className="login-security-note">
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
                    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                  </svg>
                  <span>
                    Por seguridad, el enlace es de un solo uso y caduca automáticamente en 15 minutos.
                  </span>
                </footer>
              </>
            ) : (
              <div className="recovery-status-card" id="recover-success-panel" role="status">
                <div className="recovery-status-icon is-success" aria-hidden="true">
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
                    <rect width="20" height="16" x="2" y="4" rx="2" />
                    <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
                  </svg>
                </div>

                <header className="login-header-group">
                  <span className="eyebrow-accent">SOLICITUD RECIBIDA</span>
                  <h1 className="login-title recovery-title-sm">Revisa tu correo</h1>
                  <p className="login-description">{successMessage}</p>
                </header>

                <div className="recovery-account-pill">
                  <span>Correo ingresado:</span>
                  <strong>{submittedEmail}</strong>
                </div>

                <ul className="recovery-tips-list">
                  <li>Abre el correo de <strong>Las Glorias de Azomalli</strong> y haz clic en el botón para crear tu nueva contraseña.</li>
                  <li>Si no lo ves en tu bandeja principal, revisa la carpeta de correo no deseado o spam.</li>
                  <li>Recuerda que el enlace expirará en <strong>15 minutos</strong>.</li>
                </ul>

                <div className="recovery-actions-stack">
                  <button
                    type="button"
                    id="recover-go-login-btn"
                    className="btn-login-action"
                    onClick={() => navigateTo('/login')}
                  >
                    <span>Volver a iniciar sesión</span>
                  </button>

                  <button
                    type="button"
                    id="recover-try-another-btn"
                    className="recovery-secondary-btn"
                    onClick={handleTryAnotherEmail}
                  >
                    Intentar con otro correo o reenviar enlace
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
