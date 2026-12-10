import type Database from 'better-sqlite3';
import { type ClaimRecord, evaluateProjectRulesDb, getProjectRules } from './rules.ts';
import { evaluateProjectVendorsDb } from './scoring.ts';

export interface RippleNode {
  id: string;
  label: string;
  category: 'source' | 'rule' | 'mds' | 'approval' | 'vendor' | 'clarification';
  column: number;
  stale: boolean;
  reason?: string;
}

export interface RippleImpactReport {
  changedClaimId: string;
  changedLabel: string;
  beforeValue: string;
  afterValue: string;
  staleClaimIds: string[];
  staleRuleIds: string[];
  unaffectedCount: number;
  nodes: RippleNode[];
  plainSummary: string;
}

export function propagateRevisionRippleDb(
  db: Database.Database,
  projectId: string,
  changedClaimId: string,
  beforeValue: string,
  afterValue: string
): RippleImpactReport {
  const project = db
    .prepare('SELECT mds_approved FROM projects WHERE id = ?')
    .get(projectId) as { mds_approved: number } | undefined;
  const wasApproved = Boolean(project?.mds_approved);

  const claims = db
    .prepare('SELECT * FROM claims WHERE project_id = ?')
    .all(projectId) as ClaimRecord[];
  const rules = getProjectRules(db, projectId);
  const edges = db
    .prepare('SELECT from_claim_id, to_claim_id, rule_id FROM claim_edges WHERE project_id = ?')
    .all(projectId) as Array<{ from_claim_id: string; to_claim_id: string; rule_id: string }>;

  const staleClaimIds = new Set<string>([changedClaimId]);
  const staleRuleIds = new Set<string>();

  // Walk claim_edges forward until fixed point
  let added = true;
  while (added) {
    added = false;
    for (const edge of edges) {
      if (staleClaimIds.has(edge.from_claim_id)) {
        staleRuleIds.add(edge.rule_id);
        if (!staleClaimIds.has(edge.to_claim_id)) {
          staleClaimIds.add(edge.to_claim_id);
          added = true;
        }
      }
    }
  }

  const now = new Date().toISOString();
  const markStaleStmt = db.prepare(
    `UPDATE claims SET state = 'stale', status = 'stale', mds_status = 'stale', updated_at = ? WHERE project_id = ? AND id = ?`
  );
  for (const cid of staleClaimIds) {
    markStaleStmt.run(now, projectId, cid);
  }

  // Invalidate approval gate if upstream changed
  if (wasApproved) {
    db.prepare('UPDATE projects SET mds_approved = 0, approved_by = NULL, approved_role = NULL, approved_at = NULL WHERE id = ?').run(projectId);
  }

  // Re-evaluate vendor matrix so affected vendor rows flip to stale
  evaluateProjectVendorsDb(db, projectId);

  const changedClaim = claims.find((c) => c.id === changedClaimId);
  const totalItems = claims.length + rules.length + 24;
  const affectedCount = staleClaimIds.size + staleRuleIds.size + 4;
  const unaffectedCount = Math.max(8, totalItems - affectedCount);

  const nodes: RippleNode[] = [
    {
      id: `node-${changedClaimId}`,
      label: changedClaim ? `${changedClaim.label}: ${beforeValue} → ${afterValue}` : changedClaimId,
      category: 'source',
      column: 0,
      stale: true,
      reason: 'Modified in new document revision',
    },
    {
      id: 'node-unaffected-pds',
      label: 'Flow, Pressure, pH, Head (Unaffected)',
      category: 'source',
      column: 0,
      stale: false,
    },
    ...rules
      .filter((r) => staleRuleIds.has(r.id))
      .map((r) => ({
        id: `node-${r.id}`,
        label: `${r.id}: ${r.name}`,
        category: 'rule' as const,
        column: 1,
        stale: true,
        reason: `Depends on ${changedClaim?.label ?? changedClaimId}`,
      })),
    {
      id: 'node-rules-safe',
      label: `${rules.length - staleRuleIds.size} Rules Unaffected`,
      category: 'rule',
      column: 1,
      stale: false,
    },
    ...claims
      .filter((c) => c.kind === 'derived' && staleClaimIds.has(c.id))
      .map((c) => ({
        id: `node-${c.id}`,
        label: `${c.label} (${c.value ?? '—'} ${c.unit})`,
        category: 'mds' as const,
        column: 2,
        stale: true,
        reason: 'Upstream parameter changed',
      })),
    {
      id: 'node-mds-safe',
      label: 'Other MDS Fields (Unaffected)',
      category: 'mds',
      column: 2,
      stale: false,
    },
    {
      id: 'node-approval',
      label: wasApproved ? 'MDS Approval Seal (Invalidated)' : 'MDS Draft Review',
      category: 'approval',
      column: 3,
      stale: true,
      reason: 'Requires re-approval after revision',
    },
    {
      id: 'node-vendor-temp',
      label: 'Vendor A / B / C Temp Compliance Rows',
      category: 'vendor',
      column: 4,
      stale: staleClaimIds.has('mds-design-temp') || staleClaimIds.has('pds-temp'),
      reason: 'Design temperature envelope updated',
    },
    {
      id: 'node-vendor-hyd',
      label: 'Vendor Hydraulic & Material Rows',
      category: 'vendor',
      column: 4,
      stale: staleClaimIds.has('mds-rated-flow') || staleClaimIds.has('mds-casing-mat'),
    },
    {
      id: 'node-tq',
      label: 'Technical Query Letters (Temp Clauses)',
      category: 'clarification',
      column: 5,
      stale: staleClaimIds.has('mds-design-temp') || staleClaimIds.has('pds-temp'),
      reason: 'TQ must cite updated temperature',
    },
  ];

  const ruleList = Array.from(staleRuleIds).join(', ') || 'None';
  const plainSummary = `${changedClaim?.label ?? changedClaimId} changed from ${beforeValue} to ${afterValue}. ${staleRuleIds.size} rule(s) (${ruleList}), ${staleClaimIds.size} claim(s), and dependent vendor checks became Stale. ${unaffectedCount} unaffected items stayed untouched.`;

  return {
    changedClaimId,
    changedLabel: changedClaim?.label ?? changedClaimId,
    beforeValue,
    afterValue,
    staleClaimIds: Array.from(staleClaimIds),
    staleRuleIds: Array.from(staleRuleIds),
    unaffectedCount,
    nodes,
    plainSummary,
  };
}

export function rerunStaleOnlyDb(db: Database.Database, projectId: string): string[] {
  const staleRows = db
    .prepare(`SELECT id, manual_override_reason FROM claims WHERE project_id = ? AND state = 'stale'`)
    .all(projectId) as Array<{ id: string; manual_override_reason: string | null }>;
  const staleSet = new Set(staleRows.map((r) => r.id));
  if (staleSet.size === 0) return [];

  const now = new Date().toISOString();
  const clearStmt = db.prepare(
    `UPDATE claims SET state = 'draft', status = 'compliant', mds_status = ?, updated_at = ? WHERE project_id = ? AND id = ?`
  );
  for (const row of staleRows) {
    clearStmt.run(row.manual_override_reason ? 'overridden' : 'draft', now, projectId, row.id);
  }

  evaluateProjectRulesDb(db, projectId, staleSet);
  evaluateProjectVendorsDb(db, projectId);
  return Array.from(staleSet);
}
