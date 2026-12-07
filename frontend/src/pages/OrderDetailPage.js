import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowLeft, ChefHat } from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { AdminSidebar } from '../components/AdminSidebar';
import { AdminTopBar } from '../components/AdminTopBar';
import { useAuth } from '../context/AuthContext';
import { useAccessibleDialog } from '../hooks/useAccessibleDialog';
import { fetchOrderById, updateOrderStatus } from '../services/orderService';
import {
  createMercadoPagoPreference,
  confirmMercadoPagoPayment,
  redirectToCheckout,
  getPaymentStatusInfo,
  getPaymentMethodLabel,
} from '../services/paymentService';
import { formatOrderDate, formatPrice, getStatusInfo } from './OrdersPage';
import { ORDER_STATUS_OPTIONS, TERMINAL_ORDER_STATUSES } from './AdminOrdersPage';
import {
  modalOverlayVariants,
  modalContentVariants,
  getAccessibleVariants,
} from '../utils/motionPresets';
import styles from './OrderDetailPage.module.css';
import adminStyles from './AdminShared.module.css';

function getStatusBannerCaption(estado) {
  const s = String(estado || '').toUpperCase();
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

function getStatusStyleClass(badgeClass) {
  if (badgeClass === 'status-badge-ready') return styles.statusReady;
  if (badgeClass === 'status-badge-delivered') return styles.statusDelivered;
  if (badgeClass === 'status-badge-cancelled') return styles.statusCancelled;
  return styles.statusPreparing;
}

function getPaymentStyleClass(badgeClass) {
  const raw = String(badgeClass || '').toLowerCase();
  if (raw.includes('approved') || raw.includes('paid') || raw.includes('delivered')) {
    return styles.statusDelivered;
  }
  if (raw.includes('rejected') || raw.includes('cancelled') || raw.includes('error')) {
    return styles.statusCancelled;
  }
  return styles.statusPreparing;
}

export function OrderDetailPage({
  orderId,
  cartCount = 0,
  onOpenCart,
  onNavigate,
  isAdminView = false,
  onShowToast,
}) {
  const { user, token, isAuthenticated } = useAuth();
  const shouldReduceMotion = useReducedMotion();

  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedStatus, setSelectedStatus] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [statusFeedback, setStatusFeedback] = useState(null);
  const [confirmTerminalStatus, setConfirmTerminalStatus] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [paymentFeedback, setPaymentFeedback] = useState(null);
  const [initiatingPayment, setInitiatingPayment] = useState(false);

  const handleCloseConfirmModal = useCallback(() => {
    setConfirmTerminalStatus(null);
    setCancelReason('');
  }, []);

  const confirmDialogRef = useAccessibleDialog(
    Boolean(confirmTerminalStatus),
    handleCloseConfirmModal
  );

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

        if (!silent && typeof window !== 'undefined' && window.location.search) {
          const searchParams = new URLSearchParams(window.location.search);
          const rawPaymentId =
            searchParams.get('payment_id') ||
            searchParams.get('collection_id') ||
            '';
          const cleanedPaymentId =
            rawPaymentId && rawPaymentId.trim().toLowerCase() !== 'null'
              ? rawPaymentId.trim()
              : '';
          const mpReturn = (searchParams.get('mp_return') || '')
            .trim()
            .toLowerCase();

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
                setSelectedStatus(
                  String(confirmedOrder.estado || '').toUpperCase()
                );
                return;
              }
            } catch {
              // Continuar cargando el pedido desde el backend
            }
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
      if (
        typeof document !== 'undefined' &&
        document.visibilityState === 'hidden'
      ) {
        return;
      }
      loadOrder(true);
    };

    window.addEventListener('focus', handleRefresh);
    document.addEventListener('visibilitychange', handleRefresh);

    return () => {
      isMounted = false;
      window.removeEventListener('focus', handleRefresh);
      document.removeEventListener('visibilitychange', handleRefresh);
    };
  }, [orderId, token, isAuthenticated]);

  const handlePayWithMercadoPago = async () => {
    if (!order) return;
    try {
      setInitiatingPayment(true);
      setPaymentFeedback(null);
      const pref = await createMercadoPagoPreference(order.pedido_id, token);
      if (!pref || !pref.checkout_url) {
        throw new Error(
          'Mercado Pago no devolvió una URL de checkout válida.'
        );
      }
      redirectToCheckout(pref.checkout_url);
    } catch (err) {
      const msg =
        err.message || 'No se pudo iniciar el pago con Mercado Pago.';
      setPaymentFeedback({ type: 'error', text: msg });
      if (onShowToast) onShowToast(msg, 'error');
      setInitiatingPayment(false);
    }
  };

  const executeStatusUpdate = async (targetStatus, motivo = '') => {
    if (!order) return;
    const code =
      order.codigo_pedido || `AG-${String(order.pedido_id).padStart(4, '0')}`;
    const label = getStatusInfo(targetStatus).label;

    try {
      setUpdatingStatus(true);
      setStatusFeedback(null);
      const cleanMotivo =
        targetStatus === 'CANCELADO' ? String(motivo || '').trim() : '';
      const result = cleanMotivo
        ? await updateOrderStatus(
            order.pedido_id,
            targetStatus,
            token,
            cleanMotivo
          )
        : await updateOrderStatus(order.pedido_id, targetStatus, token);
      const updated = result && result.pedido ? result.pedido : result;
      const merged = updated
        ? { ...order, ...updated }
        : { ...order, estado: targetStatus };

      setOrder(merged);
      setSelectedStatus(String(merged.estado || targetStatus).toUpperCase());
      setStatusFeedback({
        type: 'success',
        text: `Estado actualizado a "${label}". El cambio ya se refleja en el perfil del cliente.`,
      });
      if (onShowToast) {
        onShowToast(`Estado del pedido ${code} actualizado a ${label}`);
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
      setCancelReason('');
    }
  };

  const handleRequestStatusUpdate = () => {
    if (!order || !selectedStatus) return;
    const currentUpper = String(order.estado || '').toUpperCase();
    const nextUpper = String(selectedStatus).toUpperCase();
    if (nextUpper === currentUpper) return;

    if (TERMINAL_ORDER_STATUSES.has(nextUpper)) {
      setCancelReason('');
      setConfirmTerminalStatus(nextUpper);
      return;
    }

    executeStatusUpdate(nextUpper);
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

  const overlayMotion = getAccessibleVariants(
    modalOverlayVariants,
    shouldReduceMotion
  );
  const contentMotion = getAccessibleVariants(
    modalContentVariants,
    shouldReduceMotion
  );

  if (!isAuthenticated) {
    return null;
  }

  if (loading) {
    const loadingMain = (
      <main id="main-content" tabIndex={-1} className={styles.main}>
        <div className={styles.container}>
          <div className={styles.loadingBox}>
            <div className={styles.spinner} />
            <p>Cargando detalles del pedido...</p>
            <span className={styles.infoHint}>
              Consultando la información más reciente de tu encargo...
            </span>
          </div>

          <div className={styles.skeletonWrap} aria-hidden="true">
            <div className={`${styles.skeletonCard} az-skeleton`} />
            <div className={`${styles.skeletonCard} az-skeleton`} />
          </div>
        </div>
      </main>
    );

    if (useAdminShell) {
      return (
        <div className={adminStyles.shell}>
          <AdminSidebar currentSection="pedidos" onNavigate={handleNav} />
          <div className={adminStyles.mainArea}>
            <AdminTopBar
              breadcrumb="Panel de gestión / Pedidos e historial / Detalle"
              onNavigate={handleNav}
            />
            {loadingMain}
          </div>
        </div>
      );
    }

    return (
      <div className={styles.page}>
        <Navbar
          cartCount={cartCount}
          onOpenCart={onOpenCart}
          onNavigate={onNavigate}
        />
        {loadingMain}
      </div>
    );
  }

  if (error || !order) {
    const backPath = useAdminShell ? '/admin/pedidos' : '/pedidos';
    const backLabel = useAdminShell
      ? 'Volver a Pedidos e historial'
      : 'Volver a Mis pedidos';
    const notFoundMain = (
      <main id="main-content" tabIndex={-1} className={styles.main}>
        <div className={styles.container}>
          <div className={styles.notFoundBox}>
            <h1 className={styles.infoTitle}>Pedido no encontrado</h1>
            <p className={styles.subtitle}>
              {error || 'No se encontró la información del pedido solicitado.'}
            </p>
            <button
              type="button"
              className={styles.backBtn}
              onClick={() => handleNav(backPath)}
            >
              <ArrowLeft size={16} strokeWidth={2} aria-hidden="true" />
              <span>{backLabel}</span>
            </button>
          </div>
        </div>
      </main>
    );

    if (useAdminShell) {
      return (
        <div className={adminStyles.shell}>
          <AdminSidebar currentSection="pedidos" onNavigate={handleNav} />
          <div className={adminStyles.mainArea}>
            <AdminTopBar
              breadcrumb="Panel de gestión / Pedidos e historial / Detalle"
              onNavigate={handleNav}
            />
            {notFoundMain}
          </div>
        </div>
      );
    }

    return (
      <div className={styles.page}>
        <Navbar
          cartCount={cartCount}
          onOpenCart={onOpenCart}
          onNavigate={onNavigate}
        />
        {notFoundMain}
      </div>
    );
  }

  const currentStatusUpper = String(order.estado || '').toUpperCase();
  const isTerminalStatus = TERMINAL_ORDER_STATUSES.has(currentStatusUpper);
  const st = getStatusInfo(currentStatusUpper);
  const pagoUpper = String(order.pago || '').toUpperCase();
  const isOnlinePayment = pagoUpper === 'TRANSFERENCIA';
  const estadoPagoUpper = String(order.estado_pago || '').toUpperCase();
  const paymentStatusInfo = isOnlinePayment
    ? getPaymentStatusInfo(estadoPagoUpper)
    : null;
  const canPayOnlineNow =
    isOnlinePayment &&
    !useAdminShell &&
    !isTerminalStatus &&
    (estadoPagoUpper === 'PENDIENTE' || estadoPagoUpper === 'RECHAZADO');
  const formattedCode =
    order.codigo_pedido || `AG-${String(order.pedido_id).padStart(4, '0')}`;
  const buyerName =
    order.cliente_nombre || (user ? user.nombre || user.email : 'Cliente');
  const backPath = useAdminShell ? '/admin/pedidos' : '/pedidos';
  const backLabel = useAdminShell
    ? 'Volver a Pedidos e historial'
    : 'Volver a Mis pedidos';

  const detailMainContent = (
    <main id="main-content" tabIndex={-1} className={styles.main}>
      <div className={styles.container}>
        <button
          type="button"
          className={styles.backBtn}
          id="back-to-orders-btn"
          onClick={() => handleNav(backPath)}
        >
          <ArrowLeft size={16} strokeWidth={2} aria-hidden="true" />
          <span>{backLabel}</span>
        </button>

        {/* Encabezado */}
        <div className={styles.header}>
          <div className={styles.headerTexts}>
            <span className={styles.eyebrow}>
              CADA DETALLE, HECHO CON CARIÑO
            </span>
            <h1 className={styles.title}>Pedido {formattedCode}</h1>
            <p className={styles.subtitle}>
              Tu selección y los detalles de entrega, en un solo lugar.
            </p>
          </div>

          <span
            className={`${styles.statusPill} ${getStatusStyleClass(st.badgeClass)}`}
          >
            {st.label}
          </span>
        </div>

        {/* Banner de estado */}
        <div className={styles.bannerCard}>
          <div className={styles.bannerIconCircle} aria-hidden="true">
            <ChefHat size={24} strokeWidth={1.85} aria-hidden="true" />
          </div>

          <div className={styles.bannerInfo}>
            <h2 className={styles.bannerHeadline}>{st.label}</h2>
            <p className={styles.bannerCaption}>
              {getStatusBannerCaption(currentStatusUpper)}
            </p>
          </div>

          <div className={styles.bannerDateBox}>
            <span className={styles.registeredLabel}>ENTREGA REGISTRADA</span>
            <strong className={styles.registeredDate}>
              {formatOrderDate(order.fecha_entrega)}
            </strong>
          </div>
        </div>

        {/* Acción de pago en línea */}
        {(paymentFeedback || canPayOnlineNow) && (
          <section
            className={styles.paymentActionCard}
            id="order-payment-section"
            aria-label="Estado y pago en línea"
          >
            {paymentFeedback && (
              <p
                id="order-payment-feedback"
                role={paymentFeedback.type === 'error' ? 'alert' : 'status'}
                className={`${styles.feedbackBanner} ${
                  paymentFeedback.type === 'error'
                    ? styles.feedbackError
                    : styles.feedbackSuccess
                }`}
              >
                {paymentFeedback.text}
              </p>
            )}

            {canPayOnlineNow && (
              <div className={styles.paymentCtaRow}>
                <div>
                  <h3 className={styles.paymentCtaTitle}>
                    {estadoPagoUpper === 'RECHAZADO'
                      ? 'Reintentar pago en línea'
                      : 'Completa el pago de tu pedido'}
                  </h3>
                  <p className={styles.paymentCtaDesc}>
                    Paga con tarjeta de débito, crédito o transferencia SPEI a
                    través de Mercado Pago.
                  </p>
                </div>
                <button
                  type="button"
                  id="btn-pay-mercadopago"
                  className={styles.payBtn}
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
            className={styles.adminStatusCard}
            id="admin-order-status-control"
            aria-label="Gestión de estado del pedido"
          >
            <div className={styles.adminStatusHeader}>
              <div>
                <h3 className={styles.adminStatusTitle}>
                  Actualizar estado del pedido
                </h3>
                <p className={styles.adminStatusDesc}>
                  Los cambios se guardan inmediatamente y se reflejan en el
                  perfil del cliente.
                </p>
              </div>

              {!isTerminalStatus ? (
                <div className={styles.adminStatusControls}>
                  <select
                    id="detail-order-status-select"
                    className={styles.statusSelect}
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
                    className={styles.primaryBtn}
                    disabled={
                      updatingStatus ||
                      !selectedStatus ||
                      selectedStatus === currentStatusUpper
                    }
                    onClick={handleRequestStatusUpdate}
                  >
                    {updatingStatus ? 'Actualizando...' : 'Actualizar estado'}
                  </button>
                </div>
              ) : (
                <p className={styles.terminalMsg} id="detail-order-terminal-msg">
                  Este pedido está finalizado y no admite cambios de estado.
                </p>
              )}
            </div>

            {statusFeedback && (
              <p
                id="detail-status-feedback"
                role={statusFeedback.type === 'error' ? 'alert' : 'status'}
                className={`${styles.feedbackBanner} ${
                  statusFeedback.type === 'error'
                    ? styles.feedbackError
                    : styles.feedbackSuccess
                }`}
              >
                {statusFeedback.text}
              </p>
            )}
          </section>
        )}

        {/* Información general */}
        <div className={styles.infoCard}>
          <h3 className={styles.infoTitle}>Información del pedido</h3>

          <div className={styles.infoGridRow}>
            <div className={styles.infoCell}>
              <span className={styles.infoLabel}>Cuenta del comprador</span>
              <strong className={styles.infoValue}>{buyerName}</strong>
            </div>

            <div className={styles.infoCell}>
              <span className={styles.infoLabel}>Fecha de pedido</span>
              <strong className={styles.infoValue}>
                {formatOrderDate(order.fecha_pedido)}
              </strong>
            </div>

            <div className={styles.infoCell}>
              <span className={styles.infoLabel}>Fecha de entrega</span>
              <strong className={styles.infoValue}>
                {formatOrderDate(order.fecha_entrega)}
              </strong>
            </div>
          </div>

          <div className={styles.separator} />

          <div className={styles.infoGridRow}>
            <div className={styles.infoCell}>
              <span className={styles.infoLabel}>Lugar de entrega</span>
              <strong className={styles.infoValue}>
                {order.lugar_entrega || 'Panadería'}
              </strong>
              <span className={styles.infoHint}>Recogida sin costo</span>
            </div>

            <div className={styles.infoCell}>
              <span className={styles.infoLabel}>Método de pago</span>
              <strong className={styles.infoValue}>
                {getPaymentMethodLabel(order.pago)}
              </strong>
              {isOnlinePayment ? (
                <div className={styles.paymentMeta}>
                  {paymentStatusInfo && (
                    <span
                      id="order-payment-status-badge"
                      className={`${styles.statusPill} ${getPaymentStyleClass(paymentStatusInfo.badgeClass)}`}
                    >
                      {paymentStatusInfo.label}
                    </span>
                  )}
                  {order.mp_payment_id && (
                    <span className={styles.infoHint}>
                      Referencia MP: #{order.mp_payment_id}
                    </span>
                  )}
                </div>
              ) : pagoUpper === 'EFECTIVO' ? (
                <span className={styles.infoHint}>
                  Pago al recoger en panadería.
                </span>
              ) : null}
            </div>

            <div className={styles.infoCell}>
              <span className={styles.infoLabel}>Contenido del pedido</span>
              <strong className={styles.infoValue}>
                {totalProductos}{' '}
                {totalProductos === 1 ? 'producto' : 'productos'} ·{' '}
                {totalPiezas} {totalPiezas === 1 ? 'pieza' : 'piezas'}
              </strong>
              <span className={styles.infoHint}>
                Importes en pesos mexicanos (MXN).
              </span>
            </div>
          </div>
        </div>

        {/* Productos del pedido */}
        <div className={styles.itemsSection}>
          <div className={styles.itemsHeader}>
            <h2 className={styles.itemsTitle}>Lo que elegiste</h2>
            <span className={styles.itemsSubtitle}>
              Personalización conservada por producto
            </span>
          </div>

          <div className={styles.itemsTableHeader}>
            <span>PRODUCTO</span>
            <span className={styles.alignCenter}>CANTIDAD</span>
            <span className={styles.alignRight}>PRECIO UNITARIO</span>
            <span className={styles.alignRight}>IMPORTE</span>
          </div>

          <div className={styles.itemsBody}>
            {items.map((item, idx) => {
              const isCustomized =
                item.sabor ||
                item.topping ||
                item.relleno ||
                item.notas ||
                item.producto_es_personalizable;

              const saborVal = item.sabor
                ? item.sabor.opcion || item.sabor.sabor || item.sabor
                : null;
              const toppingVal = item.topping
                ? item.topping.opcion || item.topping.topping || item.topping
                : null;
              const rellenoVal = item.relleno
                ? item.relleno.opcion || item.relleno.relleno || item.relleno
                : null;
              const notasVal = item.notas || null;

              const itemSubtotal =
                item.subtotal || item.cantidad * item.precio_unitario;
              const tag =
                item.producto_categoria === 'SALADO'
                  ? 'Pan salado'
                  : 'Pan dulce';
              const tagFull =
                isCustomized && (saborVal || toppingVal || rellenoVal)
                  ? `${tag} · Personalizado`
                  : tag;

              let breakdownNote = 'Sin personalización';
              if (isCustomized && (saborVal || toppingVal || rellenoVal)) {
                const basePrice =
                  item.producto_precio_base || item.precio_unitario;
                if (toppingVal && toppingVal !== 'Sin topping') {
                  breakdownNote = `Base $${basePrice.toFixed(2)} + topping ${toppingVal} $3.00`;
                } else {
                  breakdownNote = `Base $${basePrice.toFixed(2)}`;
                }
              }

              return (
                <div
                  key={item.detalle_pedido_id || idx}
                  className={styles.itemCard}
                >
                  <div className={styles.itemMainRow}>
                    <div className={styles.itemIdentity}>
                      <img
                        src={
                          item.producto_imagen_url || '/images/placeholder.svg'
                        }
                        alt={item.producto_nombre || 'Pan artesanal'}
                        className={styles.itemPhoto}
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = '/images/placeholder.svg';
                        }}
                      />
                      <div className={styles.itemTextInfo}>
                        <h3 className={styles.itemName}>
                          {item.producto_nombre || 'Pan artesanal'}
                        </h3>
                        <span className={styles.itemTag}>{tagFull}</span>
                        <span className={styles.itemBreakdown}>
                          {breakdownNote}
                        </span>
                      </div>
                    </div>

                    <span className={styles.itemQty}>{item.cantidad}</span>
                    <span className={styles.itemPrice}>
                      {formatPrice(item.precio_unitario)}
                    </span>
                    <span className={styles.itemSubtotal}>
                      {formatPrice(itemSubtotal)}
                    </span>
                  </div>

                  <div className={styles.itemCustomizationBox}>
                    <div className={styles.customOptionsRow}>
                      <div className={styles.customOptField}>
                        <span className={styles.optLabel}>Sabor</span>
                        <strong className={styles.optVal}>
                          {saborVal || 'No aplica'}
                        </strong>
                      </div>
                      <div className={styles.customOptField}>
                        <span className={styles.optLabel}>Topping</span>
                        <strong className={styles.optVal}>
                          {toppingVal || 'No aplica'}
                        </strong>
                      </div>
                      <div className={styles.customOptField}>
                        <span className={styles.optLabel}>Relleno</span>
                        <strong className={styles.optVal}>
                          {rellenoVal || 'No aplica'}
                        </strong>
                      </div>
                    </div>

                    <div className={styles.customNotesField}>
                      <span className={styles.optLabel}>Notas específicas</span>
                      <p className={styles.notesText}>
                        {notasVal || 'Sin notas adicionales.'}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Cierre financiero */}
        <div className={styles.closingRow}>
          <div className={styles.closingQuoteCard}>
            <h3 className={styles.closingQuoteTitle}>
              Un pequeño gusto. Un gran momento.
            </h3>
            <p className={styles.closingQuoteDesc}>
              La fecha de entrega y el estado <strong>{st.label}</strong> se
              muestran tal como están registrados.
            </p>
          </div>

          <aside className={styles.closingTotalCard}>
            <div className={styles.totalCalcLine}>
              <span>
                Subtotal · {totalPiezas}{' '}
                {totalPiezas === 1 ? 'pieza' : 'piezas'}
              </span>
              <span className={styles.calcVal}>
                {formatPrice(order.monto_total)}
              </span>
            </div>

            <div className={styles.totalCalcLine}>
              <span>Recogida en panadería</span>
              <span className={`${styles.calcVal} ${styles.valFree}`}>
                Sin costo
              </span>
            </div>

            <div className={styles.separator} />

            <div className={styles.grandLine}>
              <span className={styles.grandTitle}>Total general</span>
              <strong className={styles.grandVal}>
                {formatPrice(order.monto_total)}{' '}
                <span className={styles.currencyPill}>MXN</span>
              </strong>
            </div>
          </aside>
        </div>
      </div>
    </main>
  );

  const confirmModal = (
    <AnimatePresence>
      {confirmTerminalStatus && (
        <motion.div
          key="detail-confirm-modal-backdrop"
          ref={confirmDialogRef}
          tabIndex={-1}
          className={styles.modalBackdrop}
          id="detail-confirm-status-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="detail-confirm-status-modal-title"
          variants={overlayMotion}
          initial="hidden"
          animate="visible"
          exit="exit"
        >
          <motion.div
            key="detail-confirm-modal-card"
            className={styles.modalCard}
            id="detail-confirm-status-modal"
            variants={contentMotion}
            initial="hidden"
            animate="visible"
            exit="exit"
          >
            <span className={styles.eyebrow}>CONFIRMAR CAMBIO DE ESTADO</span>
            <h2
              className={styles.modalTitle}
              id="detail-confirm-status-modal-title"
            >
              ¿Marcar pedido {formattedCode} como{' '}
              {getStatusInfo(confirmTerminalStatus).label}?
            </h2>
            <p className={styles.modalDesc}>
              Los pedidos marcados como <strong>Entregado</strong> o{' '}
              <strong>Cancelado</strong> quedan finalizados y no podrán volver a
              cambiar de estado.
            </p>

            {confirmTerminalStatus === 'CANCELADO' && (
              <div className={styles.reasonGroup}>
                <label
                  htmlFor="detail-cancel-order-reason-input"
                  className={styles.reasonLabel}
                >
                  Motivo de cancelación (opcional)
                </label>
                <input
                  id="detail-cancel-order-reason-input"
                  type="text"
                  className={styles.reasonInput}
                  placeholder="Ej. Producto agotado o solicitud del cliente"
                  maxLength={200}
                  value={cancelReason}
                  disabled={updatingStatus}
                  onChange={(e) => setCancelReason(e.target.value)}
                />
              </div>
            )}

            <div className={styles.modalActions}>
              <button
                type="button"
                className={styles.secondaryBtn}
                id="btn-detail-cancel-status"
                disabled={updatingStatus}
                onClick={() => {
                  setConfirmTerminalStatus(null);
                  setCancelReason('');
                }}
              >
                Cancelar
              </button>
              <button
                type="button"
                className={styles.primaryBtn}
                id="btn-detail-confirm-status"
                disabled={updatingStatus}
                onClick={() =>
                  executeStatusUpdate(confirmTerminalStatus, cancelReason)
                }
              >
                {updatingStatus ? 'Actualizando...' : 'Confirmar cambio'}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  if (useAdminShell) {
    return (
      <div className={adminStyles.shell}>
        <AdminSidebar currentSection="pedidos" onNavigate={handleNav} />
        <div className={adminStyles.mainArea}>
          <AdminTopBar
            breadcrumb={`Panel de gestión / Pedidos e historial / ${formattedCode}`}
            onNavigate={handleNav}
          />
          {detailMainContent}
          <footer className={adminStyles.footer}>
            <span>Las Glorias de Azomalli · Gestión artesanal</span>
            <span>MXN</span>
          </footer>
        </div>
        {confirmModal}
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <Navbar
        cartCount={cartCount}
        onOpenCart={onOpenCart}
        onNavigate={onNavigate}
      />
      {detailMainContent}
      <footer className={styles.footer}>
        <span className={styles.footerTitle}>De nuestras manos a tu mesa.</span>
        <span className={styles.footerCredits}>
          Las Glorias de Azomalli · MXN
        </span>
      </footer>
      {confirmModal}
    </div>
  );
}

export default OrderDetailPage;
