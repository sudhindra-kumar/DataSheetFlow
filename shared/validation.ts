import { getParamDef, type PhysicalDimension } from './parameterRegistry.ts';
import { normalizeNumericString, parseSmartNumberAndUnit } from './numberParser.ts';
import {
  buildDimensionMismatchMessage,
  buildOutOfRangeMessage,
  buildUnknownUnitMessage,
} from './messages.ts';

export interface UnitConversionResult {
  ok: boolean;
  normalizedValue: number | null;
  normalizedUnit: string;
  converted: boolean;
  convertedFrom?: string;
  conversionFactor?: string;
  formulaText: string;
  plainSentence: string;
  error?: 'DIMENSION_MISMATCH' | 'UNKNOWN_UNIT' | 'INVALID_NUMBER';
}

function cleanUnitToken(unit: string): string {
  return unit
    .trim()
    .replace(/\u00b0/g, '°')
    .replace(/³|\^3/g, '3')
    .replace(/·|\*/g, '.')
    .replace(/\s+/g, ' ');
}

export function inferDimensionShared(rawUnit: string): PhysicalDimension | null {
  const u = cleanUnitToken(rawUnit).toLowerCase();
  if (!u || u === '-' || u === '—') return null;

  if (
    u === 'm3/h' ||
    u === 'm3/hr' ||
    u === 'gpm' ||
    u === 'gpm (us)' ||
    u === 'us gpm' ||
    u === 'gpm(us)' ||
    u === 'gpm (uk)' ||
    u === 'uk gpm' ||
    u === 'l/s' ||
    u === 'l/min' ||
    u === 'lpm'
  ) {
    return 'flow';
  }
  if (
    u === 'bar' ||
    u === 'bar(g)' ||
    u === 'barg' ||
    u === 'bar(a)' ||
    u === 'bara' ||
    u === 'psi' ||
    u === 'psig' ||
    u === 'psia' ||
    u === 'kpa' ||
    u === 'mpa' ||
    u === 'pa'
  ) {
    return 'pressure';
  }
  if (u === '°c' || u === 'c' || u === 'degc' || u === '°f' || u === 'f' || u === 'degf' || u === 'k') {
    return 'temperature';
  }
  if (u === 'm' || u === 'ft' || u === 'mm' || u === 'in') {
    return 'length';
  }
  if (u === 'kg/m3' || u === 'g/cm3' || u === 'lb/ft3' || u === 'sg') {
    return 'density';
  }
  if (u === 'cp' || u === 'mpa.s' || u === 'pa.s') {
    return 'viscosity';
  }
  if (u === 'kw' || u === 'hp' || u === 'w') {
    return 'power';
  }
  if (u === 'ph') {
    return 'ph';
  }
  return null;
}

function dimensionsCompatible(expected: PhysicalDimension, detected: PhysicalDimension): boolean {
  if (expected === detected) return true;
  if ((expected === 'head' && detected === 'length') || (expected === 'length' && detected === 'head')) {
    return true;
  }
  return false;
}

