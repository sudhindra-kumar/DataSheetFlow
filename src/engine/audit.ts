import type { AuditActionCategory, AuditEntry, UserRole } from '../types/datasheet';

export function createHistoryEntry(
  prevEntries: AuditEntry[],
  input: {
    actor: string;
    role: UserRole;
    action: AuditActionCategory;
    field: string;
    summary: string;
    beforeValue: string;
    afterValue: string;
    reason?: string;
    sourceRef: string;
    ruleId?: string | null;
    timestamp?: string;
  }
): AuditEntry {
  const seq = prevEntries.length + 1;
  return {
    id: `HIS-${String(seq).padStart(4, '0')}`,
    seq,
    timestamp: input.timestamp ?? new Date().toISOString(),
    actor: input.actor,
    role: input.role,
    action: input.action,
    field: input.field,
    summary: input.summary,
    beforeValue: input.beforeValue,
    afterValue: input.afterValue,
    reason: input.reason ?? '',
    sourceRef: input.sourceRef,
    ruleId: input.ruleId ?? null,
  };
}
