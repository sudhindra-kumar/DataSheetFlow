import { normalizeUnitValue } from './units';
import { resolveMaterialEquivalence } from './materials';
import { evaluatePumpPhysics } from './physics';
import { buildPumpDesignBasis, evaluateVendorsAgainstMds, scoreVendorsDeterministic } from './scoring';
import { createInitialPumpClaims, DEMO_VENDORS } from '../data/demoPumpPackage';
import { computeLifetimeEnergyCost } from '../../shared/tco';
import { ALL_FLAG_CONSEQUENCE_TYPES, buildConsequenceSentence, countWords } from '../../shared/consequences';

export interface SelfCheckAssertion {
  id: string;
  name: string;
  passed: boolean;
  expected: string;
  actual: string;
}

export function runAllEngineSelfChecks(): {
  allPassed: boolean;
  passedCount: number;
  totalCount: number;
  assertions: SelfCheckAssertion[];
} {
  const assertions: SelfCheckAssertion[] = [];

  // 1. Unit Conversion: 500 GPM (US) -> 113.56 m3/h
  const flowConv = normalizeUnitValue(500, 'GPM (US)', 'flow');
  const flowOk =
    flowConv.ok &&
    flowConv.normalizedValue !== null &&
    Math.abs(flowConv.normalizedValue - 113.56235) < 0.01;
  assertions.push({
    id: 'CHK-01',
    name: 'US GPM to m3/h normalization',
    passed: flowOk,
    expected: '113.56 m3/h',
    actual: flowConv.normalizedValue ? `${flowConv.normalizedValue.toFixed(2)} m3/h` : 'Failed',
  });

  // 2. Dimensional check blocks pressure passed to flow
  const dimReject = normalizeUnitValue(4.0, 'psi', 'flow');
  assertions.push({
    id: 'CHK-02',
    name: 'Dimensional check rejects psi in flow field',
    passed: !dimReject.ok && dimReject.error === 'DIMENSION_MISMATCH',
    expected: 'DIMENSION_MISMATCH',
    actual: dimReject.error ?? 'Accepted',
  });

  // 3. Physics check catches Vendor C undersized 15 kW motor vs ~17.2 kW absorbed
  const claims = createInitialPumpClaims();
  const basis = buildPumpDesignBasis(claims, 15, 70);
  const vendorC = DEMO_VENDORS.find((v) => v.id === 'vendor-c')!;
  const physC = evaluatePumpPhysics(vendorC, basis);
  const absKw = physC.absorbedPowerKw ?? 0;
  assertions.push({
    id: 'CHK-03',
    name: 'Pump hydraulic & shaft power physics (Vendor C)',
    passed: physC.selfContradiction && absKw > 17.0 && absKw < 17.4,
    expected: 'P_abs ≈ 17.19 kW > 15 kW (Self-contradiction)',
    actual: `P_abs = ${physC.absorbedPowerKw !== null ? physC.absorbedPowerKw.toFixed(2) : 'N/A'} kW, flag=${physC.selfContradiction}`,
  });

  // 4. Reduced Materials Seed List: CF3M vs 316L, 304L or better vs 316L/304, unknown grade
  const cf3m = resolveMaterialEquivalence('t1', 'Vendor C', 'CF3M', '316L', 3.5);
  const ss304 = resolveMaterialEquivalence('t2', 'Vendor B', '304', '304L or better', 3.5);
  const ss316 = resolveMaterialEquivalence('t3', 'Vendor A', '316L', '304L or better', 3.5);
  assertions.push({
    id: 'CHK-04',
    name: 'Materials seed list rules (316L, CF3M, 304)',
    passed:
      cf3m.verdict === 'Equivalent with conditions' &&
      ss304.verdict === 'Not equivalent' &&
      ss316.verdict === 'Identical',
    expected: 'CF3M=Conditional, 304=Rejected, 316L=Accepted',
    actual: `CF3M=${cf3m.verdict}, 304=${ss304.verdict}, 316L=${ss316.verdict}`,
  });

  // 5. Lifetime Energy Cost formula (1.0 kW * 8000 h * 10 yrs * 8.00 = 640,000) + missing efficiency
  const energyKnown = computeLifetimeEnergyCost(1.0, {
    operatingHoursPerYear: 8000,
    assetLifeYears: 10,
    tariffPerKwh: 8.0,
  });
  const energyMissing = computeLifetimeEnergyCost(null, {
    operatingHoursPerYear: 8000,
    assetLifeYears: 10,
    tariffPerKwh: 8.0,
  });
  const cells = evaluateVendorsAgainstMds(claims, DEMO_VENDORS, basis);
  const { scores } = scoreVendorsDeterministic(
    DEMO_VENDORS,
    cells,
    basis,
    { materialCompliance: 35, hydraulicPerformance: 30, testingCertification: 20, deliverySchedule: 15 },
    { tariffPerKwh: 8.0, operatingHoursPerYear: 8000, assetLifeYears: 10, currency: 'USD' }
  );
  assertions.push({
    id: 'CHK-05',
    name: '10-year lifetime energy cost & weighted ranking',
    passed: energyKnown === 640000 && energyMissing === null && scores[0]?.vendorId === 'vendor-a',
    expected: '1 kW = 640,000; null eff = null; Rank #1 = Vendor A',
    actual: `1 kW = ${energyKnown}; null = ${energyMissing}; Rank #1 = ${scores[0]?.vendorId ?? 'none'}`,
  });

  // 6. Consequence sentence coverage across all flag types (max 25 words each)
  const consequenceOk = ALL_FLAG_CONSEQUENCE_TYPES.every((t) => {
    const s = buildConsequenceSentence(t, { label: 'Parameter', fieldId: 'pds-temp', requirementId: 'casing' });
    const w = countWords(s);
    return w > 3 && w <= 25;
  });
  assertions.push({
    id: 'CHK-06',
    name: 'Consequence sentences defined for every flag type',
    passed: consequenceOk,
    expected: `All ${ALL_FLAG_CONSEQUENCE_TYPES.length} flag types <= 25 words`,
    actual: consequenceOk ? 'All covered' : 'Missing or over-length sentence',
  });

  const passedCount = assertions.filter((a) => a.passed).length;
  return {
    allPassed: passedCount === assertions.length,
    passedCount,
    totalCount: assertions.length,
    assertions,
  };
}
