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

    const stepsDone =
      claims.length === 0 ? 0 : approval.approved ? 2 : 1;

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
    <div className="space-y-6">
      {/* Header + 1 Primary Next Step CTA */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h2 className="font-serif-editorial text-4xl sm:text-5xl text-[var(--text)]">
            Welcome back, <em>{firstName}.</em>
          </h2>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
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
              className="dsf-btn-secondary inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-xs font-medium"
            >
              <Play className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span>Load demo package</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleNextStep}
            className="dsf-btn-primary inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs whitespace-nowrap"
          >
            <span>{nextStepLabel}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* 3 Big Numbers + 1 Progress Bar */}
      <div className="dsf-surface-card p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs font-semibold text-[var(--text)]">
            Datasheet Overview
          </div>
          <PlainMdsStatusBadge
            status={approval.approved ? 'approved' : summaryCounts.attention > 0 ? 'check' : 'ready'}
            compact
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)] p-5">
            <div className="text-xs font-medium text-[var(--text-muted)]">Ready</div>
            <div
              className="mt-1.5 font-serif-stat text-5xl tabular-nums"
              style={{ color: 'var(--status-compliant)' }}
            >
              {summaryCounts.ready}
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)] p-5">
            <div className="text-xs font-medium text-[var(--text-muted)]">Needs attention</div>
            <div
              className="mt-1.5 font-serif-stat text-5xl tabular-nums"
              style={{ color: summaryCounts.attention > 0 ? 'var(--status-unclear)' : 'var(--text)' }}
            >
              {summaryCounts.attention}
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)] p-5">
            <div className="text-xs font-medium text-[var(--text-muted)]">Steps done</div>
            <div className="mt-1.5 font-serif-stat text-5xl tabular-nums text-[var(--accent)]">
              {summaryCounts.stepsDone}/4
            </div>
          </div>
        </div>

        {/* 1 Progress Bar */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[var(--text)]">
              Datasheet readiness{' '}
              <span className="font-normal text-[var(--text-muted)]">
                ({summaryCounts.ready} of {summaryCounts.required} required items resolved)
              </span>
            </span>
            <span className="font-mono font-semibold text-[var(--accent)] tabular-nums">
              {readinessPct === null ? 'No items yet' : `${readinessPct}%`}
            </span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-[var(--surface-subtle)] border border-[var(--border)] overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${readinessPct ?? 0}%`,
                backgroundColor:
                  readinessPct === 100 ? 'var(--status-compliant)' : 'var(--accent)',
              }}
            />
          </div>
        </div>
      </div>

      {/* Short Plain-English Recent Activity */}
      <section className="dsf-surface-card p-6 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[var(--text)]">Recent activity</h3>
          <span className="text-xs text-[var(--text-muted)]">
            {auditTrail.length} recorded {auditTrail.length === 1 ? 'event' : 'events'}
          </span>
        </div>

        <div className="divide-y divide-[var(--border)]">
          {auditTrail
            .slice(-5)
            .reverse()
            .map((entry) => (
              <div key={entry.id} className="py-3 flex items-start justify-between gap-4 text-xs">
                <div>
                  <div className="font-medium text-[var(--text)]">{entry.summary}</div>
                  <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                    {entry.actor} · {entry.sourceRef}
                  </div>
                </div>
                <span className="shrink-0 font-mono text-[11px] text-[var(--text-muted)]">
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

      {/* More details collapsible toggle (flag breakdown, 4-step list, math checks) */}
      <div className="dsf-surface-card overflow-hidden">
        <button
          type="button"
          onClick={() => setDetailsOpen((v) => !v)}
          className="flex w-full items-center justify-between px-6 py-4 text-left text-xs font-semibold text-[var(--text)] hover:bg-[var(--surface-subtle)]/60 transition-colors"
        >
          <span>More details (flag breakdown, 4-step workflow, math checks)</span>
          {detailsOpen ? (
            <ChevronDown className="h-4 w-4 text-[var(--text-muted)]" />
          ) : (
            <ChevronRight className="h-4 w-4 text-[var(--text-muted)]" />
          )}
        </button>

        {detailsOpen && (
          <div className="border-t border-[var(--border)] p-6 space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5">
                <div className="text-[var(--text-muted)]">Empty fields</div>
                <div className="mt-1 font-mono text-2xl font-semibold text-[var(--text)]">
                  {summaryCounts.missing}
                </div>
              </div>
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5">
                <div className="text-[var(--text-muted)]">Conflicts</div>
                <div className="mt-1 font-mono text-2xl font-semibold text-[var(--status-deviating)]">
                  {summaryCounts.conflicts}
                </div>
              </div>
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5">
                <div className="text-[var(--text-muted)]">Needs decision</div>
                <div className="mt-1 font-mono text-2xl font-semibold text-[var(--status-unclear)]">
                  {summaryCounts.abstained}
                </div>
              </div>
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5">
                <div className="text-[var(--text-muted)]">Stale after edit</div>
                <div className="mt-1 font-mono text-2xl font-semibold text-[var(--status-stale)]">
                  {summaryCounts.stale}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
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
                  className="flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-4 py-3 text-left hover:border-[var(--accent)]"
                >
                  <span className="font-semibold text-[var(--text)]">{s.title}</span>
                  <PlainMdsStatusBadge status={s.status} compact />
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border)] text-xs">
              <div className="text-[var(--text-muted)]">
                Readers: <strong className="text-[var(--text)]">{aiMode}</strong>
              </div>
              <button
                type="button"
                onClick={() => setSelfCheckOpen(true)}
                className="dsf-btn-secondary inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium"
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
