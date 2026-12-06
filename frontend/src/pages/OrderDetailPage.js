import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Navbar } from '../components/Navbar';
import { AdminSidebar } from '../components/AdminSidebar';
import { AdminTopBar } from '../components/AdminTopBar';
import { useAuth } from '../context/AuthContext';
import {
  fetchOrderById,
  updateOrderStatus,
  rescheduleOrder,
  formatWhatsAppNotificationSummary
} from '../services/orderService';
import {
  createMercadoPagoPreference,
  confirmMercadoPagoPayment,
  redirectToCheckout,
  getPaymentStatusInfo,
  getPaymentMethodLabel
} from '../services/paymentService';
import { formatOrderDate, formatPrice, getStatusInfo } from './OrdersPage';
import { ORDER_STATUS_OPTIONS, TERMINAL_ORDER_STATUSES } from './AdminOrdersPage';

function getTodayIsoLocal() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getStatusBannerCaption(estado, order = null) {
  const s = String(estado || '').toUpperCase();
  const isOverdue = order?.esta_vencido === true;
  if (isOverdue && s === 'LISTO_PARA_RECOGER') {
    return 'Tu pedido estuvo listo para la fecha acordada y aún no se registra su entrega. Comunícate con la panadería para coordinar la recogida.';
  }
  if (isOverdue && s === 'PENDIENTE') {
    return 'La fecha de entrega marcada ya pasó. Comunícate con la panadería para confirmar o reprogramar tu encargo.';
  }
  if (s === 'LISTO_PARA_RECOGER') {
    return 'Tu pedido ya está listo para recoger en panadería.';
  }
  if (s === 'ENTREGADO') {
    return 'Este pedido ya fue entregado. ¡Gracias por tu preferencia!';
  }
  if (s === 'CANCELADO') {
    return 'Este pedido fue cancelado.';
  }
  return 'Tu pedido está siendo preparado con cariño en nuestro obrador.';
}

