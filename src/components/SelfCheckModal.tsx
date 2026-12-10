import { CheckCircle2, X, XCircle } from 'lucide-react';
import { useAppState } from '../hooks/useAppState';

export function SelfCheckModal() {
  const { selfCheckOpen, setSelfCheckOpen, selfChecks } = useAppState();
  if (!selfCheckOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Deterministic Math and Rules Verification"
    >
      <div className="dsf-surface-strong w-full max-w-2xl p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-[var(--text)]">
              Deterministic Math &amp; Rules Self-Check
            </h2>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              All unit conversions, physics equations, material checks, 10-year energy costs, and weighted vendor scores run in deterministic TypeScript—never an AI model.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSelfCheckOpen(false)}
            aria-label="Close self-check report"
            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)]">
          {selfChecks.assertions.map((a) => (
            <div key={a.id} className="flex items-start justify-between gap-4 p-3.5 text-xs">
              <div className="flex items-start gap-2.5">
                {a.passed ? (
                  <CheckCircle2
                    className="mt-0.5 h-4 w-4 shrink-0"
                    style={{ color: 'var(--status-compliant)' }}
                  />
                ) : (
                  <XCircle
                    className="mt-0.5 h-4 w-4 shrink-0"
                    style={{ color: 'var(--status-deviating)' }}
                  />
                )}
                <div>
                  <div className="font-medium text-[var(--text)]">
                    <span className="font-mono text-[var(--text-muted)] mr-2">{a.id}</span>
                    {a.name}
                  </div>
                  <div className="mt-0.5 text-[var(--text-muted)]">
                    Expected: <span className="font-mono">{a.expected}</span>
                  </div>
                </div>
              </div>
              <div className="text-right font-mono text-[11px] text-[var(--text)]">
                {a.actual}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-5 flex items-center justify-between">
          <span
            className="text-xs font-medium"
            style={{ color: 'var(--status-compliant)' }}
          >
            {selfChecks.passedCount} / {selfChecks.totalCount} unit assertions passing
          </span>
          <button
            type="button"
            onClick={() => setSelfCheckOpen(false)}
            className="dsf-btn-primary rounded-full px-5 py-2 text-xs"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
