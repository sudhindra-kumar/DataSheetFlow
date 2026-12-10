import React, { useEffect, useMemo } from 'react';
import {
  AlertTriangle,
  BookCheck,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  Info,
  ShieldAlert,
  X,
  XCircle,
} from 'lucide-react';
import { useAppState } from '../hooks/useAppState';
import {
  DATA_TIERS,
  isLinkableUrl,
  REFERENCE_SOURCES,
  TEST_DOCUMENTS,
  type ReferenceStatus,
} from '../../shared/referencesData';
import type { ReferenceSourceDTO, TestDocumentDTO } from '../types/datasheet';

function StatusChip({ status }: { status: ReferenceStatus }) {
  const styles: Record<ReferenceStatus, { color: string; bg: string; border: string; Icon: typeof CheckCircle2 }> = {
    Verified: {
      color: 'var(--status-compliant)',
      bg: 'var(--status-compliant-bg)',
      border: 'var(--status-compliant-border)',
      Icon: CheckCircle2,
    },
    Opened: {
      color: 'var(--status-unclear)',
      bg: 'var(--status-unclear-bg)',
      border: 'var(--status-unclear-border)',
      Icon: Clock,
    },
    Rejected: {
      color: 'var(--status-deviating)',
      bg: 'var(--status-deviating-bg)',
      border: 'var(--status-deviating-border)',
      Icon: XCircle,
    },
    Unverified: {
      color: 'var(--status-missing)',
      bg: 'var(--status-missing-bg)',
      border: 'var(--status-missing-border)',
      Icon: Info,
    },
  };
  const { color, bg, border, Icon } = styles[status];
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold"
      style={{ color, backgroundColor: bg, borderColor: border }}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>{status}</span>
    </span>
  );
}

