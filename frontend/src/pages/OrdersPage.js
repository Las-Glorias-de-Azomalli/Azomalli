import React, { useState, useEffect, useMemo } from 'react';
import {
  ArrowUpRight,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Table2,
} from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { useAuth } from '../context/AuthContext';
import { fetchUserOrders } from '../services/orderService';
import styles from './OrdersPage.module.css';

export const DEMO_ORDERS = [
  {
    pedido_id: 1048,
    codigo_pedido: 'AG-1048',
    cuenta_id: 1,
    cliente_nombre: 'Ana · Demo',
    cliente_email: 'ana@example.com',
    fecha_pedido: '2026-10-04',
    fecha_entrega: '2026-10-04',
    lugar_entrega: 'Panadería',
    estado: 'PENDIENTE',
    pago: 'Tarjeta',
    monto_total: 296.0,
    total_piezas: 7,
    detalles: [
      {
        detalle_pedido_id: 1,
        pedido_id: 1048,
        producto_id: 2,
        producto_nombre: 'Conchas',
        producto_imagen_url:
          'https://res.cloudinary.com/du7fghgi8/image/upload/v1792981331/concha_mantequilla.jpg',
        producto_categoria: 'DULCE',
        producto_es_personalizable: true,
        producto_precio_base: 22.0,
        cantidad: 4,
        precio_unitario: 25.0,
        subtotal: 100.0,
        sabor: { opcion: 'Vainilla' },
        topping: { opcion: 'Chispas' },
        relleno: { opcion: 'Sin relleno' },
        notas: 'Demo: sin azúcar extra en la superficie.',
      },
      {
        detalle_pedido_id: 2,
        pedido_id: 1048,
        producto_id: 4,
        producto_nombre: 'Roles de canela',
        producto_imagen_url:
          'https://res.cloudinary.com/du7fghgi8/image/upload/v1792981332/roles_canela.jpg',
        producto_categoria: 'DULCE',
        producto_es_personalizable: false,
        producto_precio_base: 38.0,
        cantidad: 2,
        precio_unitario: 38.0,
        subtotal: 76.0,
        sabor: null,
        topping: null,
        relleno: null,
        notas: null,
      },
      {
        detalle_pedido_id: 3,
        pedido_id: 1048,
        producto_id: 7,
        producto_nombre: 'Panqué casero',
        producto_imagen_url:
          'https://res.cloudinary.com/du7fghgi8/image/upload/v1792981332/pan_mantequilla.jpg',
        producto_categoria: 'DULCE',
        producto_es_personalizable: false,
        producto_precio_base: 120.0,
        cantidad: 1,
        precio_unitario: 120.0,
        subtotal: 120.0,
        sabor: null,
        topping: null,
        relleno: null,
        notas: null,
      },
    ],
  },
  {
    pedido_id: 1044,
    codigo_pedido: 'AG-1044',
    cuenta_id: 1,
    cliente_nombre: 'Ana · Demo',
    cliente_email: 'ana@example.com',
    fecha_pedido: '2026-09-28',
    fecha_entrega: '2026-09-28',
    lugar_entrega: 'Panadería',
    estado: 'ENTREGADO',
    pago: 'Efectivo',
    monto_total: 240.0,
    total_piezas: 2,
    detalles: [
      {
        detalle_pedido_id: 4,
        pedido_id: 1044,
        producto_id: 1,
        producto_nombre: 'Pay',
        producto_imagen_url:
          'https://res.cloudinary.com/du7fghgi8/image/upload/v1792981331/pay_pina.jpg',
        producto_categoria: 'DULCE',
        producto_es_personalizable: true,
        producto_precio_base: 120.0,
        cantidad: 2,
        precio_unitario: 120.0,
        subtotal: 240.0,
        sabor: { opcion: 'Piña' },
        topping: null,
        relleno: null,
        notas: null,
      },
    ],
  },
  {
    pedido_id: 1038,
    codigo_pedido: 'AG-1038',
    cuenta_id: 1,
    cliente_nombre: 'Ana · Demo',
    cliente_email: 'ana@example.com',
    fecha_pedido: '2026-09-20',
    fecha_entrega: '2026-09-20',
    lugar_entrega: 'Panadería',
    estado: 'ENTREGADO',
    pago: 'Transferencia',
    monto_total: 126.0,
    total_piezas: 4,
    detalles: [
      {
        detalle_pedido_id: 5,
        pedido_id: 1038,
        producto_id: 5,
        producto_nombre: 'Bollitos Integrales',
        producto_imagen_url:
          'https://res.cloudinary.com/du7fghgi8/image/upload/v1792981331/bollito_relleno.jpg',
        producto_categoria: 'DULCE',
        producto_es_personalizable: false,
        producto_precio_base: 31.5,
        cantidad: 4,
        precio_unitario: 31.5,
        subtotal: 126.0,
        sabor: null,
        topping: null,
        relleno: null,
        notas: null,
      },
    ],
  },
];

