import React, { useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Mail,
  Eye,
  EyeOff,
  ArrowUpRight,
  Lock,
  AlertCircle,
} from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { useAuth } from '../context/AuthContext';
import {
  fadeInUpVariants,
  getAccessibleVariants,
} from '../utils/motionPresets';
import styles from './AuthPages.module.css';

export function LoginPage({
  cartCount = 0,
  onOpenCart,
  onNavigate,
  onShowToast,
}) {
  const { login } = useAuth();
  const shouldReduceMotion = useReducedMotion();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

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

    if (!email || !password) {
      setErrorMessage('Por favor ingresa tu correo y contraseña');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await login(email, password);
      if (result?.cuenta?.rol === 'ADMINISTRADOR') {
        navigateTo('/admin');
      } else {
        navigateTo('/');
      }
    } catch (err) {
      setErrorMessage(
        err.message || 'Error al iniciar sesión. Verifica tus credenciales.'
      );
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
          {/* Tarjeta Visual */}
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
                Qué gusto tenerte
                <br />
                de vuelta.
              </p>
              <p className={styles.welcomeSubline}>
                Hecho a mano. Para compartir. Para disfrutar.
              </p>
            </div>
          </div>

          {/* Formulario de Acceso */}
          <div className={styles.formCard}>
            <header className={styles.headerGroup}>
              <span className={styles.eyebrow}>TU CUENTA, TU PAN FAVORITO</span>
              <h1 className={styles.title}>Iniciar sesión</h1>
              <p className={styles.description}>
                Entra para guardar tu carrito y seguir cada paso de tu pedido.
              </p>
            </header>

            {errorMessage && (
              <div
                className={styles.errorBanner}
                id="login-error-message"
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

            <form onSubmit={handleSubmit} className={styles.form} noValidate>
              <div className={styles.formGroup}>
                <label htmlFor="login-email" className={styles.label}>
                  Correo electrónico
                </label>
                <div className={styles.inputWrapper}>
                  <input
                    id="login-email"
                    name="email"
                    type="email"
                    className={styles.input}
                    placeholder="ana@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    autoComplete="email"
                    aria-invalid={Boolean(errorMessage) || undefined}
                    aria-describedby={errorMessage ? 'login-error-message' : undefined}
                  />
                  <Mail
                    size={17}
                    strokeWidth={1.85}
                    className={styles.inputIcon}
                    aria-hidden="true"
                  />
                </div>
              </div>

              <div className={styles.formGroup}>
                <label htmlFor="login-password" className={styles.label}>
                  Contraseña
                </label>
                <div className={styles.inputWrapper}>
                  <input
                    id="login-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    className={styles.input}
                    placeholder="••••••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    autoComplete="current-password"
                    aria-invalid={Boolean(errorMessage) || undefined}
                    aria-describedby={errorMessage ? 'login-error-message' : undefined}
                  />
                  <button
                    type="button"
                    className={styles.passwordToggleBtn}
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={
                      showPassword ? 'Ocultar contraseña' : 'Ver contraseña'
                    }
                  >
                    {showPassword ? (
                      <Eye size={17} strokeWidth={1.85} aria-hidden="true" />
                    ) : (
                      <EyeOff size={17} strokeWidth={1.85} aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <div className={styles.optionsRow}>
                <label className={styles.checkboxLabel} htmlFor="login-remember">
                  <input
                    type="checkbox"
                    id="login-remember"
                    className={styles.checkboxInput}
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                  />
                  <span>Recordarme</span>
                </label>

                <a
                  href="/recuperar-contrasena"
                  id="login-forgot-password-link"
                  className={styles.forgotLink}
                  onClick={(e) => {
                    e.preventDefault();
                    navigateTo('/recuperar-contrasena');
                  }}
                >
                  ¿Olvidaste tu contraseña?
                </a>
              </div>

              <button
                type="submit"
                id="login-submit-btn"
                className={styles.submitBtn}
                disabled={isSubmitting}
              >
                <span>
                  {isSubmitting ? 'Iniciando sesión...' : 'Iniciar sesión'}
                </span>
                <ArrowUpRight size={16} strokeWidth={2.2} aria-hidden="true" />
              </button>
            </form>

            <div className={styles.divider} />

            <div className={styles.registerPrompt}>
              <span>¿Aún no tienes una cuenta?</span>
              <a
                href="#registro"
                className={styles.promptLink}
                onClick={(e) => {
                  e.preventDefault();
                  if (onShowToast) {
                    onShowToast(
                      'Módulo de registro disponible en /api/auth/register',
                      'info'
                    );
                  }
                }}
              >
                Regístrate
              </a>
            </div>

            <footer className={styles.securityNote}>
              <Lock
                size={15}
                strokeWidth={1.85}
                style={{ flexShrink: 0, marginTop: 2 }}
                aria-hidden="true"
              />
              <span>
                Usamos tu correo únicamente para tu cuenta y tus pedidos.
              </span>
            </footer>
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
