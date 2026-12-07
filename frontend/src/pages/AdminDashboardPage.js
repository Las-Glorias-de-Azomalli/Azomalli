import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Wallet,
  ShoppingBag,
  Clock,
  Users,
  Calendar,
  ArrowUpRight,
} from 'lucide-react';
import { AdminSidebar } from '../components/AdminSidebar';
import { AdminTopBar } from '../components/AdminTopBar';
import { useAuth } from '../context/AuthContext';
import { fetchDashboard } from '../services/adminService';
import { getStatusInfo } from './OrdersPage';
import {
  fadeInUpVariants,
  getAccessibleVariants,
} from '../utils/motionPresets';
import styles from './AdminShared.module.css';

const MESES = [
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
const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

export function parseIsoDate(value) {
  const [y, m, d] = String(value || '')
    .split('T')[0]
    .split('-')
    .map((n) => parseInt(n, 10));
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

export function toIsoDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatShortDate(value, withYear = true) {
  const date = parseIsoDate(value);
  if (!date) return '';
  const base = `${String(date.getDate()).padStart(2, '0')} ${MESES[date.getMonth()]}`;
  return withYear ? `${base} ${date.getFullYear()}` : base;
}

export function formatRangeLabel(desde, hasta) {
  const d1 = parseIsoDate(desde);
  const d2 = parseIsoDate(hasta);
  if (!d1 || !d2) return 'Seleccionar periodo';
  if (d1.getFullYear() === d2.getFullYear()) {
    return `${formatShortDate(desde, false)} – ${formatShortDate(hasta, true)}`;
  }
  return `${formatShortDate(desde, true)} – ${formatShortDate(hasta, true)}`;
}

export function formatDayLabel(value) {
  const date = parseIsoDate(value);
  if (!date) return '';
  return `${DIAS[date.getDay()]} ${String(date.getDate()).padStart(2, '0')}`;
}

export function formatMoney(value) {
  const num = Number(value) || 0;
  return `$${num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function niceCeiling(max) {
  if (!max || max <= 0) return 0;
  const magnitude = Math.pow(10, Math.floor(Math.log10(max)));
  const steps = [1, 1.5, 2, 3, 4, 5, 6, 8, 10];
  const step = steps.find((s) => s * magnitude >= max) || 10;
  return step * magnitude;
}

const plural = (n, singular, pluralWord) =>
  `${n} ${n === 1 ? singular : pluralWord}`;

function getStatusPillClass(badgeClass) {
  if (badgeClass === 'status-badge-ready') return styles.pillInfo;
  if (badgeClass === 'status-badge-delivered') return styles.pillSuccess;
  if (badgeClass === 'status-badge-cancelled') return styles.pillDanger;
  return styles.pillWarning;
}

const CHART = {
  width: 640,
  height: 240,
  top: 24,
  right: 12,
  bottom: 32,
  left: 44,
};

export function SalesBarChart({ data = [] }) {
  const maxValue = Math.max(0, ...data.map((d) => Number(d.importe) || 0));
  const ceiling = niceCeiling(maxValue);
  const plotW = CHART.width - CHART.left - CHART.right;
  const plotH = CHART.height - CHART.top - CHART.bottom;
  const baseY = CHART.top + plotH;
  const slot = data.length ? plotW / data.length : plotW;
  const barW = Math.max(4, Math.min(40, slot * 0.6));
  const labelEvery = Math.max(1, Math.ceil(data.length / 10));
  const showValues = data.length <= 14;
  const ticks = ceiling ? [0, ceiling / 2, ceiling] : [0];

  const summary = data
    .filter((d) => Number(d.importe) > 0)
    .map((d) => `${formatDayLabel(d.fecha)}: ${formatMoney(d.importe)}`)
    .join(', ');

  return (
    <svg
      id="sales-chart"
      className={styles.chartSvg}
      viewBox={`0 0 ${CHART.width} ${CHART.height}`}
      role="img"
      aria-label={`Ventas por día. ${summary || 'Sin ventas en el periodo.'}`}
    >
      {ticks.map((t) => {
        const y = ceiling ? baseY - (t / ceiling) * plotH : baseY;
        return (
          <g key={t} className={styles.chartGridline}>
            <line
              x1={CHART.left}
              x2={CHART.width - CHART.right}
              y1={y}
              y2={y}
            />
            <text
              x={CHART.left - 10}
              y={y + 4}
              textAnchor="end"
              className={styles.chartAxisLabel}
            >
              {Math.round(t).toLocaleString('en-US')}
            </text>
          </g>
        );
      })}

      {data.map((d, i) => {
        const value = Number(d.importe) || 0;
        const cx = CHART.left + slot * i + slot / 2;
        const h = ceiling ? (value / ceiling) * plotH : 0;
        const isMax = value > 0 && value === maxValue;
        const barH = value > 0 ? Math.max(h, 2) : 2;
        const barClass = isMax
          ? styles.chartBarMax
          : value > 0
          ? styles.chartBar
          : styles.chartBarEmpty;

        return (
          <g key={d.fecha} data-testid="chart-bar">
            <title>{`${formatDayLabel(d.fecha)} · ${formatMoney(value)} · ${plural(d.pedidos || 0, 'pedido', 'pedidos')}`}</title>
            <rect
              x={cx - barW / 2}
              y={baseY - barH}
              width={barW}
              height={barH}
              rx={value > 0 ? 4 : 1}
              className={barClass}
            />
            {showValues && (
              <text
                x={cx}
                y={baseY - barH - 6}
                textAnchor="middle"
                className={styles.chartBarValue}
              >
                {value > 0 ? `$${Math.round(value).toLocaleString('en-US')}` : '—'}
              </text>
            )}
            {i % labelEvery === 0 && (
              <text
                x={cx}
                y={baseY + 20}
                textAnchor="middle"
                className={styles.chartAxisLabel}
              >
                {formatDayLabel(d.fecha)}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

export function AdminDashboardPage({ initialData = null, onNavigate }) {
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

  const [data, setData] = useState(initialData);
  const [loading, setLoading] = useState(!initialData);
  const [error, setError] = useState('');
  const [lastUpdated, setLastUpdated] = useState(() =>
    initialData ? new Date() : null
  );

  const [pickerOpen, setPickerOpen] = useState(false);
  const [draftDesde, setDraftDesde] = useState(initialData?.rango?.desde || '');
  const [draftHasta, setDraftHasta] = useState(initialData?.rango?.hasta || '');
  const [rangeError, setRangeError] = useState('');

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

  const loadDashboard = useCallback(async (params = {}) => {
    setLoading(true);
    setError('');
    try {
      const result = await fetchDashboard(params);
      setData(result);
      setDraftDesde(result?.rango?.desde || '');
      setDraftHasta(result?.rango?.hasta || '');
      setLastUpdated(new Date());
      return true;
    } catch (err) {
      setError(err.message || 'No pudimos cargar el dashboard.');
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isAdmin || initialData) return;
    loadDashboard();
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
    setRangeError('');
    const ok = await loadDashboard({ desde, hasta });
    if (ok) setPickerOpen(false);
  };

  const applyPreset = (days) => {
    const end = parseIsoDate(data?.rango?.hasta) || new Date();
    const start = new Date(
      end.getFullYear(),
      end.getMonth(),
      end.getDate() - (days - 1)
    );
    const desde = toIsoDate(start);
    const hasta = toIsoDate(end);
    setDraftDesde(desde);
    setDraftHasta(hasta);
    applyRange(desde, hasta);
  };

  const kpis = data?.kpis || {};
  const ventas = useMemo(() => data?.ventas_por_dia || [], [data]);
  const topProductos = data?.top_productos || [];
  const recientes = data?.pedidos_recientes || [];
  const hasSales = ventas.some((v) => Number(v.importe) > 0);

  if (auth && !isAuthLoading && !isAdmin) {
    return null;
  }

  const enPrep = kpis.en_preparacion || 0;
  const listos = kpis.listos_para_recoger || 0;
  const popoverMotion = getAccessibleVariants(
    fadeInUpVariants,
    shouldReduceMotion
  );

  return (
    <div className={styles.shell}>
      <AdminSidebar currentSection="dashboard" onNavigate={handleNav} />

      <div className={styles.mainArea}>
        <AdminTopBar
          breadcrumb="Panel de gestión / Dashboard"
          onNavigate={handleNav}
        />

        <main
          className={styles.content}
          id="main-content"
          tabIndex={-1}
          data-section="admin-dashboard-content"
        >
          {/* Encabezado */}
          <section className={styles.pageHeader}>
            <div className={styles.headerPresentation}>
              <h1 className={styles.pageTitle}>Un vistazo al obrador</h1>
              <p className={styles.pageSubtitle}>
                Tus pedidos, panes y clientes del periodo, en un solo lugar.
              </p>
            </div>

            <div className={styles.headerActions}>
              <button
                type="button"
                className={`${styles.btn} ${styles.btnSecondary}`}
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
                <Calendar size={16} strokeWidth={1.85} aria-hidden="true" />
              </button>

              <AnimatePresence>
                {pickerOpen && (
                  <motion.form
                    key="dashboard-range-popover"
                    className={styles.rangePopover}
                    id="dashboard-range-popover"
                    aria-label="Seleccionar periodo"
                    variants={popoverMotion}
                    initial="hidden"
                    animate="visible"
                    exit="hidden"
                    onSubmit={(e) => {
                      e.preventDefault();
                      applyRange(draftDesde, draftHasta);
                    }}
                  >
                    <div className={styles.rangePresets}>
                      <button
                        type="button"
                        className={styles.rangeChip}
                        onClick={() => applyPreset(7)}
                      >
                        Últimos 7 días
                      </button>
                      <button
                        type="button"
                        className={styles.rangeChip}
                        onClick={() => applyPreset(30)}
                      >
                        Últimos 30 días
                      </button>
                    </div>
                    <div className={styles.rangeFields}>
                      <label
                        htmlFor="dashboard-desde"
                        className={styles.rangeFieldLabel}
                      >
                        Desde
                        <input
                          type="date"
                          id="dashboard-desde"
                          className={styles.input}
                          value={draftDesde}
                          max={draftHasta || undefined}
                          onChange={(e) => setDraftDesde(e.target.value)}
                        />
                      </label>
                      <label
                        htmlFor="dashboard-hasta"
                        className={styles.rangeFieldLabel}
                      >
                        Hasta
                        <input
                          type="date"
                          id="dashboard-hasta"
                          className={styles.input}
                          value={draftHasta}
                          min={draftDesde || undefined}
                          onChange={(e) => setDraftHasta(e.target.value)}
                        />
                      </label>
                    </div>
                    {rangeError && (
                      <p
                        className={styles.errorBanner}
                        role="alert"
                        id="dashboard-range-error"
                      >
                        {rangeError}
                      </p>
                    )}
                    <div className={styles.rangeActions}>
                      <button
                        type="button"
                        className={`${styles.btn} ${styles.btnSecondary} ${styles.btnCompact}`}
                        onClick={() => setPickerOpen(false)}
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        className={`${styles.btn} ${styles.btnPrimary} ${styles.btnCompact}`}
                        id="dashboard-range-apply"
                        disabled={loading}
                      >
                        Aplicar
                      </button>
                    </div>
                  </motion.form>
                )}
              </AnimatePresence>
            </div>
          </section>

          {error && (
            <div className={styles.errorBanner} role="alert" id="dashboard-error">
              <span>{error}</span>
              <button
                type="button"
                className={`${styles.btn} ${styles.btnSecondary} ${styles.btnCompact}`}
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
            <div className={styles.loadingState} id="dashboard-loading">
              <div className={styles.spinner} />
              <span>Cargando el resumen del obrador…</span>
            </div>
          ) : data ? (
            <div
              className={`${styles.dashboardBody} ${loading ? styles.dashboardRefreshing : ''}`}
              aria-busy={loading}
            >
              {/* KPIs */}
              <section
                className={styles.metricsGrid4}
                aria-label="Indicadores del periodo"
              >
                <article className={styles.metricCard} id="kpi-importe">
                  <header className={styles.metricHeader}>
                    <span className={styles.metricLabel}>
                      Importe de pedidos
                    </span>
                    <Wallet
                      size={18}
                      strokeWidth={1.85}
                      className={styles.metricIcon}
                      aria-hidden="true"
                    />
                  </header>
                  <strong className={styles.metricValue}>
                    {formatMoney(kpis.importe)}
                  </strong>
                  <p className={styles.metricHint}>
                    {plural(kpis.pedidos || 0, 'pedido', 'pedidos')} · sin
                    cancelados
                  </p>
                </article>

                <article className={styles.metricCard} id="kpi-pedidos">
                  <header className={styles.metricHeader}>
                    <span className={styles.metricLabel}>Pedidos recibidos</span>
                    <ShoppingBag
                      size={18}
                      strokeWidth={1.85}
                      className={styles.metricIcon}
                      aria-hidden="true"
                    />
                  </header>
                  <strong className={styles.metricValue}>
                    {kpis.pedidos || 0}
                  </strong>
                  <p className={styles.metricHint}>
                    {plural(kpis.piezas || 0, 'pieza', 'piezas')} en total
                  </p>
                </article>

                <article className={styles.metricCard} id="kpi-en-curso">
                  <header className={styles.metricHeader}>
                    <span className={styles.metricLabel}>Pedidos en curso</span>
                    <Clock
                      size={18}
                      strokeWidth={1.85}
                      className={styles.metricIcon}
                      aria-hidden="true"
                    />
                  </header>
                  <strong className={styles.metricValue}>
                    {kpis.en_curso || 0}
                  </strong>
                  <p className={styles.metricHint}>
                    {enPrep} en preparación · {listos}{' '}
                    {listos === 1 ? 'listo' : 'listos'} para recoger
                  </p>
                </article>

                <article className={styles.metricCard} id="kpi-clientes">
                  <header className={styles.metricHeader}>
                    <span className={styles.metricLabel}>
                      Clientes compradores
                    </span>
                    <Users
                      size={18}
                      strokeWidth={1.85}
                      className={styles.metricIcon}
                      aria-hidden="true"
                    />
                  </header>
                  <strong className={styles.metricValue}>
                    {kpis.clientes_compradores || 0}
                  </strong>
                  <p className={styles.metricHint}>
                    En el periodo seleccionado
                  </p>
                </article>
              </section>

              {/* Ventas por día + Favoritos */}
              <section className={styles.dashboardGrid}>
                <article className={styles.card} aria-labelledby="sales-title">
                  <header className={styles.cardHeader}>
                    <h2 className={styles.cardTitle} id="sales-title">
                      Ventas por día
                    </h2>
                    <span className={styles.cardMeta}>Importes en MXN</span>
                  </header>
                  {hasSales ? (
                    <div className={styles.chartWrap}>
                      <SalesBarChart data={ventas} />
                    </div>
                  ) : (
                    <div className={styles.loadingState} id="sales-chart-empty">
                      <strong>Sin pedidos en este periodo</strong>
                      <span>Prueba con otro rango de fechas.</span>
                    </div>
                  )}
                  <p className={styles.cardFootnote}>
                    Importes de pedidos recibidos; no incluye cancelaciones.
                  </p>
                </article>

                <article
                  className={styles.card}
                  aria-labelledby="favorites-title"
                  id="dashboard-favorites"
                >
                  <h2 className={styles.cardTitle} id="favorites-title">
                    Los favoritos del periodo
                  </h2>
                  {topProductos.length > 0 ? (
                    <ul className={styles.favoritesList}>
                      {topProductos.map((p) => (
                        <li key={p.producto_id} className={styles.favoriteItem}>
                          <img
                            src={p.imagen_url || '/images/placeholder.svg'}
                            alt=""
                            className={styles.favoriteImg}
                            onError={(e) => {
                              e.currentTarget.src = '/images/placeholder.svg';
                            }}
                          />
                          <div className={styles.favoriteText}>
                            <span className={styles.favoriteName}>
                              {p.nombre}
                            </span>
                            <span className={styles.mutedText}>
                              {plural(p.piezas, 'pieza', 'piezas')}
                            </span>
                          </div>
                          <span className={styles.amountText}>
                            {formatMoney(p.importe)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className={styles.mutedText}>
                      Aún no hay panes pedidos en este periodo.
                    </p>
                  )}
                  <p className={styles.cardFootnote}>
                    {plural(kpis.piezas || 0, 'pieza', 'piezas')} ·{' '}
                    {plural(
                      kpis.productos_distintos || 0,
                      'producto',
                      'productos'
                    )}{' '}
                    del catálogo
                  </p>
                </article>
              </section>

              {/* Pedidos recientes */}
              <section className={styles.card} aria-labelledby="recent-title">
                <header className={styles.cardHeader}>
                  <h2 className={styles.cardTitle} id="recent-title">
                    Pedidos recientes
                  </h2>
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnSecondary} ${styles.btnCompact}`}
                    id="btn-view-history"
                    onClick={() => handleNav('/admin/pedidos')}
                  >
                    <span>Ver historial</span>
                    <ArrowUpRight size={14} strokeWidth={2} aria-hidden="true" />
                  </button>
                </header>

                <div className={styles.tableScroll}>
                  <table
                    className={styles.table}
                    id="dashboard-recent-table"
                    aria-label="Pedidos recientes del obrador"
                  >
                    <thead>
                      <tr>
                        <th scope="col">Pedido</th>
                        <th scope="col">Cliente</th>
                        <th scope="col">Fecha</th>
                        <th scope="col">Estado</th>
                        <th scope="col" className={styles.numeric}>
                          Total
                        </th>
                        <th scope="col" className={styles.numeric}>
                          Ver
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {recientes.length === 0 ? (
                        <tr>
                          <td
                            colSpan={6}
                            className={styles.tableStateCell}
                            id="dashboard-recent-empty"
                          >
                            No hay pedidos recibidos en este periodo.
                          </td>
                        </tr>
                      ) : (
                        recientes.map((o) => {
                          const st = getStatusInfo(o.estado);
                          const code =
                            o.codigo_pedido ||
                            `AG-${String(o.pedido_id).padStart(4, '0')}`;
                          return (
                            <tr key={o.pedido_id}>
                              <td className={styles.codeText}>{code}</td>
                              <td>{o.cliente_nombre || '—'}</td>
                              <td className={styles.mutedText}>
                                {formatShortDate(o.fecha_pedido)}
                              </td>
                              <td>
                                <span
                                  className={`${styles.pill} ${getStatusPillClass(st.badgeClass)}`}
                                >
                                  {st.label}
                                </span>
                              </td>
                              <td
                                className={`${styles.numeric} ${styles.amountText}`}
                              >
                                {formatMoney(o.monto_total)}
                              </td>
                              <td className={styles.numeric}>
                                <button
                                  type="button"
                                  className={styles.iconBtn}
                                  aria-label={`Ver pedido ${code}`}
                                  onClick={() =>
                                    handleNav(`/admin/pedidos/${o.pedido_id}`)
                                  }
                                >
                                  <ArrowUpRight
                                    size={15}
                                    strokeWidth={2}
                                    aria-hidden="true"
                                  />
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
                  <p className={styles.cardFootnote}>
                    Última actualización: {formatShortDate(toIsoDate(lastUpdated))}
                    , {String(lastUpdated.getHours()).padStart(2, '0')}:
                    {String(lastUpdated.getMinutes()).padStart(2, '0')}
                  </p>
                )}
              </section>
            </div>
          ) : null}
        </main>

        <footer className={styles.footer}>
          <span>Las Glorias de Azomalli · Gestión artesanal</span>
          <span>MXN</span>
        </footer>
      </div>
    </div>
  );
}
