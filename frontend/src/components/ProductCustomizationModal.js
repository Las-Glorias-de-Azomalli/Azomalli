import React, { useState, useEffect, useMemo } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { X, Minus, Plus, Lock, ArrowRight } from 'lucide-react';
import {
  modalOverlayVariants,
  modalContentVariants,
  getAccessibleVariants,
} from '../utils/motionPresets';
import styles from './ProductCustomizationModal.module.css';

/**
 * Normaliza las opciones provenientes de la columna JSONB de la BD
 * o provee opciones por defecto acordes al diseño.
 */
function extractOptions(rawField, defaultOptions = []) {
  if (!rawField) return defaultOptions;
  if (Array.isArray(rawField)) {
    return rawField.map((opt) =>
      typeof opt === 'string' ? { label: opt, extra: 0 } : opt
    );
  }
  if (typeof rawField === 'object') {
    if (Array.isArray(rawField.opciones)) {
      return rawField.opciones.map((opt) =>
        typeof opt === 'string' ? { label: opt, extra: 0 } : opt
      );
    }
    if (Array.isArray(rawField.options)) {
      return rawField.options.map((opt) =>
        typeof opt === 'string' ? { label: opt, extra: 0 } : opt
      );
    }
    const metaKeys = new Set([
      'unidad',
      'peso',
      'ingredientes',
      'alergenos',
      'distintivos',
    ]);
    const values = Object.entries(rawField)
      .filter(([k, val]) => !metaKeys.has(k) && typeof val === 'string')
      .map(([, val]) => val);
    if (values.length > 0) {
      return values.map((val) => ({ label: val, extra: 0 }));
    }
  }
  return defaultOptions;
}

