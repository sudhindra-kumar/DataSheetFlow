import { MaterialResolution } from '../types/datasheet';

export const MATERIALS_SEED_NOTICE =
  'Seed list — not a standard. Confirm grade equivalence against project metallurgy specification.';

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

export function resolveMaterialEquivalence(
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

  if (!offered || !required) {
    return {
      id,
      vendorName,
      offeredDesignation,
      requiredDesignation,
      verdict: 'Unclear',
      reason: `Material grade "${offeredDesignation}" is not in the demo seed list; cannot assume equivalence to "${requiredDesignation}".`,
      sourceStandard: 'Demo Materials Seed List (Not a Standard)',
      seedListNotice: MATERIALS_SEED_NOTICE,
    };
  }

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

  if (is304LOrBetter) {
    if (offered === '316L' || offered === '304L') {
      return {
        id,
        vendorName,
        offeredDesignation,
        requiredDesignation,
        verdict: 'Identical',
        reason:
          offered === '316L'
            ? '316L has higher corrosion resistance than 304L and satisfies "304L or better".'
            : '304L meets "304L or better".',
        sourceStandard: 'Demo Materials Seed List (Not a Standard)',
        seedListNotice: MATERIALS_SEED_NOTICE,
      };
    }
    return {
      id,
      vendorName,
      offeredDesignation,
      requiredDesignation,
      verdict: 'Not equivalent',
      reason: '304 is rejected under "304L or better".',
      sourceStandard: 'Demo Materials Seed List (Not a Standard)',
      seedListNotice: MATERIALS_SEED_NOTICE,
    };
  }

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

  if (required === '316L' && (offered === '304' || offered === '304L')) {
    return {
      id,
      vendorName,
      offeredDesignation,
      requiredDesignation,
      verdict: 'Not equivalent',
      reason: `${offered} lacks molybdenum and has lower corrosion resistance than 316L${fluidPh !== undefined ? ` at pH ${fluidPh}` : ''}.`,
      sourceStandard: 'Demo Materials Seed List (Not a Standard)',
      seedListNotice: MATERIALS_SEED_NOTICE,
    };
  }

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

  if (required === '304L' && offered === '304') {
    return {
      id,
      vendorName,
      offeredDesignation,
      requiredDesignation,
      verdict: 'Not equivalent',
      reason: '304 is not equivalent to 304L.',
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
