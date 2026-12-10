import { motion } from 'motion/react';
import { ArrowRight, CheckCircle2, Clock, GitBranch, RefreshCw, Upload } from 'lucide-react';
import { useAppState } from '../hooks/useAppState';
import { StatusBadge } from '../components/StatusBadge';

const COLUMN_TITLES = [
  '1. Source PDS',
  '2. Rules',
  '3. MDS Fields',
  '4. Approval Gate',
  '5. Vendor Matrix',
  '6. Clarifications',
];

export function RevisionsPage() {
  const {
    revBApplied,
    applyRevB,
    rippleReport,
    staleClaimIds,
    rerunStaleItemsOnly,
    setActivePage,
    addToast,
  } = useAppState();

  const handleApplyRevB = async () => {
    try {
      await applyRevB();
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Could not apply PDS Rev B.');
    }
  };

  const handleRerunStale = async () => {
    try {
      await rerunStaleItemsOnly();
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Could not re-run stale items.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h2 className="font-serif-editorial text-4xl sm:text-5xl text-[var(--text)]">
            Revision <em>ripple.</em>
          </h2>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            What am I looking at? Upload a new Process Data Sheet revision to trace exactly which rules, approvals, and vendor checks become Stale without redoing unaffected work.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => void handleApplyRevB()}
            className="dsf-btn-primary inline-flex items-center gap-1.5 rounded-[2px] px-5 py-2 text-xs"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>{revBApplied ? 'Re-trigger PDS Rev B' : 'Upload PDS Rev B (110 → 125 °C)'}</span>
          </button>

          {staleClaimIds.size > 0 && (
            <button
              type="button"
              onClick={() => void handleRerunStale()}
              className="inline-flex items-center gap-1.5 rounded-[2px] border px-4 py-2 text-xs font-semibold transition-opacity hover:opacity-90"
              style={{
                color: 'var(--status-stale)',
                backgroundColor: 'var(--status-stale-bg)',
                borderColor: 'var(--status-stale-border)',
              }}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Re-run stale items only</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setActivePage('review')}
            className="dsf-btn-secondary inline-flex items-center gap-1.5 rounded-[2px] px-4 py-2 text-xs font-medium"
          >
            <span>Next step: Review updated MDS</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {!rippleReport ? (
        <div className="dsf-surface-card p-10 text-center">
          <div
            className="mx-auto flex h-12 w-12 items-center justify-center rounded-[2px] border"
            style={{
              color: 'var(--status-stale)',
              backgroundColor: 'var(--status-stale-bg)',
              borderColor: 'var(--status-stale-border)',
            }}
          >
            <GitBranch className="h-6 w-6" />
          </div>
          <h3 className="mt-4 font-serif-editorial text-2xl text-[var(--text)]">
            PDS Rev A is currently active
          </h3>
          <p className="mt-1.5 mx-auto max-w-lg text-xs text-[var(--text-muted)] leading-relaxed">
            Click <strong className="text-[var(--text)]">Upload PDS Rev B (110 → 125 °C)</strong> to simulate a process revision where the upset regeneration temperature increases from 110 °C to 125 °C and watch the dependency cascade isolate only affected items.
          </p>
          <button
            type="button"
            onClick={() => void handleApplyRevB()}
            className="dsf-btn-primary mt-5 inline-flex items-center gap-2 rounded-[2px] px-5 py-2.5 text-xs"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Load PDS Rev B Demo</span>
          </button>
        </div>
      ) : (
        <>
          {/* Diff & Plain-English Impact Summary */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 dsf-surface-card p-5">
              <h3 className="text-sm font-semibold text-[var(--text)]">Revision Diff</h3>
              <div className="mt-3 overflow-hidden rounded-[2px] border border-[var(--border)]">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[var(--bg-elevated)] text-[var(--text-muted)]">
                    <tr>
                      <th className="py-2 px-3 font-semibold">Parameter</th>
                      <th className="py-2 px-3 font-semibold">Before</th>
                      <th className="py-2 px-3 font-semibold">After</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    <tr>
                      <td className="py-2.5 px-3 font-medium text-[var(--text)]">
                        {rippleReport.changedLabel}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[var(--text-muted)] line-through">
                        {rippleReport.beforeValue}
                      </td>
                      <td
                        className="py-2.5 px-3 font-mono font-semibold"
                        style={{ color: 'var(--status-stale)' }}
                      >
                        {rippleReport.afterValue}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2.5 px-3 text-[var(--text-muted)]">
                        Flow, Pressure, pH, Head, NPSHa
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[var(--text-muted)]">Unchanged</td>
                      <td
                        className="py-2.5 px-3 font-medium"
                        style={{ color: 'var(--status-compliant)' }}
                      >
                        Preserved
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            <div className="lg:col-span-7 dsf-surface-card p-5 flex flex-col justify-between">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[var(--text)]">
                    Impact Report Summary
                  </h3>
                  <div className="flex items-center gap-2">
                    <StatusBadge
                      status={staleClaimIds.size > 0 ? 'stale' : 'compliant'}
                      labelOverride={
                        staleClaimIds.size > 0
                          ? `${staleClaimIds.size} Stale Claims`
                          : 'Re-evaluated'
                      }
                      compact
                    />
                    <StatusBadge
                      status="compliant"
                      labelOverride={`${rippleReport.unaffectedCount} items unaffected`}
                      compact
                    />
                  </div>
                </div>
                <p className="mt-2.5 text-xs leading-relaxed text-[var(--text-muted)]">
                  {rippleReport.plainSummary}
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-[var(--border)] flex items-center justify-between text-xs">
                <span className="text-[var(--text-muted)]">
                  Status:{' '}
                  {staleClaimIds.size > 0
                    ? 'Stale nodes waiting selective re-run'
                    : 'Stale items re-evaluated cleanly'}
                </span>
                {staleClaimIds.size > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleRerunStale()}
                    className="font-medium hover:underline"
                    style={{ color: 'var(--status-stale)' }}
                  >
                    Re-run stale items only →
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Animated Left-to-Right Dependency Graph */}
          <section className="dsf-surface-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <h3 className="text-sm font-semibold text-[var(--text)]">
                Dependency Cascade Graph (Left → Right)
              </h3>
              <div className="flex items-center gap-3 text-xs">
                <span
                  className="inline-flex items-center gap-1"
                  style={{ color: 'var(--status-stale)' }}
                >
                  <Clock className="h-3.5 w-3.5" />
                  <span>Stale / Affected</span>
                </span>
                <span
                  className="inline-flex items-center gap-1"
                  style={{ color: 'var(--status-compliant)' }}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Unaffected</span>
                </span>
              </div>
            </div>

            <div className="overflow-x-auto pb-2">
              <div className="min-w-[880px] grid grid-cols-6 gap-3">
                {COLUMN_TITLES.map((title, colIdx) => {
                  const colNodes = rippleReport.nodes.filter((n) => n.column === colIdx);
                  return (
                    <div key={title} className="space-y-2.5">
                      <div className="rounded-lg bg-[var(--bg-elevated)] border border-[var(--border)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--text-muted)]">
                        {title}
                      </div>

                      {colNodes.map((node) => {
                        const isCurrentlyStale = node.stale && staleClaimIds.size > 0;
                        const wasResolved = node.stale && staleClaimIds.size === 0;
                        const styleObj = isCurrentlyStale
                          ? {
                              borderColor: 'var(--status-stale-border)',
                              backgroundColor: 'var(--status-stale-bg)',
                              color: 'var(--text)',
                            }
                          : wasResolved
                            ? {
                                borderColor: 'var(--accent)',
                                backgroundColor: 'var(--accent-soft)',
                                color: 'var(--text)',
                              }
                            : {
                                borderColor: 'var(--status-compliant-border)',
                                backgroundColor: 'var(--status-compliant-bg)',
                                color: 'var(--text)',
                              };

                        return (
                          <motion.div
                            key={node.id}
                            initial={{ opacity: 0.4, x: -8 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ duration: 0.28, delay: colIdx * 0.11 }}
                            style={styleObj}
                            className="rounded-[2px] border p-2.5 text-xs transition-colors"
                          >
                            <div className="flex items-start gap-1.5">
                              {isCurrentlyStale ? (
                                <Clock
                                  className="h-3.5 w-3.5 shrink-0 mt-0.5"
                                  style={{ color: 'var(--status-stale)' }}
                                />
                              ) : (
                                <CheckCircle2
                                  className="h-3.5 w-3.5 shrink-0 mt-0.5"
                                  style={{
                                    color: wasResolved
                                      ? 'var(--accent)'
                                      : 'var(--status-compliant)',
                                  }}
                                />
                              )}
                              <span className="font-medium leading-snug">{node.label}</span>
                            </div>
                            {node.reason && (
                              <div className="mt-1 text-[10px] text-[var(--text-muted)]">
                                {node.reason}
                              </div>
                            )}
                          </motion.div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
