import { Claim, EngineeringRule } from '../types/datasheet';

/**
 * HOW TO EXTEND RULE PACKS IN DATASHEETFLOW
 * -----------------------------------------
 * Rule packs are declarative JSON-compatible arrays of `EngineeringRule` records.
 * Each rule specifies:
 *   - `id`: Stable identifier (e.g., "R-01", "HX-01") used in claim provenance & audit logs.
 *   - `name` & `description`: Human-readable description shown in Simple Mode.
 *   - `expression`: Formula displayed in Expert Mode & Rule Studio.
 *   - `clauseTag`: Governing standard or project specification reference.
 *   - `labelType`: 'standard' | 'assumption' | 'verify' (explicitly surfaces licensing/assumption boundaries).
 *   - `paramKey` / `paramValue`: Optional live-editable parameter bound in Rule Studio.
 *   - `targetClaimId` & `sourceClaimIds`: Explicit dependency edges used by the Revision Ripple Engine.
 *
 * To add a new equipment rule pack (e.g., Compressor or Vessel):
 *   1. Define a new `EngineeringRule[]` array and matching initial `Claim[]` list in `src/data/`.
 *   2. Register its pure deterministic evaluation switch inside `evaluateRuleForClaim()` below.
 *   3. Expose the equipment selector option in Proof Lab / Workspace state.
 */

