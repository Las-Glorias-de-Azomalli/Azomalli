import React, { useState, useEffect, useMemo } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Search,
  X,
  ChevronDown,
  Sparkles,
  SearchX,
  AlertCircle,
  RotateCcw,
} from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';
import { ProductCard } from '../components/ProductCard';
import { CartDrawer } from '../components/CartDrawer';
import { ProductCustomizationModal } from '../components/ProductCustomizationModal';
import { fetchProducts } from '../services/productService';
import {
  fadeInUpVariants,
  staggerContainerVariants,
  staggerItemVariants,
  getAccessibleVariants,
} from '../utils/motionPresets';
import styles from './CatalogPage.module.css';

const FILTER_OPTIONS = [
  { key: 'TODOS', label: 'Todos' },
  { key: 'DULCE', label: 'Pan dulce' },
  { key: 'SALADO', label: 'Pan salado' },
  { key: 'TEMPORADA', label: 'De temporada' },
];

export function CatalogPage({
  initialProducts = null,
  initialFilter = 'TODOS',
  onNavigate,
  cart = [],
  isCartOpen = false,
  openCart = () => {},
  closeCart = () => {},
  addToCart = () => {},
  updateQuantity = () => {},
  removeItem = () => {},
  totalCount = 0,
  totalAmount = 0,
  showToast = () => {},
}) {
  const shouldReduceMotion = useReducedMotion();

  const [products, setProducts] = useState(initialProducts || []);
  const [loading, setLoading] = useState(!initialProducts);
  const [error, setError] = useState(null);

  const [activeFilter, setActiveFilter] = useState(initialFilter);
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState('default'); // 'default' | 'price_asc' | 'price_desc' | 'name_asc'

  const [isCustomizeModalOpen, setIsCustomizeModalOpen] = useState(false);
  const [selectedProductForCustomization, setSelectedProductForCustomization] =
    useState(null);

  const loadProducts = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await fetchProducts();
      setProducts(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || 'No se pudo cargar el catálogo de productos.');
      setProducts([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialProducts) {
      setProducts(initialProducts);
      setLoading(false);
      return;
    }
    loadProducts();
  }, [initialProducts]);

  const counts = useMemo(() => {
    const dulce = products.filter(
      (p) => String(p.categoria || '').toUpperCase() === 'DULCE'
    ).length;
    const salado = products.filter(
      (p) => String(p.categoria || '').toUpperCase() === 'SALADO'
    ).length;
    const temporada = products.filter((p) => Boolean(p.es_temporada)).length;
    return {
      TODOS: products.length,
      DULCE: dulce,
      SALADO: salado,
      TEMPORADA: temporada,
    };
  }, [products]);

  const displayedProducts = useMemo(() => {
    let list = products.filter((p) => {
      if (
        activeFilter === 'DULCE' &&
        String(p.categoria || '').toUpperCase() !== 'DULCE'
      ) {
        return false;
      }
      if (
        activeFilter === 'SALADO' &&
        String(p.categoria || '').toUpperCase() !== 'SALADO'
      ) {
        return false;
      }
      if (activeFilter === 'TEMPORADA' && !p.es_temporada) {
        return false;
      }

      if (searchTerm.trim()) {
        const term = searchTerm.trim().toLowerCase();
        const nameMatch = String(p.nombre || '').toLowerCase().includes(term);
        const descMatch = String(p.descripcion || '')
          .toLowerCase()
          .includes(term);
        if (!nameMatch && !descMatch) return false;
      }

      return true;
    });

    if (sortBy === 'price_asc') {
      list = [...list].sort(
        (a, b) => Number(a.precio_unitario || 0) - Number(b.precio_unitario || 0)
      );
    } else if (sortBy === 'price_desc') {
      list = [...list].sort(
        (a, b) => Number(b.precio_unitario || 0) - Number(a.precio_unitario || 0)
      );
    } else if (sortBy === 'name_asc') {
      list = [...list].sort((a, b) =>
        String(a.nombre || '').localeCompare(String(b.nombre || ''), 'es')
      );
    }

    return list;
  }, [products, activeFilter, searchTerm, sortBy]);

  const handleOpenCustomize = (product) => {
    setSelectedProductForCustomization(product);
    setIsCustomizeModalOpen(true);
  };

  const handleCloseCustomize = () => {
    setIsCustomizeModalOpen(false);
    setSelectedProductForCustomization(null);
  };

  const handleSaveCustomization = (product, customization) => {
    addToCart(product, customization);
  };

  const handleAddToCart = (product) => {
    if (product?.es_personalizable) {
      handleOpenCustomize(product);
    } else {
      addToCart(product);
    }
  };

  const handleDrawerCheckout = () => {
    closeCart();
    if (onNavigate) {
      onNavigate('/cart');
    }
  };

  const handleResetFilters = () => {
    setActiveFilter('TODOS');
    setSearchTerm('');
    setSortBy('default');
  };

  const isSeasonalView = activeFilter === 'TEMPORADA';
  const hasActiveFilters =
    activeFilter !== 'TODOS' || searchTerm.trim() !== '';

  const bannerMotion = getAccessibleVariants(
    fadeInUpVariants,
    shouldReduceMotion
  );
  const gridContainerMotion = getAccessibleVariants(
    staggerContainerVariants,
    shouldReduceMotion
  );
  const gridItemMotion = getAccessibleVariants(
    staggerItemVariants,
    shouldReduceMotion
  );

  return (
    <div className={styles.page}>
      <Navbar
        cartCount={totalCount}
        onOpenCart={openCart}
        onNavigate={onNavigate}
      />

      <main className={styles.main} id="main-content" tabIndex={-1} data-page="catalog-page-main">
        <div className={styles.container}>
          {/* Encabezado del Catálogo */}
          <section className={styles.header}>
            <div className={styles.headerCopy}>
              <span className={styles.eyebrow}>CATÁLOGO ARTESANAL</span>
              <h1 className={styles.title}>Nuestro catálogo de panes</h1>
              <p className={styles.subtitle}>
                Explora toda nuestra variedad recién horneada, filtra por
                categoría o temporada y agrega tus favoritos al carrito.
              </p>
            </div>

            {!loading && !error && (
              <div
                className={styles.countPill}
                id="catalog-results-summary"
                role="status"
                aria-live="polite"
              >
                Mostrando {displayedProducts.length} de {products.length}{' '}
                {products.length === 1 ? 'producto' : 'productos'}
              </div>
            )}
          </section>

          {/* Barra de herramientas: filtros + buscador + orden */}
          <section className={styles.toolbar} aria-label="Filtros del catálogo">
            <div
              className={styles.tabs}
              id="catalog-page-filters"
              role="tablist"
              aria-label="Filtrar catálogo por categoría o temporada"
            >
              {FILTER_OPTIONS.map((opt) => {
                const isActive = activeFilter === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    role="tab"
                    id={`catalog-filter-${opt.key.toLowerCase()}`}
                    aria-selected={isActive}
                    className={`${styles.filterPill} ${isActive ? styles.filterPillActive : ''}`}
                    onClick={() => setActiveFilter(opt.key)}
                  >
                    <span>{opt.label}</span>
                    <span className={styles.pillCount}>
                      {counts[opt.key] ?? 0}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className={styles.controls}>
              <div className={styles.searchBox}>
                <label htmlFor="catalog-page-search" className="az-sr-only">
                  Buscar pan en el catálogo
                </label>
                <Search
                  size={16}
                  strokeWidth={1.85}
                  className={styles.searchIcon}
                  aria-hidden="true"
                />
                <input
                  type="text"
                  id="catalog-page-search"
                  className={styles.searchInput}
                  placeholder="Buscar pan por nombre o descripción..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  aria-label="Buscar en el catálogo"
                />
                {searchTerm && (
                  <button
                    type="button"
                    className={styles.searchClear}
                    id="catalog-search-clear"
                    aria-label="Limpiar búsqueda"
                    onClick={() => setSearchTerm('')}
                  >
                    <X size={14} strokeWidth={2} aria-hidden="true" />
                  </button>
                )}
              </div>

              <div className={styles.sortWrapper}>
                <label htmlFor="catalog-page-sort" className="az-sr-only">
                  Ordenar productos
                </label>
                <select
                  id="catalog-page-sort"
                  className={styles.sortSelect}
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  aria-label="Ordenar productos"
                >
                  <option value="default">Orden destacado</option>
                  <option value="price_asc">Precio: menor a mayor</option>
                  <option value="price_desc">Precio: mayor a menor</option>
                  <option value="name_asc">Nombre: A – Z</option>
                </select>
                <ChevronDown
                  size={15}
                  strokeWidth={2}
                  className={styles.sortChevron}
                  aria-hidden="true"
                />
              </div>
            </div>
          </section>

          {/* Banner contextual cuando se selecciona De Temporada */}
          <AnimatePresence>
            {isSeasonalView && !loading && !error && (
              <motion.section
                key="seasonal-banner"
                className={styles.seasonalBanner}
                id="catalog-seasonal-banner"
                variants={bannerMotion}
                initial="hidden"
                animate="visible"
                exit="hidden"
              >
                <div className={styles.seasonalCopy}>
                  <span className={styles.seasonalEyebrow}>
                    <Sparkles size={14} strokeWidth={2} aria-hidden="true" />
                    <span>EDICIÓN DE TEMPORADA</span>
                  </span>
                  <h2 className={styles.seasonalTitle}>
                    Sabores de temporada disponibles hoy
                  </h2>
                  <p className={styles.seasonalDesc}>
                    Recetas especiales horneadas por tiempo limitado para
                    celebrar cada estación del año.
                  </p>
                </div>
                <button
                  type="button"
                  className={styles.seasonalResetBtn}
                  id="btn-view-all-from-seasonal"
                  onClick={() => setActiveFilter('TODOS')}
                >
                  Ver todo el catálogo
                </button>
              </motion.section>
            )}
          </AnimatePresence>

          {/* Contenido principal: carga, error, sin resultados o cuadrícula */}
          {loading ? (
            <section className={styles.loadingWrap} id="catalog-loading-state">
              <p className={styles.loadingLabel}>
                Cargando el catálogo de panes...
              </p>
              <div className={styles.grid} aria-hidden="true">
                {[1, 2, 3, 4, 5, 6].map((item) => (
                  <div key={item} className={styles.skeletonCard}>
                    <div className={`${styles.skeletonMedia} az-skeleton`} />
                    <div className={styles.skeletonBody}>
                      <div
                        className={`${styles.skeletonLineShort} az-skeleton`}
                      />
                      <div
                        className={`${styles.skeletonLineTitle} az-skeleton`}
                      />
                      <div
                        className={`${styles.skeletonLineBody} az-skeleton`}
                      />
                      <div className={`${styles.skeletonBtn} az-skeleton`} />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ) : error ? (
            <section className={styles.stateCard} role="alert">
              <div
                className={`${styles.stateIcon} ${styles.errorIcon}`}
                aria-hidden="true"
              >
                <AlertCircle size={28} strokeWidth={1.75} aria-hidden="true" />
              </div>
              <h2 className={styles.stateTitle}>
                No pudimos cargar el catálogo
              </h2>
              <p className={styles.stateDesc}>{error}</p>
              <button
                type="button"
                className={styles.primaryActionBtn}
                id="btn-retry-catalog"
                onClick={loadProducts}
              >
                <RotateCcw size={16} strokeWidth={2} aria-hidden="true" />
                <span>Reintentar</span>
              </button>
            </section>
          ) : displayedProducts.length === 0 ? (
            <section className={styles.stateCard} id="catalog-empty-state">
              <div className={styles.stateIcon} aria-hidden="true">
                <SearchX size={28} strokeWidth={1.75} aria-hidden="true" />
              </div>
              <h2 className={styles.stateTitle}>
                No encontramos panes con esos filtros
              </h2>
              <p className={styles.stateDesc}>
                {searchTerm.trim()
                  ? `No hay coincidencias para "${searchTerm.trim()}" en la selección actual. Prueba con otro término o limpia los filtros.`
                  : 'Por el momento no hay panes disponibles en esta sección del catálogo.'}
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  className={styles.primaryActionBtn}
                  id="btn-reset-catalog-filters"
                  onClick={handleResetFilters}
                >
                  Limpiar filtros y ver todo
                </button>
              )}
            </section>
          ) : (
            <motion.section
              key={`grid-${activeFilter}`}
              className={styles.grid}
              id="catalog-page-grid"
              variants={gridContainerMotion}
              initial="hidden"
              animate="visible"
            >
              {displayedProducts.map((product) => (
                <motion.div
                  key={`catalog-${product.producto_id}`}
                  className={styles.gridItem}
                  variants={gridItemMotion}
                >
                  <ProductCard
                    product={product}
                    onAddToCart={handleAddToCart}
                    onCustomize={handleOpenCustomize}
                  />
                </motion.div>
              ))}
            </motion.section>
          )}
        </div>
      </main>

      <Footer />

      <CartDrawer
        isOpen={isCartOpen}
        onClose={closeCart}
        items={cart}
        onUpdateQuantity={updateQuantity}
        onRemoveItem={removeItem}
        totalAmount={totalAmount}
        onCheckout={handleDrawerCheckout}
      />

      <ProductCustomizationModal
        isOpen={isCustomizeModalOpen}
        onClose={handleCloseCustomize}
        product={selectedProductForCustomization}
        onSave={handleSaveCustomization}
      />
    </div>
  );
}
