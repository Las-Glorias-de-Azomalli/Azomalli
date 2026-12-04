import React, { useState, useEffect } from 'react';
import { AdminSidebar } from '../components/AdminSidebar';
import { AdminTopBar } from '../components/AdminTopBar';
import { useAuth } from '../context/AuthContext';
import { fetchClientById, updateClient } from '../services/clientService';

const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const PHONE_PATTERN = /^\d{10}$/;

export function AdminClientEditPage({
  clientId,
  initialClient = null,
  onNavigate,
  onShowToast,
  onUpdateSuccess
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
  const isAdmin = !auth || Boolean(isAuthenticated && user?.rol === 'ADMINISTRADOR');

  const [client, setClient] = useState(initialClient);
  const [loadingInitial, setLoadingInitial] = useState(!initialClient);

  const [nombre, setNombre] = useState(initialClient?.nombre || '');
  const [primerApellido, setPrimerApellido] = useState(initialClient?.primer_apellido || '');
  const [segundoApellido, setSegundoApellido] = useState(initialClient?.segundo_apellido || '');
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
          setError(err.message || 'No se pudo cargar la información del cliente.');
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
      setError('El teléfono debe tener exactamente 10 dígitos numéricos sin espacios ni guiones.');
      return;
    }

    if (password && (password.length < 8 || !/[a-zA-Z]/.test(password) || !/\d/.test(password))) {
      setError('Si cambias la contraseña, debe tener al menos 8 caracteres e incluir letras y números.');
      return;
    }

    const payload = {
      nombre: nombre.trim(),
      primer_apellido: primerApellido.trim(),
      segundo_apellido: segundoApellido.trim() || null,
      email: cleanEmail,
      telefono: cleanPhone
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
    <div className="admin-page-container">
      <AdminSidebar currentSection="clientes" onNavigate={handleNav} />

      <div className="admin-main-area">
        <AdminTopBar breadcrumb="Panel de gestión / Clientes / Editar" onNavigate={onNavigate} />

        <main className="admin-content" id="admin-edit-client-content">
          {/* Encabezado de página */}
          <section className="admin-page-header">
            <div className="admin-header-presentation">
              <h1 className="admin-page-title">Editar cliente</h1>
              <p className="admin-page-subtitle">
                Actualiza los datos de {clientDisplayName}. Los campos con * son obligatorios.
              </p>
            </div>

            <div className="admin-header-actions">
              <button
                type="button"
                className="admin-btn admin-btn-secondary"
                id="btn-back-to-clients"
                onClick={() => handleNav('/admin/clientes')}
              >
                <span>Volver a clientes</span>
              </button>
            </div>
          </section>

          {error && (
            <div className="admin-alert-error" role="alert">
              <span>{error}</span>
            </div>
          )}

          {loadingInitial ? (
            <div className="admin-form-panel">
              <p>Cargando datos del cliente...</p>
            </div>
          ) : (
            <form className="admin-client-form-grid" onSubmit={handleSubmit} noValidate>
              <div className="admin-form-column">
                {/* Panel 1: Datos personales */}
                <div className="admin-form-panel">
                  <h2 className="admin-panel-title">Datos personales</h2>

                  <div className="admin-form-group">
                    <label htmlFor="input-edit-client-nombre" className="admin-label">
                      Nombre *
                    </label>
                    <input
                      type="text"
                      id="input-edit-client-nombre"
                      className="admin-input"
                      value={nombre}
                      onChange={(e) => setNombre(e.target.value)}
                      maxLength={100}
                      required
                    />
                  </div>

                  <div className="admin-form-row">
                    <div className="admin-form-group flex-1">
                      <label htmlFor="input-edit-client-primer-apellido" className="admin-label">
                        Primer apellido *
                      </label>
                      <input
                        type="text"
                        id="input-edit-client-primer-apellido"
                        className="admin-input"
                        value={primerApellido}
                        onChange={(e) => setPrimerApellido(e.target.value)}
                        maxLength={50}
                        required
                      />
                    </div>

                    <div className="admin-form-group flex-1">
                      <label htmlFor="input-edit-client-segundo-apellido" className="admin-label">
                        Segundo apellido
                      </label>
                      <input
                        type="text"
                        id="input-edit-client-segundo-apellido"
                        className="admin-input"
                        placeholder="Sin registrar"
                        value={segundoApellido}
                        onChange={(e) => setSegundoApellido(e.target.value)}
                        maxLength={50}
                      />
                      <span className="admin-input-hint">
                        Opcional. Puedes completarlo después.
                      </span>
                    </div>
                  </div>
                </div>

                {/* Panel 2: Datos de contacto */}
                <div className="admin-form-panel">
                  <h2 className="admin-panel-title">Datos de contacto</h2>

                  <div className="admin-form-row">
                    <div className="admin-form-group flex-1">
                      <label htmlFor="input-edit-client-email" className="admin-label">
                        Email *
                      </label>
                      <input
                        type="email"
                        id="input-edit-client-email"
                        className="admin-input"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        maxLength={255}
                        required
                      />
                      <span className="admin-input-hint">
                        Debe ser válido y no estar registrado.
                      </span>
                    </div>

                    <div className="admin-form-group flex-1">
                      <label htmlFor="input-edit-client-telefono" className="admin-label">
                        Teléfono *
                      </label>
                      <input
                        type="tel"
                        id="input-edit-client-telefono"
                        className="admin-input"
                        value={telefono}
                        onChange={(e) => setTelefono(e.target.value)}
                        maxLength={10}
                        required
                      />
                      <span className="admin-input-hint">
                        10 dígitos, sin espacios ni guiones.
                      </span>
                    </div>
                  </div>
                </div>

                {/* Panel 3: Acceso a la cuenta */}
                <div className="admin-form-panel">
                  <h2 className="admin-panel-title">Acceso a la cuenta</h2>

                  <div className="admin-form-group">
                    <label htmlFor="input-edit-client-password" className="admin-label">
                      Nueva contraseña
                    </label>
                    <input
                      type="password"
                      id="input-edit-client-password"
                      className="admin-input"
                      placeholder="Dejar en blanco para conservar la actual"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                    <span className="admin-input-hint">
                      Solo se cambia si escribes una nueva contraseña.
                    </span>
                  </div>

                  <p className="admin-panel-footer-note">
                    La contraseña permanece oculta y nunca se muestra en el perfil del cliente.
                  </p>
                </div>

                {/* Acciones del formulario */}
                <div className="admin-form-actions-panel">
                  <span className="admin-actions-note">
                    Los pedidos e importes no se modifican.
                  </span>

                  <div className="admin-actions-buttons">
                    <button
                      type="button"
                      className="admin-btn admin-btn-secondary"
                      id="btn-cancel-edit-client"
                      onClick={() => handleNav('/admin/clientes')}
                      disabled={saving}
                    >
                      Cancelar
                    </button>

                    <button
                      type="submit"
                      className="admin-btn admin-btn-primary"
                      id="btn-submit-edit-client"
                      disabled={saving}
                    >
                      <span>{saving ? 'Guardando...' : 'Guardar cambios'}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Columna derecha: Ayuda para administrar cuentas */}
              <aside className="admin-client-guide-column" aria-label="Ayuda para administrar cuentas">
                <div className="admin-client-guide-highlight">
                  <h2 className="admin-panel-title">Una cuenta al día</h2>
                  <p className="admin-client-guide-text">
                    Modifica únicamente los datos que hayan cambiado. El historial de compras
                    seguirá asociado a la misma cuenta.
                  </p>
                  {clientCode && (
                    <p className="admin-client-guide-emphasis">
                      {clientCode} · {clientDisplayName}
                    </p>
                  )}
                </div>

                <div className="admin-form-panel">
                  <h2 className="admin-panel-title">Antes de guardar</h2>
                  <ol className="admin-client-checklist">
                    <li>Completa nombre y primer apellido.</li>
                    <li>Usa un email válido y único.</li>
                    <li>Revisa los 10 dígitos del teléfono.</li>
                    <li>Si cambias la contraseña, usa al menos 8 caracteres.</li>
                  </ol>
                </div>

                <div className="admin-client-privacy-note">
                  <h3 className="admin-client-privacy-title">La confianza también se cuida.</h3>
                  <p className="admin-client-privacy-text">
                    Usa estos datos solo para gestionar cuentas y pedidos.
                  </p>
                </div>
              </aside>
            </form>
          )}
        </main>

        <footer className="admin-footer">
          <span className="admin-footer-craft">
            Las Glorias de Azomalli · Gestión artesanal
          </span>
          <span className="admin-footer-currency">MXN</span>
        </footer>
      </div>
    </div>
  );
}
