import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FlaskConical,
  Loader2,
  Play,
  RefreshCw,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { useAppState } from '../hooks/useAppState';
import { StatusBadge } from '../components/StatusBadge';
import { WhyCitationLink } from '../components/WhyCitationLink';
import { CONSEQUENCE_TOOLTIP_NOTE } from '../../shared/consequences';
import type { PlantedTrapResult } from '../types/datasheet';

export function ProofLabPage() {
  const {
    activeProjectId,
    project,
    projectType,
    switchProjectType,
    latestScorecard,
    trapDefinitions,
    refreshScorecard,
    runScorecardTest,
    runPlantedTrapById,
  } = useAppState();

  const [runningScorecard, setRunningScorecard] = useState(false);
  const [selectedTrapId, setSelectedTrapId] = useState<string>('');
  const [runningTrapId, setRunningTrapId] = useState<string | null>(null);
  const [trapResult, setTrapResult] = useState<PlantedTrapResult | null>(null);
  const [trapError, setTrapError] = useState<string | null>(null);

  useEffect(() => {
    void refreshScorecard();
  }, [activeProjectId, refreshScorecard]);

  const handleRunScorecard = async () => {
    setRunningScorecard(true);
    try {
      await runScorecardTest();
    } finally {
      setRunningScorecard(false);
    }
  };

  const handleRunTrap = async (trapId: string) => {
    setSelectedTrapId(trapId);
    setRunningTrapId(trapId);
    setTrapError(null);
    try {
      const result = await runPlantedTrapById(trapId);
      setTrapResult(result);
    } catch (err) {
      setTrapError(err instanceof Error ? err.message : 'Failed to run trap test.');
    } finally {
      setRunningTrapId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-serif-editorial text-4xl sm:text-5xl text-[var(--text)]">
              Trust &amp; <em>proof.</em>
            </h2>
            <WhyCitationLink sourceIds={['D-10', 'S31', 'S32']} topic="Benchmarks & abstention" />
          </div>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            In-app Blind-Test Scorecard computed from live stored extractions (never placeholder numbers) and &ldquo;Plant a trap&rdquo; live verification running the real parser and physics code.
          </p>
        </div>

        {/* Rule-Pack Portability Switcher */}
        <div className="dsf-surface-card flex flex-wrap items-center gap-1.5 rounded-[2px] p-1.5">
          <span className="px-2.5 text-[11px] font-medium text-[var(--text-muted)]">
            Equipment Pack:
          </span>
          <button
            type="button"
            onClick={() => void switchProjectType('pump')}
            className={`rounded-[2px] px-3.5 py-1.5 text-xs font-medium transition-colors ${
              projectType === 'pump'
                ? 'bg-[var(--accent)] text-[var(--accent-contrast)] font-semibold'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            Centrifugal Pump ({project?.tag === 'P-102' ? 'P-102' : 'P-101A'})
          </button>
          <button
            type="button"
            onClick={() => void switchProjectType('heat_exchanger')}
            className={`rounded-[2px] px-3.5 py-1.5 text-xs font-medium transition-colors ${
              projectType === 'heat_exchanger'
                ? 'bg-[var(--accent)] text-[var(--accent-contrast)] font-semibold'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            Heat Exchanger (E-204)
          </button>
        </div>
      </div>

      {/* STEP 8A: In-App Blind-Test Scorecard */}
      <section className="dsf-surface-card p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <FlaskConical className="h-4 w-4 text-[var(--accent)]" />
              <h3 className="text-base font-semibold text-[var(--text)]">
                Blind-Test Scorecard
              </h3>
            </div>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Compares parsed claims for {project?.tag ?? 'P-101A'} against the stored answer key. Every metric is computed directly from the latest saved run.
            </p>
          </div>

          <button
            type="button"
            disabled={runningScorecard}
            onClick={() => void handleRunScorecard()}
            className="dsf-btn-primary inline-flex items-center gap-1.5 rounded-[2px] px-4 py-2 text-xs disabled:opacity-50"
          >
            {runningScorecard ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            <span>{latestScorecard ? 'Re-run test' : 'Run test'}</span>
          </button>
        </div>

        {!latestScorecard ? (
          <div className="rounded-[2px] border border-dashed border-[var(--border-strong)] bg-[var(--surface-subtle)] p-8 text-center space-y-3">
            <div className="text-sm font-semibold text-[var(--text)]">No run yet</div>
            <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto">
              No blind-test scorecard run has been saved for {project?.tag ?? 'this project'} yet. Click <strong>Run test</strong> to evaluate the live parsed fields against the answer key.
            </p>
            <button
              type="button"
              disabled={runningScorecard}
              onClick={() => void handleRunScorecard()}
              className="dsf-btn-primary inline-flex items-center gap-1.5 rounded-[2px] px-5 py-2 text-xs disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              <span>Run test</span>
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Run metadata */}
            <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--text-muted)] rounded-[2px] border border-[var(--border)] bg-[var(--surface-subtle)] px-4 py-2.5">
              <span>
                <strong className="text-[var(--text)]">Key author:</strong> {latestScorecard.keyAuthor}
              </span>
              <span>
                <strong className="text-[var(--text)]">Data tier:</strong> {latestScorecard.dataTier}
              </span>
              <span>
                <strong className="text-[var(--text)]">Run date:</strong>{' '}
                {new Date(latestScorecard.runDate).toLocaleString()}
              </span>
            </div>

            {/* Exact 4 Metrics */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-[2px] border border-[var(--border)] bg-[var(--surface-subtle)] p-4">
                <div className="text-xs font-medium text-[var(--text-muted)]">Answered fields</div>
                <div className="mt-1 font-serif-stat text-4xl tabular-nums text-[var(--text)]">
                  {latestScorecard.answeredFields}
                </div>
                <div className="mt-1 text-[11px] text-[var(--text-muted)]">
                  of {latestScorecard.totalFields} key fields
                </div>
              </div>

              <div className="rounded-[2px] border border-[var(--border)] bg-[var(--surface-subtle)] p-4">
                <div className="text-xs font-medium text-[var(--text-muted)]">Correct fields</div>
                <div
                  className="mt-1 font-serif-stat text-4xl tabular-nums"
                  style={{ color: 'var(--status-compliant)' }}
                >
                  {latestScorecard.correctFields}
                </div>
                <div className="mt-1 text-[11px] text-[var(--text-muted)]">
                  Matched answer key within tolerance
                </div>
              </div>

              <div className="rounded-[2px] border border-[var(--border)] bg-[var(--surface-subtle)] p-4">
                <div className="text-xs font-medium text-[var(--text-muted)]">
                  Left for the engineer
                </div>
                <div
                  className="mt-1 font-serif-stat text-4xl tabular-nums"
                  style={{ color: 'var(--status-unclear)' }}
                >
                  {latestScorecard.leftForEngineer}
                </div>
                <div className="mt-1 text-[11px] text-[var(--text-muted)]">
                  Flagged, conflicted, or blank
                </div>
              </div>

              <div className="rounded-[2px] border border-[var(--border)] bg-[var(--surface-subtle)] p-4">
                <div className="text-xs font-medium text-[var(--text-muted)]">
                  Silent wrong answers
                </div>
                <div
                  className="mt-1 font-serif-stat text-4xl tabular-nums"
                  style={{
                    color:
                      latestScorecard.silentWrongAnswers === 0
                        ? 'var(--status-compliant)'
                        : 'var(--status-deviating)',
                  }}
                >
                  {latestScorecard.silentWrongAnswers}
                </div>
                <div className="mt-1 text-[11px] text-[var(--text-muted)]">
                  Wrong values emitted without a flag
                </div>
              </div>
            </div>

            {/* Misses Table */}
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[var(--text)]">
                Misses &amp; Discrepancies ({latestScorecard.misses.length})
              </div>
              {latestScorecard.misses.length === 0 ? (
                <div
                  className="rounded-[2px] border p-3.5 text-xs flex items-center gap-2"
                  style={{
                    color: 'var(--status-compliant)',
                    backgroundColor: 'var(--status-compliant-bg)',
                    borderColor: 'var(--status-compliant-border)',
                  }}
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span className="text-[var(--text)]">
                    Zero misses in the latest blind-test run. Every unambiguous field matched and every planted ambiguity was left for the engineer.
                  </span>
                </div>
              ) : (
                <div className="overflow-x-auto rounded-[2px] border border-[var(--border)]">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-[var(--bg-elevated)] text-[var(--text-muted)]">
                      <tr>
                        <th className="py-2 px-3 font-semibold">Field</th>
                        <th className="py-2 px-3 font-semibold">Expected</th>
                        <th className="py-2 px-3 font-semibold">Observed</th>
                        <th className="py-2 px-3 font-semibold">Cause</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {latestScorecard.misses.map((miss) => (
                        <tr key={miss.id}>
                          <td className="py-2.5 px-3 font-semibold text-[var(--text)]">
                            {miss.label}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px] text-[var(--text)]">
                            {miss.expected}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px] text-[var(--status-deviating)]">
                            {miss.observed}
                          </td>
                          <td className="py-2.5 px-3 text-[var(--text-muted)]">{miss.cause}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* STEP 8B: Plant a Trap Selector (4 Real Pipeline Traps) */}
      <section className="dsf-surface-card p-5 space-y-4">
        <div>
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4" style={{ color: 'var(--amber-highlight)' }} />
            <h3 className="text-base font-semibold text-[var(--text)]">
              Plant a Trap (Live Parser &amp; Physics Check)
            </h3>
          </div>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Each trap runs the real parser or physics engine against a labelled modified copy (Tier B). Traps are selectable only when their automated verification passes.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {trapDefinitions.map((trap) => {
            const isRunning = runningTrapId === trap.id;
            const isSelected = selectedTrapId === trap.id;
            return (
              <button
                key={trap.id}
                type="button"
                disabled={!trap.verified || runningTrapId !== null}
                onClick={() => void handleRunTrap(trap.id)}
                className={`rounded-[2px] border p-4 text-left transition-colors space-y-1.5 ${
                  !trap.verified
                    ? 'opacity-50 cursor-not-allowed border-[var(--border)] bg-[var(--surface-subtle)]'
                    : isSelected
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border)] bg-[var(--surface-subtle)] hover:border-[var(--accent)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--text)]">{trap.title}</span>
                  {!trap.verified ? (
                    <span className="rounded-[2px] border border-[var(--border)] px-2 py-0.5 text-[10px] font-mono text-[var(--text-muted)]">
                      Not verified
                    </span>
                  ) : isRunning ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent)]" />
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-[2px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--accent)]">
                      <Play className="h-2.5 w-2.5" />
                      <span>Run trap</span>
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
                  {trap.description}
                </p>
              </button>
            );
          })}
        </div>

        {trapError && (
          <div
            role="alert"
            className="rounded-[2px] border px-4 py-3 text-xs"
            style={{
              color: 'var(--status-deviating)',
              backgroundColor: 'var(--status-deviating-bg)',
              borderColor: 'var(--status-deviating-border)',
            }}
          >
            {trapError}
          </div>
        )}

        {trapResult && (
          <div className="rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-4 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-semibold text-sm text-[var(--text)]">{trapResult.title}</div>
              <StatusBadge
                status={
                  trapResult.systemOutcome === 'missed'
                    ? 'deviating'
                    : trapResult.systemOutcome === 'left_empty'
                      ? 'missing'
                      : 'unclear'
                }
                labelOverride={
                  trapResult.systemOutcome === 'flagged'
                    ? 'System outcome: Flagged'
                    : trapResult.systemOutcome === 'left_empty'
                      ? 'System outcome: Left empty'
                      : 'System outcome: Missed'
                }
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="rounded-[2px] border border-[var(--border)] bg-[var(--surface-subtle)] p-3">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  What changed (Modified Copy)
                </div>
                <p className="mt-1 text-[var(--text)] leading-relaxed">
                  {trapResult.whatChanged}
                </p>
              </div>

              <div className="rounded-[2px] border border-[var(--border)] bg-[var(--surface-subtle)] p-3">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Real Pipeline Outcome
                </div>
                <div className="mt-1 flex items-start gap-1.5 text-[var(--text)] leading-relaxed">
                  {trapResult.systemOutcome === 'missed' ? (
                    <XCircle
                      className="h-4 w-4 shrink-0 mt-0.5"
                      style={{ color: 'var(--status-deviating)' }}
                    />
                  ) : (
                    <AlertTriangle
                      className="h-4 w-4 shrink-0 mt-0.5"
                      style={{ color: 'var(--status-unclear)' }}
                    />
                  )}
                  <span>{trapResult.outcomeSummary}</span>
                </div>
              </div>
            </div>

            <div
              title={CONSEQUENCE_TOOLTIP_NOTE}
              className="rounded-[2px] border px-3 py-2 text-xs"
              style={{
                backgroundColor: 'var(--status-unclear-bg)',
                borderColor: 'var(--status-unclear-border)',
              }}
            >
              <strong style={{ color: 'var(--status-unclear)' }}>Possible consequence:</strong>{' '}
              <span className="text-[var(--text)]">{trapResult.consequence}</span>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
