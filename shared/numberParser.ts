export interface ParsedSmartNumber {
  ok: boolean;
  value: number | null;
  rawNumberText: string;
  remainderUnit: string;
}

/**
 * Parse numbers robustly:
 * - Supports decimal dot ("1.5", "+110", "-40.2", "1.5e-3")
 * - Supports decimal comma ("1,5", "3,5") when used as a decimal separator
 * - Supports thousands comma ("1,234.56", "1,000", "25,000")
 * - Supports European dot-thousands + decimal comma ("1.234,56")
 * - Rejects NaN, Infinity, non-numeric gibberish
 */
export function normalizeNumericString(token: string): number | null {
  const s = token.trim();
  if (!s) return null;
  if (!/^[+-]?(?:\d+(?:[.,]\d+)*(?:[eE][+-]?\d+)?|[.,]\d+(?:[eE][+-]?\d+)?)$/.test(s)) {
    return null;
  }

  let normalized = s;
  const hasComma = normalized.includes(',');
  const hasDot = normalized.includes('.');

  if (hasComma && hasDot) {
    // Whichever separator appears last is the decimal separator
    const lastComma = normalized.lastIndexOf(',');
    const lastDot = normalized.lastIndexOf('.');
    if (lastComma > lastDot) {
      // European: 1.234,56 -> 1234.56
      normalized = normalized.replace(/\./g, '').replace(',', '.');
    } else {
      // US: 1,234.56 -> 1234.56
      normalized = normalized.replace(/,/g, '');
    }
  } else if (hasComma) {
    // Comma only: e.g. "1,5" (decimal comma) vs "1,000" / "1,234,567" (thousands)
    const commaParts = normalized.replace(/^[+-]/, '').split(',');
    if (commaParts.length === 2) {
      const after = commaParts[1];
      const before = commaParts[0];
      // If 3 digits after comma and >=1 digit before comma, treat "1,000" or "12,500" as thousands unless "0,..."
      if (after.length === 3 && before !== '0' && /^\d+$/.test(before)) {
        normalized = normalized.replace(',', '');
      } else {
        normalized = normalized.replace(',', '.');
      }
    } else {
      // Multiple commas: definitely thousands separators (1,234,567)
      normalized = normalized.replace(/,/g, '');
    }
  }

  const n = Number(normalized);
  if (!Number.isFinite(n)) return null;
  return n;
}

export function parseSmartNumberAndUnit(raw: string): ParsedSmartNumber {
  const cleaned = raw.trim();
  if (!cleaned || cleaned === '(blank)' || cleaned === '-' || cleaned === '—') {
    return { ok: false, value: null, rawNumberText: '', remainderUnit: '' };
  }

  // Match leading number token (including scientific notation) followed by optional unit
  const m = cleaned.match(
    /^([+-]?(?:\d+(?:[.,]\d+)*|[.,]\d+)(?:[eE][+-]?\d+)?)(?:\s*(.*))?$/
  );
  if (!m) {
    return { ok: false, value: null, rawNumberText: '', remainderUnit: cleaned };
  }

  const rawNumberText = m[1];
  const remainderUnit = (m[2] ?? '').trim();
  const num = normalizeNumericString(rawNumberText);
  if (num === null) {
    return { ok: false, value: null, rawNumberText, remainderUnit };
  }

  return {
    ok: true,
    value: num,
    rawNumberText,
    remainderUnit,
  };
}

/**
 * Clean numeric formatting without forced trailing ".0" when unnecessary,
 * while capping noise floating-point tails.
 */
export function formatCleanNumber(val: number | string | null | undefined, maxDecimals = 2): string {
  if (val === null || val === undefined || val === '') return '—';
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return '—';
    const parsed = normalizeNumericString(trimmed);
    if (parsed === null) return trimmed;
    val = parsed;
  }
  if (!Number.isFinite(val)) return '—';
  if (maxDecimals <= 0) {
    return String(Math.round(val));
  }
  const fixed = val.toFixed(maxDecimals);
  // Trim unnecessary trailing zeroes after decimal point unless decimals=1 and non-integer
  return fixed.replace(/\.0+$/, '').replace(/(\.\d*[1-9])0+$/, '$1');
}

/**
 * Strict check: does a cell string represent a genuine dual/ambiguous numeric reading
 * like "1.2 / 1.8?" or "1.2 / 1.8" (NEVER triggers on units like "m3/h" or "3 /h")?
 */
export function parseAmbiguousCandidatePair(
  rawValue: string
): { isAmbiguous: boolean; candidateA?: string; candidateB?: string; trailingUnit?: string } {
  const s = rawValue.trim();
  if (!s.includes('/')) return { isAmbiguous: false };

  // Strip trailing '?' if present; split into two parts around '/'
  const noQ = s.replace(/\?/g, '').trim();
  const parts = noQ.split('/');
  if (parts.length !== 2) return { isAmbiguous: false };

  const leftStr = parts[0].trim();
  const rightRaw = parts[1].trim();
  if (!leftStr || !rightRaw) return { isAmbiguous: false };

  const leftParsed = parseSmartNumberAndUnit(leftStr);
  const rightParsed = parseSmartNumberAndUnit(rightRaw);

  // BOTH sides must contain valid finite numbers (e.g. "1.2" and "1.8")
  // Note: "3 /h" has left="3" (valid) and right="h" (NOT valid number) -> NOT ambiguous!
  if (!leftParsed.ok || leftParsed.value === null || !rightParsed.ok || rightParsed.value === null) {
    return { isAmbiguous: false };
  }

  // If unit tokens differ in an actual rate like "500 m3 / 1 h" ignore? No, here left has no unit or same unit
  if (leftParsed.value === rightParsed.value) {
    return { isAmbiguous: false };
  }

  return {
    isAmbiguous: true,
    candidateA: leftParsed.rawNumberText,
    candidateB: rightParsed.rawNumberText,
    trailingUnit: rightParsed.remainderUnit || leftParsed.remainderUnit || '',
  };
}