export function normalizeUnitValueShared(
  rawValue: number,
  rawUnit: string,
  expectedDimension: PhysicalDimension,
  label = 'Parameter'
): UnitConversionResult {
  if (!Number.isFinite(rawValue)) {
    return {
      ok: false,
      normalizedValue: null,
      normalizedUnit: '',
      converted: false,
      formulaText: 'Invalid numeric input',
      plainSentence: `${label} value must be a finite number.`,
      error: 'INVALID_NUMBER',
    };
  }

  const cleaned = cleanUnitToken(rawUnit);
  const lower = cleaned.toLowerCase();

  // Dimensionless pH
  if (expectedDimension === 'ph') {
    if (!lower || lower === '-' || lower === 'ph') {
      return {
        ok: true,
        normalizedValue: rawValue,
        normalizedUnit: 'pH',
        converted: false,
        formulaText: `${rawValue} pH (dimensionless)`,
        plainSentence: `${rawValue} pH (no conversion required).`,
      };
    }
    const detected = inferDimensionShared(rawUnit);
    return {
      ok: false,
      normalizedValue: null,
      normalizedUnit: 'pH',
      converted: false,
      formulaText: `Rejected unit "${rawUnit}" for dimensionless pH`,
      plainSentence: buildDimensionMismatchMessage({
        label,
        rawValue,
        rawUnit,
        expectedDimension: 'ph',
        detectedDimension: detected ?? 'unknown',
      }),
      error: 'DIMENSION_MISMATCH',
    };
  }

  const detected = inferDimensionShared(rawUnit);
  if (!detected) {
    return {
      ok: false,
      normalizedValue: null,
      normalizedUnit: '',
      converted: false,
      formulaText: `Unknown unit "${rawUnit}"`,
      plainSentence: buildUnknownUnitMessage({ label, rawUnit, allowedUnits: [] }),
      error: 'UNKNOWN_UNIT',
    };
  }

  if (!dimensionsCompatible(expectedDimension, detected)) {
    return {
      ok: false,
      normalizedValue: null,
      normalizedUnit: '',
      converted: false,
      formulaText: `Dimension mismatch: got ${detected} (${rawUnit}), expected ${expectedDimension}`,
      plainSentence: buildDimensionMismatchMessage({
        label,
        rawValue,
        rawUnit,
        expectedDimension,
        detectedDimension: detected,
      }),
      error: 'DIMENSION_MISMATCH',
    };
  }

  // Flow -> m3/h
  if (expectedDimension === 'flow') {
    if (lower === 'm3/h' || lower === 'm3/hr') {
      return {
        ok: true,
        normalizedValue: rawValue,
        normalizedUnit: 'm3/h',
        converted: false,
        formulaText: `${rawValue} m3/h (SI canonical)`,
        plainSentence: `${rawValue} m3/h (already in standard SI unit).`,
      };
    }
    if (lower === 'gpm' || lower === 'gpm (us)' || lower === 'us gpm' || lower === 'gpm(us)') {
      const factor = 0.2271247;
      const val = rawValue * factor;
      return {
        ok: true,
        normalizedValue: val,
        normalizedUnit: 'm3/h',
        converted: true,
        convertedFrom: `${rawValue} ${rawUnit.trim()}`,
        conversionFactor: '× 0.2271247',
        formulaText: `${rawValue} US gpm × 0.2271247 = ${val.toFixed(2)} m3/h`,
        plainSentence: `${rawValue} US gpm to ${val.toFixed(2)} m3/h (factor × 0.2271247).`,
      };
    }
    if (lower === 'gpm (uk)' || lower === 'uk gpm') {
      const factor = 0.2727654;
      const val = rawValue * factor;
      return {
        ok: true,
        normalizedValue: val,
        normalizedUnit: 'm3/h',
        converted: true,
        convertedFrom: `${rawValue} ${rawUnit.trim()}`,
        conversionFactor: '× 0.2727654',
        formulaText: `${rawValue} UK gpm × 0.2727654 = ${val.toFixed(2)} m3/h`,
        plainSentence: `${rawValue} UK gpm to ${val.toFixed(2)} m3/h (factor × 0.2727654).`,
      };
    }
    if (lower === 'l/s') {
      const val = rawValue * 3.6;
      return {
        ok: true,
        normalizedValue: val,
        normalizedUnit: 'm3/h',
        converted: true,
        convertedFrom: `${rawValue} L/s`,
        conversionFactor: '× 3.6',
        formulaText: `${rawValue} L/s × 3.6 = ${val.toFixed(2)} m3/h`,
        plainSentence: `${rawValue} L/s to ${val.toFixed(2)} m3/h (factor × 3.6).`,
      };
    }
    if (lower === 'l/min' || lower === 'lpm') {
      const val = rawValue * 0.06;
      return {
        ok: true,
        normalizedValue: val,
        normalizedUnit: 'm3/h',
        converted: true,
        convertedFrom: `${rawValue} L/min`,
        conversionFactor: '× 0.06',
        formulaText: `${rawValue} L/min × 0.06 = ${val.toFixed(2)} m3/h`,
        plainSentence: `${rawValue} L/min to ${val.toFixed(2)} m3/h (factor × 0.06).`,
      };
    }
  }

  // Temperature -> °C
  if (expectedDimension === 'temperature') {
    if (lower === '°c' || lower === 'c' || lower === 'degc') {
      return {
        ok: true,
        normalizedValue: rawValue,
        normalizedUnit: '°C',
        converted: false,
        formulaText: `${rawValue} °C (SI canonical)`,
        plainSentence: `${rawValue} °C (already in °C).`,
      };
    }
    if (lower === '°f' || lower === 'f' || lower === 'degf') {
      const val = ((rawValue - 32) * 5) / 9;
      return {
        ok: true,
        normalizedValue: val,
        normalizedUnit: '°C',
        converted: true,
        convertedFrom: `${rawValue} °F`,
        conversionFactor: '(T - 32) × 5/9',
        formulaText: `(${rawValue} °F - 32) × 5/9 = ${val.toFixed(2)} °C`,
        plainSentence: `${rawValue} °F to ${val.toFixed(2)} °C.`,
      };
    }
    if (lower === 'k') {
      const val = rawValue - 273.15;
      return {
        ok: true,
        normalizedValue: val,
        normalizedUnit: '°C',
        converted: true,
        convertedFrom: `${rawValue} K`,
        conversionFactor: 'T - 273.15',
        formulaText: `${rawValue} K - 273.15 = ${val.toFixed(2)} °C`,
        plainSentence: `${rawValue} K to ${val.toFixed(2)} °C.`,
      };
    }
  }

  // Pressure -> bar
  if (expectedDimension === 'pressure') {
    if (lower === 'bar' || lower === 'bar(g)' || lower === 'barg' || lower === 'bar(a)' || lower === 'bara') {
      return {
        ok: true,
        normalizedValue: rawValue,
        normalizedUnit: 'bar',
        converted: false,
        formulaText: `${rawValue} bar`,
        plainSentence: `${rawValue} bar (no conversion required).`,
      };
    }
    if (lower === 'psi' || lower === 'psig' || lower === 'psia') {
      const factor = 0.06894757;
      const val = rawValue * factor;
      return {
        ok: true,
        normalizedValue: val,
        normalizedUnit: 'bar',
        converted: true,
        convertedFrom: `${rawValue} ${rawUnit.trim()}`,
        conversionFactor: '× 0.06894757',
        formulaText: `${rawValue} psi × 0.06894757 = ${val.toFixed(3)} bar`,
        plainSentence: `${rawValue} psi to ${val.toFixed(2)} bar (factor × 0.06895).`,
      };
    }
    if (lower === 'kpa') {
      const val = rawValue / 100;
      return {
        ok: true,
        normalizedValue: val,
        normalizedUnit: 'bar',
        converted: true,
        convertedFrom: `${rawValue} kPa`,
        conversionFactor: '÷ 100',
        formulaText: `${rawValue} kPa ÷ 100 = ${val.toFixed(3)} bar`,
        plainSentence: `${rawValue} kPa to ${val.toFixed(2)} bar.`,
      };
    }
    if (lower === 'mpa') {
      const val = rawValue * 10;
      return {
        ok: true,
        normalizedValue: val,
        normalizedUnit: 'bar',
        converted: true,
        convertedFrom: `${rawValue} MPa`,
        conversionFactor: '× 10',
        formulaText: `${rawValue} MPa × 10 = ${val.toFixed(2)} bar`,
        plainSentence: `${rawValue} MPa to ${val.toFixed(2)} bar.`,
      };
    }
    if (lower === 'pa') {
      const val = rawValue / 100000;
      return {
        ok: true,
        normalizedValue: val,
        normalizedUnit: 'bar',
        converted: true,
        convertedFrom: `${rawValue} Pa`,
        conversionFactor: '÷ 100000',
        formulaText: `${rawValue} Pa ÷ 100000 = ${val.toFixed(4)} bar`,
        plainSentence: `${rawValue} Pa to ${val.toFixed(4)} bar.`,
      };
    }
  }

  // Head / Length -> m
  if (expectedDimension === 'head' || expectedDimension === 'length') {
    if (lower === 'm') {
      return {
        ok: true,
        normalizedValue: rawValue,
        normalizedUnit: 'm',
        converted: false,
        formulaText: `${rawValue} m`,
        plainSentence: `${rawValue} m (already in metres).`,
      };
    }
    if (lower === 'ft') {
      const factor = 0.3048;
      const val = rawValue * factor;
      return {
        ok: true,
        normalizedValue: val,
        normalizedUnit: 'm',
        converted: true,
        convertedFrom: `${rawValue} ft`,
        conversionFactor: '× 0.3048',
        formulaText: `${rawValue} ft × 0.3048 = ${val.toFixed(2)} m`,
        plainSentence: `${rawValue} ft to ${val.toFixed(2)} m (factor × 0.3048).`,
      };
    }
    if (lower === 'mm') {
      const val = rawValue / 1000;
      return {
        ok: true,
        normalizedValue: val,
        normalizedUnit: 'm',
        converted: true,
        convertedFrom: `${rawValue} mm`,
        conversionFactor: '÷ 1000',
        formulaText: `${rawValue} mm ÷ 1000 = ${val.toFixed(4)} m`,
        plainSentence: `${rawValue} mm to ${val.toFixed(4)} m.`,
      };
    }
    if (lower === 'in') {
      const val = rawValue * 0.0254;
      return {
        ok: true,
        normalizedValue: val,
        normalizedUnit: 'm',
        converted: true,
        convertedFrom: `${rawValue} in`,
        conversionFactor: '× 0.0254',
        formulaText: `${rawValue} in × 0.0254 = ${val.toFixed(4)} m`,
        plainSentence: `${rawValue} in to ${val.toFixed(4)} m.`,
      };
    }
  }

  // Density -> kg/m3
  if (expectedDimension === 'density') {
    if (lower === 'kg/m3') {
      return {
        ok: true,
        normalizedValue: rawValue,
        normalizedUnit: 'kg/m3',
        converted: false,
        formulaText: `${rawValue} kg/m3`,
        plainSentence: `${rawValue} kg/m3 (already in kg/m3).`,
      };
    }
    if (lower === 'g/cm3' || lower === 'sg') {
      const val = rawValue * 1000;
      return {
        ok: true,
        normalizedValue: val,
        normalizedUnit: 'kg/m3',
        converted: true,
        convertedFrom: `${rawValue} ${rawUnit.trim()}`,
        conversionFactor: '× 1000',
        formulaText: `${rawValue} ${rawUnit.trim()} × 1000 = ${val.toFixed(1)} kg/m3`,
        plainSentence: `${rawValue} ${rawUnit.trim()} to ${val.toFixed(1)} kg/m3.`,
      };
    }
    if (lower === 'lb/ft3') {
      const val = rawValue * 16.01846;
      return {
        ok: true,
        normalizedValue: val,
        normalizedUnit: 'kg/m3',
        converted: true,
        convertedFrom: `${rawValue} lb/ft3`,
        conversionFactor: '× 16.01846',
        formulaText: `${rawValue} lb/ft3 × 16.01846 = ${val.toFixed(1)} kg/m3`,
        plainSentence: `${rawValue} lb/ft3 to ${val.toFixed(1)} kg/m3.`,
      };
    }
  }

  // Viscosity -> cP
  if (expectedDimension === 'viscosity') {
    if (lower === 'cp' || lower === 'mpa.s') {
      return {
        ok: true,
        normalizedValue: rawValue,
        normalizedUnit: 'cP',
        converted: lower === 'mpa.s',
        convertedFrom: lower === 'mpa.s' ? `${rawValue} mPa.s` : undefined,
        conversionFactor: lower === 'mpa.s' ? '× 1' : undefined,
        formulaText: `${rawValue} cP`,
        plainSentence: `${rawValue} cP.`,
      };
    }
    if (lower === 'pa.s') {
      const val = rawValue * 1000;
      return {
        ok: true,
        normalizedValue: val,
        normalizedUnit: 'cP',
        converted: true,
        convertedFrom: `${rawValue} Pa.s`,
        conversionFactor: '× 1000',
        formulaText: `${rawValue} Pa.s × 1000 = ${val.toFixed(2)} cP`,
        plainSentence: `${rawValue} Pa.s to ${val.toFixed(2)} cP (factor × 1000).`,
      };
    }
  }

  // Power -> kW
  if (expectedDimension === 'power') {
    if (lower === 'kw') {
      return {
        ok: true,
        normalizedValue: rawValue,
        normalizedUnit: 'kW',
        converted: false,
        formulaText: `${rawValue} kW`,
        plainSentence: `${rawValue} kW.`,
      };
    }
    if (lower === 'hp') {
      const val = rawValue * 0.7456999;
      return {
        ok: true,
        normalizedValue: val,
        normalizedUnit: 'kW',
        converted: true,
        convertedFrom: `${rawValue} hp`,
        conversionFactor: '× 0.7457',
        formulaText: `${rawValue} hp × 0.7457 = ${val.toFixed(2)} kW`,
        plainSentence: `${rawValue} hp to ${val.toFixed(2)} kW.`,
      };
    }
    if (lower === 'w') {
      const val = rawValue / 1000;
      return {
        ok: true,
        normalizedValue: val,
        normalizedUnit: 'kW',
        converted: true,
        convertedFrom: `${rawValue} W`,
        conversionFactor: '÷ 1000',
        formulaText: `${rawValue} W ÷ 1000 = ${val.toFixed(3)} kW`,
        plainSentence: `${rawValue} W to ${val.toFixed(3)} kW.`,
      };
    }
  }

  return {
    ok: false,
    normalizedValue: null,
    normalizedUnit: '',
    converted: false,
    formulaText: `Unsupported unit "${rawUnit}" for ${expectedDimension}`,
    plainSentence: buildUnknownUnitMessage({ label, rawUnit, allowedUnits: [] }),
    error: 'UNKNOWN_UNIT',
  };
}

