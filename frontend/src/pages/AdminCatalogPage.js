import React, { useState, useEffect, useMemo } from 'react';
import {
  Plus,
  Search,
  X,
  ChevronDown,
  Pencil,
  Archive,
  RotateCcw,
  Wheat,
} from 'lucide-react';
import { AdminSidebar } from '../components/AdminSidebar';
import { AdminTopBar } from '../components/AdminTopBar';
import { useAuth } from '../context/AuthContext';
import {
  fetchProducts,
  archiveProduct,
  restoreProduct,
} from '../services/productService';
import styles from './AdminShared.module.css';

export function AdminCatalogPage({
  initialProducts = null,
  onNavigate,
  onShowToast,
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
  const isAuthLoading = auth ? Boolean(auth.isLoading) : false;
  const isAdmin =
    !auth || Boolean(isAuthenticated && user?.rol === 'ADMINISTRADOR');

  const [products, setProducts] = useState(initialProducts || []);
  const [loading, setLoading] = useState(!initialProducts);
  const [statusFilter, setStatusFilter] = useState('active');
  const [categoryFilter, setCategoryFilter] = useState('TODOS');
  const [searchTerm, setSearchTerm] = useState('');
  const [actionLoadingId, setActionLoadingId] = useState(null);

  useEffect(() => {
    if (!auth || isAuthLoading) return;
    if (!isAuthenticated) {
      if (onNavigate) {
        onNavigate('/login');
      } else {
        window.history.pushState({}, '', '/login');
        window.dispatchEvent(new PopStateEvent('popstate'));
      }
    } else if (user?.rol !== 'ADMINISTRADOR') {
      if (onNavigate) {
        onNavigate('/');
      } else {
        window.history.pushState({}, '', '/');
        window.dispatchEvent(new PopStateEvent('popstate'));
      }
    }
  }, [auth, isAuthLoading, isAuthenticated, user, onNavigate]);

  const loadData = async () => {
    try {
      setLoading(true);
      const data = await fetchProducts({ status: 'all' });
      setProducts(Array.isArray(data) ? data : []);
    } catch {
      setProducts([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isAdmin) return;
    if (initialProducts) {
      setProducts(initialProducts);
      setLoading(false);
      return;
    }
    loadData();
  }, [initialProducts, isAdmin]);

  const handleNav = (path) => {
    if (onNavigate) {
      onNavigate(path);
    } else {
      window.history.pushState({}, '', path);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  const activeCount = useMemo(
    () => products.filter((p) => p.activo !== false).length,
    [products]
  );

  const archivedCount = useMemo(
    () => products.filter((p) => p.activo === false).length,
    [products]
  );

  const categoriesCount = useMemo(() => {
    const cats = new Set(products.map((p) => p.categoria).filter(Boolean));
    return cats.size;
  }, [products]);

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (statusFilter === 'active' && p.activo === false) return false;
      if (statusFilter === 'archived' && p.activo !== false) return false;

      if (categoryFilter !== 'TODOS') {
        const catClean = String(p.categoria || '').toUpperCase();
        if (categoryFilter === 'DULCE' && catClean !== 'DULCE') return false;
        if (categoryFilter === 'SALADO' && catClean !== 'SALADO') return false;
      }

      if (searchTerm.trim()) {
        const term = searchTerm.trim().toLowerCase();
        const code = `pan-${String(p.producto_id).padStart(3, '0')}`;
        const matchName = String(p.nombre || '').toLowerCase().includes(term);
        const matchDesc = String(p.descripcion || '')
          .toLowerCase()
          .includes(term);
        const matchCode =
          code.includes(term) || String(p.producto_id).includes(term);
        if (!matchName && !matchDesc && !matchCode) return false;
      }

      return true;
    });
  }, [products, statusFilter, categoryFilter, searchTerm]);

  const handleToggleArchive = async (producto) => {
    const isCurrentlyActive = producto.activo !== false;
    setActionLoadingId(producto.producto_id);
    try {
      if (isCurrentlyActive) {
        await archiveProduct(producto.producto_id);
        if (onShowToast) onShowToast(`Producto archivado: ${producto.nombre}`);
      } else {
        await restoreProduct(producto.producto_id);
        if (onShowToast) onShowToast(`Producto reactivado: ${producto.nombre}`);
      }

      setProducts((prev) =>
        prev.map((item) =>
          item.producto_id === producto.producto_id
            ? { ...item, activo: !isCurrentlyActive }
            : item
        )
      );
    } catch (err) {
      if (onShowToast)
        onShowToast(err.message || 'Error al actualizar producto');
    } finally {
      setActionLoadingId(null);
    }
  };

  const formatPrice = (val) => {
    const num = Number(val);
    return isNaN(num) ? '$0.00' : `$${num.toFixed(2)}`;
  };

  const formatCategory = (cat) => {
    const c = String(cat || '').toUpperCase();
    if (c === 'DULCE') return 'Pan dulce';
    if (c === 'SALADO') return 'Pan salado';
    return cat || 'Artesanal';
  };

  if (auth && !isAuthLoading && !isAdmin) {
    return null;
  }

  return (
    <div className={styles.shell}>
      <AdminSidebar currentSection="catalogo" onNavigate={handleNav} />

      <div className={styles.mainArea}>
        <AdminTopBar
          breadcrumb="Panel de gestión / Catálogo"
          onNavigate={onNavigate}
        />

        <main
          className={styles.content}
          id="main-content"
          tabIndex={-1}
          data-section="admin-catalog-content"
        >
          <section className={styles.pageHeader}>
            <div className={styles.headerPresentation}>
              <h1 className={styles.pageTitle}>Catálogo de panes</h1>
              <p className={styles.pageSubtitle}>
                Cuida lo que se ve en la tienda: productos, precios y
                disponibilidad.
              </p>
            </div>

            <div className={styles.headerActions}>
              <button
                type="button"
                className={`${styles.btn} ${styles.btnPrimary}`}
                id="btn-add-product"
                onClick={() => handleNav('/admin/productos/nuevo')}
              >
                <Plus size={17} strokeWidth={2.2} aria-hidden="true" />
                <span>Agregar producto</span>
              </button>
            </div>
          </section>

          <section
            className={styles.metricsGrid3}
            aria-label="Resumen del catálogo"
          >
            <div className={styles.metricCard} id="metric-active-products">
              <span className={styles.metricLabel}>Productos activos</span>
              <span className={styles.metricValue} id="count-active-products">
                {activeCount}
              </span>
              <p className={styles.metricHint}>
                Visibles en el catálogo público
              </p>
            </div>

            <div className={styles.metricCard} id="metric-archived-products">
              <span className={styles.metricLabel}>Productos archivados</span>
              <span className={styles.metricValue} id="count-archived-products">
                {archivedCount}
              </span>
              <p className={styles.metricHint}>
                El historial siempre se conserva
              </p>
            </div>

            <div className={styles.metricCard} id="metric-categories">
              <span className={styles.metricLabel}>Categorías</span>
              <span className={styles.metricValue}>{categoriesCount}</span>
              <p className={styles.metricHint}>Pan dulce y pan salado</p>
            </div>
          </section>

          <section
            className={styles.toolbar}
            aria-label="Herramientas del catálogo"
          >
            <div className={styles.tabs} role="tablist">
              <button
                type="button"
                role="tab"
                id="tab-filter-active"
                aria-selected={statusFilter === 'active'}
                className={`${styles.tabBtn} ${statusFilter === 'active' ? styles.tabBtnActive : ''}`}
                onClick={() => setStatusFilter('active')}
              >
                Activos ({activeCount})
              </button>

              <button
                type="button"
                role="tab"
                id="tab-filter-archived"
                aria-selected={statusFilter === 'archived'}
                className={`${styles.tabBtn} ${statusFilter === 'archived' ? styles.tabBtnActive : ''}`}
                onClick={() => setStatusFilter('archived')}
              >
                Archivados ({archivedCount})
              </button>
            </div>

            <div className={styles.filtersControls}>
              <div className={styles.searchWrap}>
                <label htmlFor="input-search-product" className="az-sr-only">
                  Buscar producto por nombre o código
                </label>
                <Search
                  size={16}
                  strokeWidth={1.85}
                  className={styles.searchIcon}
                  aria-hidden="true"
                />
                <input
                  type="text"
                  className={styles.searchInput}
                  id="input-search-product"
                  placeholder="Buscar por nombre o código"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
                {searchTerm && (
                  <button
                    type="button"
                    className={styles.searchClear}
                    onClick={() => setSearchTerm('')}
                    aria-label="Limpiar búsqueda"
                    title="Limpiar búsqueda"
                  >
                    <X size={13} strokeWidth={2} aria-hidden="true" />
                  </button>
                )}
              </div>

              <div className={styles.selectWrap}>
                <label htmlFor="select-category-filter" className="az-sr-only">
                  Filtrar por categoría
                </label>
                <select
                  className={styles.selectControl}
                  id="select-category-filter"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  aria-label="Filtrar por categoría"
                >
                  <option value="TODOS">Todas las categorías</option>
                  <option value="DULCE">Pan dulce</option>
                  <option value="SALADO">Pan salado</option>
                </select>
                <ChevronDown
                  size={15}
                  strokeWidth={2}
                  className={styles.selectChevron}
                  aria-hidden="true"
                />
              </div>
            </div>
          </section>

          <section className={styles.tablePanel}>
            <div className={styles.tableScroll}>
              <table
                className={styles.table}
                id="admin-products-table"
                aria-label="Catálogo administrativo de productos"
              >
                <thead>
                  <tr>
                    <th scope="col">PRODUCTO</th>
                    <th scope="col">CATEGORÍA</th>
                    <th scope="col">PRECIO</th>
                    <th scope="col">ESTADO</th>
                    <th scope="col">ACCIONES</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan="5" className={styles.tableStateCell}>
                        <div className={styles.loadingState}>
                          <div className={styles.spinner} />
                          <p>Cargando productos...</p>
                        </div>
                      </td>
                    </tr>
                  ) : filteredProducts.length === 0 ? (
                    <tr>
                      <td colSpan="5" className={styles.tableStateCell}>
                        <p>
                          {searchTerm || categoryFilter !== 'TODOS'
                            ? 'No se encontraron productos con los filtros seleccionados.'
                            : statusFilter === 'archived'
                            ? 'No hay productos archivados.'
                            : 'No hay productos registrados en el catálogo.'}
                        </p>
                      </td>
                    </tr>
                  ) : (
                    filteredProducts.map((p) => {
                      const isActive = p.activo !== false;
                      const code = `PAN-${String(p.producto_id).padStart(3, '0')}`;
                      const isActing = actionLoadingId === p.producto_id;

                      return (
                        <tr
                          key={p.producto_id}
                          className={!isActive ? styles.rowArchived : ''}
                          id={`product-row-${p.producto_id}`}
                        >
                          <td>
                            <div className={styles.productCell}>
                              <img
                                src={p.imagen_url || '/images/placeholder.svg'}
                                alt={p.nombre}
                                className={styles.productThumb}
                                onError={(e) => {
                                  e.currentTarget.onerror = null;
                                  e.currentTarget.src =
                                    '/images/placeholder.svg';
                                }}
                              />
                              <div className={styles.stackCell}>
                                <strong>{p.nombre}</strong>
                                <span className={styles.mutedText}>
                                  {code} · Venta por pieza
                                </span>
                                {p.es_temporada && (
                                  <span
                                    className={`${styles.pill} ${styles.pillBrand}`}
                                    style={{ alignSelf: 'flex-start', marginTop: 2 }}
                                  >
                                    De temporada
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>

                          <td>
                            <span
                              className={`${styles.pill} ${styles.pillNeutral}`}
                            >
                              {formatCategory(p.categoria)}
                            </span>
                          </td>

                          <td className={styles.amountText}>
                            {formatPrice(p.precio_unitario)}
                          </td>

                          <td>
                            <div className={styles.stackCell}>
                              <span
                                className={`${styles.pill} ${isActive ? styles.pillSuccess : styles.pillNeutral}`}
                                style={{ alignSelf: 'flex-start' }}
                              >
                                {isActive ? 'Activo' : 'Archivado'}
                              </span>
                              <span className={styles.mutedText}>
                                {isActive ? 'Disponible' : 'No disponible'}
                              </span>
                            </div>
                          </td>

                          <td>
                            <div className={styles.actionsCell}>
                              <button
                                type="button"
                                className={`${styles.btn} ${styles.btnSecondary} ${styles.btnCompact}`}
                                id={`btn-edit-${p.producto_id}`}
                                title={`Editar ${p.nombre}`}
                                onClick={() =>
                                  handleNav(
                                    `/admin/productos/editar/${p.producto_id}`
                                  )
                                }
                              >
                                <Pencil
                                  size={14}
                                  strokeWidth={1.85}
                                  aria-hidden="true"
                                />
                                <span>Editar</span>
                              </button>

                              <button
                                type="button"
                                className={`${styles.btn} ${styles.btnCompact} ${isActive ? styles.btnDanger : styles.btnSecondary}`}
                                id={`btn-archive-${p.producto_id}`}
                                title={
                                  isActive
                                    ? `Archivar ${p.nombre}`
                                    : `Reactivar ${p.nombre}`
                                }
                                disabled={isActing}
                                onClick={() => handleToggleArchive(p)}
                              >
                                {isActive ? (
                                  <Archive
                                    size={14}
                                    strokeWidth={1.85}
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <RotateCcw
                                    size={14}
                                    strokeWidth={1.85}
                                    aria-hidden="true"
                                  />
                                )}
                                <span>
                                  {isActive ? 'Archivar' : 'Reactivar'}
                                </span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className={styles.tableFooter}>
              <span>
                Mostrando {filteredProducts.length} de{' '}
                {statusFilter === 'active' ? activeCount : archivedCount}{' '}
                productos {statusFilter === 'active' ? 'activos' : 'archivados'}
              </span>
              <span>Página 1 de 1</span>
            </div>
          </section>

          <section className={styles.guideCard}>
            <div className={styles.guideIcon} aria-hidden="true">
              <Wheat size={20} strokeWidth={1.85} aria-hidden="true" />
            </div>
            <div>
              <h2 className={styles.guideTitle}>
                El oficio está en los detalles.
              </h2>
              <p className={styles.guideText}>
                Editar actualiza la ficha pública. Archivar retira el producto
                de la tienda, sin borrar los pedidos que ya lo incluyen.
              </p>
            </div>
          </section>
        </main>

        <footer className={styles.footer}>
          <span>Las Glorias de Azomalli · Gestión artesanal</span>
          <span>MXN</span>
        </footer>
      </div>
    </div>
  );
}
