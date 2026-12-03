import React, { useState, useEffect, useMemo } from 'react';
import { AdminSidebar } from '../components/AdminSidebar';
import { AdminTopBar } from '../components/AdminTopBar';
import { useAuth } from '../context/AuthContext';
import { fetchClients, deactivateClient, activateClient } from '../services/clientService';

const MONTHS_ES = [
  'ene', 'feb', 'mar', 'abr', 'may', 'jun',
  'jul', 'ago', 'sep', 'oct', 'nov', 'dic'
];

function formatDateEs(isoDate) {
  if (!isoDate) return null;
  const parts = String(isoDate).split('T')[0].split('-');
  if (parts.length !== 3) return isoDate;
  const year = parts[0];
  const monthIdx = parseInt(parts[1], 10) - 1;
  const day = parts[2].padStart(2, '0');
  const monthLabel = MONTHS_ES[monthIdx] || parts[1];
  return `${day} ${monthLabel} ${year}`;
}

function formatCurrency(val) {
  const num = Number(val);
  return isNaN(num) ? '$0.00' : `$${num.toFixed(2)}`;
}

function formatPhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length === 10) {
    return `${digits.slice(0, 2)} ${digits.slice(2, 6)} ${digits.slice(6)}`;
  }
  return phone || '';
}

function formatOrderStatus(estado) {
  const clean = String(estado || '').toUpperCase();
  if (clean === 'PENDIENTE') return { label: 'En preparación', className: 'status-in-progress' };
  if (clean === 'ENTREGADO') return { label: 'Entregado', className: 'status-delivered' };
  if (clean === 'CANCELADO') return { label: 'Cancelado', className: 'status-cancelled' };
  return { label: estado || 'Registrado', className: 'status-archived' };
}

