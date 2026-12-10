import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  FileText,
  Lock,
  Mail,
  MessageSquarePlus,
  Printer,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useAppState } from '../hooks/useAppState';
import { StatusBadge } from '../components/StatusBadge';
import { JargonTooltip } from '../components/JargonTooltip';
import { WhyCitationLink } from '../components/WhyCitationLink';
import {
  buildVendorClarificationEmailText,
  buildVendorClarificationRows,
} from '../../shared/vendorClarificationEmail';
import { CONSEQUENCE_TOOLTIP_NOTE } from '../../shared/consequences';

export function ExportPage() {
  const {
    session,
    project,
    activeProjectId,
    approval,
    approvalReadiness,
    vendors,
    evaluationCells,
    clarifications,
    clarificationDrafts,
    saveClarificationDraft,
    simulateVendorCReply,
    aiMode,
    setActivePage,
    setHighlightedClaimId,
    openWhyPopover,
  } = useAppState();

  const [selectedVendorId, setSelectedVendorId] = useState<string>('vendor-c');
  const [editMode, setEditMode] = useState<boolean>(false);
  const [customQuestions, setCustomQuestions] = useState<Record<string, string>>({});
  const [customOpeningByVendor, setCustomOpeningByVendor] = useState<Record<string, string>>({});
  const [customClosingByVendor, setCustomClosingByVendor] = useState<Record<string, string>>({});
  const [reviewedAtByVendor, setReviewedAtByVendor] = useState<Record<string, string | null>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [exportProgress, setExportProgress] = useState<string | null>(null);
  const [aiPolishing, setAiPolishing] = useState(false);
  const [draftSaving, setDraftSaving] = useState(false);
  const draftTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Hydrate persisted clarification drafts from SQLite whenever project or server drafts change
  useEffect(() => {
    const mergedQuestions: Record<string, string> = {};
    const mergedOpenings: Record<string, string> = {};
    const mergedClosings: Record<string, string> = {};
    const mergedReviewed: Record<string, string | null> = {};
    for (const [vid, draft] of Object.entries(clarificationDrafts)) {
      Object.assign(mergedQuestions, draft.customQuestions ?? {});
      if (draft.openingText !== null && draft.openingText !== undefined) {
        mergedOpenings[vid] = draft.openingText;
      }
      if (draft.closingText !== null && draft.closingText !== undefined) {
        mergedClosings[vid] = draft.closingText;
      }
      mergedReviewed[vid] = draft.reviewedAt ?? null;
    }
    setCustomQuestions(mergedQuestions);
    setCustomOpeningByVendor(mergedOpenings);
    setCustomClosingByVendor(mergedClosings);
    setReviewedAtByVendor(mergedReviewed);
  }, [clarificationDrafts, activeProjectId]);

  const scheduleDraftSave = (
    vendorId: string,
    patch: {
      customQuestions?: Record<string, string>;
      openingText?: string | null;
      closingText?: string | null;
      reviewed?: boolean;
    },
    immediate = false
  ) => {
    if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
    const run = async () => {
      setDraftSaving(true);
      try {
        await saveClarificationDraft(vendorId, patch);
      } finally {
        setDraftSaving(false);
      }
    };
    if (immediate) {
      void run();
    } else {
      draftTimerRef.current = setTimeout(() => {
        void run();
      }, 450);
    }
  };

  useEffect(() => {
    return () => {
      if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
    };
  }, []);

  const currentVendor = useMemo(
    () => vendors.find((v) => v.id === selectedVendorId) ?? vendors[0] ?? null,
    [vendors, selectedVendorId]
  );

  const emailRows = useMemo(() => {
    if (!currentVendor) return [];
    return buildVendorClarificationRows(currentVendor, evaluationCells, customQuestions);
  }, [currentVendor, evaluationCells, customQuestions]);

  if (!approval.approved) {
    return (
      <div className="dsf-surface-card p-10 text-center space-y-5">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-[2px] bg-[var(--accent-soft)] text-[var(--accent)]">
          <Lock className="h-7 w-7" />
        </div>
        <div>
          <h2 className="font-serif-editorial text-3xl text-[var(--text)]">
            Export &amp; clarifications <em>locked.</em>
          </h2>
          <p className="mt-2 mx-auto max-w-lg text-sm text-[var(--text-muted)] leading-relaxed">
            Approve the Mechanical Data Sheet in Step 2 before drafting vendor clarification emails or exporting the Technical Bid Evaluation bundle.
          </p>
        </div>

        {approvalReadiness.blockers.length > 0 && (
          <div className="mx-auto max-w-xl text-left rounded-[2px] border border-[var(--border)] bg-[var(--surface-subtle)] p-4 space-y-2">
            <div className="text-xs font-semibold text-[var(--text)]">
              Remaining approval blockers ({approvalReadiness.blockers.length}):
            </div>
            {approvalReadiness.blockers.slice(0, 5).map((b, i) => (
              <button
                key={`${b.claimId}-${i}`}
                type="button"
                onClick={() => {
                  if (b.claimId) setHighlightedClaimId(b.claimId);
                  setActivePage('review');
                }}
                className="flex w-full items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] px-3 py-2 text-xs hover:border-[var(--accent)]"
              >
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--status-unclear)' }} />
                <span className="font-semibold text-[var(--text)]">{b.label}:</span>
                <span className="text-[var(--text-muted)] truncate">{b.message}</span>
              </button>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={() => setActivePage('review')}
          className="dsf-btn-primary inline-flex items-center gap-2 rounded-[2px] px-6 py-2.5 text-xs"
        >
          <span>Return to Step 2: Review &amp; Approve</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    );
  }

  const deviations = evaluationCells
    .filter((c) => c.status === 'deviating' || c.status === 'unclear' || c.status === 'missing')
    .map((c) => {
      const severity: 'High' | 'Medium' | 'Low' =
        c.reasonCode === 'MAT_MISMATCH' ||
        c.reasonCode === 'MOTOR_UNDERSIZED' ||
        c.reasonCode === 'SCOPE_EXCLUDED'
          ? 'High'
          : c.status === 'unclear' || c.reasonCode === 'MARGIN_BELOW'
            ? 'Medium'
            : 'Low';
      return { ...c, severity };
    });

  const activeVendorId = currentVendor?.id ?? 'vendor-c';
  const reviewedTimestamp = reviewedAtByVendor[activeVendorId] ?? null;
  const isReviewed = Boolean(reviewedTimestamp);

  const emailDraft = currentVendor
    ? buildVendorClarificationEmailText({
        projectTag: project?.tag ?? 'P-101A',
        vendor: currentVendor,
        rows: emailRows,
        engineerName: session.name,
        opening: customOpeningByVendor[activeVendorId],
        closing: customClosingByVendor[activeVendorId],
      })
    : { subject: '', body: '' };

  const handleCopy = (text: string, id: string) => {
    if (!isReviewed) return;
    void navigator.clipboard?.writeText(text);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(null), 1600);
  };

  const handlePolishWithAi = async () => {
    if (!currentVendor || emailRows.length === 0) return;
    setAiPolishing(true);
    try {
      const res = await fetch('/api/ai/phrase', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'DataSheetFlow' },
        body: JSON.stringify({
          task: 'email',
          context: JSON.stringify(emailRows),
          prompt: `Polish the opening paragraph for this vendor clarification email concisely while keeping every number and tag exact: ${emailDraft.body.split('\n\n')[0]}`,
        }),
      });
      const data = await res.json();
      if (!data.fallback && data.text) {
        setCustomOpeningByVendor((prev) => ({ ...prev, [activeVendorId]: data.text }));
        scheduleDraftSave(activeVendorId, { openingText: data.text }, true);
      }
    } catch {
      // keep deterministic template
    } finally {
      setAiPolishing(false);
    }
  };

  const downloadFromServer = async (format: 'pdf' | 'csv' | 'md', fallbackFilename: string) => {
    setExportProgress(`Generating ${format.toUpperCase()} on server...`);
    try {
      const res = await fetch(`/api/projects/${activeProjectId}/export?format=${format}`, {
        credentials: 'include',
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: 'Export blocked' }));
        setExportProgress(err.error || 'Export failed.');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fallbackFilename;
      a.click();
      URL.revokeObjectURL(url);
      setExportProgress(`Downloaded ${fallbackFilename}`);
      window.setTimeout(() => setExportProgress(null), 2400);
    } catch {
      setExportProgress('Network error downloading export bundle.');
    }
  };

  const tqC01 = clarifications.find((q) => q.id === 'TQ-C-01');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-serif-editorial text-4xl sm:text-5xl text-[var(--text)]">
              4. Export &amp; <em>clarify.</em>
            </h2>
            <WhyCitationLink sourceIds={['S28', 'S29', 'S30']} topic="Audit & TBE pack references" />
          </div>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            Vendor-specific clarification email drafts (every Unclear &amp; Missing cell per vendor), engineer sign-off gate before copying or mailing, Deviation Register, and export pack.
          </p>
        </div>

        {/* One-Click Audit & TBE Export Pack */}
        <div className="no-print flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void downloadFromServer('pdf', 'DataSheetFlow-TBE-Pack.pdf')}
            className="dsf-btn-primary inline-flex items-center gap-1.5 rounded-[2px] px-4 py-2 text-xs"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download PDF Pack</span>
          </button>
          <button
            type="button"
            onClick={() => void downloadFromServer('csv', 'DataSheetFlow-TBE-Matrix.csv')}
            className="dsf-btn-secondary inline-flex items-center gap-1.5 rounded-[2px] px-3.5 py-2 text-xs font-medium"
          >
            <Download className="h-3.5 w-3.5" />
            <span>CSV Matrix</span>
          </button>
          <button
            type="button"
            onClick={() => void downloadFromServer('md', 'DataSheetFlow-TBE-Pack.md')}
            className="dsf-btn-secondary inline-flex items-center gap-1.5 rounded-[2px] px-3.5 py-2 text-xs font-medium"
          >
            <FileText className="h-3.5 w-3.5" />
            <span>Markdown Pack</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="dsf-btn-secondary inline-flex items-center gap-1.5 rounded-[2px] px-3.5 py-2 text-xs font-medium"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Print</span>
          </button>
        </div>
      </div>

      {exportProgress && (
        <div
          className="rounded-[2px] border px-4 py-2.5 text-xs font-medium"
          style={{
            color: 'var(--status-compliant)',
            backgroundColor: 'var(--status-compliant-bg)',
            borderColor: 'var(--status-compliant-border)',
          }}
        >
          {exportProgress}
        </div>
      )}

      {/* STEP 7: Vendor-Specific Clarification Email Drafts */}
      <section className="dsf-surface-card p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-semibold text-[var(--text)]">
                Vendor Clarification Email Drafts
              </h3>
              <span
                className="rounded-[2px] border px-2.5 py-0.5 text-[11px] font-semibold"
                style={{
                  color: 'var(--status-unclear)',
                  backgroundColor: 'var(--status-unclear-bg)',
                  borderColor: 'var(--status-unclear-border)',
                }}
              >
                Draft, not sent
              </span>
            </div>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              One tab per vendor gathering every Unclear and Missing cell for that vendor only. Internal matrix links and possible consequences stay out of the email text.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Vendor clarification tabs"
            className="flex items-center gap-1 rounded-[2px] border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5"
          >
            {vendors.map((v) => {
              const count = evaluationCells.filter(
                (c) => c.vendorId === v.id && (c.status === 'unclear' || c.status === 'missing')
              ).length;
              const active = activeVendorId === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedVendorId(v.id)}
                  className={`inline-flex items-center gap-1.5 rounded-[2px] px-3.5 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-[var(--surface-strong)] text-[var(--text)] border border-[var(--border-strong)] shadow-xs'
                      : 'text-[var(--text-muted)] hover:text-[var(--text)] border border-transparent'
                  }`}
                >
                  <span>{v.shortName}</span>
                  <span className="rounded-[2px] bg-[var(--bg-elevated)] px-1.5 py-0.2 font-mono text-[10px]">
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Structured Clarification Table (with internal-only consequence/cell reference kept outside email) */}
        {emailRows.length === 0 ? (
          <div
            className="rounded-[2px] border p-6 text-center text-xs"
            style={{
              color: 'var(--status-compliant)',
              backgroundColor: 'var(--status-compliant-bg)',
              borderColor: 'var(--status-compliant-border)',
            }}
          >
            <CheckCircle2 className="mx-auto h-6 w-6 mb-2" />
            <div className="font-semibold text-[var(--text)]">
              No Unclear or Missing cells for {currentVendor?.shortName}
            </div>
            <p className="mt-1 text-[var(--text-muted)]">
              No clarification questions are needed for this vendor right now.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-[2px] border border-[var(--border)]">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-[var(--bg-elevated)] text-[var(--text-muted)]">
                <tr className="border-b border-[var(--border)]">
                  <th className="py-2.5 px-3 font-semibold">MDS Tag</th>
                  <th className="py-2.5 px-3 font-semibold">Requirement</th>
                  <th className="py-2.5 px-3 font-semibold">Offer Says</th>
                  <th className="py-2.5 px-3 font-semibold min-w-[260px]">Question (included in email)</th>
                  <th className="py-2.5 px-3 font-semibold min-w-[200px]">
                    Internal Review Note
                    <span className="block text-[10px] font-normal">Excluded from email</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {emailRows.map((row) => {
                  const sourceCell = evaluationCells.find(
                    (c) => c.vendorId === row.vendorId && c.requirementId === row.requirementId
                  );
                  return (
                    <tr key={row.rowKey}>
                      <td className="py-3 px-3 align-top font-mono font-semibold text-[var(--accent)] whitespace-nowrap">
                        <div>{row.mdsTag}</div>
                        <div className="mt-1">
                          <StatusBadge status={row.status} compact />
                        </div>
                      </td>
                      <td className="py-3 px-3 align-top text-[var(--text)]">{row.requirement}</td>
                      <td className="py-3 px-3 align-top font-mono text-[11px] text-[var(--text-muted)]">
                        {row.offerSays}
                      </td>
                      <td className="py-3 px-3 align-top">
                        <textarea
                          rows={2}
                          value={row.question}
                          onChange={(e) => {
                            const val = e.target.value;
                            const nextAll = { ...customQuestions, [row.rowKey]: val };
                            setCustomQuestions(nextAll);
                            const vendorQuestions: Record<string, string> = {};
                            for (const [k, v] of Object.entries(nextAll)) {
                              if (k.startsWith(`${activeVendorId}:`)) vendorQuestions[k] = v;
                            }
                            scheduleDraftSave(activeVendorId, { customQuestions: vendorQuestions });
                          }}
                          aria-label={`Edit question for ${row.mdsTag}`}
                          className="w-full rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-2 text-xs text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                        />
                      </td>
                      <td className="py-3 px-3 align-top space-y-1.5 bg-[var(--surface-subtle)]/50">
                        {row.consequence && (
                          <div
                            title={CONSEQUENCE_TOOLTIP_NOTE}
                            className="text-[11px] text-[var(--text-muted)] leading-snug"
                          >
                            <strong className="text-[var(--status-unclear)]">
                              Possible consequence:
                            </strong>{' '}
                            {row.consequence}
                          </div>
                        )}
                        {sourceCell && currentVendor && (
                          <button
                            type="button"
                            onClick={(e) =>
                              openWhyPopover(
                                {
                                  kind: 'vendor_cell',
                                  cell: sourceCell,
                                  vendorName: currentVendor.shortName,
                                },
                                e.currentTarget
                              )
                            }
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent)] hover:underline"
                          >
                            <ExternalLink className="h-3 w-3" />
                            <span>Inspect matrix cell</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Email Preview + Edit + Sign-Off Gate */}
        <div className="rounded-[2px] border border-[var(--border)] bg-[var(--surface-subtle)] p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-[var(--text)]">
                Email Draft for {currentVendor?.name}
              </div>
              <div className="text-[11px] font-mono text-[var(--text-muted)] mt-0.5">
                Subject: {emailDraft.subject}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setEditMode((v) => !v)}
                className="dsf-btn-secondary inline-flex items-center gap-1.5 rounded-[2px] px-3 py-1.5 text-xs font-medium"
              >
                <Edit3 className="h-3.5 w-3.5" />
                <span>{editMode ? 'Done editing' : 'Edit'}</span>
              </button>

              {emailRows.length > 0 && aiMode === 'AI on: two readers' && (
                <button
                  type="button"
                  disabled={aiPolishing}
                  onClick={() => void handlePolishWithAi()}
                  className="dsf-btn-secondary inline-flex items-center gap-1.5 rounded-[2px] border-[var(--accent)] px-3 py-1.5 text-xs font-medium text-[var(--accent)] disabled:opacity-50"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>{aiPolishing ? 'Polishing...' : 'Polish with AI'}</span>
                </button>
              )}
            </div>
          </div>

          {editMode && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[11px] text-[var(--text-muted)] mb-1">
                  Opening paragraph
                </label>
                <textarea
                  rows={3}
                  value={
                    customOpeningByVendor[activeVendorId] ??
                    `Dear ${currentVendor?.name} Engineering Team,\n\nDuring our technical evaluation of your proposal for ${project?.tag ?? 'P-101A'}, please clarify the following ${emailRows.length} item(s) where information is unclear or not stated against our Mechanical Data Sheet:`
                  }
                  onChange={(e) => {
                    const val = e.target.value;
                    setCustomOpeningByVendor((prev) => ({
                      ...prev,
                      [activeVendorId]: val,
                    }));
                    scheduleDraftSave(activeVendorId, { openingText: val });
                  }}
                  className="w-full rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-2.5 text-xs text-[var(--text)]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[var(--text-muted)] mb-1">
                  Closing paragraph
                </label>
                <textarea
                  rows={3}
                  value={
                    customClosingByVendor[activeVendorId] ??
                    `Please reply with written confirmation and supporting certificates referencing each MDS tag above.\n\nBest regards,\n${session.name}\nProcess Engineer`
                  }
                  onChange={(e) => {
                    const val = e.target.value;
                    setCustomClosingByVendor((prev) => ({
                      ...prev,
                      [activeVendorId]: val,
                    }));
                    scheduleDraftSave(activeVendorId, { closingText: val });
                  }}
                  className="w-full rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-2.5 text-xs text-[var(--text)]"
                />
              </div>
            </div>
          )}

          <pre className="whitespace-pre-wrap rounded-[2px] border border-[var(--border)] bg-[var(--bg-elevated)] p-4 text-xs font-sans leading-relaxed text-[var(--text)]">
            {emailDraft.body}
          </pre>

          {/* Mandatory Engineer Review Sign-Off Checkbox before Copy / Open in mail */}
          <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[var(--border)]">
            <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={isReviewed}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setReviewedAtByVendor((prev) => ({
                    ...prev,
                    [activeVendorId]: checked ? new Date().toISOString() : null,
                  }));
                  scheduleDraftSave(activeVendorId, { reviewed: checked }, true);
                }}
                className="accent-[var(--accent)] h-4 w-4"
              />
              <span className="font-semibold text-[var(--text)]">
                Reviewed by {session.name}
              </span>
              {reviewedTimestamp && (
                <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--status-compliant)]">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>{new Date(reviewedTimestamp).toLocaleTimeString()}</span>
                </span>
              )}
              {draftSaving && (
                <span className="text-[11px] text-[var(--text-muted)]">Saving...</span>
              )}
            </label>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!isReviewed}
                onClick={() => handleCopy(`Subject: ${emailDraft.subject}\n\n${emailDraft.body}`, activeVendorId)}
                className="dsf-btn-secondary inline-flex items-center gap-1.5 rounded-[2px] px-4 py-1.5 text-xs font-medium disabled:opacity-40"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>{copiedId === activeVendorId ? 'Copied!' : 'Copy'}</span>
              </button>

              {isReviewed ? (
                <a
                  href={`mailto:?subject=${encodeURIComponent(emailDraft.subject)}&body=${encodeURIComponent(emailDraft.body)}`}
                  className="dsf-btn-primary inline-flex items-center gap-1.5 rounded-[2px] px-4 py-1.5 text-xs"
                >
                  <Mail className="h-3.5 w-3.5" />
                  <span>Open in mail</span>
                </a>
              ) : (
                <button
                  type="button"
                  disabled
                  title="Check 'Reviewed by Elena Vance' to enable"
                  className="dsf-btn-primary inline-flex items-center gap-1.5 rounded-[2px] px-4 py-1.5 text-xs opacity-40 cursor-not-allowed"
                >
                  <Mail className="h-3.5 w-3.5" />
                  <span>Open in mail</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Closed-Loop Clarification Simulator Banner */}
      <div className="dsf-surface-card border-[var(--accent)]/40 bg-[var(--accent-soft)] p-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <MessageSquarePlus className="h-4 w-4 text-[var(--accent)]" />
              <span className="text-sm font-semibold text-[var(--text)]">
                Closed-Loop Clarifications
              </span>
              {tqC01 && (
                <StatusBadge
                  status={tqC01.status === 'Closed' ? 'compliant' : 'unclear'}
                  labelOverride={`TQ-C-01: ${tqC01.status}`}
                  compact
                />
              )}
            </div>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              {tqC01?.status === 'Closed'
                ? 'Vendor C reply ingested: temperature rating confirmed at 110 °C. Only that row re-evaluated (Unclear → Compliant) and vendor scores updated.'
                : 'Simulate receiving a signed vendor clarification email where Vendor C confirms a 110 °C temperature rating. DataSheetFlow re-evaluates only that row.'}
            </p>
          </div>

          <button
            type="button"
            disabled={tqC01?.status === 'Closed'}
            onClick={() => void simulateVendorCReply()}
            className="dsf-btn-primary inline-flex items-center gap-1.5 rounded-[2px] px-5 py-2 text-xs disabled:opacity-50 shrink-0"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>
              {tqC01?.status === 'Closed'
                ? 'Vendor C Reply Applied'
                : 'Simulate Vendor C Reply (Confirms 110 °C)'}
            </span>
          </button>
        </div>
      </div>

      {/* Deviation Register grouped by Severity */}
      <section className="dsf-surface-card p-5">
        <h3 className="text-base font-semibold text-[var(--text)]">
          <JargonTooltip term="Deviation Register" inlineLabel="Deviation Register" /> (Grouped by Severity)
        </h3>
        <div className="mt-4 space-y-4">
          {(['High', 'Medium', 'Low'] as const).map((sev) => {
            const items = deviations.filter((d) => d.severity === sev);
            if (items.length === 0) return null;
            return (
              <div key={sev}>
                <div className="mb-2 flex items-center gap-2 text-xs font-semibold">
                  <StatusBadge
                    status={sev === 'High' ? 'deviating' : sev === 'Medium' ? 'unclear' : 'missing'}
                    labelOverride={`${sev} Severity (${items.length})`}
                    compact
                  />
                </div>
                <div className="overflow-x-auto rounded-[2px] border border-[var(--border)]">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-[var(--bg-elevated)] text-[var(--text-muted)]">
                      <tr>
                        <th className="py-2 px-3 font-semibold">Vendor</th>
                        <th className="py-2 px-3 font-semibold">Requirement</th>
                        <th className="py-2 px-3 font-semibold">Required vs Offered</th>
                        <th className="py-2 px-3 font-semibold">Recommended Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {items.map((item) => (
                        <tr key={`${item.vendorId}-${item.requirementId}`}>
                          <td className="py-2.5 px-3 font-semibold text-[var(--text)]">
                            {item.vendorId.toUpperCase()}
                          </td>
                          <td className="py-2.5 px-3 text-[var(--text)]">
                            <div>{item.requirementLabel}</div>
                            <div className="font-mono text-[10px] text-[var(--text-muted)]">
                              {item.reasonCode}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px] text-[var(--text)]">
                            Req: {item.requiredDisplay} · Off: {item.offeredDisplay}
                          </td>
                          <td className="py-2.5 px-3 text-[var(--text-muted)]">
                            {item.minComplianceAction ?? item.explanation}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
