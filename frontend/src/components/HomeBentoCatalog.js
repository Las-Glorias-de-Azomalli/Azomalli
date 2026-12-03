import React from 'react';
import { ProductCard } from './ProductCard';

function formatPrice(value) {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN'
  }).format(Number(value) || 0);
}

function getProductTag(product) {
  return (
    product.tag ||
    (product.es_temporada
      ? 'DE TEMPORADA'
      : product.categoria === 'DULCE'
      ? 'PAN DULCE'
      : product.categoria === 'SALADO'
      ? 'PAN SALADO'
      : null)
  );
}

function BentoSpotlightProductCard({
  product,
  variant = 'compact',
  rankBadge = null,
  onAddToCart,
  onCustomize
}) {
  const id = product.producto_id;
  const name = product.nombre;
  const description = product.descripcion;
  const image = product.imagen_url || '/images/placeholder.svg';
  const tag = getProductTag(product);
  const formattedPrice = formatPrice(product.precio_unitario);

  const handleAction = () => {
    if (product.es_personalizable) {
      if (onCustomize) onCustomize(product);
    } else if (onAddToCart) {
      onAddToCart(product);
    }
  };

  return (
    <article
      className={`product-card-container bento-spotlight-card bento-spotlight-card--${variant}`}
      data-id={id}
    >
      <div className="bento-spotlight-media">
        <img
          src={image}
          alt={name}
          loading="lazy"
          onError={(e) => {
            e.currentTarget.onerror = null;
            e.currentTarget.src = '/images/placeholder.svg';
          }}
        />
        <span className="bento-price-pill">{formattedPrice}</span>
        {rankBadge && <span className="bento-rank-pill">{rankBadge}</span>}
      </div>

      <div className="bento-spotlight-body">
        <div className="bento-spotlight-meta-row">
          {tag && <span className="bento-mini-tag">{tag}</span>}
          {product.es_personalizable && (
            <span className="bento-customizable-pill">Personalizable</span>
          )}
        </div>

        <h4 className="bento-spotlight-name">{name}</h4>
        <p className="bento-spotlight-desc">{description}</p>

        <div className="bento-spotlight-footer">
          <button
            className="btn-add-cart bento-add-btn"
            type="button"
            aria-label={`Agregar ${name} al carrito`}
            onClick={handleAction}
          >
            <span className="btn-text">Agregar al carrito</span>
            <svg
              className="icon-svg"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <line x1="7" y1="17" x2="17" y2="7" />
              <polyline points="7 7 17 7 17 17" />
            </svg>
          </button>
        </div>
      </div>
    </article>
  );
}

