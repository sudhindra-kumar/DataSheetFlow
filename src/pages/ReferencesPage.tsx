import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookCheck,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileText,
  History,
  Info,
  Link2,
  Printer,
  RefreshCw,
  Search,
  ShieldAlert,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { useAppState, type ReferencesTabKey } from '../hooks/useAppState';
import {
  DATA_TIERS,
  isLinkableUrl,
  REFERENCE_KINDS,
  type DataTierCode,
  type EvidenceStrength,
  type LinkCheckStatus,
  type ReferenceStatus,
} from '../../shared/referencesData';
import type { ReferenceSourceDTO } from '../types/datasheet';

function StatusBadge({ status }: { status: ReferenceStatus }) {
  const cfg: Record<
    ReferenceStatus,
    { color: string; bg: string; border: string; Icon: typeof CheckCircle2 }
  > = {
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
  const { color, bg, border, Icon } = cfg[status];
  return (
    <span
      className="inline-flex items-center gap-1 rounded-[2px] border px-2.5 py-0.5 text-[11px] font-semibold"
      style={{ color, backgroundColor: bg, borderColor: border }}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>{status}</span>
    </span>
  );
}

function LinkStatusBadge({ status, detail }: { status: LinkCheckStatus | null; detail?: string | null }) {
  if (!status) return null;
  const isOk = status === 'OK' || status === 'Redirected';
  const isBlockedOrTimeout = status === 'Blocked' || status === 'Timeout';
  const color = isOk
    ? 'var(--status-compliant)'
    : isBlockedOrTimeout
      ? 'var(--status-unclear)'
      : 'var(--status-deviating)';
  const bg = isOk
    ? 'var(--status-compliant-bg)'
    : isBlockedOrTimeout
      ? 'var(--status-unclear-bg)'
      : 'var(--status-deviating-bg)';
  const border = isOk
    ? 'var(--status-compliant-border)'
    : isBlockedOrTimeout
      ? 'var(--status-unclear-border)'
      : 'var(--status-deviating-border)';

  return (
    <div
      className="inline-flex items-center gap-1 rounded-[2px] border px-2 py-0.5 text-[10px] font-mono"
      style={{ color, backgroundColor: bg, borderColor: border }}
      title={detail ?? undefined}
    >
      <Link2 className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>
        {isBlockedOrTimeout
          ? `${status} — Could not be checked automatically, open it yourself`
          : `Link: ${status}`}
      </span>
    </div>
  );
}

function StrengthChip({ strength }: { strength: EvidenceStrength }) {
  const map: Record<EvidenceStrength, { color: string; bg: string; border: string }> = {
    Strong: {
      color: 'var(--status-compliant)',
      bg: 'var(--status-compliant-bg)',
      border: 'var(--status-compliant-border)',
    },
    Moderate: {
      color: 'var(--status-unclear)',
      bg: 'var(--status-unclear-bg)',
      border: 'var(--status-unclear-border)',
    },
    Weak: {
      color: 'var(--status-deviating)',
      bg: 'var(--status-deviating-bg)',
      border: 'var(--status-deviating-border)',
    },
    'Vendor statement': {
      color: 'var(--status-stale)',
      bg: 'var(--status-stale-bg)',
      border: 'var(--status-stale-border)',
    },
  };
  const st = map[strength];
  return (
    <span
      className="inline-flex items-center gap-1 rounded-[2px] border px-2.5 py-0.5 text-[11px] font-semibold"
      style={{ color: st.color, backgroundColor: st.bg, borderColor: st.border }}
    >
      {strength === 'Vendor statement' && <ShieldAlert className="h-3 w-3 shrink-0" />}
      <span>{strength}</span>
    </span>
  );
}

function ProgressRing({ verified, total }: { verified: number; total: number }) {
  const radius = 24;
  const circumference = 2 * Math.PI * radius;
  const pct = total > 0 ? Math.min(1, Math.max(0, verified / total)) : 0;
  const dashOffset = circumference * (1 - pct);

  return (
    <div className="flex items-center gap-3.5 rounded-[2px] border border-[var(--border)] bg-[var(--surface-subtle)] px-4 py-3">
      <div className="relative h-14 w-14 shrink-0">
        <svg className="h-14 w-14 -rotate-90" viewBox="0 0 60 60" aria-hidden="true">
          <circle
            cx="30"
            cy="30"
            r={radius}
            fill="none"
            stroke="var(--border-strong)"
            strokeWidth="5"
          />
          <circle
            cx="30"
            cy="30"
            r={radius}
            fill="none"
            stroke="var(--accent)"
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center font-mono text-xs font-bold text-[var(--text)]">
          {verified}/{total}
        </div>
      </div>
      <div>
        <div className="text-xs font-semibold text-[var(--text)]">
          {verified} of {total} sources verified by the team
        </div>
        <div className="text-[11px] text-[var(--text-muted)]">
          Counts only links opened and signed off by an engineer.
        </div>
      </div>
    </div>
  );
}

export function ReferencesPage() {
  const {
    session,
    referencesData,
    referencesLoading,
    referencesTab,
    setReferencesTab,
    submitReferenceCheck,
    runReferenceLinkCheck,
    updateDocumentTier,
    setActivePage,
    openCitationDrawer,
    addToast,
  } = useAppState();

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [moduleFilter, setModuleFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [tierFilter, setTierFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'id' | 'status' | 'type' | 'publisher'>('id');

  const [checkingLinks, setCheckingLinks] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [historySource, setHistorySource] = useState<ReferenceSourceDTO | null>(null);

  // Verification modal state
  const [editingSource, setEditingSource] = useState<ReferenceSourceDTO | null>(null);
  const [nextStatus, setNextStatus] = useState<ReferenceStatus>('Opened');
  const [checkNote, setCheckNote] = useState('');
  const [evidenceFile, setEvidenceFile] = useState<File | null>(null);
  const [savingCheck, setSavingCheck] = useState(false);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [savingTierDocId, setSavingTierDocId] = useState<string | null>(null);

  const sources = referencesData?.sources ?? [];
  const docCatalogue = referencesData?.documentCatalogue ?? [];
  const claimsEvidence = referencesData?.claimsEvidence ?? [];
  const loadedDocs = referencesData?.loadedDocuments ?? [];
  const progress = referencesData?.progress ?? { verifiedCount: 0, totalCount: sources.length || 34 };

  const moduleOptions = useMemo(() => {
    const set = new Set<string>();
    for (const s of sources) {
      for (const u of s.usedIn) set.add(u.label);
    }
    return Array.from(set).sort();
  }, [sources]);

  const filteredSources = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = sources.filter((s) => {
      if (typeFilter !== 'all' && s.kind !== typeFilter) return false;
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (moduleFilter !== 'all' && !s.usedIn.some((u) => u.label === moduleFilter)) return false;
      if (!q) return true;
      return (
        s.id.toLowerCase().includes(q) ||
        s.title.toLowerCase().includes(q) ||
        s.publisher.toLowerCase().includes(q) ||
        s.supports.toLowerCase().includes(q) ||
        (s.caution ?? '').toLowerCase().includes(q)
      );
    });
    list.sort((a, b) => {
      if (sortBy === 'status') return a.status.localeCompare(b.status);
      if (sortBy === 'type') return a.kind.localeCompare(b.kind);
      if (sortBy === 'publisher') return a.publisher.localeCompare(b.publisher);
      return Number(a.id.replace(/\D/g, '')) - Number(b.id.replace(/\D/g, ''));
    });
    return list;
  }, [sources, search, typeFilter, statusFilter, moduleFilter, sortBy]);

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return docCatalogue.filter((d) => {
      if (tierFilter !== 'all' && tierFilter !== 'Needs label' && d.tier !== tierFilter) return false;
      if (!q) return true;
      return (
        d.id.toLowerCase().includes(q) ||
        d.title.toLowerCase().includes(q) ||
        d.offers.toLowerCase().includes(q) ||
        d.usedFor.toLowerCase().includes(q) ||
        d.sourceId.toLowerCase().includes(q)
      );
    });
  }, [docCatalogue, search, tierFilter]);

  const filteredClaims = useMemo(() => {
    const q = search.trim().toLowerCase();
    return claimsEvidence.filter((c) => {
      if (!q) return true;
      return (
        c.claimId.toLowerCase().includes(q) ||
        c.claimText.toLowerCase().includes(q) ||
        c.whereUsed.toLowerCase().includes(q) ||
        c.limits.toLowerCase().includes(q) ||
        c.sourceIds.some((id) => id.toLowerCase().includes(q))
      );
    });
  }, [claimsEvidence, search]);

  const filteredLoadedDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return loadedDocs.filter((d) => {
      if (tierFilter === 'Needs label' && d.dataTier !== null) return false;
      if (tierFilter !== 'all' && tierFilter !== 'Needs label' && d.dataTier !== tierFilter) return false;
      if (!q) return true;
      return (
        d.filename.toLowerCase().includes(q) ||
        d.provenance.toLowerCase().includes(q) ||
        (d.contentHash ?? '').toLowerCase().includes(q)
      );
    });
  }, [loadedDocs, search, tierFilter]);

  const unlabelledCount = useMemo(
    () => loadedDocs.filter((d) => !d.dataTier).length,
    [loadedDocs]
  );

  const openMarkModal = (src: ReferenceSourceDTO) => {
    setEditingSource(src);
    setNextStatus(src.status === 'Unverified' ? 'Opened' : src.status);
    setCheckNote(src.latestCheck?.note ?? '');
    setEvidenceFile(null);
    setCheckError(null);
  };

  const handleSaveCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSource) return;
    setCheckError(null);

    if (nextStatus === 'Verified' && !isLinkableUrl(editingSource.url)) {
      setCheckError('Sources with "No link retrieved" cannot be marked Verified until a link is supplied.');
      return;
    }
    if (nextStatus === 'Rejected' && checkNote.trim().length < 10) {
      setCheckError('Provide at least 10 characters explaining why this source was rejected.');
      return;
    }

    setSavingCheck(true);
    try {
      await submitReferenceCheck({
        sourceId: editingSource.id,
        status: nextStatus,
        note: checkNote,
        expectedVersion: editingSource.version,
        evidenceFile,
      });
      setEditingSource(null);
    } catch (err) {
      setCheckError(err instanceof Error ? err.message : 'Could not save verification check.');
    } finally {
      setSavingCheck(false);
    }
  };

  const handleCopyCitation = (src: ReferenceSourceDTO) => {
    const text = `[${src.id}] ${src.title} — ${src.publisher}. ${src.url} (Status: ${src.status})`;
    void navigator.clipboard?.writeText(text);
    setCopiedId(src.id);
    window.setTimeout(() => setCopiedId(null), 1500);
    addToast('info', `Copied citation for ${src.id}`);
  };

  const handleCheckLinks = async () => {
    setCheckingLinks(true);
    try {
      await runReferenceLinkCheck();
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Could not check reference links.');
    } finally {
      setCheckingLinks(false);
    }
  };

  const triggerDownload = (format: 'csv' | 'md' | 'bib' | 'pdf') => {
    setExportOpen(false);
    const a = document.createElement('a');
    a.href = `/api/references/export?format=${format}`;
    a.download =
      format === 'pdf'
        ? 'DataSheetFlow-Citation-Sheet.pdf'
        : format === 'csv'
          ? 'DataSheetFlow-References.csv'
          : format === 'md'
            ? 'DataSheetFlow-References.md'
            : 'DataSheetFlow-References.bib.txt';
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const tabs: Array<{ key: ReferencesTabKey; label: string; count: number }> = [
    { key: 'sources', label: 'Sources', count: sources.length },
    { key: 'documents', label: 'Test documents', count: docCatalogue.length },
    { key: 'claims', label: 'Claims and evidence', count: claimsEvidence.length },
    { key: 'tiers', label: 'Data tiers', count: loadedDocs.length },
  ];

  return (
    <div className="space-y-6">
      {/* Header + Progress Ring */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[var(--accent)]">
            <BookCheck className="h-4 w-4" />
            <span>Evidence &amp; Provenance Registry</span>
          </div>
          <h2 className="mt-1 font-serif-editorial text-3xl sm:text-4xl text-[var(--text)]">
            References and <em>Proof</em>
          </h2>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Every external fact in this app points to a source you can open and check.
          </p>
        </div>

        <ProgressRing verified={progress.verifiedCount} total={progress.totalCount} />
      </div>

      {/* Honest Banner */}
      <div
        role="status"
        className="flex items-start gap-3 rounded-[2px] border p-4 text-xs sm:text-sm"
        style={{
          color: 'var(--status-unclear)',
          backgroundColor: 'var(--status-unclear-bg)',
          borderColor: 'var(--status-unclear-border)',
        }}
      >
        <Info className="h-4 w-4 shrink-0 mt-0.5" />
        <div className="text-[var(--text)] space-y-1">
          <div>
            <strong className="font-semibold">
              Sources were collected from public pages. Status stays Unverified until a team member opens the source and confirms it.
            </strong>{' '}
            <span className="text-[var(--text-muted)]">
              Vendor datasheets and promotional claims remain marked as Vendor claim, not independently verified. Every status update records reviewer identity and timestamp in the append-only Decision Trail.
            </span>
          </div>
          <div className="text-[11px] text-[var(--text-muted)]">
            <strong className="text-[var(--text)]">Possible consequence notes:</strong> Engineering note to be confirmed by the engineer. Material equivalency rules in this demo are a seed list, not an engineering standard.
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-2">
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="References and Proof sections">
          {tabs.map((t) => {
            const active = referencesTab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setReferencesTab(t.key)}
                className={`inline-flex items-center gap-2 rounded-[2px] px-4 py-2 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-[var(--primary)] text-[var(--accent-contrast)] shadow-xs'
                    : 'border border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                <span>{t.label}</span>
                <span
                  className={`rounded-[2px] px-1.5 py-0.5 font-mono text-[10px] ${
                    active ? 'bg-black/15 text-current' : 'bg-[var(--bg-elevated)] text-[var(--text-muted)]'
                  }`}
                >
                  {t.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={checkingLinks}
            onClick={() => void handleCheckLinks()}
            className="dsf-btn-secondary inline-flex items-center gap-1.5 rounded-[2px] px-3.5 py-2 text-xs font-medium disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${checkingLinks ? 'animate-spin' : ''}`} />
            <span>{checkingLinks ? 'Checking links...' : 'Check links'}</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="dsf-btn-secondary inline-flex items-center gap-1.5 rounded-[2px] px-3.5 py-2 text-xs font-medium"
          >
            <Printer className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Print sheet</span>
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setExportOpen((v) => !v)}
              aria-expanded={exportOpen}
              className="dsf-btn-primary inline-flex items-center gap-1.5 rounded-[2px] px-4 py-2 text-xs"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export list</span>
            </button>
            {exportOpen && (
              <div className="dsf-surface-strong absolute right-0 mt-2 w-52 p-1.5 z-40 space-y-0.5">
                <button
                  type="button"
                  onClick={() => triggerDownload('csv')}
                  className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs text-[var(--text)] hover:bg-[var(--surface-subtle)]"
                >
                  <span>CSV (all fields + status)</span>
                  <span className="font-mono text-[10px] text-[var(--text-muted)]">.csv</span>
                </button>
                <button
                  type="button"
                  onClick={() => triggerDownload('md')}
                  className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs text-[var(--text)] hover:bg-[var(--surface-subtle)]"
                >
                  <span>Markdown grouped by type</span>
                  <span className="font-mono text-[10px] text-[var(--text-muted)]">.md</span>
                </button>
                <button
                  type="button"
                  onClick={() => triggerDownload('bib')}
                  className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs text-[var(--text)] hover:bg-[var(--surface-subtle)]"
                >
                  <span>BibTeX-style citations</span>
                  <span className="font-mono text-[10px] text-[var(--text-muted)]">.txt</span>
                </button>
                <button
                  type="button"
                  onClick={() => triggerDownload('pdf')}
                  className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-semibold text-[var(--accent)] hover:bg-[var(--surface-subtle)]"
                >
                  <span>PDF Citation sheet</span>
                  <span className="font-mono text-[10px]">.pdf</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Toolbar: Search, Filters, Sort */}
      <div className="no-print dsf-surface-card p-3.5 flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by ID (S1, D-01), title, publisher, or topic..."
            aria-label="Search references"
            className="w-full rounded-[2px] border border-[var(--border)] bg-[var(--surface-subtle)] py-1.5 pl-8 pr-3 text-xs text-[var(--text)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
          />
        </div>

        {referencesTab === 'sources' && (
          <>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              aria-label="Filter by source type"
              className="rounded-[2px] border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs text-[var(--text)]"
            >
              <option value="all">All types</option>
              {REFERENCE_KINDS.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>

            <select
              value={moduleFilter}
              onChange={(e) => setModuleFilter(e.target.value)}
              aria-label="Filter by app module"
              className="rounded-[2px] border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs text-[var(--text)]"
            >
              <option value="all">All modules</option>
              {moduleOptions.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by verification status"
              className="rounded-[2px] border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs text-[var(--text)]"
            >
              <option value="all">All statuses</option>
              <option value="Unverified">Unverified</option>
              <option value="Opened">Opened</option>
              <option value="Verified">Verified</option>
              <option value="Rejected">Rejected</option>
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'id' | 'status' | 'type' | 'publisher')}
              aria-label="Sort sources"
              className="rounded-[2px] border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs text-[var(--text)]"
            >
              <option value="id">Sort: ID (S1–S34)</option>
              <option value="status">Sort: Status</option>
              <option value="type">Sort: Type</option>
              <option value="publisher">Sort: Publisher</option>
            </select>
          </>
        )}

        {(referencesTab === 'documents' || referencesTab === 'tiers') && (
          <select
            value={tierFilter}
            onChange={(e) => setTierFilter(e.target.value)}
            aria-label="Filter by data tier"
            className="rounded-[2px] border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs text-[var(--text)]"
          >
            <option value="all">All tiers</option>
            <option value="A">Tier A · Published original</option>
            <option value="B">Tier B · Modified copy</option>
            <option value="C">Tier C · Open dataset</option>
            <option value="D">Tier D · Synthetic</option>
            {referencesTab === 'tiers' && <option value="Needs label">Needs label</option>}
          </select>
        )}
      </div>

      {referencesLoading && sources.length === 0 ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="dsf-surface-card p-5 space-y-3">
              <div className="dsf-skeleton h-4 w-1/3" />
              <div className="dsf-skeleton h-5 w-4/5" />
              <div className="dsf-skeleton h-12 w-full" />
            </div>
          ))}
        </div>
      ) : null}

      {/* TAB A: SOURCES */}
      {referencesTab === 'sources' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredSources.map((src) => {
            const linkable = isLinkableUrl(src.url);
            return (
              <article
                key={src.id}
                className="dsf-surface-card dsf-surface-card-interactive p-5 flex flex-col justify-between gap-3 print-break-inside-avoid"
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-2.5 py-0.5 font-mono text-xs font-bold text-[var(--accent)]">
                        {src.id}
                      </span>
                      <span className="rounded-[2px] border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-muted)]">
                        {src.kind}
                      </span>
                    </div>
                    <StatusBadge status={src.status} />
                  </div>

                  <div>
                    <h3 className="text-sm font-semibold text-[var(--text)] leading-snug">
                      {src.title}
                    </h3>
                    <div className="text-xs font-medium text-[var(--text-muted)] mt-0.5">
                      {src.publisher}
                    </div>
                  </div>

                  <p className="text-xs text-[var(--text-muted)] leading-relaxed">{src.supports}</p>

                  {src.vendorClaim && (
                    <div
                      className="inline-flex items-center gap-1.5 rounded-[2px] border px-2.5 py-0.5 text-[11px] font-semibold"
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
                      className="flex items-start gap-2 rounded-[2px] border p-2.5 text-[11px]"
                      style={{
                        color: 'var(--status-unclear)',
                        backgroundColor: 'var(--status-unclear-bg)',
                        borderColor: 'var(--status-unclear-border)',
                      }}
                    >
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                      <span>
                        <strong>Caution:</strong> {src.caution}
                      </span>
                    </div>
                  )}

                  {!linkable && (
                    <div
                      className="flex items-start gap-2 rounded-[2px] border p-2.5 text-[11px]"
                      style={{
                        color: 'var(--status-unclear)',
                        backgroundColor: 'var(--status-unclear-bg)',
                        borderColor: 'var(--status-unclear-border)',
                      }}
                    >
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                      <div>
                        <strong>No link retrieved, look up before citing.</strong>
                        {src.noLinkNote ? ` ${src.noLinkNote}` : ''}
                      </div>
                    </div>
                  )}

                  {src.lastLinkStatus && (
                    <div className="flex flex-wrap items-center gap-2">
                      <LinkStatusBadge status={src.lastLinkStatus} detail={src.lastLinkDetail} />
                    </div>
                  )}

                  {/* Where used in the app */}
                  {src.usedIn.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <span className="text-[11px] text-[var(--text-muted)]">Used in:</span>
                      {src.usedIn.map((u) => (
                        <button
                          key={`${src.id}-${u.label}`}
                          type="button"
                          onClick={() => setActivePage(u.page)}
                          className="rounded-[2px] border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors"
                        >
                          {u.label} →
                        </button>
                      ))}
                    </div>
                  )}

                  {src.latestCheck && (
                    <div className="rounded-[2px] border border-[var(--border)] bg-[var(--bg-elevated)] px-3 py-2 text-[11px] text-[var(--text-muted)] space-y-0.5">
                      <div>
                        Checked by <strong className="text-[var(--text)]">{src.latestCheck.reviewerName}</strong> (
                        {src.latestCheck.role}) on {new Date(src.latestCheck.checkedAt).toLocaleDateString()}
                      </div>
                      {src.latestCheck.note && (
                        <div className="italic text-[var(--text)]">"{src.latestCheck.note}"</div>
                      )}
                      {src.latestCheck.fileHash && (
                        <div className="font-mono text-[10px]">
                          SHA-256 ({src.latestCheck.fileName}): {src.latestCheck.fileHash.slice(0, 16)}…
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Card footer actions */}
                <div className="no-print flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--border)]">
                  <div className="flex flex-wrap items-center gap-2">
                    {linkable && (
                      <a
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-[2px] border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--accent)] hover:border-[var(--accent)]"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>Open source</span>
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={() => handleCopyCitation(src)}
                      className="inline-flex items-center gap-1 rounded-[2px] border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-xs text-[var(--text-muted)] hover:text-[var(--text)]"
                    >
                      {copiedId === src.id ? (
                        <Check className="h-3.5 w-3.5" style={{ color: 'var(--status-compliant)' }} />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      <span>{copiedId === src.id ? 'Copied' : 'Copy citation'}</span>
                    </button>

                    {src.history.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setHistorySource(src)}
                        className="inline-flex items-center gap-1 rounded-[2px] border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-xs text-[var(--text-muted)] hover:text-[var(--text)]"
                      >
                        <History className="h-3.5 w-3.5" />
                        <span>History ({src.history.length})</span>
                      </button>
                    )}
                  </div>

                  {session && (
                    <button
                      type="button"
                      onClick={() => openMarkModal(src)}
                      className="dsf-btn-primary rounded-[2px] px-3.5 py-1.5 text-xs"
                    >
                      Mark status
                    </button>
                  )}
                </div>
              </article>
            );
          })}
          {filteredSources.length === 0 && (
            <div className="dsf-surface-card col-span-full p-8 text-center text-sm text-[var(--text-muted)]">
              No reference sources match your current search or filter criteria.
            </div>
          )}
        </div>
      )}

      {/* TAB B: TEST DOCUMENTS (D-01 to D-14) */}
      {referencesTab === 'documents' && (
        <div className="dsf-surface-card overflow-hidden">
          <div className="border-b border-[var(--border)] px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[var(--text)]">
                Catalogue of Real Test Documents &amp; Datasets (D-01 to D-14)
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                Shows "Run in app: none yet" unless the document has actually been parsed through Document Ingestion.
              </p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-[var(--surface-subtle)] text-[var(--text-muted)]">
                <tr>
                  <th className="px-4 py-3 font-semibold border-b border-[var(--border)]">ID</th>
                  <th className="px-4 py-3 font-semibold border-b border-[var(--border)]">Document / Dataset</th>
                  <th className="px-4 py-3 font-semibold border-b border-[var(--border)]">Source</th>
                  <th className="px-4 py-3 font-semibold border-b border-[var(--border)]">Tier</th>
                  <th className="px-4 py-3 font-semibold border-b border-[var(--border)]">What it offers &amp; Used for</th>
                  <th className="px-4 py-3 font-semibold border-b border-[var(--border)]">Run in app</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {filteredDocs.map((d) => (
                  <tr key={d.id} className="hover:bg-[var(--surface-subtle)]/50">
                    <td className="px-4 py-3 font-mono font-bold text-[var(--accent)] whitespace-nowrap">
                      {d.id}
                    </td>
                    <td className="px-4 py-3 font-medium text-[var(--text)] min-w-[200px]">
                      <div className="flex items-start gap-2">
                        <FileText className="h-3.5 w-3.5 text-[var(--accent)] shrink-0 mt-0.5" />
                        <div>
                          <div>{d.title}</div>
                          <div className="text-[11px] font-normal text-[var(--text-muted)] mt-0.5">{d.notes}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openCitationDrawer([d.sourceId], d.id)}
                        className="rounded-[2px] border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--accent)] hover:border-[var(--accent)]"
                      >
                        {d.sourceId}
                      </button>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="rounded-[2px] border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-2.5 py-0.5 font-mono text-[11px] font-semibold">
                        Tier {d.tier}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[var(--text-muted)] min-w-[240px]">
                      <div>
                        <strong className="text-[var(--text)]">Offers:</strong> {d.offers}
                      </div>
                      <div className="mt-0.5">
                        <strong className="text-[var(--text)]">Used for:</strong> {d.usedFor}
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap font-mono text-[11px]">
                      {d.runCount > 0 ? (
                        <span
                          className="inline-flex items-center gap-1 rounded-[2px] border px-2.5 py-0.5"
                          style={{
                            color: 'var(--status-compliant)',
                            backgroundColor: 'var(--status-compliant-bg)',
                            borderColor: 'var(--status-compliant-border)',
                          }}
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          <span>{d.runCount} run(s)</span>
                        </span>
                      ) : (
                        <span className="text-[var(--text-muted)]">Run in app: none yet</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB C: CLAIMS AND EVIDENCE */}
      {referencesTab === 'claims' && (
        <div className="dsf-surface-card overflow-hidden">
          <div className="border-b border-[var(--border)] px-5 py-3.5">
            <h3 className="text-sm font-semibold text-[var(--text)]">
              Claims and Evidence Mapping (CE-01 to CE-09)
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Every engineering rule, pitch statistic, or vendor finding traced to its supporting sources and stated limitations.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-[var(--surface-subtle)] text-[var(--text-muted)]">
                <tr>
                  <th className="px-4 py-3 font-semibold border-b border-[var(--border)]">ID</th>
                  <th className="px-4 py-3 font-semibold border-b border-[var(--border)]">Claim</th>
                  <th className="px-4 py-3 font-semibold border-b border-[var(--border)]">Strength</th>
                  <th className="px-4 py-3 font-semibold border-b border-[var(--border)]">Where used</th>
                  <th className="px-4 py-3 font-semibold border-b border-[var(--border)]">Sources</th>
                  <th className="px-4 py-3 font-semibold border-b border-[var(--border)]">Limits</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {filteredClaims.map((c) => (
                  <tr key={c.claimId} className="hover:bg-[var(--surface-subtle)]/50">
                    <td className="px-4 py-3 font-mono font-bold text-[var(--accent)] whitespace-nowrap">
                      {c.claimId}
                    </td>
                    <td className="px-4 py-3 font-medium text-[var(--text)] min-w-[220px]">
                      {c.claimText}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <StrengthChip strength={c.strength} />
                    </td>
                    <td className="px-4 py-3 text-[var(--text-muted)] whitespace-nowrap">
                      {c.whereUsed}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {c.sourceIds.map((sid) => (
                          <button
                            key={sid}
                            type="button"
                            onClick={() => openCitationDrawer([sid], c.claimId)}
                            className="rounded-[2px] border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--accent)] hover:border-[var(--accent)]"
                          >
                            {sid}
                          </button>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-[var(--text-muted)] min-w-[220px]">{c.limits}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB D: DATA TIERS */}
      {referencesTab === 'tiers' && (
        <div className="space-y-5">
          {/* Four-tier policy cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {DATA_TIERS.map((t) => (
              <div key={t.tier} className="dsf-surface-card p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="rounded-lg border border-[var(--border-strong)] bg-[var(--accent-soft)] px-2.5 py-0.5 font-mono text-xs font-bold text-[var(--accent)]">
                    Tier {t.tier}
                  </span>
                  <span className="text-[11px] font-mono text-[var(--text-muted)]">
                    {loadedDocs.filter((d) => d.dataTier === t.tier).length} loaded
                  </span>
                </div>
                <h3 className="text-sm font-semibold text-[var(--text)]">{t.shortLabel}</h3>
                <p className="text-xs text-[var(--text-muted)] leading-relaxed">{t.description}</p>
              </div>
            ))}
          </div>

          {unlabelledCount > 0 && (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-[2px] border p-4 text-xs"
              style={{
                color: 'var(--status-unclear)',
                backgroundColor: 'var(--status-unclear-bg)',
                borderColor: 'var(--status-unclear-border)',
              }}
            >
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <div className="text-[var(--text)]">
                <strong>
                  {unlabelledCount} uploaded document(s) carry "Needs label" and are excluded from blind-test scorecard metrics.
                </strong>{' '}
                Assign Tier A, B, C, or D below so Trust &amp; Proof Lab knows the provenance class before computing accuracy metrics.
              </div>
            </div>
          )}

          <div className="dsf-surface-card overflow-hidden">
            <div className="border-b border-[var(--border)] px-5 py-3.5">
              <h3 className="text-sm font-semibold text-[var(--text)]">
                Documents Currently Loaded in App
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                Tracks SHA-256 content hash, upload timestamp, uploader, and provenance Data Tier (A–D).
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-[var(--surface-subtle)] text-[var(--text-muted)]">
                  <tr>
                    <th className="px-4 py-3 font-semibold border-b border-[var(--border)]">Document</th>
                    <th className="px-4 py-3 font-semibold border-b border-[var(--border)]">Data Tier</th>
                    <th className="px-4 py-3 font-semibold border-b border-[var(--border)]">SHA-256 Hash</th>
                    <th className="px-4 py-3 font-semibold border-b border-[var(--border)]">Uploaded By</th>
                    <th className="px-4 py-3 font-semibold border-b border-[var(--border)]">Date</th>
                    <th className="px-4 py-3 font-semibold border-b border-[var(--border)]">Assign Tier</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {filteredLoadedDocs.map((doc) => (
                    <tr key={doc.id} className="hover:bg-[var(--surface-subtle)]/50">
                      <td className="px-4 py-3 font-medium text-[var(--text)]">
                        <div>{doc.filename}</div>
                        <div className="text-[11px] text-[var(--text-muted)] font-mono">
                          {doc.projectId} · {doc.docKind}
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {doc.dataTier ? (
                          <span className="rounded-[2px] border border-[var(--border-strong)] bg-[var(--accent-soft)] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--accent)]">
                            Tier {doc.dataTier}
                          </span>
                        ) : (
                          <span
                            className="inline-flex items-center gap-1 rounded-[2px] border px-2.5 py-0.5 text-[11px] font-semibold"
                            style={{
                              color: 'var(--status-unclear)',
                              backgroundColor: 'var(--status-unclear-bg)',
                              borderColor: 'var(--status-unclear-border)',
                            }}
                          >
                            <AlertTriangle className="h-3 w-3" />
                            <span>Needs label</span>
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-[var(--text-muted)]">
                        {doc.contentHash ? `${doc.contentHash.slice(0, 16)}…` : '—'}
                      </td>
                      <td className="px-4 py-3 text-[var(--text-muted)]">{doc.uploadedBy}</td>
                      <td className="px-4 py-3 font-mono text-[11px] text-[var(--text-muted)] whitespace-nowrap">
                        {new Date(doc.createdAt).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {session && (
                          <select
                            aria-label={`Assign tier for ${doc.filename}`}
                            value={doc.dataTier ?? ''}
                            disabled={savingTierDocId === doc.id}
                            onChange={async (e) => {
                              const val = e.target.value as DataTierCode;
                              if (!val) return;
                              setSavingTierDocId(doc.id);
                              try {
                                await updateDocumentTier(doc.id, val);
                              } finally {
                                setSavingTierDocId(null);
                              }
                            }}
                            className="rounded-lg border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-2.5 py-1 text-xs text-[var(--text)]"
                          >
                            <option value="" disabled>
                              Select tier...
                            </option>
                            <option value="A">Tier A · Published original</option>
                            <option value="B">Tier B · Modified copy</option>
                            <option value="C">Tier C · Open dataset</option>
                            <option value="D">Tier D · Synthetic</option>
                          </select>
                        )}
                      </td>
                    </tr>
                  ))}
                  {filteredLoadedDocs.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-xs text-[var(--text-muted)]">
                        No uploaded documents match this filter yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* MARK VERIFICATION STATUS MODAL */}
      {editingSource && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Mark verification status for ${editingSource.id}`}
        >
          <form
            onSubmit={(e) => void handleSaveCheck(e)}
            className="dsf-surface-strong w-full max-w-md p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-mono text-xs font-bold text-[var(--accent)]">
                  {editingSource.id} · Team Review
                </div>
                <h3 className="text-sm font-semibold text-[var(--text)] mt-0.5">
                  {editingSource.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingSource(null)}
                aria-label="Close modal"
                className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-[2px] border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-[11px] text-[var(--text-muted)] flex flex-wrap justify-between gap-2">
              <span>
                Reviewer: <strong className="text-[var(--text)]">{session?.name}</strong> ({session?.role})
              </span>
              <span className="font-mono">{new Date().toISOString().slice(0, 10)}</span>
            </div>

            <div>
              <span className="block text-[11px] font-medium text-[var(--text-muted)] mb-1.5">
                Verification status
              </span>
              <div className="grid grid-cols-2 gap-2">
                {(['Unverified', 'Opened', 'Verified', 'Rejected'] as ReferenceStatus[]).map((st) => {
                  const disabled = st === 'Verified' && !isLinkableUrl(editingSource.url);
                  const active = nextStatus === st;
                  return (
                    <button
                      key={st}
                      type="button"
                      disabled={disabled}
                      onClick={() => setNextStatus(st)}
                      title={disabled ? 'No link retrieved — supply URL/copy before verifying' : undefined}
                      className={`rounded-[2px] border px-3 py-2 text-xs font-semibold transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text)]'
                          : 'border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-muted)]'
                      }`}
                    >
                      {st}
                    </button>
                  );
                })}
              </div>
              {!isLinkableUrl(editingSource.url) && (
                <p className="mt-1.5 text-[11px]" style={{ color: 'var(--status-unclear)' }}>
                  "Verified" is disabled because this entry has "No link retrieved". Look up and archive the primary document first.
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="ref-check-note"
                className="block text-[11px] font-medium text-[var(--text-muted)]"
              >
                Reviewer note {nextStatus === 'Rejected' ? '(required, min 10 characters)' : '(optional)'}
              </label>
              <textarea
                id="ref-check-note"
                rows={3}
                value={checkNote}
                onChange={(e) => setCheckNote(e.target.value)}
                placeholder={
                  nextStatus === 'Rejected'
                    ? 'Explain why this source was rejected (min 10 chars)...'
                    : 'Record clause, page number, or observation...'
                }
                className="mt-1 w-full rounded-[2px] border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="ref-evidence-file"
                className="block text-[11px] font-medium text-[var(--text-muted)]"
              >
                Optional downloaded copy (computes &amp; saves SHA-256 hash)
              </label>
              <label
                htmlFor="ref-evidence-file"
                className="mt-1 flex cursor-pointer items-center gap-2 rounded-[2px] border border-dashed border-[var(--border-strong)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--text-muted)] hover:border-[var(--accent)]"
              >
                <Upload className="h-3.5 w-3.5 text-[var(--accent)]" />
                <span className="truncate">
                  {evidenceFile ? evidenceFile.name : 'Choose PDF/HTML snapshot (optional)...'}
                </span>
                <input
                  id="ref-evidence-file"
                  type="file"
                  onChange={(e) => setEvidenceFile(e.target.files?.[0] ?? null)}
                  className="sr-only"
                />
              </label>
            </div>

            {checkError && (
              <div
                role="alert"
                className="rounded-[2px] border px-3 py-2 text-xs"
                style={{
                  color: 'var(--status-deviating)',
                  backgroundColor: 'var(--status-deviating-bg)',
                  borderColor: 'var(--status-deviating-border)',
                }}
              >
                {checkError}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingSource(null)}
                className="dsf-btn-secondary rounded-[2px] px-4 py-2 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingCheck}
                className="dsf-btn-primary rounded-[2px] px-5 py-2 text-xs disabled:opacity-50"
              >
                {savingCheck ? 'Saving...' : 'Save check'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* CHECK HISTORY MODAL */}
      {historySource && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Check history for ${historySource.id}`}
        >
          <div className="dsf-surface-strong w-full max-w-md p-6 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-mono text-xs font-bold text-[var(--accent)]">
                  {historySource.id} · Audit Check History
                </div>
                <h3 className="text-sm font-semibold text-[var(--text)] mt-0.5">
                  {historySource.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setHistorySource(null)}
                aria-label="Close history"
                className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-72 overflow-y-auto space-y-2.5">
              {historySource.history.map((h) => (
                <div
                  key={h.id}
                  className="rounded-[2px] border border-[var(--border)] bg-[var(--surface-subtle)] p-3 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <StatusBadge status={h.status} />
                    <span className="font-mono text-[10px] text-[var(--text-muted)]">
                      {new Date(h.checkedAt).toLocaleString()}
                    </span>
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    <strong className="text-[var(--text)]">{h.reviewerName}</strong> · {h.role}
                  </div>
                  {h.note && <p className="text-xs text-[var(--text)]">{h.note}</p>}
                  {h.fileHash && (
                    <div className="font-mono text-[10px] text-[var(--text-muted)] break-all">
                      {h.fileName} · sha256:{h.fileHash}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
