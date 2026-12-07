/**
 * Presets reutilizables de Motion Design para Framer Motion.
 * Basados en las reglas de DESIGN_SYSTEM.md:
 * - Curva orgánica: [0.22, 1, 0.36, 1]
 * - Resorte suave: { type: 'spring', stiffness: 260, damping: 24 }
 * - Solo propiedades GPU (transform y opacity) + soporte para reduced motion.
 */

export const MOTION_EASE = [0.22, 1, 0.36, 1];

export const MOTION_DURATIONS = {
  fast: 0.15,
  normal: 0.24,
  slow: 0.34,
  page: 0.28,
};

export const MOTION_SPRING = {
  type: 'spring',
  stiffness: 260,
  damping: 24,
  mass: 1,
};

export const MOTION_SPRING_SNAPPY = {
  type: 'spring',
  stiffness: 360,
  damping: 28,
  mass: 0.9,
};

/** Transición de vistas para el enrutamiento propio (AppRouter). */
export const pageTransitionVariants = {
  initial: {
    opacity: 0,
    y: 12,
  },
  animate: {
    opacity: 1,
    y: 0,
    transition: {
      duration: MOTION_DURATIONS.page,
      ease: MOTION_EASE,
    },
  },
  exit: {
    opacity: 0,
    y: -8,
    transition: {
      duration: MOTION_DURATIONS.fast,
      ease: MOTION_EASE,
    },
  },
};

/** Variante segura cuando el usuario activa prefers-reduced-motion. */
export const reducedMotionVariants = {
  initial: { opacity: 0 },
  animate: {
    opacity: 1,
    transition: { duration: 0.01 },
  },
  exit: {
    opacity: 0,
    transition: { duration: 0.01 },
  },
};

/** Entrada sutil desde abajo para encabezados o bloques individuales. */
export const fadeInUpVariants = {
  hidden: {
    opacity: 0,
    y: 14,
  },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: MOTION_DURATIONS.normal,
      ease: MOTION_EASE,
    },
  },
};

/** Contenedor escalonado (stagger) para grids de catálogo y listas. */
export const createStaggerContainer = (staggerDelay = 0.045, delayChildren = 0.03) => ({
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: staggerDelay,
      delayChildren,
    },
  },
});

export const staggerContainerVariants = createStaggerContainer();

/** Ítem hijo dentro de un contenedor stagger. */
export const staggerItemVariants = {
  hidden: {
    opacity: 0,
    y: 14,
  },
  visible: {
    opacity: 1,
    y: 0,
    transition: MOTION_SPRING,
  },
};

/** Micro-interacción para tarjetas clicables. */
export const cardHoverMotion = {
  whileHover: {
    y: -3,
    transition: { duration: MOTION_DURATIONS.fast, ease: MOTION_EASE },
  },
  whileTap: {
    scale: 0.99,
    transition: { duration: 0.1, ease: MOTION_EASE },
  },
};

/** Micro-interacción para botones y chips. */
export const buttonTapMotion = {
  whileHover: {
    y: -1,
    transition: { duration: MOTION_DURATIONS.fast, ease: MOTION_EASE },
  },
  whileTap: {
    scale: 0.97,
    transition: { duration: 0.08, ease: MOTION_EASE },
  },
};

/** Backdrop de modales y drawers con AnimatePresence. */
export const modalOverlayVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { duration: MOTION_DURATIONS.fast, ease: MOTION_EASE },
  },
  exit: {
    opacity: 0,
    transition: { duration: MOTION_DURATIONS.fast, ease: MOTION_EASE },
  },
};

/** Panel de modal centrado con entrada/salida orgánica. */
export const modalContentVariants = {
  hidden: {
    opacity: 0,
    scale: 0.96,
    y: 10,
  },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: MOTION_SPRING,
  },
  exit: {
    opacity: 0,
    scale: 0.97,
    y: 8,
    transition: { duration: MOTION_DURATIONS.fast, ease: MOTION_EASE },
  },
};

/** Panel lateral deslizante desde la derecha (CartDrawer / menú móvil). */
export const drawerRightVariants = {
  hidden: {
    x: '100%',
    opacity: 0.6,
  },
  visible: {
    x: 0,
    opacity: 1,
    transition: MOTION_SPRING,
  },
  exit: {
    x: '100%',
    opacity: 0.6,
    transition: { duration: MOTION_DURATIONS.normal, ease: MOTION_EASE },
  },
};

/** Notificaciones Toast con AnimatePresence. */
export const toastVariants = {
  hidden: {
    opacity: 0,
    y: 16,
    scale: 0.96,
  },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: MOTION_SPRING_SNAPPY,
  },
  exit: {
    opacity: 0,
    y: 10,
    scale: 0.96,
    transition: { duration: MOTION_DURATIONS.fast, ease: MOTION_EASE },
  },
};

/**
 * Devuelve variantes sin desplazamiento cuando el usuario prefiere
 * movimiento reducido (useReducedMotion() === true).
 */
export const getAccessibleVariants = (variants, shouldReduceMotion) => {
  if (!shouldReduceMotion) {
    return variants;
  }
  return reducedMotionVariants;
};
