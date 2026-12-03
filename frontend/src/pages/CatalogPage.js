import React, { useState, useEffect, useMemo } from 'react';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';
import { ProductCard } from '../components/ProductCard';
import { CartDrawer } from '../components/CartDrawer';
import { ProductCustomizationModal } from '../components/ProductCustomizationModal';
import { fetchProducts } from '../services/productService';

const FILTER_OPTIONS = [
  { key: 'TODOS', label: 'Todos' },
  { key: 'DULCE', label: 'Pan dulce' },
  { key: 'SALADO', label: 'Pan salado' },
  { key: 'TEMPORADA', label: 'De temporada' }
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
  showToast = () => {}
}) {
  const [products, setProducts] = useState(initialProducts || []);
  const [loading, setLoading] = useState(!initialProducts);
  const [error, setError] = useState(null);

  const [activeFilter, setActiveFilter] = useState(initialFilter);
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState('default'); // 'default' | 'price_asc' | 'price_desc' | 'name_asc'

  const [isCustomizeModalOpen, setIsCustomizeModalOpen] = useState(false);
  const [selectedProductForCustomization, setSelectedProductForCustomization] = useState(null);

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
    const dulce = products.filter((p) => String(p.categoria || '').toUpperCase() === 'DULCE').length;
    const salado = products.filter((p) => String(p.categoria || '').toUpperCase() === 'SALADO').length;
    const temporada = products.filter((p) => Boolean(p.es_temporada)).length;
    return {
      TODOS: products.length,
      DULCE: dulce,
      SALADO: salado,
      TEMPORADA: temporada
    };
  }, [products]);

  const displayedProducts = useMemo(() => {
    let list = products.filter((p) => {
      if (activeFilter === 'DULCE' && String(p.categoria || '').toUpperCase() !== 'DULCE') {
        return false;
      }
      if (activeFilter === 'SALADO' && String(p.categoria || '').toUpperCase() !== 'SALADO') {
        return false;
      }
      if (activeFilter === 'TEMPORADA' && !p.es_temporada) {
        return false;
      }

      if (searchTerm.trim()) {
        const term = searchTerm.trim().toLowerCase();
        const nameMatch = String(p.nombre || '').toLowerCase().includes(term);
        const descMatch = String(p.descripcion || '').toLowerCase().includes(term);
        if (!nameMatch && !descMatch) return false;
      }

      return true;
    });

    if (sortBy === 'price_asc') {
      list = [...list].sort((a, b) => Number(a.precio_unitario || 0) - Number(b.precio_unitario || 0));
    } else if (sortBy === 'price_desc') {
      list = [...list].sort((a, b) => Number(b.precio_unitario || 0) - Number(a.precio_unitario || 0));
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
    showToast(`Añadido al carrito: ${product.nombre}`);
  };

  const handleAddToCart = (product) => {
    if (product?.es_personalizable) {
      handleOpenCustomize(product);
    } else {
      addToCart(product);
      showToast(`Añadido al carrito: ${product.nombre}`);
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
  const hasActiveFilters = activeFilter !== 'TODOS' || searchTerm.trim() !== '';

  return (
    <div className="catalog-page-view">
      <Navbar cartCount={totalCount} onOpenCart={openCart} onNavigate={onNavigate} />

      <main className="catalog-page-main" id="catalog-page-main">
        <div className="catalog-page-container">
          {/* Encabezado Bento del Catálogo */}
          <div className="catalog-bento-top">
            <section className="catalog-page-header">
              <div className="catalog-page-header-copy">
                <span className="eyebrow-accent">CATÁLOGO ARTESANAL</span>
                <h1 className="catalog-page-title">Nuestro catálogo de panes</h1>
                <p className="catalog-page-subtitle">
                  Explora toda nuestra variedad recién horneada, filtra por categoría o temporada y
                  agrega tus favoritos al carrito.
                </p>
              </div>
            </section>

            <aside className="catalog-bento-stats-tile" aria-label="Resumen del catálogo">
              <div className="catalog-bento-stats-top">
                <span className="catalog-bento-stats-label">Resumen</span>
                {!loading && !error && (
                  <div className="catalog-page-count-pill" id="catalog-results-summary">
                    Mostrando {displayedProducts.length} de {products.length}{' '}
                    {products.length === 1 ? 'producto' : 'productos'}
                  </div>
                )}
              </div>

              <div className="catalog-bento-mini-grid">
                <button
                  type="button"
                  className={`catalog-bento-mini-cell ${activeFilter === 'DULCE' ? 'is-selected' : ''}`}
                  onClick={() => setActiveFilter(activeFilter === 'DULCE' ? 'TODOS' : 'DULCE')}
                >
                  <span className="catalog-mini-value">{counts.DULCE}</span>
                  <span className="catalog-mini-label">Dulces</span>
                </button>
                <button
                  type="button"
                  className={`catalog-bento-mini-cell ${activeFilter === 'SALADO' ? 'is-selected' : ''}`}
                  onClick={() => setActiveFilter(activeFilter === 'SALADO' ? 'TODOS' : 'SALADO')}
                >
                  <span className="catalog-mini-value">{counts.SALADO}</span>
                  <span className="catalog-mini-label">Salados</span>
                </button>
                <button
                  type="button"
                  className={`catalog-bento-mini-cell ${activeFilter === 'TEMPORADA' ? 'is-selected' : ''}`}
                  onClick={() => setActiveFilter(activeFilter === 'TEMPORADA' ? 'TODOS' : 'TEMPORADA')}
                >
                  <span className="catalog-mini-value">{counts.TEMPORADA}</span>
                  <span className="catalog-mini-label">Temporada</span>
                </button>
              </div>
            </aside>
          </div>

          {/* Barra de herramientas: filtros + buscador + orden */}
          <section className="catalog-page-toolbar" aria-label="Filtros del catálogo">
            <div
              className="catalog-page-tabs"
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
                    className={`filter-pill catalog-page-pill ${isActive ? 'active' : ''}`}
                    onClick={() => setActiveFilter(opt.key)}
                  >
                    <span>{opt.label}</span>
                    <span className="catalog-pill-count">{counts[opt.key] ?? 0}</span>
                  </button>
                );
              })}
            </div>

            <div className="catalog-page-controls">
              <div className="catalog-search-box">
                <svg
                  className="catalog-search-icon"
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="11" cy="11" r="8" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
                <input
                  type="text"
                  id="catalog-page-search"
                  className="catalog-search-input"
                  placeholder="Buscar pan por nombre o descripción..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  aria-label="Buscar en el catálogo"
                />
                {searchTerm && (
                  <button
                    type="button"
                    className="catalog-search-clear"
                    id="catalog-search-clear"
                    aria-label="Limpiar búsqueda"
                    onClick={() => setSearchTerm('')}
                  >
                    ×
                  </button>
                )}
              </div>

              <div className="catalog-sort-wrapper">
                <select
                  id="catalog-page-sort"
                  className="catalog-sort-select"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  aria-label="Ordenar productos"
                >
                  <option value="default">Orden destacado</option>
                  <option value="price_asc">Precio: menor a mayor</option>
                  <option value="price_desc">Precio: mayor a menor</option>
                  <option value="name_asc">Nombre: A – Z</option>
                </select>
                <svg
                  className="catalog-sort-chevron"
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </div>
            </div>
          </section>

          {/* Banner contextual cuando se selecciona De Temporada (Figma 229:203) */}
          {isSeasonalView && !loading && !error && (
            <section className="catalog-seasonal-banner" id="catalog-seasonal-banner">
              <div className="catalog-seasonal-copy">
                <span className="eyebrow-accent">EDICIÓN DE TEMPORADA</span>
                <h2 className="catalog-seasonal-title">Sabores de temporada disponibles hoy</h2>
                <p className="catalog-seasonal-desc">
                  Recetas especiales horneadas por tiempo limitado para celebrar cada estación del año.
                </p>
              </div>
              <button
                type="button"
                className="catalog-seasonal-reset-btn"
                id="btn-view-all-from-seasonal"
                onClick={() => setActiveFilter('TODOS')}
              >
                Ver todo el catálogo
              </button>
            </section>
          )}

          {/* Contenido principal: carga, error, sin resultados o cuadrícula */}
          {loading ? (
            <section className="catalog-state-box" id="catalog-loading-state">
              <p>Cargando el catálogo de panes...</p>
            </section>
          ) : error ? (
            <section className="catalog-state-box catalog-error-state" role="alert">
              <h2>No pudimos cargar el catálogo</h2>
              <p>{error}</p>
              <button
                type="button"
                className="btn-primary"
                id="btn-retry-catalog"
                onClick={loadProducts}
              >
                Reintentar
              </button>
            </section>
          ) : displayedProducts.length === 0 ? (
            /* Estado Sin resultados (Figma 229:406) */
            <section className="catalog-empty-state-card" id="catalog-empty-state">
              <div className="catalog-empty-icon" aria-hidden="true">
                <svg
                  width="32"
                  height="32"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <circle cx="11" cy="11" r="8" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                  <line x1="8" y1="11" x2="14" y2="11" />
                </svg>
              </div>
              <h2 className="catalog-empty-title">No encontramos panes con esos filtros</h2>
              <p className="catalog-empty-desc">
                {searchTerm.trim()
                  ? `No hay coincidencias para "${searchTerm.trim()}" en la selección actual. Prueba con otro término o limpia los filtros.`
                  : 'Por el momento no hay panes disponibles en esta sección del catálogo.'}
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  className="btn-primary"
                  id="btn-reset-catalog-filters"
                  onClick={handleResetFilters}
                >
                  Limpiar filtros y ver todo
                </button>
              )}
            </section>
          ) : (
            <section className="products-grid catalog-page-grid" id="catalog-page-grid">
              {displayedProducts.map((product) => (
                <ProductCard
                  key={`catalog-${product.producto_id}`}
                  product={product}
                  onAddToCart={handleAddToCart}
                  onCustomize={handleOpenCustomize}
                />
              ))}
            </section>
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
