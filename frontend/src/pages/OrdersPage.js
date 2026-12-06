import React, { useState, useEffect, useMemo } from 'react';
import { Navbar } from '../components/Navbar';
import { useAuth } from '../context/AuthContext';
import { fetchUserOrders } from '../services/orderService';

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
    monto_total: 296.00,
    total_piezas: 7,
    detalles: [
      {
        detalle_pedido_id: 1,
        pedido_id: 1048,
        producto_id: 2,
        producto_nombre: 'Conchas',
        producto_imagen_url: 'https://res.cloudinary.com/du7fghgi8/image/upload/v1792981331/concha_mantequilla.jpg',
        producto_categoria: 'DULCE',
        producto_es_personalizable: true,
        producto_precio_base: 22.00,
        cantidad: 4,
        precio_unitario: 25.00,
        subtotal: 100.00,
        sabor: { opcion: 'Vainilla' },
        topping: { opcion: 'Chispas' },
        relleno: { opcion: 'Sin relleno' },
        notas: 'Demo: sin azúcar extra en la superficie.'
      },
      {
        detalle_pedido_id: 2,
        pedido_id: 1048,
        producto_id: 4,
        producto_nombre: 'Roles de canela',
        producto_imagen_url: 'https://res.cloudinary.com/du7fghgi8/image/upload/v1792981332/roles_canela.jpg',
        producto_categoria: 'DULCE',
        producto_es_personalizable: false,
        producto_precio_base: 38.00,
        cantidad: 2,
        precio_unitario: 38.00,
        subtotal: 76.00,
        sabor: null,
        topping: null,
        relleno: null,
        notas: null
      },
      {
        detalle_pedido_id: 3,
        pedido_id: 1048,
        producto_id: 7,
        producto_nombre: 'Panqué casero',
        producto_imagen_url: 'https://res.cloudinary.com/du7fghgi8/image/upload/v1792981332/pan_mantequilla.jpg',
        producto_categoria: 'DULCE',
        producto_es_personalizable: false,
        producto_precio_base: 120.00,
        cantidad: 1,
        precio_unitario: 120.00,
        subtotal: 120.00,
        sabor: null,
        topping: null,
        relleno: null,
        notas: null
      }
    ]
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
    monto_total: 240.00,
    total_piezas: 2,
    detalles: [
      {
        detalle_pedido_id: 4,
        pedido_id: 1044,
        producto_id: 1,
        producto_nombre: 'Pay',
        producto_imagen_url: 'https://res.cloudinary.com/du7fghgi8/image/upload/v1792981331/pay_pina.jpg',
        producto_categoria: 'DULCE',
        producto_es_personalizable: true,
        producto_precio_base: 120.00,
        cantidad: 2,
        precio_unitario: 120.00,
        subtotal: 240.00,
        sabor: { opcion: 'Piña' },
        topping: null,
        relleno: null,
        notas: null
      }
    ]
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
    monto_total: 126.00,
    total_piezas: 4,
    detalles: [
      {
        detalle_pedido_id: 5,
        pedido_id: 1038,
        producto_id: 5,
        producto_nombre: 'Bollitos Integrales',
        producto_imagen_url: 'https://res.cloudinary.com/du7fghgi8/image/upload/v1792981331/bollito_relleno.jpg',
        producto_categoria: 'DULCE',
        producto_es_personalizable: false,
        producto_precio_base: 31.50,
        cantidad: 4,
        precio_unitario: 31.50,
        subtotal: 126.00,
        sabor: null,
        topping: null,
        relleno: null,
        notas: null
      }
    ]
  }
];

const SPANISH_MONTHS = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
];

const SPANISH_MONTHS_SHORT = [
  'ene', 'feb', 'mar', 'abr', 'may', 'jun',
  'jul', 'ago', 'sep', 'oct', 'nov', 'dic'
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
    currency: 'MXN'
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
      dateLabel: dateKey !== 'sin-fecha' ? formatOrderDate(dateKey) : 'Fecha por confirmar',
      orders: groupOrders,
      isMultiOrder: groupOrders.length > 1,
      totalPieces,
      dayTotal: Math.round(dayTotal * 100) / 100,
      hasCancelled,
      inProgressCount
    };
  });
}

