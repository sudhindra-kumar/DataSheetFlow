interface AtmosphericBackdropProps {
  variant?: 'hero' | 'app';
}

export function AtmosphericBackdrop({ variant = 'app' }: AtmosphericBackdropProps) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      {/* Vertical light streaks fading upward behind hero / login cards (dark mode) */}
      {variant === 'hero' && (
        <div className="hidden dark:block absolute inset-x-0 bottom-0 h-[72vh] dsf-vertical-streaks opacity-90" />
      )}

      {/* Breathing bottom radial glow: intense lime in dark mode, restrained teal mist in light */}
      <div
        className={`absolute inset-x-0 bottom-0 dsf-glow-breathe ${
          variant === 'hero'
            ? 'h-[62vh] opacity-75 dark:opacity-100'
            : 'h-[42vh] opacity-35 dark:opacity-55'
        }`}
      />

      {/* Subtle 3% noise texture overlay */}
      <div className="hidden dark:block absolute inset-0 dsf-noise-overlay" />
    </div>
  );
}