const SPANISH_MONTHS = [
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

const SPANISH_MONTHS_SHORT = [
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

const WEEKDAY_NAMES = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

export function formatOrderDate(dateString) {
  if (!dateString) return '';
  const parts = dateString.split('-');
  if (parts.length === 3) {
    const year = parts[0];
    const monthIdx = parseInt(parts[1], 10) - 1;
    const day = parts[2];
    const monthName = SPANISH_MONTHS_SHORT[monthIdx] || parts[1];
    return `${day} ${monthName} ${year}`;
  }
  return dateString;
}

export function formatPrice(amount) {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
  }).format(amount ?? 0);
}

export function formatPaymentMethod(pago) {
  const raw = String(pago || '').trim();
  if (!raw) return 'Efectivo';
  const upper = raw.toUpperCase();
  if (upper === 'EFECTIVO') return 'Efectivo';
  if (upper === 'TRANSFERENCIA') return 'Transferencia';
  return raw;
}

export function getOrderPieces(pedido) {
  if (!pedido) return 0;
  if (typeof pedido.total_piezas === 'number' && pedido.total_piezas > 0) {
    return pedido.total_piezas;
  }
  if (Array.isArray(pedido.detalles)) {
    return pedido.detalles.reduce((acc, d) => acc + (Number(d.cantidad) || 0), 0);
  }
  return 0;
}

export function groupOrdersByDeliveryDate(orderList) {
  if (!Array.isArray(orderList) || orderList.length === 0) {
    return [];
  }

  const groupsMap = new Map();
  orderList.forEach((pedido) => {
    const rawDate = String(pedido.fecha_entrega || pedido.fecha_pedido || '').split('T')[0];
    const dateKey = rawDate || 'sin-fecha';
    if (!groupsMap.has(dateKey)) {
      groupsMap.set(dateKey, []);
    }
    groupsMap.get(dateKey).push(pedido);
  });

  return Array.from(groupsMap.entries()).map(([dateKey, groupOrders]) => {
    let totalPieces = 0;
    let dayTotal = 0;
    let hasCancelled = false;
    let inProgressCount = 0;

    groupOrders.forEach((ord) => {
      const st = getStatusInfo(ord.estado);
      const isCancelled = String(ord.estado || '').toUpperCase() === 'CANCELADO';
      if (st.isInProgress) {
        inProgressCount += 1;
      }
      if (isCancelled) {
        hasCancelled = true;
      } else {
        totalPieces += getOrderPieces(ord);
        dayTotal += Number(ord.monto_total) || 0;
      }
    });

    return {
      dateKey,
      dateLabel:
        dateKey !== 'sin-fecha' ? formatOrderDate(dateKey) : 'Fecha por confirmar',
      orders: groupOrders,
      isMultiOrder: groupOrders.length > 1,
      totalPieces,
      dayTotal: Math.round(dayTotal * 100) / 100,
      hasCancelled,
      inProgressCount,
    };
  });
}

