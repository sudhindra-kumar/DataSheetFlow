import type Database from 'better-sqlite3';
import { resolveMaterialFromDb } from './materials.ts';
import { calculateVendorPhysicsServer, type PumpDesignBasis } from './physics.ts';
import { type ClaimRecord, getProjectRules } from './rules.ts';
import { buildConsequenceSentence } from '../../shared/consequences.ts';
import { computeVendorTcoSummary, DEFAULT_TCO_SETTINGS } from '../../shared/tco.ts';
import type {
  ScoringWeights,
  TcoSettings,
  VendorEvaluationCell,
  VendorScoreSummary,
  VendorTcoSummary,
} from '../../src/types/datasheet.ts';

export type { ScoringWeights, TcoSettings };

export interface VendorOfferRow {
  id: string;
  project_id: string;
  vendor_id: string;
  document_id: string | null;
  casing_material: string;
  casing_grade_raw: string;
  rated_head_m: number;
  rated_flow_m3h: number;
  efficiency_pct: number | null;
  motor_rating_kw: number;
  npsh_required_m: number;
  bep_flow_m3h: number;
  max_temp_c: number | null;
  flange_class: string;
  seal_flush_scope: string;
  hydro_test_cert: number;
  curve_points_json: string;
  cover_letter_notes: string;
  exceptions_json: string;
  clarification_resolved: number;
  name: string;
  short_name: string;
  base_price_usd: number;
  price_is_synthetic: number;
  delivery_weeks: number;
}

export function normalizeWeightsTo100(weights: ScoringWeights): ScoringWeights {
  const m = Math.max(0, Number(weights.materialCompliance) || 0);
  const h = Math.max(0, Number(weights.hydraulicPerformance) || 0);
  const t = Math.max(0, Number(weights.testingCertification) || 0);
  const d = Math.max(0, Number(weights.deliverySchedule) || 0);
  const sum = m + h + t + d;
  if (sum <= 0) {
    return {
      materialCompliance: 35,
      hydraulicPerformance: 30,
      testingCertification: 20,
      deliverySchedule: 15,
    };
  }
  const nm = Math.round((m / sum) * 100);
  const nh = Math.round((h / sum) * 100);
  const nt = Math.round((t / sum) * 100);
  const nd = Math.max(0, 100 - nm - nh - nt);
  return {
    materialCompliance: nm,
    hydraulicPerformance: nh,
    testingCertification: nt,
    deliverySchedule: nd,
  };
}

export function getDesignBasisFromDb(db: Database.Database, projectId: string): PumpDesignBasis {
  const claims = db
    .prepare('SELECT id, normalized_value FROM claims WHERE project_id = ?')
    .all(projectId) as Array<{ id: string; normalized_value: string | null }>;
  const byId = new Map(claims.map((c) => [c.id, Number(c.normalized_value ?? NaN)]));
  const rules = getProjectRules(db, projectId);
  const motorRule = rules.find((r) => r.id === 'R-05');
  const bepRule = rules.find((r) => r.id === 'R-06');

  const normalFlow = Number.isFinite(byId.get('pds-flow')) ? byId.get('pds-flow')! : 113.56;
  const ratedFlow = Number.isFinite(byId.get('mds-rated-flow')) ? byId.get('mds-rated-flow')! : normalFlow * 1.1;

  return {
    densityKgM3: Number.isFinite(byId.get('pds-density')) ? byId.get('pds-density')! : 1000,
    normalFlowM3h: normalFlow,
    ratedFlowM3h: ratedFlow,
    diffHeadM: Number.isFinite(byId.get('pds-head')) ? byId.get('pds-head')! : 40,
    npshAvailableM: Number.isFinite(byId.get('pds-npsh')) ? byId.get('pds-npsh')! : 6.2,
    requiredMotorMarginPct: motorRule?.paramValue ?? 15,
    bepMinPct: bepRule?.paramValue ?? 70,
    bepMaxPct: 120,
  };
}

