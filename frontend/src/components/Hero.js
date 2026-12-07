import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, ShoppingBag, Sparkles } from 'lucide-react';
import {
  fadeInUpVariants,
  getAccessibleVariants,
} from '../utils/motionPresets';
import styles from './Hero.module.css';

export function Hero({ onExploreClick, onViewCart }) {
  const shouldReduceMotion = useReducedMotion();

  const handleScrollToCatalog = (e) => {
    e.preventDefault();
    if (onExploreClick) {
      onExploreClick();
      return;
    }
    const el = document.getElementById('catalogo');
    if (el) {
      const navbarOffset = 92;
      const elementPosition = el.getBoundingClientRect().top;
      const offsetPosition =
        elementPosition + window.pageYOffset - navbarOffset;
      window.scrollTo({
        top: offsetPosition,
        behavior: 'smooth',
      });
    }
  };

  const motionProps = getAccessibleVariants(
    fadeInUpVariants,
    shouldReduceMotion
  );

  return (
    <section className={styles.section}>
      <div className={styles.container}>
        {/* Columna Izquierda: Mensaje y Acción */}
        <motion.div
          className={styles.content}
          variants={motionProps}
          initial="hidden"
          animate="visible"
        >
          <span className={styles.eyebrow}>
            <Sparkles size={13} strokeWidth={2} aria-hidden="true" />
            <span>Panadería 100% casera y artesanal</span>
          </span>

          <h1 className={styles.title}>
            Pan...
            <br />
            <span className={styles.titleAccent}>¡Que sabe a Gloria!</span>
          </h1>

          <p className={styles.description}>
            Explora el catálogo, selecciona tus panes artesanales favoritos y
            realiza tu encargo para disfrutar del mejor sabor recién horneado.
          </p>

          <div className={styles.actions}>
            <a
              href="#catalogo"
              className={styles.primaryBtn}
              id="hero-explore-btn"
              onClick={handleScrollToCatalog}
            >
              <span>Explorar catálogo</span>
              <ArrowRight size={17} strokeWidth={2} aria-hidden="true" />
            </a>
            {onViewCart && (
              <button
                type="button"
                className={styles.secondaryBtn}
                id="hero-view-cart-btn"
                onClick={onViewCart}
              >
                <ShoppingBag size={16} strokeWidth={1.85} aria-hidden="true" />
                <span>Ver carrito</span>
              </button>
            )}
          </div>
        </motion.div>

        {/* Columna Derecha: Imagen Protagonista */}
        <motion.div
          className={styles.visual}
          variants={motionProps}
          initial="hidden"
          animate="visible"
        >
          <div className={styles.imageFrame}>
            <img
              src="/images/hero_conchas.png"
              alt="Conchas artesanales Las Glorias de Azomalli"
              className={styles.image}
            />
          </div>
        </motion.div>
      </div>
    </section>
  );
}
