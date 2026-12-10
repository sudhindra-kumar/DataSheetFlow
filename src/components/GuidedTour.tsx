import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, CheckCircle2, Compass, X } from 'lucide-react';
import { useAppState } from '../hooks/useAppState';
import { NavPage } from '../types/datasheet';

interface TourStepDef {
  title: string;
  body: string;
  targetPage: NavPage;
  highlightNote: string;
}

const TOUR_STEPS: TourStepDef[] = [
  {
    title: '1. Readiness & Flag Triage',
    body: 'Start on the Dashboard to see the readiness score ring, unresolved flags, and a live verification badge that checks every formula.',
    targetPage: 'dashboard',
    highlightNote: 'Dashboard · Readiness & Flag Triage Bar',
  },
  {
    title: '2. Dual-Reader Ingest & Normalization',
    body: 'DataSheetFlow converts mixed units (500 GPM to 113.56 m3/h) and withholds ambiguous values using calibrated abstention instead of guessing.',
    targetPage: 'ingest',
    highlightNote: 'Step 1 · Ingest & Normalize',
  },
  {
    title: '3. Visual Source Highlight & Approval Gate',
    body: 'Click any field in the draft MDS to highlight its exact source box on the PDS. Resolve conflicts and missing fields before locking approval.',
    targetPage: 'review',
    highlightNote: 'Step 2 · Review & Approve Workbench',
  },
  {
    title: '4. Revision Ripple Engine',
    body: 'Upload PDS Rev B to watch affected rules and vendor rows turn Stale in a dependency cascade while unaffected items stay safe.',
    targetPage: 'revisions',
    highlightNote: 'Revision Ripple Engine',
  },
  {
    title: '5. Vendor Evaluation & 10-Year Energy Cost',
    body: 'Compare vendors side by side, inspect hidden cover-letter exceptions, check H-Q pump curves, and compare purchase price plus 10-year lifetime energy cost.',
    targetPage: 'evaluate',
    highlightNote: 'Step 3 · Evaluate Vendors (TBE)',
  },
  {
    title: '6. Vendor Clarifications & Decision Trail',
    body: 'Draft vendor-specific clarification emails with engineer sign-off, export the complete TBE bundle, and review the append-only Decision Trail.',
    targetPage: 'export',
    highlightNote: 'Step 4 · Export & Clarify',
  },
];

export function GuidedTour() {
  const { tourOpen, tourStep, setTourOpen, setTourStep, setActivePage } = useAppState();
  if (!tourOpen) return null;

  const current = TOUR_STEPS[tourStep] ?? TOUR_STEPS[0];
  const isLast = tourStep === TOUR_STEPS.length - 1;

  const handleNext = () => {
    if (isLast) {
      setTourOpen(false);
      return;
    }
    const nextIdx = tourStep + 1;
    setTourStep(nextIdx);
    setActivePage(TOUR_STEPS[nextIdx].targetPage);
  };

  const handlePrev = () => {
    if (tourStep === 0) return;
    const prevIdx = tourStep - 1;
    setTourStep(prevIdx);
    setActivePage(TOUR_STEPS[prevIdx].targetPage);
  };

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-xs p-4"
        role="dialog"
        aria-modal="true"
        aria-label="Guided product tour"
      >
        <motion.div
          initial={{ opacity: 0, y: 14, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 10, scale: 0.98 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          className="dsf-surface-strong w-full max-w-lg p-6"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                <Compass className="h-5 w-5" />
              </span>
              <div>
                <p className="text-xs font-medium text-[var(--accent)]">
                  {current.highlightNote} · Step {tourStep + 1} of {TOUR_STEPS.length}
                </p>
                <h2 className="text-base font-semibold text-[var(--text)]">{current.title}</h2>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setTourOpen(false)}
              aria-label="Skip product tour"
              className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <p className="mt-4 text-sm leading-relaxed text-[var(--text-muted)]">{current.body}</p>

          <div className="mt-5 flex items-center gap-1.5">
            {TOUR_STEPS.map((s, idx) => (
              <button
                key={s.title}
                type="button"
                aria-label={`Jump to step ${idx + 1}`}
                onClick={() => {
                  setTourStep(idx);
                  setActivePage(s.targetPage);
                }}
                className="h-1.5 flex-1 rounded-full transition-colors"
                style={{
                  backgroundColor:
                    idx === tourStep
                      ? 'var(--accent)'
                      : idx < tourStep
                        ? 'var(--accent-soft)'
                        : 'var(--border)',
                }}
              />
            ))}
          </div>

          <div className="mt-6 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setTourOpen(false)}
              className="text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)]"
            >
              Skip tour
            </button>
            <div className="flex items-center gap-2">
              {tourStep > 0 && (
                <button
                  type="button"
                  onClick={handlePrev}
                  className="dsf-btn-secondary rounded-full px-4 py-2 text-xs font-medium"
                >
                  Back
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setActivePage(current.targetPage);
                  handleNext();
                }}
                className="dsf-btn-primary inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs"
              >
                {isLast ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Finish tour</span>
                  </>
                ) : (
                  <>
                    <span>Next stop</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </>
                )}
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