export function evaluateProjectVendorsDb(db: Database.Database, projectId: string): VendorEvaluationCell[] {
  const claims = db
    .prepare('SELECT * FROM claims WHERE project_id = ?')
    .all(projectId) as ClaimRecord[];
  const byId = new Map(claims.map((c) => [c.id, c]));

  const reqMaterial = String(byId.get('mds-casing-mat')?.normalized_value ?? '316L');
  const reqDesignTemp = Number(byId.get('mds-design-temp')?.normalized_value ?? 135);
  const reqFlange = String(byId.get('mds-flange-rating')?.normalized_value ?? 'ASME B16.5 Class 300');
  const reqSealFlush = String(byId.get('mds-seal-flush')?.value ?? 'API Plan 53A');
  const phVal = Number(byId.get('pds-ph')?.normalized_value ?? 3.5);
  const tempClaim = byId.get('pds-temp');
  const designTempClaim = byId.get('mds-design-temp');
  const tempStale = tempClaim?.state === 'stale' || designTempClaim?.state === 'stale';

  const basis = getDesignBasisFromDb(db, projectId);

  const offers = db
    .prepare(
      `SELECT vo.*, v.name, v.short_name, v.base_price_usd, v.price_is_synthetic, v.delivery_weeks
       FROM vendor_offers vo
       JOIN vendors v ON vo.project_id = v.project_id AND vo.vendor_id = v.id
       WHERE vo.project_id = ?
       ORDER BY v.id ASC`
    )
    .all(projectId) as VendorOfferRow[];

  if (offers.length === 0) return [];

  const existingRem = new Map<string, { cost: number; weeks: number }>();
  const oldEvals = db
    .prepare('SELECT vendor_id, requirement_id, remediation_cost_usd, remediation_weeks FROM evaluations WHERE project_id = ?')
    .all(projectId) as Array<{ vendor_id: string; requirement_id: string; remediation_cost_usd: number; remediation_weeks: number }>;
  for (const row of oldEvals) {
    existingRem.set(`${row.vendor_id}:${row.requirement_id}`, {
      cost: row.remediation_cost_usd,
      weeks: row.remediation_weeks,
    });
  }

  const maxHead = Math.max(...offers.map((o) => o.rated_head_m));
  const validEffs = offers.map((o) => o.efficiency_pct).filter((e): e is number => e !== null && Number.isFinite(e));
  const maxEff = validEffs.length > 0 ? Math.max(...validEffs) : null;

  const physicsList = offers.map((o) =>
    calculateVendorPhysicsServer(
      {
        vendorId: o.vendor_id,
        vendorName: o.name,
        shortName: o.short_name,
        ratedHeadM: o.rated_head_m,
        ratedFlowM3h: o.rated_flow_m3h,
        efficiencyPct: o.efficiency_pct,
        motorRatingKw: o.motor_rating_kw,
        npshRequiredM: o.npsh_required_m,
        bepFlowM3h: o.bep_flow_m3h,
      },
      basis
    )
  );
  const validMargins = physicsList
    .map((p) => p.motorMarginPct)
    .filter((m): m is number => m !== null && Number.isFinite(m));
  const maxMotorMargin = validMargins.length > 0 ? Math.max(...validMargins) : null;

  const now = new Date().toISOString();
  db.prepare('DELETE FROM evaluations WHERE project_id = ?').run(projectId);

  const insertEval = db.prepare(
    `INSERT INTO evaluations (
      id, project_id, vendor_id, requirement_id, requirement_label, status, required_display,
      offered_display, margin_display, reason_code, explanation, consequence, clause_tag, source_doc, source_quote,
      is_best_in_class, min_compliance_action, remediation_cost_usd, remediation_weeks, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  const results: VendorEvaluationCell[] = [];

  const pushCell = (cell: {
    vendorId: string;
    reqId: string;
    reqLabel: string;
    status: VendorEvaluationCell['status'];
    requiredDisplay: string;
    offeredDisplay: string;
    marginDisplay: string;
    reasonCode: string;
    explanation: string;
    consequence?: string;
    clauseTag: string;
    sourceDoc: string;
    sourceQuote: string;
    best?: boolean;
    minAction?: string;
    defaultCost?: number;
    defaultWeeks?: number;
  }) => {
    const rem = existingRem.get(`${cell.vendorId}:${cell.reqId}`);
    const cost = rem && rem.cost > 0 ? rem.cost : (cell.defaultCost ?? 0);
    const weeks = rem && rem.weeks > 0 ? rem.weeks : (cell.defaultWeeks ?? 0);
    const id = `${projectId}-${cell.vendorId}-${cell.reqId}`;

    insertEval.run(
      id,
      projectId,
      cell.vendorId,
      cell.reqId,
      cell.reqLabel,
      cell.status,
      cell.requiredDisplay,
      cell.offeredDisplay,
      cell.marginDisplay,
      cell.reasonCode,
      cell.explanation,
      cell.consequence ?? null,
      cell.clauseTag,
      cell.sourceDoc,
      cell.sourceQuote,
      cell.best ? 1 : 0,
      cell.minAction ?? null,
      cost,
      weeks,
      now
    );

    results.push({
      requirementId: cell.reqId,
      requirementLabel: cell.reqLabel,
      vendorId: cell.vendorId,
      status: cell.status,
      requiredDisplay: cell.requiredDisplay,
      offeredDisplay: cell.offeredDisplay,
      marginDisplay: cell.marginDisplay,
      reasonCode: cell.reasonCode,
      explanation: cell.explanation,
      consequence: cell.consequence,
      clauseTag: cell.clauseTag,
      sourceDoc: cell.sourceDoc,
      sourceQuote: cell.sourceQuote,
      isBestInClass: Boolean(cell.best),
      minComplianceAction: cell.minAction,
      remediationCostUsd: cost,
      remediationWeeks: weeks,
    });
  };

  offers.forEach((offer, idx) => {
    const phys = physicsList[idx];
    const matRes = resolveMaterialFromDb(
      db,
      `mat-${offer.vendor_id}`,
      offer.name,
      offer.casing_material,
      reqMaterial,
      phVal
    );
    const matStatus: VendorEvaluationCell['status'] =
      matRes.verdict === 'Identical'
        ? 'compliant'
        : matRes.verdict === 'Equivalent with conditions' || matRes.verdict === 'Unclear'
          ? 'unclear'
          : 'deviating';

    pushCell({
      vendorId: offer.vendor_id,
      reqId: 'casing',
      reqLabel: 'Casing Metallurgy',
      status: matStatus,
      requiredDisplay: reqMaterial,
      offeredDisplay: `${offer.casing_material} (${offer.casing_grade_raw})`,
      marginDisplay:
        matRes.verdict === 'Identical'
          ? 'Exact match'
          : matRes.verdict === 'Equivalent with conditions'
            ? 'Certificate required'
            : matRes.verdict === 'Unclear'
              ? 'Not in seed list'
              : 'Lower corrosion grade',
      reasonCode:
        matRes.verdict === 'Identical'
          ? 'WITHIN_SPEC'
          : matRes.verdict === 'Equivalent with conditions'
            ? 'EQUIV_CONDITIONAL'
            : matRes.verdict === 'Unclear'
              ? 'CONDITION_OPEN'
              : 'MAT_MISMATCH',
      explanation: `${matRes.reason} (${matRes.seedListNotice})`,
      consequence:
        matStatus === 'deviating'
          ? buildConsequenceSentence('vendor_deviation', { requirementId: 'casing', label: 'Casing Metallurgy' })
          : matStatus === 'unclear'
            ? buildConsequenceSentence('vendor_unclear', { requirementId: 'casing', label: 'Casing Metallurgy' })
            : undefined,
      clauseTag: 'R-03 · Project assumption',
      sourceDoc: `${offer.short_name} Bid PDF p.1`,
      sourceQuote: `Casing material offered: ${offer.casing_grade_raw}`,
      minAction:
        matStatus === 'deviating'
          ? 'Upgrade casing casting from 304 SS to 316L / ASTM A351 CF3M'
          : matStatus === 'unclear'
            ? 'Submit material test certificate confirming cast CF3M equivalence'
            : undefined,
      defaultCost: matStatus === 'deviating' ? 4200 : matStatus === 'unclear' ? 650 : 0,
      defaultWeeks: matStatus === 'deviating' ? 3 : 0,
    });

    const headDiff = offer.rated_head_m - basis.diffHeadM;
    pushCell({
      vendorId: offer.vendor_id,
      reqId: 'head',
      reqLabel: 'Differential Head at Duty',
      status: headDiff >= 0 ? 'compliant' : 'deviating',
      requiredDisplay: `${basis.diffHeadM.toFixed(1)} m`,
      offeredDisplay: `${offer.rated_head_m.toFixed(1)} m @ ${offer.rated_flow_m3h} m3/h`,
      marginDisplay: `${headDiff >= 0 ? '+' : ''}${headDiff.toFixed(1)} m`,
      reasonCode: headDiff >= 0 ? 'WITHIN_SPEC' : 'MARGIN_BELOW',
      explanation:
        headDiff >= 0
          ? `Offered head ${offer.rated_head_m.toFixed(1)} m meets required ${basis.diffHeadM.toFixed(1)} m.`
          : `Offered head is ${Math.abs(headDiff).toFixed(1)} m below required duty head.`,
      consequence:
        headDiff < 0
          ? buildConsequenceSentence('vendor_deviation', { requirementId: 'head', label: 'Differential Head' })
          : undefined,
      clauseTag: 'PDS Row 7 · Duty point',
      sourceDoc: `${offer.short_name} Bid PDF p.1`,
      sourceQuote: `Duty point: ${offer.rated_head_m} m at ${offer.rated_flow_m3h} m3/h`,
      best: offer.rated_head_m === maxHead,
    });

    const motorStatus: VendorEvaluationCell['status'] = phys.missingEfficiency
      ? 'unclear'
      : phys.motorPass
        ? 'compliant'
        : 'deviating';
    pushCell({
      vendorId: offer.vendor_id,
      reqId: 'motor',
      reqLabel: 'Driver Motor Sizing',
      status: motorStatus,
      requiredDisplay:
        phys.absorbedPowerKw !== null
          ? `>= ${(phys.absorbedPowerKw * (1 + basis.requiredMotorMarginPct / 100)).toFixed(1)} kW (+${basis.requiredMotorMarginPct}%)`
          : `>= +${basis.requiredMotorMarginPct}% above shaft power`,
      offeredDisplay:
        phys.absorbedPowerKw !== null
          ? `${offer.motor_rating_kw.toFixed(1)} kW (Shaft ${phys.absorbedPowerKw.toFixed(1)} kW)`
          : `${offer.motor_rating_kw.toFixed(1)} kW (Efficiency not stated)`,
      marginDisplay:
        phys.motorMarginPct !== null
          ? `${phys.motorMarginPct >= 0 ? '+' : ''}${phys.motorMarginPct.toFixed(1)}%`
          : 'Not enough data',
      reasonCode: phys.missingEfficiency
        ? 'CONDITION_OPEN'
        : phys.selfContradiction
          ? 'MOTOR_UNDERSIZED'
          : phys.motorPass
            ? 'WITHIN_SPEC'
            : 'MARGIN_BELOW',
      explanation: phys.missingEfficiency
        ? 'Pump efficiency was omitted; absorbed shaft power and motor margin cannot be verified.'
        : phys.selfContradiction
          ? `Self-contradiction: motor (${offer.motor_rating_kw} kW) is smaller than calculated shaft power (${phys.absorbedPowerKw!.toFixed(2)} kW).`
          : phys.motorPass
            ? `Motor provides +${phys.motorMarginPct!.toFixed(1)}% margin over absorbed shaft power.`
            : `Motor margin (+${phys.motorMarginPct!.toFixed(1)}%) is below required ${basis.requiredMotorMarginPct}%.`,
      consequence: phys.missingEfficiency
        ? buildConsequenceSentence('vendor_unclear', { requirementId: 'motor', label: 'Driver Motor Sizing' })
        : !phys.motorPass
          ? buildConsequenceSentence('physics_failure', { requirementId: 'motor', label: 'Driver Motor Sizing' })
          : undefined,
      clauseTag: 'R-05 · Project assumption',
      sourceDoc: `${offer.short_name} Bid PDF p.1`,
      sourceQuote: `Electric motor: ${offer.motor_rating_kw} kW, efficiency ${offer.efficiency_pct ?? 'not stated'}%`,
      best: maxMotorMargin !== null && phys.motorMarginPct === maxMotorMargin,
      minAction: !phys.motorPass
        ? phys.missingEfficiency
          ? 'Request guaranteed pump efficiency at rated duty to verify shaft power'
          : 'Upsize motor frame to 22 kW driver'
        : undefined,
      defaultCost: !phys.motorPass && !phys.missingEfficiency ? (phys.selfContradiction ? 2400 : 1800) : 0,
      defaultWeeks: !phys.motorPass && !phys.missingEfficiency ? 2 : 0,
    });

    const tempStatus: VendorEvaluationCell['status'] = tempStale
      ? 'stale'
      : offer.max_temp_c === null
        ? 'unclear'
        : offer.max_temp_c >= reqDesignTemp
          ? 'compliant'
          : 'deviating';
    pushCell({
      vendorId: offer.vendor_id,
      reqId: 'temp',
      reqLabel: 'Design Temp Rating',
      status: tempStatus,
      requiredDisplay: `>= ${reqDesignTemp.toFixed(0)} °C`,
      offeredDisplay: offer.max_temp_c !== null ? `${offer.max_temp_c} °C` : 'Not stated',
      marginDisplay:
        offer.max_temp_c !== null
          ? `${offer.max_temp_c - reqDesignTemp >= 0 ? '+' : ''}${(offer.max_temp_c - reqDesignTemp).toFixed(0)} °C`
          : 'Unknown',
      reasonCode: tempStale
        ? 'STALE_REVIEW'
        : offer.max_temp_c === null
          ? 'CONDITION_OPEN'
          : offer.max_temp_c >= reqDesignTemp
            ? 'WITHIN_SPEC'
            : 'MARGIN_BELOW',
      explanation: tempStale
        ? 'Upstream design temperature changed; vendor rating requires re-verification.'
        : offer.max_temp_c === null
          ? 'Maximum allowable temperature was omitted in the vendor offer.'
          : offer.max_temp_c >= reqDesignTemp
            ? `Rated to ${offer.max_temp_c} °C, meeting ${reqDesignTemp.toFixed(0)} °C design temperature.`
            : `Offered ${offer.max_temp_c} °C is below updated ${reqDesignTemp.toFixed(0)} °C design temperature.`,
      consequence:
        tempStatus === 'stale'
          ? buildConsequenceSentence('stale', { label: 'Design Temperature Rating' })
          : tempStatus === 'unclear'
            ? buildConsequenceSentence('vendor_unclear', { requirementId: 'temp', label: 'Design Temperature Rating' })
            : tempStatus === 'deviating'
              ? buildConsequenceSentence('vendor_deviation', {
                  requirementId: 'temp',
                  label: 'Design Temperature Rating',
                  required: `${reqDesignTemp.toFixed(0)} °C`,
                })
              : undefined,
      clauseTag: 'R-02 · Project assumption',
      sourceDoc: `${offer.short_name} Bid PDF p.1`,
      sourceQuote:
        offer.max_temp_c !== null
          ? `Max allowable working temperature: ${offer.max_temp_c} °C`
          : 'Max operating/design temperature field left blank',
      minAction:
        tempStatus === 'unclear'
          ? `Issue clarification requesting written confirmation of >= ${reqDesignTemp.toFixed(0)} °C rating`
          : tempStatus === 'deviating'
            ? 'Upgrade mechanical seal elastomers to FFKM rated for design temperature'
            : undefined,
      defaultCost: tempStatus === 'deviating' ? 1400 : 0,
      defaultWeeks: tempStatus === 'deviating' ? 2 : 0,
    });

    const sealExcluded = offer.seal_flush_scope.toLowerCase().includes('by others');
    pushCell({
      vendorId: offer.vendor_id,
      reqId: 'seal',
      reqLabel: 'Mechanical Seal & Flush Plan',
      status: sealExcluded ? 'deviating' : 'compliant',
      requiredDisplay: reqSealFlush || 'Engineered Flush Plan',
      offeredDisplay: offer.seal_flush_scope,
      marginDisplay: sealExcluded ? 'Scope gap' : 'Included',
      reasonCode: sealExcluded ? 'SCOPE_EXCLUDED' : 'WITHIN_SPEC',
      explanation: sealExcluded
        ? 'Cover letter exception shifts seal flush piping and reservoir scope to purchaser.'
        : `Included in vendor scope (${offer.seal_flush_scope}).`,
      consequence: sealExcluded
        ? buildConsequenceSentence('vendor_deviation', { requirementId: 'seal', label: 'Seal Flush Plan' })
        : undefined,
      clauseTag: 'MDS Seal Section',
      sourceDoc: `${offer.short_name} Cover Letter p.1`,
      sourceQuote: sealExcluded
        ? 'Exceptions & Clarifications: "Casing in 304 SS; seal flush by others."'
        : `Mechanical seal system: ${offer.seal_flush_scope}`,
      minAction: sealExcluded ? 'Add vendor-mounted API Plan 53A barrier fluid system to scope' : undefined,
      defaultCost: sealExcluded ? 3100 : 0,
      defaultWeeks: sealExcluded ? 2 : 0,
    });

    const flangeMatch = offer.flange_class === reqFlange;
    pushCell({
      vendorId: offer.vendor_id,
      reqId: 'flange',
      reqLabel: 'Nozzle Flange Rating',
      status: flangeMatch ? 'compliant' : 'deviating',
      requiredDisplay: reqFlange,
      offeredDisplay: offer.flange_class,
      marginDisplay: flangeMatch ? 'Match' : 'Mismatch',
      reasonCode: flangeMatch ? 'WITHIN_SPEC' : 'MAT_MISMATCH',
      explanation: `Vendor supplies ${offer.flange_class} flanges.`,
      consequence: !flangeMatch
        ? buildConsequenceSentence('vendor_deviation', { requirementId: 'flange', label: 'Nozzle Flange Rating' })
        : undefined,
      clauseTag: 'R-04 · Project assumption',
      sourceDoc: `${offer.short_name} Bid PDF p.1`,
      sourceQuote: `Suction/Discharge nozzles: ${offer.flange_class} RF`,
    });

    const hasHydro = Boolean(offer.hydro_test_cert);
    pushCell({
      vendorId: offer.vendor_id,
      reqId: 'hydro',
      reqLabel: 'Hydro-Test Certificate',
      status: hasHydro ? 'compliant' : 'missing',
      requiredDisplay: 'Witnessed Hydro-Test Cert',
      offeredDisplay: hasHydro ? 'Included in dossier' : 'Not stated / missing',
      marginDisplay: hasHydro ? 'Verified' : 'Missing',
      reasonCode: hasHydro ? 'WITHIN_SPEC' : 'CERT_MISSING',
      explanation: hasHydro
        ? 'Hydrostatic test certificate attached.'
        : 'Hydrostatic test certificate omitted from vendor bid.',
      consequence: !hasHydro
        ? buildConsequenceSentence('vendor_missing', { requirementId: 'hydro', label: 'Hydro-Test Certificate' })
        : undefined,
      clauseTag: 'QA Testing Requirement',
      sourceDoc: `${offer.short_name} QA Attachments`,
      sourceQuote: hasHydro
        ? 'Certified Hydrostatic Test Record enclosed.'
        : 'No hydro-test certificate found in bid attachment index.',
      minAction: !hasHydro ? 'Require witnessed hydrostatic test certificate prior to shipment' : undefined,
      defaultCost: !hasHydro ? 500 : 0,
      defaultWeeks: 0,
    });

    const effStatus: VendorEvaluationCell['status'] =
      offer.efficiency_pct === null
        ? 'missing'
        : phys.bepPass
          ? 'compliant'
          : 'deviating';
    pushCell({
      vendorId: offer.vendor_id,
      reqId: 'efficiency',
      reqLabel: 'Hydraulic Efficiency & BEP',
      status: effStatus,
      requiredDisplay: `${basis.bepMinPct}–120% BEP`,
      offeredDisplay:
        offer.efficiency_pct !== null
          ? `${offer.efficiency_pct}% (${phys.bepRatioPct.toFixed(0)}% BEP)`
          : `Not stated (${phys.bepRatioPct.toFixed(0)}% BEP)`,
      marginDisplay: offer.efficiency_pct !== null ? `${offer.efficiency_pct}%` : 'Missing',
      reasonCode:
        offer.efficiency_pct === null
          ? 'DATA_MISSING'
          : phys.bepPass
            ? 'WITHIN_SPEC'
            : 'MARGIN_BELOW',
      explanation:
        offer.efficiency_pct === null
          ? 'Pump efficiency at duty point was not stated in the offer.'
          : `Operates at ${phys.bepRatioPct.toFixed(1)}% of BEP (${offer.bep_flow_m3h} m3/h).`,
      consequence:
        effStatus === 'missing'
          ? buildConsequenceSentence('vendor_missing', { requirementId: 'efficiency', label: 'Pump Efficiency' })
          : effStatus === 'deviating'
            ? buildConsequenceSentence('vendor_deviation', { requirementId: 'efficiency', label: 'BEP Operating Range' })
            : undefined,
      clauseTag: 'R-06 · Project assumption',
      sourceDoc: `${offer.short_name} Curve Sheet`,
      sourceQuote:
        offer.efficiency_pct !== null
          ? `BEP flow ${offer.bep_flow_m3h} m3/h, guaranteed efficiency ${offer.efficiency_pct}%`
          : `BEP flow ${offer.bep_flow_m3h} m3/h; efficiency omitted`,
      best: maxEff !== null && offer.efficiency_pct === maxEff,
    });
  });

  return results;
}

export function scoreProjectVendorsServer(
  db: Database.Database,
  projectId: string,
  weights: ScoringWeights,
  tco: TcoSettings = DEFAULT_TCO_SETTINGS
): { scores: VendorScoreSummary[]; tcoSummary: VendorTcoSummary; normalizedWeights: ScoringWeights } {
  const normalizedWeights = normalizeWeightsTo100(weights);

  const offers = db
    .prepare(
      `SELECT vo.*, v.name, v.short_name, v.base_price_usd, v.price_is_synthetic, v.delivery_weeks
       FROM vendor_offers vo
       JOIN vendors v ON vo.project_id = v.project_id AND vo.vendor_id = v.id
       WHERE vo.project_id = ?
       ORDER BY v.id ASC`
    )
    .all(projectId) as VendorOfferRow[];

  if (offers.length === 0) {
    return {
      scores: [],
      tcoSummary: computeVendorTcoSummary([], tco),
      normalizedWeights,
    };
  }

  const cells = db
    .prepare('SELECT * FROM evaluations WHERE project_id = ?')
    .all(projectId) as Array<{
      vendor_id: string;
      requirement_id: string;
      status: string;
      remediation_cost_usd: number;
    }>;

  const basis = getDesignBasisFromDb(db, projectId);
  const physicsList = offers.map((o) =>
    calculateVendorPhysicsServer(
      {
        vendorId: o.vendor_id,
        vendorName: o.name,
        shortName: o.short_name,
        ratedHeadM: o.rated_head_m,
        ratedFlowM3h: o.rated_flow_m3h,
        efficiencyPct: o.efficiency_pct,
        motorRatingKw: o.motor_rating_kw,
        npshRequiredM: o.npsh_required_m,
        bepFlowM3h: o.bep_flow_m3h,
      },
      basis
    )
  );

  const tcoSummary = computeVendorTcoSummary(
    offers.map((o, idx) => ({
      vendorId: o.vendor_id,
      vendorName: o.name,
      shortName: o.short_name,
      purchasePrice: o.base_price_usd,
      priceIsSynthetic: Boolean(o.price_is_synthetic),
      shaftPowerKw: physicsList[idx].absorbedPowerKw,
      efficiencyPct: o.efficiency_pct,
    })),
    tco
  );
  const tcoByVendor = new Map(tcoSummary.rows.map((r) => [r.vendorId, r]));

  const minDelivery = Math.min(...offers.map((o) => o.delivery_weeks));

  const wNorm = {
    material: normalizedWeights.materialCompliance / 100,
    hydraulic: normalizedWeights.hydraulicPerformance / 100,
    testing: normalizedWeights.testingCertification / 100,
    delivery: normalizedWeights.deliverySchedule / 100,
  };

  const perVendor = offers.map((o, idx) => {
    const vCells = cells.filter((c) => c.vendor_id === o.vendor_id);
    const matCell = vCells.find((c) => c.requirement_id === 'casing');
    const sealCell = vCells.find((c) => c.requirement_id === 'seal');
    const tempCell = vCells.find((c) => c.requirement_id === 'temp');
    const hydroCell = vCells.find((c) => c.requirement_id === 'hydro');
    const phys = physicsList[idx];
    const tcoRow = tcoByVendor.get(o.vendor_id);

    let material = 100;
    if (matCell?.status === 'deviating') material -= 65;
    if (matCell?.status === 'unclear') material -= 20;
    if (sealCell?.status === 'deviating') material -= 20;
    if (tempCell?.status === 'unclear') material -= 15;
    if (tempCell?.status === 'deviating') material -= 25;
    if (tempCell?.status === 'stale') material -= 10;
    material = Math.max(5, material);

    let hydraulic = o.efficiency_pct !== null ? 60 + (o.efficiency_pct - 65) * 2.5 : 40;
    if (!phys.motorPass) hydraulic -= 30;
    if (phys.selfContradiction) hydraulic -= 25;
    if (!phys.npshPass) hydraulic -= 15;
    if (!phys.bepPass) hydraulic -= 15;
    hydraulic = Math.max(5, Math.min(100, hydraulic));

    const exceptions = JSON.parse(o.exceptions_json || '[]') as Array<{ type: string }>;
    let testing = hydroCell?.status === 'compliant' ? 95 : 40;
    if (exceptions.some((e) => e.type === 'hidden_exception')) testing -= 15;
    testing = Math.max(10, testing);

    const delivery = Math.max(25, Math.min(100, 100 - (o.delivery_weeks - minDelivery) * 8));

    const breakdown = {
      material: Math.round(material),
      hydraulic: Math.round(hydraulic),
      testing: Math.round(testing),
      delivery: Math.round(delivery),
    };
    const totalScore = Number(
      (
        material * wNorm.material +
        hydraulic * wNorm.hydraulic +
        testing * wNorm.testing +
        delivery * wNorm.delivery
      ).toFixed(1)
    );
    const remediationUsd = vCells.reduce((acc, c) => acc + (c.remediation_cost_usd || 0), 0);

    return {
      vendorId: o.vendor_id,
      vendorName: o.name,
      shortName: o.short_name,
      totalScore,
      breakdown,
      purchasePrice: o.base_price_usd,
      priceIsSynthetic: Boolean(o.price_is_synthetic),
      shaftPowerKw: tcoRow?.shaftPowerKw ?? phys.absorbedPowerKw,
      energyCost10Yr: tcoRow?.energyCost10Yr ?? null,
      energyCostNote: tcoRow?.energyCostNote,
      total10Yr: tcoRow?.total10Yr ?? null,
      deltaVsLowestTotal: tcoRow?.deltaVsLowestTotal ?? null,
      isCheapestToBuy: Boolean(tcoRow?.isCheapestToBuy),
      isLowest10YrTotal: Boolean(tcoRow?.isLowest10YrTotal),
      remediationUsd: Math.round(remediationUsd),
    };
  });

  const sorted = [...perVendor].sort((a, b) => b.totalScore - a.totalScore);
  const scores: VendorScoreSummary[] = sorted.map((item, idx) => ({
    ...item,
    rank: idx + 1,
  }));

  return { scores, tcoSummary, normalizedWeights };
}

export function mineExceptionsFromText(text: string, vendorId: string, shortName: string) {
  const triggerPatterns = [
    /\bexcept(?:ion|ions)?\b/i,
    /\bsubject to\b/i,
    /\bequivalent\b/i,
    /\bby others\b/i,
    /\bto be confirmed\b/i,
    /\bomitted\b/i,
  ];
  const sentences = text
    .split(/(?<=[.!?])\s+|\r?\n/)
    .map((s) => s.trim())
    .filter((s) => s.length > 8);

  const findings: Array<{
    id: string;
    sourceDoc: string;
    page: number;
    bbox: { x: number; y: number; w: number; h: number };
    quotedText: string;
    type: 'hidden_exception' | 'self_contradiction';
    severity: 'High' | 'Medium' | 'Low';
    summary: string;
    consequence: string;
    affectedRequirementId: string;
  }> = [];

  sentences.forEach((sentence, i) => {
    const matched = triggerPatterns.some((re) => re.test(sentence));
    if (!matched) return;
    const lower = sentence.toLowerCase();
    const affectedRequirementId = lower.includes('seal')
      ? 'seal'
      : lower.includes('304') || lower.includes('cf3m') || lower.includes('material') || lower.includes('casing')
        ? 'casing'
        : lower.includes('temp')
          ? 'temp'
          : lower.includes('hydro')
            ? 'hydro'
            : 'casing';

    findings.push({
      id: `exc-${vendorId}-${i + 1}`,
      sourceDoc: `${shortName} Offer PDF p.1`,
      page: 1,
      bbox: { x: 8, y: 60 + (i % 4) * 7, w: 84, h: 8 },
      quotedText: sentence,
      type: 'hidden_exception',
      severity: lower.includes('304') || lower.includes('by others') ? 'High' : 'Medium',
      summary: `Mined exception clause affecting "${affectedRequirementId}": ${sentence}`,
      consequence: buildConsequenceSentence('vendor_deviation', {
        requirementId: affectedRequirementId,
        label: affectedRequirementId,
      }),
      affectedRequirementId,
    });
  });

  return findings;
}
