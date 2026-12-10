import { useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Cpu,
  Database,
  FileText,
  HardDrive,
  RefreshCw,
  Server,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { useAppState } from '../hooks/useAppState';
import {
  clearRecentApiCalls,
  getRecentApiCalls,
  subscribeRecentApiCalls,
  type RecentApiCall,
} from '../lib/api';

export function SystemStatusModal() {
  const {
    systemStatusOpen,
    setSystemStatusOpen,
    systemHealth,
    refreshHealth,
    cachedMode,
    cachedSnapshotDate,
  } = useAppState();

  const [apiCalls, setApiCalls] = useState<RecentApiCall[]>(() => getRecentApiCalls());

  useEffect(() => {
    setApiCalls(getRecentApiCalls());
    return subscribeRecentApiCalls(() => {
      setApiCalls(getRecentApiCalls());
    });
  }, []);

  if (!systemStatusOpen) return null;

  const c = systemHealth?.components;

  const rows = [
    {
      key: 'server',
      Icon: Server,
      title: c?.server.label ?? 'Server',
      ok: c?.server.ok ?? false,
      detail: c?.server.detail ?? 'Unreachable',
      badgeOk: 'Healthy',
      badgeFail: 'Down',
    },
    {
      key: 'database',
      Icon: Database,
      title: c?.database.label ?? 'Database',
      ok: c?.database.ok ?? false,
      detail: c?.database.detail ?? 'Not connected',
      badgeOk: 'Connected',
      badgeFail: 'Error',
    },
    {
      key: 'documentReader',
      Icon: FileText,
      title: c?.documentReader.label ?? 'Document Reader',
      ok: c?.documentReader.ok ?? false,
      detail: c?.documentReader.detail ?? 'Unavailable',
      badgeOk: 'Ready',
      badgeFail: 'Error',
    },
    {
      key: 'aiReader',
      Icon: Cpu,
      title: c?.aiReader.label ?? 'AI Reader',
      ok: Boolean(c?.aiReader.enabled),
      detail: c?.aiReader.detail ?? 'Off (deterministic parser only)',
      badgeOk: 'On',
      badgeFail: 'Off',
      neutralWhenOff: true,
    },
    {
      key: 'cachedMode',
      Icon: HardDrive,
      title: c?.cachedMode.label ?? 'Cached Mode',
      ok: cachedMode || Boolean(c?.cachedMode.enabled),
      detail:
        cachedMode && cachedSnapshotDate
          ? `On — snapshot ${new Date(cachedSnapshotDate).toLocaleDateString()}`
          : c?.cachedMode.detail ?? 'Off (live reading active)',
      badgeOk: 'On',
      badgeFail: 'Off',
      neutralWhenOff: true,
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-label="System Status"
      onClick={() => setSystemStatusOpen(false)}
    >
      <div
        className="dsf-surface-strong w-full max-w-2xl max-h-[90vh] flex flex-col p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 shrink-0">
          <div>
            <h2 className="text-lg font-semibold text-[var(--text)]">System Status</h2>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Live status from <span className="font-mono text-[var(--accent)]">/health</span> and the last 20 API calls made by this browser tab.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSystemStatusOpen(false)}
            aria-label="Close system status"
            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 overflow-y-auto space-y-5 pr-1">
          <div className="divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)]">
            {rows.map((r) => {
              const Icon = r.Icon;
              const toneStyle = r.ok
                ? {
                    color: 'var(--status-compliant)',
                    backgroundColor: 'var(--status-compliant-bg)',
                    borderColor: 'var(--status-compliant-border)',
                  }
                : r.neutralWhenOff
                  ? {
                      color: 'var(--status-missing)',
                      backgroundColor: 'var(--status-missing-bg)',
                      borderColor: 'var(--status-missing-border)',
                    }
                  : {
                      color: 'var(--status-deviating)',
                      backgroundColor: 'var(--status-deviating-bg)',
                      borderColor: 'var(--status-deviating-border)',
                    };

              return (
                <div key={r.key} className="flex items-center justify-between gap-4 p-3.5 text-xs">
                  <div className="flex items-start gap-3">
                    <span
                      className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border"
                      style={toneStyle}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <div>
                      <div className="font-semibold text-[var(--text)]">{r.title}</div>
                      <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">{r.detail}</div>
                    </div>
                  </div>

                  <span
                    className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium shrink-0"
                    style={toneStyle}
                  >
                    {r.ok ? (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    ) : (
                      <XCircle className="h-3.5 w-3.5" />
                    )}
                    <span>{r.ok ? r.badgeOk : r.badgeFail}</span>
                  </span>
                </div>
              );
            })}
          </div>

          {/* Step 4: Recent API calls debug panel */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text)]">
                <Activity className="h-3.5 w-3.5 text-[var(--accent)]" />
                <span>Recent API calls ({apiCalls.length}/20)</span>
              </div>
              {apiCalls.length > 0 && (
                <button
                  type="button"
                  onClick={() => clearRecentApiCalls()}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] px-2.5 py-0.5 text-[11px] text-[var(--text-muted)] hover:text-[var(--text)] hover:border-[var(--border-strong)]"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>Clear</span>
                </button>
              )}
            </div>

            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)] overflow-hidden">
              {apiCalls.length === 0 ? (
                <div className="p-4 text-xs text-[var(--text-muted)]">
                  No API calls recorded yet in this session.
                </div>
              ) : (
                <div className="divide-y divide-[var(--border)] max-h-64 overflow-y-auto">
                  {apiCalls.map((call) => {
                    const statusStyle = call.ok
                      ? {
                          color: 'var(--status-compliant)',
                          backgroundColor: 'var(--status-compliant-bg)',
                          borderColor: 'var(--status-compliant-border)',
                        }
                      : {
                          color: 'var(--status-deviating)',
                          backgroundColor: 'var(--status-deviating-bg)',
                          borderColor: 'var(--status-deviating-border)',
                        };
                    return (
                      <div key={call.id} className="px-3.5 py-2.5 text-[11px] space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-mono text-[10px] text-[var(--text-muted)] shrink-0">
                              {call.time}
                            </span>
                            <span className="rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--text)] shrink-0">
                              {call.method}
                            </span>
                            <span className="font-mono text-[11px] text-[var(--text)] truncate" title={call.url}>
                              {call.url}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span
                              className="rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold"
                              style={statusStyle}
                            >
                              {call.status === 0 ? 'NET ERR' : call.status}
                            </span>
                            <span className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
                              {call.durationMs} ms
                            </span>
                            <span className="font-mono text-[10px] text-[var(--text-muted)]">
                              {call.requestId}
                            </span>
                          </div>
                        </div>
                        {call.error && (
                          <div className="font-mono text-[10px] text-[var(--status-deviating)] break-words">
                            {call.error}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="mt-5 flex items-center justify-between shrink-0 pt-3 border-t border-[var(--border)]">
          <span className="font-mono text-[11px] text-[var(--text-muted)]">
            {systemHealth?.timestamp
              ? `Checked ${new Date(systemHealth.timestamp).toLocaleTimeString()}`
              : 'Status unknown'}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void refreshHealth()}
              className="dsf-btn-secondary inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Re-check</span>
            </button>
            <button
              type="button"
              onClick={() => setSystemStatusOpen(false)}
              className="dsf-btn-primary rounded-full px-5 py-2 text-xs"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
