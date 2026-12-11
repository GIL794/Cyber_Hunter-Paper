/**
 * Shared Framer Motion animation presets.
 */

export const pageTransition = {
  initial: { opacity: 0, y: 20, filter: 'brightness(0.8)' },
  animate: { opacity: 1, y: 0, filter: 'brightness(1)' },
  exit: { opacity: 0, y: -10, filter: 'brightness(1.2)' },
  transition: { type: 'tween' as const, ease: 'easeInOut', duration: 0.3 },
};

export const fadeInUp = {
  initial: { opacity: 0, y: 30 },
  animate: { opacity: 1, y: 0 },
  transition: { type: 'tween' as const, ease: 'easeOut', duration: 0.4 },
};

export const staggerContainer = {
  animate: {
    transition: {
      staggerChildren: 0.1,
      delayChildren: 0.05,
    },
  },
};

export const staggerItem = {
  initial: { opacity: 0, y: 20 },
  animate: { opacity: 1, y: 0 },
  transition: { type: 'tween' as const, ease: 'easeOut', duration: 0.3 },
};

export const scalePop = {
  initial: { opacity: 0, scale: 0 },
  animate: { opacity: 1, scale: 1 },
  transition: { type: 'spring' as const, stiffness: 300, damping: 20 },
};

export const badgeReveal = {
  initial: { opacity: 0, scale: 0, rotate: -15 },
  animate: { opacity: 1, scale: 1, rotate: 0 },
  transition: { type: 'spring' as const, stiffness: 250, damping: 18 },
};

export const slideInRight = {
  initial: { x: '100%', opacity: 0 },
  animate: { x: 0, opacity: 1 },
  exit: { x: '100%', opacity: 0 },
  transition: { type: 'tween' as const, ease: 'easeInOut', duration: 0.3 },
};

export const slideInLeft = {
  initial: { x: '-100%', opacity: 0 },
  animate: { x: 0, opacity: 1 },
  exit: { x: '-100%', opacity: 0 },
  transition: { type: 'tween' as const, ease: 'easeInOut', duration: 0.3 },
};

export const modalEntry = {
  initial: { opacity: 0, scale: 0.95, y: 20 },
  animate: { opacity: 1, scale: 1, y: 0 },
  exit: { opacity: 0, scale: 0.95, y: 20 },
  transition: { type: 'tween' as const, ease: 'easeOut', duration: 0.25 },
};

export const levelUpEntry = {
  initial: { opacity: 0, scale: 0.5 },
  animate: { opacity: 1, scale: 1 },
  exit: { opacity: 0, scale: 1.1 },
  transition: { type: 'spring' as const, stiffness: 200, damping: 15 },
};

export const hoverLift = {
  whileHover: { y: -2, transition: { duration: 0.2 } },
};

export const hoverScale = {
  whileHover: { scale: 1.02, transition: { duration: 0.2 } },
  whileTap: { scale: 0.98 },
};

export const hoverGlow = {
  whileHover: {
    boxShadow: '0 0 15px rgba(0, 240, 255, 0.4), 0 0 30px rgba(0, 240, 255, 0.2)',
    transition: { duration: 0.3 },
  },
};
