import React, { useState, useMemo } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  CalendarCheck,
  Check,
  AlertCircle,
} from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { useAuth } from '../context/AuthContext';
import {
  createMercadoPagoPreference,
  redirectToCheckout,
} from '../services/paymentService';
import {
  fadeInUpVariants,
  getAccessibleVariants,
} from '../utils/motionPresets';
import styles from './CheckoutPage.module.css';

const DAYS_NAMES = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

const MONTHS_NAMES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

function formatDateSpanish(dateObj) {
  if (!dateObj) return '';
  const dayNames = [
    'Domingo',
    'Lunes',
    'Martes',
    'Miércoles',
    'Jueves',
    'Viernes',
    'Sábado',
  ];
  const dayName = dayNames[dateObj.getDay()];
  const dayNum = dateObj.getDate();
  const monthName = MONTHS_NAMES[dateObj.getMonth()].toLowerCase();
  const year = dateObj.getFullYear();
  return `${dayName} ${dayNum} de ${monthName} de ${year}`;
}

export function CheckoutPage({
  cart = [],
  totalCount = 0,
  totalAmount = 0,
  onOpenCart,
  onNavigate,
  onCompleteOrder,
  onShowToast,
}) {
  const { user, token } = useAuth();
  const shouldReduceMotion = useReducedMotion();

  const today = useMemo(() => new Date(), []);

  const [selectedDate, setSelectedDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 4);
    return d;
  });

  const [currentViewDate, setCurrentViewDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 4);
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });

  const [paymentMethod, setPaymentMethod] = useState('EFECTIVO');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [orderConfirmed, setOrderConfirmed] = useState(null);
  const [paymentFailure, setPaymentFailure] = useState(null);

  const calendarDays = useMemo(() => {
    const year = currentViewDate.getFullYear();
    const month = currentViewDate.getMonth();

    const firstDayIndex = new Date(year, month, 1).getDay();
    const adjustedFirstDay = firstDayIndex === 0 ? 6 : firstDayIndex - 1;

    const totalDaysInMonth = new Date(year, month + 1, 0).getDate();
    const days = [];

    const prevMonthDays = new Date(year, month, 0).getDate();
    for (let i = adjustedFirstDay - 1; i >= 0; i--) {
      days.push({
        dayNumber: prevMonthDays - i,
        isCurrentMonth: false,
        date: new Date(year, month - 1, prevMonthDays - i),
        isPast: true,
      });
    }

    const todayZero = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate()
    );

    for (let i = 1; i <= totalDaysInMonth; i++) {
      const d = new Date(year, month, i);
      const isPast = d < todayZero;
      const isToday = d.getTime() === todayZero.getTime();
      const isAvailable = !isPast;

      days.push({
        dayNumber: i,
        isCurrentMonth: true,
        date: d,
        isPast,
        isToday,
        isAvailable,
      });
    }

    const remaining = (7 - (days.length % 7)) % 7;
    for (let i = 1; i <= remaining; i++) {
      days.push({
        dayNumber: i,
        isCurrentMonth: false,
        date: new Date(year, month + 1, i),
        isPast: false,
      });
    }

    return days;
  }, [currentViewDate, today]);

  const handlePrevMonth = () => {
    setCurrentViewDate(
      new Date(
        currentViewDate.getFullYear(),
        currentViewDate.getMonth() - 1,
        1
      )
    );
  };

  const handleNextMonth = () => {
    setCurrentViewDate(
      new Date(
        currentViewDate.getFullYear(),
        currentViewDate.getMonth() + 1,
        1
      )
    );
  };

  const handleSelectDay = (day) => {
    if (!day.isCurrentMonth || !day.isAvailable) return;
    setSelectedDate(day.date);
  };

  const handleConfirmOrder = async () => {
    if (!selectedDate) {
      if (onShowToast)
        onShowToast(
          'Por favor selecciona una fecha de entrega en el calendario',
          'error'
        );
      return;
    }

    if (cart.length === 0) {
      if (onShowToast) onShowToast('Tu carrito está vacío', 'error');
      return;
    }

    setIsSubmitting(true);
    try {
      const isoDate = `${selectedDate.getFullYear()}-${String(
        selectedDate.getMonth() + 1
      ).padStart(2, '0')}-${String(selectedDate.getDate()).padStart(2, '0')}`;

      const result = await onCompleteOrder({
        fecha_entrega: isoDate,
        lugar_entrega: 'Panadería · recogida sin costo',
        pago: paymentMethod,
      });

      if (result && result.success) {
        const createdOrder = result.pedido || result;

        if (paymentMethod === 'TRANSFERENCIA') {
          try {
            const pref = await createMercadoPagoPreference(
              createdOrder.pedido_id,
              token
            );
            if (!pref || !pref.checkout_url) {
              throw new Error(
                'Mercado Pago no devolvió una URL de checkout válida.'
              );
            }
            redirectToCheckout(pref.checkout_url);
            return;
          } catch (mpErr) {
            const errMsg =
              mpErr.message || 'No se pudo iniciar el pago con Mercado Pago.';
            setPaymentFailure({
              pedido: createdOrder,
              message: errMsg,
            });
            if (onShowToast) {
              onShowToast(errMsg, 'error');
            }
            return;
          }
        }

        setOrderConfirmed(createdOrder);
      }
    } catch (err) {
      if (onShowToast) {
        onShowToast(err.message || 'Error al completar el pedido', 'error');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const accountDisplay = user
    ? `${user.nombre || user.email || 'Usuario'} ${user.primer_apellido || ''}`.trim()
    : 'Usuario';

  const todayShortStr = `${today.getDate()} de ${MONTHS_NAMES[today.getMonth()].toLowerCase()} de ${today.getFullYear()}`;
  const todayBadgeStr = `${today.getDate()} ${MONTHS_NAMES[today.getMonth()].substr(0, 3).toLowerCase()} ${today.getFullYear()}`;

  const cardMotion = getAccessibleVariants(
    fadeInUpVariants,
    shouldReduceMotion
  );

  // Fallo al crear preferencia en Mercado Pago
  if (paymentFailure) {
    const failedOrder = paymentFailure.pedido || {};
    const orderCode =
      failedOrder.codigo_pedido ||
      (failedOrder.pedido_id
        ? `AG-${String(failedOrder.pedido_id).padStart(4, '0')}`
        : '');
    const orderDetailPath = failedOrder.pedido_id
      ? `/pedidos/${failedOrder.pedido_id}`
      : '/pedidos';

    return (
      <div className={styles.page}>
        <Navbar
          cartCount={0}
          onOpenCart={onOpenCart}
          onNavigate={onNavigate}
        />
        <main id="main-content" tabIndex={-1} className={styles.statusMain}>
          <motion.div
            className={styles.statusCard}
            id="checkout-mp-error-card"
            variants={cardMotion}
            initial="hidden"
            animate="visible"
          >
            <div
              className={`${styles.statusIconBadge} ${styles.statusIconError}`}
              aria-hidden="true"
            >
              <AlertCircle size={30} strokeWidth={1.85} aria-hidden="true" />
            </div>
            <span className={styles.eyebrow}>PAGO PENDIENTE</span>
            <h1 className={styles.statusTitle}>
              No pudimos iniciar Mercado Pago
            </h1>
            <p className={styles.statusDesc}>
              Tu pedido {orderCode && <strong>{orderCode}</strong>} quedó
              registrado con estado de pago pendiente, pero ocurrió un problema
              al conectar con Mercado Pago.
            </p>
            <div
              className={styles.errorAlertBox}
              id="mp-checkout-error"
              role="alert"
            >
              {paymentFailure.message}
            </div>
            <div className={styles.statusActions}>
              <button
                type="button"
                className={styles.primaryActionBtn}
                id="btn-go-to-order-retry"
                onClick={() => onNavigate && onNavigate(orderDetailPath)}
              >
                Ver pedido y reintentar pago
              </button>
              <button
                type="button"
                className={styles.secondaryActionBtn}
                onClick={() => onNavigate && onNavigate('/pedidos')}
              >
                Ver mis pedidos
              </button>
            </div>
          </motion.div>
        </main>
      </div>
    );
  }

  // Confirmación exitosa de pedido
  if (orderConfirmed) {
    const orderNum = orderConfirmed.pedido_id
      ? `GLO-${String(orderConfirmed.pedido_id).padStart(4, '0')}`
      : 'GLO-0001';

    return (
      <div className={styles.page}>
        <Navbar
          cartCount={0}
          onOpenCart={onOpenCart}
          onNavigate={onNavigate}
        />
        <main id="main-content" tabIndex={-1} className={styles.statusMain}>
          <motion.div
            className={styles.statusCard}
            variants={cardMotion}
            initial="hidden"
            animate="visible"
          >
            <div className={styles.statusIconBadge} aria-hidden="true">
              <Check size={32} strokeWidth={2.25} aria-hidden="true" />
            </div>
            <span className={styles.eyebrow}>PEDIDO REGISTRADO</span>
            <h1 className={styles.statusTitle}>¡Gracias por tu compra!</h1>
            <p className={styles.statusDesc}>
              Tu pedido ha sido recibido con el folio{' '}
              <strong>{orderNum}</strong> y se horneará con dedicación artesanal
              para el día <strong>{formatDateSpanish(selectedDate)}</strong>.
            </p>
            <div className={styles.successDetailsBox}>
              <div className={styles.successRow}>
                <span>Estado del pedido:</span>
                <span className={styles.badgePending}>Pendiente</span>
              </div>
              <div className={styles.successRow}>
                <span>Método de pago:</span>
                <span>Efectivo (al recoger)</span>
              </div>
              <div className={styles.successRow}>
                <span>Lugar de entrega:</span>
                <span>Panadería · recogida sin costo</span>
              </div>
              <div className={styles.successRow}>
                <span>Total a liquidar:</span>
                <span className={styles.successTotal}>
                  ${Number(orderConfirmed.monto_total ?? totalAmount).toFixed(2)}{' '}
                  MXN
                </span>
              </div>
            </div>
            <div className={styles.statusActions}>
              <button
                type="button"
                className={styles.primaryActionBtn}
                id="btn-view-my-orders"
                onClick={() => onNavigate && onNavigate('/pedidos')}
              >
                Ver mis pedidos
              </button>
              <button
                type="button"
                className={styles.secondaryActionBtn}
                onClick={() => onNavigate && onNavigate('/')}
              >
                Volver al inicio
              </button>
            </div>
          </motion.div>
        </main>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <Navbar
        cartCount={totalCount}
        onOpenCart={onOpenCart}
        onNavigate={onNavigate}
      />

      <main id="main-content" tabIndex={-1} className={styles.main}>
        <div className={styles.container}>
          {/* Volver y progreso */}
          <div className={styles.navProgress}>
            <button
              type="button"
              className={styles.backBtn}
              id="back-to-cart-btn"
              onClick={() => onNavigate && onNavigate('/cart')}
            >
              <ArrowLeft size={16} strokeWidth={2} aria-hidden="true" />
              <span>Volver al carrito</span>
            </button>

            <nav className={styles.breadcrumb} aria-label="Ruta de navegación">
              <button
                type="button"
                className={styles.crumbInactive}
                onClick={() => onNavigate && onNavigate('/cart')}
              >
                Carrito
              </button>
              <span aria-hidden="true">/</span>
              <span className={styles.crumbActive} aria-current="page">
                Fecha y confirmación
              </span>
            </nav>
          </div>

          {/* Presentación del checkout */}
          <div className={styles.presentation}>
            <span className={styles.eyebrow}>FINALIZAR PEDIDO</span>
            <h1 className={styles.title}>Un día para disfrutarlo.</h1>
            <p className={styles.subtitle}>
              Elige el día en que deseas tener tu pedido listo y revisa los
              últimos detalles.
            </p>
          </div>

          {/* Distribución en dos columnas */}
          <div className={styles.gridLayout}>
            {/* Columna Izquierda: Calendario, Lugar y Pago */}
            <div className={styles.leftCol}>
              {/* Calendario de disponibilidad */}
              <div className={styles.calendarCard} id="availability-calendar-card">
                <div className={styles.calendarHeader}>
                  <div className={styles.monthTitles}>
                    <h2 className={styles.monthName}>
                      {MONTHS_NAMES[currentViewDate.getMonth()]}{' '}
                      {currentViewDate.getFullYear()}
                    </h2>
                    <span className={styles.todayIndicator}>
                      Hoy: {todayShortStr}
                    </span>
                  </div>

                  <div className={styles.monthNav}>
                    <button
                      type="button"
                      className={styles.monthNavBtn}
                      id="btn-calendar-prev"
                      onClick={handlePrevMonth}
                      aria-label="Mes anterior"
                    >
                      <ChevronLeft size={18} strokeWidth={2} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className={styles.monthNavBtn}
                      id="btn-calendar-next"
                      onClick={handleNextMonth}
                      aria-label="Mes siguiente"
                    >
                      <ChevronRight size={18} strokeWidth={2} aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div>
                  <div className={styles.weekdaysRow}>
                    {DAYS_NAMES.map((name) => (
                      <span key={name} className={styles.weekdayLabel}>
                        {name}
                      </span>
                    ))}
                  </div>

                  <div className={styles.daysGrid} id="calendar-days-grid">
                    {calendarDays.map((day, idx) => {
                      const isSelected =
                        selectedDate &&
                        day.isCurrentMonth &&
                        day.date.getFullYear() === selectedDate.getFullYear() &&
                        day.date.getMonth() === selectedDate.getMonth() &&
                        day.date.getDate() === selectedDate.getDate();

                      let stateClass = styles.dayOtherMonth;
                      if (day.isCurrentMonth) {
                        if (isSelected) {
                          stateClass = styles.daySelected;
                        } else if (day.isAvailable) {
                          stateClass = styles.dayAvailable;
                        } else {
                          stateClass = styles.dayUnavailable;
                        }
                      }

                      return (
                        <button
                          key={idx}
                          type="button"
                          className={`${styles.dayCell} ${stateClass}`}
                          disabled={!day.isCurrentMonth || !day.isAvailable}
                          onClick={() => handleSelectDay(day)}
                          data-day={day.dayNumber}
                          aria-label={`Día ${day.dayNumber}`}
                        >
                          <span>{day.dayNumber}</span>
                          {day.isToday && (
                            <span className={styles.todayDot} title="Hoy" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className={styles.legendRow}>
                  <div className={styles.legendItem}>
                    <span
                      className={`${styles.legendSample} ${styles.sampleAvailable}`}
                    />
                    <span>Disponible</span>
                  </div>
                  <div className={styles.legendItem}>
                    <span
                      className={`${styles.legendSample} ${styles.sampleUnavailable}`}
                    />
                    <span>No disponible</span>
                  </div>
                  <div className={styles.legendItem}>
                    <span
                      className={`${styles.legendSample} ${styles.sampleSelected}`}
                    />
                    <span>Seleccionado</span>
                  </div>
                </div>
              </div>

              {/* Tarjeta de Fecha Elegida */}
              <div className={styles.selectedDateCard} id="selected-date-card">
                <div className={styles.dateIconBox} aria-hidden="true">
                  <CalendarCheck size={24} strokeWidth={1.85} aria-hidden="true" />
                </div>

                <div className={styles.selectedDateInfo}>
                  <span className={styles.selectedDateEyebrow}>
                    FECHA DE ENTREGA ELEGIDA
                  </span>
                  <h3
                    className={styles.selectedDateDisplay}
                    id="selected-date-display"
                  >
                    {formatDateSpanish(selectedDate)}
                  </h3>
                </div>

                <span className={styles.pickupBadge}>Recogida</span>
              </div>

              {/* Lugar y Pago */}
              <div className={styles.deliveryBox}>
                <div className={styles.deliveryGrid}>
                  <div className={styles.fieldGroup}>
                    <span className={styles.fieldLabel}>Lugar de entrega *</span>
                    <div
                      className={`${styles.optionCard} ${styles.optionCardSelected}`}
                    >
                      <span
                        className={`${styles.radioCircle} ${styles.radioCircleActive}`}
                      />
                      <span className={styles.optionText}>
                        Panadería · recogida sin costo
                      </span>
                    </div>
                    <span className={styles.fieldHint}>
                      Recoge tu pedido en la panadería.
                    </span>
                  </div>

                  <div className={styles.fieldGroup}>
                    <span className={styles.fieldLabel}>Método de pago *</span>
                    <div
                      className={styles.paymentStack}
                      role="radiogroup"
                      aria-label="Método de pago"
                    >
                      <button
                        type="button"
                        role="radio"
                        aria-checked={paymentMethod === 'EFECTIVO'}
                        className={`${styles.optionCard} ${styles.optionCardSelectable} ${
                          paymentMethod === 'EFECTIVO'
                            ? styles.optionCardSelected
                            : ''
                        }`}
                        id="payment-method-cash"
                        onClick={() => setPaymentMethod('EFECTIVO')}
                      >
                        <span
                          className={`${styles.radioCircle} ${
                            paymentMethod === 'EFECTIVO'
                              ? styles.radioCircleActive
                              : ''
                          }`}
                        />
                        <span className={styles.optionCopy}>
                          <span className={styles.optionText}>Efectivo</span>
                          <span className={styles.optionDesc}>
                            Pagas al recoger tu pedido en panadería.
                          </span>
                        </span>
                      </button>

                      <button
                        type="button"
                        role="radio"
                        aria-checked={paymentMethod === 'TRANSFERENCIA'}
                        className={`${styles.optionCard} ${styles.optionCardSelectable} ${
                          paymentMethod === 'TRANSFERENCIA'
                            ? styles.optionCardSelected
                            : ''
                        }`}
                        id="payment-method-mercadopago"
                        onClick={() => setPaymentMethod('TRANSFERENCIA')}
                      >
                        <span
                          className={`${styles.radioCircle} ${
                            paymentMethod === 'TRANSFERENCIA'
                              ? styles.radioCircleActive
                              : ''
                          }`}
                        />
                        <span className={styles.optionCopy}>
                          <span className={styles.optionText}>
                            Transferencia / Tarjeta (Mercado Pago)
                          </span>
                          <span className={styles.optionDesc}>
                            Paga en línea con SPEI, tarjeta de débito o crédito.
                          </span>
                        </span>
                      </button>
                    </div>
                  </div>
                </div>

                <div className={styles.metadataRow}>
                  <span>Fecha de pedido: {todayBadgeStr}</span>
                  <span>Cuenta: {accountDisplay}</span>
                  <span>* Obligatorio</span>
                </div>
              </div>
            </div>

            {/* Columna Derecha: Resumen de Compra */}
            <aside className={styles.summaryPanel}>
              <h2 className={styles.summaryTitle}>Tu pedido, casi listo</h2>
              <span className={styles.summaryStatus}>
                Nuevo pedido · aún sin confirmar
              </span>

              <div className={styles.divider} />

              <div className={styles.itemsList} id="checkout-items-list">
                {cart.map((item) => {
                  const itemId = item.cartItemId || item.producto_id;
                  const itemSubtotal = (
                    Number(item.precio_unitario ?? 0) * item.quantity
                  ).toFixed(2);
                  return (
                    <div key={itemId} className={styles.itemRow}>
                      <img
                        src={item.imagen_url || '/images/placeholder.svg'}
                        alt={item.nombre}
                        className={styles.itemThumb}
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = '/images/placeholder.svg';
                        }}
                      />
                      <div className={styles.itemDetails}>
                        <h3 className={styles.itemName}>{item.nombre}</h3>
                        <span className={styles.itemCalc}>
                          {item.quantity} × $
                          {Number(item.precio_unitario ?? 0).toFixed(2)}
                        </span>
                      </div>
                      <span className={styles.itemSubtotal}>
                        ${itemSubtotal}
                      </span>
                    </div>
                  );
                })}
              </div>

              {cart.some(
                (i) => i.sabor || i.topping || i.relleno || i.notas
              ) && (
                <div className={styles.preservedBox}>
                  {cart
                    .filter((i) => i.sabor || i.topping || i.relleno || i.notas)
                    .map((item) => {
                      const itemId = item.cartItemId || item.producto_id;
                      const parts = [];
                      if (item.sabor)
                        parts.push(
                          item.sabor.opcion || item.sabor.sabor || item.sabor
                        );
                      if (item.topping)
                        parts.push(
                          item.topping.opcion ||
                            item.topping.topping ||
                            item.topping
                        );
                      if (item.relleno)
                        parts.push(
                          item.relleno.opcion ||
                            item.relleno.relleno ||
                            item.relleno
                        );

                      return (
                        <div key={itemId} className={styles.preservedItem}>
                          <span className={styles.preservedSummary}>
                            {item.nombre}: {parts.join(' · ')}
                          </span>
                          {item.notas && (
                            <span className={styles.preservedNotes}>
                              Notas: {item.notas}
                            </span>
                          )}
                        </div>
                      );
                    })}
                </div>
              )}

              <div className={styles.divider} />

              <div className={styles.calcRow}>
                <span className={styles.calcLabel}>
                  Subtotal · {totalCount} piezas
                </span>
                <span className={styles.calcValue}>
                  ${totalAmount.toFixed(2)}
                </span>
              </div>

              <div className={styles.calcRow}>
                <span className={styles.calcLabel}>Recogida en panadería</span>
                <span className={`${styles.calcValue} ${styles.valueFree}`}>
                  Sin costo
                </span>
              </div>

              <div className={styles.divider} />

              <div className={styles.totalRow}>
                <span className={styles.totalTitle}>Total</span>
                <span
                  className={styles.totalNumber}
                  id="checkout-total-amount"
                >
                  ${totalAmount.toFixed(2)}{' '}
                  <span className={styles.currencyTag}>MXN</span>
                </span>
              </div>

              <button
                type="button"
                className={styles.confirmBtn}
                id="btn-confirm-order"
                disabled={isSubmitting || cart.length === 0}
                onClick={handleConfirmOrder}
              >
                <span>
                  {isSubmitting
                    ? paymentMethod === 'TRANSFERENCIA'
                      ? 'Redirigiendo a Mercado Pago...'
                      : 'Confirmando pedido...'
                    : paymentMethod === 'TRANSFERENCIA'
                    ? 'Continuar a Mercado Pago'
                    : 'Confirmar pedido'}
                </span>
                <ArrowUpRight size={16} strokeWidth={2} aria-hidden="true" />
              </button>

              <p className={styles.pendingNotice}>
                Al confirmar, tu pedido se registrará con estado inicial
                Pendiente.
              </p>
            </aside>
          </div>
        </div>
      </main>

      <footer className={styles.footer}>
        <span className={styles.footerTitle}>De nuestras manos a tu mesa.</span>
        <span className={styles.footerCredits}>
          Las Glorias de Azomalli · MXN
        </span>
      </footer>
    </div>
  );
}
