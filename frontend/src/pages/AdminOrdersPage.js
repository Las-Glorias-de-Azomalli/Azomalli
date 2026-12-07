import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Search, X } from 'lucide-react';
import { AdminSidebar } from '../components/AdminSidebar';
import { AdminTopBar } from '../components/AdminTopBar';
import { useAuth } from '../context/AuthContext';
import { useAccessibleDialog } from '../hooks/useAccessibleDialog';
import { fetchUserOrders, updateOrderStatus } from '../services/orderService';
import { formatOrderDate, formatPrice, getStatusInfo } from './OrdersPage';
import { getPaymentStatusInfo } from '../services/paymentService';
import {
  modalOverlayVariants,
  modalContentVariants,
  getAccessibleVariants,
} from '../utils/motionPresets';
import styles from './AdminShared.module.css';

export const ORDER_STATUS_OPTIONS = [
  { value: 'PENDIENTE', label: 'En preparación' },
  { value: 'LISTO_PARA_RECOGER', label: 'Listo para recoger' },
  { value: 'ENTREGADO', label: 'Entregado' },
  { value: 'CANCELADO', label: 'Cancelado' },
];

export const TERMINAL_ORDER_STATUSES = new Set(['ENTREGADO', 'CANCELADO']);

function formatPhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length === 10) {
    return `${digits.slice(0, 2)} ${digits.slice(2, 6)} ${digits.slice(6)}`;
  }
  return phone || '';
}

function getStatusPillClass(badgeClass) {
  if (badgeClass === 'status-badge-ready') return styles.pillInfo;
  if (badgeClass === 'status-badge-delivered') return styles.pillSuccess;
  if (badgeClass === 'status-badge-cancelled') return styles.pillDanger;
  return styles.pillWarning;
}

function getPaymentPillClass(badgeClass) {
  const raw = String(badgeClass || '').toLowerCase();
  if (raw.includes('approved') || raw.includes('paid') || raw.includes('delivered')) {
    return styles.pillSuccess;
  }
  if (raw.includes('rejected') || raw.includes('cancelled') || raw.includes('error')) {
    return styles.pillDanger;
  }
  return styles.pillWarning;
}

