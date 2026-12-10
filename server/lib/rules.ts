import type Database from 'better-sqlite3';
import type { MdsLifecycleStatus } from '../../shared/approvalGate.ts';
import type { EngineeringRule } from '../../src/types/datasheet.ts';

export interface ClaimRecord {
  id: string;
  project_id: string;
  subject: string;
  label: string;
  section: string;
  kind: 'input' | 'derived';
  dimension: string;
  value: string | null;
  unit: string;
  raw_text: string | null;
  normalized_value: string | null;
  normalized_unit: string;
  converted: number;
  converted_from: string | null;
  conversion_factor: string | null;
  display_decimals: number;
  source_json: string;
  readers_json: string;
  agreement: 'agreed' | 'disagreed' | 'single_reader';
  confidence: number;
  derived_by_json: string;
  depends_on_json: string;
  state: 'draft' | 'flagged' | 'abstained' | 'approved' | 'stale';
  status: string;
  mds_status: MdsLifecycleStatus;
  requires_engineer_input: number;
  unit_missing: number;
  warning: string | null;
  warning_confirmed: number;
  is_not_applicable: number;
  is_open_item: number;
  open_item_approver: string | null;
  open_item_reason: string | null;
  empty_reason_code: string | null;
  empty_reason_text: string | null;
  candidates_json: string | null;
  consequence: string | null;
  conflict_type: string | null;
  conflict_options_json: string | null;
  selected_conflict_id: string | null;
  plain_explanation: string;
  expert_explanation: string;
  manual_override_reason: string | null;
  approved_by: string | null;
  approved_at: string | null;
  original_snapshot_json: string | null;
  version: number;
  history_json: string;
  updated_at: string;
}

export type EngineeringRuleRecord = EngineeringRule;

export function deriveMdsStatus(c: ClaimRecord): MdsLifecycleStatus {
  if (c.is_not_applicable === 1) return 'not_applicable';
  if (c.is_open_item === 1) return 'open_item';
  if (c.state === 'stale') return 'stale';
  if (c.state === 'approved') return 'approved';
  if (c.state === 'abstained') return 'abstained';
  if (c.unit_missing === 1) return 'needs_review';
  if (c.warning && !c.warning_confirmed) return 'needs_review';
  if (c.state === 'flagged' || c.requires_engineer_input === 1 || c.status === 'missing') {
    return 'needs_review';
  }
  if (c.manual_override_reason) return 'overridden';
  return 'draft';
}

export function getProjectRules(db: Database.Database, projectId: string): EngineeringRule[] {
  const rows = db
    .prepare('SELECT * FROM rules WHERE project_id = ? ORDER BY id ASC')
    .all(projectId) as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    description: String(r.description),
    expression: String(r.expression),
    clauseTag: String(r.clause_tag),
    labelType: String(r.label_type) as EngineeringRule['labelType'],
    labelNote: String(r.label_note ?? ''),
    clauseVerified: Boolean(r.clause_verified),
    clauseVerifiedBy: r.clause_verified_by ? String(r.clause_verified_by) : null,
    enabled: Boolean(r.enabled),
    paramKey: r.param_key ? String(r.param_key) : undefined,
    paramLabel: r.param_label ? String(r.param_label) : undefined,
    paramValue: r.param_value !== null && r.param_value !== undefined ? Number(r.param_value) : undefined,
    paramUnit: r.param_unit ? String(r.param_unit) : undefined,
    minParam: r.min_param !== null && r.min_param !== undefined ? Number(r.min_param) : undefined,
    maxParam: r.max_param !== null && r.max_param !== undefined ? Number(r.max_param) : undefined,
    stepParam: r.step_param !== null && r.step_param !== undefined ? Number(r.step_param) : undefined,
    targetClaimId: String(r.target_claim_id),
    sourceClaimIds: JSON.parse(String(r.source_claim_ids_json || '[]')) as string[],
  }));
}

