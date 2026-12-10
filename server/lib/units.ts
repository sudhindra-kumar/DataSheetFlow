import {
  inferDimensionShared,
  normalizeUnitValueShared,
  type UnitConversionResult,
} from '../../shared/validation.ts';
import type { PhysicalDimension } from '../../shared/parameterRegistry.ts';

export type { PhysicalDimension, UnitConversionResult };

export function inferDimension(unit: string): PhysicalDimension | null {
  return inferDimensionShared(unit);
}

export function normalizeUnitValueServer(
  rawValue: number,
  rawUnit: string,
  expectedDimension: PhysicalDimension,
  label?: string
): UnitConversionResult {
  return normalizeUnitValueShared(rawValue, rawUnit, expectedDimension, label);
}
