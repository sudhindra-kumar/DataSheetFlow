import { useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronRight,
  Play,
  ShieldCheck,
} from 'lucide-react';
import { useAppState } from '../hooks/useAppState';
import { PlainMdsStatusBadge } from '../components/StatusBadge';

export function DashboardPage() {
  const {
    session,
    project,
    projectType,
    claims,
    approval,
    approvalReadiness,
    auditTrail,
    setActivePage,
    loadDemoPackage,
    aiMode,
    setSelfCheckOpen,
    selfChecks,
  } = useAppState();

  const [detailsOpen, setDetailsOpen] = useState(false);

  const summaryCounts = useMemo(() => {
    let missing = 0;
    let conflicts = 0;
    let abstained = 0;
    let stale = 0;

    for (const c of claims) {
      if (c.status === 'missing') missing++;
      if (c.conflictOptions && !c.selectedConflictId && c.state === 'flagged') conflicts++;
      if (c.state === 'abstained') abstained++;
      if (c.state === 'stale') stale++;
    }

    const stepsDone = claims.length === 0 ? 0 : approval.approved ? 2 : 1;

    return {
      ready: approvalReadiness.resolved,
      attention: approvalReadiness.blockers.length,
      required: approvalReadiness.required,
      missing,
      conflicts,
      abstained,
      stale,
      stepsDone,
    };
  }, [claims, approval.approved, approvalReadiness]);

  const firstName = (session?.name ?? 'Engineer').split(' ')[0];

  const handleNextStep = () => {
    if (claims.length === 0) setActivePage('ingest');
    else if (!approval.approved) setActivePage('review');
    else setActivePage('evaluate');
  };

  const nextStepLabel =
    claims.length === 0
      ? 'Next step: Load or upload PDS'
      : !approval.approved
        ? `Next step: Review ${summaryCounts.attention} item${summaryCounts.attention === 1 ? '' : 's'}`
        : 'Next step: Evaluate Vendors';

  const readinessPct = approvalReadiness.readiness;

  return (
    <div className="space-y-5">
      {/* Header + Primary Next Step CTA */}
      <div className="flex flex-col gap-3 border-b border-[var(--border)] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="mb-2 inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
            <span className="h-1.5 w-1.5 bg-[var(--accent)]" aria-hidden="true" />
            <span>01 // Active Engineering Workspace</span>
          </div>
          <h2 className="font-serif-editorial text-4xl sm:text-5xl text-[var(--text)]">
            Welcome back, <em>{firstName}.</em>
          </h2>
          <p className="mt-2 max-w-[65ch] text-sm text-[var(--text-muted)]">
            {project
              ? `${project.title} — ${project.clientName}`
              : projectType === 'pump'
                ? 'Centrifugal Pump P-101A — Clearwater Chemical Works'
                : 'Shell & Tube Heat Exchanger E-204 — Northshore Desalination Plant'}
            {' · '}Nothing is final until a named engineer approves it.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {claims.length === 0 && (
            <button
              type="button"
              onClick={() => {
                void loadDemoPackage();
                setActivePage('ingest');
              }}
              className="dsf-btn-secondary inline-flex items-center gap-2 px-4 py-2.5 text-xs"
            >
              <Play className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span>Load demo package</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleNextStep}
            className="dsf-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-xs whitespace-nowrap"
          >
            <span>{nextStepLabel}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* 3 Telemetry Metrics + 1 Readiness Bar */}
      <div className="dsf-surface-card p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-4">
          <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--text)]">
            Datasheet Overview
          </div>
          <PlainMdsStatusBadge
            status={approval.approved ? 'approved' : summaryCounts.attention > 0 ? 'check' : 'ready'}
            compact
          />
        </div>

        <div className="grid grid-cols-1 border border-[var(--border)] sm:grid-cols-3">
          <div className="bg-[var(--surface-subtle)] p-5">
            <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
              Ready Claims
            </div>
            <div
              className="mt-2 font-serif-stat text-4xl sm:text-5xl tabular-nums"
              style={{ color: 'var(--status-compliant)' }}
            >
              {summaryCounts.ready}
            </div>
          </div>

          <div className="border-t border-[var(--border)] bg-[var(--surface-subtle)] p-5 sm:border-l sm:border-t-0">
            <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
              Needs Attention
            </div>
            <div
              className="mt-2 font-serif-stat text-4xl sm:text-5xl tabular-nums"
              style={{ color: summaryCounts.attention > 0 ? 'var(--status-unclear)' : 'var(--text)' }}
            >
              {summaryCounts.attention}
            </div>
          </div>

          <div className="border-t border-[var(--border)] bg-[var(--surface-subtle)] p-5 sm:border-l sm:border-t-0">
            <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
              Steps Complete
            </div>
            <div className="mt-2 font-serif-stat text-4xl sm:text-5xl tabular-nums text-[var(--accent)]">
              {summaryCounts.stepsDone}/4
            </div>
          </div>
        </div>

        {/* Readiness Progress Bar */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[var(--text)]">
              Datasheet readiness{' '}
              <span className="font-mono text-[11px] font-normal text-[var(--text-muted)] tabular-nums">
                ({summaryCounts.ready} of {summaryCounts.required} required items resolved)
              </span>
            </span>
            <span className="font-mono font-semibold text-[var(--accent)] tabular-nums">
              {readinessPct === null ? 'No items yet' : `${readinessPct}%`}
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden border border-[var(--border)] bg-[var(--surface-subtle)]">
            <div
              className="h-full transition-all duration-300"
              style={{
                width: `${readinessPct ?? 0}%`,
                backgroundColor:
                  readinessPct === 100 ? 'var(--status-compliant)' : 'var(--accent)',
              }}
            />
          </div>
        </div>
      </div>

      {/* Recent Activity Log */}
      <section className="dsf-surface-card p-6 space-y-3">
        <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
          <h3 className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--text)]">
            Recent Decision Activity
          </h3>
          <span className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
            {auditTrail.length} recorded {auditTrail.length === 1 ? 'event' : 'events'}
          </span>
        </div>

        <div className="divide-y divide-[var(--border)]">
          {auditTrail
            .slice(-5)
            .reverse()
            .map((entry) => (
              <div key={entry.id} className="flex items-start justify-between gap-4 py-3 text-xs">
                <div>
                  <div className="font-medium text-[var(--text)]">{entry.summary}</div>
                  <div className="mt-0.5 font-mono text-[11px] text-[var(--text-muted)]">
                    {entry.actor} · {entry.sourceRef}
                  </div>
                </div>
                <span className="shrink-0 font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                  {new Date(entry.timestamp).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
            ))}
          {auditTrail.length === 0 && (
            <div className="py-4 text-xs text-[var(--text-muted)]">
              No actions recorded yet. Start by loading or uploading a Process Data Sheet.
            </div>
          )}
        </div>
      </section>

      {/* More Details Collapsible Toggle */}
      <div className="dsf-surface-card overflow-hidden">
        <button
          type="button"
          onClick={() => setDetailsOpen((v) => !v)}
          className="flex w-full items-center justify-between px-6 py-4 text-left font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text)] transition-colors hover:bg-[var(--surface-subtle)]"
        >
          <span>More details (flag breakdown, 4-step workflow, math checks)</span>
          {detailsOpen ? (
            <ChevronDown className="h-4 w-4 text-[var(--text-muted)]" />
          ) : (
            <ChevronRight className="h-4 w-4 text-[var(--text-muted)]" />
          )}
        </button>

        {detailsOpen && (
          <div className="space-y-6 border-t border-[var(--border)] p-6">
            <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
              <div className="rounded-[2px] border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5">
                <div className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                  Empty fields
                </div>
                <div className="mt-1 font-mono text-2xl font-semibold text-[var(--text)] tabular-nums">
                  {summaryCounts.missing}
                </div>
              </div>
              <div className="rounded-[2px] border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5">
                <div className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                  Conflicts
                </div>
                <div className="mt-1 font-mono text-2xl font-semibold text-[var(--status-deviating)] tabular-nums">
                  {summaryCounts.conflicts}
                </div>
              </div>
              <div className="rounded-[2px] border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5">
                <div className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                  Needs decision
                </div>
                <div className="mt-1 font-mono text-2xl font-semibold text-[var(--status-unclear)] tabular-nums">
                  {summaryCounts.abstained}
                </div>
              </div>
              <div className="rounded-[2px] border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5">
                <div className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                  Stale after edit
                </div>
                <div className="mt-1 font-mono text-2xl font-semibold text-[var(--status-stale)] tabular-nums">
                  {summaryCounts.stale}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
              {[
                { title: '1. Ingest & Normalize', page: 'ingest' as const, status: 'ready' as const },
                {
                  title: '2. Review & Approve',
                  page: 'review' as const,
                  status: approval.approved ? ('approved' as const) : ('check' as const),
                },
                {
                  title: '3. Evaluate Vendors',
                  page: 'evaluate' as const,
                  status: approval.approved ? ('ready' as const) : ('empty' as const),
                },
                {
                  title: '4. Export & Clarify',
                  page: 'export' as const,
                  status: approval.approved ? ('ready' as const) : ('empty' as const),
                },
              ].map((s) => (
                <button
                  key={s.title}
                  type="button"
                  onClick={() => setActivePage(s.page)}
                  className="flex items-center justify-between rounded-[2px] border border-[var(--border)] bg-[var(--surface-subtle)] px-4 py-3 text-left transition-colors hover:border-[var(--accent)]"
                >
                  <span className="font-semibold text-[var(--text)]">{s.title}</span>
                  <PlainMdsStatusBadge status={s.status} compact />
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-3 text-xs">
              <div className="font-mono text-[11px] text-[var(--text-muted)]">
                Readers: <strong className="text-[var(--text)]">{aiMode}</strong>
              </div>
              <button
                type="button"
                onClick={() => setSelfCheckOpen(true)}
                className="dsf-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs"
              >
                <ShieldCheck className="h-3.5 w-3.5" style={{ color: 'var(--status-compliant)' }} />
                <span>
                  Math checks: {selfChecks.passedCount}/{selfChecks.totalCount} verified
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
