import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Search,
  X,
  ChevronDown,
  ChevronRight,
  ShieldCheck,
  ArrowUpRight,
  UserPlus,
} from 'lucide-react';
import { AdminSidebar } from '../components/AdminSidebar';
import { AdminTopBar } from '../components/AdminTopBar';
import { useAuth } from '../context/AuthContext';
import { useAccessibleDialog } from '../hooks/useAccessibleDialog';
import {
  fetchClients,
  deactivateClient,
  activateClient,
} from '../services/clientService';
import {
  modalOverlayVariants,
  modalContentVariants,
  getAccessibleVariants,
} from '../utils/motionPresets';
import styles from './AdminShared.module.css';

const MONTHS_ES = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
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
  if (clean === 'PENDIENTE') {
    return { label: 'En preparación', pillClass: styles.pillWarning };
  }
  if (clean === 'LISTO_PARA_RECOGER') {
    return { label: 'Listo para recoger', pillClass: styles.pillInfo };
  }
  if (clean === 'ENTREGADO') {
    return { label: 'Entregado', pillClass: styles.pillSuccess };
  }
  if (clean === 'CANCELADO') {
    return { label: 'Cancelado', pillClass: styles.pillDanger };
  }
  return { label: estado || 'Registrado', pillClass: styles.pillNeutral };
}

