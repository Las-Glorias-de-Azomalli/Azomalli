import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  pageTransitionVariants,
  getAccessibleVariants,
} from '../utils/motionPresets';

/**
 * Wrapper reutilizable para animar cambios de vista en el enrutamiento propio.
 * Respeta automáticamente prefers-reduced-motion y conserva cualquier prop
 * adicional (className, role, data-testid, aria-*, etc.).
 */
export function PageTransition({ children, className, style, ...rest }) {
  const shouldReduceMotion = useReducedMotion();
  const variants = getAccessibleVariants(
    pageTransitionVariants,
    shouldReduceMotion
  );

  return (
    <motion.div
      variants={variants}
      initial="initial"
      animate="animate"
      exit="exit"
      className={className}
      style={style}
      {...rest}
    >
      {children}
    </motion.div>
  );
}

export default PageTransition;
