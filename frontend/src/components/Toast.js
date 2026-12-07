import React from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Info,
  X,
} from 'lucide-react';
import {
  toastVariants,
  getAccessibleVariants,
} from '../utils/motionPresets';
import styles from './Toast.module.css';

const TOAST_META = {
  success: { Icon: CheckCircle2, className: styles.success },
  error: { Icon: AlertCircle, className: styles.error },
  warning: { Icon: AlertTriangle, className: styles.warning },
  info: { Icon: Info, className: styles.info },
};

export function Toast({ toasts = [], onRemove }) {
  const shouldReduceMotion = useReducedMotion();
  const variants = getAccessibleVariants(toastVariants, shouldReduceMotion);
  const items = Array.isArray(toasts) ? toasts : [];

  return (
    <div
      className={styles.container}
      id="toast-container"
      aria-live="polite"
      aria-atomic="false"
    >
      <AnimatePresence>
        {items.map((toast) => {
          const typeKey = toast.type || 'info';
          const meta = TOAST_META[typeKey] || TOAST_META.info;
          const IconComponent = meta.Icon;
          const role = typeKey === 'error' ? 'alert' : 'status';

          return (
            <motion.div
              key={toast.id}
              className={`${styles.item} ${meta.className}`}
              onClick={() => onRemove && onRemove(toast.id)}
              role={role}
              variants={variants}
              initial="hidden"
              animate="visible"
              exit="exit"
            >
              <IconComponent
                size={18}
                strokeWidth={1.85}
                className={styles.icon}
                aria-hidden="true"
              />
              <span className={styles.message}>{toast.message}</span>
              <button
                type="button"
                className={styles.dismissBtn}
                onClick={(e) => {
                  e.stopPropagation();
                  if (onRemove) onRemove(toast.id);
                }}
                aria-label="Cerrar notificación"
              >
                <X
                  size={15}
                  strokeWidth={2}
                  className={styles.dismissIcon}
                  aria-hidden="true"
                />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