export function AdminClientsPage({
  initialClients = null,
  initialBanner = null,
  initialSelectedClientId = null,
  onClearBanner,
  onNavigate,
  onShowToast,
}) {
  const shouldReduceMotion = useReducedMotion();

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

  const [clients, setClients] = useState(initialClients || []);
  const [loading, setLoading] = useState(!initialClients);
  const [error, setError] = useState(null);
  const [statusTab, setStatusTab] = useState('active');
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState('all');
  const [selectedClientId, setSelectedClientId] = useState(() => {
    if (
      initialSelectedClientId !== null &&
      initialSelectedClientId !== undefined
    ) {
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

  const handleCloseDeactivateModal = useCallback(() => {
    setClientToDeactivate(null);
  }, []);

  const deactivateDialogRef = useAccessibleDialog(
    Boolean(clientToDeactivate),
    handleCloseDeactivateModal
  );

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

      if (
        initialSelectedClientId !== null &&
        initialSelectedClientId !== undefined
      ) {
        const target = list.find(
          (c) => c.cuenta_id === initialSelectedClientId
        );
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

  const filteredClients = useMemo(() => {
    return clients.filter((c) => {
      const isClientActive = c.activo !== false;
      if (statusTab === 'active' && !isClientActive) return false;
      if (statusTab === 'inactive' && isClientActive) return false;

      if (filterType === 'with_orders' && !(c.total_pedidos > 0)) return false;
      if (filterType === 'without_orders' && c.total_pedidos > 0) return false;
      if (filterType === 'in_progress' && !(c.pedidos_en_curso > 0))
        return false;

      if (searchTerm.trim()) {
        const term = searchTerm.trim().toLowerCase();
        const fullName = String(c.nombre_completo || '').toLowerCase();
        const email = String(c.email || '').toLowerCase();
        const phone = String(c.telefono || '').toLowerCase();
        const code = String(
          c.codigo_cliente || `CLI-${String(c.cuenta_id).padStart(3, '0')}`
        ).toLowerCase();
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
      const clientName =
        clientToDeactivate.nombre_completo || clientToDeactivate.email;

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
        detail: `La cuenta de ${clientName} se desactivó. Sus pedidos se conservan y puedes reactivarla cuando quieras.`,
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
        detail: `La cuenta de ${clientName} fue reactivada y vuelve a estar disponible.`,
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

  const pendingOrderForModal = clientToDeactivate?.pedidos?.find((p) =>
    ['PENDIENTE', 'LISTO_PARA_RECOGER'].includes(
      String(p.estado || '').toUpperCase()
    )
  );

  const selectedIsActive = selectedClient
    ? selectedClient.activo !== false
    : true;

  const overlayMotion = getAccessibleVariants(
    modalOverlayVariants,
    shouldReduceMotion
  );
  const contentMotion = getAccessibleVariants(
    modalContentVariants,
    shouldReduceMotion
  );

  return (
    <div className={styles.shell}>
      <AdminSidebar currentSection="clientes" onNavigate={handleNav} />

      <div className={styles.mainArea}>
        <AdminTopBar
          breadcrumb="Panel de gestión / Clientes"
          onNavigate={onNavigate}
        />

        <main
          className={styles.content}
          id="main-content"
          tabIndex={-1}
          data-section="admin-clients-content"
        >
          <section className={styles.pageHeader}>
            <div className={styles.headerPresentation}>
              <h1 className={styles.pageTitle}>Nuestros clientes</h1>
              <p className={styles.pageSubtitle}>
                Consulta, agrega y administra las cuentas y los pedidos de cada
                cliente.
              </p>
            </div>

            <div className={styles.headerActions}>
              <button
                type="button"
                className={`${styles.btn} ${styles.btnPrimary}`}
                id="btn-add-client"
                onClick={() => handleNav('/admin/clientes/nuevo')}
              >
                <UserPlus size={16} strokeWidth={2} aria-hidden="true" />
                <span>Agregar cliente</span>
              </button>
            </div>
          </section>

          {banner && (
            <section
              className={styles.successBanner}
              id="clients-success-banner"
              role="status"
              aria-live="polite"
            >
              <div className={styles.bannerContent}>
                <strong className={styles.bannerTitle}>{banner.title}</strong>
                {banner.detail && (
                  <p className={styles.bannerDetail}>{banner.detail}</p>
                )}
              </div>
              <button
                type="button"
                className={styles.bannerClose}
                aria-label="Cerrar aviso"
                onClick={handleDismissBanner}
              >
                <X size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            </section>
          )}

          {error && (
            <div className={styles.errorBanner} role="alert">
              <span>{error}</span>
            </div>
          )}

          <section
            className={styles.toolbar}
            aria-label="Herramientas de clientes"
          >
            <div
              className={styles.tabs}
              role="tablist"
              aria-label="Estado de cuentas"
            >
              <button
                type="button"
                role="tab"
                id="tab-clients-active"
                aria-selected={statusTab === 'active'}
                className={`${styles.tabBtn} ${statusTab === 'active' ? styles.tabBtnActive : ''}`}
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
                className={`${styles.tabBtn} ${statusTab === 'inactive' ? styles.tabBtnActive : ''}`}
                onClick={() => {
                  setStatusTab('inactive');
                  setSelectedClientId(null);
                }}
              >
                Desactivados ({inactiveCount})
              </button>
            </div>

            <div className={styles.filtersControls}>
              <div className={styles.searchWrap}>
                <label htmlFor="input-search-client" className="az-sr-only">
                  Buscar cliente por nombre o correo
                </label>
                <Search
                  size={16}
                  strokeWidth={1.85}
                  className={styles.searchIcon}
                  aria-hidden="true"
                />
                <input
                  type="text"
                  className={styles.searchInput}
                  id="input-search-client"
                  placeholder="Buscar por nombre o correo"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
                {searchTerm && (
                  <button
                    type="button"
                    className={styles.searchClear}
                    onClick={() => setSearchTerm('')}
                    aria-label="Limpiar búsqueda"
                    title="Limpiar búsqueda"
                  >
                    <X size={13} strokeWidth={2} aria-hidden="true" />
                  </button>
                )}
              </div>

              <div className={styles.selectWrap}>
                <label htmlFor="select-client-filter" className="az-sr-only">
                  Filtrar clientes
                </label>
                <select
                  className={styles.selectControl}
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
                <ChevronDown
                  size={15}
                  strokeWidth={2}
                  className={styles.selectChevron}
                  aria-hidden="true"
                />
              </div>
            </div>
          </section>

          <section className={styles.twoColLayout}>
            <div className={styles.columnStack}>
              <div className={styles.tablePanel}>
                <div className={styles.tableScroll}>
                  <table
                    className={styles.table}
                    id="admin-clients-table"
                    aria-label="Directorio administrativo de clientes"
                  >
                    <thead>
                      <tr>
                        <th scope="col">CLIENTE</th>
                        <th scope="col">PEDIDOS</th>
                        <th scope="col">IMPORTE</th>
                        <th scope="col">ÚLTIMO PEDIDO</th>
                        <th scope="col" aria-label="Ver perfil" />
                      </tr>
                    </thead>
                    <tbody>
                      {loading ? (
                        <tr>
                          <td colSpan="5" className={styles.tableStateCell}>
                            <p>Cargando cartera de clientes...</p>
                          </td>
                        </tr>
                      ) : filteredClients.length === 0 ? (
                        <tr>
                          <td colSpan="5" className={styles.tableStateCell}>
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
                          const isSelected =
                            selectedClient?.cuenta_id === client.cuenta_id;
                          const isInactive = client.activo === false;
                          return (
                            <tr
                              key={client.cuenta_id}
                              id={`client-row-${client.cuenta_id}`}
                              tabIndex={0}
                              aria-selected={isSelected}
                              className={`${styles.rowClickable} ${isSelected ? styles.rowSelected : ''} ${isInactive ? styles.rowArchived : ''}`}
                              onClick={() =>
                                setSelectedClientId(client.cuenta_id)
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  setSelectedClientId(client.cuenta_id);
                                }
                              }}
                            >
                              <td>
                                <div className={styles.stackCell}>
                                  <strong>{client.nombre_completo}</strong>
                                  <span className={styles.mutedText}>
                                    {client.email}
                                  </span>
                                  {isInactive && (
                                    <span
                                      className={`${styles.pill} ${styles.pillNeutral}`}
                                      style={{
                                        alignSelf: 'flex-start',
                                        marginTop: 2,
                                      }}
                                    >
                                      Desactivada
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className={styles.amountText}>
                                {client.total_pedidos ?? 0}
                              </td>
                              <td className={styles.amountText}>
                                {formatCurrency(client.importe_total)}
                              </td>
                              <td className={styles.mutedText}>
                                {client.ultimo_pedido
                                  ? formatDateEs(client.ultimo_pedido)
                                  : 'Sin pedidos'}
                              </td>
                              <td>
                                <ChevronRight
                                  size={16}
                                  strokeWidth={2}
                                  aria-hidden="true"
                                />
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                <div className={styles.tableFooter}>
                  <span id="clients-results-count">{clientCountLabel}</span>
                  <span>Página 1 de 1</span>
                </div>
              </div>

              <div className={styles.guideCard}>
                <div className={styles.guideIcon} aria-hidden="true">
                  <ShieldCheck size={20} strokeWidth={1.85} aria-hidden="true" />
                </div>
                <div>
                  <h2 className={styles.guideTitle}>
                    La confianza también se cuida.
                  </h2>
                  <p className={styles.guideText}>
                    Usa los datos únicamente para gestionar cuentas y pedidos.
                  </p>
                </div>
              </div>
            </div>

            <aside
              className={styles.card}
              id="client-profile-panel"
              aria-label="Perfil y acciones del cliente"
            >
              {selectedClient ? (
                <>
                  <div className={styles.profileHeader}>
                    <div className={styles.profileAvatar} aria-hidden="true">
                      <span>
                        {(selectedClient.nombre || selectedClient.email || 'C')
                          .charAt(0)
                          .toUpperCase()}
                      </span>
                    </div>
                    <div className={styles.stackCell}>
                      <h2
                        className={styles.profileName}
                        id="profile-client-name"
                      >
                        {selectedClient.nombre_completo}
                      </h2>
                      <p
                        className={styles.mutedText}
                        id="profile-client-email"
                      >
                        {selectedClient.email}
                      </p>
                      {selectedClient.telefono && (
                        <p
                          className={styles.mutedText}
                          id="profile-client-phone"
                        >
                          Tel. {formatPhone(selectedClient.telefono)}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className={styles.profileMetaRow}>
                    <p className={styles.mutedText} id="profile-client-meta">
                      {selectedClient.fecha_registro
                        ? `Cuenta creada el ${formatDateEs(selectedClient.fecha_registro)} · `
                        : ''}
                      {selectedClient.codigo_cliente ||
                        `CLI-${String(selectedClient.cuenta_id).padStart(3, '0')}`}
                    </p>
                    <span
                      className={`${styles.pill} ${selectedIsActive ? styles.pillSuccess : styles.pillNeutral}`}
                      id="profile-client-status"
                    >
                      {selectedIsActive ? 'Activa' : 'Desactivada'}
                    </span>
                  </div>

                  <div className={styles.profileActions}>
                    {selectedIsActive ? (
                      <>
                        <button
                          type="button"
                          className={`${styles.btn} ${styles.btnPrimary} ${styles.btnCompact}`}
                          id="btn-edit-client"
                          onClick={() =>
                            handleNav(
                              `/admin/clientes/editar/${selectedClient.cuenta_id}`
                            )
                          }
                        >
                          Editar datos
                        </button>
                        <button
                          type="button"
                          className={`${styles.btn} ${styles.btnSecondary} ${styles.btnCompact}`}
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
                          className={`${styles.btn} ${styles.btnPrimary} ${styles.btnCompact}`}
                          id="btn-activate-client"
                          disabled={statusActionLoading}
                          onClick={() => handleActivateClient(selectedClient)}
                        >
                          {statusActionLoading ? 'Activando...' : 'Activar'}
                        </button>
                        <button
                          type="button"
                          className={`${styles.btn} ${styles.btnSecondary} ${styles.btnCompact}`}
                          id="btn-edit-client"
                          onClick={() =>
                            handleNav(
                              `/admin/clientes/editar/${selectedClient.cuenta_id}`
                            )
                          }
                        >
                          Editar datos
                        </button>
                      </>
                    )}
                  </div>

                  <hr className={styles.divider} />

                  <div className={styles.profileMetrics}>
                    <div className={styles.profileMetricBox}>
                      <span
                        className={styles.profileMetricVal}
                        id="profile-orders-count"
                      >
                        {selectedClient.total_pedidos ?? 0}
                      </span>
                      <span className={styles.mutedText}>
                        Pedidos realizados
                      </span>
                    </div>
                    <div className={styles.profileMetricBox}>
                      <span
                        className={styles.profileMetricVal}
                        id="profile-total-amount"
                      >
                        {formatCurrency(selectedClient.importe_total)}
                      </span>
                      <span className={styles.mutedText}>
                        Importe total MXN
                      </span>
                    </div>
                  </div>

                  {selectedClient.pedidos_en_curso > 0 && (
                    <span
                      className={`${styles.pill} ${styles.pillWarning}`}
                      style={{ alignSelf: 'flex-start' }}
                    >
                      {selectedClient.pedidos_en_curso}{' '}
                      {selectedClient.pedidos_en_curso === 1
                        ? 'pedido en curso'
                        : 'pedidos en curso'}
                    </span>
                  )}

                  <hr className={styles.divider} />

                  {selectedClient.pedidos &&
                  selectedClient.pedidos.length > 0 ? (
                    <div className={styles.columnStack} style={{ gap: 12 }}>
                      <h3 className={styles.cardTitle}>
                        Pedidos de{' '}
                        {selectedClient.nombre ||
                          selectedClient.nombre_completo}
                      </h3>

                      <div className={styles.columnStack} style={{ gap: 8 }}>
                        {selectedClient.pedidos.slice(0, 5).map((order) => {
                          const statusInfo = formatOrderStatus(order.estado);
                          return (
                            <button
                              key={order.pedido_id}
                              type="button"
                              className={styles.clientOrderCard}
                              onClick={() =>
                                handleNav(`/admin/pedidos/${order.pedido_id}`)
                              }
                            >
                              <div className={styles.clientOrderRow}>
                                <span className={styles.codeText}>
                                  {order.codigo_pedido ||
                                    `AG-${String(order.pedido_id).padStart(4, '0')}`}
                                </span>
                                <strong className={styles.amountText}>
                                  {formatCurrency(order.monto_total)}
                                </strong>
                              </div>
                              <div className={styles.clientOrderRow}>
                                <span
                                  className={`${styles.pill} ${statusInfo.pillClass}`}
                                >
                                  {statusInfo.label}
                                </span>
                                <span className={styles.mutedText}>
                                  {formatDateEs(
                                    order.fecha_pedido || order.fecha_entrega
                                  )}
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>

                      <button
                        type="button"
                        className={`${styles.btn} ${styles.btnSecondary}`}
                        id="btn-view-order-history"
                        onClick={() => handleNav('/admin/pedidos')}
                      >
                        <span>Ver historial de pedidos</span>
                        <ArrowUpRight
                          size={15}
                          strokeWidth={2}
                          aria-hidden="true"
                        />
                      </button>
                    </div>
                  ) : (
                    <div className={styles.liveCard} id="profile-no-orders-box">
                      <p className={styles.mutedText}>0 pedidos · $0.00 MXN</p>
                      <h3 className={styles.guideTitle}>
                        Aún no tiene pedidos
                      </h3>
                      <p className={styles.guideText}>
                        Cuando realice su primera compra, podrás consultar sus
                        pedidos aquí.
                      </p>
                    </div>
                  )}
                </>
              ) : (
                <div
                  className={styles.columnStack}
                  id="profile-empty-selection"
                >
                  <h2 className={styles.cardTitle}>Selecciona un cliente</h2>
                  <p className={styles.guideText}>
                    Elige una cuenta del directorio para consultar sus datos y
                    gestionar su perfil.
                  </p>
                  <div className={styles.liveCard}>
                    <h3 className={styles.guideTitle}>
                      Los pedidos siguen disponibles
                    </h3>
                    <p className={styles.guideText}>
                      Desactivar una cuenta suspende su acceso sin cancelar ni
                      borrar sus pedidos. Puedes reactivarla en cualquier
                      momento desde la pestaña Desactivados.
                    </p>
                  </div>
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnSecondary}`}
                    id="btn-go-to-orders-history"
                    onClick={() => handleNav('/admin/pedidos')}
                  >
                    Ir a pedidos e historial
                  </button>
                </div>
              )}
            </aside>
          </section>
        </main>

        <footer className={styles.footer}>
          <span>Las Glorias de Azomalli · Gestión artesanal</span>
          <span>MXN</span>
        </footer>
      </div>

      {/* Modal de confirmación de desactivación */}
      <AnimatePresence>
        {clientToDeactivate && (
          <motion.div
            key="deactivate-client-backdrop"
            ref={deactivateDialogRef}
            tabIndex={-1}
            className={styles.modalBackdrop}
            id="deactivate-client-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-labelledby="deactivate-client-modal-title"
            variants={overlayMotion}
            initial="hidden"
            animate="visible"
            exit="exit"
          >
            <motion.div
              key="deactivate-client-card"
              className={styles.modalCard}
              id="deactivate-client-modal"
              variants={contentMotion}
              initial="hidden"
              animate="visible"
              exit="exit"
            >
              <span className={styles.modalEyebrow}>DESACTIVAR CUENTA</span>
              <h2
                className={styles.modalTitle}
                id="deactivate-client-modal-title"
              >
                ¿Desactivar a {clientToDeactivate.nombre_completo}?
              </h2>
              <p className={styles.modalDesc}>
                El cliente perderá el acceso a su cuenta y pasará a la pestaña
                de cuentas desactivadas. Podrás volver a activarla cuando lo
                necesites.
              </p>

              <div className={styles.modalSummaryBox}>
                <strong>
                  {clientToDeactivate.nombre_completo} ·{' '}
                  {clientToDeactivate.codigo_cliente ||
                    `CLI-${String(clientToDeactivate.cuenta_id).padStart(3, '0')}`}
                </strong>
                <span className={styles.mutedText}>
                  {clientToDeactivate.email}
                </span>
              </div>

              {clientToDeactivate.total_pedidos > 0 && (
                <div className={styles.modalNoticeBox}>
                  <strong>
                    {clientToDeactivate.total_pedidos === 1
                      ? 'Su pedido se conservará intacto.'
                      : `Sus ${clientToDeactivate.total_pedidos} pedidos se conservarán intactos.`}
                  </strong>
                  <p>
                    {pendingOrderForModal
                      ? `El pedido ${pendingOrderForModal.codigo_pedido} seguirá como "${formatOrderStatus(pendingOrderForModal.estado).label}" y podrás gestionarlo desde Pedidos e historial.`
                      : 'Podrás seguir consultando su historial desde Pedidos e historial.'}
                  </p>
                </div>
              )}

              <div className={styles.modalActions}>
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnSecondary}`}
                  id="btn-cancel-deactivate-client"
                  disabled={statusActionLoading}
                  onClick={() => setClientToDeactivate(null)}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnPrimary}`}
                  id="btn-confirm-deactivate-client"
                  disabled={statusActionLoading}
                  onClick={handleConfirmDeactivate}
                >
                  {statusActionLoading
                    ? 'Desactivando...'
                    : 'Sí, desactivar cliente'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
