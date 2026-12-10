import type Database from 'better-sqlite3';

export interface MaterialResolution {
  id: string;
  vendorName: string;
  offeredDesignation: string;
  requiredDesignation: string;
  verdict: 'Identical' | 'Equivalent with conditions' | 'Not equivalent' | 'Unclear';
  reason: string;
  sourceStandard: string;
  conditions?: string;
  seedListNotice: string;
}

export const MATERIALS_SEED_NOTICE = 'Seed list — not a standard. Confirm grade equivalence against project metallurgy specification.';

type SeedGrade = '316L' | 'CF3M' | '304L' | '304';

function classifyGrade(raw: string): SeedGrade | null {
  const norm = raw.trim().toLowerCase();
  if (!norm) return null;
  if (/\bcf-?3m\b/.test(norm)) return 'CF3M';
  if (/\b316l\b|\bs31603\b|\b1\.4404\b/.test(norm)) return '316L';
  if (/\b304l\b|\bs30403\b/.test(norm)) return '304L';
  if (/\b304\b|\bcf8\b/.test(norm) && !/\b304l\b/.test(norm)) return '304';
  return null;
}

/**
 * Reduced deterministic materials seed list (Step 0.7):
 * (a) 316L is better than 304L for corrosion, so "304L or better" accepts 316L and 304L and rejects 304.
 * (b) Cast CF3M vs wrought 316L is "Equivalent with conditions" (Certificate required).
 * (c) Any other grade is "Unclear".
 */
export function resolveMaterialRules(
  id: string,
  vendorName: string,
  offeredDesignation: string,
  requiredDesignation: string,
  fluidPh?: number
): MaterialResolution {
  const offered = classifyGrade(offeredDesignation);
  const reqNorm = requiredDesignation.trim().toLowerCase();
  const is304LOrBetter = /304l\s+or\s+better/i.test(reqNorm);
  const required = is304LOrBetter ? '304L' : classifyGrade(requiredDesignation);

  if (!offered) {
    return {
      id,
      vendorName,
      offeredDesignation,
      requiredDesignation,
      verdict: 'Unclear',
      reason: `Material grade "${offeredDesignation}" is not in the demo seed list; cannot assume equivalence to ${requiredDesignation}.`,
      sourceStandard: 'Demo Materials Seed List (Not a Standard)',
      seedListNotice: MATERIALS_SEED_NOTICE,
    };
  }

  if (!required) {
    return {
      id,
      vendorName,
      offeredDesignation,
      requiredDesignation,
      verdict: 'Unclear',
      reason: `Required material "${requiredDesignation}" is not in the demo seed list; engineer verification required.`,
      sourceStandard: 'Demo Materials Seed List (Not a Standard)',
      seedListNotice: MATERIALS_SEED_NOTICE,
    };
  }

  // Rule (b): Cast CF3M vs wrought 316L (or "304L or better")
  if (offered === 'CF3M' && (required === '316L' || is304LOrBetter)) {
    return {
      id,
      vendorName,
      offeredDesignation,
      requiredDesignation,
      verdict: 'Equivalent with conditions',
      reason: 'Cast CF3M is the cast counterpart to wrought 316L: equivalent with conditions (certificate required).',
      sourceStandard: 'Demo Materials Seed List (Not a Standard)',
      conditions: 'Certificate required',
      seedListNotice: MATERIALS_SEED_NOTICE,
    };
  }

  // Rule (a): "304L or better" accepts 316L and 304L, rejects 304
  if (is304LOrBetter) {
    if (offered === '316L') {
      return {
        id,
        vendorName,
        offeredDesignation,
        requiredDesignation,
        verdict: 'Identical',
        reason: '316L has higher corrosion resistance than 304L and satisfies "304L or better".',
        sourceStandard: 'Demo Materials Seed List (Not a Standard)',
        seedListNotice: MATERIALS_SEED_NOTICE,
      };
    }
    if (offered === '304L') {
      return {
        id,
        vendorName,
        offeredDesignation,
        requiredDesignation,
        verdict: 'Identical',
        reason: '304L meets the minimum "304L or better" requirement.',
        sourceStandard: 'Demo Materials Seed List (Not a Standard)',
        seedListNotice: MATERIALS_SEED_NOTICE,
      };
    }
    if (offered === '304') {
      return {
        id,
        vendorName,
        offeredDesignation,
        requiredDesignation,
        verdict: 'Not equivalent',
        reason: '304 does not meet "304L or better" because it lacks the low-carbon sensitization protection of 304L and the molybdenum of 316L.',
        sourceStandard: 'Demo Materials Seed List (Not a Standard)',
        seedListNotice: MATERIALS_SEED_NOTICE,
      };
    }
  }

  // Exact match
  if (offered === required) {
    return {
      id,
      vendorName,
      offeredDesignation,
      requiredDesignation,
      verdict: 'Identical',
      reason: `Exact match (${offered}) in demo seed list.`,
      sourceStandard: 'Demo Materials Seed List (Not a Standard)',
      seedListNotice: MATERIALS_SEED_NOTICE,
    };
  }

  // Required 316L
  if (required === '316L' && (offered === '304' || offered === '304L')) {
    return {
      id,
      vendorName,
      offeredDesignation,
      requiredDesignation,
      verdict: 'Not equivalent',
      reason: `${offered} has lower corrosion resistance than 316L (0% molybdenum vs ~2.2% Mo)${fluidPh !== undefined ? ` for pH ${fluidPh} service` : ''}.`,
      sourceStandard: 'Demo Materials Seed List (Not a Standard)',
      seedListNotice: MATERIALS_SEED_NOTICE,
    };
  }

  // Required 304L and offered 316L (higher corrosion grade)
  if (required === '304L' && offered === '316L') {
    return {
      id,
      vendorName,
      offeredDesignation,
      requiredDesignation,
      verdict: 'Identical',
      reason: '316L has higher corrosion resistance than 304L.',
      sourceStandard: 'Demo Materials Seed List (Not a Standard)',
      seedListNotice: MATERIALS_SEED_NOTICE,
    };
  }

  // Required 304L and offered 304
  if (required === '304L' && offered === '304') {
    return {
      id,
      vendorName,
      offeredDesignation,
      requiredDesignation,
      verdict: 'Not equivalent',
      reason: '304 is not equivalent to low-carbon 304L.',
      sourceStandard: 'Demo Materials Seed List (Not a Standard)',
      seedListNotice: MATERIALS_SEED_NOTICE,
    };
  }

  return {
    id,
    vendorName,
    offeredDesignation,
    requiredDesignation,
    verdict: 'Unclear',
    reason: `Relationship between ${offeredDesignation} and ${requiredDesignation} is not defined in the demo seed list.`,
    sourceStandard: 'Demo Materials Seed List (Not a Standard)',
    seedListNotice: MATERIALS_SEED_NOTICE,
  };
}

export function resolveMaterialFromDb(
  _db: Database.Database,
  id: string,
  vendorName: string,
  offeredDesignation: string,
  requiredDesignation: string,
  fluidPh?: number
): MaterialResolution {
  return resolveMaterialRules(id, vendorName, offeredDesignation, requiredDesignation, fluidPh);
}
