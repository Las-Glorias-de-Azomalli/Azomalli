import React, { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Eye,
  EyeOff,
  ArrowUpRight,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { authService } from '../services/authService';
import {
  fadeInUpVariants,
  getAccessibleVariants,
} from '../utils/motionPresets';
import styles from './AuthPages.module.css';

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
  onShowToast,
}) {
  const shouldReduceMotion = useReducedMotion();
  const token = getTokenFromLocation(propToken);

  const [status, setStatus] = useState(token ? 'validating' : 'invalid');
  const [tokenError, setTokenError] = useState(
    token
      ? ''
      : 'El enlace de recuperación está incompleto o no incluye un token válido.'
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
      setTokenError(
        'El enlace de recuperación está incompleto o no incluye un token válido.'
      );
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
          err.message ||
            'El enlace de recuperación no es válido o ha expirado. Solicita uno nuevo.'
        );
      });

    return () => {
      isMounted = false;
    };
  }, [token]);

  const hasMinLength = password.length >= 8;
  const hasLetter = /[A-Za-zÁÉÍÓÚáéíóúÑñ]/.test(password);
  const hasDigit = /\d/.test(password);
  const passwordsMatch =
    Boolean(confirmPassword) && password === confirmPassword;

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
      const result = await authService.resetPassword(
        token,
        password,
        confirmPassword
      );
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
        setTokenError(
          err.message || 'El enlace de recuperación ya no es válido.'
        );
      } else {
        setErrorMessage(
          err.message || 'No fue posible actualizar tu contraseña.'
        );
      }
    } finally {
      setIsSubmitting(false);
    }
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
                Crea una nueva
                <br />
                contraseña.
              </p>
              <p className={styles.welcomeSubline}>
                Protege tu cuenta y continúa disfrutando nuestros panes recién
                horneados.
              </p>
            </div>
          </div>

          {/* Tarjeta del Formulario */}
          <div className={styles.formCard}>
            {status === 'validating' && (
              <div
                className={styles.loadingBox}
                id="reset-validating-state"
                role="status"
              >
                <span className={styles.spinner} aria-hidden="true" />
                <p className={styles.loadingTitle}>
                  Verificando enlace de recuperación...
                </p>
                <p className={styles.description}>
                  Estamos comprobando que tu enlace sea válido y continúe
                  vigente.
                </p>
              </div>
            )}

            {status === 'invalid' && (
              <div
                className={styles.statusCard}
                id="reset-invalid-state"
                role="alert"
              >
                <div
                  className={`${styles.statusIcon} ${styles.statusIconError}`}
                  aria-hidden="true"
                >
                  <AlertCircle size={26} strokeWidth={1.85} aria-hidden="true" />
                </div>

                <header className={styles.headerGroup}>
                  <span className={styles.eyebrow}>ENLACE NO DISPONIBLE</span>
                  <h1 className={styles.title}>Enlace inválido o expirado</h1>
                  <p className={styles.description}>{tokenError}</p>
                </header>

                <div className={styles.actionsStack}>
                  <button
                    type="button"
                    id="reset-request-new-btn"
                    className={styles.submitBtn}
                    onClick={() => navigateTo('/recuperar-contrasena')}
                  >
                    <span>Solicitar un nuevo enlace</span>
                  </button>

                  <button
                    type="button"
                    id="reset-invalid-login-btn"
                    className={styles.secondaryBtn}
                    onClick={() => navigateTo('/login')}
                  >
                    Volver a iniciar sesión
                  </button>
                </div>
              </div>
            )}

            {status === 'ready' && (
              <>
                <header className={styles.headerGroup}>
                  <span className={styles.eyebrow}>NUEVA CONTRASEÑA</span>
                  <h1 className={styles.title}>Restablecer contraseña</h1>
                  <p className={styles.description}>
                    Elige una nueva contraseña segura para volver a ingresar a
                    tu cuenta.
                  </p>
                </header>

                {maskedEmail && (
                  <div className={styles.accountPill} id="reset-masked-email">
                    <span>Cuenta:</span>
                    <strong>{maskedEmail}</strong>
                  </div>
                )}

                {errorMessage && (
                  <div
                    className={styles.errorBanner}
                    id="reset-error-message"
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
                    <label htmlFor="reset-password" className={styles.label}>
                      Nueva contraseña
                    </label>
                    <div className={styles.inputWrapper}>
                      <input
                        id="reset-password"
                        name="password"
                        type={showPassword ? 'text' : 'password'}
                        className={styles.input}
                        placeholder="Mínimo 8 caracteres"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        autoComplete="new-password"
                        aria-invalid={Boolean(errorMessage) || undefined}
                        aria-describedby={
                          errorMessage
                            ? 'reset-error-message reset-password-rules'
                            : 'reset-password-rules'
                        }
                      />
                      <button
                        type="button"
                        className={styles.passwordToggleBtn}
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={
                          showPassword
                            ? 'Ocultar contraseña'
                            : 'Ver contraseña'
                        }
                      >
                        {showPassword ? (
                          <Eye size={17} strokeWidth={1.85} aria-hidden="true" />
                        ) : (
                          <EyeOff
                            size={17}
                            strokeWidth={1.85}
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    </div>
                  </div>

                  <ul className={styles.rulesList} id="reset-password-rules">
                    <li
                      className={`${styles.ruleItem} ${hasMinLength ? styles.ruleItemValid : ''}`}
                    >
                      <span aria-hidden="true">
                        {hasMinLength ? '✓' : '•'}
                      </span>
                      <span>Al menos 8 caracteres</span>
                    </li>
                    <li
                      className={`${styles.ruleItem} ${hasLetter ? styles.ruleItemValid : ''}`}
                    >
                      <span aria-hidden="true">{hasLetter ? '✓' : '•'}</span>
                      <span>Incluye al menos una letra</span>
                    </li>
                    <li
                      className={`${styles.ruleItem} ${hasDigit ? styles.ruleItemValid : ''}`}
                    >
                      <span aria-hidden="true">{hasDigit ? '✓' : '•'}</span>
                      <span>Incluye al menos un número</span>
                    </li>
                  </ul>

                  <div className={styles.formGroup}>
                    <label
                      htmlFor="reset-confirm-password"
                      className={styles.label}
                    >
                      Confirmar nueva contraseña
                    </label>
                    <div className={styles.inputWrapper}>
                      <input
                        id="reset-confirm-password"
                        name="confirm_password"
                        type={showConfirmPassword ? 'text' : 'password'}
                        className={styles.input}
                        placeholder="Repite tu nueva contraseña"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        required
                        autoComplete="new-password"
                        aria-invalid={
                          Boolean(errorMessage || (confirmPassword && !passwordsMatch)) || undefined
                        }
                        aria-describedby={
                          errorMessage
                            ? 'reset-error-message'
                            : confirmPassword
                            ? 'reset-confirm-match-hint'
                            : undefined
                        }
                      />
                      <button
                        type="button"
                        className={styles.passwordToggleBtn}
                        onClick={() => setShowConfirmPassword((prev) => !prev)}
                        aria-label={
                          showConfirmPassword
                            ? 'Ocultar confirmación de contraseña'
                            : 'Ver confirmación de contraseña'
                        }
                      >
                        {showConfirmPassword ? (
                          <Eye size={17} strokeWidth={1.85} aria-hidden="true" />
                        ) : (
                          <EyeOff
                            size={17}
                            strokeWidth={1.85}
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    </div>
                    {confirmPassword && (
                      <span
                        id="reset-confirm-match-hint"
                        aria-live="polite"
                        className={`${styles.matchHint} ${passwordsMatch ? styles.matchValid : styles.matchMismatch}`}
                      >
                        {passwordsMatch
                          ? 'Las contraseñas coinciden.'
                          : 'Las contraseñas no coinciden.'}
                      </span>
                    )}
                  </div>

                  <button
                    type="submit"
                    id="reset-submit-btn"
                    className={styles.submitBtn}
                    disabled={isSubmitting}
                  >
                    <span>
                      {isSubmitting
                        ? 'Guardando contraseña...'
                        : 'Guardar nueva contraseña'}
                    </span>
                    <ArrowUpRight
                      size={16}
                      strokeWidth={2.2}
                      aria-hidden="true"
                    />
                  </button>
                </form>
              </>
            )}

            {status === 'success' && (
              <div
                className={styles.statusCard}
                id="reset-success-panel"
                role="status"
              >
                <div
                  className={`${styles.statusIcon} ${styles.statusIconSuccess}`}
                  aria-hidden="true"
                >
                  <CheckCircle2 size={28} strokeWidth={2} aria-hidden="true" />
                </div>

                <header className={styles.headerGroup}>
                  <span className={styles.eyebrow}>CAMBIO COMPLETADO</span>
                  <h1 className={styles.title}>¡Contraseña actualizada!</h1>
                  <p className={styles.description}>{successMessage}</p>
                </header>

                <div className={styles.actionsStack}>
                  <button
                    type="button"
                    id="reset-go-login-btn"
                    className={styles.submitBtn}
                    onClick={() => navigateTo('/login')}
                  >
                    <span>Ir a iniciar sesión</span>
                    <ArrowUpRight
                      size={16}
                      strokeWidth={2.2}
                      aria-hidden="true"
                    />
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
