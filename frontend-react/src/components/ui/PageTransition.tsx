import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useLocation } from 'react-router-dom';
import useReducedMotion from '../../hooks/useReducedMotion';

const pageVariants = {
  initial: { opacity: 0, y: 20 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -10 },
};

const pageTransition = {
  type: 'tween' as const,
  ease: 'easeInOut',
  duration: 0.3,
};

interface PageTransitionProps {
  children: React.ReactNode;
}

export default function PageTransition({ children }: PageTransitionProps): JSX.Element {
  const location = useLocation();
  const shouldReduceMotion = useReducedMotion();

  // Scroll to top on route change
  useEffect(() => {
    window.scrollTo(0, 0);
    // Also scroll main content container if it exists
    const mainContent = document.getElementById('main-content');
    if (mainContent) {
      mainContent.scrollTop = 0;
    }
  }, [location.pathname]);

  const resolvedVariants = shouldReduceMotion
    ? {
        initial: { opacity: 1, y: 0 },
        animate: { opacity: 1, y: 0 },
        exit: { opacity: 1, y: 0 },
      }
    : pageVariants;

  const resolvedTransition = shouldReduceMotion
    ? { duration: 0 }
    : pageTransition;

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={location.pathname}
        variants={resolvedVariants}
        initial="initial"
        animate="animate"
        exit="exit"
        transition={resolvedTransition}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}
