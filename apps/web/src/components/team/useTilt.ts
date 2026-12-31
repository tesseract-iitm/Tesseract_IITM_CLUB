import type { PointerEvent } from 'react';
import { useMotionTemplate, useMotionValue, useReducedMotion, useSpring, useTransform } from 'framer-motion';

const SPRING = { stiffness: 220, damping: 20, mass: 0.6 };

/** Pointer-following 3D tilt with a matching glare. Mouse only, so touch scrolling is unaffected. */
export function useTilt(maxDegrees = 10) {
  const reduceMotion = useReducedMotion();
  const x = useMotionValue(0.5);
  const y = useMotionValue(0.5);
  const active = useMotionValue(0);

  const rotateX = useSpring(useTransform(y, [0, 1], [maxDegrees, -maxDegrees]), SPRING);
  const rotateY = useSpring(useTransform(x, [0, 1], [-maxDegrees, maxDegrees]), SPRING);
  const glareX = useTransform(x, (v) => `${v * 100}%`);
  const glareY = useTransform(y, (v) => `${v * 100}%`);
  const glare = useMotionTemplate`radial-gradient(circle at ${glareX} ${glareY}, rgba(255,255,255,0.22), transparent 55%)`;
  const glareOpacity = useSpring(active, { stiffness: 200, damping: 30 });

  return {
    style: { rotateX, rotateY, transformPerspective: 800 },
    glareStyle: { background: glare, opacity: glareOpacity },
    handlers: {
      onPointerMove: (event: PointerEvent<HTMLElement>) => {
        if (reduceMotion || event.pointerType !== 'mouse') return;
        const box = event.currentTarget.getBoundingClientRect();
        x.set((event.clientX - box.left) / box.width);
        y.set((event.clientY - box.top) / box.height);
        active.set(1);
      },
      onPointerLeave: () => {
        x.set(0.5);
        y.set(0.5);
        active.set(0);
      },
    },
  };
}
