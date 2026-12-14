import React, { useEffect, useState } from 'react';
import { useMotionValue, useReducedMotion, useSpring } from 'motion/react';

interface RollingNumberProps {
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  className?: string;
}

/**
 * Odometer-style spring counter powered by motion/react.
 * Respects prefers-reduced-motion via useReducedMotion().
 */
export const RollingNumber: React.FC<RollingNumberProps> = ({
  value,
  decimals = 0,
  prefix = '',
  suffix = '',
  className = '',
}) => {
  const prefersReduced = useReducedMotion();
  const motionVal = useMotionValue(value);
  const spring = useSpring(motionVal, {
    stiffness: 120,
    damping: 24,
    mass: 0.7,
  });

  const [displayValue, setDisplayValue] = useState<number>(value);

  useEffect(() => {
    if (prefersReduced) {
      setDisplayValue(value);
      return;
    }
    motionVal.set(value);
  }, [value, prefersReduced, motionVal]);

  useEffect(() => {
    if (prefersReduced) return;
    const unsubscribe = spring.on('change', (latest) => {
      setDisplayValue(latest);
    });
    return () => unsubscribe();
  }, [spring, prefersReduced]);

  const formatted =
    decimals > 0
      ? displayValue.toFixed(decimals)
      : Math.round(displayValue).toLocaleString();

  return (
    <span className={`font-mono-num ${className}`}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
};