export function ReferenceCitationDrawer({
  onJumpToReferences,
}: {
  onJumpToReferences?: () => void;
}) {
  const {
    session,
    citationDrawer,
    closeCitationDrawer,
    referencesData,
    setActivePage,
    setReferencesTab,
  } = useAppState();

  useEffect(() => {
    if (!citationDrawer.open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeCitationDrawer();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [citationDrawer.open, closeCitationDrawer]);

  const { matchedSources, matchedDocs } = useMemo(() => {
    const ids = new Set(citationDrawer.sourceIds.map((s) => s.toUpperCase()));
    const liveSources: ReferenceSourceDTO[] =
      referencesData?.sources ??
      REFERENCE_SOURCES.map((s) => ({
        ...s,
        noLinkNote: s.noLinkNote ?? null,
        caution: s.caution ?? null,
        status: 'Unverified' as ReferenceStatus,
        version: 1,
        lastCheckedAt: null,
        lastLinkStatus: null,
        lastLinkDetail: null,
        latestCheck: null,
        history: [],
      }));

    const liveDocs: TestDocumentDTO[] =
      referencesData?.documentCatalogue ??
      TEST_DOCUMENTS.map((d) => ({
        ...d,
        runCount: 0,
        lastRunAt: null,
        lastRunDocId: null,
      }));

    return {
      matchedSources: liveSources.filter((s) => ids.has(s.id.toUpperCase())),
      matchedDocs: liveDocs.filter((d) => ids.has(d.id.toUpperCase())),
    };
  }, [citationDrawer.sourceIds, referencesData]);

  if (!citationDrawer.open) return null;

  const openFullReferences = () => {
    closeCitationDrawer();
    if (onJumpToReferences) {
      onJumpToReferences();
    } else if (session) {
      setReferencesTab(matchedDocs.length > 0 && matchedSources.length === 0 ? 'documents' : 'sources');
      setActivePage('references');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Source Citations Drawer"
      onClick={closeCitationDrawer}
    >
      <div
        className="dsf-surface-strong h-full w-full max-w-lg flex flex-col rounded-none border-l border-[var(--border-strong)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border)] p-5">
          <div className="flex items-start gap-2.5">
            <BookCheck className="h-5 w-5 text-[var(--accent)] mt-0.5 shrink-0" />
            <div>
              <h2 className="text-base font-semibold text-[var(--text)]">
                Sources &amp; Evidence{citationDrawer.topic ? ` · ${citationDrawer.topic}` : ''}
              </h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Every external claim stays Unverified until a signed-in team member opens and confirms the source.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeCitationDrawer}
            aria-label="Close citations drawer"
            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-3.5">
          {matchedSources.map((src) => {
            const hasLink = isLinkableUrl(src.url);
            return (
              <div
                key={src.id}
                className="rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)] p-4 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-2 py-0.5 font-mono text-xs font-bold text-[var(--accent)]">
                      {src.id}
                    </span>
                    <span className="text-[11px] font-medium text-[var(--text-muted)]">
                      {src.kind} · {src.publisher}
                    </span>
                  </div>
                  <StatusChip status={src.status} />
                </div>

                <h3 className="text-sm font-semibold text-[var(--text)] leading-snug">{src.title}</h3>
                <p className="text-xs text-[var(--text-muted)] leading-relaxed">{src.supports}</p>

                {src.vendorClaim && (
                  <div
                    className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium"
                    style={{
                      color: 'var(--status-stale)',
                      backgroundColor: 'var(--status-stale-bg)',
                      borderColor: 'var(--status-stale-border)',
                    }}
                  >
                    <ShieldAlert className="h-3 w-3 shrink-0" />
                    <span>Vendor claim, not independently verified</span>
                  </div>
                )}

                {src.caution && (
                  <div
                    className="flex items-start gap-2 rounded-xl border p-2.5 text-[11px]"
                    style={{
                      color: 'var(--status-unclear)',
                      backgroundColor: 'var(--status-unclear-bg)',
                      borderColor: 'var(--status-unclear-border)',
                    }}
                  >
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                    <span>{src.caution}</span>
                  </div>
                )}

                {src.latestCheck && (
                  <div className="text-[11px] text-[var(--text-muted)] font-mono">
                    Last check: {src.latestCheck.reviewerName} ({src.latestCheck.role}) ·{' '}
                    {new Date(src.latestCheck.checkedAt).toLocaleDateString()}
                  </div>
                )}

                <div className="pt-1 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)]">
                  {hasLink ? (
                    <a
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent)] hover:underline"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Open source</span>
                    </a>
                  ) : (
                    <span
                      className="inline-flex items-center gap-1.5 text-[11px] font-medium"
                      style={{ color: 'var(--status-unclear)' }}
                    >
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      <span>No link retrieved, look up before citing</span>
                    </span>
                  )}
                </div>
              </div>
            );
          })}

          {matchedDocs.map((doc) => {
            const tierDef = DATA_TIERS.find((t) => t.tier === doc.tier);
            return (
              <div
                key={doc.id}
                className="rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)] p-4 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-2 py-0.5 font-mono text-xs font-bold text-[var(--accent)]">
                    {doc.id} (Source {doc.sourceId})
                  </span>
                  <span className="rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-2 py-0.5 font-mono text-[11px] text-[var(--text)]">
                    Tier {doc.tier} · {tierDef?.shortLabel}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text)]">
                  <FileText className="h-4 w-4 text-[var(--accent)] shrink-0" />
                  <span>{doc.title}</span>
                </div>
                <p className="text-xs text-[var(--text-muted)]">
                  <strong className="text-[var(--text)]">Offers:</strong> {doc.offers}
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  <strong className="text-[var(--text)]">Used for:</strong> {doc.usedFor}
                </p>
                <div className="text-[11px] font-mono text-[var(--text-muted)]">
                  {doc.runCount > 0
                    ? `Run in app: ${doc.runCount}x (last ${doc.lastRunAt ? new Date(doc.lastRunAt).toLocaleDateString() : ''})`
                    : 'Run in app: none yet'}
                </div>
              </div>
            );
          })}

          {matchedSources.length === 0 && matchedDocs.length === 0 && (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)] p-4 text-xs text-[var(--text-muted)]">
              No matching source IDs were found in the verified reference list.
            </div>
          )}
        </div>

        <div className="border-t border-[var(--border)] bg-[var(--bg-elevated)] p-4 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={closeCitationDrawer}
            className="dsf-btn-secondary rounded-full px-4 py-2 text-xs font-medium"
          >
            Close
          </button>
          {session && (
            <button
              type="button"
              onClick={openFullReferences}
              className="dsf-btn-primary inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs"
            >
              <BookCheck className="h-3.5 w-3.5" />
              <span>Open References and Proof</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