export interface ParameterValidationResult {
  ok: boolean;
  value: string;
  unit: string;
  normalizedValue: string;
  normalizedUnit: string;
  converted: boolean;
  convertedFrom?: string;
  conversionFactor?: string;
  errorCode?: string;
  error?: string;
  warning?: string;
  needsWarningConfirmation?: boolean;
}

export function validateParameterInput(
  claimId: string,
  rawValueInput: string,
  rawUnitInput: string,
  confirmWarning = false
): ParameterValidationResult {
  const def = getParamDef(claimId);
  const cleanVal = sanitizePlainText(rawValueInput);
  const cleanUnit = sanitizePlainText(rawUnitInput);

  if (!cleanVal) {
    return {
      ok: false,
      value: '',
      unit: cleanUnit,
      normalizedValue: '',
      normalizedUnit: def.canonicalUnit,
      converted: false,
      errorCode: 'EMPTY_VALUE',
      error: `${def.label} requires a value.`,
    };
  }

  // Text-only parameters (e.g. Process Fluid, Seal Flush Plan)
  if (def.textOnly || def.dimension === 'text') {
    const parsedNum = parseSmartNumberAndUnit(cleanVal);
    if (parsedNum.ok) {
      const remDim = parsedNum.remainderUnit ? inferDimensionShared(parsedNum.remainderUnit) : null;
      if (!parsedNum.remainderUnit || remDim !== null) {
        return {
          ok: false,
          value: cleanVal,
          unit: '',
          normalizedValue: cleanVal,
          normalizedUnit: '',
          converted: false,
          errorCode: 'TEXT_EXPECTED_NOT_NUMERIC',
          error: `${def.label} expects descriptive text (such as a fluid name or specification), not a numeric measurement.`,
        };
      }
    }
    return {
      ok: true,
      value: cleanVal,
      unit: '',
      normalizedValue: cleanVal,
      normalizedUnit: '',
      converted: false,
    };
  }

  // Numeric parameters
  const num = normalizeNumericString(cleanVal);
  if (num === null) {
    return {
      ok: false,
      value: cleanVal,
      unit: cleanUnit,
      normalizedValue: '',
      normalizedUnit: def.canonicalUnit,
      converted: false,
      errorCode: 'INVALID_NUMBER',
      error: `${def.label} must be a valid number.`,
    };
  }

  const effectiveUnit =
    def.dimension === 'ph'
      ? cleanUnit === '' || cleanUnit === '-' || cleanUnit.toLowerCase() === 'ph'
        ? 'pH'
        : cleanUnit
      : cleanUnit;

  const conv = normalizeUnitValueShared(num, effectiveUnit, def.dimension, def.label);
  if (!conv.ok || conv.normalizedValue === null) {
    return {
      ok: false,
      value: cleanVal,
      unit: cleanUnit,
      normalizedValue: '',
      normalizedUnit: def.canonicalUnit,
      converted: false,
      errorCode: conv.error ?? 'INVALID_UNIT',
      error: conv.plainSentence,
    };
  }

  const normNum = conv.normalizedValue;

  // Hard physical limits
  if (def.hardMin !== undefined) {
    const belowMin = def.exclusiveMin ? normNum <= def.hardMin : normNum < def.hardMin;
    if (belowMin) {
      return {
        ok: false,
        value: cleanVal,
        unit: effectiveUnit,
        normalizedValue: String(normNum),
        normalizedUnit: conv.normalizedUnit,
        converted: conv.converted,
        errorCode: 'HARD_LIMIT_VIOLATION',
        error: buildOutOfRangeMessage({
          label: def.label,
          value: normNum,
          unit: conv.normalizedUnit,
          min: def.hardMin,
          max: def.hardMax,
          isHardLimit: true,
          exclusiveMin: def.exclusiveMin,
        }),
      };
    }
  }

  if (def.hardMax !== undefined && normNum > def.hardMax) {
    return {
      ok: false,
      value: cleanVal,
      unit: effectiveUnit,
      normalizedValue: String(normNum),
      normalizedUnit: conv.normalizedUnit,
      converted: conv.converted,
      errorCode: 'HARD_LIMIT_VIOLATION',
      error: buildOutOfRangeMessage({
        label: def.label,
        value: normNum,
        unit: conv.normalizedUnit,
        min: def.hardMin,
        max: def.hardMax,
        isHardLimit: true,
        exclusiveMin: def.exclusiveMin,
      }),
    };
  }

  // Plausible engineering bounds (require confirmation)
  const outsidePlausible =
    (def.plausibleMin !== undefined && normNum < def.plausibleMin) ||
    (def.plausibleMax !== undefined && normNum > def.plausibleMax);

  if (outsidePlausible) {
    const warnMsg = buildOutOfRangeMessage({
      label: def.label,
      value: normNum,
      unit: conv.normalizedUnit,
      min: def.plausibleMin,
      max: def.plausibleMax,
      isHardLimit: false,
    });
    if (!confirmWarning) {
      return {
        ok: false,
        value: cleanVal,
        unit: effectiveUnit,
        normalizedValue: String(normNum),
        normalizedUnit: conv.normalizedUnit,
        converted: conv.converted,
        errorCode: 'PLAUSIBLE_RANGE_WARNING',
        error: warnMsg,
        warning: warnMsg,
        needsWarningConfirmation: true,
      };
    }
    return {
      ok: true,
      value: cleanVal,
      unit: effectiveUnit,
      normalizedValue: String(Number(normNum.toFixed(4))),
      normalizedUnit: conv.normalizedUnit,
      converted: conv.converted,
      convertedFrom: conv.convertedFrom,
      conversionFactor: conv.conversionFactor,
      warning: warnMsg,
    };
  }

  return {
    ok: true,
    value: cleanVal,
    unit: effectiveUnit,
    normalizedValue: String(Number(normNum.toFixed(4))),
    normalizedUnit: conv.normalizedUnit,
    converted: conv.converted,
    convertedFrom: conv.convertedFrom,
    conversionFactor: conv.conversionFactor,
  };
}