export function AdminClientsPage({
  initialClients = null,
  initialBanner = null,
  initialSelectedClientId = null,
  onClearBanner,
  onNavigate,
  onShowToast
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

  const [clients, setClients] = useState(initialClients || []);
  const [loading, setLoading] = useState(!initialClients);
  const [error, setError] = useState(null);
  const [statusTab, setStatusTab] = useState('active'); // 'active' | 'inactive'
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState('all'); // 'all' | 'with_orders' | 'without_orders' | 'in_progress'
  const [selectedClientId, setSelectedClientId] = useState(() => {
    if (initialSelectedClientId !== null && initialSelectedClientId !== undefined) {
      return initialSelectedClientId;
    }
    if (Array.isArray(initialClients) && initialClients.length > 0) {
      const firstActive = initialClients.find((c) => c.activo !== false);
      return firstActive ? firstActive.cuenta_id : initialClients[0].cuenta_id;
    }
    return null;
  });
  const [banner, setBanner] = useState(initialBanner);
  const [clientToDeactivate, setClientToDeactivate] = useState(null);
  const [statusActionLoading, setStatusActionLoading] = useState(false);

  useEffect(() => {
    if (initialBanner) {
      setBanner(initialBanner);
    }
  }, [initialBanner]);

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

  const loadClients = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await fetchClients({ status: 'all' });
      const list = Array.isArray(data) ? data : [];
      setClients(list);

      if (initialSelectedClientId !== null && initialSelectedClientId !== undefined) {
        const target = list.find((c) => c.cuenta_id === initialSelectedClientId);
        if (target) {
          setSelectedClientId(target.cuenta_id);
          setStatusTab(target.activo === false ? 'inactive' : 'active');
          return;
        }
      }

      const activeList = list.filter((c) => c.activo !== false);
      setSelectedClientId((prev) => {
        if (prev !== null && list.some((c) => c.cuenta_id === prev)) return prev;
        return activeList[0]?.cuenta_id ?? list[0]?.cuenta_id ?? null;
      });
    } catch (err) {
      setError(err.message || 'Error al cargar la cartera de clientes.');
      setClients([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (auth && !isAdmin) return;
    if (initialClients) {
      setClients(initialClients);
      setLoading(false);
      return;
    }
    loadClients();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialClients, isAdmin]);

  const handleNav = (path) => {
    if (onNavigate) {
      onNavigate(path);
    } else {
      window.history.pushState({}, '', path);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  const handleDismissBanner = () => {
    setBanner(null);
    if (onClearBanner) onClearBanner();
  };

  const activeCount = useMemo(
    () => clients.filter((c) => c.activo !== false).length,
    [clients]
  );

  const inactiveCount = useMemo(
    () => clients.filter((c) => c.activo === false).length,
    [clients]
  );

  const withOrdersCount = useMemo(
    () => clients.filter((c) => (c.total_pedidos || 0) > 0).length,
    [clients]
  );

  const filteredClients = useMemo(() => {
    return clients.filter((c) => {
      const isClientActive = c.activo !== false;
      if (statusTab === 'active' && !isClientActive) return false;
      if (statusTab === 'inactive' && isClientActive) return false;

      if (filterType === 'with_orders' && !(c.total_pedidos > 0)) return false;
      if (filterType === 'without_orders' && c.total_pedidos > 0) return false;
      if (filterType === 'in_progress' && !(c.pedidos_en_curso > 0)) return false;

      if (searchTerm.trim()) {
        const term = searchTerm.trim().toLowerCase();
        const fullName = String(c.nombre_completo || '').toLowerCase();
        const email = String(c.email || '').toLowerCase();
        const phone = String(c.telefono || '').toLowerCase();
        const code = String(c.codigo_cliente || `CLI-${String(c.cuenta_id).padStart(3, '0')}`).toLowerCase();
        if (
          !fullName.includes(term) &&
          !email.includes(term) &&
          !phone.includes(term) &&
          !code.includes(term)
        ) {
          return false;
        }
      }

      return true;
    });
  }, [clients, statusTab, searchTerm, filterType]);

  const selectedClient = useMemo(() => {
    if (selectedClientId === null || selectedClientId === undefined) return null;
    return clients.find((c) => c.cuenta_id === selectedClientId) || null;
  }, [clients, selectedClientId]);

  const handleConfirmDeactivate = async () => {
    if (!clientToDeactivate) return;
    try {
      setStatusActionLoading(true);
      setError(null);
      const updated = await deactivateClient(clientToDeactivate.cuenta_id);
      const clientName = clientToDeactivate.nombre_completo || clientToDeactivate.email;

      setClients((prev) =>
        prev.map((c) =>
          c.cuenta_id === clientToDeactivate.cuenta_id
            ? { ...c, ...(updated || {}), activo: false }
            : c
        )
      );
      setSelectedClientId(null);
      setClientToDeactivate(null);

      setBanner({
        type: 'deactivated',
        title: 'Cliente desactivado correctamente',
        detail: `La cuenta de ${clientName} se desactivó. Sus pedidos se conservan y puedes reactivarla cuando quieras.`
      });

      if (onShowToast) {
        onShowToast('Cliente desactivado correctamente');
      }
    } catch (err) {
      setError(err.message || 'Error al desactivar el cliente.');
      setClientToDeactivate(null);
    } finally {
      setStatusActionLoading(false);
    }
  };

  const handleActivateClient = async (client) => {
    if (!client) return;
    try {
      setStatusActionLoading(true);
      setError(null);
      const updated = await activateClient(client.cuenta_id);
      const clientName = client.nombre_completo || client.email;

      setClients((prev) =>
        prev.map((c) =>
          c.cuenta_id === client.cuenta_id
            ? { ...c, ...(updated || {}), activo: true }
            : c
        )
      );
      setStatusTab('active');
      setSelectedClientId(client.cuenta_id);

      setBanner({
        type: 'activated',
        title: 'Cliente activado correctamente',
        detail: `La cuenta de ${clientName} fue reactivada y vuelve a estar disponible.`
      });

      if (onShowToast) {
        onShowToast('Cliente activado correctamente');
      }
    } catch (err) {
      setError(err.message || 'Error al activar el cliente.');
    } finally {
      setStatusActionLoading(false);
    }
  };

  if (auth && !isAuthLoading && !isAdmin) {
    return null;
  }

  const clientCountLabel = `${filteredClients.length} ${
    filteredClients.length === 1
      ? statusTab === 'active'
        ? 'cliente activo'
        : 'cliente desactivado'
      : statusTab === 'active'
      ? 'clientes activos'
      : 'clientes desactivados'
  } · Importes sin pedidos cancelados`;

  const pendingOrderForModal = clientToDeactivate?.pedidos?.find(
    (p) => String(p.estado || '').toUpperCase() === 'PENDIENTE'
  );

  const selectedIsActive = selectedClient ? selectedClient.activo !== false : true;

  return (
    <div className="admin-page-container">
      <AdminSidebar currentSection="clientes" onNavigate={handleNav} />

      <div className="admin-main-area">
        <AdminTopBar breadcrumb="Panel de gestión / Clientes" />

        <main className="admin-content" id="admin-clients-content">
          {/* Encabezado de página */}
          <section className="admin-page-header">
            <div className="admin-header-presentation">
              <h1 className="admin-page-title">Nuestros clientes</h1>
              <p className="admin-page-subtitle">
                Consulta, agrega y administra las cuentas y los pedidos de cada cliente.
              </p>
            </div>

            <div className="admin-header-actions">
              <button
                type="button"
                className="admin-btn admin-btn-primary"
                id="btn-add-client"
                onClick={() => handleNav('/admin/clientes/nuevo')}
              >
                <span>Agregar cliente</span>
              </button>
            </div>
          </section>

          {/* Resumen Bento de cartera */}
          <section className="admin-metrics-grid" aria-label="Resumen de clientes">
            <div className="admin-metric-card" id="metric-active-clients">
              <div className="admin-metric-indicator">
                <span className="admin-metric-number">{activeCount}</span>
                <span className="admin-metric-label">Cuentas activas</span>
              </div>
              <p className="admin-metric-hint">Disponibles para realizar encargos</p>
            </div>

            <div className="admin-metric-card" id="metric-inactive-clients">
              <div className="admin-metric-indicator">
                <span className="admin-metric-number">{inactiveCount}</span>
                <span className="admin-metric-label">Cuentas desactivadas</span>
              </div>
              <p className="admin-metric-hint">Historial preservado en el sistema</p>
            </div>

            <div className="admin-metric-card" id="metric-clients-with-orders">
              <div className="admin-metric-indicator">
                <span className="admin-metric-number">{withOrdersCount}</span>
                <span className="admin-metric-label">Con compras</span>
              </div>
              <p className="admin-metric-hint">Clientes con al menos un pedido</p>
            </div>
          </section>

          {/* Confirmación de éxito (agregado, actualizado, desactivado o activado) */}
          {banner && (
            <section
              className="admin-success-banner"
              id="clients-success-banner"
              role="status"
              aria-live="polite"
            >
              <div className="admin-success-banner-content">
                <strong className="admin-success-banner-title">{banner.title}</strong>
                {banner.detail && (
                  <p className="admin-success-banner-detail">{banner.detail}</p>
                )}
              </div>
              <button
                type="button"
                className="admin-success-banner-close"
                aria-label="Cerrar aviso"
                onClick={handleDismissBanner}
              >
                ×
              </button>
            </section>
          )}

          {error && (
            <div className="admin-alert-error" role="alert">
              <span>{error}</span>
            </div>
          )}

          {/* Herramientas de clientes: pestañas Activos/Desactivados + buscador + filtro */}
          <section className="admin-clients-toolbar" aria-label="Herramientas de clientes">
            <div className="admin-status-tabs" role="tablist" aria-label="Estado de cuentas">
              <button
                type="button"
                role="tab"
                id="tab-clients-active"
                aria-selected={statusTab === 'active'}
                className={`admin-tab-btn ${statusTab === 'active' ? 'is-active' : ''}`}
                onClick={() => {
                  setStatusTab('active');
                  setSelectedClientId(null);
                }}
              >
                Activos ({activeCount})
              </button>

              <button
                type="button"
                role="tab"
                id="tab-clients-inactive"
                aria-selected={statusTab === 'inactive'}
                className={`admin-tab-btn ${statusTab === 'inactive' ? 'is-active' : ''}`}
                onClick={() => {
                  setStatusTab('inactive');
                  setSelectedClientId(null);
                }}
              >
                Desactivados ({inactiveCount})
              </button>
            </div>

            <div className="admin-filters-controls">
              <div className="admin-search-wrapper admin-clients-search">
                <svg
                  className="admin-search-icon"
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <circle cx="11" cy="11" r="8" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
                <input
                  type="text"
                  className="admin-search-input"
                  id="input-search-client"
                  placeholder="Buscar por nombre o correo"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
                {searchTerm && (
                  <button
                    type="button"
                    className="admin-search-clear"
                    onClick={() => setSearchTerm('')}
                    title="Limpiar búsqueda"
                  >
                    ×
                  </button>
                )}
              </div>

              <div className="admin-select-wrapper">
                <select
                  className="admin-select"
                  id="select-client-filter"
                  value={filterType}
                  onChange={(e) => setFilterType(e.target.value)}
                  aria-label="Filtrar clientes"
                >
                  <option value="all">Todos los clientes</option>
                  <option value="with_orders">Con pedidos</option>
                  <option value="without_orders">Sin pedidos</option>
                  <option value="in_progress">Con pedidos en curso</option>
                </select>
                <svg
                  className="admin-select-chevron"
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </div>
            </div>
          </section>

          {/* Directorio y perfil */}
          <section className="admin-clients-layout">
            {/* Columna izquierda: Lista de clientes + tarjeta de confianza */}
            <div className="admin-clients-list-col">
              <div className="admin-table-panel">
                <div className="admin-table-container">
                  <table className="admin-table admin-clients-table" id="admin-clients-table">
                    <thead>
                      <tr>
                        <th scope="col" className="col-client">CLIENTE</th>
                        <th scope="col" className="col-orders">PEDIDOS</th>
                        <th scope="col" className="col-amount">IMPORTE</th>
                        <th scope="col" className="col-last-order">ÚLTIMO PEDIDO</th>
                        <th scope="col" className="col-chevron" aria-label="Ver perfil" />
                      </tr>
                    </thead>
                    <tbody>
                      {loading ? (
                        <tr>
                          <td colSpan="5" className="admin-table-state">
                            <p>Cargando cartera de clientes...</p>
                          </td>
                        </tr>
                      ) : filteredClients.length === 0 ? (
                        <tr>
                          <td colSpan="5" className="admin-table-state">
                            <p>
                              {searchTerm || filterType !== 'all'
                                ? 'No se encontraron clientes con los filtros seleccionados.'
                                : statusTab === 'inactive'
                                ? 'No hay cuentas desactivadas.'
                                : 'Aún no hay clientes activos en el directorio.'}
                            </p>
                          </td>
                        </tr>
                      ) : (
                        filteredClients.map((client) => {
                          const isSelected = selectedClient?.cuenta_id === client.cuenta_id;
                          const isInactive = client.activo === false;
                          return (
                            <tr
                              key={client.cuenta_id}
                              id={`client-row-${client.cuenta_id}`}
                              className={`admin-client-row ${isSelected ? 'is-selected' : ''} ${
                                isInactive ? 'is-archived' : ''
                              }`}
                              onClick={() => setSelectedClientId(client.cuenta_id)}
                            >
                              <td className="col-client">
                                <div className="admin-client-identity">
                                  <strong className="admin-client-name">
                                    {client.nombre_completo}
                                  </strong>
                                  <span className="admin-client-email">{client.email}</span>
                                  {isInactive && (
                                    <span className="admin-status-pill status-archived admin-client-status-tag">
                                      Desactivada
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="col-orders">
                                <span className="admin-client-orders-count">
                                  {client.total_pedidos ?? 0}
                                </span>
                              </td>
                              <td className="col-amount">
                                <span className="admin-client-amount">
                                  {formatCurrency(client.importe_total)}
                                </span>
                              </td>
                              <td className="col-last-order">
                                <span className="admin-client-last-order">
                                  {client.ultimo_pedido
                                    ? formatDateEs(client.ultimo_pedido)
                                    : 'Sin pedidos'}
                                </span>
                              </td>
                              <td className="col-chevron">
                                <svg
                                  width="16"
                                  height="16"
                                  viewBox="0 0 24 24"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="2"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  aria-hidden="true"
                                >
                                  <polyline points="9 18 15 12 9 6" />
                                </svg>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="admin-table-footer">
                  <span className="admin-results-count" id="clients-results-count">
                    {clientCountLabel}
                  </span>
                  <span className="admin-results-pagination">Página 1 de 1</span>
                </div>
              </div>

              {/* Aviso de uso responsable de datos */}
              <div className="admin-privacy-card">
                <div className="admin-privacy-icon" aria-hidden="true">
                  <svg
                    width="24"
                    height="24"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10" />
                    <path d="m9 12 2 2 4-4" />
                  </svg>
                </div>
                <div className="admin-privacy-body">
                  <h3 className="admin-privacy-title">La confianza también se cuida.</h3>
                  <p className="admin-privacy-text">
                    Usa los datos únicamente para gestionar cuentas y pedidos.
                  </p>
                </div>
              </div>
            </div>

            {/* Columna derecha: Perfil y acciones del cliente */}
            <aside
              className="admin-client-profile-panel"
              id="client-profile-panel"
              aria-label="Perfil y acciones del cliente"
            >
              {selectedClient ? (
                <>
                  <div className="admin-client-profile-header">
                    <div className="admin-client-avatar" aria-hidden="true">
                      <span>
                        {(selectedClient.nombre || selectedClient.email || 'C')
                          .charAt(0)
                          .toUpperCase()}
                      </span>
                    </div>
                    <div className="admin-client-profile-identity">
                      <h2 className="admin-client-profile-name" id="profile-client-name">
                        {selectedClient.nombre_completo}
                      </h2>
                      <p className="admin-client-profile-email" id="profile-client-email">
                        {selectedClient.email}
                      </p>
                      {selectedClient.telefono && (
                        <p className="admin-client-profile-phone" id="profile-client-phone">
                          Tel. {formatPhone(selectedClient.telefono)}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="admin-client-meta-row">
                    <p className="admin-client-profile-meta" id="profile-client-meta">
                      {selectedClient.fecha_registro
                        ? `Cuenta creada el ${formatDateEs(selectedClient.fecha_registro)} · `
                        : ''}
                      {selectedClient.codigo_cliente ||
                        `CLI-${String(selectedClient.cuenta_id).padStart(3, '0')}`}
                    </p>
                    <span
                      className={`admin-status-pill ${
                        selectedIsActive ? 'status-active' : 'status-archived'
                      }`}
                      id="profile-client-status"
                    >
                      {selectedIsActive ? 'Activa' : 'Desactivada'}
                    </span>
                  </div>

                  <div className="admin-client-profile-actions">
                    {selectedIsActive ? (
                      <>
                        <button
                          type="button"
                          className="admin-btn admin-btn-primary admin-client-action-btn"
                          id="btn-edit-client"
                          onClick={() =>
                            handleNav(`/admin/clientes/editar/${selectedClient.cuenta_id}`)
                          }
                        >
                          Editar datos
                        </button>
                        <button
                          type="button"
                          className="admin-btn admin-btn-secondary admin-client-action-btn"
                          id="btn-deactivate-client"
                          disabled={statusActionLoading}
                          onClick={() => setClientToDeactivate(selectedClient)}
                        >
                          Desactivar
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="admin-btn admin-btn-primary admin-client-action-btn"
                          id="btn-activate-client"
                          disabled={statusActionLoading}
                          onClick={() => handleActivateClient(selectedClient)}
                        >
                          {statusActionLoading ? 'Activando...' : 'Activar'}
                        </button>
                        <button
                          type="button"
                          className="admin-btn admin-btn-secondary admin-client-action-btn"
                          id="btn-edit-client"
                          onClick={() =>
                            handleNav(`/admin/clientes/editar/${selectedClient.cuenta_id}`)
                          }
                        >
                          Editar datos
                        </button>
                      </>
                    )}
                  </div>

                  <hr className="admin-profile-divider" />

                  {/* Resumen de compras */}
                  <div className="admin-client-metrics-row">
                    <div className="admin-client-metric">
                      <span className="admin-client-metric-value" id="profile-orders-count">
                        {selectedClient.total_pedidos ?? 0}
                      </span>
                      <span className="admin-client-metric-label">Pedidos realizados</span>
                    </div>
                    <div className="admin-client-metric">
                      <span className="admin-client-metric-value" id="profile-total-amount">
                        {formatCurrency(selectedClient.importe_total)}
                      </span>
                      <span className="admin-client-metric-label">Importe total MXN</span>
                    </div>
                  </div>

                  {selectedClient.pedidos_en_curso > 0 && (
                    <div className="admin-client-in-progress-badge">
                      {selectedClient.pedidos_en_curso}{' '}
                      {selectedClient.pedidos_en_curso === 1
                        ? 'pedido en curso'
                        : 'pedidos en curso'}
                    </div>
                  )}

                  <hr className="admin-profile-divider" />

                  {/* Lista de pedidos del cliente o estado vacío */}
                  {selectedClient.pedidos && selectedClient.pedidos.length > 0 ? (
                    <div className="admin-client-orders-section">
                      <h3 className="admin-client-orders-title">
                        Pedidos de {selectedClient.nombre || selectedClient.nombre_completo}
                      </h3>

                      <div className="admin-client-orders-list">
                        {selectedClient.pedidos.slice(0, 5).map((order) => {
                          const statusInfo = formatOrderStatus(order.estado);
                          return (
                            <button
                              key={order.pedido_id}
                              type="button"
                              className="admin-client-order-card"
                              onClick={() => handleNav(`/pedidos/${order.pedido_id}`)}
                            >
                              <div className="admin-client-order-top">
                                <span className="admin-client-order-code">
                                  {order.codigo_pedido ||
                                    `AG-${String(order.pedido_id).padStart(4, '0')}`}
                                </span>
                                <strong className="admin-client-order-amount">
                                  {formatCurrency(order.monto_total)}
                                </strong>
                              </div>
                              <div className="admin-client-order-bottom">
                                <span
                                  className={`admin-client-order-pill ${statusInfo.className}`}
                                >
                                  {statusInfo.label}
                                </span>
                                <span className="admin-client-order-date">
                                  {formatDateEs(order.fecha_pedido || order.fecha_entrega)}
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>

                      <button
                        type="button"
                        className="admin-btn admin-btn-secondary admin-client-history-btn"
                        id="btn-view-order-history"
                        onClick={() => handleNav('/pedidos')}
                      >
                        <span>Ver historial de pedidos</span>
                        <svg
                          width="16"
                          height="16"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <line x1="7" y1="17" x2="17" y2="7" />
                          <polyline points="7 7 17 7 17 17" />
                        </svg>
                      </button>
                    </div>
                  ) : (
                    <div className="admin-client-empty-orders" id="profile-no-orders-box">
                      <p className="admin-client-empty-summary">0 pedidos · $0.00 MXN</p>
                      <h3 className="admin-client-empty-title">Aún no tiene pedidos</h3>
                      <p className="admin-client-empty-text">
                        Cuando realice su primera compra, podrás consultar sus pedidos aquí.
                      </p>
                    </div>
                  )}
                </>
              ) : (
                <div className="admin-client-no-selection" id="profile-empty-selection">
                  <h2 className="admin-client-no-selection-title">Selecciona un cliente</h2>
                  <p className="admin-client-no-selection-text">
                    Elige una cuenta del directorio para consultar sus datos y gestionar su perfil.
                  </p>
                  <div className="admin-client-preserved-box">
                    <h3 className="admin-client-preserved-title">
                      Los pedidos siguen disponibles
                    </h3>
                    <p className="admin-client-preserved-text">
                      Desactivar una cuenta suspende su acceso sin cancelar ni borrar sus pedidos.
                      Puedes reactivarla en cualquier momento desde la pestaña Desactivados.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="admin-btn admin-btn-secondary"
                    id="btn-go-to-orders-history"
                    onClick={() => handleNav('/pedidos')}
                  >
                    Ir a pedidos e historial
                  </button>
                </div>
              )}
            </aside>
          </section>
        </main>

        <footer className="admin-footer">
          <span className="admin-footer-craft">
            Las Glorias de Azomalli · Gestión artesanal
          </span>
          <span className="admin-footer-currency">MXN</span>
        </footer>
      </div>

      {/* Modal de confirmación de desactivación */}
      {clientToDeactivate && (
        <div
          className="admin-modal-backdrop"
          id="deactivate-client-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="deactivate-client-modal-title"
        >
          <div className="admin-modal-card" id="deactivate-client-modal">
            <span className="admin-modal-eyebrow">DESACTIVAR CUENTA</span>
            <h2 className="admin-modal-title" id="deactivate-client-modal-title">
              ¿Desactivar a {clientToDeactivate.nombre_completo}?
            </h2>
            <p className="admin-modal-desc">
              El cliente perderá el acceso a su cuenta y pasará a la pestaña de cuentas
              desactivadas. Podrás volver a activarla cuando lo necesites.
            </p>

            <div className="admin-modal-summary-box">
              <strong className="admin-modal-summary-name">
                {clientToDeactivate.nombre_completo} ·{' '}
                {clientToDeactivate.codigo_cliente ||
                  `CLI-${String(clientToDeactivate.cuenta_id).padStart(3, '0')}`}
              </strong>
              <span className="admin-modal-summary-email">{clientToDeactivate.email}</span>
            </div>

            {clientToDeactivate.total_pedidos > 0 && (
              <div className="admin-modal-orders-notice">
                <strong className="admin-modal-orders-heading">
                  {clientToDeactivate.total_pedidos === 1
                    ? 'Su pedido se conservará intacto.'
                    : `Sus ${clientToDeactivate.total_pedidos} pedidos se conservarán intactos.`}
                </strong>
                <p className="admin-modal-orders-text">
                  {pendingOrderForModal
                    ? `El pedido ${pendingOrderForModal.codigo_pedido} seguirá en preparación y podrás gestionarlo desde Pedidos e historial.`
                    : 'Podrás seguir consultando su historial desde Pedidos e historial.'}
                </p>
              </div>
            )}

            <div className="admin-modal-actions">
              <button
                type="button"
                className="admin-btn admin-btn-secondary admin-modal-btn"
                id="btn-cancel-deactivate-client"
                disabled={statusActionLoading}
                onClick={() => setClientToDeactivate(null)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="admin-btn admin-btn-primary admin-modal-btn"
                id="btn-confirm-deactivate-client"
                disabled={statusActionLoading}
                onClick={handleConfirmDeactivate}
              >
                {statusActionLoading ? 'Desactivando...' : 'Sí, desactivar cliente'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