export function ProductCustomizationModal({
  isOpen,
  onClose,
  product,
  initialCustomization = null,
  onSave,
}) {
  const shouldReduceMotion = useReducedMotion();

  const defaultSaborOptions = useMemo(
    () => [
      { label: 'Vainilla', extra: 0 },
      { label: 'Chocolate', extra: 0 },
      { label: 'Fresa', extra: 0 },
    ],
    []
  );

  const defaultToppingOptions = useMemo(
    () => [
      { label: 'Sin topping', extra: 0 },
      { label: 'Chispas', extra: 3 },
      { label: 'Nuez', extra: 6 },
      { label: 'Coco', extra: 4 },
    ],
    []
  );

  const defaultRellenoOptions = useMemo(
    () => [
      { label: 'Sin relleno', extra: 0 },
      { label: 'Crema pastelera', extra: 7 },
      { label: 'Chocolate', extra: 7 },
    ],
    []
  );

  const saborOptions = useMemo(
    () => extractOptions(product?.sabor, defaultSaborOptions),
    [product?.sabor, defaultSaborOptions]
  );

  const toppingOptions = useMemo(
    () => extractOptions(product?.topping, defaultToppingOptions),
    [product?.topping, defaultToppingOptions]
  );

  const rellenoOptions = useMemo(
    () => extractOptions(product?.relleno, defaultRellenoOptions),
    [product?.relleno, defaultRellenoOptions]
  );

  const [selectedSabor, setSelectedSabor] = useState('');
  const [selectedTopping, setSelectedTopping] = useState('');
  const [selectedRelleno, setSelectedRelleno] = useState('');
  const [notes, setNotes] = useState('');
  const [quantity, setQuantity] = useState(1);

  // Inicializar estado cuando se abre el modal o cambia el producto/personalización
  useEffect(() => {
    if (isOpen && product) {
      if (initialCustomization) {
        setSelectedSabor(
          initialCustomization.sabor?.opcion ||
            initialCustomization.sabor?.sabor ||
            (typeof initialCustomization.sabor === 'string'
              ? initialCustomization.sabor
              : '') ||
            saborOptions[0]?.label ||
            ''
        );
        setSelectedTopping(
          initialCustomization.topping?.opcion ||
            initialCustomization.topping?.topping ||
            (typeof initialCustomization.topping === 'string'
              ? initialCustomization.topping
              : '') ||
            toppingOptions[0]?.label ||
            ''
        );
        setSelectedRelleno(
          initialCustomization.relleno?.opcion ||
            initialCustomization.relleno?.relleno ||
            (typeof initialCustomization.relleno === 'string'
              ? initialCustomization.relleno
              : '') ||
            rellenoOptions[0]?.label ||
            ''
        );
        setNotes(initialCustomization.notas || '');
        setQuantity(initialCustomization.quantity || 1);
      } else {
        setSelectedSabor(saborOptions[0]?.label || '');
        setSelectedTopping(toppingOptions[0]?.label || '');
        setSelectedRelleno(rellenoOptions[0]?.label || '');
        setNotes('');
        setQuantity(1);
      }
    }
  }, [
    isOpen,
    product,
    initialCustomization,
    saborOptions,
    toppingOptions,
    rellenoOptions,
  ]);

  // Cerrar con tecla Escape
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

  const overlayMotion = getAccessibleVariants(
    modalOverlayVariants,
    shouldReduceMotion
  );
  const contentMotion = getAccessibleVariants(
    modalContentVariants,
    shouldReduceMotion
  );

  const isVisible = Boolean(isOpen && product);

  const basePrice = Number(product?.precio_unitario ?? 0);
  const toppingExtra =
    toppingOptions.find((t) => t.label === selectedTopping)?.extra || 0;
  const rellenoExtra =
    rellenoOptions.find((r) => r.label === selectedRelleno)?.extra || 0;
  const unitPrice = basePrice + toppingExtra + rellenoExtra;
  const subtotal = unitPrice * quantity;

  const handleDecrease = () => {
    if (quantity > 1) setQuantity(quantity - 1);
  };

  const handleIncrease = () => {
    setQuantity(quantity + 1);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (onSave && product) {
      onSave(product, {
        cartItemId: initialCustomization?.cartItemId,
        quantity,
        precio_unitario: unitPrice,
        sabor: selectedSabor
          ? { opcion: selectedSabor, sabor: selectedSabor }
          : null,
        topping: selectedTopping
          ? {
              opcion: selectedTopping,
              topping: selectedTopping,
              extra: toppingExtra,
            }
          : null,
        relleno: selectedRelleno
          ? {
              opcion: selectedRelleno,
              relleno: selectedRelleno,
              extra: rellenoExtra,
            }
          : null,
        notas: notes.trim() || null,
      });
    }
    onClose();
  };

  const isEditing = Boolean(initialCustomization?.cartItemId);
  const badgeLabel = product?.es_temporada
    ? 'DE TEMPORADA'
    : product?.categoria === 'DULCE'
    ? 'FAVORITO DE LA CASA'
    : 'PAN SALADO';

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          key="custom-modal-backdrop"
          className={styles.backdrop}
          id="custom-modal-backdrop"
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          variants={overlayMotion}
          initial="hidden"
          animate="visible"
          exit="exit"
        >
          <motion.div
            key="custom-modal-panel"
            className={styles.panel}
            id="customization-modal-panel"
            onClick={(e) => e.stopPropagation()}
            aria-labelledby="custom-modal-title"
            variants={contentMotion}
            initial="hidden"
            animate="visible"
            exit="exit"
          >
            {/* Cabecera del modal */}
            <div className={styles.header}>
              <div className={styles.headerTitles}>
                <span className={styles.eyebrow}>PERSONALIZA TU ANTOJO</span>
                <h2 className={styles.title} id="custom-modal-title">
                  Haz tus {product.nombre.toLowerCase()} a tu gusto.
                </h2>
              </div>
              <button
                type="button"
                className={styles.closeBtn}
                id="close-custom-modal-btn"
                onClick={onClose}
                aria-label="Cerrar personalización"
              >
                <X size={18} strokeWidth={1.85} aria-hidden="true" />
              </button>
            </div>

            {/* Contenido dividido en 2 columnas */}
            <form onSubmit={handleSubmit} className={styles.form}>
              <div className={styles.body}>
                {/* Columna Izquierda: Resumen del producto */}
                <div className={styles.summary}>
                  <div className={styles.imageWrap}>
                    <img
                      src={product.imagen_url || '/images/placeholder.svg'}
                      alt={product.nombre}
                      className={styles.productImg}
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src = '/images/placeholder.svg';
                      }}
                    />
                    <span className={styles.productBadge}>{badgeLabel}</span>
                  </div>

                  <div className={styles.productMeta}>
                    <div className={styles.namePriceRow}>
                      <h3 className={styles.productName}>{product.nombre}</h3>
                      <span className={styles.unitPrice}>
                        ${basePrice.toFixed(2)} c/u
                      </span>
                    </div>
                    <p className={styles.productDesc}>{product.descripcion}</p>
                  </div>
                </div>

                {/* Columna Derecha: Opciones de personalización */}
                <div className={styles.optionsColumn}>
                  {saborOptions.length > 0 && (
                    <div className={styles.optionGroup} data-group="sabor">
                      <span className={styles.groupLabel}>Sabor</span>
                      <div className={styles.pillList}>
                        {saborOptions.map((opt) => {
                          const isSelected = selectedSabor === opt.label;
                          return (
                            <button
                              key={opt.label}
                              type="button"
                              className={`${styles.pillBtn} ${isSelected ? styles.pillBtnActive : ''}`}
                              onClick={() => setSelectedSabor(opt.label)}
                              aria-pressed={isSelected}
                            >
                              <span
                                className={`${styles.radioDot} ${isSelected ? styles.radioDotActive : ''}`}
                              />
                              <span>{opt.label}</span>
                              {opt.extra > 0 && (
                                <span className={styles.pillExtra}>
                                  +${opt.extra}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {toppingOptions.length > 0 && (
                    <div className={styles.optionGroup} data-group="topping">
                      <span className={styles.groupLabel}>Topping</span>
                      <div className={styles.pillList}>
                        {toppingOptions.map((opt) => {
                          const isSelected = selectedTopping === opt.label;
                          return (
                            <button
                              key={opt.label}
                              type="button"
                              className={`${styles.pillBtn} ${isSelected ? styles.pillBtnActive : ''}`}
                              onClick={() => setSelectedTopping(opt.label)}
                              aria-pressed={isSelected}
                            >
                              <span
                                className={`${styles.radioDot} ${isSelected ? styles.radioDotActive : ''}`}
                              />
                              <span>{opt.label}</span>
                              {opt.extra > 0 && (
                                <span className={styles.pillExtra}>
                                  +${opt.extra}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {rellenoOptions.length > 0 && (
                    <div className={styles.optionGroup} data-group="relleno">
                      <span className={styles.groupLabel}>Relleno</span>
                      <div className={styles.pillList}>
                        {rellenoOptions.map((opt) => {
                          const isSelected = selectedRelleno === opt.label;
                          return (
                            <button
                              key={opt.label}
                              type="button"
                              className={`${styles.pillBtn} ${isSelected ? styles.pillBtnActive : ''}`}
                              onClick={() => setSelectedRelleno(opt.label)}
                              aria-pressed={isSelected}
                            >
                              <span
                                className={`${styles.radioDot} ${isSelected ? styles.radioDotActive : ''}`}
                              />
                              <span>{opt.label}</span>
                              {opt.extra > 0 && (
                                <span className={styles.pillExtra}>
                                  +${opt.extra}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Notas adicionales */}
                  <div className={styles.notesGroup}>
                    <label htmlFor="custom-notes-input" className={styles.groupLabel}>
                      Notas adicionales
                    </label>
                    <textarea
                      id="custom-notes-input"
                      className={styles.textarea}
                      placeholder="Agrega instrucciones para este producto (opcional)."
                      maxLength={1000}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      rows={3}
                    />
                    <div className={styles.notesMeta}>
                      <span>Opcional por producto</span>
                      <span>{notes.length} / 1000</span>
                    </div>
                  </div>

                  {/* Cantidad y subtotal */}
                  <div className={styles.qtySubtotalRow}>
                    <div className={styles.qtySelector}>
                      <span className={styles.qtyLabel}>Cantidad</span>
                      <div className={styles.qtyControls}>
                        <button
                          type="button"
                          className={styles.qtyBtn}
                          onClick={handleDecrease}
                          aria-label="Restar cantidad"
                          disabled={quantity <= 1}
                        >
                          <Minus size={14} strokeWidth={2} aria-hidden="true" />
                        </button>
                        <span className={styles.qtyValue} id="custom-qty-value">
                          {quantity}
                        </span>
                        <button
                          type="button"
                          className={styles.qtyBtn}
                          onClick={handleIncrease}
                          aria-label="Aumentar cantidad"
                        >
                          <Plus size={14} strokeWidth={2} aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    <div className={styles.subtotalBlock}>
                      <span className={styles.subtotalLabel}>Subtotal</span>
                      <span
                        className={styles.subtotalAmount}
                        id="custom-subtotal-amount"
                      >
                        ${subtotal.toFixed(2)} MXN
                      </span>
                      <span className={styles.subtotalBreakdown}>
                        {quantity} {quantity === 1 ? 'pieza' : 'piezas'} · $
                        {unitPrice.toFixed(2)} c/u
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Pie de acciones del modal */}
              <div className={styles.footer}>
                <div className={styles.securityNotice}>
                  <Lock size={15} strokeWidth={1.85} aria-hidden="true" />
                  <span>Podrás revisar tu pedido antes de pagar.</span>
                </div>

                <div className={styles.footerActions}>
                  <button
                    type="button"
                    className={styles.cancelBtn}
                    id="cancel-customization-btn"
                    onClick={onClose}
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className={styles.submitBtn}
                    id="submit-customization-btn"
                  >
                    <span>
                      {isEditing
                        ? 'Guardar cambios'
                        : `Agregar ${quantity} al carrito`}
                    </span>
                    <ArrowRight size={16} strokeWidth={2} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