export function HomeBentoCatalog({
  bestsellers = [],
  seasonal = [],
  filteredProducts = [],
  activeCategory = 'Todos',
  loading = false,
  onSelectCategory,
  onAddToCart,
  onCustomize,
  onNavigate
}) {
  const categories = ['Todos', 'Dulces', 'Salados'];

  return (
    <section className="bento-catalog-section" id="catalogo">
      <div className="bento-catalog-container">
        {/* ENCABEZADO GENERAL DEL CATÁLOGO */}
        <div className="bento-catalog-intro">
          <div>
            <span className="eyebrow-accent">EXPLORA EL CATÁLOGO</span>
            <h2 className="bento-section-headline">
              Encuentra el pan perfecto para cada momento.
            </h2>
          </div>
          <p className="bento-section-lead">
            Descubre las opciones más buscadas, los panes de temporada y toda la variedad artesanal disponible para encargar hoy mismo.
          </p>
        </div>

        {/* BLOQUE 1: FAVORITOS EN BENTO ASIMÉTRICO */}
        {bestsellers && bestsellers.length > 0 && (
          <div className="bento-catalog-block" id="seccion-mas-vendidos">
            <div className="bento-block-bar">
              <div>
                <span className="block-eyebrow">MÁS VENDIDOS</span>
                <h3 className="bento-block-title">Los favoritos de la casa.</h3>
              </div>
              <p className="bento-block-sub">
                Los panes que más se repiten en las mesas y acompañan el café de cada tarde.
              </p>
            </div>

            <div
              className={`bento-bestsellers-grid ${
                bestsellers.length === 1
                  ? 'is-single'
                  : bestsellers.length === 2
                  ? 'is-pair'
                  : ''
              }`}
              id="bestsellers-grid"
            >
              {bestsellers.map((product, index) => (
                <BentoSpotlightProductCard
                  key={`bestseller-${product.producto_id}`}
                  product={product}
                  variant={index === 0 ? 'featured' : 'compact'}
                  rankBadge={index === 0 ? 'Favorito #1' : null}
                  onAddToCart={onAddToCart}
                  onCustomize={onCustomize}
                />
              ))}
            </div>
          </div>
        )}

        {/* BLOQUE 2: TEMPORADA EN CÁPSULA BENTO */}
        {seasonal && seasonal.length > 0 && (
          <div className="bento-catalog-block" id="seccion-temporada">
            <div className="bento-seasonal-shell">
              <div className="bento-seasonal-story">
                <span className="bento-seasonal-badge">EDICIÓN ESPECIAL</span>
                <h3 className="bento-seasonal-title">
                  Nuevos sabores para compartir.
                </h3>
                <p className="bento-seasonal-desc">
                  Horneados por tiempo limitado con ingredientes de la estación, pensados para acompañar tus reuniones y celebraciones.
                </p>
                {onNavigate && (
                  <button
                    type="button"
                    className="bento-seasonal-cta"
                    onClick={() => onNavigate('/catalogo')}
                  >
                    <span>Explorar en catálogo</span>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <line x1="5" y1="12" x2="19" y2="12" />
                      <polyline points="12 5 19 12 12 19" />
                    </svg>
                  </button>
                )}
              </div>

              <div className="bento-seasonal-grid" id="seasonal-grid">
                {seasonal.map((product) => (
                  <BentoSpotlightProductCard
                    key={`seasonal-${product.producto_id}`}
                    product={product}
                    variant="seasonal"
                    onAddToCart={onAddToCart}
                    onCustomize={onCustomize}
                  />
                ))}
              </div>
            </div>
          </div>
        )}

        {/* BLOQUE 3: TODOS LOS PRODUCTOS + BARRA DE FILTROS BENTO */}
        <div className="bento-catalog-block" id="seccion-todos">
          <div className="bento-catalog-toolbar">
            <div className="bento-toolbar-copy">
              <div className="bento-toolbar-title-row">
                <span className="block-eyebrow">TODOS LOS PRODUCTOS</span>
                {!loading && (
                  <span className="bento-toolbar-count">
                    {filteredProducts.length}{' '}
                    {filteredProducts.length === 1 ? 'producto' : 'productos'}
                  </span>
                )}
              </div>
              <h3 className="bento-block-title">La variedad completa para elegir.</h3>
              <p className="bento-toolbar-desc">
                Filtra por categoría y arma tu pedido con las opciones que mejor se adapten a tu antojo.
              </p>
            </div>

            <div className="bento-toolbar-controls">
              <div
                className="category-filters bento-category-filters"
                id="category-filter-buttons"
                role="tablist"
                aria-label="Filtro de productos por categoría"
              >
                {categories.map((cat) => {
                  const isActive = activeCategory.toLowerCase() === cat.toLowerCase();
                  return (
                    <button
                      key={cat}
                      type="button"
                      className={`filter-pill ${isActive ? 'active' : ''}`}
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => onSelectCategory(cat)}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>

              {onNavigate && (
                <button
                  type="button"
                  className="bento-toolbar-link"
                  onClick={() => onNavigate('/catalogo')}
                >
                  Búsqueda avanzada →
                </button>
              )}
            </div>
          </div>

          <div className="products-grid bento-all-products-grid" id="all-products-grid">
            {loading ? (
              Array.from({ length: 3 }).map((_, idx) => (
                <div
                  key={`skeleton-${idx}`}
                  className="bento-product-skeleton"
                  aria-hidden="true"
                >
                  <div className="bento-skeleton-media" />
                  <div className="bento-skeleton-line bento-skeleton-line--lg" />
                  <div className="bento-skeleton-line bento-skeleton-line--md" />
                  <div className="bento-skeleton-btn" />
                </div>
              ))
            ) : filteredProducts.length === 0 ? (
              <div className="bento-empty-card" style={{ gridColumn: '1 / -1' }}>
                <h4>Sin panes en esta categoría por ahora</h4>
                <p>No se encontraron panes en esta categoría por el momento. Prueba con otra selección.</p>
                {activeCategory !== 'Todos' && (
                  <button
                    type="button"
                    className="btn-primary bento-btn-primary"
                    onClick={() => onSelectCategory('Todos')}
                  >
                    Ver todos los productos
                  </button>
                )}
              </div>
            ) : (
              filteredProducts.map((product) => (
                <ProductCard
                  key={`all-${product.producto_id}`}
                  product={product}
                  onAddToCart={onAddToCart}
                  onCustomize={onCustomize}
                />
              ))
            )}
          </div>
        </div>

        {/* BLOQUE 4: CIERRE EDITORIAL BENTO */}
        <div className="bento-closing-strip">
          <div className="bento-closing-copy">
            <span className="bento-tile-eyebrow bento-eyebrow-peach">
              DE NUESTRO HORNO A TU MESA
            </span>
            <h3 className="bento-closing-title">
              ¿Planeas una reunión o un antojo especial?
            </h3>
            <p className="bento-closing-desc">
              Arma tu carrito, personaliza cada detalle y selecciona el día que prefieras pasar por tu pedido recién salido del horno.
            </p>
          </div>
          <div className="bento-closing-actions">
            {onNavigate && (
              <>
                <button
                  type="button"
                  className="bento-closing-btn-primary"
                  onClick={() => onNavigate('/catalogo')}
                >
                  Explorar todo el catálogo
                </button>
                <button
                  type="button"
                  className="bento-closing-btn-outline"
                  onClick={() => onNavigate('/pedidos')}
                >
                  Ver mis pedidos
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