export function evaluateRuleSet(
  claims: Claim[],
  rules: EngineeringRule[]
): { updatedClaims: Claim[]; changedIds: string[] } {
  const claimMap = new Map<string, Claim>();
  claims.forEach((c) => claimMap.set(c.id, { ...c }));

  const changedIds: string[] = [];

  for (const rule of rules) {
    const target = claimMap.get(rule.targetClaimId);
    if (!target) continue;

    if (!rule.enabled) {
      if (target.state !== 'flagged') {
        target.state = 'flagged';
        target.status = 'unclear';
        target.plainExplanation = `Rule ${rule.id} (${rule.name}) is currently disabled in Rule Studio; manual engineering input is required.`;
        target.expertExplanation = `${rule.id} disabled -> target ${target.id} requires manual confirmation.`;
        changedIds.push(target.id);
      }
      continue;
    }

    const prevNorm = target.normalizedValue;
    const prevState = target.state;

    if (rule.id === 'R-01') {
      const normalFlow = claimMap.get('pds-flow');
      const factor = rule.paramValue ?? 1.1;
      if (normalFlow && typeof normalFlow.normalizedValue === 'number') {
        const rated = normalFlow.normalizedValue * factor;
        target.value = Number(rated.toFixed(2));
        target.normalizedValue = rated;
        target.unit = 'm3/h';
        target.normalizedUnit = 'm3/h';
        target.state = normalFlow.state === 'stale' ? 'stale' : 'draft';
        target.status = normalFlow.state === 'stale' ? 'stale' : 'compliant';
        target.plainExplanation = `Rated flow is calculated as normal flow (${normalFlow.normalizedValue.toFixed(2)} m3/h) multiplied by ${factor.toFixed(2)}.`;
        target.expertExplanation = `R-01 (${rule.clauseTag}): ${normalFlow.normalizedValue.toFixed(2)} × ${factor.toFixed(2)} = ${rated.toFixed(2)} m3/h.`;
      }
    } else if (rule.id === 'R-02') {
      const tempClaim = claimMap.get('pds-temp');
      const margin = rule.paramValue ?? 25;
      if (tempClaim && typeof tempClaim.normalizedValue === 'number') {
        const designTemp = tempClaim.normalizedValue + margin;
        target.value = Number(designTemp.toFixed(1));
        target.normalizedValue = designTemp;
        target.unit = '°C';
        target.normalizedUnit = '°C';
        if (tempClaim.state === 'flagged' || tempClaim.state === 'abstained') {
          target.state = 'flagged';
          target.status = 'unclear';
          target.plainExplanation = `Waiting on resolution of the operating temperature conflict (85 °C vs 110 °C) before finalizing design temperature (+${margin} °C margin).`;
        } else if (tempClaim.state === 'stale') {
          target.state = 'stale';
          target.status = 'stale';
          target.plainExplanation = `Marked stale because upstream operating temperature changed to ${tempClaim.normalizedValue.toFixed(1)} °C; re-run to update to ${designTemp.toFixed(1)} °C.`;
        } else {
          target.state = 'draft';
          target.status = 'compliant';
          target.plainExplanation = `Design temperature adds a ${margin} °C project margin to the governing upset temperature (${tempClaim.normalizedValue.toFixed(1)} °C).`;
        }
        target.expertExplanation = `R-02 (${rule.clauseTag}): ${tempClaim.normalizedValue.toFixed(1)} °C + ${margin} °C = ${designTemp.toFixed(1)} °C.`;
      }
    } else if (rule.id === 'R-03') {
      const phClaim = claimMap.get('pds-ph');
      const fluidClaim = claimMap.get('pds-fluid');
      const thresholdPh = rule.paramValue ?? 5.5;
      const phVal =
        phClaim && typeof phClaim.normalizedValue === 'number'
          ? phClaim.normalizedValue
          : 7.0;
      const isAcidic =
        phVal < thresholdPh ||
        String(fluidClaim?.value ?? '').toLowerCase().includes('acid');
      const mat = isAcidic ? '316L' : 'Carbon Steel';
      target.value = mat;
      target.normalizedValue = mat;
      target.state = phClaim?.state === 'stale' ? 'stale' : 'draft';
      target.status = phClaim?.state === 'stale' ? 'stale' : 'compliant';
      target.plainExplanation = isAcidic
        ? `Because fluid pH is ${phVal} (below ${thresholdPh}), corrosion resistance requires 316L stainless steel casing.`
        : `Fluid pH ${phVal} is neutral; carbon steel casing is acceptable.`;
      target.expertExplanation = `R-03 (${rule.clauseTag}): pH ${phVal} < ${thresholdPh} => Casing ${mat}.`;
    } else if (rule.id === 'R-04') {
      const pressClaim = claimMap.get('pds-pressure');
      const factor = rule.paramValue ?? 300;
      const pVal =
        pressClaim && typeof pressClaim.normalizedValue === 'number'
          ? pressClaim.normalizedValue
          : 4.0;
      const rating = pVal > 15 || factor >= 300 ? 'ASME B16.5 Class 300' : 'ASME B16.5 Class 150';
      target.value = rating;
      target.normalizedValue = rating;
      target.state = pressClaim?.state === 'stale' ? 'stale' : 'draft';
      target.status = pressClaim?.state === 'stale' ? 'stale' : 'compliant';
      target.plainExplanation = `Project piping class specifies ${rating} flanges for corrosive wastewater pump service (${pVal.toFixed(1)} bar operating).`;
      target.expertExplanation = `R-04 (${rule.clauseTag}): ${pVal.toFixed(1)} bar acidic service => ${rating}.`;
    } else if (rule.id === 'R-05') {
      const flowClaim = claimMap.get('pds-flow');
      const headClaim = claimMap.get('pds-head');
      const densityClaim = claimMap.get('pds-density');
      const marginPct = rule.paramValue ?? 15;
      const q = typeof flowClaim?.normalizedValue === 'number' ? flowClaim.normalizedValue : 113.56;
      const h = typeof headClaim?.normalizedValue === 'number' ? headClaim.normalizedValue : 40;
      const rho = typeof densityClaim?.normalizedValue === 'number' ? densityClaim.normalizedValue : 1000;
      const hydKw = (rho * 9.80665 * (q / 3600) * h) / 1000;
      const estAbsKw = hydKw / 0.72; // conservative 72% pump efficiency basis
      const minMotorKw = estAbsKw * (1 + marginPct / 100);
      target.value = Number(minMotorKw.toFixed(1));
      target.normalizedValue = minMotorKw;
      target.unit = 'kW';
      target.normalizedUnit = 'kW';
      target.state = 'draft';
      target.status = 'compliant';
      target.plainExplanation = `Minimum motor power (${minMotorKw.toFixed(1)} kW) includes a ${marginPct}% safety margin above estimated shaft power (${estAbsKw.toFixed(1)} kW).`;
      target.expertExplanation = `R-05 (${rule.clauseTag}): P_hyd=${hydKw.toFixed(2)} kW, P_abs≈${estAbsKw.toFixed(2)} kW × (1 + ${marginPct}%) = ${minMotorKw.toFixed(2)} kW.`;
    } else if (rule.id === 'R-06') {
      const minPct = rule.paramValue ?? 70;
      const valStr = `${minPct}–120% BEP`;
      target.value = valStr;
      target.normalizedValue = valStr;
      target.state = 'draft';
      target.status = 'compliant';
      target.plainExplanation = `Normal operating flow should stay within ${minPct}% to 120% of the pump's Best Efficiency Point flow.`;
      target.expertExplanation = `R-06 (${rule.clauseTag}): POR = ${minPct}%–120% Q_BEP.`;
    } else if (rule.id === 'HX-01') {
      const pressClaim = claimMap.get('hx-pressure');
      const factor = rule.paramValue ?? 1.1;
      if (pressClaim && typeof pressClaim.normalizedValue === 'number') {
        const dp = pressClaim.normalizedValue * factor + 1.5;
        target.value = Number(dp.toFixed(2));
        target.normalizedValue = dp;
        target.state = 'draft';
        target.status = 'compliant';
        target.plainExplanation = `Design pressure is operating pressure (${pressClaim.normalizedValue.toFixed(1)} bar) × ${factor.toFixed(2)} + 1.5 bar surge allowance.`;
        target.expertExplanation = `HX-01 (${rule.clauseTag}): ${pressClaim.normalizedValue.toFixed(1)} × ${factor.toFixed(2)} + 1.5 = ${dp.toFixed(2)} bar.`;
      }
    } else if (rule.id === 'HX-02') {
      const tempClaim = claimMap.get('hx-temp');
      const margin = rule.paramValue ?? 25;
      if (tempClaim && typeof tempClaim.normalizedValue === 'number') {
        const dt = tempClaim.normalizedValue + margin;
        target.value = Number(dt.toFixed(1));
        target.normalizedValue = dt;
        target.state = tempClaim.state === 'flagged' ? 'flagged' : 'draft';
        target.status = tempClaim.state === 'flagged' ? 'unclear' : 'compliant';
        target.plainExplanation = `Design temperature adds ${margin} °C margin to governing hot-side upset (${tempClaim.normalizedValue.toFixed(1)} °C).`;
        target.expertExplanation = `HX-02 (${rule.clauseTag}): ${tempClaim.normalizedValue.toFixed(1)} + ${margin} = ${dt.toFixed(1)} °C.`;
      }
    } else if (rule.id === 'HX-03') {
      const phClaim = claimMap.get('hx-ph');
      const phVal = typeof phClaim?.normalizedValue === 'number' ? phClaim.normalizedValue : 4.0;
      const tubeMat = phVal < 4.5 ? 'Titanium Gr. 2' : '316L';
      target.value = tubeMat;
      target.normalizedValue = tubeMat;
      target.state = 'draft';
      target.status = 'compliant';
      target.plainExplanation = `Acidic brine service (pH ${phVal}) requires ${tubeMat} seamless tubes per TEMA R.`;
      target.expertExplanation = `HX-03 (${rule.clauseTag}): pH ${phVal} => ${tubeMat} tubes.`;
    }

    if (prevNorm !== target.normalizedValue || prevState !== target.state) {
      changedIds.push(target.id);
    }
  }

  return {
    updatedClaims: Array.from(claimMap.values()),
    changedIds,
  };
}
