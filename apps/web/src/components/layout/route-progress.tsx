'use client';

import { useIsFetching } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'motion/react';

/** Thin crimson bar at the top of the viewport while any query is in flight. */
export function RouteProgress() {
  const fetching = useIsFetching();
  return (
    <AnimatePresence>
      {fetching > 0 && (
        <motion.div
          key="bar"
          className="fixed inset-x-0 top-0 z-[70] h-[2px] origin-left"
          style={{
            background: 'linear-gradient(90deg, transparent, #c93a55 30%, #e0657c 60%, #d9824a)',
            boxShadow: '0 0 12px rgba(201,58,85,.8)',
          }}
          initial={{ scaleX: 0, opacity: 1 }}
          animate={{ scaleX: 0.85, transition: { duration: 2.5, ease: [0.16, 1, 0.3, 1] } }}
          exit={{ scaleX: 1, opacity: 0, transition: { duration: 0.35 } }}
        />
      )}
    </AnimatePresence>
  );
}
