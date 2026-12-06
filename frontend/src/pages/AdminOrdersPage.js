import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { AdminSidebar } from '../components/AdminSidebar';
import { AdminTopBar } from '../components/AdminTopBar';
import { useAuth } from '../context/AuthContext';
import {
  fetchUserOrders,
  updateOrderStatus
} from '../services/orderService';
import { formatOrderDate, formatPrice, getStatusInfo } from './OrdersPage';
import { getPaymentStatusInfo } from '../services/paymentService';

export const ORDER_STATUS_OPTIONS = [
  { value: 'PENDIENTE', label: 'En preparación' },
  { value: 'LISTO_PARA_RECOGER', label: 'Listo para recoger' },
  { value: 'ENTREGADO', label: 'Entregado' },
  { value: 'CANCELADO', label: 'Cancelado' }
];

export const TERMINAL_ORDER_STATUSES = new Set(['ENTREGADO', 'CANCELADO']);

function formatPhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length === 10) {
    return `${digits.slice(0, 2)} ${digits.slice(2, 6)} ${digits.slice(6)}`;
  }
  return phone || '';
}

export function AdminOrdersPage({
  initialOrders = null,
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
  const token = auth ? auth.token : null;
  const isAuthLoading = auth ? Boolean(auth.isLoading) : false;
  const isAdmin = !auth || Boolean(isAuthenticated && user?.rol === 'ADMINISTRADOR');

  const [orders, setOrders] = useState(initialOrders || []);
  const [loading, setLoading] = useState(!initialOrders);
  const [error, setError] = useState('');
  const [statusTab, setStatusTab] = useState('TODOS');
  const [searchTerm, setSearchTerm] = useState('');
  const [updatingOrderId, setUpdatingOrderId] = useState(null);
  const [banner, setBanner] = useState(null);
  const [pendingConfirm, setPendingConfirm] = useState(null); // { order, nextStatus }
  const [cancelReason, setCancelReason] = useState('');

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
      CANCELADO: 0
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
    const code = order.codigo_pedido || `AG-${String(order.pedido_id).padStart(4, '0')}`;
    const nextLabel = getStatusInfo(nextStatus).label;

    try {
      setUpdatingOrderId(order.pedido_id);
      setError('');
      const cleanMotivo = nextStatus === 'CANCELADO' ? String(motivo || '').trim() : '';
      const result = cleanMotivo
        ? await updateOrderStatus(order.pedido_id, nextStatus, token, cleanMotivo)
        : await updateOrderStatus(order.pedido_id, nextStatus, token);
      const updated = result && result.pedido ? result.pedido : result;
      const merged = updated ? { ...order, ...updated } : { ...order, estado: nextStatus };

      setOrders((prev) =>
        prev.map((item) => (item.pedido_id === order.pedido_id ? merged : item))
      );

      setBanner({
        title: `Estado del pedido ${code} actualizado`,
        detail: `El pedido ahora se encuentra en "${nextLabel}" y el cambio ya es visible para el cliente.`
      });

      if (onShowToast) {
        onShowToast(`Estado del pedido ${code} actualizado a ${nextLabel}`);
      }
    } catch (err) {
      const message = err.message || 'Error al actualizar el estado del pedido.';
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

  return (
    <div className="admin-page-container">
      <AdminSidebar currentSection="pedidos" onNavigate={handleNav} />

      <div className="admin-main-area">
        <AdminTopBar
          breadcrumb="Panel de gestión / Pedidos e historial"
          onNavigate={handleNav}
        />

        <main className="admin-content" id="admin-orders-content">
          {/* Encabezado */}
          <section className="admin-page-header">
            <div className="admin-header-presentation">
              <h1 className="admin-page-title">Pedidos e historial</h1>
              <p className="admin-page-subtitle">
                Administra los pedidos de los clientes y actualiza su estado de preparación y entrega.
              </p>
            </div>
          </section>

          {/* Métricas de pedidos */}
          <section className="admin-metrics-grid admin-orders-metrics-grid" aria-label="Resumen de pedidos">
            <div className="admin-metric-card" id="metric-orders-in-progress">
              <div className="admin-metric-indicator">
                <span className="admin-metric-number" id="count-orders-in-progress">
                  {counts.EN_CURSO}
                </span>
                <span className="admin-metric-label">En curso</span>
              </div>
              <p className="admin-metric-hint">En preparación y listos para recoger</p>
            </div>

            <div className="admin-metric-card" id="metric-orders-pending">
              <div className="admin-metric-indicator">
                <span className="admin-metric-number" id="count-orders-pending">
                  {counts.PENDIENTE}
                </span>
                <span className="admin-metric-label">En preparación</span>
              </div>
              <p className="admin-metric-hint">Pedidos pendientes en obrador</p>
            </div>

            <div className="admin-metric-card" id="metric-orders-ready">
              <div className="admin-metric-indicator">
                <span className="admin-metric-number" id="count-orders-ready">
                  {counts.LISTO_PARA_RECOGER}
                </span>
                <span className="admin-metric-label">Listos para recoger</span>
              </div>
              <p className="admin-metric-hint">Esperando entrega al cliente</p>
            </div>

            <div className="admin-metric-card" id="metric-orders-delivered">
              <div className="admin-metric-indicator">
                <span className="admin-metric-number" id="count-orders-delivered">
                  {counts.ENTREGADO}
                </span>
                <span className="admin-metric-label">Entregados</span>
              </div>
              <p className="admin-metric-hint">Pedidos completados</p>
            </div>
          </section>

          {/* Banner de éxito */}
          {banner && (
            <section
              className="admin-success-banner"
              id="orders-success-banner"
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
                onClick={() => setBanner(null)}
              >
                ×
              </button>
            </section>
          )}

          {/* Banner de error */}
          {error && (
            <div className="admin-alert-error admin-orders-error-bar" id="orders-error-banner" role="alert">
              <span>{error}</span>
              <button
                type="button"
                className="admin-btn admin-btn-secondary"
                onClick={loadOrders}
              >
                Reintentar
              </button>
            </div>
          )}

          {/* Herramientas: pestañas de estado + buscador */}
          <section className="admin-toolbar admin-orders-toolbar" aria-label="Filtros de pedidos">
            <div className="admin-status-tabs" role="tablist" aria-label="Filtrar pedidos por estado">
              <button
                type="button"
                role="tab"
                id="tab-orders-all"
                aria-selected={statusTab === 'TODOS'}
                className={`admin-tab-btn ${statusTab === 'TODOS' ? 'is-active' : ''}`}
                onClick={() => setStatusTab('TODOS')}
              >
                Todos ({counts.TODOS})
              </button>
              <button
                type="button"
                role="tab"
                id="tab-orders-pending"
                aria-selected={statusTab === 'PENDIENTE'}
                className={`admin-tab-btn ${statusTab === 'PENDIENTE' ? 'is-active' : ''}`}
                onClick={() => setStatusTab('PENDIENTE')}
              >
                En preparación ({counts.PENDIENTE})
              </button>
              <button
                type="button"
                role="tab"
                id="tab-orders-ready"
                aria-selected={statusTab === 'LISTO_PARA_RECOGER'}
                className={`admin-tab-btn ${statusTab === 'LISTO_PARA_RECOGER' ? 'is-active' : ''}`}
                onClick={() => setStatusTab('LISTO_PARA_RECOGER')}
              >
                Listos para recoger ({counts.LISTO_PARA_RECOGER})
              </button>
              <button
                type="button"
                role="tab"
                id="tab-orders-delivered"
                aria-selected={statusTab === 'ENTREGADO'}
                className={`admin-tab-btn ${statusTab === 'ENTREGADO' ? 'is-active' : ''}`}
                onClick={() => setStatusTab('ENTREGADO')}
              >
                Entregados ({counts.ENTREGADO})
              </button>
              <button
                type="button"
                role="tab"
                id="tab-orders-cancelled"
                aria-selected={statusTab === 'CANCELADO'}
                className={`admin-tab-btn ${statusTab === 'CANCELADO' ? 'is-active' : ''}`}
                onClick={() => setStatusTab('CANCELADO')}
              >
                Cancelados ({counts.CANCELADO})
              </button>
            </div>

            <div className="admin-filters-controls">
              <div className="admin-search-wrapper">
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
                  id="input-search-order"
                  placeholder="Buscar por código, cliente o correo"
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
            </div>
          </section>

          {/* Tabla de pedidos */}
          <section className="admin-table-panel">
            <div className="admin-table-container">
              <table className="admin-table admin-orders-table" id="admin-orders-table">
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
                      <td colSpan="7" className="admin-table-state">
                        <div className="admin-spinner" />
                        <p>Cargando pedidos...</p>
                      </td>
                    </tr>
                  ) : filteredOrders.length === 0 ? (
                    <tr>
                      <td colSpan="7" className="admin-table-state">
                        <p>
                          {searchTerm || statusTab !== 'TODOS'
                            ? 'No se encontraron pedidos con los filtros seleccionados.'
                            : 'Aún no hay pedidos registrados.'}
                        </p>
                      </td>
                    </tr>
                  ) : (
                    filteredOrders.map((order) => {
                      const statusUpper = String(order.estado || '').toUpperCase();
                      const statusInfo = getStatusInfo(statusUpper);
                      const isTerminal = TERMINAL_ORDER_STATUSES.has(statusUpper);
                      const isUpdating = updatingOrderId === order.pedido_id;
                      const code =
                        order.codigo_pedido ||
                        `AG-${String(order.pedido_id).padStart(4, '0')}`;
                      const pieces =
                        order.total_piezas ??
                        (order.detalles
                          ? order.detalles.reduce((acc, d) => acc + (d.cantidad || 0), 0)
                          : 0);
                      const isOnlinePayment =
                        String(order.pago || '').toUpperCase() === 'TRANSFERENCIA';
                      const paymentStatusInfo = isOnlinePayment
                        ? getPaymentStatusInfo(order.estado_pago)
                        : null;

                      return (
                        <tr
                          key={order.pedido_id}
                          id={`admin-order-row-${order.pedido_id}`}
                          className="admin-order-row"
                        >
                          <td>
                            <div className="admin-orders-code-cell">
                              <strong className="admin-dashboard-order-code">{code}</strong>
                              {pieces > 0 && (
                                <span className="admin-orders-customer-meta">
                                  {pieces} {pieces === 1 ? 'pieza' : 'piezas'}
                                </span>
                              )}
                            </div>
                          </td>
                          <td>
                            <div className="admin-orders-customer-cell">
                              <strong className="admin-orders-customer-name">
                                {order.cliente_nombre || order.cliente_email || 'Cliente'}
                              </strong>
                              {order.cliente_email && (
                                <span className="admin-orders-customer-meta">
                                  {order.cliente_email}
                                </span>
                              )}
                              {order.cliente_telefono && (
                                <span className="admin-orders-customer-meta">
                                  Tel. {formatPhone(order.cliente_telefono)}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="admin-dashboard-muted">
                            {formatOrderDate(order.fecha_pedido)}
                          </td>
                          <td>{formatOrderDate(order.fecha_entrega)}</td>
                          <td className="admin-dashboard-amount">
                            <div className="admin-orders-amount-cell">
                              <span>{formatPrice(order.monto_total)}</span>
                              {paymentStatusInfo && (
                                <span
                                  className={`status-pill payment-status-pill ${paymentStatusInfo.badgeClass}`}
                                  data-testid={`payment-status-badge-${order.pedido_id}`}
                                >
                                  {paymentStatusInfo.label}
                                </span>
                              )}
                            </div>
                          </td>
                          <td>
                            <div className="admin-orders-status-cell">
                              <span className={`status-pill ${statusInfo.badgeClass}`}>
                                {statusInfo.label}
                              </span>
                              {isTerminal ? (
                                <span className="admin-orders-terminal-note">Finalizado</span>
                              ) : (
                                <select
                                  id={`order-status-select-${order.pedido_id}`}
                                  className="admin-orders-status-select"
                                  aria-label={`Cambiar estado del pedido ${code}`}
                                  value={statusUpper}
                                  disabled={isUpdating}
                                  onChange={(e) => handleSelectStatus(order, e.target.value)}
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
                              className="btn-view-order-detail"
                              id={`btn-admin-order-detail-${order.pedido_id}`}
                              onClick={() => handleNav(`/admin/pedidos/${order.pedido_id}`)}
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

            <div className="admin-table-footer">
              <span className="admin-results-count" id="admin-orders-results-count">
                {resultsLabel}
              </span>
              <span className="admin-results-pagination">Importes en MXN</span>
            </div>
          </section>
        </main>

        <footer className="admin-footer">
          <span className="admin-footer-craft">
            Las Glorias de Azomalli · Gestión artesanal
          </span>
          <span className="admin-footer-currency">MXN</span>
        </footer>
      </div>

      {/* Modal de confirmación para estados terminales (ENTREGADO / CANCELADO) */}
      {pendingConfirm && (
        <div
          className="admin-modal-backdrop"
          id="confirm-order-status-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-order-status-modal-title"
        >
          <div className="admin-modal-card" id="confirm-order-status-modal">
            <span className="admin-modal-eyebrow">CONFIRMAR CAMBIO DE ESTADO</span>
            <h2 className="admin-modal-title" id="confirm-order-status-modal-title">
              ¿Marcar pedido{' '}
              {pendingConfirm.order.codigo_pedido ||
                `AG-${String(pendingConfirm.order.pedido_id).padStart(4, '0')}`}{' '}
              como {getStatusInfo(pendingConfirm.nextStatus).label}?
            </h2>
            <p className="admin-modal-desc">
              Los pedidos marcados como <strong>Entregado</strong> o{' '}
              <strong>Cancelado</strong> quedan finalizados y no podrán volver a cambiar de estado.
              Este cambio se reflejará de inmediato en el perfil del cliente.
            </p>

            <div className="admin-modal-summary-box">
              <strong className="admin-modal-summary-name">
                {pendingConfirm.order.cliente_nombre || pendingConfirm.order.cliente_email || 'Cliente'}
              </strong>
              <span className="admin-modal-summary-email">
                {formatPrice(pendingConfirm.order.monto_total)} · Entrega{' '}
                {formatOrderDate(pendingConfirm.order.fecha_entrega)}
              </span>
            </div>

            {pendingConfirm.nextStatus === 'CANCELADO' && (
              <div className="admin-modal-reason-group">
                <label htmlFor="cancel-order-reason-input" className="admin-modal-reason-label">
                  Motivo de cancelación (opcional)
                </label>
                <input
                  id="cancel-order-reason-input"
                  type="text"
                  className="admin-modal-reason-input"
                  placeholder="Ej. Producto agotado o solicitud del cliente"
                  maxLength={200}
                  value={cancelReason}
                  disabled={updatingOrderId === pendingConfirm.order.pedido_id}
                  onChange={(e) => setCancelReason(e.target.value)}
                />
              </div>
            )}

            <div className="admin-modal-actions">
              <button
                type="button"
                className="admin-btn admin-btn-secondary admin-modal-btn"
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
                className="admin-btn admin-btn-primary admin-modal-btn"
                id="btn-confirm-order-status"
                disabled={updatingOrderId === pendingConfirm.order.pedido_id}
                onClick={() =>
                  applyStatusUpdate(pendingConfirm.order, pendingConfirm.nextStatus, cancelReason)
                }
              >
                {updatingOrderId === pendingConfirm.order.pedido_id
                  ? 'Actualizando...'
                  : 'Confirmar cambio'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default AdminOrdersPage;
