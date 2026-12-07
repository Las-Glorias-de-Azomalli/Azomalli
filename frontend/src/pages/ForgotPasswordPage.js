import React, { useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowUpRight,
  Mail,
  Lock,
  AlertCircle,
} from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { authService } from '../services/authService';
import {
  fadeInUpVariants,
  getAccessibleVariants,
} from '../utils/motionPresets';
import styles from './AuthPages.module.css';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function ForgotPasswordPage({ cartCount = 0, onOpenCart, onNavigate }) {
  const shouldReduceMotion = useReducedMotion();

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
    } catch (err) {
      setErrorMessage(
        err.message ||
          'No fue posible enviar el correo de recuperación. Intenta nuevamente.'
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

  const cardMotion = getAccessibleVariants(
    fadeInUpVariants,
    shouldReduceMotion
  );

  return (
    <div className={styles.page}>
      <Navbar
        cartCount={cartCount}
        onOpenCart={onOpenCart}
        onNavigate={onNavigate}
      />

      <main id="main-content" tabIndex={-1} className={styles.main}>
        <motion.section
          className={styles.cardLayout}
          variants={cardMotion}
          initial="hidden"
          animate="visible"
        >
          {/* Tarjeta Visual Izquierda */}
          <div className={styles.visualCard}>
            <img
              src="/images/hero_conchas.png"
              alt="Conchas recién horneadas artesanales"
              className={styles.visualBg}
            />
            <div className={styles.visualOverlay} />

            <div className={styles.stampBadge}>
              <span className={styles.stampPercent}>100%</span>
              <span className={styles.stampLabel}>CASERO</span>
            </div>

            <div className={styles.visualWelcome}>
              <p className={styles.welcomeHeadline}>
                Recupera el acceso
                <br />a tu cuenta.
              </p>
              <p className={styles.welcomeSubline}>
                Te enviaremos un enlace seguro para que vuelvas a disfrutar tu
                pan favorito.
              </p>
            </div>
          </div>

          {/* Tarjeta del Formulario */}
          <div className={styles.formCard}>
            <a
              href="/login"
              id="recover-back-login-link"
              className={styles.backLink}
              onClick={(e) => {
                e.preventDefault();
                navigateTo('/login');
              }}
            >
              <ArrowLeft size={15} strokeWidth={2} aria-hidden="true" />
              <span>Volver a iniciar sesión</span>
            </a>

            {!submittedEmail ? (
              <>
                <header className={styles.headerGroup}>
                  <span className={styles.eyebrow}>RECUPERACIÓN DE CUENTA</span>
                  <h1 className={styles.title}>¿Olvidaste tu contraseña?</h1>
                  <p className={styles.description}>
                    Ingresa el correo electrónico de tu cuenta y te enviaremos
                    un enlace válido por 15 minutos para crear una nueva
                    contraseña.
                  </p>
                </header>

                {errorMessage && (
                  <div
                    className={styles.errorBanner}
                    id="recover-error-message"
                    role="alert"
                  >
                    <AlertCircle
                      size={18}
                      strokeWidth={2}
                      style={{ flexShrink: 0, marginTop: 1 }}
                      aria-hidden="true"
                    />
                    <span>{errorMessage}</span>
                  </div>
                )}

                <form
                  onSubmit={handleSubmit}
                  className={styles.form}
                  noValidate
                >
                  <div className={styles.formGroup}>
                    <label htmlFor="recover-email" className={styles.label}>
                      Correo electrónico
                    </label>
                    <div className={styles.inputWrapper}>
                      <input
                        id="recover-email"
                        name="email"
                        type="email"
                        className={styles.input}
                        placeholder="ana@example.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                        autoComplete="email"
                        aria-invalid={Boolean(errorMessage) || undefined}
                        aria-describedby={errorMessage ? 'recover-error-message' : undefined}
                      />
                      <Mail
                        size={17}
                        strokeWidth={1.85}
                        className={styles.inputIcon}
                        aria-hidden="true"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    id="recover-submit-btn"
                    className={styles.submitBtn}
                    disabled={isSubmitting}
                  >
                    <span>
                      {isSubmitting
                        ? 'Enviando enlace...'
                        : 'Enviar enlace de recuperación'}
                    </span>
                    <ArrowUpRight
                      size={16}
                      strokeWidth={2.2}
                      aria-hidden="true"
                    />
                  </button>
                </form>

                <div className={styles.divider} />

                <footer className={styles.securityNote}>
                  <Lock
                    size={15}
                    strokeWidth={1.85}
                    style={{ flexShrink: 0, marginTop: 2 }}
                    aria-hidden="true"
                  />
                  <span>
                    Por seguridad, el enlace es de un solo uso y caduca
                    automáticamente en 15 minutos.
                  </span>
                </footer>
              </>
            ) : (
              <div
                className={styles.statusCard}
                id="recover-success-panel"
                role="status"
              >
                <div
                  className={`${styles.statusIcon} ${styles.statusIconSuccess}`}
                  aria-hidden="true"
                >
                  <Mail size={26} strokeWidth={1.85} aria-hidden="true" />
                </div>

                <header className={styles.headerGroup}>
                  <span className={styles.eyebrow}>SOLICITUD RECIBIDA</span>
                  <h1 className={styles.title}>Revisa tu correo</h1>
                  <p className={styles.description}>{successMessage}</p>
                </header>

                <div className={styles.accountPill}>
                  <span>Correo ingresado:</span>
                  <strong>{submittedEmail}</strong>
                </div>

                <ul className={styles.tipsList}>
                  <li>
                    Abre el correo de <strong>Las Glorias de Azomalli</strong> y
                    haz clic en el botón para crear tu nueva contraseña.
                  </li>
                  <li>
                    Si no lo ves en tu bandeja principal, revisa la carpeta de
                    correo no deseado o spam.
                  </li>
                  <li>
                    Recuerda que el enlace expirará en{' '}
                    <strong>15 minutos</strong>.
                  </li>
                </ul>

                <div className={styles.actionsStack}>
                  <button
                    type="button"
                    id="recover-go-login-btn"
                    className={styles.submitBtn}
                    onClick={() => navigateTo('/login')}
                  >
                    <span>Volver a iniciar sesión</span>
                  </button>

                  <button
                    type="button"
                    id="recover-try-another-btn"
                    className={styles.secondaryBtn}
                    onClick={handleTryAnotherEmail}
                  >
                    Intentar con otro correo o reenviar enlace
                  </button>
                </div>
              </div>
            )}
          </div>
        </motion.section>
      </main>

      <footer className={styles.footer}>
        <span className={styles.footerHeadline}>
          De nuestras manos a tu mesa.
        </span>
        <span className={styles.footerSubtext}>
          Las Glorias de Azomalli · MXN
        </span>
      </footer>
    </div>
  );
}
