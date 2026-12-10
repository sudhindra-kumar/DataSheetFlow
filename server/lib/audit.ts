import type Database from 'better-sqlite3';
import type { AuditActionCategory, AuditEntry } from '../../src/types/datasheet.ts';

export interface AuditRecord {
  id: string;
  seq: number;
  project_id: string;
  action_key: string | null;
  timestamp: string;
  actor: string;
  role: string;
  action: AuditActionCategory;
  field: string;
  summary: string;
  before_value: string;
  after_value: string;
  reason: string;
  source_ref: string;
  rule_id: string | null;
}

export interface AppendAuditInput {
  projectId: string;
  actionKey?: string | null;
  actor: string;
  role: string;
  /** Supports both new `action` and legacy `category` field name */
  action?: AuditActionCategory;
  category?: string;
  field?: string;
  summary: string;
  beforeValue: string;
  afterValue: string;
  reason?: string;
  sourceRef: string;
  ruleId?: string | null;
  timestamp?: string;
}

function normalizeAction(action?: string, category?: string): AuditActionCategory {
  const raw = (action || category || 'override').toLowerCase();
  if (raw === 'approval') return 'approval';
  if (raw === 'override' || raw === 'edit') return 'override';
  if (raw === 'conflict' || raw === 'resolution') return 'conflict';
  if (raw === 'ingest') return 'ingest';
  if (raw === 'rule') return 'rule';
  if (raw === 'ripple') return 'ripple';
  if (raw === 'vendor') return 'vendor';
  if (raw === 'reference') return 'reference';
  if (raw === 'snapshot') return 'snapshot';
  return 'system';
}

export function mapAuditRecordToDto(row: AuditRecord): AuditEntry {
  return {
    id: row.id,
    seq: row.seq,
    timestamp: row.timestamp,
    actor: row.actor,
    role: row.role,
    action: normalizeAction(row.action),
    field: row.field || row.source_ref || 'General',
    summary: row.summary,
    beforeValue: row.before_value,
    afterValue: row.after_value,
    reason: row.reason || '',
    sourceRef: row.source_ref,
    ruleId: row.rule_id,
  };
}

/**
 * Simple append-only, idempotent history table writer.
 * If `actionKey` is provided and already exists, returns the existing row without duplicating.
 */
export function appendAuditEntry(
  db: Database.Database,
  input: AppendAuditInput
): AuditRecord {
  const tx = db.transaction((): AuditRecord => {
    const cleanKey = input.actionKey?.trim() ? input.actionKey.trim() : null;
    if (cleanKey) {
      const existing = db
        .prepare('SELECT * FROM audit_log WHERE action_key = ?')
        .get(cleanKey) as AuditRecord | undefined;
      if (existing) {
        return existing;
      }
    }

    const last = db
      .prepare('SELECT seq FROM audit_log ORDER BY seq DESC LIMIT 1')
      .get() as { seq: number } | undefined;

    const seq = last ? last.seq + 1 : 1;
    const timestamp = input.timestamp ?? new Date().toISOString();
    const id = `HIS-${String(seq).padStart(4, '0')}`;
    const action = normalizeAction(input.action, input.category);
    const field = (input.field ?? input.sourceRef ?? 'Workspace').trim();
    const reason = (input.reason ?? '').trim();
    const ruleId = input.ruleId ?? null;

    db.prepare(
      `INSERT INTO audit_log
       (id, seq, project_id, action_key, timestamp, actor, role, action, field, summary, before_value, after_value, reason, source_ref, rule_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      seq,
      input.projectId,
      cleanKey,
      timestamp,
      input.actor,
      input.role,
      action,
      field,
      input.summary,
      input.beforeValue,
      input.afterValue,
      reason,
      input.sourceRef,
      ruleId
    );

    return {
      id,
      seq,
      project_id: input.projectId,
      action_key: cleanKey,
      timestamp,
      actor: input.actor,
      role: input.role,
      action,
      field,
      summary: input.summary,
      before_value: input.beforeValue,
      after_value: input.afterValue,
      reason,
      source_ref: input.sourceRef,
      rule_id: ruleId,
    };
  });

  return db.inTransaction ? tx() : tx.immediate();
}

export function listAuditEntries(
  db: Database.Database,
  projectId?: string,
  filter?: 'all' | 'approval' | 'override' | 'conflict'
): AuditEntry[] {
  let sql = 'SELECT * FROM audit_log';
  const params: unknown[] = [];
  const clauses: string[] = [];

  if (projectId) {
    clauses.push('project_id = ?');
    params.push(projectId);
  }
  if (filter && filter !== 'all') {
    clauses.push('action = ?');
    params.push(filter);
  }
  if (clauses.length > 0) {
    sql += ` WHERE ${clauses.join(' AND ')}`;
  }
  sql += ' ORDER BY seq ASC';

  const rows = db.prepare(sql).all(...params) as AuditRecord[];
  return rows.map(mapAuditRecordToDto);
}