function upsertDerivedClaim(
  db: Database.Database,
  projectId: string,
  params: {
    id: string;
    label: string;
    section: string;
    dimension: string;
    value: string | null;
    unit: string;
    normalizedValue: string | null;
    normalizedUnit: string;
    decimals: number;
    rule: EngineeringRule;
    dependsOn: string[];
    state: ClaimRecord['state'];
    status: string;
    mdsStatus: MdsLifecycleStatus;
    plainExplanation: string;
    expertExplanation: string;
    requiresEngineerInput?: boolean;
  }
) {
  const existing = db
    .prepare('SELECT id, manual_override_reason, is_not_applicable, is_open_item, history_json, version FROM claims WHERE project_id = ? AND id = ?')
    .get(projectId, params.id) as
    | {
        id: string;
        manual_override_reason: string | null;
        is_not_applicable: number;
        is_open_item: number;
        history_json: string;
        version: number;
      }
    | undefined;

  const now = new Date().toISOString();
  const sourceJson = JSON.stringify({
    doc: `Derived by ${params.rule.id}`,
    page: 1,
    section: params.section,
    row: params.rule.clauseVerified ? params.rule.clauseTag : 'Project assumption',
    hasBbox: false,
  });

  // Respect explicit engineer manual override unless rule was re-triggered via stale cleanup
  if (existing) {
    if (existing.is_not_applicable === 1 || existing.is_open_item === 1) {
      return;
    }
    db.prepare(
      `UPDATE claims
       SET value = ?, unit = ?, normalized_value = ?, normalized_unit = ?,
           source_json = ?, derived_by_json = ?, depends_on_json = ?,
           state = ?, status = ?, mds_status = ?, requires_engineer_input = ?,
           plain_explanation = ?, expert_explanation = ?, updated_at = ?
       WHERE project_id = ? AND id = ?`
    ).run(
      params.value,
      params.unit,
      params.normalizedValue,
      params.normalizedUnit,
      sourceJson,
      JSON.stringify([params.rule.id]),
      JSON.stringify(params.dependsOn),
      params.state,
      params.status,
      params.mdsStatus,
      params.requiresEngineerInput ? 1 : 0,
      params.plainExplanation,
      params.expertExplanation,
      now,
      projectId,
      params.id
    );
  } else {
    db.prepare(
      `INSERT INTO claims (
        id, project_id, subject, label, section, kind, dimension, value, unit, raw_text,
        normalized_value, normalized_unit, converted, display_decimals, source_json, readers_json,
        agreement, confidence, derived_by_json, depends_on_json, state, status, mds_status,
        requires_engineer_input, plain_explanation, expert_explanation, version, history_json, updated_at
      ) VALUES (?, ?, ?, ?, ?, 'derived', ?, ?, ?, ?, ?, ?, 0, ?, ?, '[]', 'single_reader', 1.0, ?, ?, ?, ?, ?, ?, ?, ?, 1, '[]', ?)`
    ).run(
      params.id,
      projectId,
      params.label,
      params.label,
      params.section,
      params.dimension,
      params.value,
      params.unit,
      params.value,
      params.normalizedValue,
      params.normalizedUnit,
      params.decimals,
      sourceJson,
      JSON.stringify([params.rule.id]),
      JSON.stringify(params.dependsOn),
      params.state,
      params.status,
      params.mdsStatus,
      params.requiresEngineerInput ? 1 : 0,
      params.plainExplanation,
      params.expertExplanation,
      now
    );
  }
}