export function OrderDetailPage({
  orderId,
  cartCount = 0,
  onOpenCart,
  onNavigate,
  isAdminView = false,
  onShowToast
}) {
  const { user, token, isAuthenticated } = useAuth();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedStatus, setSelectedStatus] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [statusFeedback, setStatusFeedback] = useState(null); // { type: 'success' | 'error', text: string }
  const [confirmTerminalStatus, setConfirmTerminalStatus] = useState(null);
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleReason, setRescheduleReason] = useState('');
  const [rescheduleError, setRescheduleError] = useState('');
  const [paymentFeedback, setPaymentFeedback] = useState(null); // { type: 'success' | 'info' | 'error', text: string }
  const [initiatingPayment, setInitiatingPayment] = useState(false);

  const isAdmin = Boolean(user?.rol === 'ADMINISTRADOR');
  const useAdminShell = Boolean(isAdminView && isAdmin);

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
    if (!isAuthenticated) {
      handleNav('/login');
    }
  }, [isAuthenticated, handleNav]);

  useEffect(() => {
    if (!isAuthenticated) return;
    let isMounted = true;
    const numericId = parseInt(String(orderId || '').replace(/\D/g, ''), 10);

    async function loadOrder(silent = false) {
      try {
        if (!silent) {
          setLoading(true);
          setError(null);
        }

        if (!numericId) {
          if (!silent && isMounted) {
            setError('Identificador de pedido no válido.');
          }
          return;
        }

        // Si el navegador retorna de Mercado Pago con ?payment_id=... (o collection_id),
        // verificar el estado real del pago en el backend antes de mostrar el pedido.
        if (!silent && typeof window !== 'undefined' && window.location.search) {
          const searchParams = new URLSearchParams(window.location.search);
          const rawPaymentId =
            searchParams.get('payment_id') || searchParams.get('collection_id') || '';
          const cleanedPaymentId =
            rawPaymentId && rawPaymentId.trim().toLowerCase() !== 'null'
              ? rawPaymentId.trim()
              : '';
          const mpReturn = (searchParams.get('mp_return') || '').trim().toLowerCase();

          if (cleanedPaymentId || mpReturn) {
            window.history.replaceState({}, '', window.location.pathname);
          }

          if (cleanedPaymentId) {
            try {
              const confirmRes = await confirmMercadoPagoPayment(
                numericId,
                cleanedPaymentId,
                token
              );
              const confirmedOrder = confirmRes?.pedido || null;
              if (isMounted && confirmedOrder) {
                setOrder(confirmedOrder);
                setSelectedStatus(String(confirmedOrder.estado || '').toUpperCase());
                const ep = String(confirmedOrder.estado_pago || '').toUpperCase();
                if (ep === 'APROBADO') {
                  const msg = 'Pago confirmado por Mercado Pago.';
                  setPaymentFeedback({ type: 'success', text: msg });
                  if (onShowToast) onShowToast(msg);
                } else if (ep === 'RECHAZADO') {
                  const msg = 'El pago fue rechazado por Mercado Pago. Puedes intentarlo nuevamente.';
                  setPaymentFeedback({ type: 'error', text: msg });
                  if (onShowToast) onShowToast(msg, 'error');
                } else if (ep === 'PENDIENTE') {
                  const msg = 'Tu pago está pendiente de acreditación en Mercado Pago.';
                  setPaymentFeedback({ type: 'info', text: msg });
                } else if (ep === 'REEMBOLSADO') {
                  setPaymentFeedback({
                    type: 'info',
                    text: 'El pago de este pedido se encuentra reembolsado.'
                  });
                }
                return;
              }
            } catch (confirmErr) {
              if (isMounted) {
                const errMsg =
                  confirmErr.message || 'No se pudo verificar el pago con Mercado Pago.';
                setPaymentFeedback({ type: 'error', text: errMsg });
                if (onShowToast) onShowToast(errMsg, 'error');
              }
            }
          } else if (mpReturn === 'failure' && isMounted) {
            setPaymentFeedback({
              type: 'error',
              text: 'El pago en Mercado Pago no se completó. Puedes intentarlo nuevamente desde aquí.'
            });
          }
        }

        const apiOrder = await fetchOrderById(numericId, token);
        if (isMounted) {
          if (apiOrder) {
            setOrder(apiOrder);
            setSelectedStatus(String(apiOrder.estado || '').toUpperCase());
          } else if (!silent) {
            setError('Pedido no encontrado.');
          }
        }
      } catch (err) {
        if (isMounted && !silent) {
          setError(err.message || 'Error al cargar el pedido.');
        }
      } finally {
        if (isMounted && !silent) setLoading(false);
      }
    }

    loadOrder(false);

    const handleRefresh = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      loadOrder(true);
    };

    window.addEventListener('focus', handleRefresh);
    document.addEventListener('visibilitychange', handleRefresh);

    return () => {
      isMounted = false;
      window.removeEventListener('focus', handleRefresh);
      document.removeEventListener('visibilitychange', handleRefresh);
    };
  }, [orderId, token, isAuthenticated, onShowToast]);

  const handlePayWithMercadoPago = async () => {
    if (!order) return;
    try {
      setInitiatingPayment(true);
      setPaymentFeedback(null);
      const pref = await createMercadoPagoPreference(order.pedido_id, token);
      if (!pref || !pref.checkout_url) {
        throw new Error('Mercado Pago no devolvió una URL de checkout válida.');
      }
      redirectToCheckout(pref.checkout_url);
    } catch (err) {
      const msg = err.message || 'No se pudo iniciar el pago con Mercado Pago.';
      setPaymentFeedback({ type: 'error', text: msg });
      if (onShowToast) onShowToast(msg, 'error');
      setInitiatingPayment(false);
    }
  };

  const executeStatusUpdate = async (targetStatus) => {
    if (!order) return;
    const code = order.codigo_pedido || `AG-${String(order.pedido_id).padStart(4, '0')}`;
    const label = getStatusInfo(targetStatus).label;

    try {
      setUpdatingStatus(true);
      setStatusFeedback(null);
      const result = await updateOrderStatus(order.pedido_id, targetStatus, token);
      const updated = result && result.pedido ? result.pedido : result;
      const whatsappNotification = result?.whatsapp_notification || null;
      const merged = updated ? { ...order, ...updated } : { ...order, estado: targetStatus };
      const { bannerSuffix, toastSuffix } = formatWhatsAppNotificationSummary(whatsappNotification);

      setOrder(merged);
      setSelectedStatus(String(merged.estado || targetStatus).toUpperCase());
      setStatusFeedback({
        type: 'success',
        text: `Estado actualizado a "${label}". El cambio ya se refleja en el perfil del cliente.${bannerSuffix}`
      });
      if (onShowToast) {
        onShowToast(`Estado del pedido ${code} actualizado a ${label}${toastSuffix}`);
      }
    } catch (err) {
      const msg = err.message || 'No se pudo actualizar el estado del pedido.';
      setStatusFeedback({ type: 'error', text: msg });
      if (onShowToast) {
        onShowToast(msg);
      }
    } finally {
      setUpdatingStatus(false);
      setConfirmTerminalStatus(null);
    }
  };

  const handleRequestStatusUpdate = () => {
    if (!order || !selectedStatus) return;
    const currentUpper = String(order.estado || '').toUpperCase();
    const nextUpper = String(selectedStatus).toUpperCase();
    if (nextUpper === currentUpper) return;

    if (TERMINAL_ORDER_STATUSES.has(nextUpper)) {
      setConfirmTerminalStatus(nextUpper);
      return;
    }

    executeStatusUpdate(nextUpper);
  };

  const handleOpenReschedule = () => {
    if (!order) return;
    const todayIso = getTodayIsoLocal();
    const currentDelivery = String(order.fecha_entrega || '').split('T')[0];
    setRescheduleDate(currentDelivery && currentDelivery >= todayIso ? currentDelivery : todayIso);
    setRescheduleReason('');
    setRescheduleError('');
    setRescheduleOpen(true);
  };

  const handleSubmitReschedule = async (e) => {
    e.preventDefault();
    if (!order) return;
    const todayIso = getTodayIsoLocal();
    if (!rescheduleDate) {
      setRescheduleError('Selecciona una nueva fecha de entrega.');
      return;
    }
    if (rescheduleDate < todayIso) {
      setRescheduleError('La nueva fecha de entrega no puede ser anterior a hoy.');
      return;
    }

    const code = order.codigo_pedido || `AG-${String(order.pedido_id).padStart(4, '0')}`;
    try {
      setUpdatingStatus(true);
      setRescheduleError('');
      setStatusFeedback(null);
      const result = await rescheduleOrder(
        order.pedido_id,
        rescheduleDate,
        rescheduleReason || null,
        token
      );
      const updated = result && result.pedido ? result.pedido : result;
      const whatsappNotification = result?.whatsapp_notification || null;
      const merged = updated
        ? { ...order, ...updated }
        : { ...order, fecha_entrega: rescheduleDate, esta_vencido: false, dias_retraso: 0 };
      const { bannerSuffix, toastSuffix } = formatWhatsAppNotificationSummary(whatsappNotification);

      setOrder(merged);
      setRescheduleOpen(false);
      setRescheduleReason('');
      setStatusFeedback({
        type: 'success',
        text: `Entrega reprogramada para el ${formatOrderDate(rescheduleDate)}.${bannerSuffix}`
      });
      if (onShowToast) {
        onShowToast(
          `Pedido ${code} reprogramado para el ${formatOrderDate(rescheduleDate)}${toastSuffix}`
        );
      }
    } catch (err) {
      const msg = err.message || 'No se pudo reprogramar la fecha de entrega.';
      setRescheduleError(msg);
    } finally {
      setUpdatingStatus(false);
    }
  };

  const items = useMemo(() => {
    if (!order || !order.detalles) return [];
    return order.detalles;
  }, [order]);

  const totalPiezas = useMemo(() => {
    if (!order) return 0;
    if (order.total_piezas) return order.total_piezas;
    return items.reduce((acc, d) => acc + (d.cantidad || 1), 0);
  }, [order, items]);

  const totalProductos = items.length;

  if (!isAuthenticated) {
    return null;
  }

  if (loading) {
    const loadingMain = (
      <main className="order-detail-main">
        <div className="order-detail-container loading-state">
          <div className="order-detail-loading-box">
            <div className="order-detail-spinner" />
            <p className="order-detail-loading-text">Cargando detalles del pedido...</p>
            <span className="order-detail-loading-subtext">
              Consultando la información más reciente de tu encargo...
            </span>
          </div>

          <div className="order-detail-skeleton-wrapper" aria-hidden="true">
            <div className="skeleton-line skeleton-back-btn" />
            <div className="skeleton-line skeleton-title" />
            <div className="skeleton-card skeleton-banner" />
            <div className="skeleton-card skeleton-info" />
            <div className="skeleton-card skeleton-items" />
          </div>
        </div>
      </main>
    );

    if (useAdminShell) {
      return (
        <div className="admin-page-container">
          <AdminSidebar currentSection="pedidos" onNavigate={handleNav} />
          <div className="admin-main-area">
            <AdminTopBar breadcrumb="Panel de gestión / Pedidos e historial / Detalle" onNavigate={handleNav} />
            {loadingMain}
          </div>
        </div>
      );
    }

    return (
      <div className="azomalli-app order-detail-view">
        <Navbar cartCount={cartCount} onOpenCart={onOpenCart} onNavigate={onNavigate} />
        {loadingMain}
      </div>
    );
  }

  if (error || !order) {
    const backPath = useAdminShell ? '/admin/pedidos' : '/pedidos';
    const backLabel = useAdminShell ? 'Volver a Pedidos e historial' : 'Volver a Mis pedidos';
    const notFoundMain = (
      <main className="order-detail-main">
        <div className="order-detail-container not-found-state">
          <h2>Pedido no encontrado</h2>
          <p>{error || 'No se encontró la información del pedido solicitado.'}</p>
          <button
            type="button"
            className="btn-back-to-orders"
            onClick={() => handleNav(backPath)}
          >
            {backLabel}
          </button>
        </div>
      </main>
    );

    if (useAdminShell) {
      return (
        <div className="admin-page-container">
          <AdminSidebar currentSection="pedidos" onNavigate={handleNav} />
          <div className="admin-main-area">
            <AdminTopBar breadcrumb="Panel de gestión / Pedidos e historial / Detalle" onNavigate={handleNav} />
            {notFoundMain}
          </div>
        </div>
      );
    }

    return (
      <div className="azomalli-app order-detail-view">
        <Navbar cartCount={cartCount} onOpenCart={onOpenCart} onNavigate={onNavigate} />
        {notFoundMain}
      </div>
    );
  }

  const currentStatusUpper = String(order.estado || '').toUpperCase();
  const isTerminalStatus = TERMINAL_ORDER_STATUSES.has(currentStatusUpper);
  const isOrderOverdue = order.esta_vencido === true;
  const isDueToday = order.vence_hoy === true && !isOrderOverdue;
  const daysOverdue = Number(order.dias_retraso) || 0;
  const st = getStatusInfo(currentStatusUpper);
  const pagoUpper = String(order.pago || '').toUpperCase();
  const isOnlinePayment = pagoUpper === 'TRANSFERENCIA';
  const estadoPagoUpper = String(order.estado_pago || '').toUpperCase();
  const paymentStatusInfo = isOnlinePayment ? getPaymentStatusInfo(estadoPagoUpper) : null;
  const hasUnpaidOnlineBalance =
    isOnlinePayment &&
    !isTerminalStatus &&
    (estadoPagoUpper === 'PENDIENTE' || estadoPagoUpper === 'RECHAZADO');
  const canPayOnlineNow = hasUnpaidOnlineBalance && !useAdminShell && !isOrderOverdue;
  const isPaymentBlockedByOverdue = hasUnpaidOnlineBalance && !useAdminShell && isOrderOverdue;
  const formattedCode = order.codigo_pedido || `AG-${String(order.pedido_id).padStart(4, '0')}`;
  const buyerName =
    order.cliente_nombre ||
    (user ? user.nombre || user.email : 'Cliente');
  const backPath = useAdminShell ? '/admin/pedidos' : '/pedidos';
  const backLabel = useAdminShell ? 'Volver a Pedidos e historial' : 'Volver a Mis pedidos';

  const detailMainContent = (
    <main className="order-detail-main">
      <div className="order-detail-container">
        {/* Enlace Volver (Figma 81:1847) */}
        <button
          type="button"
          className="btn-back-to-orders"
          id="back-to-orders-btn"
          onClick={() => handleNav(backPath)}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="19" y1="12" x2="5" y2="12"></line>
            <polyline points="12 19 5 12 12 5"></polyline>
          </svg>
          <span>{backLabel}</span>
        </button>

        {/* Encabezado del pedido (Figma 81:1850) */}
        <div className="order-detail-header">
          <div className="order-header-texts">
            <span className="order-detail-eyebrow">CADA DETALLE, HECHO CON CARIÑO</span>
            <h1 className="order-detail-title">Pedido {formattedCode}</h1>
            <p className="order-detail-subtitle">
              Tu selección y los detalles de entrega, en un solo lugar.
            </p>
          </div>

          <div className="order-header-status-badge">
            <span className={`status-pill ${st.badgeClass}`}>{st.label}</span>
          </div>
        </div>

        {/* Estado de preparación / Banner de seguimiento (Figma 81:1857) */}
        <div className={`order-status-banner-card ${isOrderOverdue ? 'is-overdue' : ''}`}>
          <div className="chef-icon-circle">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#9C291D" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M6 13.8a4.5 4.5 0 1 1 8.2-2.6 4.5 4.5 0 0 1 7.8 3.8A4.5 4.5 0 0 1 18 19H6a4 4 0 0 1 0-8c.3 0 .7 0 1 .1"></path>
              <line x1="6" y1="19" x2="18" y2="19"></line>
            </svg>
          </div>

          <div className="status-banner-info">
            <div className="status-banner-headline-row">
              <h2 className="status-banner-headline">{st.label}</h2>
              {isOrderOverdue && (
                <span className="status-pill status-badge-overdue" id="detail-overdue-badge">
                  Fecha vencida{daysOverdue > 0 ? ` · hace ${daysOverdue} ${daysOverdue === 1 ? 'día' : 'días'}` : ''}
                </span>
              )}
              {isDueToday && (
                <span className="status-pill status-badge-today">Entrega hoy</span>
              )}
            </div>
            <p className="status-banner-caption">
              {getStatusBannerCaption(currentStatusUpper, order)}
            </p>
          </div>

          <div className="status-banner-date-box">
            <span className="registered-delivery-label">ENTREGA REGISTRADA</span>
            <strong className="registered-delivery-date">
              {formatOrderDate(order.fecha_entrega)}
            </strong>
            {order.fecha_entrega_original && (
              <span className="info-cell-hint" id="detail-original-delivery-date">
                Original: {formatOrderDate(order.fecha_entrega_original)}
              </span>
            )}
          </div>
        </div>

        {/* Aviso cuando el pago en línea está bloqueado por fecha vencida */}
        {isPaymentBlockedByOverdue && (
          <section
            className="order-payment-action-card order-overdue-payment-card"
            id="order-overdue-payment-blocked"
            role="alert"
            aria-label="Pago en línea pausado por fecha vencida"
          >
            <h3 className="order-payment-cta-title">Pago en línea pausado por fecha vencida</h3>
            <p className="order-payment-cta-desc">
              La fecha de entrega de este pedido ({formatOrderDate(order.fecha_entrega)}) ya pasó. Por tu seguridad no es posible procesarlo en Mercado Pago hasta que la panadería reprograme una nueva fecha o realices un nuevo pedido.
            </p>
          </section>
        )}

        {/* Aviso y acción de pago en línea con Mercado Pago */}
        {(paymentFeedback || canPayOnlineNow) && (
          <section
            className="order-payment-action-card"
            id="order-payment-section"
            aria-label="Estado y pago en línea"
          >
            {paymentFeedback && (
              <p
                id="order-payment-feedback"
                role={paymentFeedback.type === 'error' ? 'alert' : 'status'}
                className={`order-payment-feedback is-${paymentFeedback.type}`}
              >
                {paymentFeedback.text}
              </p>
            )}

            {canPayOnlineNow && (
              <div className="order-payment-cta-row">
                <div className="order-payment-cta-copy">
                  <h3 className="order-payment-cta-title">
                    {estadoPagoUpper === 'RECHAZADO'
                      ? 'Reintentar pago en línea'
                      : 'Completa el pago de tu pedido'}
                  </h3>
                  <p className="order-payment-cta-desc">
                    Paga con tarjeta de débito, crédito o transferencia SPEI a través de Mercado Pago.
                  </p>
                </div>
                <button
                  type="button"
                  id="btn-pay-mercadopago"
                  className="btn-pay-mercadopago"
                  disabled={initiatingPayment}
                  onClick={handlePayWithMercadoPago}
                >
                  {initiatingPayment
                    ? 'Redirigiendo a Mercado Pago...'
                    : 'Pagar ahora con Mercado Pago'}
                </button>
              </div>
            )}
          </section>
        )}

        {/* Gestión de estado para ADMINISTRADOR */}
        {isAdmin && (
          <section
            className="admin-order-detail-status-card"
            id="admin-order-status-control"
            aria-label="Gestión de estado del pedido"
          >
            <div className="admin-order-detail-status-header">
              <div>
                <h3 className="admin-order-detail-status-title">Actualizar estado del pedido</h3>
                <p className="admin-order-detail-status-desc">
                  Los cambios se guardan inmediatamente y se reflejan en el perfil del cliente.
                </p>
              </div>
              {!isTerminalStatus ? (
                <div className="admin-order-detail-status-controls">
                  <select
                    id="detail-order-status-select"
                    className="admin-orders-status-select"
                    aria-label="Nuevo estado del pedido"
                    value={selectedStatus || currentStatusUpper}
                    disabled={updatingStatus}
                    onChange={(e) => setSelectedStatus(e.target.value)}
                  >
                    {ORDER_STATUS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    id="btn-update-order-status"
                    className="admin-btn admin-btn-primary"
                    disabled={
                      updatingStatus ||
                      !selectedStatus ||
                      selectedStatus === currentStatusUpper
                    }
                    onClick={handleRequestStatusUpdate}
                  >
                    {updatingStatus ? 'Actualizando...' : 'Actualizar estado'}
                  </button>
                  <button
                    type="button"
                    id="btn-open-reschedule-order"
                    className="admin-btn admin-btn-secondary"
                    disabled={updatingStatus}
                    onClick={handleOpenReschedule}
                  >
                    Reprogramar fecha
                  </button>
                </div>
              ) : (
                <p className="admin-order-detail-terminal-msg" id="detail-order-terminal-msg">
                  Este pedido está finalizado y no admite cambios de estado.
                </p>
              )}
            </div>

            {statusFeedback && (
              <p
                id="detail-status-feedback"
                role={statusFeedback.type === 'error' ? 'alert' : 'status'}
                className={`admin-order-detail-status-feedback ${
                  statusFeedback.type === 'error' ? 'is-error' : 'is-success'
                }`}
              >
                {statusFeedback.text}
              </p>
            )}
          </section>
        )}

          {/* Información general (Figma 81:1866) */}
          <div className="order-info-card">
            <h3 className="order-info-title">Información del pedido</h3>

            <div className="order-info-grid-row">
              <div className="info-cell">
                <span className="info-cell-label">Cuenta del comprador</span>
                <strong className="info-cell-value">{buyerName}</strong>
              </div>

              <div className="info-cell">
                <span className="info-cell-label">Fecha de pedido</span>
                <strong className="info-cell-value">{formatOrderDate(order.fecha_pedido)}</strong>
              </div>

              <div className="info-cell">
                <span className="info-cell-label">Fecha de entrega</span>
                <strong className="info-cell-value">{formatOrderDate(order.fecha_entrega)}</strong>
              </div>
            </div>

            <div className="info-card-separator" />

            <div className="order-info-grid-row">
              <div className="info-cell">
                <span className="info-cell-label">Lugar de entrega</span>
                <strong className="info-cell-value">{order.lugar_entrega || 'Panadería'}</strong>
                <span className="info-cell-hint">Recogida sin costo</span>
              </div>

              <div className="info-cell">
                <span className="info-cell-label">Método de pago</span>
                <strong className="info-cell-value">{getPaymentMethodLabel(order.pago)}</strong>
                {isOnlinePayment ? (
                  <div className="order-payment-meta">
                    {paymentStatusInfo && (
                      <span
                        id="order-payment-status-badge"
                        className={`status-pill payment-status-pill ${paymentStatusInfo.badgeClass}`}
                      >
                        {paymentStatusInfo.label}
                      </span>
                    )}
                    {order.mp_payment_id && (
                      <span className="info-cell-hint">
                        Referencia MP: #{order.mp_payment_id}
                      </span>
                    )}
                  </div>
                ) : pagoUpper === 'EFECTIVO' ? (
                  <span className="info-cell-hint">Pago al recoger en panadería.</span>
                ) : null}
              </div>

              <div className="info-cell">
                <span className="info-cell-label">Contenido del pedido</span>
                <strong className="info-cell-value">
                  {totalProductos} {totalProductos === 1 ? 'producto' : 'productos'} · {totalPiezas} {totalPiezas === 1 ? 'pieza' : 'piezas'}
                </strong>
                <span className="info-cell-hint">Importes en pesos mexicanos (MXN).</span>
              </div>
            </div>
          </div>

          {/* Lo que elegiste / Productos del pedido (Figma 81:1892) */}
          <div className="order-items-section">
            <div className="items-section-header">
              <h2 className="items-section-title">Lo que elegiste</h2>
              <span className="items-section-subtitle">Personalización conservada por producto</span>
            </div>

            <div className="items-table-header">
              <span className="col-prod">PRODUCTO</span>
              <span className="col-qty">CANTIDAD</span>
              <span className="col-price">PRECIO UNITARIO</span>
              <span className="col-subtotal">IMPORTE</span>
            </div>

            <div className="items-table-body">
              {items.map((item, idx) => {
                const isCustomized =
                  item.sabor ||
                  item.topping ||
                  item.relleno ||
                  item.notas ||
                  item.producto_es_personalizable;

                const saborVal = item.sabor ? item.sabor.opcion || item.sabor.sabor || item.sabor : null;
                const toppingVal = item.topping ? item.topping.opcion || item.topping.topping || item.topping : null;
                const rellenoVal = item.relleno ? item.relleno.opcion || item.relleno.relleno || item.relleno : null;
                const notasVal = item.notas || null;

                const itemSubtotal = item.subtotal || (item.cantidad * item.precio_unitario);
                const tag = item.producto_categoria === 'SALADO' ? 'Pan salado' : 'Pan dulce';
                const tagFull = isCustomized && (saborVal || toppingVal || rellenoVal) ? `${tag} · Personalizado` : tag;

                // Cálculo visual de desglose base + extras reales almacenados
                let breakdownNote = 'Sin personalización';
                if (isCustomized && (saborVal || toppingVal || rellenoVal)) {
                  const basePrice = Number(item.producto_precio_base ?? item.precio_unitario ?? 0);
                  const extrasParts = [];
                  const saborExtra = Number(item.sabor?.extra || 0);
                  const toppingExtra = Number(item.topping?.extra || 0);
                  const rellenoExtra = Number(item.relleno?.extra || 0);
                  if (saborVal && saborExtra > 0) {
                    extrasParts.push(`sabor ${saborVal} +$${saborExtra.toFixed(2)}`);
                  }
                  if (toppingVal && toppingVal !== 'Sin topping' && toppingExtra > 0) {
                    extrasParts.push(`topping ${toppingVal} +$${toppingExtra.toFixed(2)}`);
                  }
                  if (rellenoVal && rellenoVal !== 'Sin relleno' && rellenoExtra > 0) {
                    extrasParts.push(`relleno ${rellenoVal} +$${rellenoExtra.toFixed(2)}`);
                  }
                  breakdownNote =
                    extrasParts.length > 0
                      ? `Base $${basePrice.toFixed(2)} · ${extrasParts.join(' · ')}`
                      : `Base $${basePrice.toFixed(2)}`;
                }

                return (
                  <div key={item.detalle_pedido_id || idx} className="order-item-card">
                    <div className="item-main-row">
                      <div className="item-identity-cell">
                        <img
                          src={item.producto_imagen_url || '/images/placeholder.svg'}
                          alt={item.producto_nombre || 'Pan artesanal'}
                          className="item-photo"
                          onError={(e) => {
                            e.currentTarget.onerror = null;
                            e.currentTarget.src = '/images/placeholder.svg';
                          }}
                        />
                        <div className="item-text-info">
                          <h4 className="item-name">{item.producto_nombre || 'Pan artesanal'}</h4>
                          <span className="item-tag-text">{tagFull}</span>
                          <span className="item-breakdown-text">{breakdownNote}</span>
                        </div>
                      </div>

                      <span className="item-qty-cell">{item.cantidad}</span>
                      <span className="item-price-cell">{formatPrice(item.precio_unitario)}</span>
                      <span className="item-subtotal-cell">{formatPrice(itemSubtotal)}</span>
                    </div>

                    {/* Caja de personalización del renglón */}
                    <div className="item-customization-box">
                      <div className="custom-options-row">
                        <div className="custom-opt-field">
                          <span className="opt-label">Sabor</span>
                          <strong className="opt-val">{saborVal || 'No aplica'}</strong>
                        </div>
                        <div className="custom-opt-field">
                          <span className="opt-label">Topping</span>
                          <strong className="opt-val">{toppingVal || 'No aplica'}</strong>
                        </div>
                        <div className="custom-opt-field">
                          <span className="opt-label">Relleno</span>
                          <strong className="opt-val">{rellenoVal || 'No aplica'}</strong>
                        </div>
                      </div>

                      <div className="custom-notes-field">
                        <span className="opt-label">Notas específicas</span>
                        <p className="notes-val-text">
                          {notasVal || 'Sin notas adicionales.'}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Cierre del pedido (Figma 81:1976) */}
          <div className="order-closing-row">
            <div className="closing-quote-card">
              <h3 className="closing-quote-title">Un pequeño gusto. Un gran momento.</h3>
              <p className="closing-quote-desc">
                La fecha de entrega y el estado{' '}
                <strong>{st.label}</strong> se muestran tal como están registrados.
              </p>
            </div>

            <aside className="closing-total-card">
              <div className="total-calc-line">
                <span className="calc-title">Subtotal · {totalPiezas} {totalPiezas === 1 ? 'pieza' : 'piezas'}</span>
                <span className="calc-val">{formatPrice(order.monto_total)}</span>
              </div>

              <div className="total-calc-line">
                <span className="calc-title">Recogida en panadería</span>
                <span className="calc-val val-free">Sin costo</span>
              </div>

              <div className="total-card-separator" />

              <div className="total-grand-line">
                <span className="grand-title">Total general</span>
                <strong className="grand-val">
                  {formatPrice(order.monto_total)} <span className="currency-pill">MXN</span>
                </strong>
              </div>
            </aside>
          </div>
        </div>
      </main>
  );

  const confirmModal = confirmTerminalStatus ? (
    <div
      className="admin-modal-backdrop"
      id="detail-confirm-status-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="detail-confirm-status-modal-title"
    >
      <div className="admin-modal-card" id="detail-confirm-status-modal">
        <span className="admin-modal-eyebrow">CONFIRMAR CAMBIO DE ESTADO</span>
        <h2 className="admin-modal-title" id="detail-confirm-status-modal-title">
          ¿Marcar pedido {formattedCode} como {getStatusInfo(confirmTerminalStatus).label}?
        </h2>
        <p className="admin-modal-desc">
          Los pedidos marcados como <strong>Entregado</strong> o{' '}
          <strong>Cancelado</strong> quedan finalizados y no podrán volver a cambiar de estado.
        </p>

        <div className="admin-modal-actions">
          <button
            type="button"
            className="admin-btn admin-btn-secondary admin-modal-btn"
            id="btn-detail-cancel-status"
            disabled={updatingStatus}
            onClick={() => setConfirmTerminalStatus(null)}
          >
            Cancelar
          </button>
          <button
            type="button"
            className="admin-btn admin-btn-primary admin-modal-btn"
            id="btn-detail-confirm-status"
            disabled={updatingStatus}
            onClick={() => executeStatusUpdate(confirmTerminalStatus)}
          >
            {updatingStatus ? 'Actualizando...' : 'Confirmar cambio'}
          </button>
        </div>
      </div>
    </div>
  ) : null;

  const rescheduleModal = rescheduleOpen ? (
    <div
      className="admin-modal-backdrop"
      id="detail-reschedule-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="detail-reschedule-modal-title"
    >
      <form
        className="admin-modal-card"
        id="detail-reschedule-modal"
        onSubmit={handleSubmitReschedule}
      >
        <span className="admin-modal-eyebrow">REPROGRAMAR ENTREGA</span>
        <h2 className="admin-modal-title" id="detail-reschedule-modal-title">
          Reprogramar pedido {formattedCode}
        </h2>
        <p className="admin-modal-desc">
          Selecciona la nueva fecha de recogida acordada con el cliente. La fecha original quedará registrada.
        </p>

        <div className="admin-modal-field">
          <label htmlFor="detail-reschedule-date">Nueva fecha de entrega *</label>
          <input
            type="date"
            id="detail-reschedule-date"
            className="admin-modal-input"
            min={getTodayIsoLocal()}
            value={rescheduleDate}
            onChange={(e) => setRescheduleDate(e.target.value)}
            required
          />
        </div>

        <div className="admin-modal-field">
          <label htmlFor="detail-reschedule-reason">Motivo o nota (opcional)</label>
          <input
            type="text"
            id="detail-reschedule-reason"
            className="admin-modal-input"
            placeholder="Ej. Reagendado con el cliente"
            maxLength={500}
            value={rescheduleReason}
            onChange={(e) => setRescheduleReason(e.target.value)}
          />
        </div>

        {rescheduleError && (
          <p className="admin-dashboard-range-error" role="alert" id="detail-reschedule-error">
            {rescheduleError}
          </p>
        )}

        <div className="admin-modal-actions">
          <button
            type="button"
            className="admin-btn admin-btn-secondary admin-modal-btn"
            id="btn-detail-cancel-reschedule"
            disabled={updatingStatus}
            onClick={() => setRescheduleOpen(false)}
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="admin-btn admin-btn-primary admin-modal-btn"
            id="btn-detail-confirm-reschedule"
            disabled={updatingStatus}
          >
            {updatingStatus ? 'Guardando...' : 'Guardar nueva fecha'}
          </button>
        </div>
      </form>
    </div>
  ) : null;

  if (useAdminShell) {
    return (
      <div className="admin-page-container">
        <AdminSidebar currentSection="pedidos" onNavigate={handleNav} />
        <div className="admin-main-area">
          <AdminTopBar
            breadcrumb={`Panel de gestión / Pedidos e historial / ${formattedCode}`}
            onNavigate={handleNav}
          />
          {detailMainContent}
          <footer className="admin-footer">
            <span className="admin-footer-craft">
              Las Glorias de Azomalli · Gestión artesanal
            </span>
            <span className="admin-footer-currency">MXN</span>
          </footer>
        </div>
        {confirmModal}
        {rescheduleModal}
      </div>
    );
  }

  return (
    <div className="azomalli-app order-detail-view">
      <Navbar cartCount={cartCount} onOpenCart={onOpenCart} onNavigate={onNavigate} />
      {detailMainContent}
      <footer className="order-detail-footer">
        <span className="footer-title">De nuestras manos a tu mesa.</span>
        <span className="footer-credits">Las Glorias de Azomalli · MXN</span>
      </footer>
      {confirmModal}
      {rescheduleModal}
    </div>
  );
}

export default OrderDetailPage;