export function getStatusInfo(status) {
  const s = String(status || '').toUpperCase();
  if (s === 'PENDIENTE' || s === 'EN PREPARACION' || s === 'EN PREPARACIÓN') {
    return {
      label: 'En preparación',
      badgeClass: 'status-badge-preparing',
      isInProgress: true
    };
  }
  if (s === 'LISTO_PARA_RECOGER') {
    return {
      label: 'Listo para recoger',
      badgeClass: 'status-badge-ready',
      isInProgress: true
    };
  }
  if (s === 'ENTREGADO') {
    return {
      label: 'Entregado',
      badgeClass: 'status-badge-delivered',
      isInProgress: false
    };
  }
  if (s === 'CANCELADO') {
    return {
      label: 'Cancelado',
      badgeClass: 'status-badge-cancelled',
      isInProgress: false
    };
  }
  return {
    label: status || 'Pendiente',
    badgeClass: 'status-badge-preparing',
    isInProgress: true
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

  // 1. Filtrar pedidos activos (en preparación / listos), priorizando vigentes sobre vencidos
  const activeOrders = orderList.filter((o) => getStatusInfo(o.estado).isInProgress);
  const currentActiveOrders = activeOrders.filter((o) => o.esta_vencido !== true);

  // Si todos los pedidos activos están marcados como vencidos, abrir en el mes actual
  if (activeOrders.length > 0 && currentActiveOrders.length === 0) {
    return new Date();
  }

  // Buscar el pedido activo vigente más próximo/antiguo
  if (currentActiveOrders.length > 0) {
    const sortedActive = [...currentActiveOrders].sort((a, b) => {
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

  // Si no hay pedidos activos, buscar el pedido más antiguo de todos los registrados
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

export function OrdersPage({
  cartCount = 0,
  onOpenCart,
  onNavigate,
  initialOrders = null,
  initialView = 'table',
  initialStatus = 'todos'
}) {
  const { user, token, isAuthenticated } = useAuth();
  const [orders, setOrders] = useState(initialOrders || []);
  const [loading, setLoading] = useState(!initialOrders);
  const [currentView, setCurrentView] = useState(initialView); // 'table' | 'calendar'
  const [statusFilter, setStatusFilter] = useState(initialStatus); // 'todos' | 'en_curso'
  const [collapsedDates, setCollapsedDates] = useState({});

  // Para navegación de calendario: empezar desde el mes del pedido activo más antiguo
  const [calendarDate, setCalendarDate] = useState(() => getInitialCalendarDate(initialOrders));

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
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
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

  // Cálculos de conteo
  const inProgressCount = useMemo(() => {
    return orders.filter((o) => getStatusInfo(o.estado).isInProgress).length;
  }, [orders]);

  const totalOrdersCount = orders.length;

  // Filtrado por estado
  const filteredOrders = useMemo(() => {
    if (statusFilter === 'en_curso') {
      return orders.filter((o) => getStatusInfo(o.estado).isInProgress);
    }
    return orders;
  }, [orders, statusFilter]);

  // Agrupación por fecha de entrega para la vista de tabla
  const tableOrderGroups = useMemo(() => {
    return groupOrdersByDeliveryDate(filteredOrders);
  }, [filteredOrders]);

  const toggleDateGroup = (dateKey) => {
    setCollapsedDates((prev) => ({
      ...prev,
      [dateKey]: !prev[dateKey]
    }));
  };

  // Construcción de la matriz para el calendario
  const currentYear = calendarDate.getFullYear();
  const currentMonth = calendarDate.getMonth();

  const calendarGrid = useMemo(() => {
    const firstDayOfWeek = new Date(currentYear, currentMonth, 1).getDay();
    // En JS 0 es domingo, ajustar para que lunes sea 0
    const startOffset = firstDayOfWeek === 0 ? 6 : firstDayOfWeek - 1;

    const totalDaysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
    const prevMonthDays = new Date(currentYear, currentMonth, 0).getDate();

    const cells = [];

    // Días del mes anterior
    for (let i = startOffset - 1; i >= 0; i--) {
      const dayNum = prevMonthDays - i;
      const dateObj = new Date(currentYear, currentMonth - 1, dayNum);
      const isoStr = `${dateObj.getFullYear()}-${String(dateObj.getMonth() + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
      cells.push({
        dayNumber: dayNum,
        isCurrentMonth: false,
        isoDate: isoStr,
        displayLabel: `${dayNum} ${SPANISH_MONTHS_SHORT[dateObj.getMonth()]}`
      });
    }

    // Días del mes actual
    for (let i = 1; i <= totalDaysInMonth; i++) {
      const isoStr = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-${String(i).padStart(2, '0')}`;
      cells.push({
        dayNumber: i,
        isCurrentMonth: true,
        isoDate: isoStr,
        displayLabel: String(i)
      });
    }

    // Días del mes siguiente para completar la semana (múltiplo de 7)
    const remaining = (7 - (cells.length % 7)) % 7;
    for (let i = 1; i <= remaining; i++) {
      const dateObj = new Date(currentYear, currentMonth + 1, i);
      const isoStr = `${dateObj.getFullYear()}-${String(dateObj.getMonth() + 1).padStart(2, '0')}-${String(i).padStart(2, '0')}`;
      cells.push({
        dayNumber: i,
        isCurrentMonth: false,
        isoDate: isoStr,
        displayLabel: `${i} ${SPANISH_MONTHS_SHORT[dateObj.getMonth()]}`
      });
    }

    return cells;
  }, [currentYear, currentMonth]);

  // Agrupar pedidos por fecha de entrega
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

  // Pedidos visibles en la cuadrícula
  const visibleDatesSet = useMemo(() => {
    return new Set(calendarGrid.map((c) => c.isoDate));
  }, [calendarGrid]);

  // Pedidos que están fuera de la cuadrícula visible del mes actual
  const complementaryOrders = useMemo(() => {
    return filteredOrders.filter((o) => {
      const d = (o.fecha_entrega || '').split('T')[0];
      return !visibleDatesSet.has(d);
    });
  }, [filteredOrders, visibleDatesSet]);

  // Total de entregas en el mes mostrado en el calendario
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
    <div className="azomalli-app orders-page-view">
      <Navbar cartCount={cartCount} onOpenCart={onOpenCart} onNavigate={onNavigate} />

      <main className="orders-main-wrapper">
        <div className="orders-container">
          {/* Encabezado de página (Figma 81:34) */}
          <div className="orders-page-header">
            <div className="orders-title-group">
              <span className="orders-eyebrow">DE NUESTRAS MANOS A TU MESA</span>
              <h1 className="orders-headline">Mis pedidos</h1>
              <p className="orders-lead">
                Consulta tu historial y descubre cómo va tu próximo antojo.
              </p>
            </div>

            <button
              type="button"
              className="btn-explore-catalog"
              id="btn-explore-catalog"
              onClick={() => onNavigate && onNavigate('/catalogo')}
            >
              <span>Explorar catálogo</span>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="7" y1="17" x2="17" y2="7"></line>
                <polyline points="7 7 17 7 17 17"></polyline>
              </svg>
            </button>
          </div>

          {/* Historial y seguimiento (Figma 81:43) */}
          <div className="orders-controls-section">
            <div className="orders-filters-row">
              {/* Filtros de estado (Figma 81:45) */}
              <div className="orders-pill-group status-filter-group" role="tablist" aria-label="Filtro por estado de pedido">
                <button
                  type="button"
                  className={`orders-pill-btn ${statusFilter === 'todos' ? 'is-active' : ''}`}
                  id="filter-all-orders-btn"
                  onClick={() => setStatusFilter('todos')}
                  role="tab"
                  aria-selected={statusFilter === 'todos'}
                >
                  Todos ({totalOrdersCount})
                </button>
                <button
                  type="button"
                  className={`orders-pill-btn ${statusFilter === 'en_curso' ? 'is-active' : ''}`}
                  id="filter-active-orders-btn"
                  onClick={() => setStatusFilter('en_curso')}
                  role="tab"
                  aria-selected={statusFilter === 'en_curso'}
                >
                  En curso ({inProgressCount})
                </button>
              </div>

              {/* Selector de vista: Tabla / Calendario (Figma 81:50) */}
              <div className="orders-view-controls">
                <div className="orders-pill-group view-selector-group" role="tablist" aria-label="Selector de visualización">
                  <button
                    type="button"
                    className={`orders-pill-btn ${currentView === 'table' ? 'is-active' : ''}`}
                    id="view-table-btn"
                    onClick={() => setCurrentView('table')}
                    role="tab"
                    aria-selected={currentView === 'table'}
                  >
                    Tabla
                  </button>
                  <button
                    type="button"
                    className={`orders-pill-btn ${currentView === 'calendar' ? 'is-active' : ''}`}
                    id="view-calendar-btn"
                    onClick={() => setCurrentView('calendar')}
                    role="tab"
                    aria-selected={currentView === 'calendar'}
                  >
                    Calendario
                  </button>
                </div>
              </div>
            </div>

            <p className="orders-view-caption">
              Vista {currentView === 'table' ? 'Tabla' : 'Calendario'} activa para {displayName}.
            </p>
          </div>

          {/* VISTA 1: TABLA (Figma 15:10586 / 81:57) */}
          {currentView === 'table' && (
            <div className="orders-table-card" id="orders-table-wrapper">
              <div className="orders-table-header-row">
                <span className="col-header col-id">Pedido</span>
                <span className="col-header col-date">Fecha de pedido</span>
                <span className="col-header col-date">Fecha de entrega</span>
                <span className="col-header col-place">Lugar de entrega</span>
                <span className="col-header col-status">Estado</span>
                <span className="col-header col-payment">Pago</span>
                <span className="col-header col-total">Total</span>
                <span className="col-header col-action">Acción</span>
              </div>

              <div className="orders-table-body">
                {loading ? (
                  <div className="orders-loading-state">
                    <div className="orders-spinner" />
                    <p>Cargando pedidos...</p>
                  </div>
                ) : filteredOrders.length === 0 ? (
                  <div className="orders-empty-state">
                    <p>
                      {orders.length === 0
                        ? 'Aún no tienes pedidos registrados.'
                        : 'No se encontraron pedidos con este filtro.'}
                    </p>
                  </div>
                ) : (
                  tableOrderGroups.map((group) => {
                    const renderOrderRow = (pedido, options = {}) => {
                      const { isGrouped = false, isLastInGroup = false } = options;
                      const st = getStatusInfo(pedido.estado);
                      const formattedCode = pedido.codigo_pedido || `AG-${String(pedido.pedido_id).padStart(4, '0')}`;
                      const pieces = getOrderPieces(pedido);

                      return (
                        <div
                          key={pedido.pedido_id}
                          className={`orders-table-row ${isGrouped ? 'is-grouped-row' : ''} ${isLastInGroup ? 'is-last-in-group' : ''}`}
                          data-order-id={pedido.pedido_id}
                        >
                          <span className="col-cell col-id order-id-stack">
                            <span className="order-code-text">{formattedCode}</span>
                            {pieces > 0 && (
                              <span className="order-code-subtext">
                                {pieces} {pieces === 1 ? 'pieza' : 'piezas'}
                              </span>
                            )}
                          </span>
                          <span className="col-cell col-date order-date-cell">
                            {formatOrderDate(pedido.fecha_pedido)}
                          </span>
                          <span className={`col-cell col-date order-date-cell ${isGrouped ? 'is-grouped-date' : ''}`}>
                            <span>{formatOrderDate(pedido.fecha_entrega)}</span>
                            {pedido.esta_vencido === true && (
                              <span className="status-pill status-badge-overdue order-inline-overdue-pill">
                                Fecha vencida
                              </span>
                            )}
                          </span>
                          <span className="col-cell col-place order-place-cell" title={pedido.lugar_entrega || 'Panadería'}>
                            {pedido.lugar_entrega || 'Panadería'}
                          </span>
                          <span className="col-cell col-status">
                            <span className={`status-pill ${st.badgeClass}`}>{st.label}</span>
                          </span>
                          <span className="col-cell col-payment order-payment-cell">
                            {formatPaymentMethod(pedido.pago)}
                          </span>
                          <span className="col-cell col-total order-total-cell">
                            {formatPrice(pedido.monto_total)}
                          </span>
                          <span className="col-cell col-action">
                            <button
                              type="button"
                              className="btn-view-order-detail"
                              onClick={() => handleViewOrderDetail(pedido.pedido_id)}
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
                        className={`orders-day-group ${isCollapsed ? 'is-collapsed' : ''}`}
                        data-delivery-date={group.dateKey}
                      >
                        <div className="orders-day-group-header">
                          <div className="orders-day-group-title-wrap">
                            <span className="orders-day-group-icon" aria-hidden="true">
                              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                                <line x1="16" y1="2" x2="16" y2="6"></line>
                                <line x1="8" y1="2" x2="8" y2="6"></line>
                                <line x1="3" y1="10" x2="21" y2="10"></line>
                              </svg>
                            </span>
                            <span className="orders-day-group-date">
                              Entregas del {group.dateLabel}
                            </span>
                            <span className="orders-day-group-count">
                              {group.orders.length} pedidos
                            </span>
                            {group.totalPieces > 0 && (
                              <span className="orders-day-group-meta">
                                · {group.totalPieces} {group.totalPieces === 1 ? 'pieza' : 'piezas'}
                              </span>
                            )}
                          </div>

                          <div className="orders-day-group-right">
                            <span className="orders-day-group-total">
                              {group.hasCancelled ? 'Total activo del día:' : 'Total del día:'}{' '}
                              <strong>{formatPrice(group.dayTotal)}</strong>
                            </span>
                            <button
                              type="button"
                              className="orders-day-group-toggle"
                              onClick={() => toggleDateGroup(group.dateKey)}
                              aria-expanded={!isCollapsed}
                            >
                              <span>{isCollapsed ? 'Mostrar' : 'Ocultar'}</span>
                              <svg
                                className={`orders-day-group-chevron ${isCollapsed ? 'is-rotated' : ''}`}
                                width="14"
                                height="14"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2.2"
                              >
                                <polyline points="6 9 12 15 18 9"></polyline>
                              </svg>
                            </button>
                          </div>
                        </div>

                        {!isCollapsed && (
                          <div className="orders-day-group-rows">
                            {group.orders.map((pedido, idx) =>
                              renderOrderRow(pedido, {
                                isGrouped: true,
                                isLastInGroup: idx === group.orders.length - 1
                              })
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

          {/* VISTA 2: CALENDARIO (Figma 81:1619 / 81:1659) */}
          {currentView === 'calendar' && (
            <div className="orders-calendar-container" id="orders-calendar-wrapper">
              <div className="calendar-panel-card">
                {/* Encabezado del mes */}
                <div className="calendar-card-header">
                  <div className="calendar-title-wrap">
                    <h2 className="calendar-current-month">
                      {SPANISH_MONTHS[currentMonth]} {currentYear}
                    </h2>
                    <span className="calendar-criteria-text">Por fecha de entrega</span>
                  </div>

                  <div className="calendar-month-arrows">
                    <button
                      type="button"
                      className="btn-calendar-arrow"
                      id="btn-cal-prev"
                      onClick={handlePrevMonth}
                      aria-label="Mes anterior"
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <polyline points="15 18 9 12 15 6"></polyline>
                      </svg>
                    </button>
                    <button
                      type="button"
                      className="btn-calendar-arrow"
                      id="btn-cal-next"
                      onClick={handleNextMonth}
                      aria-label="Mes siguiente"
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <polyline points="9 18 15 12 9 6"></polyline>
                      </svg>
                    </button>
                  </div>
                </div>

                {/* Días de la semana */}
                <div className="calendar-weekdays-bar">
                  {WEEKDAY_NAMES.map((w) => (
                    <div key={w} className="weekday-header-cell">
                      {w}
                    </div>
                  ))}
                </div>

                {/* Matriz del mes */}
                <div className="calendar-month-grid">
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
                        className={`calendar-cell ${cell.isCurrentMonth ? 'cell-current-month' : 'cell-overflow-month'} ${dayOrders.length > 0 ? 'cell-has-orders' : ''}`}
                      >
                        <div className="cell-top-bar">
                          <span className="cell-day-num">{cell.displayLabel}</span>
                          <div className="cell-top-badges">
                            {dayOrders.length > 1 && (
                              <span className="calendar-day-count-badge">
                                {dayOrders.length} pedidos
                              </span>
                            )}
                            {isToday && <span className="today-badge-text">Hoy</span>}
                          </div>
                        </div>

                        {/* Tarjetas de pedido dentro del día */}
                        <div className={`calendar-cell-orders-stack ${dayOrders.length > 1 ? 'has-multiple' : ''}`}>
                          {dayOrders.map((ord) => {
                            const st = getStatusInfo(ord.estado);
                            const pieces = getOrderPieces(ord);
                            const formattedCode = ord.codigo_pedido || `AG-${String(ord.pedido_id).padStart(4, '0')}`;

                            return (
                              <div
                                key={ord.pedido_id}
                                className={`order-day-card ${st.isInProgress ? 'order-card-in-progress' : 'order-card-completed'}`}
                              >
                                <div className="order-day-card-header">
                                  <span className="day-order-code">{formattedCode}</span>
                                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                    <line x1="7" y1="17" x2="17" y2="7"></line>
                                    <polyline points="7 7 17 7 17 17"></polyline>
                                  </svg>
                                </div>

                                <span className={`status-pill ${st.badgeClass}`}>{st.label}</span>
                                {ord.esta_vencido === true && (
                                  <span className="status-pill status-badge-overdue">
                                    Fecha vencida
                                  </span>
                                )}

                                <div className="day-order-details">
                                  <span className="day-order-amount-pieces">
                                    {formatPrice(ord.monto_total)} · {pieces} {pieces === 1 ? 'pieza' : 'piezas'}
                                  </span>
                                  <span className="day-order-meta">
                                    {ord.lugar_entrega || 'Panadería'} · {formatPaymentMethod(ord.pago)}
                                  </span>
                                </div>

                                <button
                                  type="button"
                                  className="day-order-link-detail"
                                  onClick={() => handleViewOrderDetail(ord.pedido_id)}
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

                {/* Resumen del mes */}
                <div className="calendar-footer-summary">
                  <span className="calendar-summary-stat">
                    {currentMonthOrdersCount > 0
                      ? `${currentMonthOrdersCount} ${currentMonthOrdersCount === 1 ? 'entrega' : 'entregas'} en este mes`
                      : `${filteredOrders.length} ${filteredOrders.length === 1 ? 'entrega registrada' : 'entregas registradas'}`}
                  </span>
                  <span className="calendar-currency-stat">Importes en MXN</span>
                </div>
              </div>

              {/* Historial complementario (Pedidos fuera del mes - Figma 81:1809) */}
              {complementaryOrders.length > 0 && (
                <div className="complementary-history-section">
                  <h3 className="complementary-title">También en tu historial</h3>
                  <div className="complementary-cards-list">
                    {complementaryOrders.map((ord) => {
                      const st = getStatusInfo(ord.estado);
                      const pieces = ord.total_piezas || (ord.detalles ? ord.detalles.reduce((acc, d) => acc + d.cantidad, 0) : 0);
                      const formattedCode = ord.codigo_pedido || `AG-${String(ord.pedido_id).padStart(4, '0')}`;

                      return (
                        <div key={ord.pedido_id} className="complementary-order-card">
                          <div className="comp-ref-block">
                            <h4 className="comp-order-code">{formattedCode}</h4>
                            <span className="comp-order-pieces">
                              {pieces} {pieces === 1 ? 'pieza' : 'piezas'}
                            </span>
                          </div>

                          <div className="comp-dates-block">
                            <span className="comp-delivery-date">Entrega: {formatOrderDate(ord.fecha_entrega)}</span>
                            <span className="comp-creation-date">
                              Pedido: {formatOrderDate(ord.fecha_pedido)} · {ord.lugar_entrega || 'Panadería'}
                            </span>
                          </div>

                          <div className="comp-status-block">
                            <span className={`status-pill ${st.badgeClass}`}>{st.label}</span>
                          </div>

                          <div className="comp-payment-block">
                            <span>{ord.pago || 'Efectivo'}</span>
                          </div>

                          <div className="comp-amount-block">
                            <strong className="comp-amount-text">{formatPrice(ord.monto_total)}</strong>
                          </div>

                          <div className="comp-action-block">
                            <button
                              type="button"
                              className="btn-view-order-detail"
                              onClick={() => handleViewOrderDetail(ord.pedido_id)}
                            >
                              Ver detalle
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <p className="complementary-disclaimer">
                    Historial de pedidos: las fechas y los estados se muestran conforme fueron registrados en el sistema.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </main>

      <footer className="orders-page-footer">
        <span className="footer-title">De nuestras manos a tu mesa.</span>
        <span className="footer-credits">Las Glorias de Azomalli · MXN</span>
      </footer>
    </div>
  );
}

export default OrdersPage;