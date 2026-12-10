const GRAVITY = 9.80665;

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

export interface VendorPhysicsInput {
  vendorId: string;
  vendorName: string;
  shortName: string;
  ratedHeadM: number;
  ratedFlowM3h: number;
  efficiencyPct: number | null;
  motorRatingKw: number;
  npshRequiredM: number;
  bepFlowM3h: number;
}

export interface PhysicsCheckResult {
  vendorId: string;
  vendorName: string;
  hydraulicPowerKw: number;
  absorbedPowerKw: number | null;
  motorRatingKw: number;
  motorMarginPct: number | null;
  motorPass: boolean;
  npshAvailableM: number;
  npshRequiredM: number;
  npshMarginM: number;
  npshPass: boolean;
  bepRatioPct: number;
  bepPass: boolean;
  selfContradiction: boolean;
  contradictionDetail?: string;
  missingEfficiency?: boolean;
  thresholdNote: string;
}

export function calculateVendorPhysicsServer(
  vendor: VendorPhysicsInput,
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
  const bepPass = bepRatioPct >= basis.bepMinPct && bepRatioPct <= basis.bepMaxPct;

  const selfContradiction =
    absorbedPowerKw !== null && vendor.motorRatingKw < absorbedPowerKw;

  const contradictionDetail = selfContradiction
    ? `${vendor.shortName} quotes ${vendor.motorRatingKw} kW motor at ${vendor.efficiencyPct}% efficiency, while hydraulic physics requires ${absorbedPowerKw!.toFixed(2)} kW shaft power (${Math.abs(motorMarginPct!).toFixed(1)}% deficit).`
    : !hasValidEfficiency
      ? `${vendor.shortName} did not state pump efficiency; shaft power cannot be calculated without efficiency.`
      : undefined;

  return {
    vendorId: vendor.vendorId,
    vendorName: vendor.vendorName,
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
    thresholdNote: `Motor margin >= ${basis.requiredMotorMarginPct}% and POR ${basis.bepMinPct}-${basis.bepMaxPct}% BEP (project assumption — verify against licensed standard).`,
  };
}
