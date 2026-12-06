import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { AdminSidebar } from '../components/AdminSidebar';
import { AdminTopBar } from '../components/AdminTopBar';
import { useAuth } from '../context/AuthContext';
import { fetchDashboard } from '../services/adminService';
import { getPaymentStatusInfo } from '../services/paymentService';
import { getStatusInfo } from './OrdersPage';

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const DASHBOARD_MAX_DAYS = 92;

/** Convierte 'YYYY-MM-DD' en Date local (sin desfase de zona horaria). */
export function parseIsoDate(value) {
  const [y, m, d] = String(value || '').split('T')[0].split('-').map((n) => parseInt(n, 10));
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

/** Date local -> 'YYYY-MM-DD'. */
export function toIsoDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** '2026-10-04' -> '04 oct 2026' */
export function formatShortDate(value, withYear = true) {
  const date = parseIsoDate(value);
  if (!date) return '';
  const base = `${String(date.getDate()).padStart(2, '0')} ${MESES[date.getMonth()]}`;
  return withYear ? `${base} ${date.getFullYear()}` : base;
}

/** Rango legible: '28 sep – 04 oct 2026' (o con ambos años si difieren). */
export function formatRangeLabel(desde, hasta) {
  const d1 = parseIsoDate(desde);
  const d2 = parseIsoDate(hasta);
  if (!d1 || !d2) return 'Seleccionar periodo';
  if (d1.getFullYear() === d2.getFullYear()) {
    return `${formatShortDate(desde, false)} – ${formatShortDate(hasta, true)}`;
  }
  return `${formatShortDate(desde, true)} – ${formatShortDate(hasta, true)}`;
}

/** '2026-09-28' -> 'Lun 28' */
export function formatDayLabel(value) {
  const date = parseIsoDate(value);
  if (!date) return '';
  return `${DIAS[date.getDay()]} ${String(date.getDate()).padStart(2, '0')}`;
}

/** 1046 -> '$1,046.00' */
export function formatMoney(value) {
  const num = Number(value) || 0;
  return `$${num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** Formato compacto para eje Y: 0 -> '$0', 600 -> '$600', 1500 -> '$1.5k', 15000 -> '$15k'. */
export function formatCompactCurrency(value) {
  const num = Number(value) || 0;
  if (num >= 1000000) {
    const m = num / 1000000;
    return `$${m % 1 === 0 ? m.toFixed(0) : m.toFixed(1)}M`;
  }
  if (num >= 1000) {
    const k = num / 1000;
    return `$${k >= 10 || k % 1 === 0 ? Math.round(k) : k.toFixed(1)}k`;
  }
  return `$${Math.round(num).toLocaleString('en-US')}`;
}

/** Tope "bonito" para el eje Y: 542 -> 600, 90 -> 100, 1260 -> 1500. */
export function niceCeiling(max) {
  if (!max || max <= 0) return 0;
  const magnitude = Math.pow(10, Math.floor(Math.log10(max)));
  const steps = [1, 1.5, 2, 3, 4, 5, 6, 8, 10];
  const step = steps.find((s) => s * magnitude >= max) || 10;
  return step * magnitude;
}

const plural = (n, singular, pluralWord) => `${n} ${n === 1 ? singular : pluralWord}`;

function renderDeltaBadge(deltaPct) {
  if (deltaPct === undefined) return null;
  if (deltaPct === null) {
    return <span className="admin-kpi-delta is-neutral">Nuevo</span>;
  }
  if (deltaPct === 0) {
    return <span className="admin-kpi-delta is-neutral">0% vs. ant.</span>;
  }
  const isPositive = deltaPct > 0;
  const sign = isPositive ? '+' : '';
  return (
    <span className={`admin-kpi-delta ${isPositive ? 'is-positive' : 'is-negative'}`}>
      {sign}
      {deltaPct}% vs. ant.
    </span>
  );
}

/* ── Gráfica de barras en SVG interactiva ───────────────────────────── */

const CHART = { width: 660, height: 248, top: 24, right: 16, bottom: 34, left: 60 };

export function SalesBarChart({ data = [], onSelectDay }) {
  const [activeIndex, setActiveIndex] = useState(null);

  const maxValue = Math.max(0, ...data.map((d) => Number(d.importe) || 0));
  const ceiling = niceCeiling(maxValue);
  const plotW = CHART.width - CHART.left - CHART.right;
  const plotH = CHART.height - CHART.top - CHART.bottom;
  const baseY = CHART.top + plotH;
  const slot = data.length ? plotW / data.length : plotW;
  const barW = Math.max(4, Math.min(40, slot * 0.6));
  const labelEvery = Math.max(1, Math.ceil(data.length / 8));
  const showValues = data.length <= 7;
  const ticks = ceiling ? [0, ceiling / 2, ceiling] : [0];

  const summary = data
    .filter((d) => Number(d.importe) > 0)
    .map((d) => `${formatDayLabel(d.fecha)}: ${formatMoney(d.importe)}`)
    .join(', ');

  const activePoint = activeIndex !== null && data[activeIndex] ? data[activeIndex] : null;
  const activeCx =
    activePoint !== null ? CHART.left + slot * activeIndex + slot / 2 : 0;
  const activeLeftPct = activePoint !== null ? (activeCx / CHART.width) * 100 : 0;

  return (
    <div
      className="admin-dashboard-chart-interactive"
      onMouseLeave={() => setActiveIndex(null)}
    >
      {activePoint && (
        <div
          className="admin-chart-tooltip"
          role="status"
          id="sales-chart-tooltip"
          style={{ left: `${Math.min(84, Math.max(16, activeLeftPct))}%` }}
        >
          <strong className="admin-chart-tooltip-date">
            {formatShortDate(activePoint.fecha)}
          </strong>
          <span className="admin-chart-tooltip-amount">
            {formatMoney(activePoint.importe)}
          </span>
          <span className="admin-chart-tooltip-orders">
            {plural(activePoint.pedidos || 0, 'pedido', 'pedidos')}
          </span>
        </div>
      )}

      <svg
        id="sales-chart"
        className="admin-dashboard-chart-svg"
        viewBox={`0 0 ${CHART.width} ${CHART.height}`}
        role="img"
        aria-label={`Ventas por día. ${summary || 'Sin ventas en el periodo.'}`}
      >
        {ticks.map((t) => {
          const y = ceiling ? baseY - (t / ceiling) * plotH : baseY;
          return (
            <g key={t} className="chart-gridline">
              <line x1={CHART.left} x2={CHART.width - CHART.right} y1={y} y2={y} />
              <text x={CHART.left - 10} y={y + 4} textAnchor="end" className="chart-axis-label">
                {formatCompactCurrency(t)}
              </text>
            </g>
          );
        })}

        {data.map((d, i) => {
          const value = Number(d.importe) || 0;
          const cx = CHART.left + slot * i + slot / 2;
          const h = ceiling ? (value / ceiling) * plotH : 0;
          const isMax = value > 0 && value === maxValue;
          const isActive = activeIndex === i;
          const barH = value > 0 ? Math.max(h, 3) : 2;
          return (
            <g
              key={d.fecha}
              className={`chart-bar-group ${value > 0 ? 'has-value' : 'is-empty'} ${isMax ? 'is-max' : ''} ${isActive ? 'is-active' : ''}`}
              data-testid="chart-bar"
              tabIndex={0}
              role="button"
              aria-label={`${formatShortDate(d.fecha)}: ${formatMoney(value)}, ${plural(d.pedidos || 0, 'pedido', 'pedidos')}`}
              onMouseEnter={() => setActiveIndex(i)}
              onFocus={() => setActiveIndex(i)}
              onBlur={() => setActiveIndex(null)}
              onClick={() => {
                setActiveIndex(i);
                if (onSelectDay && value > 0) {
                  onSelectDay(d.fecha);
                }
              }}
              onKeyDown={(e) => {
                if ((e.key === 'Enter' || e.key === ' ') && onSelectDay && value > 0) {
                  e.preventDefault();
                  onSelectDay(d.fecha);
                }
              }}
            >
              <title>{`${formatDayLabel(d.fecha)} · ${formatMoney(value)} · ${plural(d.pedidos || 0, 'pedido', 'pedidos')}`}</title>
              <rect
                x={cx - slot / 2}
                y={CHART.top}
                width={slot}
                height={plotH}
                fill="transparent"
              />
              <rect
                x={cx - barW / 2}
                y={baseY - barH}
                width={barW}
                height={barH}
                rx={value > 0 ? 3 : 1}
                className="chart-bar"
              />
              {showValues && (
                <text x={cx} y={baseY - barH - 6} textAnchor="middle" className="chart-bar-value">
                  {value > 0 ? `$${Math.round(value).toLocaleString('en-US')}` : '—'}
                </text>
              )}
              {i % labelEvery === 0 && (
                <text x={cx} y={baseY + 20} textAnchor="middle" className="chart-axis-label">
                  {formatDayLabel(d.fecha)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/* ── Iconos ─────────────────────────────────────────────────────────── */

const Icon = ({ children }) => (
  <svg className="admin-kpi-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
);

const ICONS = {
  wallet: (
    <Icon>
      <path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1" />
      <path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4" />
    </Icon>
  ),
  bag: (
    <Icon>
      <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
      <path d="M3 6h18" />
      <path d="M16 10a4 4 0 0 1-8 0" />
    </Icon>
  ),
  clock: (
    <Icon>
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
    </Icon>
  ),
  users: (
    <Icon>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </Icon>
  )
};

const ArrowUpRight = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <line x1="7" y1="17" x2="17" y2="7" />
    <polyline points="7 7 17 7 17 17" />
  </svg>
);

const RefreshIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
    <path d="M21 3v5h-5" />
    <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
    <path d="M3 21v-5h5" />
  </svg>
);

/* ── Página ─────────────────────────────────────────────────────────── */

export function AdminDashboardPage({ initialData = null, onNavigate }) {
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

  const [data, setData] = useState(initialData);
  const [loading, setLoading] = useState(!initialData);
  const [error, setError] = useState('');
  const [lastUpdated, setLastUpdated] = useState(() => (initialData ? new Date() : null));

  const [pickerOpen, setPickerOpen] = useState(false);
  const [draftDesde, setDraftDesde] = useState(initialData?.rango?.desde || '');
  const [draftHasta, setDraftHasta] = useState(initialData?.rango?.hasta || '');
  const [rangeError, setRangeError] = useState('');

  const pickerRef = useRef(null);
  const abortControllerRef = useRef(null);
  const currentQueryRef = useRef({
    desde: initialData?.rango?.desde,
    hasta: initialData?.rango?.hasta
  });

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

  useEffect(() => {
    if (!pickerOpen) return undefined;
    const handleClickOutside = (event) => {
      if (pickerRef.current && !pickerRef.current.contains(event.target)) {
        setPickerOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setPickerOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [pickerOpen]);

  const loadDashboard = useCallback(async (params = {}, { silent = false } = {}) => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    abortControllerRef.current = controller;

    if (!silent) {
      setLoading(true);
      setError('');
    }
    try {
      const result = await fetchDashboard(
        params,
        null,
        controller ? { signal: controller.signal } : {}
      );
      setData(result);
      setDraftDesde(result?.rango?.desde || '');
      setDraftHasta(result?.rango?.hasta || '');
      currentQueryRef.current = {
        desde: result?.rango?.desde,
        hasta: result?.rango?.hasta
      };
      setLastUpdated(new Date());
      return { ok: true };
    } catch (err) {
      if (err && err.name === 'AbortError') {
        return { ok: false, aborted: true };
      }
      const msg = err.message || 'No pudimos cargar el dashboard.';
      if (!silent) {
        setError(msg);
      }
      return { ok: false, error: msg };
    } finally {
      if (!silent && abortControllerRef.current === controller) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!isAdmin || initialData) return undefined;
    loadDashboard();

    const handleRefresh = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      loadDashboard(currentQueryRef.current, { silent: true });
    };

    window.addEventListener('focus', handleRefresh);
    document.addEventListener('visibilitychange', handleRefresh);
    return () => {
      window.removeEventListener('focus', handleRefresh);
      document.removeEventListener('visibilitychange', handleRefresh);
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, [isAdmin, initialData, loadDashboard]);

  const applyRange = async (desde, hasta) => {
    if (!desde || !hasta) {
      setRangeError('Selecciona ambas fechas.');
      return;
    }
    if (desde > hasta) {
      setRangeError('La fecha inicial no puede ser posterior a la final.');
      return;
    }
    const d1 = parseIsoDate(desde);
    const d2 = parseIsoDate(hasta);
    if (d1 && d2) {
      const diffDays = Math.round((d2 - d1) / 86400000) + 1;
      if (diffDays > DASHBOARD_MAX_DAYS) {
        setRangeError(`El rango máximo permitido es de ${DASHBOARD_MAX_DAYS} días.`);
        return;
      }
    }
    setRangeError('');
    const result = await loadDashboard({ desde, hasta });
    if (result.ok) {
      setPickerOpen(false);
    } else if (result.error && pickerOpen) {
      setRangeError(result.error);
    }
  };

  const applyPreset = (days) => {
    const end = new Date();
    const start = new Date(end.getFullYear(), end.getMonth(), end.getDate() - (days - 1));
    const desde = toIsoDate(start);
    const hasta = toIsoDate(end);
    setDraftDesde(desde);
    setDraftHasta(hasta);
    applyRange(desde, hasta);
  };

  const applyCurrentMonthPreset = () => {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    const desde = toIsoDate(start);
    const hasta = toIsoDate(now);
    setDraftDesde(desde);
    setDraftHasta(hasta);
    applyRange(desde, hasta);
  };

  const kpis = data?.kpis || {};
  const operacion = data?.operacion_actual || {
    en_curso: kpis.en_curso || 0,
    en_preparacion: kpis.en_preparacion || 0,
    listos_para_recoger: kpis.listos_para_recoger || 0,
    entregas_hoy: 0,
    vencidos: 0,
    pagos_pendientes_mp: 0
  };
  const comparativa = data?.comparativa || {};
  const ventas = useMemo(() => data?.ventas_por_dia || [], [data]);
  const topProductos = data?.top_productos || [];
  const topMaxPieces = topProductos.length > 0 ? Math.max(1, ...topProductos.map((p) => p.piezas || 0)) : 1;
  const recientes = data?.pedidos_recientes || [];
  const hasSales = ventas.some((v) => Number(v.importe) > 0);
  const hasOpsAlerts =
    (operacion.vencidos || 0) > 0 ||
    (operacion.entregas_hoy || 0) > 0 ||
    (operacion.pagos_pendientes_mp || 0) > 0;

  if (auth && !isAuthLoading && !isAdmin) {
    return null;
  }

  const enPrep = operacion.en_preparacion || 0;
  const listos = operacion.listos_para_recoger || 0;
  const vencidos = operacion.vencidos || 0;

  return (
    <div className="admin-page-container">
      <AdminSidebar currentSection="dashboard" onNavigate={handleNav} />

      <div className="admin-main-area">
        <AdminTopBar breadcrumb="Panel de gestión / Dashboard" onNavigate={handleNav} />

        <main className="admin-content admin-dashboard" id="admin-dashboard-content">
          {/* Encabezado */}
          <section className="admin-page-header">
            <div className="admin-header-presentation">
              <h1 className="admin-page-title">Un vistazo al obrador</h1>
              <p className="admin-page-subtitle">
                Tus pedidos, panes y clientes del periodo, en un solo lugar.
              </p>
            </div>

            <div className="admin-header-actions admin-dashboard-controls">
              {/* Botón de actualización manual */}
              <button
                type="button"
                className="admin-btn admin-btn-secondary admin-dashboard-refresh-btn"
                id="dashboard-refresh-btn"
                aria-label="Actualizar datos del dashboard"
                disabled={loading}
                onClick={() =>
                  loadDashboard(
                    data?.rango
                      ? { desde: data.rango.desde, hasta: data.rango.hasta }
                      : {}
                  )
                }
              >
                <RefreshIcon />
                <span>Actualizar</span>
              </button>

              {/* Selector de rango */}
              <div className="admin-dashboard-range" ref={pickerRef}>
                <button
                  type="button"
                  className="admin-btn admin-btn-secondary admin-dashboard-range-btn"
                  id="dashboard-range-btn"
                  aria-expanded={pickerOpen}
                  aria-controls="dashboard-range-popover"
                  onClick={() => {
                    setRangeError('');
                    setPickerOpen((open) => !open);
                  }}
                >
                  <span id="dashboard-range-label">
                    {formatRangeLabel(data?.rango?.desde, data?.rango?.hasta)}
                  </span>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                    <line x1="16" y1="2" x2="16" y2="6" />
                    <line x1="8" y1="2" x2="8" y2="6" />
                    <line x1="3" y1="10" x2="21" y2="10" />
                  </svg>
                </button>

                {pickerOpen && (
                  <form
                    className="admin-dashboard-range-popover"
                    id="dashboard-range-popover"
                    aria-label="Seleccionar periodo"
                    onSubmit={(e) => {
                      e.preventDefault();
                      applyRange(draftDesde, draftHasta);
                    }}
                  >
                    <div className="admin-dashboard-range-presets">
                      <button type="button" className="admin-dashboard-chip" onClick={() => applyPreset(1)}>
                        Hoy
                      </button>
                      <button type="button" className="admin-dashboard-chip" onClick={() => applyPreset(7)}>
                        Últimos 7 días
                      </button>
                      <button type="button" className="admin-dashboard-chip" onClick={() => applyPreset(30)}>
                        Últimos 30 días
                      </button>
                      <button type="button" className="admin-dashboard-chip" onClick={applyCurrentMonthPreset}>
                        Este mes
                      </button>
                    </div>
                    <div className="admin-dashboard-range-fields">
                      <label htmlFor="dashboard-desde">
                        Desde
                        <input
                          type="date"
                          id="dashboard-desde"
                          value={draftDesde}
                          max={draftHasta || undefined}
                          onChange={(e) => setDraftDesde(e.target.value)}
                        />
                      </label>
                      <label htmlFor="dashboard-hasta">
                        Hasta
                        <input
                          type="date"
                          id="dashboard-hasta"
                          value={draftHasta}
                          min={draftDesde || undefined}
                          onChange={(e) => setDraftHasta(e.target.value)}
                        />
                      </label>
                    </div>
                    {rangeError && (
                      <p className="admin-dashboard-range-error" role="alert" id="dashboard-range-error">
                        {rangeError}
                      </p>
                    )}
                    <div className="admin-dashboard-range-actions">
                      <button type="button" className="admin-btn admin-btn-secondary" onClick={() => setPickerOpen(false)}>
                        Cancelar
                      </button>
                      <button type="submit" className="admin-btn admin-btn-primary" id="dashboard-range-apply" disabled={loading}>
                        Aplicar
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          </section>

          {error && (
            <div className="admin-dashboard-error" role="alert" id="dashboard-error">
              <span>{error}</span>
              <button
                type="button"
                className="admin-btn admin-btn-secondary"
                onClick={() =>
                  loadDashboard(
                    data?.rango
                      ? { desde: data.rango.desde, hasta: data.rango.hasta }
                      : {}
                  )
                }
              >
                Reintentar
              </button>
            </div>
          )}

          {loading && !data ? (
            <div className="admin-dashboard-skeleton" id="dashboard-loading" aria-busy="true">
              <div className="admin-dashboard-kpis">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="admin-kpi-card admin-skeleton-block" />
                ))}
              </div>
              <div className="admin-dashboard-grid">
                <div className="admin-dashboard-card admin-skeleton-block admin-skeleton-tall" />
                <div className="admin-dashboard-card admin-skeleton-block admin-skeleton-tall" />
              </div>
              <span className="sr-only">Cargando el resumen del obrador…</span>
            </div>
          ) : data ? (
            <div className={`admin-dashboard-body ${loading ? 'is-refreshing' : ''}`} aria-busy={loading}>
              {/* Franja de atención operativa (tiempo real) */}
              {hasOpsAlerts && (
                <section
                  className="admin-dashboard-ops-alerts"
                  id="dashboard-ops-alerts"
                  aria-label="Atención operativa del obrador"
                >
                  <span className="admin-ops-alerts-label">Atención hoy:</span>
                  <div className="admin-ops-alerts-chips">
                    {vencidos > 0 && (
                      <button
                        type="button"
                        id="alert-chip-overdue"
                        className="admin-ops-alert-chip is-danger"
                        onClick={() => handleNav('/admin/pedidos?tab=VENCIDOS')}
                      >
                        <strong>{vencidos}</strong>{' '}
                        {vencidos === 1 ? 'pedido vencido' : 'pedidos vencidos'}
                        <ArrowUpRight />
                      </button>
                    )}
                    {(operacion.entregas_hoy || 0) > 0 && (
                      <button
                        type="button"
                        id="alert-chip-today"
                        className="admin-ops-alert-chip is-warning"
                        onClick={() => handleNav('/admin/pedidos?tab=HOY')}
                      >
                        <strong>{operacion.entregas_hoy}</strong>{' '}
                        {operacion.entregas_hoy === 1 ? 'entrega hoy' : 'entregas hoy'}
                        <ArrowUpRight />
                      </button>
                    )}
                    {(operacion.pagos_pendientes_mp || 0) > 0 && (
                      <button
                        type="button"
                        id="alert-chip-pending-mp"
                        className="admin-ops-alert-chip is-info"
                        onClick={() => handleNav('/admin/pedidos?pago=PENDIENTE')}
                      >
                        <strong>{operacion.pagos_pendientes_mp}</strong>{' '}
                        {operacion.pagos_pendientes_mp === 1
                          ? 'pago MP pendiente'
                          : 'pagos MP pendientes'}
                        <ArrowUpRight />
                      </button>
                    )}
                  </div>
                </section>
              )}

              {/* KPIs */}
              <section className="admin-dashboard-kpis" aria-label="Indicadores del periodo">
                <article className="admin-kpi-card" id="kpi-importe">
                  <header className="admin-kpi-header">
                    <span className="admin-kpi-label">Importe confirmado</span>
                    {ICONS.wallet}
                  </header>
                  <div className="admin-kpi-value-row">
                    <strong className="admin-kpi-value">{formatMoney(kpis.importe)}</strong>
                    {renderDeltaBadge(comparativa.importe_delta_pct)}
                  </div>
                  <p className="admin-kpi-hint">
                    Ticket prom. {formatMoney(kpis.ticket_promedio || 0)}
                    {(kpis.importe_pendiente_pago || 0) > 0
                      ? ` · +${formatMoney(kpis.importe_pendiente_pago)} por confirmar en MP`
                      : ' · efectivo y pagos aprobados'}
                  </p>
                </article>

                <article className="admin-kpi-card" id="kpi-pedidos">
                  <header className="admin-kpi-header">
                    <span className="admin-kpi-label">Pedidos válidos</span>
                    {ICONS.bag}
                  </header>
                  <div className="admin-kpi-value-row">
                    <strong className="admin-kpi-value">{kpis.pedidos || 0}</strong>
                    {renderDeltaBadge(comparativa.pedidos_delta_pct)}
                  </div>
                  <p className="admin-kpi-hint">
                    {plural(kpis.piezas || 0, 'pieza', 'piezas')}
                    {(kpis.cancelados || 0) > 0
                      ? ` · ${plural(kpis.cancelados, 'cancelado', 'cancelados')}`
                      : ' en total'}
                  </p>
                </article>

                <article
                  className="admin-kpi-card is-clickable"
                  id="kpi-en-curso"
                  role="button"
                  tabIndex={0}
                  onClick={() => handleNav('/admin/pedidos?tab=EN_CURSO')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleNav('/admin/pedidos?tab=EN_CURSO');
                    }
                  }}
                >
                  <header className="admin-kpi-header">
                    <span className="admin-kpi-label">Pedidos en curso (global)</span>
                    {ICONS.clock}
                  </header>
                  <div className="admin-kpi-value-row">
                    <strong className="admin-kpi-value">{operacion.en_curso || 0}</strong>
                    {vencidos > 0 && (
                      <span className="admin-kpi-delta is-negative">
                        {vencidos} {vencidos === 1 ? 'vencido' : 'vencidos'}
                      </span>
                    )}
                  </div>
                  <p className="admin-kpi-hint">
                    {enPrep} en preparación · {listos} {listos === 1 ? 'listo' : 'listos'} para recoger
                  </p>
                </article>

                <article
                  className="admin-kpi-card is-clickable"
                  id="kpi-clientes"
                  role="button"
                  tabIndex={0}
                  onClick={() => handleNav('/admin/clientes')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleNav('/admin/clientes');
                    }
                  }}
                >
                  <header className="admin-kpi-header">
                    <span className="admin-kpi-label">Clientes compradores</span>
                    {ICONS.users}
                  </header>
                  <div className="admin-kpi-value-row">
                    <strong className="admin-kpi-value">{kpis.clientes_compradores || 0}</strong>
                    {renderDeltaBadge(comparativa.clientes_delta_pct)}
                  </div>
                  <p className="admin-kpi-hint">En el periodo seleccionado</p>
                </article>
              </section>

              {/* Ventas por día + Favoritos */}
              <section className="admin-dashboard-grid">
                <article className="admin-dashboard-card admin-dashboard-sales" aria-labelledby="sales-title">
                  <header className="admin-dashboard-card-header">
                    <div>
                      <h2 className="admin-dashboard-card-title" id="sales-title">
                        Ventas por día
                      </h2>
                    </div>
                    <div className="admin-chart-legend">
                      <span className="admin-chart-legend-item">
                        <span className="legend-dot is-max" /> Día pico
                      </span>
                      <span className="admin-chart-legend-item">
                        <span className="legend-dot is-regular" /> Ventas (MXN)
                      </span>
                    </div>
                  </header>
                  {hasSales ? (
                    <div className="admin-dashboard-chart-wrap">
                      <SalesBarChart
                        data={ventas}
                        onSelectDay={(isoDay) => handleNav(`/admin/pedidos?fecha=${isoDay}`)}
                      />
                    </div>
                  ) : (
                    <div className="admin-dashboard-empty" id="sales-chart-empty">
                      <strong>Sin pedidos confirmados en este periodo</strong>
                      <span>Prueba con otro rango de fechas.</span>
                    </div>
                  )}
                  <p className="admin-dashboard-card-footnote">
                    Incluye pedidos en efectivo y pagos aprobados en Mercado Pago; excluye cancelaciones. Haz clic en una barra para ver los pedidos del día.
                  </p>
                </article>

                <article className="admin-dashboard-card admin-dashboard-favorites" aria-labelledby="favorites-title" id="dashboard-favorites">
                  <h2 className="admin-dashboard-card-title" id="favorites-title">Los favoritos del periodo</h2>
                  {topProductos.length > 0 ? (
                    <ul className="admin-favorites-list">
                      {topProductos.map((p, idx) => {
                        const widthPct = Math.max(8, Math.round(((p.piezas || 0) / topMaxPieces) * 100));
                        return (
                          <li key={p.producto_id} className="admin-favorite-item">
                            <span className="admin-favorite-rank">#{idx + 1}</span>
                            <img
                              src={p.imagen_url || '/images/placeholder.svg'}
                              alt=""
                              className="admin-favorite-img"
                              onError={(e) => {
                                e.currentTarget.src = '/images/placeholder.svg';
                              }}
                            />
                            <div className="admin-favorite-text">
                              <button
                                type="button"
                                className="admin-favorite-name-btn"
                                onClick={() => handleNav(`/admin/productos/editar/${p.producto_id}`)}
                              >
                                {p.nombre}
                              </button>
                              <span className="admin-favorite-pieces">{plural(p.piezas, 'pieza', 'piezas')}</span>
                              <div className="admin-favorite-bar-track" aria-hidden="true">
                                <div className="admin-favorite-bar-fill" style={{ width: `${widthPct}%` }} />
                              </div>
                            </div>
                            <span className="admin-favorite-amount">{formatMoney(p.importe)}</span>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="admin-favorites-empty">Aún no hay panes pedidos en este periodo.</p>
                  )}
                  <p className="admin-favorites-footer">
                    {plural(kpis.piezas || 0, 'pieza', 'piezas')} ·{' '}
                    {plural(kpis.productos_distintos || 0, 'producto', 'productos')} del catálogo
                  </p>
                </article>
              </section>

              {/* Pedidos recientes */}
              <section className="admin-dashboard-card admin-dashboard-recent" aria-labelledby="recent-title">
                <header className="admin-dashboard-card-header">
                  <h2 className="admin-dashboard-card-title" id="recent-title">Pedidos recientes</h2>
                  <button
                    type="button"
                    className="admin-btn admin-btn-secondary"
                    id="btn-view-history"
                    onClick={() => handleNav('/admin/pedidos')}
                  >
                    <span>Ver historial</span>
                    <ArrowUpRight />
                  </button>
                </header>

                <div className="admin-dashboard-table-wrap">
                  <table className="admin-dashboard-table" id="dashboard-recent-table">
                    <thead>
                      <tr>
                        <th scope="col">Pedido</th>
                        <th scope="col">Cliente</th>
                        <th scope="col">Pedido el</th>
                        <th scope="col">Entrega</th>
                        <th scope="col">Pago</th>
                        <th scope="col">Estado</th>
                        <th scope="col" className="is-numeric">Total</th>
                        <th scope="col" className="is-action">Ver</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recientes.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="admin-dashboard-table-empty" id="dashboard-recent-empty">
                            No hay pedidos recibidos en este periodo.
                          </td>
                        </tr>
                      ) : (
                        recientes.map((o) => {
                          const st = getStatusInfo(o.estado);
                          const code = o.codigo_pedido || `AG-${String(o.pedido_id).padStart(4, '0')}`;
                          const isOnline = String(o.pago || '').toUpperCase() === 'TRANSFERENCIA';
                          const payInfo = isOnline ? getPaymentStatusInfo(o.estado_pago) : null;
                          return (
                            <tr
                              key={o.pedido_id}
                              className={`admin-dashboard-recent-row ${o.esta_vencido ? 'is-overdue' : ''}`}
                            >
                              <td className="admin-dashboard-order-code">{code}</td>
                              <td>{o.cliente_nombre || '—'}</td>
                              <td className="admin-dashboard-muted">{formatShortDate(o.fecha_pedido)}</td>
                              <td>
                                <div className="admin-orders-delivery-cell">
                                  <span>{formatShortDate(o.fecha_entrega) || '—'}</span>
                                  {o.esta_vencido && (
                                    <span className="status-pill status-badge-overdue">
                                      Vencido
                                    </span>
                                  )}
                                  {!o.esta_vencido && o.vence_hoy && (
                                    <span className="status-pill status-badge-today">
                                      Hoy
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td>
                                {payInfo ? (
                                  <span className={`status-pill payment-status-pill ${payInfo.badgeClass}`}>
                                    {payInfo.label}
                                  </span>
                                ) : (
                                  <span className="admin-dashboard-muted">Efectivo</span>
                                )}
                              </td>
                              <td>
                                <span className={`status-pill ${st.badgeClass}`}>{st.label}</span>
                              </td>
                              <td className="is-numeric admin-dashboard-amount">{formatMoney(o.monto_total)}</td>
                              <td className="is-action">
                                <button
                                  type="button"
                                  className="admin-dashboard-row-link"
                                  aria-label={`Ver pedido ${code}`}
                                  onClick={() => handleNav(`/admin/pedidos/${o.pedido_id}`)}
                                >
                                  <ArrowUpRight />
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                {lastUpdated && (
                  <p className="admin-dashboard-card-footnote">
                    Última actualización: {formatShortDate(toIsoDate(lastUpdated))},{' '}
                    {String(lastUpdated.getHours()).padStart(2, '0')}:
                    {String(lastUpdated.getMinutes()).padStart(2, '0')}
                  </p>
                )}
              </section>
            </div>
          ) : null}
        </main>

        <footer className="admin-footer">
          <span className="admin-footer-craft">
            Las Glorias de Azomalli · Gestión artesanal
          </span>
          <span className="admin-footer-currency">MXN</span>
        </footer>
      </div>
    </div>
  );
}
