import { useEffect, useRef } from 'react';
import {
  ArrowRightLeft,
  CheckCircle2,
  Eye,
  FileText,
  History,
  Info,
  MapPinOff,
  Scale,
  Users,
  X,
} from 'lucide-react';
import { useAppState } from '../hooks/useAppState';
import { StatusBadge } from './StatusBadge';
import { CONSEQUENCE_TOOLTIP_NOTE } from '../../shared/consequences';
import type { Claim, EngineeringRule, VendorEvaluationCell } from '../types/datasheet';

export type WhyValueTarget =
  | { kind: 'claim'; claim: Claim; rule?: EngineeringRule | null }
  | { kind: 'vendor_cell'; cell: VendorEvaluationCell; vendorName: string };

export function WhyValuePopover() {
  const {
    whyTarget,
    closeWhyPopover,
    rules,
    setHighlightedClaimId,
    setActivePage,
  } = useAppState();

  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!whyTarget) return;
    closeBtnRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeWhyPopover();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [whyTarget, closeWhyPopover]);

  if (!whyTarget) return null;

  if (whyTarget.kind === 'vendor_cell') {
    const { cell, vendorName } = whyTarget;
    return (
      <div
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 p-0 sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-label={`Why this value: ${cell.requirementLabel}`}
        onClick={closeWhyPopover}
      >
        <div
          className="dsf-surface-strong w-full sm:max-w-lg max-h-[85vh] overflow-y-auto rounded-t-2xl sm:rounded-[2px] border border-[var(--border-strong)] p-5 space-y-4 text-xs"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-start justify-between gap-3 border-b border-[var(--border)] pb-3">
            <div>
              <div className="text-[11px] font-mono text-[var(--accent)]">
                Why this value? · {vendorName}
              </div>
              <h3 className="text-base font-semibold text-[var(--text)] mt-0.5">
                {cell.requirementLabel}
              </h3>
            </div>
            <button
              ref={closeBtnRef}
              type="button"
              onClick={closeWhyPopover}
              aria-label="Close Why this value"
              className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] focus:outline-2 focus:outline-[var(--accent)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* 1. Value shown + raw value */}
          <section className="rounded-[2px] border border-[var(--border)] bg-[var(--surface-subtle)] p-3 space-y-1">
            <div className="font-semibold text-[var(--text)]">1. Value &amp; Requirement</div>
            <div className="grid grid-cols-2 gap-2 font-mono text-[11px]">
              <div>
                <span className="text-[var(--text-muted)] block text-[10px]">Offered</span>
                <span className="font-semibold text-[var(--text)]">{cell.offeredDisplay}</span>
              </div>
              <div>
                <span className="text-[var(--text-muted)] block text-[10px]">Approved MDS</span>
                <span className="text-[var(--text)]">{cell.requiredDisplay}</span>
              </div>
            </div>
          </section>

          {/* 2. Source */}
          <section className="rounded-[2px] border border-[var(--border)] bg-[var(--surface-subtle)] p-3 space-y-1.5">
            <div className="flex items-center gap-1.5 font-semibold text-[var(--text)]">
              <FileText className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span>2. Source</span>
            </div>
            <div className="font-mono text-[11px] text-[var(--text)]">{cell.sourceDoc}</div>
            <blockquote className="rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] p-2 font-mono text-[11px] text-[var(--text-muted)]">
              &ldquo;{cell.sourceQuote}&rdquo;
            </blockquote>
            <div className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
              <MapPinOff className="h-3 w-3" />
              <span>No exact position available on vendor quote table</span>
            </div>
          </section>

          {/* 3. Margin / Conversion */}
          <section className="rounded-[2px] border border-[var(--border)] bg-[var(--surface-subtle)] p-3 space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-[var(--text)]">
              <ArrowRightLeft className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span>3. Comparison Margin</span>
            </div>
            <div className="font-mono text-[11px] text-[var(--text)]">
              {cell.marginDisplay} · Code: {cell.reasonCode}
            </div>
          </section>

          {/* 4. Rule / Clause */}
          <section className="rounded-[2px] border border-[var(--border)] bg-[var(--surface-subtle)] p-3 space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-[var(--text)]">
              <Scale className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span>4. Governing Rule</span>
            </div>
            <div className="font-mono text-[11px] text-[var(--accent)]">{cell.clauseTag}</div>
            <p className="text-[var(--text-muted)] leading-relaxed">{cell.explanation}</p>
          </section>

          {/* 5. Readers */}
          <section className="rounded-[2px] border border-[var(--border)] bg-[var(--surface-subtle)] p-3 space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-[var(--text)]">
              <Users className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span>5. Evaluation Reader</span>
            </div>
            <div className="text-[var(--text-muted)]">
              Deterministic rules &amp; materials evaluator (no AI arithmetic).
            </div>
          </section>

          {/* 6. Status & Consequence */}
          <section className="rounded-[2px] border border-[var(--border)] bg-[var(--surface-subtle)] p-3 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[var(--text)]">6. Status</span>
              <StatusBadge status={cell.status} compact />
            </div>
            {cell.consequence && (
              <div
                title={CONSEQUENCE_TOOLTIP_NOTE}
                className="rounded-lg border px-2.5 py-1.5 text-[11px]"
                style={{
                  color: 'var(--text)',
                  backgroundColor: 'var(--status-unclear-bg)',
                  borderColor: 'var(--status-unclear-border)',
                }}
              >
                <span className="font-semibold" style={{ color: 'var(--status-unclear)' }}>
                  Possible consequence:{' '}
                </span>
                {cell.consequence}
              </div>
            )}
          </section>

          {/* 7. Remediation / Change info */}
          <section className="rounded-[2px] border border-[var(--border)] bg-[var(--surface-subtle)] p-3 space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-[var(--text)]">
              <History className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span>7. Compliance Path</span>
            </div>
            <p className="text-[var(--text-muted)]">
              {cell.minComplianceAction ?? 'No remediation needed for compliant cells.'}
            </p>
          </section>
        </div>
      </div>
    );
  }

  // Claim inspection (MDS or Ingest table)
  const { claim } = whyTarget;
  const linkedRule =
    whyTarget.rule ??
    rules.find((r) => r.targetClaimId === claim.id || claim.derivedBy.includes(r.id)) ??
    null;

  const hasExactPosition = Boolean(claim.source?.bbox && claim.source.hasBbox !== false);
  const displayValue =
    claim.value === null || claim.value === ''
      ? 'Empty'
      : `${claim.normalizedValue ?? claim.value} ${claim.normalizedUnit || claim.unit}`.trim();
  const rawValueText =
    claim.rawText ||
    claim.source?.rawText ||
    (claim.value !== null && claim.value !== '' ? `${claim.value} ${claim.unit}`.trim() : 'Blank in source');

  const handleShowOnDoc = () => {
    setHighlightedClaimId(claim.id);
    setActivePage('review');
    closeWhyPopover();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Why this value: ${claim.label}`}
      onClick={closeWhyPopover}
    >
      <div
        className="dsf-surface-strong w-full sm:max-w-lg max-h-[85vh] overflow-y-auto rounded-t-2xl sm:rounded-[2px] border border-[var(--border-strong)] p-5 space-y-3.5 text-xs"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border)] pb-3">
          <div>
            <div className="text-[11px] font-mono text-[var(--accent)]">
              Why this value? · {claim.id}
            </div>
            <h3 className="text-base font-semibold text-[var(--text)] mt-0.5">{claim.label}</h3>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={closeWhyPopover}
            aria-label="Close Why this value"
            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] focus:outline-2 focus:outline-[var(--accent)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 1. Value shown + raw value */}
        <section className="rounded-[2px] border border-[var(--border)] bg-[var(--surface-subtle)] p-3 space-y-1">
          <div className="font-semibold text-[var(--text)]">1. Value &amp; Raw Source Text</div>
          <div className="grid grid-cols-2 gap-2 font-mono text-[11px]">
            <div>
              <span className="text-[var(--text-muted)] block text-[10px]">Value shown</span>
              <span className="font-semibold text-[var(--text)]">{displayValue}</span>
            </div>
            <div>
              <span className="text-[var(--text-muted)] block text-[10px]">Raw value in file</span>
              <span className="text-[var(--text)]">{rawValueText}</span>
            </div>
          </div>
        </section>

        {/* 2. Source + Show on document */}
        <section className="rounded-[2px] border border-[var(--border)] bg-[var(--surface-subtle)] p-3 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-semibold text-[var(--text)]">
              <FileText className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span>2. Source Location</span>
            </div>
            {hasExactPosition ? (
              <button
                type="button"
                onClick={handleShowOnDoc}
                className="inline-flex items-center gap-1 rounded-[2px] border border-[var(--accent)] bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent)] hover:opacity-90"
              >
                <Eye className="h-3 w-3" />
                <span>Show on document</span>
              </button>
            ) : (
              <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                <MapPinOff className="h-3 w-3" />
                <span>No exact position available</span>
              </span>
            )}
          </div>
          <div className="font-mono text-[11px] text-[var(--text)]">
            {claim.source.doc} · Page {claim.source.page}
            {claim.source.row ? ` · ${claim.source.row}` : ''}
            {claim.source.section ? ` · ${claim.source.section}` : ''}
          </div>
        </section>

        {/* 3. Unit conversion (if changed) */}
        <section className="rounded-[2px] border border-[var(--border)] bg-[var(--surface-subtle)] p-3 space-y-1">
          <div className="flex items-center gap-1.5 font-semibold text-[var(--text)]">
            <ArrowRightLeft className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span>3. Unit Conversion</span>
          </div>
          {claim.converted && claim.convertedFrom ? (
            <div className="font-mono text-[11px] text-[var(--text)]">
              {claim.convertedFrom} → {claim.normalizedValue} {claim.normalizedUnit}
              {claim.conversionFactor ? ` (factor: ${claim.conversionFactor})` : ''}
            </div>
          ) : (
            <div className="text-[var(--text-muted)]">No unit conversion applied.</div>
          )}
        </section>

        {/* 4. Rule (if calculated) */}
        <section className="rounded-[2px] border border-[var(--border)] bg-[var(--surface-subtle)] p-3 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-semibold text-[var(--text)]">
              <Scale className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span>4. Engineering Rule</span>
            </div>
            {linkedRule && (
              <span
                className="rounded-[2px] border px-2 py-0.5 text-[10px] font-semibold"
                style={
                  linkedRule.clauseVerified
                    ? {
                        color: 'var(--status-compliant)',
                        backgroundColor: 'var(--status-compliant-bg)',
                        borderColor: 'var(--status-compliant-border)',
                      }
                    : {
                        color: 'var(--status-unclear)',
                        backgroundColor: 'var(--status-unclear-bg)',
                        borderColor: 'var(--status-unclear-border)',
                      }
                }
              >
                {linkedRule.clauseVerified ? `Verified (${linkedRule.clauseTag})` : 'Project assumption'}
              </span>
            )}
          </div>
          {linkedRule ? (
            <div className="space-y-1">
              <div className="font-medium text-[var(--text)]">
                {linkedRule.id}: {linkedRule.name}
              </div>
              <div className="font-mono text-[11px] text-[var(--text-muted)]">
                Formula: {linkedRule.expression}
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                Inputs: {claim.dependsOn.length > 0 ? claim.dependsOn.join(', ') : linkedRule.sourceClaimIds.join(', ')}
              </div>
            </div>
          ) : (
            <div className="text-[var(--text-muted)]">
              Direct document input (no derived formula).
            </div>
          )}
        </section>

        {/* 5. Readers */}
        <section className="rounded-[2px] border border-[var(--border)] bg-[var(--surface-subtle)] p-3 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-semibold text-[var(--text)]">
              <Users className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span>5. Readers</span>
            </div>
            <span className="font-mono text-[10px] text-[var(--text-muted)]">
              {claim.agreement === 'agreed'
                ? 'Agreed'
                : claim.agreement === 'disagreed'
                  ? 'Disagreed'
                  : 'Single reader'}
            </span>
          </div>
          <div className="space-y-1">
            {claim.readers.map((r, i) => (
              <div
                key={`${r.reader}-${i}`}
                className="flex items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] px-2.5 py-1.5 font-mono text-[11px]"
              >
                <span className="text-[var(--text)]">{r.reader}</span>
                <span className="text-[var(--text-muted)]">
                  {r.value ?? '—'} {r.unit ?? ''}
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* 6. Status + who approved/changed it + reason */}
        <section className="rounded-[2px] border border-[var(--border)] bg-[var(--surface-subtle)] p-3 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-semibold text-[var(--text)]">
              <CheckCircle2 className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span>6. Status &amp; Approval</span>
            </div>
            <StatusBadge status={claim.status} compact />
          </div>
          <div className="text-[var(--text-muted)] space-y-0.5">
            <div>
              Lifecycle: <strong className="text-[var(--text)]">{claim.mdsStatus}</strong> ({claim.state})
            </div>
            {claim.approvedBy && (
              <div>
                Approved by <strong className="text-[var(--text)]">{claim.approvedBy}</strong>
                {claim.approvedAt ? ` on ${new Date(claim.approvedAt).toLocaleString()}` : ''}
              </div>
            )}
            {claim.manualOverrideReason && (
              <div>
                Reason: <span className="text-[var(--text)]">{claim.manualOverrideReason}</span>
              </div>
            )}
          </div>
          {claim.consequence && (
            <div
              title={CONSEQUENCE_TOOLTIP_NOTE}
              className="rounded-lg border px-2.5 py-1.5 text-[11px]"
              style={{
                color: 'var(--text)',
                backgroundColor: 'var(--status-unclear-bg)',
                borderColor: 'var(--status-unclear-border)',
              }}
            >
              <span className="font-semibold" style={{ color: 'var(--status-unclear)' }}>
                Possible consequence:{' '}
              </span>
              {claim.consequence}
            </div>
          )}
        </section>

        {/* 7. Change history */}
        <section className="rounded-[2px] border border-[var(--border)] bg-[var(--surface-subtle)] p-3 space-y-1.5">
          <div className="flex items-center gap-1.5 font-semibold text-[var(--text)]">
            <History className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span>7. Change History ({claim.history.length})</span>
          </div>
          {claim.history.length === 0 ? (
            <div className="flex items-center gap-1.5 text-[var(--text-muted)]">
              <Info className="h-3.5 w-3.5 shrink-0" />
              <span>No manual changes recorded for this field yet.</span>
            </div>
          ) : (
            <div className="space-y-1.5 max-h-36 overflow-y-auto">
              {claim.history
                .slice()
                .reverse()
                .map((h, i) => (
                  <div
                    key={`${h.timestamp}-${i}`}
                    className="rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] p-2 text-[11px]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--text)]">
                        {h.action} · {h.actor}
                      </span>
                      <span className="font-mono text-[10px] text-[var(--text-muted)]">
                        {new Date(h.timestamp).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <div className="font-mono text-[10px] text-[var(--text-muted)] mt-0.5">
                      {h.beforeValue} → <strong className="text-[var(--accent)]">{h.afterValue}</strong>
                    </div>
                    {h.reason && (
                      <div className="text-[var(--text-muted)] mt-0.5">{h.reason}</div>
                    )}
                  </div>
                ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
