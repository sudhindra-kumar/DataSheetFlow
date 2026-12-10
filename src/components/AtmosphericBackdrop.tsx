interface AtmosphericBackdropProps {
  variant?: 'hero' | 'app';
}

/**
 * Animated industrial drafting backdrop: crisp 1px grid + slow GPU-composited
 * steel & hydraulic-amber ambient plates + calibration scanline behind frosted glass.
 */
export function AtmosphericBackdrop({ variant = 'app' }: AtmosphericBackdropProps) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      {/* Drifting industrial steel & subtle safety-orange atmospheric plates */}
      <div
        className={`dsf-motion-plane-a absolute -left-32 -top-24 h-[520px] w-[520px] rounded-full blur-3xl ${
          variant === 'hero' ? 'opacity-30' : 'opacity-15 dark:opacity-25'
        }`}
        style={{
          background:
            'radial-gradient(circle, rgba(232, 93, 4, 0.24) 0%, rgba(232, 93, 4, 0.04) 55%, transparent 75%)',
        }}
      />
      <div
        className={`dsf-motion-plane-b absolute -bottom-32 -right-24 h-[600px] w-[600px] rounded-full blur-3xl ${
          variant === 'hero' ? 'opacity-35' : 'opacity-20 dark:opacity-30'
        }`}
        style={{
          background:
            'radial-gradient(circle, rgba(148, 163, 184, 0.22) 0%, rgba(74, 85, 98, 0.06) 55%, transparent 75%)',
        }}
      />

      {/* Fine 64px drafting coordinate grid */}
      <div
        className={`absolute inset-0 dsf-drafting-grid ${
          variant === 'hero' ? 'opacity-45' : 'opacity-30'
        }`}
      />

      {/* Precision horizontal calibration sweep */}
      <div
        className="dsf-motion-scanline absolute inset-x-0 top-0 h-px"
        style={{
          background:
            'linear-gradient(90deg, transparent 0%, rgba(232, 93, 4, 0.35) 50%, transparent 100%)',
        }}
      />
    </div>
  );
}
