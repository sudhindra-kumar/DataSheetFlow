import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  HardDrive,
  HelpCircle,
  Play,
  RefreshCw,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAppState } from '../hooks/useAppState';
import { PlainMdsStatusBadge, derivePlainMdsStatus } from '../components/StatusBadge';
import { ApiError } from '../lib/api';
import { CONSEQUENCE_TOOLTIP_NOTE } from '../../shared/consequences';
import type { DataTierCode } from '../../shared/referencesData';

export function IngestPage() {
  const {
    project,
    documents,
    claims,
    loadDemoPackage,
    resetDemoProject,
    clearProject,
    uploadDocument,
    deleteDocument,
    setActivePage,
    setHighlightedClaimId,
    openWhyPopover,
    searchQuery,
    snapshotInfo,
    cachedMode,
    cachedSnapshotDate,
    useCachedPreference,
    setUseCachedPreference,
    createSnapshot,
    restoreSnapshot,
    runLive,
  } = useAppState();

  const [docKind, setDocKind] = useState<'pds' | 'vendor_offer' | 'reference'>('pds');
  const [dataTier, setDataTier] = useState<DataTierCode>('D');
  const [uploading, setUploading] = useState(false);
  const [loadingDemo, setLoadingDemo] = useState(false);
  const [savingSnapshot, setSavingSnapshot] = useState(false);
  const [confirmModal, setConfirmModal] = useState<'reset' | 'clear' | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [uploadAlert, setUploadAlert] = useState<{
    kind: 'error' | 'success' | 'confirm';
    message: string;
    pendingFile?: File;
    confirmType?: 'duplicate' | 'mismatch';
  } | null>(null);

  const visibleClaims = claims.filter((c) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      c.label.toLowerCase().includes(q) ||
      c.id.toLowerCase().includes(q) ||
      String(c.value ?? '').toLowerCase().includes(q) ||
      (c.emptyReasonText ?? '').toLowerCase().includes(q)
    );
  });

  const handleFileUpload = async (
    file: File,
    opts?: { confirmDuplicate?: boolean; confirmMismatch?: boolean }
  ) => {
    setUploading(true);
    setUploadAlert(null);
    try {
      const res = await uploadDocument(file, docKind, 'User Upload', undefined, dataTier, opts);
      setUploadAlert({
        kind: 'success',
        message: `Parsed ${res.filename}${res.claimsExtracted ? ` (${res.claimsExtracted} fields extracted)` : ''}.`,
      });
    } catch (err) {
      if (err instanceof ApiError && err.code === 'DUPLICATE_DOCUMENT') {
        setUploadAlert({
          kind: 'confirm',
          message: `${err.message} Upload anyway?`,
          pendingFile: file,
          confirmType: 'duplicate',
        });
      } else if (
        err instanceof ApiError &&
        (err.code === 'WRONG_DOC_TYPE' || err.code === 'WRONG_DOCUMENT_TYPE')
      ) {
        setUploadAlert({
          kind: 'confirm',
          message: `${err.message} Continue anyway?`,
          pendingFile: file,
          confirmType: 'mismatch',
        });
      } else {
        setUploadAlert({
          kind: 'error',
          message: err instanceof Error ? err.message : 'Upload failed.',
        });
      }
    } finally {
      setUploading(false);
    }
  };

  const handleLoadDemo = async () => {
    setLoadingDemo(true);
    setUploadAlert(null);
    try {
      await loadDemoPackage();
    } catch (err) {
      setUploadAlert({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Could not load demo package.',
      });
    } finally {
      setLoadingDemo(false);
    }
  };

  const handleConfirmAction = async () => {
    if (!confirmModal) return;
    setConfirmBusy(true);
    setUploadAlert(null);
    try {
      if (confirmModal === 'reset') {
        await resetDemoProject();
      } else {
        await clearProject();
      }
      setConfirmModal(null);
    } catch (err) {
      setUploadAlert({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Action failed.',
      });
    } finally {
      setConfirmBusy(false);
    }
  };

  const handleCreateSnapshot = async () => {
    setSavingSnapshot(true);
    setUploadAlert(null);
    try {
      await createSnapshot();
    } catch (err) {
      setUploadAlert({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Could not create snapshot.',
      });
    } finally {
      setSavingSnapshot(false);
    }
  };

  const handleToggleCached = async (checked: boolean) => {
    setUseCachedPreference(checked);
    setUploadAlert(null);
    if (checked) {
      if (!snapshotInfo.exists) {
        setUploadAlert({
          kind: 'error',
          message:
            'No cached snapshot exists for this project yet. Click "Create snapshot" after loading a file, or turn off "Use cached reading" to run live.',
        });
        return;
      }
      try {
        await restoreSnapshot();
      } catch (err) {
        setUploadAlert({
          kind: 'error',
          message: err instanceof Error ? err.message : 'Could not load cached snapshot.',
        });
      }
    }
  };

  const snapshotDateLabel = cachedSnapshotDate
    ? new Date(cachedSnapshotDate).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      })
    : snapshotInfo.createdAt
      ? new Date(snapshotInfo.createdAt).toLocaleDateString('en-US', {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
        })
      : 'saved';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h2 className="font-serif-editorial text-4xl sm:text-5xl text-[var(--text)]">
            1. Ingest &amp; <em>normalize.</em>
          </h2>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            {project?.tag ?? 'P-101A'} ({project?.clientName ?? 'Clearwater Chemical Works'}) · Upload a text-based PDF, CSV, or XLSX datasheet. Scanned PDFs without a text layer are refused rather than guessed.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={loadingDemo}
            onClick={() => void handleLoadDemo()}
            className="dsf-btn-secondary inline-flex items-center gap-1.5 rounded-[2px] px-4 py-2 text-xs font-medium disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span>{loadingDemo ? 'Loading...' : `Load ${project?.tag ?? 'P-101A'} Demo`}</span>
          </button>

          <button
            type="button"
            disabled={loadingDemo || confirmBusy}
            onClick={() => setConfirmModal('reset')}
            className="dsf-btn-secondary inline-flex items-center gap-1.5 rounded-[2px] px-3.5 py-2 text-xs font-medium disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span>Reset demo project</span>
          </button>

          {claims.length > 0 && (
            <button
              type="button"
              disabled={confirmBusy}
              onClick={() => setConfirmModal('clear')}
              className="dsf-btn-secondary inline-flex items-center gap-1.5 rounded-[2px] px-3.5 py-2 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--status-deviating)]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setActivePage('review')}
            className="dsf-btn-primary inline-flex items-center gap-1.5 rounded-[2px] px-5 py-2 text-xs"
          >
            <span>Next step: Review &amp; Approve</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Step 5: Cached Demo Mode Controls & Permanent Badge */}
      <section className="dsf-surface-card p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <HardDrive className="h-4 w-4 text-[var(--accent)]" />
            <h3 className="text-xs font-semibold text-[var(--text)]">
              Cached Demo Mode (Offline-Safe Snapshots)
            </h3>
            {cachedMode && (
              <span
                className="inline-flex items-center gap-1 rounded-[2px] border px-2.5 py-0.5 text-[11px] font-semibold"
                style={{
                  color: 'var(--status-unclear)',
                  backgroundColor: 'var(--status-unclear-bg)',
                  borderColor: 'var(--status-unclear-border)',
                }}
              >
                Cached reading, snapshot {snapshotDateLabel}
              </span>
            )}
          </div>
          <p className="text-[11px] text-[var(--text-muted)]">
            {snapshotInfo.exists
              ? `Snapshot ready from ${new Date(snapshotInfo.createdAt ?? '').toLocaleString()} by ${snapshotInfo.createdBy ?? 'Elena Vance'} (${snapshotInfo.claimCount ?? 0} fields, hash ${snapshotInfo.fileHash?.slice(0, 12) ?? '—'}).`
              : 'No saved snapshot yet for this project. Load or upload a datasheet, then click Create snapshot.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0 text-xs">
          <label className="inline-flex items-center gap-2 cursor-pointer rounded-[2px] border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-1.5">
            <input
              type="checkbox"
              checked={useCachedPreference}
              onChange={(e) => void handleToggleCached(e.target.checked)}
              className="accent-[var(--accent)]"
            />
            <span className="font-medium text-[var(--text)]">Use cached reading</span>
          </label>

          <button
            type="button"
            disabled={savingSnapshot || claims.length === 0}
            onClick={() => void handleCreateSnapshot()}
            className="dsf-btn-secondary inline-flex items-center gap-1.5 rounded-[2px] px-3.5 py-1.5 text-xs font-medium disabled:opacity-50"
          >
            <Camera className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span>{savingSnapshot ? 'Saving...' : 'Create snapshot'}</span>
          </button>

          {cachedMode && (
            <button
              type="button"
              onClick={() => void runLive()}
              className="dsf-btn-primary inline-flex items-center gap-1.5 rounded-[2px] px-3.5 py-1.5 text-xs"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Run live</span>
            </button>
          )}
        </div>
      </section>

      {/* Upload Dropzone */}
      <section className="dsf-surface-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[var(--text)]">Upload Datasheet File</h3>
            <p className="text-xs text-[var(--text-muted)]">
              Supports text-layer PDF, CSV, and XLSX. Scanned images are refused cleanly without guessing.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              aria-label="Document type"
              value={docKind}
              onChange={(e) => setDocKind(e.target.value as 'pds' | 'vendor_offer' | 'reference')}
              className="rounded-[2px] border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs text-[var(--text)]"
            >
              <option value="pds">Process Data Sheet (PDS)</option>
              <option value="vendor_offer">Vendor Offer</option>
              <option value="reference">Reference Document</option>
            </select>
            <select
              aria-label="Data provenance tier"
              value={dataTier}
              onChange={(e) => setDataTier(e.target.value as DataTierCode)}
              className="rounded-[2px] border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs text-[var(--text)]"
            >
              <option value="A">Tier A · Published original</option>
              <option value="B">Tier B · Modified copy</option>
              <option value="C">Tier C · Open dataset</option>
              <option value="D">Tier D · Synthetic</option>
            </select>
          </div>
        </div>

        <label className="flex flex-col items-center justify-center rounded-[2px] border-2 border-dashed border-[var(--border-strong)] bg-[var(--surface-subtle)] p-6 text-center cursor-pointer hover:border-[var(--accent)] transition-colors">
          <Upload className="h-7 w-7 text-[var(--accent)]" />
          <span className="mt-2 text-xs font-semibold text-[var(--text)]">
            {uploading ? 'Parsing file on server...' : 'Choose a PDF, CSV, or XLSX file to parse'}
          </span>
          <span className="mt-0.5 text-[11px] text-[var(--text-muted)]">
            Units are converted deterministically in code; ambiguous or blank fields stay empty with a reason label.
          </span>
          <input
            type="file"
            accept=".pdf,.csv,.xlsx,.xls"
            disabled={uploading}
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.currentTarget.value = '';
              if (f) void handleFileUpload(f);
            }}
          />
        </label>

        {uploadAlert && (
          <div
            role={uploadAlert.kind === 'error' ? 'alert' : 'status'}
            className="flex flex-wrap items-center justify-between gap-3 rounded-[2px] border px-4 py-3 text-xs"
            style={
              uploadAlert.kind === 'error'
                ? {
                    color: 'var(--status-deviating)',
                    backgroundColor: 'var(--status-deviating-bg)',
                    borderColor: 'var(--status-deviating-border)',
                  }
                : uploadAlert.kind === 'confirm'
                  ? {
                      color: 'var(--status-unclear)',
                      backgroundColor: 'var(--status-unclear-bg)',
                      borderColor: 'var(--status-unclear-border)',
                    }
                  : {
                      color: 'var(--status-compliant)',
                      backgroundColor: 'var(--status-compliant-bg)',
                      borderColor: 'var(--status-compliant-border)',
                    }
            }
          >
            <div className="flex items-start gap-2 text-[var(--text)]">
              {uploadAlert.kind === 'success' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" style={{ color: 'var(--status-compliant)' }} />
              ) : (
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              )}
              <span>{uploadAlert.message}</span>
            </div>

            {uploadAlert.kind === 'confirm' && uploadAlert.pendingFile && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setUploadAlert(null)}
                  className="dsf-btn-secondary rounded-[2px] px-3 py-1 text-[11px]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void handleFileUpload(uploadAlert.pendingFile!, {
                      confirmDuplicate: uploadAlert.confirmType === 'duplicate',
                      confirmMismatch: uploadAlert.confirmType === 'mismatch',
                    })
                  }
                  className="dsf-btn-primary rounded-[2px] px-3 py-1 text-[11px]"
                >
                  Proceed anyway
                </button>
              </div>
            )}
          </div>
        )}

        {/* Uploaded Documents List */}
        {documents.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {documents.map((doc) => (
              <div
                key={doc.id}
                className="inline-flex items-center gap-2 rounded-[2px] border border-[var(--border)] bg-[var(--bg-elevated)] px-3 py-1 text-xs"
              >
                {doc.filename.toLowerCase().endsWith('.csv') || doc.filename.toLowerCase().endsWith('.xlsx') ? (
                  <FileSpreadsheet className="h-3.5 w-3.5 text-[var(--accent)]" />
                ) : (
                  <FileText className="h-3.5 w-3.5 text-[var(--accent)]" />
                )}
                <span className="font-medium text-[var(--text)]">{doc.filename}</span>
                <span className="font-mono text-[10px] text-[var(--text-muted)]">
                  {doc.docKind} · Tier {doc.dataTier ?? 'Unlabelled'}
                </span>
                <button
                  type="button"
                  onClick={() => void deleteDocument(doc.id)}
                  aria-label={`Remove ${doc.filename}`}
                  className="rounded-[2px] p-0.5 text-[var(--text-muted)] hover:text-[var(--status-deviating)]"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Extracted & Normalized Claims Table */}
      <section className="dsf-surface-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] px-5 py-3.5">
          <div>
            <h3 className="text-sm font-semibold text-[var(--text)]">
              Ingested Fields ({visibleClaims.length})
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Click any populated cell to inspect &ldquo;Why this value?&rdquo; (source, conversion, rule, readers, and history).
            </p>
          </div>
          {cachedMode && (
            <span
              className="rounded-[2px] border px-2.5 py-0.5 text-[11px] font-semibold"
              style={{
                color: 'var(--status-unclear)',
                backgroundColor: 'var(--status-unclear-bg)',
                borderColor: 'var(--status-unclear-border)',
              }}
            >
              Cached reading, snapshot {snapshotDateLabel}
            </span>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-[var(--bg-elevated)] text-[var(--text-muted)]">
              <tr className="border-b border-[var(--border)]">
                <th className="py-2.5 px-4 font-semibold">Parameter</th>
                <th className="py-2.5 px-3 font-semibold">Normalized Value</th>
                <th className="py-2.5 px-3 font-semibold">Raw Source / Conversion</th>
                <th className="py-2.5 px-3 font-semibold">Status &amp; Reason</th>
                <th className="py-2.5 px-4 font-semibold text-right">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {visibleClaims.map((claim) => {
                const plainStatus = derivePlainMdsStatus(claim);
                const isPopulated = claim.value !== null && String(claim.value).trim() !== '';
                return (
                  <tr key={claim.id} className="hover:bg-[var(--surface-subtle)]/60">
                    <td className="py-3 px-4 align-top">
                      <div className="font-semibold text-[var(--text)]">{claim.label}</div>
                      <div className="font-mono text-[10px] text-[var(--text-muted)]">
                        {claim.section} · {claim.source.doc} p.{claim.source.page}
                      </div>
                    </td>

                    <td className="py-3 px-3 align-top">
                      {isPopulated ? (
                        <button
                          type="button"
                          onClick={(e) => openWhyPopover({ kind: 'claim', claim }, e.currentTarget)}
                          className="rounded-lg border border-transparent px-2 py-1 -ml-2 font-mono font-semibold text-[var(--text)] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] transition-colors text-left"
                        >
                          {claim.normalizedValue ?? claim.value} {claim.normalizedUnit || claim.unit}
                        </button>
                      ) : (
                        <span className="font-mono text-[var(--text-muted)]">— (left empty)</span>
                      )}
                    </td>

                    <td className="py-3 px-3 align-top font-mono text-[11px] text-[var(--text-muted)]">
                      <div>{claim.rawText || claim.source.rawText || 'Blank'}</div>
                      {claim.converted && claim.convertedFrom && (
                        <div className="text-[10px] text-[var(--accent)] mt-0.5">
                          Converted from {claim.convertedFrom}
                        </div>
                      )}
                    </td>

                    <td className="py-3 px-3 align-top space-y-1.5 max-w-md">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <PlainMdsStatusBadge status={plainStatus} compact />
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
                      {claim.emptyReasonText && (
                        <p className="text-[11px] text-[var(--text)] leading-snug">
                          {claim.emptyReasonText}
                        </p>
                      )}
                      {claim.consequence && (
                        <p
                          title={CONSEQUENCE_TOOLTIP_NOTE}
                          className="text-[11px] text-[var(--text-muted)] leading-snug"
                        >
                          <strong className="text-[var(--status-unclear)]">Possible consequence:</strong>{' '}
                          {claim.consequence}
                        </p>
                      )}
                    </td>

                    <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {isPopulated && (
                          <button
                            type="button"
                            onClick={(e) => openWhyPopover({ kind: 'claim', claim }, e.currentTarget)}
                            className="dsf-btn-secondary inline-flex items-center gap-1 rounded-[2px] px-2.5 py-1 text-[11px] font-medium"
                          >
                            <HelpCircle className="h-3 w-3 text-[var(--accent)]" />
                            <span>Why?</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setHighlightedClaimId(claim.id);
                            setActivePage('review');
                          }}
                          className="text-[11px] font-medium text-[var(--accent)] hover:underline"
                        >
                          Review →
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}

              {visibleClaims.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-xs text-[var(--text-muted)]">
                    No fields ingested yet. Click <strong>Load {project?.tag ?? 'P-101A'} Demo</strong> or upload a PDF, CSV, or XLSX datasheet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Confirmation Modal for Reset Demo Project / Clear Workspace */}
      {confirmModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ingest-confirm-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="dsf-surface-card w-full max-w-md p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[2px] bg-[var(--status-unclear-bg)] text-[var(--status-unclear)]">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 id="ingest-confirm-title" className="text-base font-semibold text-[var(--text)]">
                  {confirmModal === 'reset'
                    ? `Reset ${project?.tag ?? 'P-101A'} demo project?`
                    : `Clear ${project?.tag ?? 'P-101A'} workspace?`}
                </h3>
                <p className="mt-1 text-xs text-[var(--text-muted)] leading-relaxed">
                  {confirmModal === 'reset'
                    ? 'This will restore the clean Rev A demo files, reset approvals, scoring weights, TCO assumptions, and clarification drafts back to the baseline. History log entries and Decision Memory records stay preserved.'
                    : 'This will remove all ingested documents, extracted fields, vendor offers, and clarification drafts from this project workspace.'}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => setConfirmModal(null)}
                className="dsf-btn-secondary rounded-[2px] px-4 py-1.5 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => void handleConfirmAction()}
                className="dsf-btn-primary rounded-[2px] px-4 py-1.5 text-xs disabled:opacity-50"
              >
                {confirmBusy
                  ? 'Working...'
                  : confirmModal === 'reset'
                    ? 'Yes, reset demo project'
                    : 'Yes, clear workspace'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
