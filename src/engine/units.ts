import {
  inferDimensionShared,
  normalizeUnitValueShared,
  type UnitConversionResult,
} from '../../shared/validation';
import { formatCleanNumber } from '../../shared/numberParser';
import type { PhysicalDimension } from '../../shared/parameterRegistry';

export type { PhysicalDimension, UnitConversionResult };

export function inferDimension(unit: string): PhysicalDimension | null {
  return inferDimensionShared(unit);
}

export function normalizeUnitValue(
  rawValue: number,
  rawUnit: string,
  expectedDimension: PhysicalDimension,
  label?: string
): UnitConversionResult {
  return normalizeUnitValueShared(rawValue, rawUnit, expectedDimension, label);
}

export function formatDisplayValue(val: number | string | null, decimals = 1): string {
  return formatCleanNumber(val, decimals);
}