export function getStatusInfo(status) {
  const s = String(status || '').toUpperCase();
  if (s === 'PENDIENTE' || s === 'EN PREPARACION' || s === 'EN PREPARACIÓN') {
    return {
      label: 'En preparación',
      badgeClass: 'status-badge-preparing',
      isInProgress: true,
    };
  }
  if (s === 'LISTO_PARA_RECOGER') {
    return {
      label: 'Listo para recoger',
      badgeClass: 'status-badge-ready',
      isInProgress: true,
    };
  }
  if (s === 'ENTREGADO') {
    return {
      label: 'Entregado',
      badgeClass: 'status-badge-delivered',
      isInProgress: false,
    };
  }
  if (s === 'CANCELADO') {
    return {
      label: 'Cancelado',
      badgeClass: 'status-badge-cancelled',
      isInProgress: false,
    };
  }
  return {
    label: status || 'Pendiente',
    badgeClass: 'status-badge-preparing',
    isInProgress: true,
  };
}

export function getInitialCalendarDate(orderList) {
  if (!orderList || orderList.length === 0) {
    return new Date();
  }

  const parseOrderDate = (o) => {
    if (!o) return null;
    const raw = String(o.fecha_entrega || o.fecha_pedido || '').split('T')[0];
    const parts = raw.split('-');
    if (parts.length === 3) {
      const y = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10) - 1;
      const d = parseInt(parts[2], 10);
      if (!isNaN(y) && !isNaN(m) && !isNaN(d)) {
        return new Date(y, m, d);
      }
    }
    return null;
  };

  const activeOrders = orderList.filter((o) => getStatusInfo(o.estado).isInProgress);

  if (activeOrders.length > 0) {
    const sortedActive = [...activeOrders].sort((a, b) => {
      const da = parseOrderDate(a);
      const db = parseOrderDate(b);
      if (!da && !db) return 0;
      if (!da) return 1;
      if (!db) return -1;
      return da.getTime() - db.getTime();
    });

    const oldestDate = parseOrderDate(sortedActive[0]);
    if (oldestDate && !isNaN(oldestDate.getTime())) {
      return new Date(oldestDate.getFullYear(), oldestDate.getMonth(), 1);
    }
  }

  const sortedAll = [...orderList].sort((a, b) => {
    const da = parseOrderDate(a);
    const db = parseOrderDate(b);
    if (!da && !db) return 0;
    if (!da) return 1;
    if (!db) return -1;
    return da.getTime() - db.getTime();
  });

  const oldestDate = parseOrderDate(sortedAll[0]);
  if (oldestDate && !isNaN(oldestDate.getTime())) {
    return new Date(oldestDate.getFullYear(), oldestDate.getMonth(), 1);
  }

  return new Date();
}

function getStatusStyleClass(badgeClass) {
  if (badgeClass === 'status-badge-ready') return styles.statusReady;
  if (badgeClass === 'status-badge-delivered') return styles.statusDelivered;
  if (badgeClass === 'status-badge-cancelled') return styles.statusCancelled;
  return styles.statusPreparing;
}

