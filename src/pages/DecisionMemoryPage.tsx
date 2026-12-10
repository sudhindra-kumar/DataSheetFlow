import { useEffect, useState } from 'react';
import { BellOff, BellRing, Brain, Search } from 'lucide-react';
import { useAppState } from '../hooks/useAppState';

export function DecisionMemoryPage() {
  const {
    decisionMemories,
    refreshDecisionMemories,
    toggleDecisionDoNotSuggest,
  } = useAppState();

  const [fieldSearch, setFieldSearch] = useState('');

  useEffect(() => {
    void refreshDecisionMemories(fieldSearch);
  }, [fieldSearch, refreshDecisionMemories]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[var(--accent)]">
            <Brain className="h-4 w-4" />
            <span>Cross-Project Engineering Memory</span>
          </div>
          <h2 className="mt-1 font-serif-editorial text-4xl sm:text-5xl text-[var(--text)]">
            Decision <em>memory.</em>
          </h2>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            Every engineer conflict resolution or manual decision is remembered for the same client and same field. Numbers are never copied across pumps—only the choice type (table vs. footnote) is suggested for the new pump&apos;s own value.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="search"
            value={fieldSearch}
            onChange={(e) => setFieldSearch(e.target.value)}
            placeholder="Search by field, pump, client, or reason..."
            aria-label="Search decision memory by field"
            className="w-full rounded-[2px] border border-[var(--border-strong)] bg-[var(--surface-subtle)] py-2 pl-9 pr-3 text-xs text-[var(--text)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
          />
        </div>
      </div>

      <section className="dsf-surface-card overflow-hidden">
        <div className="border-b border-[var(--border)] px-5 py-3.5 flex items-center justify-between">
          <span className="text-xs font-semibold text-[var(--text)]">
            Stored Engineering Decisions ({decisionMemories.length})
          </span>
          <span className="text-[11px] text-[var(--text-muted)]">
            Matches require same client + same field + same conflict type
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-[var(--bg-elevated)] text-[var(--text-muted)]">
              <tr className="border-b border-[var(--border)]">
                <th className="py-2.5 px-4 font-semibold">Client &amp; Pump</th>
                <th className="py-2.5 px-3 font-semibold">Field &amp; Conflict</th>
                <th className="py-2.5 px-3 font-semibold">Choice Type &amp; Value</th>
                <th className="py-2.5 px-3 font-semibold">Reason &amp; Engineer</th>
                <th className="py-2.5 px-4 font-semibold text-right">Suggestions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {decisionMemories.map((m) => (
                <tr key={m.id} className="hover:bg-[var(--surface-subtle)]/60">
                  <td className="py-3 px-4 align-top">
                    <div className="font-semibold text-[var(--text)]">{m.clientName}</div>
                    <div className="font-mono text-[11px] text-[var(--accent)]">{m.pumpTag}</div>
                  </td>
                  <td className="py-3 px-3 align-top">
                    <div className="font-medium text-[var(--text)]">{m.fieldLabel}</div>
                    <div className="font-mono text-[10px] text-[var(--text-muted)]">
                      {m.field} · {m.conflictType}
                    </div>
                  </td>
                  <td className="py-3 px-3 align-top font-mono">
                    <div className="text-[11px] font-semibold text-[var(--text)]">
                      {m.choiceType === 'footnote_value'
                        ? 'Footnote value'
                        : m.choiceType === 'table_value'
                          ? 'Table value'
                          : 'Manual entry (info only)'}
                    </div>
                    <div className="text-[10px] text-[var(--text-muted)]">
                      {m.pumpTag} value: {m.chosenValue}
                    </div>
                  </td>
                  <td className="py-3 px-3 align-top max-w-sm">
                    <p className="text-[var(--text)] leading-snug">{m.reason}</p>
                    <div className="mt-1 text-[10px] text-[var(--text-muted)]">
                      {m.engineerName} · {new Date(m.timestamp).toLocaleString()}
                    </div>
                  </td>
                  <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => void toggleDecisionDoNotSuggest(m.id, !m.doNotSuggest)}
                      className={`inline-flex items-center gap-1.5 rounded-[2px] border px-3 py-1 text-[11px] font-medium transition-colors ${
                        m.doNotSuggest
                          ? 'border-[var(--border-strong)] bg-[var(--surface-subtle)] text-[var(--text-muted)] hover:text-[var(--text)]'
                          : 'border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent)] hover:opacity-90'
                      }`}
                    >
                      {m.doNotSuggest ? (
                        <>
                          <BellOff className="h-3 w-3" />
                          <span>Muted (re-enable)</span>
                        </>
                      ) : (
                        <>
                          <BellRing className="h-3 w-3" />
                          <span>Do not suggest again</span>
                        </>
                      )}
                    </button>
                  </td>
                </tr>
              ))}

              {decisionMemories.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-xs text-[var(--text-muted)]">
                    No stored decisions yet. Resolve a conflict (for example, the 85 °C vs. 110 °C temperature conflict on P-101A) to record it here and test suggestions on P-102.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
