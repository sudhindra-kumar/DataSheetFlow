import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Brain,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Edit3,
  Eye,
  HelpCircle,
  Info,
  Loader2,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sliders,
} from 'lucide-react';
import { useAppState } from '../hooks/useAppState';
import { PlainMdsStatusBadge, derivePlainMdsStatus } from '../components/StatusBadge';
import { SourceDocumentViewer } from '../components/SourceDocumentViewer';
import { ApiError } from '../lib/api';
import { CONSEQUENCE_TOOLTIP_NOTE } from '../../shared/consequences';
import { getParamDef } from '../../shared/parameterRegistry';
import { APPROVAL_READINESS_FORMULA_TOOLTIP } from '../../shared/approvalGate';
import { REASON_CATEGORIES, validateEngineeringReason } from '../../shared/validation';
import type { Claim } from '../types/datasheet';

const SEAL_FLUSH_OPTIONS = ['API Plan 11', 'API Plan 21', 'API Plan 32', 'API Plan 52', 'API Plan 53A'];

type CardSaveStatus = 'idle' | 'saving' | 'saved' | 'error';

interface CardErrorState {
  message: string;
  hint?: string;
  isVersionConflict?: boolean;
  requestId?: string;
}

function makeClickId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `clk-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function stripCategoryPrefix(rawReason: string): { category: string; note: string } {
  const trimmed = rawReason.trim();
  for (const cat of REASON_CATEGORIES) {
    if (trimmed.toLowerCase().startsWith(`${cat.toLowerCase()}:`)) {
      return {
        category: cat,
        note: trimmed.slice(cat.length + 1).trim(),
      };
    }
  }
  return { category: '', note: trimmed };
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function useAnimatedPercent(target: number | null): number | null {
  const [display, setDisplay] = useState<number | null>(target);
  const prevRef = useRef<number | null>(target);

  useEffect(() => {
    if (target === null) {
      prevRef.current = null;
      setDisplay(null);
      return;
    }
    const startVal = prevRef.current;
    prevRef.current = target;

    if (startVal === null || startVal === target || prefersReducedMotion()) {
      setDisplay(target);
      return;
    }

    const durationMs = 280;
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - startTime) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const val = Math.round(startVal + (target - startVal) * eased);
      setDisplay(val);
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setDisplay(target);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [target]);

  return display;
}

export function ReviewPage() {
  const {
    session,
    project,
    documents,
    claims,
    rules,
    approval,
    approvalReadiness,
    staleClaimIds,
    decisionSuggestions,
    highlightedClaimId,
    setHighlightedClaimId,
    openWhyPopover,
    editClaim,
    revertClaim,
    resolveAbstainedClaim,
    resolveConflict,
    selectSealFlush,
    updateRule,
    approveMds,
    rerunStaleItemsOnly,
    refreshState,
    setActivePage,
    searchQuery,
    addToast,
  } = useAppState();

  const engineerName = session?.name ?? 'Elena Vance';

  // Per-claim save lifecycle state
  const [cardStatus, setCardStatus] = useState<Record<string, CardSaveStatus>>({});
  const [cardErrors, setCardErrors] = useState<Record<string, CardErrorState | null>>({});
  const [reopenedCards, setReopenedCards] = useState<Set<string>>(new Set());
  const [clickIds, setClickIds] = useState<Record<string, string>>({});

  // Inline edit form state
  const [editingClaimId, setEditingClaimId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [editUnit, setEditUnit] = useState('');
  const [editCategory, setEditCategory] = useState<string>(REASON_CATEGORIES[3]);
  const [editReason, setEditReason] = useState('');
  const [confirmWarning, setConfirmWarning] = useState(false);

  // Conflict state per claim
  const [selectedConflictOption, setSelectedConflictOption] = useState<Record<string, string>>({});
  const [conflictCategories, setConflictCategories] = useState<Record<string, string>>({});
  const [conflictReasons, setConflictReasons] = useState<Record<string, string>>({});
  const [appliedMemoryByClaim, setAppliedMemoryByClaim] = useState<Record<string, string>>({});
  const [dismissedSuggestions, setDismissedSuggestions] = useState<Set<string>>(new Set());

  // Abstained resolution state
  const [abstainValues, setAbstainValues] = useState<Record<string, string>>({});
  const [abstainCategories, setAbstainCategories] = useState<Record<string, string>>({});
  const [abstainReasons, setAbstainReasons] = useState<Record<string, string>>({});

  // Seal flush quick state
  const [sealPlanChoice, setSealPlanChoice] = useState('API Plan 32');
  const [sealPlanCategory, setSealPlanCategory] = useState<string>(REASON_CATEGORIES[1]);
  const [sealPlanReason, setSealPlanReason] = useState(
    'External clean flush selected for acidic slurry service.'
  );

  // Collapsible Rule Studio & Approval
  const [rulesOpen, setRulesOpen] = useState(false);
  const [approving, setApproving] = useState(false);
  const [approveError, setApproveError] = useState<string | null>(null);
  const [rerunningStale, setRerunningStale] = useState(false);
  const [formulaInfoOpen, setFormulaInfoOpen] = useState(false);

  const animatedReadiness = useAnimatedPercent(approvalReadiness.readiness);

  const visibleClaims = useMemo(() => {
    if (!searchQuery.trim()) return claims;
    const q = searchQuery.toLowerCase();
    return claims.filter(
      (c) =>
        c.label.toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q) ||
        c.section.toLowerCase().includes(q) ||
        String(c.value ?? '').toLowerCase().includes(q)
    );
  }, [claims, searchQuery]);

  const highlightedClaim = useMemo(
    () => claims.find((c) => c.id === highlightedClaimId) ?? claims[0] ?? null,
    [claims, highlightedClaimId]
  );

  const getOrCreateClickId = (key: string): string => {
    const existing = clickIds[key];
    if (existing) return existing;
    const fresh = makeClickId();
    setClickIds((prev) => ({ ...prev, [key]: fresh }));
    return fresh;
  };

  const resetClickId = (key: string) => {
    setClickIds((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const setCardErrorFromException = (claimId: string, err: unknown, fallback: string) => {
    if (err instanceof ApiError) {
      const hint =
        typeof err.details?.hint === 'string'
          ? err.details.hint
          : err.code === 'VERSION_CONFLICT'
            ? 'Another update changed this field. Click Reload latest to sync.'
            : undefined;
      console.error(`[ReviewPage:${claimId}] Request failed`, {
        status: err.status,
        code: err.code,
        requestId: err.requestId,
        message: err.message,
      });
      setCardErrors((prev) => ({
        ...prev,
        [claimId]: {
          message: err.message,
          hint,
          isVersionConflict: err.code === 'VERSION_CONFLICT' || err.status === 409,
          requestId: err.requestId,
        },
      }));
    } else {
      const message = err instanceof Error ? err.message : fallback;
      console.error(`[ReviewPage:${claimId}] Unexpected error`, err);
      setCardErrors((prev) => ({
        ...prev,
        [claimId]: { message },
      }));
    }
    setCardStatus((prev) => ({ ...prev, [claimId]: 'error' }));
  };

  const handleReloadLatest = async (claimId?: string) => {
    await refreshState();
    if (claimId) {
      setCardErrors((prev) => ({ ...prev, [claimId]: null }));
      setCardStatus((prev) => ({ ...prev, [claimId]: 'idle' }));
      resetClickId(claimId);
    }
  };

  const jumpToClaim = (claimId: string) => {
    setHighlightedClaimId(claimId);
    const el = document.getElementById(`claim-card-${claimId}`);
    if (el) {
      el.scrollIntoView({
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        block: 'center',
      });
    }
  };

  const startEdit = (claim: Claim) => {
    setEditingClaimId(claim.id);
    setEditValue(claim.value === null ? '' : String(claim.value));
    setEditUnit(claim.unit || claim.normalizedUnit || '');
    const parsed = stripCategoryPrefix(claim.manualOverrideReason ?? '');
    setEditCategory(parsed.category || REASON_CATEGORIES[3]);
    setEditReason(parsed.note);
    setConfirmWarning(false);
    setCardErrors((prev) => ({ ...prev, [claim.id]: null }));
    setCardStatus((prev) => ({ ...prev, [claim.id]: 'idle' }));
    resetClickId(claim.id);
    setHighlightedClaimId(claim.id);
  };

  const reopenDecisionCard = (claim: Claim) => {
    setReopenedCards((prev) => {
      const next = new Set(prev);
      next.add(claim.id);
      return next;
    });
    setCardErrors((prev) => ({ ...prev, [claim.id]: null }));
    setCardStatus((prev) => ({ ...prev, [claim.id]: 'idle' }));
    resetClickId(claim.id);

    const parsed = stripCategoryPrefix(claim.manualOverrideReason ?? '');
    if (claim.conflictOptions && claim.conflictOptions.length > 0) {
      if (claim.selectedConflictId) {
        setSelectedConflictOption((prev) => ({ ...prev, [claim.id]: claim.selectedConflictId! }));
      }
      setConflictCategories((prev) => ({
        ...prev,
        [claim.id]: parsed.category || REASON_CATEGORIES[0],
      }));
      setConflictReasons((prev) => ({ ...prev, [claim.id]: parsed.note }));
    } else if (claim.id === 'pds-seal-flush') {
      if (claim.value && SEAL_FLUSH_OPTIONS.includes(String(claim.value))) {
        setSealPlanChoice(String(claim.value));
      }
      setSealPlanCategory(parsed.category || REASON_CATEGORIES[1]);
      setSealPlanReason(parsed.note || 'External clean flush selected for acidic slurry service.');
    } else if (claim.candidates && claim.candidates.length > 0) {
      setAbstainValues((prev) => ({
        ...prev,
        [claim.id]: claim.value !== null ? String(claim.value) : '',
      }));
      setAbstainCategories((prev) => ({
        ...prev,
        [claim.id]: parsed.category || REASON_CATEGORIES[3],
      }));
      setAbstainReasons((prev) => ({ ...prev, [claim.id]: parsed.note }));
    } else {
      startEdit(claim);
    }
  };

  const handleSaveEdit = async (claim: Claim) => {
    if (!editValue.trim()) {
      setCardErrors((prev) => ({
        ...prev,
        [claim.id]: { message: 'Choose or enter a value first.' },
      }));
      setCardStatus((prev) => ({ ...prev, [claim.id]: 'error' }));
      return;
    }
    const reasonCheck = validateEngineeringReason(editReason, editCategory, true);
    if (!reasonCheck.ok) {
      setCardErrors((prev) => ({
        ...prev,
        [claim.id]: { message: reasonCheck.error ?? 'Enter a valid engineering reason.' },
      }));
      setCardStatus((prev) => ({ ...prev, [claim.id]: 'error' }));
      return;
    }

    const clickId = getOrCreateClickId(claim.id);
    setCardStatus((prev) => ({ ...prev, [claim.id]: 'saving' }));
    setCardErrors((prev) => ({ ...prev, [claim.id]: null }));

    try {
      await editClaim(claim.id, {
        value: editValue.trim(),
        unit: editUnit.trim(),
        reason: reasonCheck.note,
        reasonCategory: reasonCheck.category,
        confirmWarning,
        expectedVersion: claim.version,
        clickId,
      });
      setEditingClaimId(null);
      setCardStatus((prev) => ({ ...prev, [claim.id]: 'saved' }));
      resetClickId(claim.id);
    } catch (err) {
      if (err instanceof ApiError && err.details.needsWarningConfirmation) {
        setCardErrors((prev) => ({
          ...prev,
          [claim.id]: {
            message: `${String(err.details.warning ?? err.message)} Check "Confirm out-of-range value" and save again.`,
            requestId: err.requestId,
          },
        }));
        setCardStatus((prev) => ({ ...prev, [claim.id]: 'error' }));
      } else {
        setCardErrorFromException(claim.id, err, 'Update failed.');
      }
    }
  };

  const handleMarkWaiver = async (claim: Claim, kind: 'na' | 'open') => {
    const fallbackNote =
      kind === 'na'
        ? 'Marked not applicable for this equipment scope.'
        : 'Accepted as open item for vendor bid clarification.';
    const noteToUse = editReason.trim().length > 0 ? editReason : fallbackNote;
    const reasonCheck = validateEngineeringReason(noteToUse, editCategory, true);
    if (!reasonCheck.ok) {
      setCardErrors((prev) => ({
        ...prev,
        [claim.id]: { message: reasonCheck.error ?? 'Enter a valid engineering reason.' },
      }));
      setCardStatus((prev) => ({ ...prev, [claim.id]: 'error' }));
      return;
    }

    const clickId = getOrCreateClickId(`${claim.id}-${kind}`);
    setCardStatus((prev) => ({ ...prev, [claim.id]: 'saving' }));
    setCardErrors((prev) => ({ ...prev, [claim.id]: null }));

    try {
      await editClaim(claim.id, {
        reason: reasonCheck.note,
        reasonCategory: reasonCheck.category,
        markNotApplicable: kind === 'na',
        markOpenItem: kind === 'open',
        expectedVersion: claim.version,
        clickId,
      });
      setEditingClaimId(null);
      setCardStatus((prev) => ({ ...prev, [claim.id]: 'saved' }));
      resetClickId(`${claim.id}-${kind}`);
    } catch (err) {
      setCardErrorFromException(claim.id, err, 'Could not update field.');
    }
  };

  const handleResolveConflict = async (claim: Claim) => {
    const optionId = selectedConflictOption[claim.id];
    const category = conflictCategories[claim.id] || REASON_CATEGORIES[0];
    const rawNote = conflictReasons[claim.id] ?? '';

    if (!optionId) {
      setCardErrors((prev) => ({
        ...prev,
        [claim.id]: { message: 'Choose a value before confirming.' },
      }));
      setCardStatus((prev) => ({ ...prev, [claim.id]: 'error' }));
      return;
    }

    const reasonCheck = validateEngineeringReason(rawNote, category, true);
    if (!reasonCheck.ok) {
      setCardErrors((prev) => ({
        ...prev,
        [claim.id]: { message: reasonCheck.error ?? 'Enter a valid engineering reason.' },
      }));
      setCardStatus((prev) => ({ ...prev, [claim.id]: 'error' }));
      return;
    }

    const clickId = getOrCreateClickId(claim.id);
    setCardStatus((prev) => ({ ...prev, [claim.id]: 'saving' }));
    setCardErrors((prev) => ({ ...prev, [claim.id]: null }));

    try {
      await resolveConflict(claim.id, optionId, reasonCheck.note, appliedMemoryByClaim[claim.id], {
        reasonCategory: reasonCheck.category,
        expectedVersion: claim.version,
        clickId,
      });
      setReopenedCards((prev) => {
        if (!prev.has(claim.id)) return prev;
        const next = new Set(prev);
        next.delete(claim.id);
        return next;
      });
      setCardStatus((prev) => ({ ...prev, [claim.id]: 'saved' }));
      resetClickId(claim.id);
    } catch (err) {
      setCardErrorFromException(claim.id, err, 'Could not resolve conflict.');
    }
  };

  const handleResolveAbstained = async (claim: Claim) => {
    const chosen = (abstainValues[claim.id] ?? '').trim();
    const category = abstainCategories[claim.id] || REASON_CATEGORIES[3];
    const rawNote = abstainReasons[claim.id] ?? '';

    if (!chosen) {
      setCardErrors((prev) => ({
        ...prev,
        [claim.id]: { message: 'Choose a value before confirming.' },
      }));
      setCardStatus((prev) => ({ ...prev, [claim.id]: 'error' }));
      return;
    }

    const reasonCheck = validateEngineeringReason(rawNote, category, true);
    if (!reasonCheck.ok) {
      setCardErrors((prev) => ({
        ...prev,
        [claim.id]: { message: reasonCheck.error ?? 'Enter a valid engineering reason.' },
      }));
      setCardStatus((prev) => ({ ...prev, [claim.id]: 'error' }));
      return;
    }

    const clickId = getOrCreateClickId(claim.id);
    setCardStatus((prev) => ({ ...prev, [claim.id]: 'saving' }));
    setCardErrors((prev) => ({ ...prev, [claim.id]: null }));

    try {
      await resolveAbstainedClaim(
        claim.id,
        chosen,
        claim.normalizedUnit || claim.unit,
        reasonCheck.note,
        {
          reasonCategory: reasonCheck.category,
          expectedVersion: claim.version,
          clickId,
        }
      );
      setReopenedCards((prev) => {
        if (!prev.has(claim.id)) return prev;
        const next = new Set(prev);
        next.delete(claim.id);
        return next;
      });
      setCardStatus((prev) => ({ ...prev, [claim.id]: 'saved' }));
      resetClickId(claim.id);
    } catch (err) {
      setCardErrorFromException(claim.id, err, 'Could not resolve field.');
    }
  };

  const handleSelectSealFlush = async (claim: Claim) => {
    if (!sealPlanChoice.trim()) {
      setCardErrors((prev) => ({
        ...prev,
        [claim.id]: { message: 'Choose a value before confirming.' },
      }));
      setCardStatus((prev) => ({ ...prev, [claim.id]: 'error' }));
      return;
    }

    const reasonCheck = validateEngineeringReason(sealPlanReason, sealPlanCategory, true);
    if (!reasonCheck.ok) {
      setCardErrors((prev) => ({
        ...prev,
        [claim.id]: { message: reasonCheck.error ?? 'Enter a valid engineering reason.' },
      }));
      setCardStatus((prev) => ({ ...prev, [claim.id]: 'error' }));
      return;
    }

    const clickId = getOrCreateClickId(claim.id);
    setCardStatus((prev) => ({ ...prev, [claim.id]: 'saving' }));
    setCardErrors((prev) => ({ ...prev, [claim.id]: null }));

    try {
      await selectSealFlush(claim.id, sealPlanChoice, reasonCheck.note, {
        reasonCategory: reasonCheck.category,
        expectedVersion: claim.version,
        clickId,
      });
      setReopenedCards((prev) => {
        if (!prev.has(claim.id)) return prev;
        const next = new Set(prev);
        next.delete(claim.id);
        return next;
      });
      setCardStatus((prev) => ({ ...prev, [claim.id]: 'saved' }));
      resetClickId(claim.id);
    } catch (err) {
      setCardErrorFromException(claim.id, err, 'Could not save seal flush plan.');
    }
  };

  const handleRevertClaim = async (claim: Claim) => {
    const clickId = getOrCreateClickId(`${claim.id}-revert`);
    setCardStatus((prev) => ({ ...prev, [claim.id]: 'saving' }));
    setCardErrors((prev) => ({ ...prev, [claim.id]: null }));
    try {
      await revertClaim(claim.id, { expectedVersion: claim.version, clickId });
      setReopenedCards((prev) => {
        if (!prev.has(claim.id)) return prev;
        const next = new Set(prev);
        next.delete(claim.id);
        return next;
      });
      setCardStatus((prev) => ({ ...prev, [claim.id]: 'idle' }));
      resetClickId(`${claim.id}-revert`);
    } catch (err) {
      setCardErrorFromException(claim.id, err, 'Could not revert field.');
    }
  };

  const handleApproveMds = async () => {
    if (approving) return;
    setApproving(true);
    setApproveError(null);
    const clickId = getOrCreateClickId('approve-mds');
    try {
      await approveMds({ clickId });
      resetClickId('approve-mds');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not approve MDS.';
      setApproveError(msg);
      addToast('error', msg);
    } finally {
      setApproving(false);
    }
  };

  const handleRerunStale = async () => {
    if (rerunningStale) return;
    setRerunningStale(true);
    try {
      await rerunStaleItemsOnly();
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Could not re-evaluate stale items.');
    } finally {
      setRerunningStale(false);
    }
  };

  const handleUpdateRule = async (
    ruleId: string,
    patch: { enabled?: boolean; paramValue?: number; clauseVerified?: boolean }
  ) => {
    try {
      await updateRule(ruleId, patch);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Could not update rule.');
    }
  };

  const renderCardError = (claimId: string) => {
    const err = cardErrors[claimId];
    if (!err) return null;
    return (
      <div
        role="alert"
        className="rounded-[2px] border px-3 py-2 text-[11px] space-y-1.5"
        style={{
          color: 'var(--status-deviating)',
          backgroundColor: 'var(--status-deviating-bg)',
          borderColor: 'var(--status-deviating-border)',
        }}
      >
        <div className="font-semibold">{err.message}</div>
        {err.hint && <div className="text-[var(--text)]">{err.hint}</div>}
        <div className="flex flex-wrap items-center justify-between gap-2">
          {err.requestId ? (
            <span className="font-mono text-[10px] text-[var(--text-muted)]">
              Ref: {err.requestId}
            </span>
          ) : (
            <span />
          )}
          {err.isVersionConflict && (
            <button
              type="button"
              onClick={() => void handleReloadLatest(claimId)}
              className="dsf-btn-secondary inline-flex items-center gap-1 rounded-[2px] px-3 py-1 text-[11px] font-medium"
            >
              <RefreshCw className="h-3 w-3" />
              <span>Reload latest</span>
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h2 className="font-serif-editorial text-4xl sm:text-5xl text-[var(--text)]">
            2. Review &amp; <em>approve.</em>
          </h2>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            {project?.tag ?? 'P-101A'} · {project?.clientName ?? 'Clearwater Chemical Works'} · Click any value to inspect &ldquo;Why this value?&rdquo; or trace it directly on the source document. Resolve every blocker before approving.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={!approvalReadiness.canApprove || approving}
            onClick={() => void handleApproveMds()}
            className="dsf-btn-primary inline-flex items-center gap-1.5 rounded-[2px] px-5 py-2.5 text-xs disabled:opacity-45"
          >
            {approving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ShieldCheck className="h-4 w-4" />
            )}
            <span>
              {approval.approved
                ? `Approved by ${approval.approvedBy}`
                : approving
                  ? 'Approving...'
                  : 'Approve Mechanical Data Sheet'}
            </span>
          </button>

          {approval.approved && (
            <button
              type="button"
              onClick={() => setActivePage('evaluate')}
              className="dsf-btn-secondary inline-flex items-center gap-1.5 rounded-[2px] px-4 py-2.5 text-xs font-medium"
            >
              <span>Next: Evaluate Vendors</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {approveError && (
        <div
          role="alert"
          className="rounded-[2px] border px-4 py-2.5 text-xs font-medium"
          style={{
            color: 'var(--status-deviating)',
            backgroundColor: 'var(--status-deviating-bg)',
            borderColor: 'var(--status-deviating-border)',
          }}
        >
          {approveError}
        </div>
      )}

      {/* Stale Banner when any claim is stale */}
      {staleClaimIds.size > 0 && (
        <section
          className="dsf-surface-card p-4 flex flex-wrap items-center justify-between gap-3 border"
          style={{
            backgroundColor: 'var(--status-stale-bg)',
            borderColor: 'var(--status-stale-border)',
          }}
        >
          <div className="flex items-start gap-2.5 text-xs">
            <AlertTriangle
              className="h-4 w-4 shrink-0 mt-0.5"
              style={{ color: 'var(--status-stale)' }}
            />
            <div>
              <div className="font-semibold text-[var(--text)]">
                {staleClaimIds.size} item{staleClaimIds.size === 1 ? '' : 's'} became Stale after a change
              </div>
              <p className="text-[var(--text-muted)] mt-0.5">
                Approval is paused until stale derived items are re-evaluated.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={rerunningStale}
            onClick={() => void handleRerunStale()}
            className="dsf-btn-primary inline-flex items-center gap-1.5 rounded-[2px] px-4 py-2 text-xs disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${rerunningStale ? 'animate-spin' : ''}`} />
            <span>{rerunningStale ? 'Re-evaluating...' : 'Re-evaluate stale items'}</span>
          </button>
        </section>
      )}

      {/* Approval Readiness Gate Summary */}
      <section className="dsf-surface-card p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-sm">
              <span className="font-semibold text-[var(--text)]">Approval Readiness Gate:</span>
              <span
                className="font-mono text-base font-bold tabular-nums"
                style={{
                  color:
                    approvalReadiness.readiness === 100
                      ? 'var(--status-compliant)'
                      : 'var(--accent)',
                }}
              >
                {animatedReadiness === null ? 'No items yet' : `${animatedReadiness}%`}
              </span>
              <button
                type="button"
                onClick={() => setFormulaInfoOpen((v) => !v)}
                title={APPROVAL_READINESS_FORMULA_TOOLTIP}
                aria-label="How Approval Readiness is calculated"
                className="inline-flex items-center gap-1 rounded-[2px] p-1 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]"
              >
                <Info className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="text-xs text-[var(--text-muted)] tabular-nums">
              {approvalReadiness.required === 0
                ? 'No required items loaded yet.'
                : `${approvalReadiness.resolved} of ${approvalReadiness.required} required items resolved`}
            </div>
          </div>

          {approval.approved ? (
            <span
              className="inline-flex items-center gap-1 rounded-[2px] border px-2.5 py-1 text-[11px] font-semibold"
              style={{
                color: 'var(--status-compliant)',
                backgroundColor: 'var(--status-compliant-bg)',
                borderColor: 'var(--status-compliant-border)',
              }}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>
                Signed by {approval.approvedBy} (
                {approval.approvedAt ? new Date(approval.approvedAt).toLocaleString() : ''})
              </span>
            </span>
          ) : (
            <span className="text-xs text-[var(--text-muted)]">
              {approvalReadiness.required === 0
                ? 'Ingest a Process Data Sheet to begin.'
                : approvalReadiness.blockers.length === 0
                  ? 'All blockers cleared — ready for engineer sign-off.'
                  : `${approvalReadiness.blockers.length} blocker${approvalReadiness.blockers.length === 1 ? '' : 's'} must be resolved before approval.`}
            </span>
          )}
        </div>

        {/* Readiness Progress Bar */}
        <div className="h-2 w-full rounded-[2px] bg-[var(--surface-subtle)] border border-[var(--border)] overflow-hidden">
          <div
            className="h-full rounded-[2px] transition-all duration-300"
            style={{
              width: `${approvalReadiness.readiness ?? 0}%`,
              backgroundColor:
                approvalReadiness.readiness === 100 ? 'var(--status-compliant)' : 'var(--accent)',
            }}
          />
        </div>

        {formulaInfoOpen && (
          <div className="rounded-[2px] border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-[11px] text-[var(--text-muted)]">
            {APPROVAL_READINESS_FORMULA_TOOLTIP}
          </div>
        )}

        {approvalReadiness.blockers.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {approvalReadiness.blockers.map((b, i) => (
              <button
                key={`${b.claimId}-${i}`}
                type="button"
                onClick={() => b.claimId && jumpToClaim(b.claimId)}
                className="inline-flex items-center gap-1.5 rounded-[2px] border px-3 py-1 text-[11px] font-medium hover:opacity-90"
                style={{
                  color: 'var(--status-unclear)',
                  backgroundColor: 'var(--status-unclear-bg)',
                  borderColor: 'var(--status-unclear-border)',
                }}
              >
                <AlertTriangle className="h-3 w-3 shrink-0" />
                <span className="font-semibold">{b.label}:</span>
                <span className="truncate max-w-[260px] text-[var(--text)]">{b.message}</span>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Two-Pane Review Workbench */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Pane: MDS Claims & Inline Resolution */}
        <div className="xl:col-span-7 space-y-4">
          {visibleClaims.length === 0 ? (
            <div className="dsf-surface-card p-8 text-center text-xs text-[var(--text-muted)] space-y-3">
              <p>No datasheet fields loaded for {project?.tag ?? 'this project'} yet.</p>
              <button
                type="button"
                onClick={() => setActivePage('ingest')}
                className="dsf-btn-primary rounded-[2px] px-4 py-2 text-xs"
              >
                Go to Step 1: Ingest
              </button>
            </div>
          ) : (
            visibleClaims.map((claim) => {
              const isSelected = highlightedClaim?.id === claim.id;
              const isEditing = editingClaimId === claim.id;
              const isReopened = reopenedCards.has(claim.id);
              const status = cardStatus[claim.id] ?? 'idle';
              const isCardSaving = status === 'saving';
              const plainStatus = derivePlainMdsStatus(claim);
              const isPopulated = claim.value !== null && String(claim.value).trim() !== '';

              const hasConflictOptions = Boolean(
                claim.conflictOptions && claim.conflictOptions.length > 0
              );
              const showConflictResolver =
                hasConflictOptions && (!claim.selectedConflictId || isReopened);
              const showConflictResolvedSummary =
                hasConflictOptions && Boolean(claim.selectedConflictId) && !isReopened && !isEditing;

              const isAbstained = claim.state === 'abstained' || claim.mdsStatus === 'abstained';
              const showAbstainedResolver =
                isAbstained ||
                (isReopened && Boolean(claim.candidates && claim.candidates.length > 0));

              const isMissingSealFlush =
                claim.id === 'pds-seal-flush' && (claim.status === 'missing' || !isPopulated);
              const showSealFlushResolver =
                claim.id === 'pds-seal-flush' && (isMissingSealFlush || isReopened) && !isEditing;

              const showGenericResolvedSummary =
                !showConflictResolver &&
                !showConflictResolvedSummary &&
                !showAbstainedResolver &&
                !showSealFlushResolver &&
                !isEditing &&
                Boolean(claim.manualOverrideReason);

              const suggestion = !dismissedSuggestions.has(claim.id)
                ? decisionSuggestions[claim.id]
                : undefined;
              const paramDef = getParamDef(claim.id);

              // Live reason validation checks for counters
              const conflictCat = conflictCategories[claim.id] || REASON_CATEGORIES[0];
              const conflictNote = conflictReasons[claim.id] ?? '';
              const conflictReasonCheck = validateEngineeringReason(conflictNote, conflictCat, true);

              const abstainCat = abstainCategories[claim.id] || REASON_CATEGORIES[3];
              const abstainNote = abstainReasons[claim.id] ?? '';
              const abstainReasonCheck = validateEngineeringReason(abstainNote, abstainCat, true);

              const sealReasonCheck = validateEngineeringReason(
                sealPlanReason,
                sealPlanCategory,
                true
              );

              const editReasonCheck = validateEngineeringReason(editReason, editCategory, true);

              const selectedConflictObj = claim.conflictOptions?.find(
                (o) => o.id === claim.selectedConflictId
              );

              return (
                <div
                  key={claim.id}
                  id={`claim-card-${claim.id}`}
                  onClick={() => setHighlightedClaimId(claim.id)}
                  className={`dsf-surface-card p-4 space-y-3 transition-colors cursor-pointer ${
                    isSelected ? 'ring-1 ring-[var(--accent)] border-[var(--accent)]' : ''
                  }`}
                >
                  {/* Top row */}
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[var(--text)]">
                          {claim.label}
                        </span>
                        <PlainMdsStatusBadge status={plainStatus} compact />
                        {status === 'saved' && (
                          <span
                            className="inline-flex items-center gap-1 rounded-[2px] border px-2 py-0.5 text-[10px] font-semibold"
                            style={{
                              color: 'var(--status-compliant)',
                              backgroundColor: 'var(--status-compliant-bg)',
                              borderColor: 'var(--status-compliant-border)',
                            }}
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            <span>Saved</span>
                          </span>
                        )}
                        {claim.emptyReasonCode && (
                          <span
                            className="rounded-[2px] border px-2 py-0.5 font-mono text-[10px] font-semibold"
                            style={{
                              color: 'var(--status-unclear)',
                              backgroundColor: 'var(--status-unclear-bg)',
                              borderColor: 'var(--status-unclear-border)',
                            }}
                          >
                            {claim.emptyReasonCode}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-[11px] font-mono text-[var(--text-muted)]">
                        {claim.section} · {claim.source.doc} p.{claim.source.page}
                        {claim.source.row ? ` · ${claim.source.row}` : ''}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {isPopulated ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openWhyPopover({ kind: 'claim', claim }, e.currentTarget);
                          }}
                          className="rounded-[2px] border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-3 py-1 font-mono text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] transition-colors"
                          title="Click to inspect Why this value?"
                        >
                          {claim.normalizedValue ?? claim.value} {claim.normalizedUnit || claim.unit}
                        </button>
                      ) : (
                        <span className="rounded-[2px] border border-dashed border-[var(--border-strong)] px-3 py-1 font-mono text-xs text-[var(--text-muted)]">
                          Empty
                        </span>
                      )}

                      {isPopulated && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openWhyPopover({ kind: 'claim', claim }, e.currentTarget);
                          }}
                          aria-label={`Why this value for ${claim.label}`}
                          className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--accent)]"
                        >
                          <HelpCircle className="h-4 w-4" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setHighlightedClaimId(claim.id);
                        }}
                        aria-label={`Highlight ${claim.label} on document`}
                        title="Show on document"
                        className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--accent)]"
                      >
                        <Eye className="h-4 w-4" />
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (isEditing) setEditingClaimId(null);
                          else startEdit(claim);
                        }}
                        aria-label={`Edit ${claim.label}`}
                        className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>

                      {claim.manualOverrideReason && (
                        <button
                          type="button"
                          disabled={isCardSaving}
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleRevertClaim(claim);
                          }}
                          aria-label={`Revert ${claim.label}`}
                          title="Revert to extracted value"
                          className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--status-stale)] disabled:opacity-45"
                        >
                          <RotateCcw className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Empty / Abstained Reason Label */}
                  {claim.emptyReasonText && (
                    <div className="rounded-[2px] border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--text)]">
                      {claim.emptyReasonText}
                    </div>
                  )}

                  {/* Consequence Sentence */}
                  {claim.consequence && (
                    <div
                      title={CONSEQUENCE_TOOLTIP_NOTE}
                      className="rounded-[2px] border px-3 py-2 text-xs"
                      style={{
                        color: 'var(--text)',
                        backgroundColor: 'var(--status-unclear-bg)',
                        borderColor: 'var(--status-unclear-border)',
                      }}
                    >
                      <span className="font-semibold" style={{ color: 'var(--status-unclear)' }}>
                        Possible consequence:{' '}
                      </span>
                      <span>{claim.consequence}</span>
                    </div>
                  )}

                  {/* Decision Memory Suggestion Card */}
                  {suggestion && showConflictResolver && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="rounded-[2px] border border-[var(--accent)]/40 bg-[var(--accent-soft)] p-3 text-xs space-y-2"
                    >
                      <div className="flex items-start gap-2">
                        <Brain className="h-4 w-4 text-[var(--accent)] shrink-0 mt-0.5" />
                        <div className="flex-1 text-[var(--text)] leading-relaxed">
                          <div className="font-semibold text-[var(--accent)]">
                            Decision Memory Suggestion
                          </div>
                          <p className="mt-0.5">{suggestion.bannerText}</p>
                        </div>
                      </div>

                      {suggestion.canOneClickApply && suggestion.resolvedOptionId ? (
                        <div className="flex flex-wrap items-center gap-2 pl-6">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedConflictOption((prev) => ({
                                ...prev,
                                [claim.id]: suggestion.resolvedOptionId!,
                              }));
                              setConflictCategories((prev) => ({
                                ...prev,
                                [claim.id]: 'Applied from earlier decision',
                              }));
                              setConflictReasons((prev) => ({
                                ...prev,
                                [claim.id]: `Applied from earlier decision on ${suggestion.memory.pumpTag} by ${suggestion.memory.engineerName}`,
                              }));
                              setAppliedMemoryByClaim((prev) => ({
                                ...prev,
                                [claim.id]: suggestion.memory.id,
                              }));
                              setCardErrors((prev) => ({ ...prev, [claim.id]: null }));
                              resetClickId(claim.id);
                            }}
                            className="dsf-btn-primary rounded-[2px] px-3.5 py-1 text-[11px]"
                          >
                            Yes — pre-fill ({suggestion.resolvedValueDisplay})
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDismissedSuggestions((prev) => new Set(prev).add(claim.id))
                            }
                            className="dsf-btn-secondary rounded-[2px] px-3.5 py-1 text-[11px]"
                          >
                            No — decide separately
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-2 pl-6">
                          <span className="text-[11px] text-[var(--text-muted)]">
                            Manual entry shown for reference only (never auto-copied across pumps).
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setDismissedSuggestions((prev) => new Set(prev).add(claim.id))
                            }
                            className="text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text)]"
                          >
                            Dismiss
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Resolved Conflict Summary (with Change decision button) */}
                  {showConflictResolvedSummary && selectedConflictObj && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="rounded-[2px] border px-3 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2"
                      style={{
                        backgroundColor: 'var(--status-compliant-bg)',
                        borderColor: 'var(--status-compliant-border)',
                      }}
                    >
                      <div className="space-y-0.5 text-[var(--text)]">
                        <div className="font-semibold flex items-center gap-1.5">
                          <CheckCircle2
                            className="h-3.5 w-3.5 shrink-0"
                            style={{ color: 'var(--status-compliant)' }}
                          />
                          <span>
                            Resolved by {engineerName}: {selectedConflictObj.value}{' '}
                            {selectedConflictObj.unit}, {selectedConflictObj.source}.
                          </span>
                        </div>
                        {claim.manualOverrideReason && (
                          <div className="text-[11px] text-[var(--text-muted)] pl-5">
                            Reason: {claim.manualOverrideReason}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => reopenDecisionCard(claim)}
                        className="dsf-btn-secondary rounded-[2px] px-3 py-1 text-[11px] font-medium shrink-0"
                      >
                        Change decision
                      </button>
                    </div>
                  )}

                  {/* Generic Resolved Decision Summary (Viscosity / Seal Flush / Manual Override) */}
                  {showGenericResolvedSummary && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="rounded-[2px] border px-3 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2"
                      style={{
                        backgroundColor: 'var(--status-compliant-bg)',
                        borderColor: 'var(--status-compliant-border)',
                      }}
                    >
                      <div className="space-y-0.5 text-[var(--text)]">
                        <div className="font-semibold flex items-center gap-1.5">
                          <CheckCircle2
                            className="h-3.5 w-3.5 shrink-0"
                            style={{ color: 'var(--status-compliant)' }}
                          />
                          <span>
                            Resolved by {engineerName}: {claim.normalizedValue ?? claim.value}{' '}
                            {claim.normalizedUnit || claim.unit}.
                          </span>
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)] pl-5">
                          Reason: {claim.manualOverrideReason}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => reopenDecisionCard(claim)}
                        className="dsf-btn-secondary rounded-[2px] px-3 py-1 text-[11px] font-medium shrink-0"
                      >
                        Change decision
                      </button>
                    </div>
                  )}

                  {/* Conflict Resolution Controls */}
                  {showConflictResolver && claim.conflictOptions && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="rounded-[2px] border border-[var(--border-strong)] bg-[var(--surface-subtle)] p-3 space-y-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="font-semibold text-[var(--text)]">
                          Resolve Document Conflict — Choose Governing Value
                        </div>
                        {isReopened && (
                          <button
                            type="button"
                            onClick={() =>
                              setReopenedCards((prev) => {
                                const next = new Set(prev);
                                next.delete(claim.id);
                                return next;
                              })
                            }
                            className="text-[11px] text-[var(--text-muted)] hover:text-[var(--text)]"
                          >
                            Cancel
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {claim.conflictOptions.map((opt) => {
                          const active = selectedConflictOption[claim.id] === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              disabled={isCardSaving}
                              onClick={() => {
                                setSelectedConflictOption((prev) => ({
                                  ...prev,
                                  [claim.id]: opt.id,
                                }));
                                setCardErrors((prev) => ({ ...prev, [claim.id]: null }));
                                resetClickId(claim.id);
                              }}
                              className={`rounded-[2px] border p-2.5 text-left transition-colors ${
                                active
                                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                                  : 'border-[var(--border)] bg-[var(--bg-elevated)] hover:border-[var(--border-strong)]'
                              }`}
                            >
                              <div className="font-mono font-semibold text-[var(--text)]">
                                {opt.value} {opt.unit}
                              </div>
                              <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                                {opt.label}
                              </div>
                              <div className="text-[10px] font-mono text-[var(--text-muted)]">
                                {opt.source}
                              </div>
                            </button>
                          );
                        })}
                      </div>

                      {!selectedConflictOption[claim.id] && (
                        <div className="text-[11px] font-medium text-[var(--status-unclear)]">
                          Choose a value above to govern this field.
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                        <select
                          aria-label={`Reason category for ${claim.label}`}
                          value={conflictCat}
                          disabled={isCardSaving}
                          onChange={(e) => {
                            setConflictCategories((prev) => ({
                              ...prev,
                              [claim.id]: e.target.value,
                            }));
                            setCardErrors((prev) => ({ ...prev, [claim.id]: null }));
                            resetClickId(claim.id);
                          }}
                          className="sm:col-span-4 rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                        >
                          {REASON_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>

                        <input
                          type="text"
                          value={conflictNote}
                          disabled={isCardSaving}
                          onChange={(e) => {
                            setConflictReasons((prev) => ({
                              ...prev,
                              [claim.id]: e.target.value,
                            }));
                            setCardErrors((prev) => ({ ...prev, [claim.id]: null }));
                            resetClickId(claim.id);
                          }}
                          placeholder="e.g., Footnote gives the upset condition, so it governs"
                          aria-label={`Reason for resolving ${claim.label}`}
                          className="sm:col-span-5 rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                        />

                        <button
                          type="button"
                          disabled={isCardSaving}
                          onClick={() => void handleResolveConflict(claim)}
                          className="sm:col-span-3 dsf-btn-primary inline-flex items-center justify-center gap-1.5 rounded-[2px] px-4 py-1.5 text-xs disabled:opacity-50"
                        >
                          {isCardSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                          <span>{isCardSaving ? 'Saving...' : 'Confirm choice'}</span>
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                        <span>
                          Reason rule: category + at least 10 characters and 3 words (no filler like
                          &ldquo;done&rdquo;, &ldquo;ok&rdquo;, &ldquo;asdf&rdquo;).
                        </span>
                        <span
                          className="font-mono tabular-nums"
                          style={{
                            color: conflictReasonCheck.ok
                              ? 'var(--status-compliant)'
                              : 'var(--text-muted)',
                          }}
                        >
                          {conflictReasonCheck.charCount}/{conflictReasonCheck.minChars} chars ·{' '}
                          {conflictReasonCheck.wordCount}/{conflictReasonCheck.minWords} words
                        </span>
                      </div>

                      {renderCardError(claim.id)}
                    </div>
                  )}

                  {/* Abstained / Selectable Candidates Resolution */}
                  {showAbstainedResolver && !isEditing && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="rounded-[2px] border border-[var(--border-strong)] bg-[var(--surface-subtle)] p-3 space-y-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="font-semibold text-[var(--text)]">
                          Confirm Abstained Value (System refused to guess)
                        </div>
                        {isReopened && !isAbstained && (
                          <button
                            type="button"
                            onClick={() =>
                              setReopenedCards((prev) => {
                                const next = new Set(prev);
                                next.delete(claim.id);
                                return next;
                              })
                            }
                            className="text-[11px] text-[var(--text-muted)] hover:text-[var(--text)]"
                          >
                            Cancel
                          </button>
                        )}
                      </div>

                      {claim.candidates && claim.candidates.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          <span className="text-[11px] text-[var(--text-muted)] self-center">
                            Candidates:
                          </span>
                          {claim.candidates.map((cand) => (
                            <button
                              key={cand}
                              type="button"
                              disabled={isCardSaving}
                              onClick={() => {
                                setAbstainValues((prev) => ({ ...prev, [claim.id]: cand }));
                                setCardErrors((prev) => ({ ...prev, [claim.id]: null }));
                                resetClickId(claim.id);
                              }}
                              className={`rounded-[2px] border px-3 py-1 font-mono text-[11px] font-semibold transition-colors ${
                                abstainValues[claim.id] === cand
                                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                                  : 'border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text)] hover:border-[var(--accent)]'
                              }`}
                            >
                              {cand}
                            </button>
                          ))}
                        </div>
                      )}

                      {!(abstainValues[claim.id] ?? '').trim() && (
                        <div className="text-[11px] font-medium text-[var(--status-unclear)]">
                          Choose a value or enter a verified figure below.
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                        <input
                          type="text"
                          value={abstainValues[claim.id] ?? ''}
                          disabled={isCardSaving}
                          onChange={(e) => {
                            setAbstainValues((prev) => ({ ...prev, [claim.id]: e.target.value }));
                            setCardErrors((prev) => ({ ...prev, [claim.id]: null }));
                            resetClickId(claim.id);
                          }}
                          placeholder="Chosen value"
                          aria-label={`Chosen value for ${claim.label}`}
                          className="sm:col-span-3 rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 py-1.5 font-mono text-xs text-[var(--text)]"
                        />

                        <select
                          aria-label={`Reason category for ${claim.label}`}
                          value={abstainCat}
                          disabled={isCardSaving}
                          onChange={(e) => {
                            setAbstainCategories((prev) => ({
                              ...prev,
                              [claim.id]: e.target.value,
                            }));
                            setCardErrors((prev) => ({ ...prev, [claim.id]: null }));
                            resetClickId(claim.id);
                          }}
                          className="sm:col-span-3 rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs text-[var(--text)]"
                        >
                          {REASON_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>

                        <input
                          type="text"
                          value={abstainNote}
                          disabled={isCardSaving}
                          onChange={(e) => {
                            setAbstainReasons((prev) => ({ ...prev, [claim.id]: e.target.value }));
                            setCardErrors((prev) => ({ ...prev, [claim.id]: null }));
                            resetClickId(claim.id);
                          }}
                          placeholder="e.g., Lab report confirms 3.2 cP at operating temperature"
                          aria-label={`Reason for resolving ${claim.label}`}
                          className="sm:col-span-4 rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs text-[var(--text)]"
                        />

                        <button
                          type="button"
                          disabled={isCardSaving}
                          onClick={() => void handleResolveAbstained(claim)}
                          className="sm:col-span-2 dsf-btn-primary inline-flex items-center justify-center gap-1 rounded-[2px] px-3 py-1.5 text-xs disabled:opacity-50"
                        >
                          {isCardSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                          <span>{isCardSaving ? 'Saving...' : 'Confirm'}</span>
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                        <span>
                          Reason rule: category + at least 10 characters and 3 words.
                        </span>
                        <span
                          className="font-mono tabular-nums"
                          style={{
                            color: abstainReasonCheck.ok
                              ? 'var(--status-compliant)'
                              : 'var(--text-muted)',
                          }}
                        >
                          {abstainReasonCheck.charCount}/{abstainReasonCheck.minChars} chars ·{' '}
                          {abstainReasonCheck.wordCount}/{abstainReasonCheck.minWords} words
                        </span>
                      </div>

                      {renderCardError(claim.id)}
                    </div>
                  )}

                  {/* Quick Seal Flush Selector when blank or reopened */}
                  {showSealFlushResolver && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="rounded-[2px] border border-[var(--border-strong)] bg-[var(--surface-subtle)] p-3 space-y-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="font-semibold text-[var(--text)]">
                          Specify Seal Flush Plan
                        </div>
                        {isReopened && !isMissingSealFlush && (
                          <button
                            type="button"
                            onClick={() =>
                              setReopenedCards((prev) => {
                                const next = new Set(prev);
                                next.delete(claim.id);
                                return next;
                              })
                            }
                            className="text-[11px] text-[var(--text-muted)] hover:text-[var(--text)]"
                          >
                            Cancel
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {SEAL_FLUSH_OPTIONS.map((plan) => (
                          <button
                            key={plan}
                            type="button"
                            disabled={isCardSaving}
                            onClick={() => {
                              setSealPlanChoice(plan);
                              setCardErrors((prev) => ({ ...prev, [claim.id]: null }));
                              resetClickId(claim.id);
                            }}
                            className={`rounded-[2px] border px-3 py-1 text-[11px] font-medium ${
                              sealPlanChoice === plan
                                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                                : 'border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text-muted)]'
                            }`}
                          >
                            {plan}
                          </button>
                        ))}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                        <select
                          aria-label="Reason category for Seal Flush Plan"
                          value={sealPlanCategory}
                          disabled={isCardSaving}
                          onChange={(e) => {
                            setSealPlanCategory(e.target.value);
                            setCardErrors((prev) => ({ ...prev, [claim.id]: null }));
                            resetClickId(claim.id);
                          }}
                          className="sm:col-span-4 rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs text-[var(--text)]"
                        >
                          {REASON_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>

                        <input
                          type="text"
                          value={sealPlanReason}
                          disabled={isCardSaving}
                          onChange={(e) => {
                            setSealPlanReason(e.target.value);
                            setCardErrors((prev) => ({ ...prev, [claim.id]: null }));
                            resetClickId(claim.id);
                          }}
                          placeholder="Reason for flush plan (min. 10 chars, 3 words)"
                          aria-label="Reason for Seal Flush Plan"
                          className="sm:col-span-5 rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs text-[var(--text)]"
                        />

                        <button
                          type="button"
                          disabled={isCardSaving}
                          onClick={() => void handleSelectSealFlush(claim)}
                          className="sm:col-span-3 dsf-btn-primary inline-flex items-center justify-center gap-1.5 rounded-[2px] px-4 py-1.5 text-xs disabled:opacity-50"
                        >
                          {isCardSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                          <span>{isCardSaving ? 'Saving...' : `Apply ${sealPlanChoice}`}</span>
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                        <span>Reason rule: category + at least 10 characters and 3 words.</span>
                        <span
                          className="font-mono tabular-nums"
                          style={{
                            color: sealReasonCheck.ok
                              ? 'var(--status-compliant)'
                              : 'var(--text-muted)',
                          }}
                        >
                          {sealReasonCheck.charCount}/{sealReasonCheck.minChars} chars ·{' '}
                          {sealReasonCheck.wordCount}/{sealReasonCheck.minWords} words
                        </span>
                      </div>

                      {renderCardError(claim.id)}
                    </div>
                  )}

                  {/* Inline Edit Form */}
                  {isEditing && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="rounded-[2px] border border-[var(--accent)]/40 bg-[var(--surface-subtle)] p-3 space-y-2.5 text-xs"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] text-[var(--text-muted)] mb-1">
                            Value
                          </label>
                          <input
                            type="text"
                            value={editValue}
                            disabled={isCardSaving}
                            onChange={(e) => {
                              setEditValue(e.target.value);
                              setCardErrors((prev) => ({ ...prev, [claim.id]: null }));
                              resetClickId(claim.id);
                            }}
                            className="w-full rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 py-1.5 font-mono text-xs text-[var(--text)]"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-[var(--text-muted)] mb-1">
                            Unit
                          </label>
                          <input
                            type="text"
                            value={editUnit}
                            disabled={isCardSaving}
                            onChange={(e) => {
                              setEditUnit(e.target.value);
                              setCardErrors((prev) => ({ ...prev, [claim.id]: null }));
                              resetClickId(claim.id);
                            }}
                            placeholder={paramDef.allowedUnits.join(', ') || 'unit'}
                            className="w-full rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 py-1.5 font-mono text-xs text-[var(--text)]"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                        <div className="sm:col-span-5">
                          <label className="block text-[11px] text-[var(--text-muted)] mb-1">
                            Reason category
                          </label>
                          <select
                            value={editCategory}
                            disabled={isCardSaving}
                            onChange={(e) => {
                              setEditCategory(e.target.value);
                              setCardErrors((prev) => ({ ...prev, [claim.id]: null }));
                              resetClickId(claim.id);
                            }}
                            className="w-full rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs text-[var(--text)]"
                          >
                            {REASON_CATEGORIES.map((cat) => (
                              <option key={cat} value={cat}>
                                {cat}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="sm:col-span-7">
                          <label className="block text-[11px] text-[var(--text-muted)] mb-1">
                            Reason (recorded in Decision Trail)
                          </label>
                          <input
                            type="text"
                            value={editReason}
                            disabled={isCardSaving}
                            onChange={(e) => {
                              setEditReason(e.target.value);
                              setCardErrors((prev) => ({ ...prev, [claim.id]: null }));
                              resetClickId(claim.id);
                            }}
                            placeholder="At least 10 characters and 3 words"
                            className="w-full rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs text-[var(--text)]"
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                        <label className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={confirmWarning}
                            disabled={isCardSaving}
                            onChange={(e) => setConfirmWarning(e.target.checked)}
                            className="accent-[var(--accent)]"
                          />
                          <span>Confirm out-of-range / plausibility warning if applicable</span>
                        </label>
                        <span
                          className="font-mono tabular-nums"
                          style={{
                            color: editReasonCheck.ok
                              ? 'var(--status-compliant)'
                              : 'var(--text-muted)',
                          }}
                        >
                          {editReasonCheck.charCount}/{editReasonCheck.minChars} chars ·{' '}
                          {editReasonCheck.wordCount}/{editReasonCheck.minWords} words
                        </span>
                      </div>

                      {renderCardError(claim.id)}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <div className="flex flex-wrap gap-1.5">
                          {!paramDef.critical && paramDef.allowOpenItem && (
                            <>
                              <button
                                type="button"
                                disabled={isCardSaving}
                                onClick={() => void handleMarkWaiver(claim, 'na')}
                                className="dsf-btn-secondary rounded-[2px] px-3 py-1 text-[11px] disabled:opacity-50"
                              >
                                Mark N/A
                              </button>
                              <button
                                type="button"
                                disabled={isCardSaving}
                                onClick={() => void handleMarkWaiver(claim, 'open')}
                                className="dsf-btn-secondary rounded-[2px] px-3 py-1 text-[11px] disabled:opacity-50"
                              >
                                Mark Open Item
                              </button>
                            </>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={isCardSaving}
                            onClick={() => setEditingClaimId(null)}
                            className="dsf-btn-secondary rounded-[2px] px-3 py-1 text-[11px]"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={isCardSaving}
                            onClick={() => void handleSaveEdit(claim)}
                            className="dsf-btn-primary inline-flex items-center gap-1.5 rounded-[2px] px-4 py-1 text-[11px] disabled:opacity-50"
                          >
                            {isCardSaving && <Loader2 className="h-3 w-3 animate-spin" />}
                            <span>{isCardSaving ? 'Saving...' : 'Save override'}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Display non-editing errors (e.g., Revert failure) */}
                  {!showConflictResolver &&
                    !showAbstainedResolver &&
                    !showSealFlushResolver &&
                    !isEditing &&
                    renderCardError(claim.id)}
                </div>
              );
            })
          )}

          {/* Collapsible Engineering Rule Studio */}
          {rules.length > 0 && (
            <section className="dsf-surface-card overflow-hidden">
              <button
                type="button"
                onClick={() => setRulesOpen((v) => !v)}
                className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-semibold text-[var(--text)] hover:bg-[var(--surface-subtle)]"
              >
                <span className="inline-flex items-center gap-2">
                  <Sliders className="h-3.5 w-3.5 text-[var(--accent)]" />
                  <span>Engineering Rules &amp; Project Assumptions ({rules.length})</span>
                </span>
                {rulesOpen ? (
                  <ChevronDown className="h-4 w-4 text-[var(--text-muted)]" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-[var(--text-muted)]" />
                )}
              </button>

              {rulesOpen && (
                <div className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
                  {rules.map((r) => (
                    <div key={r.id} className="p-4 text-xs space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-mono font-bold text-[var(--accent)] mr-1.5">
                            {r.id}
                          </span>
                          <span className="font-semibold text-[var(--text)]">{r.name}</span>
                          <span
                            className="ml-2 rounded-[2px] border px-2 py-0.5 text-[10px] font-semibold"
                            style={
                              r.clauseVerified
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
                            {r.clauseVerified ? `Verified · ${r.clauseTag}` : 'Project assumption'}
                          </span>
                        </div>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={r.enabled}
                            onChange={(e) =>
                              void handleUpdateRule(r.id, { enabled: e.target.checked })
                            }
                            className="accent-[var(--accent)]"
                          />
                          <span className="text-[11px] text-[var(--text-muted)]">Enabled</span>
                        </label>
                      </div>

                      <div className="font-mono text-[11px] text-[var(--text-muted)]">
                        {r.expression}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                        {r.paramLabel && r.paramValue !== undefined ? (
                          <div className="flex items-center gap-2">
                            <label className="text-[11px] text-[var(--text-muted)]">
                              {r.paramLabel}:
                            </label>
                            <input
                              type="number"
                              min={r.minParam}
                              max={r.maxParam}
                              step={r.stepParam ?? 1}
                              value={r.paramValue}
                              onChange={(e) =>
                                void handleUpdateRule(r.id, { paramValue: Number(e.target.value) })
                              }
                              className="w-20 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-2 py-0.5 font-mono text-xs text-[var(--text)]"
                            />
                            <span className="font-mono text-[11px] text-[var(--text-muted)]">
                              {r.paramUnit}
                            </span>
                          </div>
                        ) : (
                          <span />
                        )}

                        <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] text-[var(--text-muted)]">
                          <input
                            type="checkbox"
                            checked={Boolean(r.clauseVerified)}
                            onChange={(e) =>
                              void handleUpdateRule(r.id, { clauseVerified: e.target.checked })
                            }
                            className="accent-[var(--accent)]"
                          />
                          <span>Mark clause verified ({r.clauseTag})</span>
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>

        {/* Right Pane: Sticky Source Document Viewer */}
        <div className="xl:col-span-5 xl:sticky xl:top-28">
          <SourceDocumentViewer
            documents={documents}
            claims={claims}
            highlightedClaim={highlightedClaim}
            onSelectClaim={(id) => setHighlightedClaimId(id)}
          />
        </div>
      </div>
    </div>
  );
}
