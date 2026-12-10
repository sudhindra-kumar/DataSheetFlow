export type FlagConsequenceType =
  | 'conflict'
  | 'missing'
  | 'abstained'
  | 'plausibility_warning'
  | 'unit_missing'
  | 'vendor_deviation'
  | 'vendor_unclear'
  | 'vendor_missing'
  | 'physics_failure'
  | 'stale';

export const ALL_FLAG_CONSEQUENCE_TYPES: readonly FlagConsequenceType[] = [
  'conflict',
  'missing',
  'abstained',
  'plausibility_warning',
  'unit_missing',
  'vendor_deviation',
  'vendor_unclear',
  'vendor_missing',
  'physics_failure',
  'stale',
] as const;

export const CONSEQUENCE_TOOLTIP_NOTE = 'Engineering note to be confirmed by the engineer.';

export interface ConsequenceContext {
  fieldId?: string;
  label?: string;
  value?: string | number | null;
  unit?: string;
  requirementId?: string;
  vendorName?: string;
  offered?: string;
  required?: string;
}

function formatVal(value?: string | number | null, unit?: string): string {
  if (value === null || value === undefined || String(value).trim() === '') return '';
  return unit?.trim() ? `${String(value).trim()} ${unit.trim()}` : String(value).trim();
}

/**
 * Deterministic hedged consequence sentences (max 25 words each).
 * Always uses "may" or "could" and never invents ratings or numbers absent from stored data.
 */
export function buildConsequenceSentence(
  flagType: FlagConsequenceType,
  ctx: ConsequenceContext = {}
): string {
  const fieldId = (ctx.fieldId ?? '').toLowerCase();
  const reqId = (ctx.requirementId ?? '').toLowerCase();
  const label = (ctx.label ?? 'this parameter').trim();
  const valStr = formatVal(ctx.value, ctx.unit);

  switch (flagType) {
    case 'conflict': {
      if (fieldId.includes('temp')) {
        return valStr
          ? `At ${valStr} the proposed seal or casing rating may be exceeded during upset conditions.`
          : 'Unresolved temperature values could leave the proposed seal or casing under-rated during upset conditions.';
      }
      return `Choosing the wrong ${label.toLowerCase()} value may lead to an under-designed or mismatched pump specification.`;
    }
    case 'missing': {
      if (fieldId.includes('seal')) {
        return 'Without a seal flush plan the seal supplier cannot confirm a suitable mechanical seal.';
      }
      return `Leaving ${label.toLowerCase()} blank could cause vendors to make unverified design assumptions in their quotes.`;
    }
    case 'abstained': {
      if (fieldId.includes('visc')) {
        return 'An unconfirmed viscosity reading could distort pump power, head correction, and hydraulic sizing.';
      }
      return `An unconfirmed ${label.toLowerCase()} value could introduce sizing errors into downstream calculations.`;
    }
    case 'plausibility_warning': {
      return valStr
        ? `${label} at ${valStr} may reflect a unit or entry error that could skew equipment sizing.`
        : `An unusual ${label.toLowerCase()} value may reflect an entry error that could skew equipment sizing.`;
    }
    case 'unit_missing': {
      return `Without a confirmed unit, ${label.toLowerCase()} could be misread by an order of magnitude during sizing.`;
    }
    case 'vendor_deviation': {
      if (reqId === 'casing' || fieldId.includes('mat')) {
        return 'A lower-grade casing material may experience accelerated corrosion or premature failure in service.';
      }
      if (reqId === 'seal') {
        return 'Excluding the seal flush scope could leave auxiliary piping unquoted and delay commissioning.';
      }
      if (reqId === 'temp') {
        return ctx.required
          ? `At ${ctx.required} the proposed seal or casing may operate outside its stated temperature rating.`
          : 'The proposed equipment may operate outside its stated temperature rating during upset conditions.';
      }
      if (reqId === 'head') {
        return 'Insufficient differential head may prevent the pump from meeting required process discharge pressure.';
      }
      if (reqId === 'flange') {
        return 'Mismatched nozzle flange ratings could prevent bolting to plant piping or violate pressure containment.';
      }
      if (reqId === 'efficiency') {
        return 'Operating outside the preferred flow band may increase vibration, bearing wear, and energy use.';
      }
      return `A non-compliant ${label.toLowerCase()} offer may fail to meet process duty or require costly rework.`;
    }
    case 'vendor_unclear': {
      if (reqId === 'casing') {
        return 'Without material certification, cast grade equivalence and corrosion performance cannot be confirmed.';
      }
      if (reqId === 'temp') {
        return 'Without a stated temperature limit, seal elastomer suitability at design temperature may remain unverified.';
      }
      return `An unclear ${label.toLowerCase()} claim may hide a scope exclusion or technical non-compliance until delivery.`;
    }
    case 'vendor_missing': {
      if (reqId === 'hydro') {
        return 'Missing hydrostatic test certification could delay quality release and plant acceptance.';
      }
      return `Omitted ${label.toLowerCase()} documentation may delay procurement review or hide compliance gaps.`;
    }
    case 'physics_failure': {
      return 'A motor rated below the absorbed shaft power could overload, overheat, or trip at duty.';
    }
    case 'stale': {
      return `Upstream changes may have invalidated this ${label.toLowerCase()} value until it is re-checked.`;
    }
  }
}

export function countWords(sentence: string): number {
  return sentence.trim().split(/\s+/).filter(Boolean).length;
}
