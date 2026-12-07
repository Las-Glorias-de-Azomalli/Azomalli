import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ProductCard } from './ProductCard';
import {
  staggerContainerVariants,
  staggerItemVariants,
  getAccessibleVariants,
} from '../utils/motionPresets';
import styles from './CatalogSection.module.css';

export function CatalogSection({
  bestsellers,
  seasonal,
  filteredProducts = [],
  activeCategory = 'Todos',
  onSelectCategory,
  onAddToCart,
  onCustomize,
}) {
  const shouldReduceMotion = useReducedMotion();
  const categories = ['Todos', 'Dulces', 'Salados'];

  const gridContainerMotion = getAccessibleVariants(
    staggerContainerVariants,
    shouldReduceMotion
  );
  const gridItemMotion = getAccessibleVariants(
    staggerItemVariants,
    shouldReduceMotion
  );

  return (
    <section className={styles.section} id="catalogo">
      <div className={styles.container}>
        {/* Encabezado General */}
        <div className={styles.header}>
          <span className={styles.eyebrow}>EXPLORA EL CATÁLOGO</span>
          <h2 className={styles.headline}>
            Encuentra el pan perfecto para cada momento.
          </h2>
          <p className={styles.lead}>
            Descubre las opciones más buscadas, los productos de temporada y
            toda la variedad artesanal disponible para encargar.
          </p>
        </div>

        {/* SECCIÓN 1: PRODUCTOS MÁS VENDIDOS / FAVORITOS */}
        {bestsellers && bestsellers.length > 0 && (
          <div className={styles.block} id="seccion-mas-vendidos">
            <div className={styles.blockHeader}>
              <span className={styles.blockEyebrow}>MÁS VENDIDOS</span>
              <h3 className={styles.blockTitle}>Los favoritos de la casa.</h3>
              <p className={styles.blockDesc}>
                Los productos que más se repiten en las mesas y que mejor
                acompañan el café, el té o una tarde tranquila.
              </p>
            </div>
            <motion.div
              className={styles.grid}
              id="bestsellers-grid"
              variants={gridContainerMotion}
              initial="hidden"
              animate="visible"
            >
              {bestsellers.map((product) => (
                <motion.div
                  key={`bestseller-${product.producto_id}`}
                  className={styles.gridItem}
                  variants={gridItemMotion}
                >
                  <ProductCard
                    product={product}
                    onAddToCart={onAddToCart}
                    onCustomize={onCustomize}
                  />
                </motion.div>
              ))}
            </motion.div>
          </div>
        )}

        {/* SECCIÓN 2: PRODUCTOS DE TEMPORADA */}
        {seasonal && seasonal.length > 0 && (
          <div className={styles.block} id="seccion-temporada">
            <div className={styles.blockHeader}>
              <span className={styles.blockEyebrow}>
                PRODUCTOS DE TEMPORADA
              </span>
              <h3 className={styles.blockTitle}>
                Nuevos sabores para compartir.
              </h3>
              <p className={styles.blockDesc}>
                Opciones especiales pensadas para acompañar el momento, la
                estación y el gusto de la casa.
              </p>
            </div>
            <motion.div
              className={styles.grid}
              id="seasonal-grid"
              variants={gridContainerMotion}
              initial="hidden"
              animate="visible"
            >
              {seasonal.map((product) => (
                <motion.div
                  key={`seasonal-${product.producto_id}`}
                  className={styles.gridItem}
                  variants={gridItemMotion}
                >
                  <ProductCard
                    product={product}
                    onAddToCart={onAddToCart}
                    onCustomize={onCustomize}
                  />
                </motion.div>
              ))}
            </motion.div>
          </div>
        )}

        {/* SECCIÓN 3: TODOS LOS PRODUCTOS */}
        <div className={styles.block} id="seccion-todos">
          <div className={styles.blockHeader}>
            <span className={styles.blockEyebrow}>TODOS LOS PRODUCTOS</span>
            <h3 className={styles.blockTitle}>
              La variedad completa para elegir.
            </h3>
            <p className={styles.blockDesc}>
              Explora todos los productos disponibles en nuestro obrador y crea
              tu pedido con las opciones que mejor se adapten a tu antojo.
            </p>

            {/* Filtros de Categoría alineados al ENUM de BD */}
            <div
              className={styles.filters}
              id="category-filter-buttons"
              role="tablist"
              aria-label="Filtro de productos por categoría"
            >
              {categories.map((cat) => {
                const isActive =
                  activeCategory.toLowerCase() === cat.toLowerCase();
                return (
                  <button
                    key={cat}
                    type="button"
                    className={`${styles.filterPill} ${isActive ? styles.filterPillActive : ''}`}
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => onSelectCategory(cat)}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          <motion.div
            key={`all-${activeCategory}`}
            className={styles.grid}
            id="all-products-grid"
            variants={gridContainerMotion}
            initial="hidden"
            animate="visible"
          >
            {filteredProducts.length === 0 ? (
              <div className={styles.emptyState}>
                <p>No se encontraron panes en esta categoría por el momento.</p>
              </div>
            ) : (
              filteredProducts.map((product) => (
                <motion.div
                  key={`all-${product.producto_id}`}
                  className={styles.gridItem}
                  variants={gridItemMotion}
                >
                  <ProductCard
                    product={product}
                    onAddToCart={onAddToCart}
                    onCustomize={onCustomize}
                  />
                </motion.div>
              ))
            )}
          </motion.div>
        </div>
      </div>
    </section>
  );
}
