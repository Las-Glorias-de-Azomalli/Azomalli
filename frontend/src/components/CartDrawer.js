import React, { useState, useEffect } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { X, ShoppingBag, Minus, Plus, Trash2, ArrowRight } from 'lucide-react';
import {
  modalOverlayVariants,
  drawerRightVariants,
  getAccessibleVariants,
} from '../utils/motionPresets';
import styles from './CartDrawer.module.css';

export function CartDrawer({
  isOpen,
  onClose,
  items = [],
  onUpdateQuantity,
  onRemoveItem,
  totalAmount,
  onCheckout,
}) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const shouldReduceMotion = useReducedMotion();

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && onClose) {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const formattedTotal = new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
  }).format(totalAmount || 0);

  const totalPieces = items.reduce((sum, item) => sum + (item.quantity || 0), 0);

  const handleCheckoutClick = async () => {
    setIsSubmitting(true);
    try {
      await onCheckout();
    } finally {
      setIsSubmitting(false);
    }
  };

  const overlayMotion = getAccessibleVariants(
    modalOverlayVariants,
    shouldReduceMotion
  );
  const panelMotion = getAccessibleVariants(
    drawerRightVariants,
    shouldReduceMotion
  );

  return (
    <AnimatePresence>
      {isOpen && (
        <div className={styles.wrapper}>
          <motion.div
            key="cart-backdrop"
            className={styles.backdrop}
            id="cart-backdrop"
            onClick={onClose}
            variants={overlayMotion}
            initial="hidden"
            animate="visible"
            exit="exit"
          />

          <motion.aside
            key="cart-panel"
            className={styles.panel}
            aria-label="Carrito de compras"
            role="dialog"
            aria-modal="true"
            variants={panelMotion}
            initial="hidden"
            animate="visible"
            exit="exit"
          >
            <div className={styles.header}>
              <div className={styles.titleGroup}>
                <h3 className={styles.title}>Tu Cesta de Pan</h3>
                {totalPieces > 0 && (
                  <span className={styles.itemCount}>
                    {totalPieces} {totalPieces === 1 ? 'pieza' : 'piezas'}
                  </span>
                )}
              </div>
              <button
                type="button"
                className={styles.closeBtn}
                id="close-cart-btn"
                onClick={onClose}
                aria-label="Cerrar carrito"
              >
                <X size={18} strokeWidth={1.85} aria-hidden="true" />
              </button>
            </div>

            <div className={styles.body}>
              {items.length === 0 ? (
                <div className={styles.emptyState}>
                  <div className={styles.emptyIconWrap}>
                    <ShoppingBag size={28} strokeWidth={1.5} aria-hidden="true" />
                  </div>
                  <p className={styles.emptyTitle}>Tu carrito está vacío.</p>
                  <small className={styles.emptyHint}>
                    Elige un pan recién salido del horno en nuestro catálogo.
                  </small>
                </div>
              ) : (
                items.map((item) => {
                  const itemKey = item.cartItemId || item.producto_id;
                  const itemId = item.producto_id;
                  const itemName = item.nombre;
                  const itemPrice = Number(item.precio_unitario ?? 0);
                  const itemImage = item.imagen_url || '/images/placeholder.svg';

                  return (
                    <div key={itemKey} className={styles.item} data-id={itemId}>
                      <img
                        src={itemImage}
                        alt={itemName}
                        className={styles.itemImg}
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = '/images/placeholder.svg';
                        }}
                      />
                      <div className={styles.itemInfo}>
                        <div className={styles.itemTopRow}>
                          <h4 className={styles.itemName}>{itemName}</h4>
                          <span className={styles.itemPrice}>
                            ${(itemPrice * item.quantity).toFixed(2)} MXN
                          </span>
                        </div>
                        <div className={styles.itemControls}>
                          <div className={styles.stepper}>
                            <button
                              type="button"
                              className={styles.qtyBtn}
                              onClick={() => onUpdateQuantity(itemKey, -1)}
                              aria-label="Disminuir cantidad"
                            >
                              <Minus size={14} strokeWidth={2} aria-hidden="true" />
                            </button>
                            <span className={styles.qtyValue}>
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              className={styles.qtyBtn}
                              onClick={() => onUpdateQuantity(itemKey, 1)}
                              aria-label="Aumentar cantidad"
                            >
                              <Plus size={14} strokeWidth={2} aria-hidden="true" />
                            </button>
                          </div>
                          <button
                            type="button"
                            className={styles.removeBtn}
                            onClick={() => onRemoveItem(itemKey)}
                          >
                            <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />
                            <span>Quitar</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {items.length > 0 && (
              <div className={styles.footer}>
                <div className={styles.subtotalRow}>
                  <span>Subtotal estimado:</span>
                  <span className={styles.subtotalVal}>{formattedTotal}</span>
                </div>
                <button
                  type="button"
                  className={styles.checkoutBtn}
                  id="cart-checkout-btn"
                  disabled={isSubmitting}
                  onClick={handleCheckoutClick}
                >
                  <span>
                    {isSubmitting
                      ? 'Procesando encargo...'
                      : 'Proceder al pago de tu encargo'}
                  </span>
                  <ArrowRight size={16} strokeWidth={2} aria-hidden="true" />
                </button>
              </div>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
