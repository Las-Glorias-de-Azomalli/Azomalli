import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  ArrowUpRight,
  ShoppingBag,
  Trash2,
  Minus,
  Plus,
  Wheat,
  SlidersHorizontal,
} from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { useAuth } from '../context/AuthContext';
import {
  staggerContainerVariants,
  staggerItemVariants,
  getAccessibleVariants,
} from '../utils/motionPresets';
import styles from './CartPage.module.css';

export function CartPage({
  cart = [],
  totalCount = 0,
  totalAmount = 0,
  onUpdateQuantity,
  onRemoveItem,
  onEditCustomization,
  onOpenCart,
  onNavigate,
}) {
  const { isAuthenticated } = useAuth();
  const shouldReduceMotion = useReducedMotion();

  const handleContinueCheckout = () => {
    if (!isAuthenticated) {
      onNavigate && onNavigate('/login');
      return;
    }
    onNavigate && onNavigate('/checkout');
  };

  const listMotion = getAccessibleVariants(
    staggerContainerVariants,
    shouldReduceMotion
  );
  const itemMotion = getAccessibleVariants(
    staggerItemVariants,
    shouldReduceMotion
  );

  return (
    <div className={styles.page}>
      <Navbar
        cartCount={totalCount}
        onOpenCart={onOpenCart}
        onNavigate={onNavigate}
      />

      <main id="main-content" tabIndex={-1} className={styles.main}>
        <div className={styles.container}>
          {/* Encabezado de página */}
          <div className={styles.header}>
            <div className={styles.headerText}>
              <span className={styles.eyebrow}>
                PARA COMPARTIR. PARA DISFRUTAR.
              </span>
              <h1 className={styles.title}>Tu carrito</h1>
              <p className={styles.subtitle}>
                {totalCount}{' '}
                {totalCount === 1 ? 'pieza elegida' : 'piezas elegidas'} con
                cariño. Revisa tu selección antes de continuar.
              </p>
            </div>
            <button
              type="button"
              className={styles.continueBtn}
              id="continue-shopping-btn"
              onClick={() => onNavigate && onNavigate('/')}
            >
              <span>Seguir comprando</span>
              <ArrowUpRight size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>

          {/* Grid de productos y resumen */}
          <div className={styles.layoutGrid}>
            {/* Columna Izquierda: Lista de productos */}
            <section
              className={styles.itemsSection}
              aria-label="Lista de productos en el carrito"
            >
              <div className={styles.tableHeader}>
                <span>PRODUCTO</span>
                <span className={styles.colQuantity}>CANTIDAD</span>
                <span className={styles.colAmount}>IMPORTE</span>
              </div>

              {cart.length === 0 ? (
                <div className={styles.emptyBox}>
                  <div className={styles.emptyIconWrap}>
                    <ShoppingBag size={28} strokeWidth={1.5} aria-hidden="true" />
                  </div>
                  <p className={styles.emptyText}>Tu carrito está vacío.</p>
                  <button
                    type="button"
                    className={styles.primaryBtn}
                    onClick={() => onNavigate && onNavigate('/')}
                  >
                    Explorar catálogo
                  </button>
                </div>
              ) : (
                <motion.div
                  className={styles.itemsList}
                  id="cart-page-items-list"
                  variants={listMotion}
                  initial="hidden"
                  animate="visible"
                >
                  {cart.map((item) => {
                    const itemId = item.cartItemId || item.producto_id;
                    const itemTotal = (
                      Number(item.precio_unitario ?? 0) * item.quantity
                    ).toFixed(2);
                    const hasCustomization = Boolean(
                      item.sabor || item.topping || item.relleno || item.notas
                    );

                    const saborText =
                      item.sabor?.opcion ||
                      item.sabor?.sabor ||
                      (typeof item.sabor === 'string' ? item.sabor : null);
                    const toppingText =
                      item.topping?.opcion ||
                      item.topping?.topping ||
                      (typeof item.topping === 'string' ? item.topping : null);
                    const rellenoText =
                      item.relleno?.opcion ||
                      item.relleno?.relleno ||
                      (typeof item.relleno === 'string' ? item.relleno : null);

                    const categoryText =
                      item.categoria === 'SALADO' ? 'Pan salado' : 'Pan dulce';

                    return (
                      <motion.article
                        key={itemId}
                        className={styles.itemCard}
                        data-cart-item-id={itemId}
                        variants={itemMotion}
                      >
                        <div className={styles.itemMainRow}>
                          <img
                            src={item.imagen_url || '/images/placeholder.svg'}
                            alt={item.nombre}
                            className={styles.thumb}
                            onError={(e) => {
                              e.currentTarget.onerror = null;
                              e.currentTarget.src = '/images/placeholder.svg';
                            }}
                          />

                          <div className={styles.panInfo}>
                            <h2 className={styles.panName}>{item.nombre}</h2>
                            <span className={styles.panMeta}>
                              {categoryText} · $
                              {Number(item.precio_unitario ?? 0).toFixed(2)} /
                              pieza
                            </span>
                            <button
                              type="button"
                              className={styles.removeBtn}
                              onClick={() => onRemoveItem && onRemoveItem(itemId)}
                            >
                              <Trash2
                                size={13}
                                strokeWidth={1.85}
                                aria-hidden="true"
                              />
                              <span>Quitar producto</span>
                            </button>
                          </div>

                          <div className={styles.qtyPill}>
                            <button
                              type="button"
                              className={styles.qtyBtn}
                              onClick={() =>
                                onUpdateQuantity && onUpdateQuantity(itemId, -1)
                              }
                              aria-label="Disminuir cantidad"
                            >
                              <Minus size={14} strokeWidth={2} aria-hidden="true" />
                            </button>
                            <span className={styles.qtyNumber}>
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              className={styles.qtyBtn}
                              onClick={() =>
                                onUpdateQuantity && onUpdateQuantity(itemId, 1)
                              }
                              aria-label="Aumentar cantidad"
                            >
                              <Plus size={14} strokeWidth={2} aria-hidden="true" />
                            </button>
                          </div>

                          <div className={styles.subtotal}>${itemTotal}</div>
                        </div>

                        {hasCustomization && (
                          <div className={styles.customizationBox}>
                            <div className={styles.customizationHead}>
                              <span className={styles.customTitle}>
                                PERSONALIZACIÓN
                              </span>
                              {onEditCustomization && (
                                <button
                                  type="button"
                                  className={styles.editCustomBtn}
                                  onClick={() => onEditCustomization(item)}
                                >
                                  <SlidersHorizontal
                                    size={13}
                                    strokeWidth={2}
                                    aria-hidden="true"
                                  />
                                  <span>Editar personalización</span>
                                </button>
                              )}
                            </div>

                            <div className={styles.customList}>
                              {saborText && (
                                <div className={styles.customRow}>
                                  <span className={styles.customLabel}>
                                    Sabor
                                  </span>
                                  <span className={styles.customValue}>
                                    {saborText}
                                  </span>
                                </div>
                              )}
                              {toppingText && (
                                <div className={styles.customRow}>
                                  <span className={styles.customLabel}>
                                    Topping
                                  </span>
                                  <span className={styles.customValue}>
                                    {toppingText}
                                  </span>
                                </div>
                              )}
                              {rellenoText && (
                                <div className={styles.customRow}>
                                  <span className={styles.customLabel}>
                                    Relleno
                                  </span>
                                  <span className={styles.customValue}>
                                    {rellenoText}
                                  </span>
                                </div>
                              )}
                              {item.notas && (
                                <div className={styles.customNotes}>
                                  <span className={styles.customLabel}>
                                    Notas adicionales
                                  </span>
                                  <p className={styles.customNotesText}>
                                    {item.notas}
                                  </p>
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </motion.article>
                    );
                  })}
                </motion.div>
              )}

              <div className={styles.artisanNote}>
                <Wheat size={16} strokeWidth={1.85} aria-hidden="true" />
                <span>
                  Cada pieza se prepara de manera artesanal. La disponibilidad
                  se confirma al realizar tu pedido.
                </span>
              </div>
            </section>

            {/* Columna Derecha: Panel de Resumen del Pedido */}
            <aside className={styles.summaryPanel}>
              <h2 className={styles.summaryTitle}>Resumen del pedido</h2>

              <div className={styles.summaryRow}>
                <span className={styles.summaryLabel}>
                  Subtotal · {totalCount} piezas
                </span>
                <span className={styles.summaryValue}>
                  ${totalAmount.toFixed(2)}
                </span>
              </div>

              <div className={styles.summaryRow}>
                <span className={styles.summaryLabel}>
                  Recogida en panadería
                </span>
                <span className={`${styles.summaryValue} ${styles.valueFree}`}>
                  Sin costo
                </span>
              </div>

              <div className={styles.summaryDivider} />

              <div className={styles.summaryRow}>
                <span className={styles.totalLabel}>Total</span>
                <span className={styles.totalAmount}>
                  ${totalAmount.toFixed(2)}
                </span>
              </div>

              <p className={styles.disclaimer}>
                Importes en pesos mexicanos (MXN). Impuestos incluidos.
              </p>

              <button
                type="button"
                className={styles.continueOrderBtn}
                id="continue-order-btn"
                disabled={cart.length === 0}
                onClick={handleContinueCheckout}
              >
                <span>Continuar pedido</span>
                <ArrowUpRight size={16} strokeWidth={2} aria-hidden="true" />
              </button>

              <div className={styles.summaryHint}>
                <ShoppingBag
                  size={15}
                  strokeWidth={1.75}
                  style={{ flexShrink: 0, marginTop: 2 }}
                  aria-hidden="true"
                />
                <span>
                  En el siguiente paso acordarás la fecha de recogida antes de
                  confirmar.
                </span>
              </div>
            </aside>
          </div>

          {/* Cierre artesanal */}
          <div className={styles.closingBanner}>
            <div>
              <h3 className={styles.closingHeadline}>
                Un pequeño gusto. Un gran momento.
              </h3>
              <p className={styles.closingSubline}>
                Tu selección se conserva en tu cuenta mientras decides qué
                compartir.
              </p>
            </div>
            <span className={styles.closingTag}>Panadería artesanal</span>
          </div>
        </div>
      </main>

      <footer className={styles.footer}>
        <span className={styles.footerTitle}>De nuestras manos a tu mesa.</span>
        <span className={styles.footerCredits}>
          Las Glorias de Azomalli · MXN
        </span>
      </footer>
    </div>
  );
}
