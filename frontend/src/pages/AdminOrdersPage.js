import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { AdminSidebar } from '../components/AdminSidebar';
import { AdminTopBar } from '../components/AdminTopBar';
import { useAuth } from '../context/AuthContext';
import {
  fetchUserOrders,
  updateOrderStatus,
  rescheduleOrder,
  expireUnpaidOrders,
  formatWhatsAppNotificationSummary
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

const VALID_STATUS_TABS = new Set([
  'TODOS',
  'VENCIDOS',
  'HOY',
  'EN_CURSO',
  'PENDIENTE',
  'LISTO_PARA_RECOGER',
  'ENTREGADO',
  'CANCELADO'
]);

export const CANCEL_REASON_OPTIONS = [
  { value: '', label: 'Sin motivo específico (opcional)' },
  { value: 'NO_RECOGIDO', label: 'Cliente no recogió el pedido' },
  { value: 'ACUERDO_CLIENTE', label: 'Cancelado por acuerdo con el cliente' },
  { value: 'EXPIRADO_SIN_PAGO', label: 'Pago en línea no completado' },
  { value: 'OBRADOR', label: 'Incidencia en obrador' }
];

function getTodayIsoLocal() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getOrderDeliveryInfo(order) {
  if (!order) {
    return { isOverdue: false, isDueToday: false, daysOverdue: 0 };
  }
  if (typeof order.esta_vencido === 'boolean') {
    return {
      isOverdue: order.esta_vencido,
      isDueToday: Boolean(order.vence_hoy),
      daysOverdue: Number(order.dias_retraso) || 0
    };
  }
  const statusUpper = String(order.estado || '').toUpperCase();
  if (TERMINAL_ORDER_STATUSES.has(statusUpper) || !order.fecha_entrega) {
    return { isOverdue: false, isDueToday: false, daysOverdue: 0 };
  }
  const deliveryIso = String(order.fecha_entrega).split('T')[0];
  const todayIso = getTodayIsoLocal();
  if (!deliveryIso || deliveryIso > todayIso) {
    return { isOverdue: false, isDueToday: false, daysOverdue: 0 };
  }
  if (deliveryIso === todayIso) {
    return { isOverdue: false, isDueToday: true, daysOverdue: 0 };
  }
  const [y1, m1, d1] = deliveryIso.split('-').map(Number);
  const [y2, m2, d2] = todayIso.split('-').map(Number);
  const diffMs = new Date(y2, m2 - 1, d2) - new Date(y1, m1 - 1, d1);
  const daysOverdue = Math.max(1, Math.round(diffMs / 86400000));
  return { isOverdue: true, isDueToday: false, daysOverdue };
}

function readInitialQueryFilters() {
  if (typeof window === 'undefined' || !window.location?.search) {
    return { tab: 'TODOS', paymentFilter: '', dateFilter: '' };
  }
  const params = new URLSearchParams(window.location.search);
  const rawTab = String(params.get('tab') || '').trim().toUpperCase();
  const tab = VALID_STATUS_TABS.has(rawTab) ? rawTab : 'TODOS';
  const paymentFilter = String(params.get('pago') || '').trim().toUpperCase();
  const dateFilter = String(params.get('fecha') || '').trim();
  return { tab, paymentFilter, dateFilter };
}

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

  const initialFilters = useMemo(() => readInitialQueryFilters(), []);
  const [orders, setOrders] = useState(initialOrders || []);
  const [loading, setLoading] = useState(!initialOrders);
  const [error, setError] = useState('');
  const [statusTab, setStatusTab] = useState(initialFilters.tab);
  const [paymentFilter, setPaymentFilter] = useState(initialFilters.paymentFilter);
  const [dateFilter, setDateFilter] = useState(initialFilters.dateFilter);
  const [sortMode, setSortMode] = useState('operativo'); // 'operativo' | 'entrega_desc' | 'pedido_desc'
  const [searchTerm, setSearchTerm] = useState('');
  const [updatingOrderId, setUpdatingOrderId] = useState(null);
  const [expiringUnpaid, setExpiringUnpaid] = useState(false);
  const [banner, setBanner] = useState(null);
  const [pendingConfirm, setPendingConfirm] = useState(null); // { order, nextStatus }
  const [confirmReason, setConfirmReason] = useState('');
  const [rescheduleTarget, setRescheduleTarget] = useState(null);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleReason, setRescheduleReason] = useState('');
  const [rescheduleError, setRescheduleError] = useState('');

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

  const loadOrders = useCallback(async (silent = false) => {
    try {
      if (!silent) {
        setLoading(true);
        setError('');
      }
      const data = await fetchUserOrders(token);
      setOrders(Array.isArray(data) ? data : []);
    } catch (err) {
      if (!silent) {
        setError(err.message || 'No pudimos cargar los pedidos.');
        setOrders([]);
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, [token]);

  useEffect(() => {
    if (auth && !isAdmin) return;
    if (initialOrders) {
      setOrders(initialOrders);
      setLoading(false);
      return;
    }
    loadOrders(false);

    const handleRefresh = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      loadOrders(true);
    };

    window.addEventListener('focus', handleRefresh);
    document.addEventListener('visibilitychange', handleRefresh);
    return () => {
      window.removeEventListener('focus', handleRefresh);
      document.removeEventListener('visibilitychange', handleRefresh);
    };
  }, [auth, isAdmin, initialOrders, loadOrders]);

  const counts = useMemo(() => {
    const summary = {
      TODOS: orders.length,
      PENDIENTE: 0,
      LISTO_PARA_RECOGER: 0,
      ENTREGADO: 0,
      CANCELADO: 0,
      VENCIDOS: 0,
      HOY: 0,
      VENCIDOS_IMPAGOS_MP: 0
    };
    orders.forEach((o) => {
      const key = String(o.estado || '').toUpperCase();
      if (Object.prototype.hasOwnProperty.call(summary, key)) {
        summary[key] += 1;
      }
      const delivery = getOrderDeliveryInfo(o);
      if (delivery.isOverdue) {
        summary.VENCIDOS += 1;
        const pagoUpper = String(o.pago || '').toUpperCase();
        const estadoPagoUpper = String(o.estado_pago || '').toUpperCase();
        if (
          key === 'PENDIENTE' &&
          pagoUpper === 'TRANSFERENCIA' &&
          (estadoPagoUpper === 'PENDIENTE' || estadoPagoUpper === 'RECHAZADO')
        ) {
          summary.VENCIDOS_IMPAGOS_MP += 1;
        }
      } else if (delivery.isDueToday) {
        summary.HOY += 1;
      }
    });
    summary.EN_CURSO = summary.PENDIENTE + summary.LISTO_PARA_RECOGER;
    return summary;
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const filtered = orders.filter((o) => {
      const statusUpper = String(o.estado || '').toUpperCase();
      const delivery = getOrderDeliveryInfo(o);

      if (statusTab === 'VENCIDOS') {
        if (!delivery.isOverdue) return false;
      } else if (statusTab === 'HOY') {
        if (!delivery.isDueToday) return false;
      } else if (statusTab === 'EN_CURSO') {
        if (statusUpper !== 'PENDIENTE' && statusUpper !== 'LISTO_PARA_RECOGER') return false;
      } else if (statusTab !== 'TODOS' && statusUpper !== statusTab) {
        return false;
      }

      if (paymentFilter) {
        const pagoUpper = String(o.pago || '').toUpperCase();
        const epUpper = String(o.estado_pago || '').toUpperCase();
        if (paymentFilter === 'PENDIENTE') {
          if (
            pagoUpper !== 'TRANSFERENCIA' ||
            (epUpper !== 'PENDIENTE' && epUpper !== 'RECHAZADO') ||
            TERMINAL_ORDER_STATUSES.has(statusUpper)
          ) {
            return false;
          }
        } else if (epUpper !== paymentFilter) {
          return false;
        }
      }

      if (dateFilter) {
        const orderDate = String(o.fecha_pedido || '').split('T')[0];
        const delivDate = String(o.fecha_entrega || '').split('T')[0];
        if (orderDate !== dateFilter && delivDate !== dateFilter) {
          return false;
        }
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

    const sorted = [...filtered];
    sorted.sort((a, b) => {
      if (sortMode === 'operativo') {
        const getPriority = (ord) => {
          const st = String(ord.estado || '').toUpperCase();
          if (TERMINAL_ORDER_STATUSES.has(st)) return 3;
          const del = getOrderDeliveryInfo(ord);
          if (del.isOverdue) return 0;
          if (del.isDueToday) return 1;
          return 2;
        };
        const pa = getPriority(a);
        const pb = getPriority(b);
        if (pa !== pb) return pa - pb;
        const da = String(a.fecha_entrega || '');
        const db = String(b.fecha_entrega || '');
        if (pa < 3) {
          if (da !== db) return da.localeCompare(db);
        } else {
          if (da !== db) return db.localeCompare(da);
        }
        return (b.pedido_id || 0) - (a.pedido_id || 0);
      }
      if (sortMode === 'pedido_desc') {
        const pa = String(a.fecha_pedido || '');
        const pb = String(b.fecha_pedido || '');
        if (pa !== pb) return pb.localeCompare(pa);
        return (b.pedido_id || 0) - (a.pedido_id || 0);
      }
      const da = String(a.fecha_entrega || '');
      const db = String(b.fecha_entrega || '');
      if (da !== db) return db.localeCompare(da);
      return (b.pedido_id || 0) - (a.pedido_id || 0);
    });

    return sorted;
  }, [orders, statusTab, paymentFilter, dateFilter, searchTerm, sortMode]);

  const applyStatusUpdate = async (order, nextStatus, reason = '') => {
    const code = order.codigo_pedido || `AG-${String(order.pedido_id).padStart(4, '0')}`;
    const nextLabel = getStatusInfo(nextStatus).label;

    try {
      setUpdatingOrderId(order.pedido_id);
      setError('');
      const cleanReason = String(reason || '').trim();
      const result = cleanReason
        ? await updateOrderStatus(order.pedido_id, nextStatus, token, cleanReason)
        : await updateOrderStatus(order.pedido_id, nextStatus, token);
      const updated = result && result.pedido ? result.pedido : result;
      const whatsappNotification = result?.whatsapp_notification || null;
      const merged = updated
        ? { ...order, ...updated }
        : { ...order, estado: nextStatus, esta_vencido: false, dias_retraso: 0 };
      const { bannerSuffix, toastSuffix } = formatWhatsAppNotificationSummary(whatsappNotification);

      setOrders((prev) =>
        prev.map((item) => (item.pedido_id === order.pedido_id ? merged : item))
      );

      setBanner({
        title: `Estado del pedido ${code} actualizado`,
        detail: `El pedido ahora se encuentra en "${nextLabel}" y el cambio ya es visible para el cliente.${bannerSuffix}`
      });

      if (onShowToast) {
        onShowToast(`Estado del pedido ${code} actualizado a ${nextLabel}${toastSuffix}`);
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
      setConfirmReason('');
    }
  };

  const handleSelectStatus = (order, nextStatus) => {
    const currentStatus = String(order.estado || '').toUpperCase();
    const targetStatus = String(nextStatus || '').toUpperCase();
    if (!targetStatus || targetStatus === currentStatus) return;

    if (TERMINAL_ORDER_STATUSES.has(targetStatus)) {
      setConfirmReason('');
      setPendingConfirm({ order, nextStatus: targetStatus });
      return;
    }

    applyStatusUpdate(order, targetStatus);
  };

  const openRescheduleModal = (order) => {
    const todayIso = getTodayIsoLocal();
    const currentDelivery = String(order.fecha_entrega || '').split('T')[0];
    setRescheduleTarget(order);
    setRescheduleDate(currentDelivery && currentDelivery >= todayIso ? currentDelivery : todayIso);
    setRescheduleReason('');
    setRescheduleError('');
  };

  const handleSubmitReschedule = async (e) => {
    e.preventDefault();
    if (!rescheduleTarget) return;
    const todayIso = getTodayIsoLocal();
    if (!rescheduleDate) {
      setRescheduleError('Selecciona una nueva fecha de entrega.');
      return;
    }
    if (rescheduleDate < todayIso) {
      setRescheduleError('La nueva fecha de entrega no puede ser anterior a hoy.');
      return;
    }

    const code =
      rescheduleTarget.codigo_pedido ||
      `AG-${String(rescheduleTarget.pedido_id).padStart(4, '0')}`;

    try {
      setUpdatingOrderId(rescheduleTarget.pedido_id);
      setRescheduleError('');
      setError('');
      const result = await rescheduleOrder(
        rescheduleTarget.pedido_id,
        rescheduleDate,
        rescheduleReason || null,
        token
      );
      const updated = result && result.pedido ? result.pedido : result;
      const whatsappNotification = result?.whatsapp_notification || null;
      const merged = updated
        ? { ...rescheduleTarget, ...updated }
        : {
            ...rescheduleTarget,
            fecha_entrega: rescheduleDate,
            esta_vencido: false,
            dias_retraso: 0
          };
      const { bannerSuffix, toastSuffix } = formatWhatsAppNotificationSummary(whatsappNotification);

      setOrders((prev) =>
        prev.map((item) => (item.pedido_id === rescheduleTarget.pedido_id ? merged : item))
      );

      setBanner({
        title: `Entrega del pedido ${code} reprogramada`,
        detail: `Nueva fecha de entrega: ${formatOrderDate(rescheduleDate)}.${bannerSuffix}`
      });
      if (onShowToast) {
        onShowToast(
          `Pedido ${code} reprogramado para el ${formatOrderDate(rescheduleDate)}${toastSuffix}`
        );
      }
      setRescheduleTarget(null);
      setRescheduleReason('');
    } catch (err) {
      const msg = err.message || 'No se pudo reprogramar la fecha de entrega.';
      setRescheduleError(msg);
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const handleExpireUnpaidOrders = async () => {
    try {
      setExpiringUnpaid(true);
      setError('');
      const result = await expireUnpaidOrders(token);
      const cancelledMap = new Map(
        (result.cancelled_orders || []).map((ord) => [ord.pedido_id, ord])
      );
      if (cancelledMap.size > 0) {
        setOrders((prev) =>
          prev.map((item) =>
            cancelledMap.has(item.pedido_id) ? { ...item, ...cancelledMap.get(item.pedido_id) } : item
          )
        );
      }
      const n = result.cancelled_count || 0;
      setBanner({
        title:
          n > 0
            ? `Se cancelaron ${n} ${n === 1 ? 'pedido impago vencido' : 'pedidos impagos vencidos'}`
            : 'Sin pedidos impagos por cancelar',
        detail:
          n > 0
            ? 'Solo se cancelaron pedidos con pago en línea no aprobado cuya fecha de entrega ya pasó.'
            : 'No se encontraron pedidos vencidos pendientes de pago en Mercado Pago.'
      });
      if (onShowToast) {
        onShowToast(
          n > 0
            ? `${n} ${n === 1 ? 'pedido impago vencido cancelado' : 'pedidos impagos vencidos cancelados'}`
            : 'No hay pedidos impagos vencidos.'
        );
      }
    } catch (err) {
      const msg = err.message || 'No se pudieron cancelar los pedidos impagos vencidos.';
      setError(msg);
    } finally {
      setExpiringUnpaid(false);
    }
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

          {/* Alerta operativa de pedidos vencidos */}
          {counts.VENCIDOS > 0 && (
            <section
              className="admin-overdue-alert-banner"
              id="orders-overdue-alert"
              role="region"
              aria-label="Alerta de pedidos con entrega vencida"
            >
              <div className="admin-overdue-alert-copy">
                <strong className="admin-overdue-alert-title">
                  {counts.VENCIDOS === 1
                    ? '1 pedido tiene la fecha de entrega vencida'
                    : `${counts.VENCIDOS} pedidos tienen la fecha de entrega vencida`}
                </strong>
                <p className="admin-overdue-alert-desc">
                  Revisa estos encargos para entregarlos, reprogramar su fecha de recogida o cerrarlos con motivo.
                </p>
              </div>
              <div className="admin-overdue-alert-actions">
                <button
                  type="button"
                  id="btn-filter-overdue-banner"
                  className="admin-btn admin-btn-primary"
                  onClick={() => setStatusTab('VENCIDOS')}
                >
                  Ver vencidos ({counts.VENCIDOS})
                </button>
                {counts.VENCIDOS_IMPAGOS_MP > 0 && (
                  <button
                    type="button"
                    id="btn-expire-unpaid-orders"
                    className="admin-btn admin-btn-secondary"
                    disabled={expiringUnpaid}
                    onClick={handleExpireUnpaidOrders}
                  >
                    {expiringUnpaid
                      ? 'Cancelando impagos...'
                      : `Cancelar impagos vencidos (${counts.VENCIDOS_IMPAGOS_MP})`}
                  </button>
                )}
              </div>
            </section>
          )}

          {/* Métricas de pedidos */}
          <section className="admin-metrics-grid admin-orders-metrics-grid" aria-label="Resumen de pedidos">
            <div className="admin-metric-card" id="metric-orders-in-progress">
              <div className="admin-metric-indicator">
                <span className="admin-metric-number" id="count-orders-in-progress">
                  {counts.EN_CURSO}
                </span>
                <span className="admin-metric-label">En curso</span>
              </div>
              <p className="admin-metric-hint">
                {counts.VENCIDOS > 0
                  ? `${counts.VENCIDOS} ${counts.VENCIDOS === 1 ? 'vencido' : 'vencidos'} · ${counts.HOY} para hoy`
                  : 'En preparación y listos para recoger'}
              </p>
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
                id="tab-orders-overdue"
                aria-selected={statusTab === 'VENCIDOS'}
                className={`admin-tab-btn ${counts.VENCIDOS > 0 ? 'is-alert' : ''} ${statusTab === 'VENCIDOS' ? 'is-active' : ''}`}
                onClick={() => setStatusTab('VENCIDOS')}
              >
                Vencidos ({counts.VENCIDOS})
              </button>
              <button
                type="button"
                role="tab"
                id="tab-orders-today"
                aria-selected={statusTab === 'HOY'}
                className={`admin-tab-btn ${statusTab === 'HOY' ? 'is-active' : ''}`}
                onClick={() => setStatusTab('HOY')}
              >
                Entregas hoy ({counts.HOY})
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
              {(paymentFilter || dateFilter) && (
                <button
                  type="button"
                  className="admin-dashboard-chip"
                  id="btn-clear-extra-filters"
                  onClick={() => {
                    setPaymentFilter('');
                    setDateFilter('');
                  }}
                >
                  Limpiar filtro ({dateFilter || `Pago ${paymentFilter.toLowerCase()}`}) ×
                </button>
              )}
              <select
                id="select-orders-sort"
                className="admin-orders-status-select admin-orders-sort-select"
                aria-label="Ordenar pedidos"
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value)}
              >
                <option value="operativo">Prioridad operativa</option>
                <option value="entrega_desc">Entrega más lejana</option>
                <option value="pedido_desc">Pedido más reciente</option>
              </select>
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
                      const delivery = getOrderDeliveryInfo(order);

                      return (
                        <tr
                          key={order.pedido_id}
                          id={`admin-order-row-${order.pedido_id}`}
                          className={`admin-order-row ${delivery.isOverdue ? 'is-overdue' : ''} ${delivery.isDueToday ? 'is-due-today' : ''}`}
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
                          <td>
                            <div className="admin-orders-delivery-cell">
                              <span>{formatOrderDate(order.fecha_entrega)}</span>
                              {delivery.isOverdue && (
                                <span
                                  className="status-pill status-badge-overdue"
                                  data-testid={`overdue-badge-${order.pedido_id}`}
                                >
                                  Vencido · hace {delivery.daysOverdue}{' '}
                                  {delivery.daysOverdue === 1 ? 'día' : 'días'}
                                </span>
                              )}
                              {!delivery.isOverdue && delivery.isDueToday && (
                                <span className="status-pill status-badge-today">
                                  Entrega hoy
                                </span>
                              )}
                              {order.fecha_entrega_original && (
                                <span className="admin-orders-customer-meta">
                                  Original: {formatOrderDate(order.fecha_entrega_original)}
                                </span>
                              )}
                            </div>
                          </td>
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
                            <div className="admin-orders-actions-cell">
                              <button
                                type="button"
                                className="btn-view-order-detail"
                                id={`btn-admin-order-detail-${order.pedido_id}`}
                                onClick={() => handleNav(`/admin/pedidos/${order.pedido_id}`)}
                              >
                                Ver detalle
                              </button>
                              {!isTerminal && (
                                <button
                                  type="button"
                                  className="btn-reschedule-order"
                                  id={`btn-admin-order-reschedule-${order.pedido_id}`}
                                  disabled={isUpdating}
                                  onClick={() => openRescheduleModal(order)}
                                >
                                  Reprogramar
                                </button>
                              )}
                            </div>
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

            {pendingConfirm.nextStatus === 'CANCELADO' &&
              String(pendingConfirm.order.estado_pago || '').toUpperCase() === 'APROBADO' && (
                <div className="admin-modal-warning-box" role="alert" id="modal-refund-warning">
                  Este pedido cuenta con pago <strong>aprobado en Mercado Pago</strong>. Recuerda gestionar el reembolso correspondiente al cliente.
                </div>
              )}

            {pendingConfirm.nextStatus === 'ENTREGADO' &&
              String(pendingConfirm.order.pago || '').toUpperCase() === 'TRANSFERENCIA' &&
              String(pendingConfirm.order.estado_pago || '').toUpperCase() !== 'APROBADO' && (
                <div className="admin-modal-warning-box" role="alert" id="modal-unpaid-delivery-warning">
                  Atención: el pago en línea (Mercado Pago) de este pedido <strong>aún no figura como aprobado</strong>. Confirma antes de entregarlo.
                </div>
              )}

            {pendingConfirm.nextStatus === 'CANCELADO' && (
              <div className="admin-modal-field">
                <label htmlFor="select-cancel-reason">Motivo de cierre (opcional)</label>
                <select
                  id="select-cancel-reason"
                  className="admin-orders-status-select"
                  value={confirmReason}
                  onChange={(e) => setConfirmReason(e.target.value)}
                >
                  {CANCEL_REASON_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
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
                  setConfirmReason('');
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
                  applyStatusUpdate(
                    pendingConfirm.order,
                    pendingConfirm.nextStatus,
                    confirmReason
                  )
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

      {/* Modal de reprogramación de fecha de entrega */}
      {rescheduleTarget && (
        <div
          className="admin-modal-backdrop"
          id="reschedule-order-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reschedule-order-modal-title"
        >
          <form
            className="admin-modal-card"
            id="reschedule-order-modal"
            onSubmit={handleSubmitReschedule}
          >
            <span className="admin-modal-eyebrow">REPROGRAMAR ENTREGA</span>
            <h2 className="admin-modal-title" id="reschedule-order-modal-title">
              Reprogramar pedido{' '}
              {rescheduleTarget.codigo_pedido ||
                `AG-${String(rescheduleTarget.pedido_id).padStart(4, '0')}`}
            </h2>
            <p className="admin-modal-desc">
              Elige la nueva fecha de recogida acordada con el cliente. Se conservará la fecha original en el historial y se enviará aviso por WhatsApp si está configurado.
            </p>

            <div className="admin-modal-field">
              <label htmlFor="input-reschedule-date">Nueva fecha de entrega *</label>
              <input
                type="date"
                id="input-reschedule-date"
                className="admin-modal-input"
                min={getTodayIsoLocal()}
                value={rescheduleDate}
                onChange={(e) => setRescheduleDate(e.target.value)}
                required
              />
            </div>

            <div className="admin-modal-field">
              <label htmlFor="input-reschedule-reason">Motivo o nota (opcional)</label>
              <input
                type="text"
                id="input-reschedule-reason"
                className="admin-modal-input"
                placeholder="Ej. Cliente solicitó recoger al día siguiente"
                maxLength={500}
                value={rescheduleReason}
                onChange={(e) => setRescheduleReason(e.target.value)}
              />
            </div>

            {rescheduleError && (
              <p className="admin-dashboard-range-error" role="alert" id="reschedule-order-error">
                {rescheduleError}
              </p>
            )}

            <div className="admin-modal-actions">
              <button
                type="button"
                className="admin-btn admin-btn-secondary admin-modal-btn"
                id="btn-cancel-reschedule"
                disabled={updatingOrderId === rescheduleTarget.pedido_id}
                onClick={() => setRescheduleTarget(null)}
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="admin-btn admin-btn-primary admin-modal-btn"
                id="btn-confirm-reschedule"
                disabled={updatingOrderId === rescheduleTarget.pedido_id}
              >
                {updatingOrderId === rescheduleTarget.pedido_id
                  ? 'Guardando...'
                  : 'Guardar nueva fecha'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default AdminOrdersPage;
