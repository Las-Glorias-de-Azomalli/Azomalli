import React, { useState, useEffect } from 'react';
import { ArrowLeft, Check } from 'lucide-react';
import { AdminSidebar } from '../components/AdminSidebar';
import { AdminTopBar } from '../components/AdminTopBar';
import { useAuth } from '../context/AuthContext';
import { fetchClientById, updateClient } from '../services/clientService';
import styles from './AdminShared.module.css';

const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const PHONE_PATTERN = /^\d{10}$/;

export function AdminClientEditPage({
  clientId,
  initialClient = null,
  onNavigate,
  onShowToast,
  onUpdateSuccess,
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

  const [client, setClient] = useState(initialClient);
  const [loadingInitial, setLoadingInitial] = useState(!initialClient);

  const [nombre, setNombre] = useState(initialClient?.nombre || '');
  const [primerApellido, setPrimerApellido] = useState(
    initialClient?.primer_apellido || ''
  );
  const [segundoApellido, setSegundoApellido] = useState(
    initialClient?.segundo_apellido || ''
  );
  const [email, setEmail] = useState(initialClient?.email || '');
  const [telefono, setTelefono] = useState(initialClient?.telefono || '');
  const [password, setPassword] = useState('');

  const [saving, setSaving] = useState(false);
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

  const hydrateForm = (data) => {
    setClient(data);
    setNombre(data.nombre || '');
    setPrimerApellido(data.primer_apellido || '');
    setSegundoApellido(data.segundo_apellido || '');
    setEmail(data.email || '');
    setTelefono(data.telefono || '');
    setPassword('');
  };

  useEffect(() => {
    if (auth && !isAdmin) return;
    if (initialClient) {
      hydrateForm(initialClient);
      setLoadingInitial(false);
      return;
    }

    if (!clientId) {
      setError('No se especificó el identificador del cliente.');
      setLoadingInitial(false);
      return;
    }

    let cancelled = false;
    const loadClient = async () => {
      try {
        setLoadingInitial(true);
        setError(null);
        const data = await fetchClientById(clientId);
        if (!cancelled) {
          hydrateForm(data);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err.message || 'No se pudo cargar la información del cliente.'
          );
        }
      } finally {
        if (!cancelled) {
          setLoadingInitial(false);
        }
      }
    };

    loadClient();
    return () => {
      cancelled = true;
    };
  }, [clientId, initialClient, auth, isAdmin]);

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
      password &&
      (password.length < 8 ||
        !/[a-zA-Z]/.test(password) ||
        !/\d/.test(password))
    ) {
      setError(
        'Si cambias la contraseña, debe tener al menos 8 caracteres e incluir letras y números.'
      );
      return;
    }

    const payload = {
      nombre: nombre.trim(),
      primer_apellido: primerApellido.trim(),
      segundo_apellido: segundoApellido.trim() || null,
      email: cleanEmail,
      telefono: cleanPhone,
    };

    if (password) {
      payload.password = password;
    }

    const targetId = client?.cuenta_id || clientId;

    try {
      setSaving(true);
      const updated = await updateClient(targetId, payload);
      if (onShowToast) {
        onShowToast('Cliente actualizado correctamente');
      }
      if (onUpdateSuccess) {
        onUpdateSuccess(updated);
      }
      handleNav('/admin/clientes');
    } catch (err) {
      setError(err.message || 'Error al guardar los cambios del cliente.');
    } finally {
      setSaving(false);
    }
  };

  if (auth && !isAuthLoading && !isAdmin) {
    return null;
  }

  const clientDisplayName =
    client?.nombre_completo ||
    [nombre, primerApellido, segundoApellido].filter(Boolean).join(' ') ||
    'el cliente';

  const clientCode =
    client?.codigo_cliente ||
    (client?.cuenta_id
      ? `CLI-${String(client.cuenta_id).padStart(3, '0')}`
      : clientId
      ? `CLI-${String(clientId).padStart(3, '0')}`
      : '');

  return (
    <div className={styles.shell}>
      <AdminSidebar currentSection="clientes" onNavigate={handleNav} />

      <div className={styles.mainArea}>
        <AdminTopBar
          breadcrumb="Panel de gestión / Clientes / Editar"
          onNavigate={onNavigate}
        />

        <main
          className={styles.content}
          id="main-content"
          tabIndex={-1}
          data-section="admin-edit-client-content"
        >
          <section className={styles.pageHeader}>
            <div className={styles.headerPresentation}>
              <h1 className={styles.pageTitle}>Editar cliente</h1>
              <p className={styles.pageSubtitle}>
                Actualiza los datos de {clientDisplayName}. Los campos con * son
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
              id="admin-edit-client-error"
              role="alert"
            >
              <span>{error}</span>
            </div>
          )}

          {loadingInitial ? (
            <div className={styles.card}>
              <p>Cargando datos del cliente...</p>
            </div>
          ) : (
            <form
              className={styles.twoColLayout}
              onSubmit={handleSubmit}
              noValidate
            >
              <div className={styles.columnStack}>
                <div className={styles.card}>
                  <h2 className={styles.cardTitle}>Datos personales</h2>

                  <div className={styles.formGroup}>
                    <label
                      htmlFor="input-edit-client-nombre"
                      className={styles.label}
                    >
                      Nombre *
                    </label>
                    <input
                      type="text"
                      id="input-edit-client-nombre"
                      className={styles.input}
                      value={nombre}
                      onChange={(e) => setNombre(e.target.value)}
                      maxLength={100}
                      autoComplete="given-name"
                      aria-invalid={Boolean(error && !nombre.trim()) || undefined}
                      aria-describedby={error ? 'admin-edit-client-error' : undefined}
                      required
                    />
                  </div>

                  <div className={styles.formRow}>
                    <div className={styles.formGroup}>
                      <label
                        htmlFor="input-edit-client-primer-apellido"
                        className={styles.label}
                      >
                        Primer apellido *
                      </label>
                      <input
                        type="text"
                        id="input-edit-client-primer-apellido"
                        className={styles.input}
                        value={primerApellido}
                        onChange={(e) => setPrimerApellido(e.target.value)}
                        maxLength={50}
                        autoComplete="family-name"
                        aria-invalid={Boolean(error && !primerApellido.trim()) || undefined}
                        aria-describedby={error ? 'admin-edit-client-error' : undefined}
                        required
                      />
                    </div>

                    <div className={styles.formGroup}>
                      <label
                        htmlFor="input-edit-client-segundo-apellido"
                        className={styles.label}
                      >
                        Segundo apellido
                      </label>
                      <input
                        type="text"
                        id="input-edit-client-segundo-apellido"
                        className={styles.input}
                        placeholder="Sin registrar"
                        value={segundoApellido}
                        onChange={(e) => setSegundoApellido(e.target.value)}
                        maxLength={50}
                      />
                      <span className={styles.inputHint}>
                        Opcional. Puedes completarlo después.
                      </span>
                    </div>
                  </div>
                </div>

                <div className={styles.card}>
                  <h2 className={styles.cardTitle}>Datos de contacto</h2>

                  <div className={styles.formRow}>
                    <div className={styles.formGroup}>
                      <label
                        htmlFor="input-edit-client-email"
                        className={styles.label}
                      >
                        Email *
                      </label>
                      <input
                        type="email"
                        id="input-edit-client-email"
                        className={styles.input}
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        maxLength={255}
                        autoComplete="email"
                        aria-invalid={Boolean(error && !email.trim()) || undefined}
                        aria-describedby={
                          error
                            ? 'admin-edit-client-error input-edit-client-email-hint'
                            : 'input-edit-client-email-hint'
                        }
                        required
                      />
                      <span
                        id="input-edit-client-email-hint"
                        className={styles.inputHint}
                      >
                        Debe ser válido y no estar registrado.
                      </span>
                    </div>

                    <div className={styles.formGroup}>
                      <label
                        htmlFor="input-edit-client-telefono"
                        className={styles.label}
                      >
                        Teléfono *
                      </label>
                      <input
                        type="tel"
                        id="input-edit-client-telefono"
                        className={styles.input}
                        value={telefono}
                        onChange={(e) => setTelefono(e.target.value)}
                        maxLength={10}
                        autoComplete="tel"
                        aria-invalid={Boolean(error && telefono.trim().length !== 10) || undefined}
                        aria-describedby={
                          error
                            ? 'admin-edit-client-error input-edit-client-tel-hint'
                            : 'input-edit-client-tel-hint'
                        }
                        required
                      />
                      <span
                        id="input-edit-client-tel-hint"
                        className={styles.inputHint}
                      >
                        10 dígitos, sin espacios ni guiones.
                      </span>
                    </div>
                  </div>
                </div>

                <div className={styles.card}>
                  <h2 className={styles.cardTitle}>Acceso a la cuenta</h2>

                  <div className={styles.formGroup}>
                    <label
                      htmlFor="input-edit-client-password"
                      className={styles.label}
                    >
                      Nueva contraseña
                    </label>
                    <input
                      type="password"
                      id="input-edit-client-password"
                      className={styles.input}
                      placeholder="Dejar en blanco para conservar la actual"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete="new-password"
                      aria-describedby="input-edit-client-pwd-hint"
                    />
                    <span
                      id="input-edit-client-pwd-hint"
                      className={styles.inputHint}
                    >
                      Solo se cambia si escribes una nueva contraseña.
                    </span>
                  </div>

                  <p className={styles.cardFootnote}>
                    La contraseña permanece oculta y nunca se muestra en el
                    perfil del cliente.
                  </p>
                </div>

                <div className={styles.formActionsBar}>
                  <span className={styles.mutedText}>
                    Los pedidos e importes no se modifican.
                  </span>

                  <div className={styles.actionsCell}>
                    <button
                      type="button"
                      className={`${styles.btn} ${styles.btnSecondary}`}
                      id="btn-cancel-edit-client"
                      onClick={() => handleNav('/admin/clientes')}
                      disabled={saving}
                    >
                      Cancelar
                    </button>

                    <button
                      type="submit"
                      className={`${styles.btn} ${styles.btnPrimary}`}
                      id="btn-submit-edit-client"
                      disabled={saving}
                    >
                      <Check size={16} strokeWidth={2.2} aria-hidden="true" />
                      <span>{saving ? 'Guardando...' : 'Guardar cambios'}</span>
                    </button>
                  </div>
                </div>
              </div>

              <aside
                className={styles.columnStack}
                aria-label="Ayuda para administrar cuentas"
              >
                <div className={styles.guideHighlight}>
                  <h2 className={styles.cardTitle}>Una cuenta al día</h2>
                  <p className={styles.guideText}>
                    Modifica únicamente los datos que hayan cambiado. El
                    historial de compras seguirá asociado a la misma cuenta.
                  </p>
                  {clientCode && (
                    <strong className={styles.mutedText}>
                      {clientCode} · {clientDisplayName}
                    </strong>
                  )}
                </div>

                <div className={styles.card}>
                  <h2 className={styles.cardTitle}>Antes de guardar</h2>
                  <ol className={styles.checklist}>
                    <li>Completa nombre y primer apellido.</li>
                    <li>Usa un email válido y único.</li>
                    <li>Revisa los 10 dígitos del teléfono.</li>
                    <li>
                      Si cambias la contraseña, usa al menos 8 caracteres.
                    </li>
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
          )}
        </main>

        <footer className={styles.footer}>
          <span>Las Glorias de Azomalli · Gestión artesanal</span>
          <span>MXN</span>
        </footer>
      </div>
    </div>
  );
}
