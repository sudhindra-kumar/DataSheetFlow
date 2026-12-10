import crypto from 'crypto';
import type Database from 'better-sqlite3';
import type { ConflictOption, DecisionMemoryRecord, DecisionSuggestion } from '../../src/types/datasheet.ts';
import type { ClaimRecord } from './rules.ts';

export interface RecordDecisionMemoryInput {
  clientName: string;
  pumpTag: string;
  projectId: string;
  field: string;
  fieldLabel: string;
  conflictType: string;
  choiceType: 'table_value' | 'footnote_value' | 'manual_value';
  chosenValue: string;
  reason: string;
  engineerName: string;
  timestamp?: string;
}

interface DecisionMemoryRow {
  id: string;
  client_name: string;
  pump_tag: string;
  project_id: string;
  field: string;
  field_label: string;
  conflict_type: string;
  choice_type: 'table_value' | 'footnote_value' | 'manual_value';
  chosen_value: string;
  reason: string;
  engineer_name: string;
  timestamp: string;
  do_not_suggest: number;
}

function mapRow(row: DecisionMemoryRow): DecisionMemoryRecord {
  return {
    id: row.id,
    clientName: row.client_name,
    pumpTag: row.pump_tag,
    projectId: row.project_id,
    field: row.field,
    fieldLabel: row.field_label,
    conflictType: row.conflict_type,
    choiceType: row.choice_type,
    chosenValue: row.chosen_value,
    reason: row.reason,
    engineerName: row.engineer_name,
    timestamp: row.timestamp,
    doNotSuggest: Boolean(row.do_not_suggest),
  };
}

export function recordDecisionMemory(
  db: Database.Database,
  input: RecordDecisionMemoryInput
): DecisionMemoryRecord {
  const id = `MEM-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const timestamp = input.timestamp ?? new Date().toISOString();

  db.prepare(
    `INSERT INTO decision_memory
     (id, client_name, pump_tag, project_id, field, field_label, conflict_type, choice_type, chosen_value, reason, engineer_name, timestamp, do_not_suggest)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`
  ).run(
    id,
    input.clientName,
    input.pumpTag,
    input.projectId,
    input.field,
    input.fieldLabel,
    input.conflictType,
    input.choiceType,
    input.chosenValue,
    input.reason,
    input.engineerName,
    timestamp
  );

  return {
    id,
    clientName: input.clientName,
    pumpTag: input.pumpTag,
    projectId: input.projectId,
    field: input.field,
    fieldLabel: input.fieldLabel,
    conflictType: input.conflictType,
    choiceType: input.choiceType,
    chosenValue: input.chosenValue,
    reason: input.reason,
    engineerName: input.engineerName,
    timestamp,
    doNotSuggest: false,
  };
}

export function listDecisionMemories(
  db: Database.Database,
  search?: string
): DecisionMemoryRecord[] {
  const q = search?.trim().toLowerCase();
  const rows = db
    .prepare('SELECT * FROM decision_memory ORDER BY timestamp DESC')
    .all() as DecisionMemoryRow[];
  const mapped = rows.map(mapRow);
  if (!q) return mapped;
  return mapped.filter(
    (m) =>
      m.field.toLowerCase().includes(q) ||
      m.fieldLabel.toLowerCase().includes(q) ||
      m.clientName.toLowerCase().includes(q) ||
      m.pumpTag.toLowerCase().includes(q) ||
      m.reason.toLowerCase().includes(q)
  );
}

export function setDecisionDoNotSuggest(
  db: Database.Database,
  memoryId: string,
  doNotSuggest: boolean
): DecisionMemoryRecord | null {
  const res = db
    .prepare('UPDATE decision_memory SET do_not_suggest = ? WHERE id = ?')
    .run(doNotSuggest ? 1 : 0, memoryId);
  if (res.changes === 0) return null;
  const row = db.prepare('SELECT * FROM decision_memory WHERE id = ?').get(memoryId) as DecisionMemoryRow | undefined;
  return row ? mapRow(row) : null;
}

/**
 * Finds matching Decision Memory suggestions for flagged/unresolved claims on a project.
 * Strictly requires SAME client_name, SAME field, SAME conflict_type, different pump/project,
 * and do_not_suggest = 0.
 * Never copies numbers across pumps: maps choiceType (table_value / footnote_value) to the
 * new pump's OWN candidate option; manual_value is shown as info only (canOneClickApply = false).
 */
export function findDecisionSuggestionsForProject(
  db: Database.Database,
  projectId: string
): Record<string, DecisionSuggestion> {
  const project = db
    .prepare('SELECT id, tag, client_name FROM projects WHERE id = ?')
    .get(projectId) as { id: string; tag: string; client_name: string } | undefined;
  if (!project) return {};

  const claims = db
    .prepare('SELECT * FROM claims WHERE project_id = ?')
    .all(projectId) as ClaimRecord[];

  const memories = db
    .prepare(
      `SELECT * FROM decision_memory
       WHERE client_name = ? AND project_id != ? AND do_not_suggest = 0
       ORDER BY timestamp DESC`
    )
    .all(project.client_name, projectId) as DecisionMemoryRow[];

  if (memories.length === 0) return {};

  const suggestions: Record<string, DecisionSuggestion> = {};

  for (const claim of claims) {
    // Only suggest for open/unresolved flags or missing/abstained fields
    const isOpenFlag =
      (claim.state === 'flagged' && !claim.selected_conflict_id) ||
      claim.state === 'abstained' ||
      claim.status === 'missing';
    if (!isOpenFlag) continue;

    const conflictType =
      claim.conflict_type ||
      (claim.conflict_options_json ? 'table_vs_footnote' : claim.status === 'missing' ? 'missing_field' : 'flagged_field');

    const match = memories.find(
      (m) => m.field === claim.id && m.conflict_type === conflictType
    );
    if (!match) continue;

    const memory = mapRow(match);
    const dateLabel = new Date(memory.timestamp).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });

    const options: ConflictOption[] = claim.conflict_options_json
      ? (JSON.parse(claim.conflict_options_json) as ConflictOption[])
      : [];

    if (memory.choiceType === 'manual_value') {
      suggestions[claim.id] = {
        memory,
        canOneClickApply: false,
        resolvedOptionId: null,
        resolvedValueDisplay: memory.chosenValue,
        bannerText: `Earlier manual entry on ${memory.pumpTag} by ${memory.engineerName} on ${dateLabel}: entered "${memory.chosenValue}" (${memory.reason}). Shown for information only.`,
      };
      continue;
    }

    // Match the stored choice TYPE against THIS pump's own options
    const targetOption = options.find((opt) => {
      if (opt.choiceType) return opt.choiceType === memory.choiceType;
      if (memory.choiceType === 'footnote_value') return /footnote|upset/i.test(opt.id + ' ' + opt.label);
      if (memory.choiceType === 'table_value') return /table|normal/i.test(opt.id + ' ' + opt.label);
      return false;
    });

    if (!targetOption) continue;

    suggestions[claim.id] = {
      memory,
      canOneClickApply: true,
      resolvedOptionId: targetOption.id,
      resolvedValueDisplay: `${targetOption.value} ${targetOption.unit}`.trim(),
      bannerText: `Similar conflict resolved on ${memory.pumpTag} by ${memory.engineerName} on ${dateLabel}: "${memory.reason}". Apply the same choice (${memory.choiceType === 'footnote_value' ? 'footnote value' : 'table value'} → ${targetOption.value} ${targetOption.unit})?`,
    };
  }

  return suggestions;
}
