import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowRight, ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { MACHINED_EASE, SectionHeader, TechBadge } from './IndustrialPrimitives';
import { PUMP_SERIES_CATALOG } from './PumpCatalogData';
import type { NavPage } from '../../types/datasheet';

interface PumpSlideshowProps {
  onInspect: (page: NavPage) => void;
}

const SLIDE_INTERVAL_MS = 5500;

export function PumpSlideshow({ onInspect }: PumpSlideshowProps) {
  const prefersReducedMotion = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isHovered, setIsHovered] = useState(false);

  const total = PUMP_SERIES_CATALOG.length;
  const activePump = PUMP_SERIES_CATALOG[activeIndex] ?? PUMP_SERIES_CATALOG[0];

  const goTo = (index: number) => {
    setActiveIndex(((index % total) + total) % total);
  };

  useEffect(() => {
    if (!isPlaying || isHovered || prefersReducedMotion) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % total);
    }, SLIDE_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [isPlaying, isHovered, prefersReducedMotion, total]);

  return (
    <section
      id="slideshow"
      aria-roledescription="carousel"
      aria-label="Industrial pump hardware showcase"
      className="relative overflow-hidden border-b border-white/10 bg-[#0E1114] py-14 text-[#F3F5F7] md:py-18 lg:py-20"
    >
      {/* Animated steel & amber background plates behind frosted glass */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          className="dsf-motion-plane-a absolute -left-24 top-10 h-[420px] w-[420px] rounded-full blur-3xl opacity-30"
          style={{
            background:
              'radial-gradient(circle, rgba(232, 93, 4, 0.30) 0%, transparent 70%)',
          }}
        />
        <div
          className="dsf-motion-plane-b absolute -right-24 bottom-0 h-[480px] w-[480px] rounded-full blur-3xl opacity-25"
          style={{
            background:
              'radial-gradient(circle, rgba(148, 163, 184, 0.25) 0%, transparent 70%)',
          }}
        />
      </div>

      <div className="relative z-10 mx-auto w-full max-w-[1360px] px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <SectionHeader
            index="01 / 06"
            eyebrow="Hardware Gallery & Duty Architectures"
            title="Industrial Pump Fleet"
            subtitle="Inspect five core rotating-equipment configurations engineered for continuous chemical, multistage, abrasive slurry, and submersible plant service."
            tone="dark"
          />

          {/* Carousel Controls */}
          <div className="flex items-center gap-2 self-start lg:self-end">
            <button
              type="button"
              onClick={() => setIsPlaying((v) => !v)}
              aria-label={isPlaying ? 'Pause slideshow' : 'Play slideshow'}
              className="dsf-glass-dark inline-flex h-10 items-center gap-2 rounded-[2px] px-3.5 font-mono text-[11px] uppercase tracking-[0.08em] text-[#F3F5F7] transition-colors hover:border-[#E85D04]"
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span>{isPlaying ? 'Auto' : 'Paused'}</span>
            </button>
            <button
              type="button"
              onClick={() => goTo(activeIndex - 1)}
              aria-label="Previous pump slide"
              className="dsf-glass-dark flex h-10 w-10 items-center justify-center rounded-[2px] text-[#F3F5F7] transition-colors hover:border-[#E85D04] hover:text-[#E85D04]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => goTo(activeIndex + 1)}
              aria-label="Next pump slide"
              className="dsf-glass-dark flex h-10 w-10 items-center justify-center rounded-[2px] text-[#F3F5F7] transition-colors hover:border-[#E85D04] hover:text-[#E85D04]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Main Slideshow Stage */}
        <div
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
          className="relative mt-6 overflow-hidden border border-white/15 bg-[#171C21]"
        >
          <div className="grid lg:grid-cols-12">
            {/* Image Frame (7/12) */}
            <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#0E1114] lg:col-span-7 lg:aspect-auto lg:min-h-[380px]">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activePump.id}
                  initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, scale: 1.04 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.99 }}
                  transition={{ duration: 0.35, ease: MACHINED_EASE }}
                  className="absolute inset-0"
                >
                  <img
                    src={activePump.image}
                    alt={activePump.imageAlt}
                    className="h-full w-full object-cover"
                  />
                  {/* Subtle edge vignette for crisp HUD legibility */}
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-[#0E1114]/85 via-transparent to-[#0E1114]/35"
                  />
                </motion.div>
              </AnimatePresence>

              {/* Top-left Frosted Glass Spec Tag */}
              <div className="dsf-glass-dark absolute left-4 top-4 z-10 flex items-center gap-2.5 rounded-[2px] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-[#F3F5F7] sm:left-6 sm:top-6">
                <span className="h-1.5 w-1.5 bg-[#E85D04]" aria-hidden="true" />
                <span>
                  {activePump.index} / 0{total} · {activePump.category}
                </span>
              </div>

              {/* Bottom-left Quick Metallurgy Badge */}
              <div className="dsf-glass-dark absolute bottom-4 left-4 z-10 hidden rounded-[2px] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-[#9AA4B0] sm:bottom-6 sm:left-6 sm:block">
                WETTED METALLURGY: <strong className="text-[#F3F5F7]">{activePump.metallurgy}</strong>
              </div>
            </div>

            {/* Frosted Glass Specification Panel (5/12) */}
            <div className="dsf-glass-dark flex flex-col justify-between border-t border-white/15 p-6 sm:p-8 lg:col-span-5 lg:border-l lg:border-t-0">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-4">
                  <span className="font-mono text-xs font-semibold uppercase tracking-[0.12em] text-[#E85D04] tabular-nums">
                    {activePump.code}
                  </span>
                  <TechBadge variant="dark">{activePump.standard}</TechBadge>
                </div>

                <AnimatePresence mode="wait">
                  <motion.div
                    key={`${activePump.id}-copy`}
                    initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                    transition={{ duration: 0.2, ease: MACHINED_EASE }}
                  >
                    <h3 className="mt-6 font-display text-3xl font-bold uppercase leading-[1.06] tracking-[-0.02em] text-[#F3F5F7]">
                      {activePump.name}
                    </h3>
                    <p className="mt-3 text-sm leading-[1.6] text-[#9AA4B0]">
                      {activePump.summary}
                    </p>

                    <div className="mt-6 grid grid-cols-2 border border-white/10 bg-[#0E1114]/65">
                      {[
                        ['MAX FLOW', activePump.maxFlow],
                        ['TOTAL HEAD', activePump.maxHead],
                        ['NPSHr @ BEP', activePump.npshr],
                        ['BEP EFF.', activePump.efficiencyBep],
                      ].map(([label, value], idx) => (
                        <div
                          key={label}
                          className={`p-3.5 ${
                            idx % 2 === 1 ? 'border-l border-white/10' : ''
                          } ${idx >= 2 ? 'border-t border-white/10' : ''}`}
                        >
                          <div className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#9AA4B0]">
                            {label}
                          </div>
                          <div
                            className={`mt-1 font-mono text-sm font-semibold tabular-nums ${
                              label === 'BEP EFF.' ? 'text-[#E85D04]' : 'text-[#F3F5F7]'
                            }`}
                          >
                            {value}
                          </div>
                        </div>
                      ))}
                    </div>
                  </motion.div>
                </AnimatePresence>
              </div>

              <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5">
                <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#9AA4B0]">
                  TEMP: {activePump.tempRange}
                </span>
                <button
                  type="button"
                  onClick={() => onInspect(activePump.targetPage)}
                  className="group inline-flex items-center gap-2 rounded-[2px] border border-[#E85D04] bg-[#E85D04] px-4 py-2.5 font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-white transition-colors hover:bg-[#CC5002]"
                >
                  <span>Inspect Datasheet</span>
                  <ArrowRight
                    className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-1"
                    aria-hidden="true"
                  />
                </button>
              </div>
            </div>
          </div>

          {/* Live Auto-Advance Progress Line */}
          <div className="h-[2px] w-full bg-white/10">
            <motion.div
              key={`${activeIndex}-${isPlaying && !isHovered}`}
              initial={{ scaleX: 0 }}
              animate={{ scaleX: isPlaying && !isHovered && !prefersReducedMotion ? 1 : 0 }}
              transition={{
                duration: isPlaying && !isHovered ? SLIDE_INTERVAL_MS / 1000 : 0.2,
                ease: 'linear',
              }}
              style={{ transformOrigin: 'left center' }}
              className="h-full w-full bg-[#E85D04]"
            />
          </div>
        </div>

        {/* 5-Thumbnail Selector Strip */}
        <div
          role="tablist"
          aria-label="Select pump slide"
          className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5"
        >
          {PUMP_SERIES_CATALOG.map((pump, idx) => {
            const active = idx === activeIndex;
            return (
              <button
                key={pump.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => goTo(idx)}
                className={`dsf-glass-sheen group flex items-center gap-3 border p-2.5 text-left transition-colors duration-200 ${
                  active
                    ? 'border-[#E85D04] bg-[#171C21]'
                    : 'border-white/10 bg-[#171C21]/55 hover:border-white/30'
                }`}
              >
                <div className="h-11 w-16 shrink-0 overflow-hidden border border-white/10 bg-[#0E1114]">
                  <img
                    src={pump.image}
                    alt=""
                    aria-hidden="true"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                </div>
                <div className="min-w-0">
                  <div
                    className={`font-mono text-[10px] font-semibold tabular-nums ${
                      active ? 'text-[#E85D04]' : 'text-[#9AA4B0]'
                    }`}
                  >
                    {pump.index} // {pump.standard.split(' ')[0]}
                  </div>
                  <div className="mt-0.5 truncate font-mono text-[11px] font-medium text-[#F3F5F7]">
                    {pump.category}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
