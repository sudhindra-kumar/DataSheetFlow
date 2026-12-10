import React, { useEffect, useRef, useState } from 'react';
import {
  animate,
  motion,
  useInView,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from 'motion/react';

export const MACHINED_EASE = [0.22, 1, 0.36, 1] as const;

interface TechEyebrowProps {
  index?: string;
  label: string;
  tone?: 'light' | 'dark';
  className?: string;
}

export function TechEyebrow({
  index,
  label,
  tone = 'light',
  className = '',
}: TechEyebrowProps) {
  const mutedColor = tone === 'dark' ? 'text-[#9AA4B0]' : 'text-[#4A5562]';
  return (
    <div
      className={`inline-flex items-center gap-3 font-mono text-[11px] font-medium uppercase tracking-[0.14em] tabular-nums ${mutedColor} ${className}`}
    >
      <span className="inline-block h-1.5 w-1.5 bg-[#E85D04]" aria-hidden="true" />
      {index && <span className="text-[#E85D04]">{index}</span>}
      {index && <span aria-hidden="true" className="opacity-40">/</span>}
      <span>{label}</span>
    </div>
  );
}

interface SectionHeaderProps {
  index?: string;
  eyebrow: string;
  title: string;
  subtitle?: string;
  tone?: 'light' | 'dark';
  className?: string;
}

export function SectionHeader({
  index,
  eyebrow,
  title,
  subtitle,
  tone = 'light',
  className = '',
}: SectionHeaderProps) {
  const titleColor = tone === 'dark' ? 'text-[#F3F5F7]' : 'text-[#0F1419]';
  const bodyColor = tone === 'dark' ? 'text-[#9AA4B0]' : 'text-[#4A5562]';

  return (
    <div className={className}>
      <TechEyebrow index={index} label={eyebrow} tone={tone} />
      <h2
        className={`mt-4 font-display text-4xl font-bold uppercase tracking-[-0.025em] leading-[1.05] sm:text-5xl lg:text-[3.5rem] ${titleColor}`}
      >
        {title}
      </h2>
      {subtitle && (
        <p className={`mt-4 max-w-[65ch] text-base leading-[1.6] ${bodyColor}`}>
          {subtitle}
        </p>
      )}
    </div>
  );
}

interface SpecRowProps {
  label: string;
  value: string;
  unit?: string;
  tone?: 'light' | 'dark';
  accent?: boolean;
}

export function SpecRow({
  label,
  value,
  unit,
  tone = 'light',
  accent = false,
}: SpecRowProps) {
  const borderColor = tone === 'dark' ? 'border-white/10' : 'border-[#D6DBE0]';
  const labelColor = tone === 'dark' ? 'text-[#9AA4B0]' : 'text-[#4A5562]';
  const valueColor = accent
    ? 'text-[#E85D04]'
    : tone === 'dark'
      ? 'text-[#F3F5F7]'
      : 'text-[#0F1419]';

  return (
    <div
      className={`flex items-baseline justify-between gap-4 border-b py-2.5 last:border-b-0 ${borderColor}`}
    >
      <span className={`font-mono text-[11px] uppercase tracking-[0.08em] ${labelColor}`}>
        {label}
      </span>
      <span className={`font-mono text-xs font-semibold tabular-nums ${valueColor}`}>
        {value}
        {unit && <span className={`ml-1 font-normal ${labelColor}`}>{unit}</span>}
      </span>
    </div>
  );
}

interface TechBadgeProps {
  children: React.ReactNode;
  variant?: 'neutral' | 'accent' | 'dark';
  className?: string;
}

export function TechBadge({
  children,
  variant = 'neutral',
  className = '',
}: TechBadgeProps) {
  const styles =
    variant === 'accent'
      ? 'border-[#E85D04]/40 bg-[#E85D04]/10 text-[#E85D04]'
      : variant === 'dark'
        ? 'border-white/15 bg-[#171C21]/85 text-[#F3F5F7]'
        : 'border-[#D6DBE0] bg-[#FFFFFF]/90 text-[#0F1419]';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-[2px] border px-2.5 py-1 font-mono text-[11px] font-medium uppercase tracking-[0.08em] tabular-nums ${styles} ${className}`}
    >
      {children}
    </span>
  );
}

interface HairlineDividerProps {
  tone?: 'light' | 'dark';
  className?: string;
}

export function HairlineDivider({ tone = 'light', className = '' }: HairlineDividerProps) {
  const bg = tone === 'dark' ? 'bg-white/10' : 'bg-[#D6DBE0]';
  return (
    <motion.div
      aria-hidden="true"
      initial={{ scaleX: 0 }}
      whileInView={{ scaleX: 1 }}
      viewport={{ once: true, amount: 0.2 }}
      transition={{ duration: 0.65, ease: MACHINED_EASE }}
      style={{ transformOrigin: 'left center' }}
      className={`h-px w-full ${bg} ${className}`}
    />
  );
}

interface MaskedRevealProps {
  children: React.ReactNode;
  delay?: number;
  className?: string;
  immediate?: boolean;
}

export function MaskedReveal({
  children,
  delay = 0,
  className = '',
  immediate = false,
}: MaskedRevealProps) {
  const initial = { opacity: 0, y: 14, clipPath: 'inset(0% 0% 100% 0%)' };
  const target = { opacity: 1, y: 0, clipPath: 'inset(0% 0% 0% 0%)' };

  if (immediate) {
    return (
      <motion.div
        initial={initial}
        animate={target}
        transition={{ duration: 0.55, delay, ease: MACHINED_EASE }}
        className={className}
      >
        {children}
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={initial}
      whileInView={target}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.6, delay, ease: MACHINED_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

interface AnimatedCounterProps {
  to: number;
  decimals?: number;
  suffix?: string;
}

export function AnimatedCounter({ to, decimals = 0, suffix = '' }: AnimatedCounterProps) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const inView = useInView(ref, { once: true, amount: 0.4 });
  const prefersReducedMotion = useReducedMotion();
  const [display, setDisplay] = useState<string>(() =>
    to.toLocaleString('en-US', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    })
  );

  useEffect(() => {
    if (!inView || prefersReducedMotion) return;
    const controls = animate(0, to, {
      duration: 0.85,
      ease: MACHINED_EASE,
      onUpdate: (latest) => {
        setDisplay(
          latest.toLocaleString('en-US', {
            minimumFractionDigits: decimals,
            maximumFractionDigits: decimals,
          })
        );
      },
    });
    return () => controls.stop();
  }, [inView, to, decimals, prefersReducedMotion]);

  return (
    <span ref={ref} className="tabular-nums">
      {display}
      {suffix}
    </span>
  );
}

/**
 * Magnetic micro-physics wrapper using Framer Motion MotionValues outside React render cycles.
 * Only activates on fine pointers when reduced motion is off.
 */
export function MagneticAction({
  children,
  className = '',
  strength = 6,
}: {
  children: React.ReactNode;
  className?: string;
  strength?: number;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const x = useSpring(rawX, { stiffness: 220, damping: 24, mass: 0.4 });
  const y = useSpring(rawY, { stiffness: 220, damping: 24, mass: 0.4 });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (prefersReducedMotion) return;
    if (typeof window !== 'undefined' && !window.matchMedia('(pointer: fine)').matches) return;
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const relX = (e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2);
    const relY = (e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2);
    rawX.set(Math.max(-1, Math.min(1, relX)) * strength);
    rawY.set(Math.max(-1, Math.min(1, relY)) * strength);
  };

  const handleMouseLeave = () => {
    rawX.set(0);
    rawY.set(0);
  };

  return (
    <motion.div
      ref={ref}
      style={prefersReducedMotion ? undefined : { x, y }}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={`inline-block ${className}`}
    >
      {children}
    </motion.div>
  );
}

const STAGGER_PARENT_VARIANTS = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.075,
    },
  },
};

const STAGGER_CHILD_VARIANTS = {
  hidden: { opacity: 0, y: 16 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.5,
      ease: MACHINED_EASE,
    },
  },
};

export function StaggerGrid({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      variants={STAGGER_PARENT_VARIANTS}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 0.12 }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <motion.div variants={STAGGER_CHILD_VARIANTS} className={className}>
      {children}
    </motion.div>
  );
}
