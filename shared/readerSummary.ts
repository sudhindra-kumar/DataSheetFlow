import type { Claim } from '../src/types/datasheet.ts';

export interface ReaderSummaryResult {
  twoReadersCount: number;
  oneReaderCount: number;
  disagreedCount: number;
  bannerText: string;
}

export function summarizeClaimReaders(claims: Claim[], aiEnabled: boolean): ReaderSummaryResult {
  let twoReadersCount = 0;
  let oneReaderCount = 0;
  let disagreedCount = 0;

  for (const c of claims) {
    if (c.kind !== 'input') continue;
    if (c.agreement === 'disagreed') disagreedCount++;
    if (c.readers.length >= 2) twoReadersCount++;
    else oneReaderCount++;
  }

  const bannerText = aiEnabled
    ? `Two readers active (${twoReadersCount} cross-checked, ${disagreedCount} disagreed)`
    : `One reader active (deterministic parser only; AI reader off)`;

  return {
    twoReadersCount,
    oneReaderCount,
    disagreedCount,
    bannerText,
  };
}
