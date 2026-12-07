import React, { useState, useEffect } from 'react';
import { ArrowLeft, UserPlus } from 'lucide-react';
import { AdminSidebar } from '../components/AdminSidebar';
import { AdminTopBar } from '../components/AdminTopBar';
import { useAuth } from '../context/AuthContext';
import { createClient } from '../services/clientService';
import styles from './AdminShared.module.css';

const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const PHONE_PATTERN = /^\d{10}$/;

export function AdminClientCreatePage({
  onNavigate,
  onShowToast,
  onCreateSuccess,
}) {
  let auth = null;
  try {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    auth = useAuth();
  } catch {
    auth = null;
  }

  const isAuthenticated = auth ? auth.isAuthenticated : false;
  const user = auth ? auth.user : null;
  const isAuthLoading = auth ? Boolean(auth.isLoading) : false;
  const isAdmin =
    !auth || Boolean(isAuthenticated && user?.rol === 'ADMINISTRADOR');

  const [nombre, setNombre] = useState('');
  const [primerApellido, setPrimerApellido] = useState('');
  const [segundoApellido, setSegundoApellido] = useState('');
  const [email, setEmail] = useState('');
  const [telefono, setTelefono] = useState('');
  const [password, setPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!auth || isAuthLoading) return;
    if (!isAuthenticated) {
      if (onNavigate) {
        onNavigate('/login');
      } else {
        window.history.pushState({}, '', '/login');
        window.dispatchEvent(new PopStateEvent('popstate'));
      }
    } else if (user?.rol !== 'ADMINISTRADOR') {
      if (onNavigate) {
        onNavigate('/');
      } else {
        window.history.pushState({}, '', '/');
        window.dispatchEvent(new PopStateEvent('popstate'));
      }
    }
  }, [auth, isAuthLoading, isAuthenticated, user, onNavigate]);

  const handleNav = (path) => {
    if (onNavigate) {
      onNavigate(path);
    } else {
      window.history.pushState({}, '', path);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (!nombre.trim()) {
      setError('El nombre es obligatorio.');
      return;
    }

    if (!primerApellido.trim()) {
      setError('El primer apellido es obligatorio.');
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !EMAIL_PATTERN.test(cleanEmail)) {
      setError('Ingresa un correo electrónico válido.');
      return;
    }

    const cleanPhone = telefono.trim();
    if (!PHONE_PATTERN.test(cleanPhone)) {
      setError(
        'El teléfono debe tener exactamente 10 dígitos numéricos sin espacios ni guiones.'
      );
      return;
    }

    if (
      password.length < 8 ||
      !/[a-zA-Z]/.test(password) ||
      !/\d/.test(password)
    ) {
      setError(
        'La contraseña debe tener al menos 8 caracteres e incluir letras y números.'
      );
      return;
    }

    const payload = {
      nombre: nombre.trim(),
      primer_apellido: primerApellido.trim(),
      segundo_apellido: segundoApellido.trim() || null,
      email: cleanEmail,
      telefono: cleanPhone,
      password,
    };

    try {
      setLoading(true);
      const created = await createClient(payload);
      if (onShowToast) {
        onShowToast('Cliente agregado correctamente');
      }
      if (onCreateSuccess) {
        onCreateSuccess(created);
      }
      handleNav('/admin/clientes');
    } catch (err) {
      setError(err.message || 'Error al registrar el cliente.');
    } finally {
      setLoading(false);
    }
  };

  if (auth && !isAuthLoading && !isAdmin) {
    return null;
  }

  return (
    <div className={styles.shell}>
      <AdminSidebar currentSection="clientes" onNavigate={handleNav} />

      <div className={styles.mainArea}>
        <AdminTopBar
          breadcrumb="Panel de gestión / Clientes / Agregar"
          onNavigate={onNavigate}
        />

        <main
          className={styles.content}
          id="main-content"
          tabIndex={-1}
          data-section="admin-create-client-content"
        >
          <section className={styles.pageHeader}>
            <div className={styles.headerPresentation}>
              <h1 className={styles.pageTitle}>Agregar cliente</h1>
              <p className={styles.pageSubtitle}>
                Crea una cuenta para un nuevo cliente. Los campos con * son
                obligatorios.
              </p>
            </div>

            <div className={styles.headerActions}>
              <button
                type="button"
                className={`${styles.btn} ${styles.btnSecondary}`}
                id="btn-back-to-clients"
                onClick={() => handleNav('/admin/clientes')}
              >
                <ArrowLeft size={16} strokeWidth={2} aria-hidden="true" />
                <span>Volver a clientes</span>
              </button>
            </div>
          </section>

          {error && (
            <div
              className={styles.errorBanner}
              id="admin-create-client-error"
              role="alert"
            >
              <span>{error}</span>
            </div>
          )}

          <form
            className={styles.twoColLayout}
            onSubmit={handleSubmit}
            noValidate
          >
            <div className={styles.columnStack}>
              <div className={styles.card}>
                <h2 className={styles.cardTitle}>Datos personales</h2>

                <div className={styles.formGroup}>
                  <label htmlFor="input-client-nombre" className={styles.label}>
                    Nombre *
                  </label>
                  <input
                    type="text"
                    id="input-client-nombre"
                    className={styles.input}
                    value={nombre}
                    onChange={(e) => setNombre(e.target.value)}
                    maxLength={100}
                    autoComplete="given-name"
                    aria-invalid={Boolean(error && !nombre.trim()) || undefined}
                    aria-describedby={error ? 'admin-create-client-error' : undefined}
                    required
                  />
                </div>

                <div className={styles.formRow}>
                  <div className={styles.formGroup}>
                    <label
                      htmlFor="input-client-primer-apellido"
                      className={styles.label}
                    >
                      Primer apellido *
                    </label>
                    <input
                      type="text"
                      id="input-client-primer-apellido"
                      className={styles.input}
                      value={primerApellido}
                      onChange={(e) => setPrimerApellido(e.target.value)}
                      maxLength={50}
                      autoComplete="family-name"
                      aria-invalid={Boolean(error && !primerApellido.trim()) || undefined}
                      aria-describedby={error ? 'admin-create-client-error' : undefined}
                      required
                    />
                  </div>

                  <div className={styles.formGroup}>
                    <label
                      htmlFor="input-client-segundo-apellido"
                      className={styles.label}
                    >
                      Segundo apellido
                    </label>
                    <input
                      type="text"
                      id="input-client-segundo-apellido"
                      className={styles.input}
                      value={segundoApellido}
                      onChange={(e) => setSegundoApellido(e.target.value)}
                      maxLength={50}
                    />
                    <span className={styles.inputHint}>Opcional.</span>
                  </div>
                </div>
              </div>

              <div className={styles.card}>
                <h2 className={styles.cardTitle}>Datos de contacto</h2>

                <div className={styles.formRow}>
                  <div className={styles.formGroup}>
                    <label
                      htmlFor="input-client-email"
                      className={styles.label}
                    >
                      Email *
                    </label>
                    <input
                      type="email"
                      id="input-client-email"
                      className={styles.input}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      maxLength={255}
                      autoComplete="email"
                      aria-invalid={Boolean(error && !email.trim()) || undefined}
                      aria-describedby={
                        error
                          ? 'admin-create-client-error input-client-email-hint'
                          : 'input-client-email-hint'
                      }
                      required
                    />
                    <span id="input-client-email-hint" className={styles.inputHint}>
                      Debe ser válido y no estar registrado.
                    </span>
                  </div>

                  <div className={styles.formGroup}>
                    <label
                      htmlFor="input-client-telefono"
                      className={styles.label}
                    >
                      Teléfono *
                    </label>
                    <input
                      type="tel"
                      id="input-client-telefono"
                      className={styles.input}
                      value={telefono}
                      onChange={(e) => setTelefono(e.target.value)}
                      maxLength={10}
                      autoComplete="tel"
                      aria-invalid={Boolean(error && telefono.trim().length !== 10) || undefined}
                      aria-describedby={
                        error
                          ? 'admin-create-client-error input-client-tel-hint'
                          : 'input-client-tel-hint'
                      }
                      required
                    />
                    <span id="input-client-tel-hint" className={styles.inputHint}>
                      10 dígitos, sin espacios ni guiones.
                    </span>
                  </div>
                </div>
              </div>

              <div className={styles.card}>
                <h2 className={styles.cardTitle}>Acceso a la cuenta</h2>

                <div className={styles.formGroup}>
                  <label
                    htmlFor="input-client-password"
                    className={styles.label}
                  >
                    Contraseña *
                  </label>
                  <input
                    type="password"
                    id="input-client-password"
                    className={styles.input}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="new-password"
                    aria-invalid={Boolean(error && password.length < 8) || undefined}
                    aria-describedby={
                      error
                        ? 'admin-create-client-error input-client-pwd-hint'
                        : 'input-client-pwd-hint'
                    }
                    required
                  />
                  <span id="input-client-pwd-hint" className={styles.inputHint}>
                    Mínimo 8 caracteres; incluye letras y números.
                  </span>
                </div>

                <p className={styles.cardFootnote}>
                  La contraseña permanece oculta y nunca se muestra en el perfil
                  del cliente.
                </p>
              </div>

              <div className={styles.formActionsBar}>
                <span className={styles.mutedText}>
                  El cliente se agregará al directorio.
                </span>

                <div className={styles.actionsCell}>
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnSecondary}`}
                    id="btn-cancel-create-client"
                    onClick={() => handleNav('/admin/clientes')}
                    disabled={loading}
                  >
                    Cancelar
                  </button>

                  <button
                    type="submit"
                    className={`${styles.btn} ${styles.btnPrimary}`}
                    id="btn-submit-create-client"
                    disabled={loading}
                  >
                    <UserPlus size={16} strokeWidth={2} aria-hidden="true" />
                    <span>{loading ? 'Guardando...' : 'Agregar cliente'}</span>
                  </button>
                </div>
              </div>
            </div>

            <aside
              className={styles.columnStack}
              aria-label="Ayuda para administrar cuentas"
            >
              <div className={styles.guideHighlight}>
                <h2 className={styles.cardTitle}>Todo listo para recibirle</h2>
                <p className={styles.guideText}>
                  Registra sus datos de contacto para identificar su cuenta y
                  dar seguimiento a sus pedidos.
                </p>
                <strong className={styles.mutedText}>
                  La cuenta se crea sin pedidos ni compras.
                </strong>
              </div>

              <div className={styles.card}>
                <h2 className={styles.cardTitle}>Antes de guardar</h2>
                <ol className={styles.checklist}>
                  <li>Completa nombre y primer apellido.</li>
                  <li>Usa un email válido y único.</li>
                  <li>Revisa los 10 dígitos del teléfono.</li>
                  <li>Define una contraseña de al menos 8 caracteres.</li>
                </ol>
              </div>

              <div className={styles.guideCard}>
                <div>
                  <h3 className={styles.guideTitle}>
                    La confianza también se cuida.
                  </h3>
                  <p className={styles.guideText}>
                    Usa estos datos solo para gestionar cuentas y pedidos.
                  </p>
                </div>
              </div>
            </aside>
          </form>
        </main>

        <footer className={styles.footer}>
          <span>Las Glorias de Azomalli · Gestión artesanal</span>
          <span>MXN</span>
        </footer>
      </div>
    </div>
  );
}
