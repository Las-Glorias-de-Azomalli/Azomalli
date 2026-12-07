import React from 'react';
import { ArrowUpRight, Plus } from 'lucide-react';
import styles from './ProductCard.module.css';

export function ProductCard({ product, onAddToCart, onCustomize }) {
  const id = product.producto_id;
  const name = product.nombre;
  const description = product.descripcion;
  const price = product.precio_unitario ?? 0;
  const image = product.imagen_url || '/images/placeholder.svg';

  const tag =
    product.tag ||
    (product.es_temporada
      ? 'DE TEMPORADA'
      : product.categoria === 'DULCE'
      ? 'PAN DULCE'
      : product.categoria === 'SALADO'
      ? 'PAN SALADO'
      : null);

  const tagVariantClass = product.es_temporada
    ? styles.tagSeasonal
    : product.categoria === 'DULCE'
    ? styles.tagSweet
    : styles.tagSavory;

  const formattedPrice = new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
  }).format(price);

  const handleAddToCartClick = () => {
    if (product.es_personalizable) {
      if (onCustomize) {
        onCustomize(product);
      }
    } else if (onAddToCart) {
      onAddToCart(product);
    }
  };

  return (
    <div className={styles.wrapper}>
      <article className={styles.card} data-id={id}>
        <div className={styles.imageBox}>
          <img
            src={image}
            alt={name}
            loading="lazy"
            className={styles.image}
            onError={(e) => {
              e.currentTarget.onerror = null;
              e.currentTarget.src = '/images/placeholder.svg';
            }}
          />
          <span className={styles.priceBadge}>{formattedPrice}</span>
        </div>

        <div className={styles.details}>
          {tag && (
            <div className={styles.metaRow}>
              <span className={`${styles.tag} ${tagVariantClass}`}>{tag}</span>
            </div>
          )}

          <div className={styles.titleRow}>
            <h4 className={styles.name}>{name}</h4>
            <ArrowUpRight
              size={18}
              strokeWidth={1.85}
              className={styles.titleArrow}
              aria-hidden="true"
            />
          </div>

          <p className={styles.desc}>{description}</p>

          <div className={styles.actions}>
            <button
              className={styles.addBtn}
              type="button"
              aria-label={`Agregar ${name} al carrito`}
              onClick={handleAddToCartClick}
            >
              <Plus size={16} strokeWidth={2.2} aria-hidden="true" />
              <span>Agregar al carrito</span>
            </button>
          </div>
        </div>
      </article>
    </div>
  );
}
