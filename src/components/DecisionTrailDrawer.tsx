import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, History, X } from 'lucide-react';
import { useAppState } from '../hooks/useAppState';
import type { AuditActionCategory, AuditEntry } from '../types/datasheet';

type TrailFilter = 'all' | 'approvals' | 'overrides' | 'conflicts';

const ACTION_LABELS: Record<AuditActionCategory, string> = {
  approval: 'Approvals',
  override: 'Overrides & Edits',
  conflict: 'Conflict Resolutions',
  ingest: 'Document Ingest',
  rule: 'Rule Updates',
  ripple: 'Revision Ripple',
  vendor: 'Vendor Evaluation',
  reference: 'Reference Checks',
  snapshot: 'Cached Snapshots',
  system: 'System Activity',
};

export function DecisionTrailDrawer() {
  const { decisionDrawerOpen, setDecisionDrawerOpen, auditTrail } = useAppState();

  const [filter, setFilter] = useState<TrailFilter>('all');
  const [collapsedActions, setCollapsedActions] = useState<Set<string>>(new Set());

  const filteredEntries = useMemo(() => {
    const newestFirst = auditTrail.slice().reverse();
    return newestFirst.filter((e) => {
      if (filter === 'approvals') return e.action === 'approval';
      if (filter === 'overrides') return e.action === 'override';
      if (filter === 'conflicts') return e.action === 'conflict';
      return true;
    });
  }, [auditTrail, filter]);

  const groupedByAction = useMemo(() => {
    const groups = new Map<AuditActionCategory, AuditEntry[]>();
    for (const entry of filteredEntries) {
      const list = groups.get(entry.action) ?? [];
      list.push(entry);
      groups.set(entry.action, list);
    }
    return Array.from(groups.entries());
  }, [filteredEntries]);

  if (!decisionDrawerOpen) return null;

  const toggleActionGroup = (actionKey: string) => {
    setCollapsedActions((prev) => {
      const next = new Set(prev);
      if (next.has(actionKey)) next.delete(actionKey);
      else next.add(actionKey);
      return next;
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Decision Trail"
      onClick={() => setDecisionDrawerOpen(false)}
    >
      <div
        className="dsf-surface-strong h-full w-full max-w-lg flex flex-col rounded-none border-l border-[var(--border-strong)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border)] p-5">
          <div className="flex items-center gap-2.5">
            <History className="h-5 w-5 text-[var(--accent)]" />
            <div>
              <h2 className="text-base font-semibold text-[var(--text)]">Decision Trail</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Append-only history of every ingest, conflict resolution, override, and approval.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setDecisionDrawerOpen(false)}
            aria-label="Close Decision Trail"
            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Filter bar: All, Approvals, Overrides, Conflicts */}
        <div className="border-b border-[var(--border)] bg-[var(--bg-elevated)] px-5 py-3 flex items-center justify-between gap-2 flex-wrap">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter history entries">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'approvals', label: 'Approvals' },
                { id: 'overrides', label: 'Overrides' },
                { id: 'conflicts', label: 'Conflicts' },
              ] as Array<{ id: TrailFilter; label: string }>
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`rounded-full px-3 py-1 text-[11px] font-medium transition-colors ${
                  filter === f.id
                    ? 'bg-[var(--primary)] text-[var(--accent-contrast)]'
                    : 'border border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <span className="font-mono text-[11px] text-[var(--text-muted)]">
            {filteredEntries.length} {filteredEntries.length === 1 ? 'entry' : 'entries'}
          </span>
        </div>

        {/* Grouped plain-language entries */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {groupedByAction.map(([actionKey, entries]) => {
            const isCollapsed = collapsedActions.has(actionKey);
            return (
              <div
                key={actionKey}
                className="rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)] overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => toggleActionGroup(actionKey)}
                  className="flex w-full items-center justify-between gap-2 bg-[var(--bg-elevated)] px-4 py-2.5 text-left text-xs font-semibold text-[var(--text)]"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-[var(--accent)]">
                      {ACTION_LABELS[actionKey] ?? actionKey}
                    </span>
                    <span className="rounded-full border border-[var(--border)] px-2 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                      {entries.length}
                    </span>
                  </div>
                  {isCollapsed ? (
                    <ChevronRight className="h-4 w-4 text-[var(--text-muted)]" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-[var(--text-muted)]" />
                  )}
                </button>

                {!isCollapsed && (
                  <div className="divide-y divide-[var(--border)]">
                    {entries.map((entry) => (
                      <div key={entry.id} className="p-3.5 text-xs space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[var(--text)]">
                            {entry.field}
                          </span>
                          <span className="font-mono text-[10px] text-[var(--text-muted)]">
                            {new Date(entry.timestamp).toLocaleString([], {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>

                        <p className="text-[var(--text)] leading-snug">{entry.summary}</p>

                        <div className="grid grid-cols-2 gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] p-2 font-mono text-[10px]">
                          <div>
                            <span className="text-[var(--text-muted)] block">Before</span>
                            <span className="text-[var(--text-muted)] break-all">
                              {entry.beforeValue}
                            </span>
                          </div>
                          <div>
                            <span className="text-[var(--text-muted)] block">After</span>
                            <span className="font-semibold text-[var(--accent)] break-all">
                              {entry.afterValue}
                            </span>
                          </div>
                        </div>

                        {entry.reason && (
                          <div className="text-[11px] text-[var(--text-muted)]">
                            <strong className="text-[var(--text)]">Reason:</strong> {entry.reason}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-[var(--text-muted)]">
                          <span>
                            {entry.actor} ({entry.role})
                          </span>
                          <span className="font-mono">{entry.sourceRef}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          {groupedByAction.length === 0 && (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)] p-6 text-center text-xs text-[var(--text-muted)]">
              No history entries match this filter.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