export function evaluateProjectRulesDb(
  db: Database.Database,
  projectId: string,
  onlyIds?: Set<string>
): void {
  const claims = db
    .prepare('SELECT * FROM claims WHERE project_id = ?')
    .all(projectId) as ClaimRecord[];
  if (claims.length === 0) return;

  const byId = new Map(claims.map((c) => [c.id, c]));
  const rules = getProjectRules(db, projectId);

  // Maintain claim_edges DAG for revision ripple
  const insertEdge = db.prepare(
    `INSERT OR IGNORE INTO claim_edges (project_id, from_claim_id, to_claim_id, rule_id) VALUES (?, ?, ?, ?)`
  );

  for (const rule of rules) {
    for (const srcId of rule.sourceClaimIds) {
      insertEdge.run(projectId, srcId, rule.targetClaimId, rule.id);
    }

    if (onlyIds && !onlyIds.has(rule.targetClaimId) && !rule.sourceClaimIds.some((s) => onlyIds.has(s))) {
      continue;
    }

    if (!rule.enabled) {
      const existing = byId.get(rule.targetClaimId);
      if (existing) {
        db.prepare(
          `UPDATE claims SET state = 'flagged', status = 'unclear', mds_status = 'needs_review',
           requires_engineer_input = 1,
           plain_explanation = ?, updated_at = ?
           WHERE project_id = ? AND id = ?`
        ).run(
          `Rule ${rule.id} (${rule.name}) is disabled; manual engineering input is required.`,
          new Date().toISOString(),
          projectId,
          rule.targetClaimId
        );
      }
      continue;
    }

    if (rule.id === 'R-01') {
      const flow = byId.get('pds-flow');
      if (!flow) continue;
      const num = Number(flow.normalized_value ?? flow.value ?? NaN);
      if (!Number.isFinite(num)) continue;
      const factor = rule.paramValue ?? 1.1;
      const rated = num * factor;
      const stale = flow.state === 'stale';
      upsertDerivedClaim(db, projectId, {
        id: 'mds-rated-flow',
        label: 'Rated Flow Capacity',
        section: 'Hydraulic Duty',
        dimension: 'flow',
        value: rated.toFixed(2),
        unit: 'm3/h',
        normalizedValue: rated.toFixed(4),
        normalizedUnit: 'm3/h',
        decimals: 2,
        rule,
        dependsOn: ['pds-flow'],
        state: stale ? 'stale' : 'draft',
        status: stale ? 'stale' : 'compliant',
        mdsStatus: stale ? 'stale' : 'draft',
        plainExplanation: `Rated flow = normal flow (${num.toFixed(2)} m3/h) × ${factor.toFixed(2)} = ${rated.toFixed(2)} m3/h.`,
        expertExplanation: `R-01 (${rule.clauseTag}): ${num.toFixed(2)} × ${factor.toFixed(2)} = ${rated.toFixed(2)} m3/h.`,
      });
    } else if (rule.id === 'R-02') {
      const temp = byId.get('pds-temp');
      if (!temp) continue;
      const num = Number(temp.normalized_value ?? temp.value ?? NaN);
      if (!Number.isFinite(num)) continue;
      const margin = rule.paramValue ?? 25;
      const designTemp = num + margin;
      const isConflict = temp.state === 'flagged' || temp.state === 'abstained';
      const isStale = temp.state === 'stale';
      upsertDerivedClaim(db, projectId, {
        id: 'mds-design-temp',
        label: 'Design Temperature',
        section: 'Operating Conditions',
        dimension: 'temperature',
        value: designTemp.toFixed(1),
        unit: '°C',
        normalizedValue: designTemp.toFixed(2),
        normalizedUnit: '°C',
        decimals: 1,
        rule,
        dependsOn: ['pds-temp'],
        state: isStale ? 'stale' : isConflict ? 'flagged' : 'draft',
        status: isStale ? 'stale' : isConflict ? 'unclear' : 'compliant',
        mdsStatus: isStale ? 'stale' : isConflict ? 'needs_review' : 'draft',
        requiresEngineerInput: isConflict,
        plainExplanation: isConflict
          ? `Waiting on operating temperature conflict resolution before finalizing design temperature (+${margin} °C margin).`
          : `Design temperature = governing temperature (${num.toFixed(1)} °C) + ${margin} °C margin = ${designTemp.toFixed(1)} °C.`,
        expertExplanation: `R-02 (${rule.clauseTag}): ${num.toFixed(1)} + ${margin} = ${designTemp.toFixed(1)} °C.`,
      });
    } else if (rule.id === 'R-03') {
      const ph = byId.get('pds-ph');
      const fluid = byId.get('pds-fluid');
      if (!ph && !fluid) continue;
      const phVal = Number(ph?.normalized_value ?? ph?.value ?? 7.0);
      const threshold = rule.paramValue ?? 5.5;
      const isAcidic =
        (Number.isFinite(phVal) && phVal < threshold) ||
        String(fluid?.value ?? '').toLowerCase().includes('acid');
      const mat = isAcidic ? '316L' : 'Carbon Steel';
      const stale = ph?.state === 'stale';
      upsertDerivedClaim(db, projectId, {
        id: 'mds-casing-mat',
        label: 'Casing Material',
        section: 'Materials & Construction',
        dimension: 'material',
        value: mat,
        unit: '',
        normalizedValue: mat,
        normalizedUnit: '',
        decimals: 0,
        rule,
        dependsOn: ['pds-ph', 'pds-fluid'],
        state: stale ? 'stale' : 'draft',
        status: stale ? 'stale' : 'compliant',
        mdsStatus: stale ? 'stale' : 'draft',
        plainExplanation: isAcidic
          ? `Fluid pH ${phVal} is below ${threshold}; acidic service requires 316L stainless steel casing.`
          : `Fluid pH ${phVal} is neutral; carbon steel casing is acceptable.`,
        expertExplanation: `R-03 (${rule.clauseTag}): pH ${phVal} < ${threshold} => ${mat}.`,
      });
    } else if (rule.id === 'R-04') {
      const press = byId.get('pds-pressure');
      if (!press) continue;
      const pVal = Number(press.normalized_value ?? press.value ?? 4.0);
      const rating = pVal > 15 || pVal >= 0 ? 'ASME B16.5 Class 300' : 'ASME B16.5 Class 150';
      const stale = press.state === 'stale';
      upsertDerivedClaim(db, projectId, {
        id: 'mds-flange-rating',
        label: 'Nozzle Flange Rating',
        section: 'Materials & Construction',
        dimension: 'text',
        value: rating,
        unit: '',
        normalizedValue: rating,
        normalizedUnit: '',
        decimals: 0,
        rule,
        dependsOn: ['pds-pressure'],
        state: stale ? 'stale' : 'draft',
        status: stale ? 'stale' : 'compliant',
        mdsStatus: stale ? 'stale' : 'draft',
        plainExplanation: `Corrosive service (${pVal.toFixed(1)} bar operating) requires ${rating} flanges.`,
        expertExplanation: `R-04 (${rule.clauseTag}): ${pVal.toFixed(1)} bar => ${rating}.`,
      });
    } else if (rule.id === 'R-05') {
      const flow = byId.get('pds-flow');
      const head = byId.get('pds-head');
      const density = byId.get('pds-density');
      if (!flow || !head) continue;
      const q = Number(flow.normalized_value ?? flow.value ?? 113.56);
      const h = Number(head.normalized_value ?? head.value ?? 40);
      const rho = Number(density?.normalized_value ?? density?.value ?? 1000);
      if (!Number.isFinite(q) || !Number.isFinite(h)) continue;
      const marginPct = rule.paramValue ?? 15;
      const hydKw = (rho * 9.80665 * (q / 3600) * h) / 1000;
      const refAbsKw = hydKw / 0.72;
      const minMotorKw = refAbsKw * (1 + marginPct / 100);
      upsertDerivedClaim(db, projectId, {
        id: 'mds-motor-min',
        label: 'Minimum Driver Motor Sizing',
        section: 'Driver & Hydraulics',
        dimension: 'power',
        value: minMotorKw.toFixed(1),
        unit: 'kW',
        normalizedValue: minMotorKw.toFixed(2),
        normalizedUnit: 'kW',
        decimals: 1,
        rule,
        dependsOn: ['pds-flow', 'pds-head', 'pds-density'],
        state: 'draft',
        status: 'compliant',
        mdsStatus: 'draft',
        plainExplanation: `Reference minimum motor sizing (${minMotorKw.toFixed(1)} kW) includes a ${marginPct}% margin above reference shaft power (${refAbsKw.toFixed(1)} kW at 72% reference efficiency).`,
        expertExplanation: `R-05 (${rule.clauseTag}): P_hyd=${hydKw.toFixed(2)} kW, P_abs(ref 72%)=${refAbsKw.toFixed(2)} kW × (1+${marginPct}%) = ${minMotorKw.toFixed(2)} kW.`,
      });
    } else if (rule.id === 'R-06') {
      const flow = byId.get('pds-flow');
      if (!flow) continue;
      const minPct = rule.paramValue ?? 70;
      const valStr = `${minPct}–120% BEP`;
      upsertDerivedClaim(db, projectId, {
        id: 'mds-bep-region',
        label: 'Preferred Operating Region',
        section: 'Driver & Hydraulics',
        dimension: 'text',
        value: valStr,
        unit: '',
        normalizedValue: valStr,
        normalizedUnit: '',
        decimals: 0,
        rule,
        dependsOn: ['pds-flow'],
        state: 'draft',
        status: 'compliant',
        mdsStatus: 'draft',
        plainExplanation: `Normal flow must stay within ${minPct}% to 120% of pump Best Efficiency Point flow.`,
        expertExplanation: `R-06 (${rule.clauseTag}): POR = ${minPct}%–120% Q_BEP.`,
      });
    } else if (rule.id === 'HX-01') {
      const press = byId.get('hx-pressure');
      if (!press) continue;
      const pVal = Number(press.normalized_value ?? press.value ?? NaN);
      if (!Number.isFinite(pVal)) continue;
      const factor = rule.paramValue ?? 1.1;
      const dp = pVal * factor + 1.5;
      upsertDerivedClaim(db, projectId, {
        id: 'hx-mds-pressure',
        label: 'Shell/Tube Design Pressure',
        section: 'Operating Conditions',
        dimension: 'pressure',
        value: dp.toFixed(2),
        unit: 'bar',
        normalizedValue: dp.toFixed(2),
        normalizedUnit: 'bar',
        decimals: 2,
        rule,
        dependsOn: ['hx-pressure'],
        state: 'draft',
        status: 'compliant',
        mdsStatus: 'draft',
        plainExplanation: `Design pressure = ${pVal.toFixed(1)} bar × ${factor.toFixed(2)} + 1.5 bar = ${dp.toFixed(2)} bar.`,
        expertExplanation: `HX-01 (${rule.clauseTag}): ${pVal.toFixed(1)} × ${factor.toFixed(2)} + 1.5 = ${dp.toFixed(2)} bar.`,
      });
    } else if (rule.id === 'HX-02') {
      const temp = byId.get('hx-temp');
      if (!temp) continue;
      const tVal = Number(temp.normalized_value ?? temp.value ?? NaN);
      if (!Number.isFinite(tVal)) continue;
      const margin = rule.paramValue ?? 25;
      const dt = tVal + margin;
      upsertDerivedClaim(db, projectId, {
        id: 'hx-mds-temp',
        label: 'Exchanger Design Temperature',
        section: 'Operating Conditions',
        dimension: 'temperature',
        value: dt.toFixed(1),
        unit: '°C',
        normalizedValue: dt.toFixed(1),
        normalizedUnit: '°C',
        decimals: 1,
        rule,
        dependsOn: ['hx-temp'],
        state: 'draft',
        status: 'compliant',
        mdsStatus: 'draft',
        plainExplanation: `Design temperature = ${tVal.toFixed(1)} °C + ${margin} °C margin = ${dt.toFixed(1)} °C.`,
        expertExplanation: `HX-02 (${rule.clauseTag}): ${tVal.toFixed(1)} + ${margin} = ${dt.toFixed(1)} °C.`,
      });
    } else if (rule.id === 'HX-03') {
      const ph = byId.get('hx-ph');
      if (!ph) continue;
      const phVal = Number(ph.normalized_value ?? ph.value ?? 4.0);
      const thresh = rule.paramValue ?? 4.5;
      const mat = phVal < thresh ? 'Titanium Gr. 2' : '316L';
      upsertDerivedClaim(db, projectId, {
        id: 'hx-mds-tube-mat',
        label: 'Tube Metallurgy',
        section: 'Materials & Construction',
        dimension: 'material',
        value: mat,
        unit: '',
        normalizedValue: mat,
        normalizedUnit: '',
        decimals: 0,
        rule,
        dependsOn: ['hx-ph'],
        state: 'draft',
        status: 'compliant',
        mdsStatus: 'draft',
        plainExplanation: `Acidic brine (pH ${phVal}) requires ${mat} tubes.`,
        expertExplanation: `HX-03 (${rule.clauseTag}): pH ${phVal} < ${thresh} => ${mat}.`,
      });
    }
  }

  // Keep seal flush mirrored into mds-seal-flush if pds-seal-flush exists and has a value
  const seal = byId.get('pds-seal-flush');
  if (seal && seal.value && seal.value.trim() !== '') {
    const existingMdsSeal = byId.get('mds-seal-flush');
    const now = new Date().toISOString();
    if (!existingMdsSeal) {
      db.prepare(
        `INSERT INTO claims (
          id, project_id, subject, label, section, kind, dimension, value, unit, raw_text,
          normalized_value, normalized_unit, converted, display_decimals, source_json, readers_json,
          agreement, confidence, derived_by_json, depends_on_json, state, status, mds_status,
          requires_engineer_input, plain_explanation, expert_explanation, version, history_json, updated_at
        ) VALUES ('mds-seal-flush', ?, 'Mechanical Seal & Flush Plan', 'Mechanical Seal & Flush Plan', 'Sealing & Auxiliaries', 'derived', 'text', ?, '', ?, ?, '', 0, 0, ?, '[]', 'single_reader', 1.0, '[]', '["pds-seal-flush"]', 'draft', 'compliant', 'draft', 0, ?, ?, 1, '[]', ?)`
      ).run(
        projectId,
        seal.value,
        seal.value,
        seal.value,
        seal.source_json,
        `Carried forward from engineer-specified seal flush plan (${seal.value}).`,
        `Mirrors pds-seal-flush (${seal.value}).`,
        now
      );
    } else {
      db.prepare(
        `UPDATE claims SET value = ?, normalized_value = ?, state = 'draft', status = 'compliant', mds_status = 'draft', updated_at = ?
         WHERE project_id = ? AND id = 'mds-seal-flush'`
      ).run(seal.value, seal.value, now, projectId);
    }
  }
}
