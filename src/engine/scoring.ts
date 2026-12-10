import {
  Claim,
  ScoringWeights,
  TcoSettings,
  VendorEvaluationCell,
  VendorOffer,
  VendorScoreSummary,
  VendorTcoSummary,
} from '../types/datasheet';
import { resolveMaterialEquivalence } from './materials';
import { evaluatePumpPhysics, PumpDesignBasis } from './physics';
import { buildConsequenceSentence } from '../../shared/consequences';
import { computeVendorTcoSummary, DEFAULT_TCO_SETTINGS } from '../../shared/tco';

export function normalizeScoringWeights(weights: ScoringWeights): ScoringWeights {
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

export function buildPumpDesignBasis(claims: Claim[], motorMarginPct = 15, bepMinPct = 70): PumpDesignBasis {
  const byId = new Map(claims.map((c) => [c.id, c]));
  const density = Number(byId.get('pds-density')?.normalizedValue ?? 1000);
  const normalFlow = Number(byId.get('pds-flow')?.normalizedValue ?? 113.56);
  const ratedFlow = Number(byId.get('mds-rated-flow')?.normalizedValue ?? normalFlow * 1.1);
  const diffHead = Number(byId.get('pds-head')?.normalizedValue ?? 40);
  const npshAvailable = Number(byId.get('pds-npsh')?.normalizedValue ?? 6.2);

  return {
    densityKgM3: Number.isFinite(density) ? density : 1000,
    normalFlowM3h: Number.isFinite(normalFlow) ? normalFlow : 113.56,
    ratedFlowM3h: Number.isFinite(ratedFlow) ? ratedFlow : 124.92,
    diffHeadM: Number.isFinite(diffHead) ? diffHead : 40,
    npshAvailableM: Number.isFinite(npshAvailable) ? npshAvailable : 6.2,
    requiredMotorMarginPct: motorMarginPct,
    bepMinPct,
    bepMaxPct: 120,
  };
}

export function evaluateVendorsAgainstMds(
  claims: Claim[],
  vendors: VendorOffer[],
  basis: PumpDesignBasis,
  staleClaimIds: Set<string> = new Set(),
  customRemediations: Record<string, { costUsd: number; weeks: number }> = {}
): VendorEvaluationCell[] {
  const byId = new Map(claims.map((c) => [c.id, c]));
  const reqMaterial = String(byId.get('mds-casing-mat')?.normalizedValue ?? '316L');
  const reqDesignTemp = Number(byId.get('mds-design-temp')?.normalizedValue ?? 135);
  const reqFlange = String(byId.get('mds-flange-rating')?.normalizedValue ?? 'ASME B16.5 Class 300');
  const reqSealFlush = String(byId.get('mds-seal-flush')?.value ?? 'API Plan 53A');
  const phVal = Number(byId.get('pds-ph')?.normalizedValue ?? 3.5);

  const cells: VendorEvaluationCell[] = [];
  const physicsList = vendors.map((v) => evaluatePumpPhysics(v, basis));
  const validMargins = physicsList
    .map((p) => p.motorMarginPct)
    .filter((m): m is number => m !== null && Number.isFinite(m));
  const maxMotorMargin = validMargins.length > 0 ? Math.max(...validMargins) : null;
  const maxHead = vendors.length > 0 ? Math.max(...vendors.map((v) => v.ratedHeadM)) : 0;
  const validEffs = vendors.map((v) => v.efficiencyPct).filter((e): e is number => e !== null && Number.isFinite(e));
  const maxEff = validEffs.length > 0 ? Math.max(...validEffs) : null;

  vendors.forEach((vendor, idx) => {
    const physics = physicsList[idx];
    const matRes = resolveMaterialEquivalence(
      `mat-${vendor.id}`,
      vendor.name,
      vendor.casingMaterial,
      reqMaterial,
      phVal
    );

    const matStatus: VendorEvaluationCell['status'] =
      matRes.verdict === 'Identical'
        ? 'compliant'
        : matRes.verdict === 'Equivalent with conditions' || matRes.verdict === 'Unclear'
          ? 'unclear'
          : 'deviating';
    const remMat = customRemediations[`${vendor.id}:casing`];
    cells.push({
      requirementId: 'casing',
      requirementLabel: 'Casing Metallurgy',
      vendorId: vendor.id,
      status: matStatus,
      requiredDisplay: reqMaterial,
      offeredDisplay: `${vendor.casingMaterial} (${vendor.casingGradeRaw})`,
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
      explanation: matRes.reason,
      consequence:
        matStatus === 'deviating'
          ? buildConsequenceSentence('vendor_deviation', { requirementId: 'casing', label: 'Casing Metallurgy' })
          : matStatus === 'unclear'
            ? buildConsequenceSentence('vendor_unclear', { requirementId: 'casing', label: 'Casing Metallurgy' })
            : undefined,
      clauseTag: 'R-03 · Project assumption',
      sourceDoc: `${vendor.shortName} Bid Datasheet p.1`,
      sourceQuote: `Casing material offered: ${vendor.casingGradeRaw} (${vendor.casingMaterial})`,
      minComplianceAction:
        matStatus === 'deviating'
          ? 'Upgrade casing casting from 304 SS to 316L / ASTM A351 CF3M'
          : matStatus === 'unclear'
            ? 'Submit material test certificate confirming cast CF3M equivalence'
            : undefined,
      remediationCostUsd: remMat?.costUsd ?? (matStatus === 'deviating' ? 4200 : matStatus === 'unclear' ? 650 : 0),
      remediationWeeks: remMat?.weeks ?? (matStatus === 'deviating' ? 3 : 0),
    });

    const headDiff = vendor.ratedHeadM - basis.diffHeadM;
    cells.push({
      requirementId: 'head',
      requirementLabel: 'Differential Head at Duty',
      vendorId: vendor.id,
      status: headDiff >= 0 ? 'compliant' : 'deviating',
      requiredDisplay: `${basis.diffHeadM.toFixed(1)} m`,
      offeredDisplay: `${vendor.ratedHeadM.toFixed(1)} m @ ${vendor.ratedFlowM3h} m3/h`,
      marginDisplay: `${headDiff >= 0 ? '+' : ''}${headDiff.toFixed(1)} m`,
      reasonCode: headDiff >= 0 ? 'WITHIN_SPEC' : 'MARGIN_BELOW',
      explanation:
        headDiff >= 0
          ? `Offered head ${vendor.ratedHeadM.toFixed(1)} m meets required ${basis.diffHeadM.toFixed(1)} m.`
          : `Offered head is ${Math.abs(headDiff).toFixed(1)} m below required duty head.`,
      consequence:
        headDiff < 0
          ? buildConsequenceSentence('vendor_deviation', { requirementId: 'head', label: 'Differential Head' })
          : undefined,
      clauseTag: 'PDS Row 7 · Duty point',
      sourceDoc: `${vendor.shortName} Pump Curve p.2`,
      sourceQuote: `Duty point: ${vendor.ratedHeadM} m at ${vendor.ratedFlowM3h} m3/h`,
      isBestInClass: vendor.ratedHeadM === maxHead,
    });

    const remMotor = customRemediations[`${vendor.id}:motor`];
    const motorStatus: VendorEvaluationCell['status'] = physics.missingEfficiency
      ? 'unclear'
      : physics.motorPass
        ? 'compliant'
        : 'deviating';
    cells.push({
      requirementId: 'motor',
      requirementLabel: 'Driver Motor Sizing',
      vendorId: vendor.id,
      status: motorStatus,
      requiredDisplay:
        physics.absorbedPowerKw !== null
          ? `>= ${(physics.absorbedPowerKw * (1 + basis.requiredMotorMarginPct / 100)).toFixed(1)} kW (+${basis.requiredMotorMarginPct}%)`
          : `>= +${basis.requiredMotorMarginPct}% above shaft power`,
      offeredDisplay:
        physics.absorbedPowerKw !== null
          ? `${vendor.motorRatingKw.toFixed(1)} kW (Shaft ${physics.absorbedPowerKw.toFixed(1)} kW)`
          : `${vendor.motorRatingKw.toFixed(1)} kW (Efficiency not stated)`,
      marginDisplay:
        physics.motorMarginPct !== null
          ? `${physics.motorMarginPct >= 0 ? '+' : ''}${physics.motorMarginPct.toFixed(1)}%`
          : 'Not enough data',
      reasonCode: physics.missingEfficiency
        ? 'CONDITION_OPEN'
        : physics.selfContradiction
          ? 'MOTOR_UNDERSIZED'
          : physics.motorPass
            ? 'WITHIN_SPEC'
            : 'MARGIN_BELOW',
      explanation: physics.missingEfficiency
        ? 'Pump efficiency was omitted; absorbed shaft power cannot be calculated.'
        : physics.selfContradiction
          ? `Self-contradiction: motor (${vendor.motorRatingKw} kW) is smaller than calculated shaft power (${physics.absorbedPowerKw!.toFixed(2)} kW).`
          : physics.motorPass
            ? `Motor provides +${physics.motorMarginPct!.toFixed(1)}% margin over absorbed power.`
            : `Motor margin (+${physics.motorMarginPct!.toFixed(1)}%) is below required ${basis.requiredMotorMarginPct}%.`,
      consequence: physics.missingEfficiency
        ? buildConsequenceSentence('vendor_unclear', { requirementId: 'motor', label: 'Driver Motor Sizing' })
        : !physics.motorPass
          ? buildConsequenceSentence('physics_failure', { requirementId: 'motor', label: 'Driver Motor Sizing' })
          : undefined,
      clauseTag: 'R-05 · Project assumption',
      sourceDoc: `${vendor.shortName} Bid Datasheet p.1`,
      sourceQuote: `Electric motor: ${vendor.motorRatingKw} kW, pump efficiency ${vendor.efficiencyPct ?? 'not stated'}%`,
      isBestInClass: maxMotorMargin !== null && physics.motorMarginPct === maxMotorMargin,
      minComplianceAction: !physics.motorPass
        ? physics.missingEfficiency
          ? 'Request guaranteed pump efficiency at rated duty'
          : 'Upsize motor frame to 22 kW driver'
        : undefined,
      remediationCostUsd: remMotor?.costUsd ?? (!physics.motorPass && !physics.missingEfficiency ? (physics.selfContradiction ? 2400 : 1800) : 0),
      remediationWeeks: remMotor?.weeks ?? (!physics.motorPass && !physics.missingEfficiency ? 2 : 0),
    });

    const tempStale = staleClaimIds.has('mds-design-temp') || staleClaimIds.has('pds-temp');
    const remTemp = customRemediations[`${vendor.id}:temp`];
    const tempStatus: VendorEvaluationCell['status'] = tempStale
      ? 'stale'
      : vendor.maxTempC === null
        ? 'unclear'
        : vendor.maxTempC >= reqDesignTemp
          ? 'compliant'
          : 'deviating';
    cells.push({
      requirementId: 'temp',
      requirementLabel: 'Design Temp Rating',
      vendorId: vendor.id,
      status: tempStatus,
      requiredDisplay: `>= ${reqDesignTemp.toFixed(0)} °C`,
      offeredDisplay: vendor.maxTempC !== null ? `${vendor.maxTempC} °C` : 'Not stated',
      marginDisplay:
        vendor.maxTempC !== null ? `${vendor.maxTempC - reqDesignTemp >= 0 ? '+' : ''}${(vendor.maxTempC - reqDesignTemp).toFixed(0)} °C` : 'Unknown',
      reasonCode: tempStale
        ? 'STALE_REVIEW'
        : vendor.maxTempC === null
          ? 'CONDITION_OPEN'
          : vendor.maxTempC >= reqDesignTemp
            ? 'WITHIN_SPEC'
            : 'MARGIN_BELOW',
      explanation: tempStale
        ? 'Design temperature updated upstream; vendor rating must be re-verified.'
        : vendor.maxTempC === null
          ? 'Maximum allowable temperature was left blank in vendor offer.'
          : vendor.maxTempC >= reqDesignTemp
            ? `Rated to ${vendor.maxTempC} °C, covering ${reqDesignTemp.toFixed(0)} °C design temperature.`
            : `Vendor max rating (${vendor.maxTempC} °C) is below design temperature (${reqDesignTemp.toFixed(0)} °C).`,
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
      sourceDoc: `${vendor.shortName} Bid Datasheet p.1`,
      sourceQuote:
        vendor.maxTempC !== null
          ? `Max allowable working temperature: ${vendor.maxTempC} °C`
          : 'Max operating/design temperature field left blank',
      minComplianceAction:
        tempStatus === 'unclear'
          ? `Issue clarification requesting confirmation of >= ${reqDesignTemp.toFixed(0)} °C rating`
          : tempStatus === 'deviating'
            ? 'Upgrade mechanical seal elastomers to FFKM'
            : undefined,
      remediationCostUsd: remTemp?.costUsd ?? (tempStatus === 'deviating' ? 1400 : 0),
      remediationWeeks: remTemp?.weeks ?? (tempStatus === 'deviating' ? 2 : 0),
    });

    const sealExcluded = vendor.sealFlushScope.toLowerCase().includes('by others');
    const remSeal = customRemediations[`${vendor.id}:seal`];
    cells.push({
      requirementId: 'seal',
      requirementLabel: 'Mechanical Seal & Flush Plan',
      vendorId: vendor.id,
      status: sealExcluded ? 'deviating' : 'compliant',
      requiredDisplay: reqSealFlush || 'Engineered Flush Plan',
      offeredDisplay: vendor.sealFlushScope,
      marginDisplay: sealExcluded ? 'Scope gap' : 'Included',
      reasonCode: sealExcluded ? 'SCOPE_EXCLUDED' : 'WITHIN_SPEC',
      explanation: sealExcluded
        ? 'Cover letter exception shifts seal flush piping and reservoir scope to purchaser.'
        : `Included in vendor scope (${vendor.sealFlushScope}).`,
      consequence: sealExcluded
        ? buildConsequenceSentence('vendor_deviation', { requirementId: 'seal', label: 'Seal Flush Plan' })
        : undefined,
      clauseTag: 'MDS Seal Section',
      sourceDoc: sealExcluded ? `${vendor.shortName} Cover Letter p.1` : `${vendor.shortName} Bid Datasheet p.2`,
      sourceQuote: sealExcluded
        ? 'Exceptions & Clarifications: "Casing in 304 SS; seal flush by others."'
        : `Mechanical seal system: ${vendor.sealFlushScope}`,
      minComplianceAction: sealExcluded
        ? 'Add vendor-mounted API Plan 53A barrier fluid system to scope'
        : undefined,
      remediationCostUsd: remSeal?.costUsd ?? (sealExcluded ? 3100 : 0),
      remediationWeeks: remSeal?.weeks ?? (sealExcluded ? 2 : 0),
    });

    const flangeMatch = vendor.flangeClass === reqFlange;
    cells.push({
      requirementId: 'flange',
      requirementLabel: 'Nozzle Flange Rating',
      vendorId: vendor.id,
      status: flangeMatch ? 'compliant' : 'deviating',
      requiredDisplay: reqFlange,
      offeredDisplay: vendor.flangeClass,
      marginDisplay: flangeMatch ? 'Match' : 'Mismatch',
      reasonCode: flangeMatch ? 'WITHIN_SPEC' : 'MAT_MISMATCH',
      explanation: `Vendor supplies ${vendor.flangeClass} flanges.`,
      consequence: !flangeMatch
        ? buildConsequenceSentence('vendor_deviation', { requirementId: 'flange', label: 'Nozzle Flange Rating' })
        : undefined,
      clauseTag: 'R-04 · Project assumption',
      sourceDoc: `${vendor.shortName} Bid Datasheet p.1`,
      sourceQuote: `Suction/Discharge nozzles: ${vendor.flangeClass} RF`,
    });

    const remCert = customRemediations[`${vendor.id}:hydro`];
    cells.push({
      requirementId: 'hydro',
      requirementLabel: 'Hydro-Test Certificate',
      vendorId: vendor.id,
      status: vendor.hydroTestCert ? 'compliant' : 'missing',
      requiredDisplay: 'Witnessed Hydro-Test Cert',
      offeredDisplay: vendor.hydroTestCert ? 'Included in dossier' : 'Not stated / missing',
      marginDisplay: vendor.hydroTestCert ? 'Verified' : 'Missing',
      reasonCode: vendor.hydroTestCert ? 'WITHIN_SPEC' : 'CERT_MISSING',
      explanation: vendor.hydroTestCert
        ? 'Hydrostatic test certificate enclosed.'
        : 'Hydrostatic test certificate omitted from vendor bid.',
      consequence: !vendor.hydroTestCert
        ? buildConsequenceSentence('vendor_missing', { requirementId: 'hydro', label: 'Hydro-Test Certificate' })
        : undefined,
      clauseTag: 'QA Testing Requirement',
      sourceDoc: `${vendor.shortName} QA Attachments`,
      sourceQuote: vendor.hydroTestCert
        ? 'Certified Hydrostatic Test Record enclosed.'
        : 'No hydro-test certificate found in bid attachment index.',
      minComplianceAction: !vendor.hydroTestCert
        ? 'Require witnessed hydrostatic test certificate prior to shipment'
        : undefined,
      remediationCostUsd: remCert?.costUsd ?? (!vendor.hydroTestCert ? 500 : 0),
      remediationWeeks: remCert?.weeks ?? 0,
    });

    const effStatus: VendorEvaluationCell['status'] =
      vendor.efficiencyPct === null
        ? 'missing'
        : physics.bepPass
          ? 'compliant'
          : 'deviating';
    cells.push({
      requirementId: 'efficiency',
      requirementLabel: 'Hydraulic Efficiency & BEP',
      vendorId: vendor.id,
      status: effStatus,
      requiredDisplay: `${basis.bepMinPct}–120% BEP`,
      offeredDisplay:
        vendor.efficiencyPct !== null
          ? `${vendor.efficiencyPct}% (${physics.bepRatioPct.toFixed(0)}% BEP)`
          : `Not stated (${physics.bepRatioPct.toFixed(0)}% BEP)`,
      marginDisplay: vendor.efficiencyPct !== null ? `${vendor.efficiencyPct}%` : 'Missing',
      reasonCode:
        vendor.efficiencyPct === null
          ? 'DATA_MISSING'
          : physics.bepPass
            ? 'WITHIN_SPEC'
            : 'MARGIN_BELOW',
      explanation:
        vendor.efficiencyPct === null
          ? 'Pump efficiency at duty point was not stated in the offer.'
          : `Operates at ${physics.bepRatioPct.toFixed(1)}% of BEP (${vendor.bepFlowM3h} m3/h).`,
      consequence:
        effStatus === 'missing'
          ? buildConsequenceSentence('vendor_missing', { requirementId: 'efficiency', label: 'Pump Efficiency' })
          : effStatus === 'deviating'
            ? buildConsequenceSentence('vendor_deviation', { requirementId: 'efficiency', label: 'BEP Operating Range' })
            : undefined,
      clauseTag: 'R-06 · Project assumption',
      sourceDoc: `${vendor.shortName} Curve Sheet`,
      sourceQuote:
        vendor.efficiencyPct !== null
          ? `BEP flow ${vendor.bepFlowM3h} m3/h, guaranteed efficiency ${vendor.efficiencyPct}%`
          : `BEP flow ${vendor.bepFlowM3h} m3/h; efficiency omitted`,
      isBestInClass: maxEff !== null && vendor.efficiencyPct === maxEff,
    });
  });

  return cells;
}

export function scoreVendorsDeterministic(
  vendors: VendorOffer[],
  cells: VendorEvaluationCell[],
  basis: PumpDesignBasis,
  weights: ScoringWeights,
  tco: TcoSettings = DEFAULT_TCO_SETTINGS
): { scores: VendorScoreSummary[]; tcoSummary: VendorTcoSummary; normalizedWeights: ScoringWeights } {
  const normalizedWeights = normalizeScoringWeights(weights);
  if (vendors.length === 0) {
    return {
      scores: [],
      tcoSummary: computeVendorTcoSummary([], tco),
      normalizedWeights,
    };
  }

  const physicsList = vendors.map((v) => evaluatePumpPhysics(v, basis));
  const tcoSummary = computeVendorTcoSummary(
    vendors.map((v, idx) => ({
      vendorId: v.id,
      vendorName: v.name,
      shortName: v.shortName,
      purchasePrice: v.basePriceUsd,
      priceIsSynthetic: v.priceIsSynthetic !== false,
      shaftPowerKw: physicsList[idx].absorbedPowerKw,
      efficiencyPct: v.efficiencyPct,
    })),
    tco
  );
  const tcoByVendor = new Map(tcoSummary.rows.map((r) => [r.vendorId, r]));
  const minDelivery = Math.min(...vendors.map((v) => v.deliveryWeeks));

  const wNorm = {
    material: normalizedWeights.materialCompliance / 100,
    hydraulic: normalizedWeights.hydraulicPerformance / 100,
    testing: normalizedWeights.testingCertification / 100,
    delivery: normalizedWeights.deliverySchedule / 100,
  };

  const perVendor = vendors.map((v, idx) => {
    const vCells = cells.filter((c) => c.vendorId === v.id);
    const matCell = vCells.find((c) => c.requirementId === 'casing');
    const sealCell = vCells.find((c) => c.requirementId === 'seal');
    const tempCell = vCells.find((c) => c.requirementId === 'temp');
    const hydroCell = vCells.find((c) => c.requirementId === 'hydro');
    const phys = physicsList[idx];
    const tcoRow = tcoByVendor.get(v.id);

    let material = 100;
    if (matCell?.status === 'deviating') material -= 65;
    if (matCell?.status === 'unclear') material -= 20;
    if (sealCell?.status === 'deviating') material -= 20;
    if (tempCell?.status === 'unclear') material -= 15;
    if (tempCell?.status === 'deviating') material -= 25;
    if (tempCell?.status === 'stale') material -= 10;
    material = Math.max(5, material);

    let hydraulic = v.efficiencyPct !== null ? 60 + (v.efficiencyPct - 65) * 2.5 : 40;
    if (!phys.motorPass) hydraulic -= 30;
    if (phys.selfContradiction) hydraulic -= 25;
    if (!phys.npshPass) hydraulic -= 15;
    if (!phys.bepPass) hydraulic -= 15;
    hydraulic = Math.max(5, Math.min(100, hydraulic));

    let testing = hydroCell?.status === 'compliant' ? 95 : 40;
    if (v.exceptions.some((e) => e.type === 'hidden_exception')) testing -= 15;
    testing = Math.max(10, testing);

    const delivery = Math.max(25, Math.min(100, 100 - (v.deliveryWeeks - minDelivery) * 8));

    const totalScore = Number(
      (
        material * wNorm.material +
        hydraulic * wNorm.hydraulic +
        testing * wNorm.testing +
        delivery * wNorm.delivery
      ).toFixed(1)
    );
    const remediationUsd = vCells.reduce((acc, c) => acc + (c.remediationCostUsd || 0), 0);

    return {
      vendorId: v.id,
      vendorName: v.name,
      shortName: v.shortName,
      totalScore,
      breakdown: {
        material: Math.round(material),
        hydraulic: Math.round(hydraulic),
        testing: Math.round(testing),
        delivery: Math.round(delivery),
      },
      purchasePrice: v.basePriceUsd,
      priceIsSynthetic: v.priceIsSynthetic !== false,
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
