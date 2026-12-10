import type { EmptyReasonCode } from '../src/types/datasheet.ts';
import { buildConsequenceSentence, type FlagConsequenceType } from './consequences.ts';

export const ALL_EMPTY_REASON_CODES: readonly EmptyReasonCode[] = [
  'BLANK_IN_SOURCE',
  'READERS_DISAGREE',
  'ONE_READER_ONLY',
  'UNIT_MISSING',
  'AMBIGUOUS_VALUE',
  'OUT_OF_RANGE',
  'NOT_FOUND',
] as const;

export interface EmptyReasonParams {
  reader1Value?: string | null;
  reader2Value?: string | null;
  candidates?: string[];
  value?: string | number | null;
  unit?: string | null;
  fieldId?: string;
  label?: string;
}

export interface StructuredEmptyReason {
  code: EmptyReasonCode;
  label: string;
  sentence: string;
  candidates: string[];
  consequence: string;
}

const CODE_LABELS: Record<EmptyReasonCode, string> = {
  BLANK_IN_SOURCE: 'Blank in source',
  READERS_DISAGREE: 'Readers disagree',
  ONE_READER_ONLY: 'One reader unsure',
  UNIT_MISSING: 'Unit missing',
  AMBIGUOUS_VALUE: 'Ambiguous value',
  OUT_OF_RANGE: 'Out of range',
  NOT_FOUND: 'Not found',
};

function cleanToken(val?: string | number | null): string {
  if (val === null || val === undefined) return '';
  return String(val).trim();
}

export function buildEmptyReason(
  code: EmptyReasonCode,
  params: EmptyReasonParams = {}
): StructuredEmptyReason {
  const candidates = (params.candidates ?? [])
    .map((c) => c.trim())
    .filter((c) => c.length > 0);
  const unitStr = cleanToken(params.unit);
  const valStr = cleanToken(params.value);

  let sentence: string;
  let consequenceType: FlagConsequenceType = 'abstained';

  switch (code) {
    case 'BLANK_IN_SOURCE':
      sentence = 'Blank in the source data sheet.';
      consequenceType = 'missing';
      break;
    case 'READERS_DISAGREE': {
      const r1 = cleanToken(params.reader1Value) || candidates[0] || 'an unconfirmed reading';
      const r2 = cleanToken(params.reader2Value) || candidates[1] || 'a different reading';
      sentence = `Reader 1 read ${r1}; Reader 2 read ${r2}.`;
      consequenceType = 'abstained';
      break;
    }
    case 'ONE_READER_ONLY':
      sentence = 'Only one reader was available and it was not sure.';
      consequenceType = 'abstained';
      break;
    case 'UNIT_MISSING':
      sentence = 'A number was found but no unit.';
      consequenceType = 'unit_missing';
      break;
    case 'AMBIGUOUS_VALUE': {
      const a = candidates[0] || cleanToken(params.reader1Value) || 'first candidate';
      const b = candidates[1] || cleanToken(params.reader2Value) || 'second candidate';
      const suffix = unitStr ? ` ${unitStr}` : '';
      sentence = `More than one candidate: ${a}${suffix} or ${b}${suffix}.`;
      consequenceType = 'abstained';
      break;
    }
    case 'OUT_OF_RANGE': {
      const displayVal = valStr ? (unitStr ? `${valStr} ${unitStr}` : valStr) : 'The extracted value';
      sentence = `${displayVal} is outside the possible range.`;
      consequenceType = 'plausibility_warning';
      break;
    }
    case 'NOT_FOUND':
      sentence = 'No matching label was found in the document.';
      consequenceType = 'missing';
      break;
  }

  const consequence = buildConsequenceSentence(consequenceType, {
    fieldId: params.fieldId,
    label: params.label,
    value: params.value,
    unit: unitStr || undefined,
  });

  return {
    code,
    label: CODE_LABELS[code],
    sentence,
    candidates,
    consequence,
  };
}

/**
 * Validates that a rendered reason sentence has no empty quotes, unmatched brackets,
 * template placeholders, or dangling trailing words.
 */
export function validateReasonSentence(sentence: string): { ok: boolean; issues: string[] } {
  const issues: string[] = [];
  const trimmed = sentence.trim();
  if (!trimmed) issues.push('Sentence is empty');
  if (/""|''|``/.test(trimmed)) issues.push('Contains empty quotes');
  if (/\[[^\]]*\]/.test(trimmed)) issues.push('Contains unresolved template brackets');

  let squareDepth = 0;
  let parenDepth = 0;
  for (const ch of trimmed) {
    if (ch === '[') squareDepth++;
    if (ch === ']') squareDepth--;
    if (ch === '(') parenDepth++;
    if (ch === ')') parenDepth--;
    if (squareDepth < 0 || parenDepth < 0) {
      issues.push('Contains unmatched closing bracket');
      break;
    }
  }
  if (squareDepth !== 0 || parenDepth !== 0) {
    issues.push('Contains unmatched opening bracket');
  }

  if (/\b(or|and|read|is|at|of|to)\.?$/i.test(trimmed)) {
    issues.push('Ends with a dangling word');
  }
  if (/\b(undefined|null|NaN)\b/.test(trimmed)) {
    issues.push('Contains literal undefined/null/NaN');
  }

  return { ok: issues.length === 0, issues };
}