export function OrdersPage({
  cartCount = 0,
  onOpenCart,
  onNavigate,
  initialOrders = null,
  initialView = 'table',
  initialStatus = 'todos',
}) {
  const { user, token, isAuthenticated } = useAuth();
  const [orders, setOrders] = useState(initialOrders || []);
  const [loading, setLoading] = useState(!initialOrders);
  const [currentView, setCurrentView] = useState(initialView);
  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const [collapsedDates, setCollapsedDates] = useState({});

  const [calendarDate, setCalendarDate] = useState(() =>
    getInitialCalendarDate(initialOrders)
  );

  useEffect(() => {
    if (!isAuthenticated) {
      if (onNavigate) {
        onNavigate('/login');
      } else {
        window.history.pushState({}, '', '/login');
        window.dispatchEvent(new PopStateEvent('popstate'));
      }
    }
  }, [isAuthenticated, onNavigate]);

  useEffect(() => {
    if (!isAuthenticated) return;
    if (initialOrders) {
      setOrders(initialOrders);
      setCalendarDate(getInitialCalendarDate(initialOrders));
      setLoading(false);
      return;
    }

    let isMounted = true;
    async function loadOrders(silent = false) {
      try {
        if (!silent) setLoading(true);
        const data = await fetchUserOrders(token);
        if (isMounted) {
          const loaded = Array.isArray(data) ? data : [];
          setOrders(loaded);
          if (!silent && loaded.length > 0) {
            setCalendarDate(getInitialCalendarDate(loaded));
          }
        }
      } catch {
        if (isMounted && !silent) {
          setOrders([]);
        }
      } finally {
        if (isMounted && !silent) setLoading(false);
      }
    }

    loadOrders(false);

    const handleRefresh = () => {
      if (
        typeof document !== 'undefined' &&
        document.visibilityState === 'hidden'
      ) {
        return;
      }
      loadOrders(true);
    };

    window.addEventListener('focus', handleRefresh);
    document.addEventListener('visibilitychange', handleRefresh);

    return () => {
      isMounted = false;
      window.removeEventListener('focus', handleRefresh);
      document.removeEventListener('visibilitychange', handleRefresh);
    };
  }, [token, isAuthenticated, initialOrders]);

  const displayName = user
    ? user.nombre || (user.email ? user.email.split('@')[0] : 'Usuario')
    : 'Usuario';

  const inProgressCount = useMemo(
    () => orders.filter((o) => getStatusInfo(o.estado).isInProgress).length,
    [orders]
  );

  const totalOrdersCount = orders.length;

  const filteredOrders = useMemo(() => {
    if (statusFilter === 'en_curso') {
      return orders.filter((o) => getStatusInfo(o.estado).isInProgress);
    }
    return orders;
  }, [orders, statusFilter]);

  const tableOrderGroups = useMemo(
    () => groupOrdersByDeliveryDate(filteredOrders),
    [filteredOrders]
  );

  const toggleDateGroup = (dateKey) => {
    setCollapsedDates((prev) => ({
      ...prev,
      [dateKey]: !prev[dateKey],
    }));
  };

  const currentYear = calendarDate.getFullYear();
  const currentMonth = calendarDate.getMonth();

  const calendarGrid = useMemo(() => {
    const firstDayOfWeek = new Date(currentYear, currentMonth, 1).getDay();
    const startOffset = firstDayOfWeek === 0 ? 6 : firstDayOfWeek - 1;

    const totalDaysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
    const prevMonthDays = new Date(currentYear, currentMonth, 0).getDate();

    const cells = [];

    for (let i = startOffset - 1; i >= 0; i--) {
      const dayNum = prevMonthDays - i;
      const dateObj = new Date(currentYear, currentMonth - 1, dayNum);
      const isoStr = `${dateObj.getFullYear()}-${String(dateObj.getMonth() + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
      cells.push({
        dayNumber: dayNum,
        isCurrentMonth: false,
        isoDate: isoStr,
        displayLabel: `${dayNum} ${SPANISH_MONTHS_SHORT[dateObj.getMonth()]}`,
      });
    }

    for (let i = 1; i <= totalDaysInMonth; i++) {
      const isoStr = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-${String(i).padStart(2, '0')}`;
      cells.push({
        dayNumber: i,
        isCurrentMonth: true,
        isoDate: isoStr,
        displayLabel: String(i),
      });
    }

    const remaining = (7 - (cells.length % 7)) % 7;
    for (let i = 1; i <= remaining; i++) {
      const dateObj = new Date(currentYear, currentMonth + 1, i);
      const isoStr = `${dateObj.getFullYear()}-${String(dateObj.getMonth() + 1).padStart(2, '0')}-${String(i).padStart(2, '0')}`;
      cells.push({
        dayNumber: i,
        isCurrentMonth: false,
        isoDate: isoStr,
        displayLabel: `${i} ${SPANISH_MONTHS_SHORT[dateObj.getMonth()]}`,
      });
    }

    return cells;
  }, [currentYear, currentMonth]);

  const ordersByDate = useMemo(() => {
    const map = {};
    filteredOrders.forEach((o) => {
      const dateKey = (o.fecha_entrega || '').split('T')[0];
      if (!map[dateKey]) {
        map[dateKey] = [];
      }
      map[dateKey].push(o);
    });
    return map;
  }, [filteredOrders]);

  const visibleDatesSet = useMemo(
    () => new Set(calendarGrid.map((c) => c.isoDate)),
    [calendarGrid]
  );

  const complementaryOrders = useMemo(
    () =>
      filteredOrders.filter((o) => {
        const d = (o.fecha_entrega || '').split('T')[0];
        return !visibleDatesSet.has(d);
      }),
    [filteredOrders, visibleDatesSet]
  );

  const currentMonthOrdersCount = useMemo(() => {
    const monthPrefix = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}`;
    return Object.entries(ordersByDate).reduce((sum, [dateKey, list]) => {
      if (dateKey.startsWith(monthPrefix)) {
        return sum + list.length;
      }
      return sum;
    }, 0);
  }, [ordersByDate, currentYear, currentMonth]);

  const handlePrevMonth = () => {
    setCalendarDate(new Date(currentYear, currentMonth - 1, 1));
  };

  const handleNextMonth = () => {
    setCalendarDate(new Date(currentYear, currentMonth + 1, 1));
  };

  const handleViewOrderDetail = (pedidoId) => {
    if (onNavigate) {
      onNavigate(`/pedidos/${pedidoId}`);
    } else {
      window.history.pushState({}, '', `/pedidos/${pedidoId}`);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  if (!isAuthenticated) {
    return null;
  }

  return (
    <div className={styles.page}>
      <Navbar
        cartCount={cartCount}
        onOpenCart={onOpenCart}
        onNavigate={onNavigate}
      />

      <main id="main-content" tabIndex={-1} className={styles.main}>
        <div className={styles.container}>
          {/* Encabezado de página */}
          <div className={styles.header}>
            <div className={styles.titleGroup}>
              <span className={styles.eyebrow}>DE NUESTRAS MANOS A TU MESA</span>
              <h1 className={styles.headline}>Mis pedidos</h1>
              <p className={styles.lead}>
                Consulta tu historial y descubre cómo va tu próximo antojo.
              </p>
            </div>

            <button
              type="button"
              className={styles.exploreBtn}
              id="btn-explore-catalog"
              onClick={() => onNavigate && onNavigate('/catalogo')}
            >
              <span>Explorar catálogo</span>
              <ArrowUpRight size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>

          {/* Controles de filtro y vista */}
          <div className={styles.controlsSection}>
            <div className={styles.filtersRow}>
              <div
                className={styles.pillGroup}
                role="tablist"
                aria-label="Filtro por estado de pedido"
              >
                <button
                  type="button"
                  className={`${styles.pillBtn} ${statusFilter === 'todos' ? styles.pillBtnActive : ''}`}
                  id="filter-all-orders-btn"
                  onClick={() => setStatusFilter('todos')}
                  role="tab"
                  aria-selected={statusFilter === 'todos'}
                >
                  Todos ({totalOrdersCount})
                </button>
                <button
                  type="button"
                  className={`${styles.pillBtn} ${statusFilter === 'en_curso' ? styles.pillBtnActive : ''}`}
                  id="filter-active-orders-btn"
                  onClick={() => setStatusFilter('en_curso')}
                  role="tab"
                  aria-selected={statusFilter === 'en_curso'}
                >
                  En curso ({inProgressCount})
                </button>
              </div>

              <div
                className={styles.pillGroup}
                role="tablist"
                aria-label="Selector de visualización"
              >
                <button
                  type="button"
                  className={`${styles.pillBtn} ${currentView === 'table' ? styles.pillBtnActive : ''}`}
                  id="view-table-btn"
                  onClick={() => setCurrentView('table')}
                  role="tab"
                  aria-selected={currentView === 'table'}
                >
                  <Table2 size={15} strokeWidth={1.85} aria-hidden="true" />
                  <span>Tabla</span>
                </button>
                <button
                  type="button"
                  className={`${styles.pillBtn} ${currentView === 'calendar' ? styles.pillBtnActive : ''}`}
                  id="view-calendar-btn"
                  onClick={() => setCurrentView('calendar')}
                  role="tab"
                  aria-selected={currentView === 'calendar'}
                >
                  <Calendar size={15} strokeWidth={1.85} aria-hidden="true" />
                  <span>Calendario</span>
                </button>
              </div>
            </div>

            <p className={styles.viewCaption}>
              Vista {currentView === 'table' ? 'Tabla' : 'Calendario'} activa
              para {displayName}.
            </p>
          </div>

          {/* VISTA 1: TABLA */}
          {currentView === 'table' && (
            <div className={styles.tableCard} id="orders-table-wrapper">
              <div className={styles.tableHeaderRow}>
                <span>Pedido</span>
                <span>Fecha de pedido</span>
                <span>Fecha de entrega</span>
                <span>Lugar de entrega</span>
                <span>Estado</span>
                <span>Pago</span>
                <span>Total</span>
                <span>Acción</span>
              </div>

              <div className={styles.tableBody}>
                {loading ? (
                  <div className={styles.loadingState}>
                    <div className={styles.spinner} />
                    <p>Cargando pedidos...</p>
                  </div>
                ) : filteredOrders.length === 0 ? (
                  <div className={styles.emptyState}>
                    <p>
                      {orders.length === 0
                        ? 'Aún no tienes pedidos registrados.'
                        : 'No se encontraron pedidos con este filtro.'}
                    </p>
                  </div>
                ) : (
                  tableOrderGroups.map((group) => {
                    const renderOrderRow = (pedido) => {
                      const st = getStatusInfo(pedido.estado);
                      const formattedCode =
                        pedido.codigo_pedido ||
                        `AG-${String(pedido.pedido_id).padStart(4, '0')}`;
                      const pieces = getOrderPieces(pedido);

                      return (
                        <div
                          key={pedido.pedido_id}
                          className={styles.tableRow}
                          data-order-id={pedido.pedido_id}
                        >
                          <span className={styles.orderIdStack}>
                            <span className={styles.orderCode}>
                              {formattedCode}
                            </span>
                            {pieces > 0 && (
                              <span className={styles.orderSubtext}>
                                {pieces} {pieces === 1 ? 'pieza' : 'piezas'}
                              </span>
                            )}
                          </span>
                          <span className={styles.dateCell}>
                            {formatOrderDate(pedido.fecha_pedido)}
                          </span>
                          <span className={styles.dateCell}>
                            {formatOrderDate(pedido.fecha_entrega)}
                          </span>
                          <span
                            className={styles.placeCell}
                            title={pedido.lugar_entrega || 'Panadería'}
                          >
                            {pedido.lugar_entrega || 'Panadería'}
                          </span>
                          <span>
                            <span
                              className={`${styles.statusPill} ${getStatusStyleClass(st.badgeClass)}`}
                            >
                              {st.label}
                            </span>
                          </span>
                          <span className={styles.paymentCell}>
                            {formatPaymentMethod(pedido.pago)}
                          </span>
                          <span className={styles.totalCell}>
                            {formatPrice(pedido.monto_total)}
                          </span>
                          <span>
                            <button
                              type="button"
                              className={styles.detailBtn}
                              onClick={() =>
                                handleViewOrderDetail(pedido.pedido_id)
                              }
                            >
                              Ver detalle
                            </button>
                          </span>
                        </div>
                      );
                    };

                    if (!group.isMultiOrder) {
                      return renderOrderRow(group.orders[0]);
                    }

                    const isCollapsed = Boolean(collapsedDates[group.dateKey]);
                    return (
                      <div
                        key={`day-group-${group.dateKey}`}
                        className={styles.dayGroup}
                        data-delivery-date={group.dateKey}
                      >
                        <div className={styles.dayGroupHeader}>
                          <div className={styles.dayGroupTitleWrap}>
                            <span
                              className={styles.dayGroupIcon}
                              aria-hidden="true"
                            >
                              <Calendar size={15} strokeWidth={2} aria-hidden="true" />
                            </span>
                            <span className={styles.dayGroupDate}>
                              Entregas del {group.dateLabel}
                            </span>
                            <span className={styles.dayGroupCount}>
                              {group.orders.length} pedidos
                            </span>
                            {group.totalPieces > 0 && (
                              <span className={styles.dayGroupMeta}>
                                · {group.totalPieces}{' '}
                                {group.totalPieces === 1 ? 'pieza' : 'piezas'}
                              </span>
                            )}
                          </div>

                          <div className={styles.dayGroupRight}>
                            <span className={styles.dayGroupTotal}>
                              {group.hasCancelled
                                ? 'Total activo del día:'
                                : 'Total del día:'}{' '}
                              <strong>{formatPrice(group.dayTotal)}</strong>
                            </span>
                            <button
                              type="button"
                              className={styles.dayGroupToggle}
                              onClick={() => toggleDateGroup(group.dateKey)}
                              aria-expanded={!isCollapsed}
                            >
                              <span>{isCollapsed ? 'Mostrar' : 'Ocultar'}</span>
                              <ChevronDown
                                size={14}
                                strokeWidth={2.2}
                                aria-hidden="true"
                                className={`${styles.dayGroupChevron} ${isCollapsed ? styles.dayGroupChevronRotated : ''}`}
                              />
                            </button>
                          </div>
                        </div>

                        {!isCollapsed && (
                          <div>
                            {group.orders.map((pedido) =>
                              renderOrderRow(pedido)
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* VISTA 2: CALENDARIO */}
          {currentView === 'calendar' && (
            <div
              className={styles.calendarContainer}
              id="orders-calendar-wrapper"
            >
              <div className={styles.calendarCard}>
                <div className={styles.calendarHeader}>
                  <div>
                    <h2 className={styles.calendarMonth}>
                      {SPANISH_MONTHS[currentMonth]} {currentYear}
                    </h2>
                    <span className={styles.calendarCriteria}>
                      Por fecha de entrega
                    </span>
                  </div>

                  <div className={styles.calendarArrows}>
                    <button
                      type="button"
                      className={styles.arrowBtn}
                      id="btn-cal-prev"
                      onClick={handlePrevMonth}
                      aria-label="Mes anterior"
                    >
                      <ChevronLeft size={18} strokeWidth={2} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className={styles.arrowBtn}
                      id="btn-cal-next"
                      onClick={handleNextMonth}
                      aria-label="Mes siguiente"
                    >
                      <ChevronRight
                        size={18}
                        strokeWidth={2}
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                </div>

                <div className={styles.weekdaysBar}>
                  {WEEKDAY_NAMES.map((w) => (
                    <div key={w} className={styles.weekdayCell}>
                      {w}
                    </div>
                  ))}
                </div>

                <div className={styles.monthGrid}>
                  {calendarGrid.map((cell, idx) => {
                    const dayOrders = ordersByDate[cell.isoDate] || [];
                    const isToday =
                      new Date().getFullYear() === currentYear &&
                      new Date().getMonth() === currentMonth &&
                      new Date().getDate() === cell.dayNumber &&
                      cell.isCurrentMonth;

                    return (
                      <div
                        key={idx}
                        className={`${styles.calendarCell} ${!cell.isCurrentMonth ? styles.cellOverflow : ''} ${dayOrders.length > 0 ? styles.cellHasOrders : ''}`}
                      >
                        <div className={styles.cellTopBar}>
                          <span className={styles.cellDayNum}>
                            {cell.displayLabel}
                          </span>
                          <div className={styles.cellBadges}>
                            {dayOrders.length > 1 && (
                              <span className={styles.dayCountBadge}>
                                {dayOrders.length} pedidos
                              </span>
                            )}
                            {isToday && (
                              <span className={styles.todayBadge}>Hoy</span>
                            )}
                          </div>
                        </div>

                        <div className={styles.ordersStack}>
                          {dayOrders.map((ord) => {
                            const st = getStatusInfo(ord.estado);
                            const pieces = getOrderPieces(ord);
                            const formattedCode =
                              ord.codigo_pedido ||
                              `AG-${String(ord.pedido_id).padStart(4, '0')}`;

                            return (
                              <div
                                key={ord.pedido_id}
                                className={`${styles.dayCard} ${st.isInProgress ? styles.dayCardActive : ''}`}
                              >
                                <div className={styles.dayCardHeader}>
                                  <span>{formattedCode}</span>
                                  <ArrowUpRight
                                    size={13}
                                    strokeWidth={2}
                                    aria-hidden="true"
                                  />
                                </div>

                                <span
                                  className={`${styles.statusPill} ${getStatusStyleClass(st.badgeClass)}`}
                                >
                                  {st.label}
                                </span>

                                <div className={styles.dayOrderDetails}>
                                  <span>
                                    {formatPrice(ord.monto_total)} · {pieces}{' '}
                                    {pieces === 1 ? 'pieza' : 'piezas'}
                                  </span>
                                  <span className={styles.dayOrderMeta}>
                                    {ord.lugar_entrega || 'Panadería'} ·{' '}
                                    {formatPaymentMethod(ord.pago)}
                                  </span>
                                </div>

                                <button
                                  type="button"
                                  className={styles.dayDetailLink}
                                  onClick={() =>
                                    handleViewOrderDetail(ord.pedido_id)
                                  }
                                >
                                  Ver detalle
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className={styles.calendarFooter}>
                  <span>
                    {currentMonthOrdersCount > 0
                      ? `${currentMonthOrdersCount} ${currentMonthOrdersCount === 1 ? 'entrega' : 'entregas'} en este mes`
                      : `${filteredOrders.length} ${filteredOrders.length === 1 ? 'entrega registrada' : 'entregas registradas'}`}
                  </span>
                  <span>Importes en MXN</span>
                </div>
              </div>

              {complementaryOrders.length > 0 && (
                <div className={styles.complementarySection}>
                  <h3 className={styles.complementaryTitle}>
                    También en tu historial
                  </h3>
                  <div className={styles.complementaryList}>
                    {complementaryOrders.map((ord) => {
                      const st = getStatusInfo(ord.estado);
                      const pieces =
                        ord.total_piezas ||
                        (ord.detalles
                          ? ord.detalles.reduce((acc, d) => acc + d.cantidad, 0)
                          : 0);
                      const formattedCode =
                        ord.codigo_pedido ||
                        `AG-${String(ord.pedido_id).padStart(4, '0')}`;

                      return (
                        <div
                          key={ord.pedido_id}
                          className={styles.complementaryCard}
                        >
                          <div className={styles.compRef}>
                            <h4 className={styles.compCode}>{formattedCode}</h4>
                            <span className={styles.compPieces}>
                              {pieces} {pieces === 1 ? 'pieza' : 'piezas'}
                            </span>
                          </div>

                          <div className={styles.compDates}>
                            <span className={styles.compDelivery}>
                              Entrega: {formatOrderDate(ord.fecha_entrega)}
                            </span>
                            <span className={styles.compCreation}>
                              Pedido: {formatOrderDate(ord.fecha_pedido)} ·{' '}
                              {ord.lugar_entrega || 'Panadería'}
                            </span>
                          </div>

                          <div>
                            <span
                              className={`${styles.statusPill} ${getStatusStyleClass(st.badgeClass)}`}
                            >
                              {st.label}
                            </span>
                          </div>

                          <div className={styles.compPayment}>
                            <span>{ord.pago || 'Efectivo'}</span>
                          </div>

                          <strong className={styles.compAmount}>
                            {formatPrice(ord.monto_total)}
                          </strong>

                          <div>
                            <button
                              type="button"
                              className={styles.detailBtn}
                              onClick={() =>
                                handleViewOrderDetail(ord.pedido_id)
                              }
                            >
                              Ver detalle
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <p className={styles.complementaryDisclaimer}>
                    Historial de pedidos: las fechas y los estados se muestran
                    conforme fueron registrados en el sistema.
                  </p>
                </div>
              )}
            </div>
          )}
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

export default OrdersPage;