export function AdminOrdersPage({
  initialOrders = null,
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
  const token = auth ? auth.token : null;
  const isAuthLoading = auth ? Boolean(auth.isLoading) : false;
  const isAdmin =
    !auth || Boolean(isAuthenticated && user?.rol === 'ADMINISTRADOR');

  const [orders, setOrders] = useState(initialOrders || []);
  const [loading, setLoading] = useState(!initialOrders);
  const [error, setError] = useState('');
  const [statusTab, setStatusTab] = useState('TODOS');
  const [searchTerm, setSearchTerm] = useState('');
  const [updatingOrderId, setUpdatingOrderId] = useState(null);
  const [banner, setBanner] = useState(null);
  const [pendingConfirm, setPendingConfirm] = useState(null);
  const [cancelReason, setCancelReason] = useState('');

  const handleCloseConfirm = useCallback(() => {
    setPendingConfirm(null);
    setCancelReason('');
  }, []);

  const confirmDialogRef = useAccessibleDialog(
    Boolean(pendingConfirm),
    handleCloseConfirm
  );

  const handleNav = useCallback(
    (path) => {
      if (onNavigate) {
        onNavigate(path);
      } else {
        window.history.pushState({}, '', path);
        window.dispatchEvent(new PopStateEvent('popstate'));
      }
    },
    [onNavigate]
  );

  useEffect(() => {
    if (!auth || isAuthLoading) return;
    if (!isAuthenticated) {
      handleNav('/login');
    } else if (user?.rol !== 'ADMINISTRADOR') {
      handleNav('/');
    }
  }, [auth, isAuthLoading, isAuthenticated, user, handleNav]);

  const loadOrders = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const data = await fetchUserOrders(token);
      setOrders(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || 'No pudimos cargar los pedidos.');
      setOrders([]);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (auth && !isAdmin) return;
    if (initialOrders) {
      setOrders(initialOrders);
      setLoading(false);
      return;
    }
    loadOrders();
  }, [auth, isAdmin, initialOrders, loadOrders]);

  const counts = useMemo(() => {
    const summary = {
      TODOS: orders.length,
      PENDIENTE: 0,
      LISTO_PARA_RECOGER: 0,
      ENTREGADO: 0,
      CANCELADO: 0,
    };
    orders.forEach((o) => {
      const key = String(o.estado || '').toUpperCase();
      if (Object.prototype.hasOwnProperty.call(summary, key)) {
        summary[key] += 1;
      }
    });
    summary.EN_CURSO = summary.PENDIENTE + summary.LISTO_PARA_RECOGER;
    return summary;
  }, [orders]);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      const statusUpper = String(o.estado || '').toUpperCase();
      if (statusTab !== 'TODOS' && statusUpper !== statusTab) {
        return false;
      }

      if (searchTerm.trim()) {
        const term = searchTerm.trim().toLowerCase();
        const code = String(
          o.codigo_pedido || `AG-${String(o.pedido_id).padStart(4, '0')}`
        ).toLowerCase();
        const idStr = String(o.pedido_id || '');
        const name = String(o.cliente_nombre || '').toLowerCase();
        const email = String(o.cliente_email || '').toLowerCase();
        const phone = String(o.cliente_telefono || '').toLowerCase();

        if (
          !code.includes(term) &&
          !idStr.includes(term) &&
          !name.includes(term) &&
          !email.includes(term) &&
          !phone.includes(term)
        ) {
          return false;
        }
      }

      return true;
    });
  }, [orders, statusTab, searchTerm]);

  const applyStatusUpdate = async (order, nextStatus, motivo = '') => {
    const code =
      order.codigo_pedido || `AG-${String(order.pedido_id).padStart(4, '0')}`;
    const nextLabel = getStatusInfo(nextStatus).label;

    try {
      setUpdatingOrderId(order.pedido_id);
      setError('');
      const cleanMotivo =
        nextStatus === 'CANCELADO' ? String(motivo || '').trim() : '';
      const result = cleanMotivo
        ? await updateOrderStatus(
            order.pedido_id,
            nextStatus,
            token,
            cleanMotivo
          )
        : await updateOrderStatus(order.pedido_id, nextStatus, token);
      const updated = result && result.pedido ? result.pedido : result;
      const merged = updated
        ? { ...order, ...updated }
        : { ...order, estado: nextStatus };

      setOrders((prev) =>
        prev.map((item) => (item.pedido_id === order.pedido_id ? merged : item))
      );

      setBanner({
        title: `Estado del pedido ${code} actualizado`,
        detail: `El pedido ahora se encuentra en "${nextLabel}" y el cambio ya es visible para el cliente.`,
      });

      if (onShowToast) {
        onShowToast(`Estado del pedido ${code} actualizado a ${nextLabel}`);
      }
    } catch (err) {
      const message =
        err.message || 'Error al actualizar el estado del pedido.';
      setError(message);
      if (onShowToast) {
        onShowToast(message);
      }
    } finally {
      setUpdatingOrderId(null);
      setPendingConfirm(null);
      setCancelReason('');
    }
  };

  const handleSelectStatus = (order, nextStatus) => {
    const currentStatus = String(order.estado || '').toUpperCase();
    const targetStatus = String(nextStatus || '').toUpperCase();
    if (!targetStatus || targetStatus === currentStatus) return;

    if (TERMINAL_ORDER_STATUSES.has(targetStatus)) {
      setCancelReason('');
      setPendingConfirm({ order, nextStatus: targetStatus });
      return;
    }

    applyStatusUpdate(order, targetStatus);
  };

  if (auth && !isAuthLoading && !isAdmin) {
    return null;
  }

  const resultsLabel = `${filteredOrders.length} ${
    filteredOrders.length === 1 ? 'pedido mostrado' : 'pedidos mostrados'
  } de ${orders.length}`;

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
      <AdminSidebar currentSection="pedidos" onNavigate={handleNav} />

      <div className={styles.mainArea}>
        <AdminTopBar
          breadcrumb="Panel de gestión / Pedidos e historial"
          onNavigate={handleNav}
        />

        <main
          className={styles.content}
          id="main-content"
          tabIndex={-1}
          data-section="admin-orders-content"
        >
          <section className={styles.pageHeader}>
            <div className={styles.headerPresentation}>
              <h1 className={styles.pageTitle}>Pedidos e historial</h1>
              <p className={styles.pageSubtitle}>
                Administra los pedidos de los clientes y actualiza su estado de
                preparación y entrega.
              </p>
            </div>
          </section>

          {/* Métricas */}
          <section
            className={styles.metricsGrid4}
            aria-label="Resumen de pedidos"
          >
            <div className={styles.metricCard} id="metric-orders-in-progress">
              <span className={styles.metricLabel}>En curso</span>
              <span
                className={styles.metricValue}
                id="count-orders-in-progress"
              >
                {counts.EN_CURSO}
              </span>
              <p className={styles.metricHint}>
                En preparación y listos para recoger
              </p>
            </div>

            <div className={styles.metricCard} id="metric-orders-pending">
              <span className={styles.metricLabel}>En preparación</span>
              <span className={styles.metricValue} id="count-orders-pending">
                {counts.PENDIENTE}
              </span>
              <p className={styles.metricHint}>Pedidos pendientes en obrador</p>
            </div>

            <div className={styles.metricCard} id="metric-orders-ready">
              <span className={styles.metricLabel}>Listos para recoger</span>
              <span className={styles.metricValue} id="count-orders-ready">
                {counts.LISTO_PARA_RECOGER}
              </span>
              <p className={styles.metricHint}>Esperando entrega al cliente</p>
            </div>

            <div className={styles.metricCard} id="metric-orders-delivered">
              <span className={styles.metricLabel}>Entregados</span>
              <span className={styles.metricValue} id="count-orders-delivered">
                {counts.ENTREGADO}
              </span>
              <p className={styles.metricHint}>Pedidos completados</p>
            </div>
          </section>

          {banner && (
            <section
              className={styles.successBanner}
              id="orders-success-banner"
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
                onClick={() => setBanner(null)}
              >
                <X size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            </section>
          )}

          {error && (
            <div
              className={styles.errorBanner}
              id="orders-error-banner"
              role="alert"
            >
              <span>{error}</span>
              <button
                type="button"
                className={`${styles.btn} ${styles.btnSecondary} ${styles.btnCompact}`}
                onClick={loadOrders}
              >
                Reintentar
              </button>
            </div>
          )}

          {/* Toolbar */}
          <section className={styles.toolbar} aria-label="Filtros de pedidos">
            <div
              className={styles.tabs}
              role="tablist"
              aria-label="Filtrar pedidos por estado"
            >
              {[
                { key: 'TODOS', id: 'tab-orders-all', label: `Todos (${counts.TODOS})` },
                { key: 'PENDIENTE', id: 'tab-orders-pending', label: `En preparación (${counts.PENDIENTE})` },
                { key: 'LISTO_PARA_RECOGER', id: 'tab-orders-ready', label: `Listos para recoger (${counts.LISTO_PARA_RECOGER})` },
                { key: 'ENTREGADO', id: 'tab-orders-delivered', label: `Entregados (${counts.ENTREGADO})` },
                { key: 'CANCELADO', id: 'tab-orders-cancelled', label: `Cancelados (${counts.CANCELADO})` },
              ].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  role="tab"
                  id={t.id}
                  aria-selected={statusTab === t.key}
                  className={`${styles.tabBtn} ${statusTab === t.key ? styles.tabBtnActive : ''}`}
                  onClick={() => setStatusTab(t.key)}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className={styles.filtersControls}>
              <div className={styles.searchWrap}>
                <Search
                  size={16}
                  strokeWidth={1.85}
                  className={styles.searchIcon}
                  aria-hidden="true"
                />
                <input
                  type="text"
                  className={styles.searchInput}
                  id="input-search-order"
                  placeholder="Buscar por código, cliente o correo"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
                {searchTerm && (
                  <button
                    type="button"
                    className={styles.searchClear}
                    onClick={() => setSearchTerm('')}
                    title="Limpiar búsqueda"
                  >
                    <X size={13} strokeWidth={2} aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* Tabla de pedidos */}
          <section className={styles.tablePanel}>
            <div className={styles.tableScroll}>
              <table
                className={styles.table}
                id="admin-orders-table"
                aria-label="Lista administrativa de pedidos"
              >
                <thead>
                  <tr>
                    <th scope="col">PEDIDO</th>
                    <th scope="col">CLIENTE</th>
                    <th scope="col">FECHA PEDIDO</th>
                    <th scope="col">FECHA ENTREGA</th>
                    <th scope="col">TOTAL</th>
                    <th scope="col">ESTADO</th>
                    <th scope="col">ACCIONES</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan="7" className={styles.tableStateCell}>
                        <div className={styles.loadingState}>
                          <div className={styles.spinner} />
                          <p>Cargando pedidos...</p>
                        </div>
                      </td>
                    </tr>
                  ) : filteredOrders.length === 0 ? (
                    <tr>
                      <td colSpan="7" className={styles.tableStateCell}>
                        <p>
                          {searchTerm || statusTab !== 'TODOS'
                            ? 'No se encontraron pedidos con los filtros seleccionados.'
                            : 'Aún no hay pedidos registrados.'}
                        </p>
                      </td>
                    </tr>
                  ) : (
                    filteredOrders.map((order) => {
                      const statusUpper = String(
                        order.estado || ''
                      ).toUpperCase();
                      const statusInfo = getStatusInfo(statusUpper);
                      const isTerminal =
                        TERMINAL_ORDER_STATUSES.has(statusUpper);
                      const isUpdating = updatingOrderId === order.pedido_id;
                      const code =
                        order.codigo_pedido ||
                        `AG-${String(order.pedido_id).padStart(4, '0')}`;
                      const pieces =
                        order.total_piezas ??
                        (order.detalles
                          ? order.detalles.reduce(
                              (acc, d) => acc + (d.cantidad || 0),
                              0
                            )
                          : 0);
                      const isOnlinePayment =
                        String(order.pago || '').toUpperCase() ===
                        'TRANSFERENCIA';
                      const paymentStatusInfo = isOnlinePayment
                        ? getPaymentStatusInfo(order.estado_pago)
                        : null;

                      return (
                        <tr
                          key={order.pedido_id}
                          id={`admin-order-row-${order.pedido_id}`}
                        >
                          <td>
                            <div className={styles.stackCell}>
                              <strong className={styles.codeText}>{code}</strong>
                              {pieces > 0 && (
                                <span className={styles.mutedText}>
                                  {pieces} {pieces === 1 ? 'pieza' : 'piezas'}
                                </span>
                              )}
                            </div>
                          </td>
                          <td>
                            <div className={styles.stackCell}>
                              <strong>
                                {order.cliente_nombre ||
                                  order.cliente_email ||
                                  'Cliente'}
                              </strong>
                              {order.cliente_email && (
                                <span className={styles.mutedText}>
                                  {order.cliente_email}
                                </span>
                              )}
                              {order.cliente_telefono && (
                                <span className={styles.mutedText}>
                                  Tel. {formatPhone(order.cliente_telefono)}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className={styles.mutedText}>
                            {formatOrderDate(order.fecha_pedido)}
                          </td>
                          <td>{formatOrderDate(order.fecha_entrega)}</td>
                          <td>
                            <div className={styles.stackCell}>
                              <span className={styles.amountText}>
                                {formatPrice(order.monto_total)}
                              </span>
                              {paymentStatusInfo && (
                                <span
                                  className={`${styles.pill} ${getPaymentPillClass(paymentStatusInfo.badgeClass)}`}
                                  data-testid={`payment-status-badge-${order.pedido_id}`}
                                  style={{ alignSelf: 'flex-start' }}
                                >
                                  {paymentStatusInfo.label}
                                </span>
                              )}
                            </div>
                          </td>
                          <td>
                            <div className={styles.stackCell} style={{ gap: 6 }}>
                              <span
                                className={`${styles.pill} ${getStatusPillClass(statusInfo.badgeClass)}`}
                                style={{ alignSelf: 'flex-start' }}
                              >
                                {statusInfo.label}
                              </span>
                              {isTerminal ? (
                                <span className={styles.mutedText}>
                                  Finalizado
                                </span>
                              ) : (
                                <select
                                  id={`order-status-select-${order.pedido_id}`}
                                  className={styles.inlineStatusSelect}
                                  aria-label={`Cambiar estado del pedido ${code}`}
                                  value={statusUpper}
                                  disabled={isUpdating}
                                  onChange={(e) =>
                                    handleSelectStatus(order, e.target.value)
                                  }
                                >
                                  {ORDER_STATUS_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>
                              )}
                            </div>
                          </td>
                          <td>
                            <button
                              type="button"
                              className={`${styles.btn} ${styles.btnSecondary} ${styles.btnCompact}`}
                              id={`btn-admin-order-detail-${order.pedido_id}`}
                              onClick={() =>
                                handleNav(`/admin/pedidos/${order.pedido_id}`)
                              }
                            >
                              Ver detalle
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className={styles.tableFooter}>
              <span id="admin-orders-results-count">{resultsLabel}</span>
              <span>Importes en MXN</span>
            </div>
          </section>
        </main>

        <footer className={styles.footer}>
          <span>Las Glorias de Azomalli · Gestión artesanal</span>
          <span>MXN</span>
        </footer>
      </div>

      {/* Modal de confirmación para estados terminales */}
      <AnimatePresence>
        {pendingConfirm && (
          <motion.div
            key="confirm-order-modal-backdrop"
            ref={confirmDialogRef}
            tabIndex={-1}
            className={styles.modalBackdrop}
            id="confirm-order-status-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-order-status-modal-title"
            variants={overlayMotion}
            initial="hidden"
            animate="visible"
            exit="exit"
          >
            <motion.div
              key="confirm-order-modal-card"
              className={styles.modalCard}
              id="confirm-order-status-modal"
              variants={contentMotion}
              initial="hidden"
              animate="visible"
              exit="exit"
            >
              <span className={styles.modalEyebrow}>
                CONFIRMAR CAMBIO DE ESTADO
              </span>
              <h2
                className={styles.modalTitle}
                id="confirm-order-status-modal-title"
              >
                ¿Marcar pedido{' '}
                {pendingConfirm.order.codigo_pedido ||
                  `AG-${String(pendingConfirm.order.pedido_id).padStart(4, '0')}`}{' '}
                como {getStatusInfo(pendingConfirm.nextStatus).label}?
              </h2>
              <p className={styles.modalDesc}>
                Los pedidos marcados como <strong>Entregado</strong> o{' '}
                <strong>Cancelado</strong> quedan finalizados y no podrán volver
                a cambiar de estado. Este cambio se reflejará de inmediato en el
                perfil del cliente.
              </p>

              <div className={styles.modalSummaryBox}>
                <strong>
                  {pendingConfirm.order.cliente_nombre ||
                    pendingConfirm.order.cliente_email ||
                    'Cliente'}
                </strong>
                <span className={styles.mutedText}>
                  {formatPrice(pendingConfirm.order.monto_total)} · Entrega{' '}
                  {formatOrderDate(pendingConfirm.order.fecha_entrega)}
                </span>
              </div>

              {pendingConfirm.nextStatus === 'CANCELADO' && (
                <div className={styles.formGroup}>
                  <label
                    htmlFor="cancel-order-reason-input"
                    className={styles.label}
                  >
                    Motivo de cancelación (opcional)
                  </label>
                  <input
                    id="cancel-order-reason-input"
                    type="text"
                    className={styles.input}
                    placeholder="Ej. Producto agotado o solicitud del cliente"
                    maxLength={200}
                    value={cancelReason}
                    disabled={updatingOrderId === pendingConfirm.order.pedido_id}
                    onChange={(e) => setCancelReason(e.target.value)}
                  />
                </div>
              )}

              <div className={styles.modalActions}>
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnSecondary}`}
                  id="btn-cancel-order-status"
                  disabled={updatingOrderId === pendingConfirm.order.pedido_id}
                  onClick={() => {
                    setPendingConfirm(null);
                    setCancelReason('');
                  }}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnPrimary}`}
                  id="btn-confirm-order-status"
                  disabled={updatingOrderId === pendingConfirm.order.pedido_id}
                  onClick={() =>
                    applyStatusUpdate(
                      pendingConfirm.order,
                      pendingConfirm.nextStatus,
                      cancelReason
                    )
                  }
                >
                  {updatingOrderId === pendingConfirm.order.pedido_id
                    ? 'Actualizando...'
                    : 'Confirmar cambio'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default AdminOrdersPage;