export const REASON_CATEGORIES = [
  'Source checked',
  'Standard requires',
  'Client confirmed',
  'Process engineering judgement',
  'Applied from earlier decision',
  'Other',
] as const;

export const MIN_REASON_CHARS = 10;
export const MIN_REASON_WORDS = 3;

const LOW_EFFORT_FILLER = new Set([
  'done',
  'ok',
  'okay',
  'yes',
  'no',
  'test',
  'testing',
  'asdf',
  'qwerty',
  'zxcv',
  'hjkl',
  'na',
  'n/a',
  'none',
  'fixed',
  'fine',
  'good',
  'same',
  'idk',
  'tbd',
  'xxx',
  'aaa',
  'zzz',
]);

export interface ReasonValidationResult {
  ok: boolean;
  error?: string;
  combinedReason: string;
  category: string;
  note: string;
  charCount: number;
  wordCount: number;
  minChars: number;
  minWords: number;
}

export function validateStructuredReason(input: {
  reasonCategory?: string;
  reasonNote?: string;
  rawReason?: string;
  requireCategory?: boolean;
}): ReasonValidationResult {
  let category = sanitizePlainText(input.reasonCategory ?? '');
  let note = sanitizePlainText(input.reasonNote ?? input.rawReason ?? '');

  // If rawReason already begins with "<Known Category>: ", split it cleanly
  if (!category && note) {
    for (const known of REASON_CATEGORIES) {
      if (note.toLowerCase().startsWith(`${known.toLowerCase()}:`)) {
        category = known;
        note = note.slice(known.length + 1).trim();
        break;
      }
    }
  }

  if (input.requireCategory && !category) {
    return {
      ok: false,
      error: 'Choose a reason category first.',
      combinedReason: '',
      category: '',
      note,
      charCount: note.length,
      wordCount: note ? note.split(/\s+/).filter(Boolean).length : 0,
      minChars: MIN_REASON_CHARS,
      minWords: MIN_REASON_WORDS,
    };
  }

  const effectiveCategory = category || 'Process engineering judgement';
  const words = note.split(/\s+/).filter((w) => /[a-z0-9]/i.test(w));
  const charCount = note.length;
  const wordCount = words.length;

  const fail = (error: string): ReasonValidationResult => ({
    ok: false,
    error,
    combinedReason: '',
    category: effectiveCategory,
    note,
    charCount,
    wordCount,
    minChars: MIN_REASON_CHARS,
    minWords: MIN_REASON_WORDS,
  });

  if (!note) {
    return fail(`Enter a reason (at least ${MIN_REASON_CHARS} characters and ${MIN_REASON_WORDS} words).`);
  }

  // Reject single/all-filler notes immediately with clear message
  const lowerWords = words.map((w) => w.toLowerCase().replace(/[^a-z0-9/]/g, '')).filter(Boolean);
  if (lowerWords.length > 0 && lowerWords.every((w) => LOW_EFFORT_FILLER.has(w))) {
    return fail('Please write a real engineering reason (filler like "done", "ok", or "asdf" is not accepted).');
  }

  // Reject repeated characters like "aaaa" or "111111"
  if (/(.)\1{3,}/i.test(note)) {
    return fail('Reason contains repeated filler characters; write a clear engineering justification.');
  }

  if (charCount < MIN_REASON_CHARS) {
    return fail(
      `Reason is too short: at least ${MIN_REASON_CHARS} characters and ${MIN_REASON_WORDS} words needed (${charCount}/${MIN_REASON_CHARS} chars).`
    );
  }

  if (wordCount < MIN_REASON_WORDS) {
    return fail(
      `Reason needs at least ${MIN_REASON_WORDS} words (${wordCount}/${MIN_REASON_WORDS} words).`
    );
  }

  const uniqueWords = new Set(lowerWords);
  if (uniqueWords.size < 2) {
    return fail('Reason cannot just repeat the same word.');
  }

  const lower = note.toLowerCase();
  if (/\b(qwerty|asdf|zxcv|hjkl)\b/.test(lower)) {
    return fail('Reason looks like keyboard filler; enter a real engineering note.');
  }

  const alphaWords = lowerWords.filter((w) => /^[a-z]+$/.test(w) && w.length >= 4);
  if (alphaWords.length > 0 && alphaWords.every((w) => !/[aeiouy]/.test(w))) {
    return fail('Reason must be readable plain language.');
  }

  const combinedReason = note.toLowerCase().startsWith(`${effectiveCategory.toLowerCase()}:`)
    ? note
    : `${effectiveCategory}: ${note}`;

  return {
    ok: true,
    combinedReason,
    category: effectiveCategory,
    note,
    charCount,
    wordCount,
    minChars: MIN_REASON_CHARS,
    minWords: MIN_REASON_WORDS,
  };
}

export function validateEngineeringReason(
  reason: string,
  category?: string,
  requireCategory = false
): ReasonValidationResult {
  return validateStructuredReason({
    reasonCategory: category,
    reasonNote: reason,
    requireCategory,
  });
}

export function sanitizePlainText(input: unknown): string {
  return String(input ?? '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
