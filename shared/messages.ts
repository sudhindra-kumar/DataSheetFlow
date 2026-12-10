import type { BoundingBox } from '../src/types/datasheet.ts';

export interface SourcePointerInput {
  doc?: string;
  page?: number;
  section?: string;
  row?: string;
  pointer?: string;
  hasBbox?: boolean;
  bbox?: BoundingBox;
}

export function middleTruncate(text: string, maxLen = 22): string {
  const s = text.trim();
  if (s.length <= maxLen) return s;
  if (maxLen < 9) return `${s.slice(0, maxLen - 1)}…`;
  const extIdx = s.lastIndexOf('.');
  const suffix = extIdx > 0 && s.length - extIdx <= 8 ? s.slice(extIdx) : '';
  const tailLen = Math.max(4, suffix.length + 3);
  const headLen = Math.max(4, maxLen - tailLen - 1);
  return `${s.slice(0, headLen)}…${s.slice(s.length - tailLen)}`;
}

function cleanRowToken(rawRow: string | undefined): string {
  const r = (rawRow ?? '').trim();
  if (!r) return '';
  // Reject bare placeholder labels or prose sentence prefixes like "Row", "What:", "Use:"
  if (/^row$/i.test(r)) return '';
  if (/^(what|use|why|note):?$/i.test(r)) return '';
  return r;
}

export function formatSourcePointer(origin?: SourcePointerInput | null): {
  display: string;
  title: string;
  hasBbox: boolean;
} {
  if (!origin || !origin.doc) {
    return {
      display: 'Source unavailable',
      title: 'No document source recorded',
      hasBbox: false,
    };
  }

  const doc = origin.doc.trim();
  const page = origin.page && origin.page >= 1 ? origin.page : 1;
  const rowToken = cleanRowToken(origin.row);

  if (doc.startsWith('Derived by ')) {
    const ruleId = doc.replace('Derived by ', '').trim();
    const parts = [ruleId ? `Rule ${ruleId}` : doc, rowToken].filter(Boolean);
    return {
      display: parts.join(' · '),
      title: [doc, rowToken, origin.section].filter(Boolean).join(' · '),
      hasBbox: Boolean(origin.hasBbox),
    };
  }

  // Excel cell reference like "Sheet1!B5"
  if (rowToken.includes('!')) {
    const shortDoc = middleTruncate(doc, 18);
    return {
      display: `${shortDoc} · ${rowToken}`,
      title: `${doc} · ${rowToken}`,
      hasBbox: Boolean(origin.hasBbox),
    };
  }

  const shortDoc = middleTruncate(doc, 18);
  const parts = [shortDoc, `p.${page}`];
  if (rowToken && !rowToken.toLowerCase().startsWith(`p.${page}`)) {
    parts.push(rowToken);
  }

  return {
    display: parts.join(' · '),
    title: [doc, `Page ${page}`, rowToken].filter(Boolean).join(' · '),
    hasBbox: origin.hasBbox !== false && Boolean(origin.bbox && origin.bbox.w > 0 && origin.bbox.h > 0),
  };
}

export function buildMissingMessage(label: string, filename: string): string {
  const cleanLabel = label.trim() || 'This field';
  const cleanDoc = filename.trim() || 'the uploaded datasheet';
  return `${cleanLabel} is blank in ${cleanDoc}. DataSheetFlow refuses to guess — enter a value, mark N/A (if non-critical), or accept as an open item.`;
}

export function buildUnitNeededMessage(label: string, rawValue: string): string {
  const cleanLabel = label.trim() || 'This field';
  const val = rawValue.trim();
  return `${cleanLabel} has value ${val} without a unit. Select the measurement unit before approving.`;
}

export function buildAbstentionMessage(params: {
  label: string;
  candidates: [string, string];
  unit?: string;
}): string {
  const cleanLabel = params.label.trim() || 'This field';
  const [a, b] = params.candidates;
  const unitSuffix = params.unit?.trim() ? ` ${params.unit.trim()}` : '';
  return `Ambiguous reading for ${cleanLabel}: readers detected ${a}${unitSuffix} or ${b}${unitSuffix}. Confirm the correct value from the source scan.`;
}

export function buildConflictMessage(params: {
  label: string;
  valueA: string;
  unitA?: string;
  sourceA: string;
  valueB: string;
  unitB?: string;
  sourceB: string;
}): string {
  const uA = params.unitA?.trim() ? ` ${params.unitA.trim()}` : '';
  const uB = params.unitB?.trim() ? ` ${params.unitB.trim()}` : '';
  return `Conflicting values for ${params.label}: ${params.sourceA} states ${params.valueA}${uA}, while ${params.sourceB} states ${params.valueB}${uB}. Select the governing value and record a reason.`;
}

export function buildOutOfRangeMessage(params: {
  label: string;
  value: number;
  unit?: string;
  min?: number;
  max?: number;
  isHardLimit: boolean;
  exclusiveMin?: boolean;
}): string {
  const unitStr = params.unit?.trim() ? ` ${params.unit.trim()}` : '';
  const opMin = params.exclusiveMin ? '>' : 'between';
  let rangeDesc = '';
  if (params.min !== undefined && params.max !== undefined) {
    rangeDesc = params.exclusiveMin
      ? `greater than ${params.min} and up to ${params.max}${unitStr}`
      : `between ${params.min} and ${params.max}${unitStr}`;
  } else if (params.min !== undefined) {
    rangeDesc = `${opMin} ${params.min}${unitStr}`;
  } else if (params.max !== undefined) {
    rangeDesc = `at most ${params.max}${unitStr}`;
  }

  if (params.isHardLimit) {
    return `${params.label} (${params.value}${unitStr}) is physically impossible; expected ${rangeDesc}.`;
  }
  return `${params.label} (${params.value}${unitStr}) is outside the typical engineering range (${rangeDesc}). Confirm this unusual value before saving.`;
}

export function buildDimensionMismatchMessage(params: {
  label: string;
  rawValue: number | string;
  rawUnit: string;
  expectedDimension: string;
  detectedDimension: string;
}): string {
  const unit = params.rawUnit.trim();
  if (params.expectedDimension === 'ph') {
    return `${params.label} is dimensionless (pH scale 0–14) and cannot use unit "${unit}".`;
  }
  return `"${params.rawValue} ${unit}" uses a ${params.detectedDimension} unit, which is invalid for ${params.label} (expected ${params.expectedDimension}).`;
}

export function buildUnknownUnitMessage(params: {
  label: string;
  rawUnit: string;
  allowedUnits: string[];
}): string {
  const unit = params.rawUnit.trim();
  const allowed = params.allowedUnits.length > 0 ? ` Choose one of: ${params.allowedUnits.join(', ')}.` : '';
  if (!unit) {
    return `Unit is required for ${params.label}.${allowed}`;
  }
  return `Unit "${unit}" is not recognized for ${params.label}.${allowed}`;
}
