import { PhysicsCheckResult, VendorOffer } from '../types/datasheet';

const GRAVITY = 9.80665; // m/s^2

export interface PumpDesignBasis {
  densityKgM3: number;
  normalFlowM3h: number;
  ratedFlowM3h: number;
  diffHeadM: number;
  npshAvailableM: number;
  requiredMotorMarginPct: number;
  bepMinPct: number;
  bepMaxPct: number;
}

export function evaluatePumpPhysics(
  vendor: VendorOffer,
  basis: PumpDesignBasis
): PhysicsCheckResult {
  const flowM3h = vendor.ratedFlowM3h || basis.normalFlowM3h;
  const flowM3s = flowM3h / 3600;
  const headM = vendor.ratedHeadM || basis.diffHeadM;

  const hydraulicPowerKw = (basis.densityKgM3 * GRAVITY * flowM3s * headM) / 1000;

  const hasValidEfficiency =
    vendor.efficiencyPct !== null &&
    vendor.efficiencyPct !== undefined &&
    Number.isFinite(vendor.efficiencyPct) &&
    vendor.efficiencyPct > 0 &&
    vendor.efficiencyPct <= 100;

  const absorbedPowerKw = hasValidEfficiency
    ? hydraulicPowerKw / (vendor.efficiencyPct! / 100)
    : null;

  const motorMarginPct =
    absorbedPowerKw !== null && absorbedPowerKw > 0
      ? ((vendor.motorRatingKw - absorbedPowerKw) / absorbedPowerKw) * 100
      : null;

  const motorPass =
    motorMarginPct !== null ? motorMarginPct >= basis.requiredMotorMarginPct : false;

  const npshMarginM = basis.npshAvailableM - vendor.npshRequiredM;
  const npshPass = npshMarginM >= 1.0;

  const bepRatioPct = (basis.normalFlowM3h / Math.max(1, vendor.bepFlowM3h)) * 100;
  const bepPass =
    bepRatioPct >= basis.bepMinPct && bepRatioPct <= basis.bepMaxPct;

  const selfContradiction =
    absorbedPowerKw !== null && vendor.motorRatingKw < absorbedPowerKw;

  const contradictionDetail = selfContradiction
    ? `${vendor.shortName} quotes ${vendor.motorRatingKw} kW motor at ${vendor.efficiencyPct}% efficiency, but hydraulic physics requires ${absorbedPowerKw!.toFixed(2)} kW shaft power (${Math.abs(motorMarginPct!).toFixed(1)}% deficit).`
    : !hasValidEfficiency
      ? `${vendor.shortName} omitted pump efficiency; absorbed shaft power cannot be computed.`
      : undefined;

  return {
    vendorId: vendor.id,
    vendorName: vendor.name,
    hydraulicPowerKw,
    absorbedPowerKw,
    motorRatingKw: vendor.motorRatingKw,
    motorMarginPct,
    motorPass,
    npshAvailableM: basis.npshAvailableM,
    npshRequiredM: vendor.npshRequiredM,
    npshMarginM,
    npshPass,
    bepRatioPct,
    bepPass,
    selfContradiction,
    contradictionDetail,
    missingEfficiency: !hasValidEfficiency,
  };
}
