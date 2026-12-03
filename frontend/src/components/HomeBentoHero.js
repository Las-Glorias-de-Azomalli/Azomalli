import React from 'react';

function formatPrice(value) {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN'
  }).format(Number(value) || 0);
}

export function HomeBentoHero({
  featuredProduct = null,
  totalProducts = 0,
  sweetCount = 0,
  savoryCount = 0,
  seasonalCount = 0,
  cartCount = 0,
  onExploreClick,
  onQuickSelectCategory,
  onJumpToSeasonal,
  onViewCart,
  onNavigate,
  onQuickAddFeatured
}) {
  const scrollToSection = (sectionId) => {
    const el = document.getElementById(sectionId);
    if (el) {
      const navbarOffset = 112;
      const elementPosition = el.getBoundingClientRect().top;
      const offsetPosition = elementPosition + window.pageYOffset - navbarOffset;
      window.scrollTo({
        top: offsetPosition,
        behavior: 'smooth'
      });
    }
  };

  const handleScrollToCatalog = (e) => {
    e.preventDefault();
    if (onExploreClick) {
      onExploreClick();
      return;
    }
    scrollToSection('catalogo');
  };

  const handleCategoryShortcut = (category) => {
    if (onQuickSelectCategory) {
      onQuickSelectCategory(category);
    }
    scrollToSection('seccion-todos');
  };

  const handleSeasonalShortcut = () => {
    if (onJumpToSeasonal) {
      onJumpToSeasonal();
      return;
    }
    if (seasonalCount > 0) {
      scrollToSection('seccion-temporada');
    } else if (onNavigate) {
      onNavigate('/catalogo');
    } else {
      scrollToSection('catalogo');
    }
  };

  const handleFeaturedAction = () => {
    if (featuredProduct && onQuickAddFeatured) {
      onQuickAddFeatured(featuredProduct);
    } else {
      scrollToSection('catalogo');
    }
  };

  const essencePillars = [
    {
      title: 'Manos que amasan',
      detail: 'Trabajo artesanal en cada lote'
    },
    {
      title: 'Tiempo que transforma',
      detail: 'Fermentación lenta y paciente'
    },
    {
      title: 'Pan que reúne',
      detail: 'Hecho para compartir en mesa'
    }
  ];

  const orderSteps = [
    { num: '01', text: 'Elige tus panes dulces o salados' },
    { num: '02', text: 'Personaliza sabores y notas' },
    { num: '03', text: 'Agenda tu fecha de recogida' }
  ];

  return (
    <section className="bento-hero-section" aria-label="Presentación de Las Glorias de Azomalli">
      <div className="bento-hero-grid">
        {/* TILE A: Tarjeta Editorial Principal (col-span 7, row-span 2) */}
        <article className="bento-tile bento-tile-hero">
          <div className="bento-hero-top">
            <span className="bento-status-pill">
              <span className="bento-status-dot" aria-hidden="true" />
              Panadería 100% casera · Horno artesanal
            </span>
          </div>

          <div className="bento-hero-copy">
            <h1 className="bento-hero-title">
              Pan...
              <br />
              <span className="bento-hero-title-accent">¡Que sabe a Gloria!</span>
            </h1>
            <p className="bento-hero-description">
              Explora nuestro obrador, personaliza tus panes artesanales favoritos y agenda tu encargo para disfrutar el auténtico sabor recién horneado en tu mesa.
            </p>
          </div>

          <div className="bento-hero-actions">
            <a
              href="#catalogo"
              className="btn-primary bento-btn-primary"
              id="hero-explore-btn"
              onClick={handleScrollToCatalog}
            >
              <span>Explorar catálogo</span>
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <line x1="5" y1="12" x2="19" y2="12" />
                <polyline points="12 5 19 12 12 19" />
              </svg>
            </a>

            {onViewCart && (
              <button
                type="button"
                className="bento-btn-secondary"
                id="hero-view-cart-btn"
                onClick={onViewCart}
              >
                <span>Ver carrito</span>
                {cartCount > 0 && (
                  <span className="bento-btn-count">{cartCount}</span>
                )}
              </button>
            )}

            {onNavigate && (
              <button
                type="button"
                className="bento-btn-ghost"
                onClick={() => onNavigate('/catalogo')}
              >
                Catálogo completo
              </button>
            )}
          </div>

          <div className="bento-hero-highlights" aria-label="Beneficios de la panadería">
            <div className="bento-highlight-chip">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
              </svg>
              <span>Horneado al día</span>
            </div>
            <div className="bento-highlight-chip">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 20h9" />
                <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
              </svg>
              <span>Personaliza tu antojo</span>
            </div>
            <div className="bento-highlight-chip">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                <line x1="16" y1="2" x2="16" y2="6" />
                <line x1="8" y1="2" x2="8" y2="6" />
                <line x1="3" y1="10" x2="21" y2="10" />
              </svg>
              <span>Recogida sin filas</span>
            </div>
          </div>
        </article>

        {/* TILE B: Fotografía Protagonista + Tarjeta Flotante (col-span 5, row-span 2) */}
        <article className="bento-tile bento-tile-visual">
          <img
            src="/images/hero_conchas.png"
            alt="Conchas artesanales Las Glorias de Azomalli"
            className="bento-visual-img"
          />
          <div className="bento-visual-scrim" aria-hidden="true" />

          <div className="bento-visual-top-badges">
            <span className="bento-glass-pill">Receta tradicional</span>
            <div className="bento-seal-pill" aria-label="100% Casero">
              <span className="bento-seal-value">100%</span>
              <span className="bento-seal-label">Casero</span>
            </div>
          </div>

          <div className="bento-visual-spotlight">
            <div className="bento-spotlight-info">
              <span className="bento-spotlight-eyebrow">
                {featuredProduct ? 'FAVORITO DE LA CASA' : 'ESPECIALIDAD DEL OBRADOR'}
              </span>
              <h2 className="bento-spotlight-title">
                {featuredProduct ? featuredProduct.nombre : 'Conchas Artesanales'}
              </h2>
              <p className="bento-spotlight-meta">
                {featuredProduct
                  ? `${formatPrice(featuredProduct.precio_unitario)} · ${featuredProduct.es_personalizable ? 'Personalizable' : 'Listo para encargar'}`
                  : 'Suaves por dentro, costra crujiente de vainilla y chocolate'}
              </p>
            </div>
            <button
              type="button"
              className="bento-spotlight-btn"
              onClick={handleFeaturedAction}
              aria-label={featuredProduct ? `Pedir ${featuredProduct.nombre}` : 'Explorar favoritos'}
            >
              <span>{featuredProduct ? 'Pedir' : 'Ver más'}</span>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <line x1="7" y1="17" x2="17" y2="7" />
                <polyline points="7 7 17 7 17 17" />
              </svg>
            </button>
          </div>
        </article>

        {/* TILE C1: Esencia de la Panadería (Terracota) */}
        <article className="bento-tile bento-tile-essence">
          <span className="bento-tile-eyebrow bento-eyebrow-peach">NUESTRA ESENCIA</span>
          <h2 className="bento-tile-heading bento-heading-light">
            Tradición que se nota en cada mordida.
          </h2>
          <ul className="bento-essence-list">
            {essencePillars.map((pillar) => (
              <li key={pillar.title} className="bento-essence-row">
                <span className="bento-essence-icon" aria-hidden="true">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z" />
                  </svg>
                </span>
                <div>
                  <strong className="bento-essence-name">{pillar.title}</strong>
                  <span className="bento-essence-sub">{pillar.detail}</span>
                </div>
              </li>
            ))}
          </ul>
        </article>

        {/* TILE C2: Accesos Rápidos por Categoría (Melocotón Suave) */}
        <article className="bento-tile bento-tile-categories">
          <div className="bento-cat-header">
            <div>
              <span className="bento-tile-eyebrow">EXPLORA POR ANTOJO</span>
              <h2 className="bento-tile-heading">¿Dulce o salado hoy?</h2>
            </div>
            {totalProducts > 0 && (
              <span className="bento-count-badge">{totalProducts} opciones</span>
            )}
          </div>

          <div className="bento-cat-shortcuts">
            <button
              type="button"
              className="bento-cat-chip"
              onClick={() => handleCategoryShortcut('Dulces')}
            >
              <img
                src="/images/roles_canela.png"
                alt="Pan dulce artesanal"
                className="bento-cat-thumb"
              />
              <div className="bento-cat-chip-body">
                <span className="bento-cat-chip-title">Pan Dulce</span>
                <span className="bento-cat-chip-sub">
                  {sweetCount > 0 ? `${sweetCount} disponibles` : 'Conchas, roles y más'}
                </span>
              </div>
              <span className="bento-cat-arrow" aria-hidden="true">→</span>
            </button>

            <button
              type="button"
              className="bento-cat-chip"
              onClick={() => handleCategoryShortcut('Salados')}
            >
              <img
                src="/images/panque_casero.png"
                alt="Pan salado artesanal"
                className="bento-cat-thumb"
              />
              <div className="bento-cat-chip-body">
                <span className="bento-cat-chip-title">Pan Salado</span>
                <span className="bento-cat-chip-sub">
                  {savoryCount > 0 ? `${savoryCount} disponibles` : 'Masa firme y dorada'}
                </span>
              </div>
              <span className="bento-cat-arrow" aria-hidden="true">→</span>
            </button>
          </div>

          <button
            type="button"
            className="bento-seasonal-link-pill"
            onClick={handleSeasonalShortcut}
          >
            <span>
              {seasonalCount > 0
                ? `Descubrir ${seasonalCount} de temporada`
                : 'Ver selección de temporada'}
            </span>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <line x1="7" y1="17" x2="17" y2="7" />
              <polyline points="7 7 17 7 17 17" />
            </svg>
          </button>
        </article>

        {/* TILE C3: Cómo hacer tu encargo en 3 pasos (Café Espresso) */}
        <article className="bento-tile bento-tile-steps">
          <span className="bento-tile-eyebrow bento-eyebrow-cinnamon">ASÍ DE FÁCIL</span>
          <h2 className="bento-tile-heading bento-heading-light">
            Tu encargo en 3 pasos.
          </h2>

          <ol className="bento-steps-list">
            {orderSteps.map((step) => (
              <li key={step.num} className="bento-step-item">
                <span className="bento-step-num">{step.num}</span>
                <span className="bento-step-text">{step.text}</span>
              </li>
            ))}
          </ol>

          <div className="bento-steps-footer">
            <button
              type="button"
              className="bento-steps-link"
              onClick={() => (onNavigate ? onNavigate('/pedidos') : scrollToSection('catalogo'))}
            >
              <span>Consultar mis pedidos</span>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <line x1="5" y1="12" x2="19" y2="12" />
                <polyline points="12 5 19 12 12 19" />
              </svg>
            </button>
          </div>
        </article>
      </div>
    </section>
  );
}
