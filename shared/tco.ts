import type { CurrencyCode, TcoSettings, VendorTcoRow, VendorTcoSummary } from '../src/types/datasheet.ts';

export const DEFAULT_TCO_SETTINGS: Required<TcoSettings> = {
  operatingHoursPerYear: 8000,
  assetLifeYears: 10,
  tariffPerKwh: 8.0,
  currency: 'USD',
};

export const TCO_ASSUMPTIONS_NOTE = 'Undiscounted, constant tariff, assumptions you can edit';
export const TCO_TARIFF_PLACEHOLDER_LABEL = "Placeholder: replace with the plant's tariff";

export const CURRENCY_SYMBOLS: Record<CurrencyCode, string> = {
  USD: '$',
  EUR: '€',
  GBP: '£',
  INR: '₹',
};

export const CURRENCY_OPTIONS: Array<{ code: CurrencyCode; label: string }> = [
  { code: 'USD', label: 'USD ($)' },
  { code: 'EUR', label: 'EUR (€)' },
  { code: 'GBP', label: 'GBP (£)' },
  { code: 'INR', label: 'INR (₹)' },
];

export function formatCurrencyAmount(amount: number, currency: CurrencyCode = 'USD'): string {
  const symbol = CURRENCY_SYMBOLS[currency] ?? '$';
  return `${symbol}${Math.round(amount).toLocaleString('en-US')}`;
}

/**
 * Deterministic 10-year (or N-year) energy cost formula:
 * energy_cost = power_kW * operating_hours_per_year * years * tariff_per_kWh
 * Returns null if absorbed shaft power is missing/invalid (e.g. vendor omitted efficiency).
 */
export function computeLifetimeEnergyCost(
  shaftPowerKw: number | null | undefined,
  settings: Pick<TcoSettings, 'operatingHoursPerYear' | 'assetLifeYears' | 'tariffPerKwh'>
): number | null {
  if (
    shaftPowerKw === null ||
    shaftPowerKw === undefined ||
    !Number.isFinite(shaftPowerKw) ||
    shaftPowerKw <= 0
  ) {
    return null;
  }
  const hours = Number.isFinite(settings.operatingHoursPerYear) && settings.operatingHoursPerYear > 0
    ? settings.operatingHoursPerYear
    : 0;
  const years = Number.isFinite(settings.assetLifeYears) && settings.assetLifeYears > 0
    ? settings.assetLifeYears
    : 0;
  const tariff = Number.isFinite(settings.tariffPerKwh) && settings.tariffPerKwh >= 0
    ? settings.tariffPerKwh
    : 0;

  return Number((shaftPowerKw * hours * years * tariff).toFixed(2));
}

export interface VendorTcoInput {
  vendorId: string;
  vendorName: string;
  shortName: string;
  purchasePrice: number;
  priceIsSynthetic?: boolean;
  shaftPowerKw: number | null;
  efficiencyPct: number | null;
}

export function computeVendorTcoSummary(
  vendors: VendorTcoInput[],
  rawSettings: TcoSettings
): VendorTcoSummary {
  const currency: CurrencyCode = rawSettings.currency ?? 'USD';
  const settings: Required<TcoSettings> = {
    operatingHoursPerYear: rawSettings.operatingHoursPerYear,
    assetLifeYears: rawSettings.assetLifeYears,
    tariffPerKwh: rawSettings.tariffPerKwh,
    currency,
  };

  if (vendors.length === 0) {
    return {
      rows: [],
      summarySentence: 'Upload or load vendor offers to compare purchase price and lifetime energy cost.',
      assumptionsNote: TCO_ASSUMPTIONS_NOTE,
      currency,
      settings,
    };
  }

  const baseRows = vendors.map((v) => {
    const energyCost = computeLifetimeEnergyCost(v.shaftPowerKw, settings);
    const total = energyCost !== null ? Number((v.purchasePrice + energyCost).toFixed(2)) : null;
    const energyCostNote =
      energyCost === null
        ? 'Not enough data: vendor did not state pump efficiency to compute shaft power at duty point.'
        : undefined;

    return {
      vendorId: v.vendorId,
      vendorName: v.vendorName,
      shortName: v.shortName,
      purchasePrice: v.purchasePrice,
      priceLabel: v.priceIsSynthetic !== false ? 'Synthetic demo price' : 'Quoted price',
      shaftPowerKw: v.shaftPowerKw,
      energyCost10Yr: energyCost,
      energyCostNote,
      total10Yr: total,
    };
  });

  const minBuyPrice = Math.min(...baseRows.map((r) => r.purchasePrice));
  const validTotals = baseRows
    .map((r) => r.total10Yr)
    .filter((t): t is number => t !== null && Number.isFinite(t));
  const minTotal = validTotals.length > 0 ? Math.min(...validTotals) : null;

  const rows: VendorTcoRow[] = baseRows.map((r) => ({
    ...r,
    deltaVsLowestTotal:
      r.total10Yr !== null && minTotal !== null
        ? Number((r.total10Yr - minTotal).toFixed(2))
        : null,
    isCheapestToBuy: r.purchasePrice === minBuyPrice,
    isLowest10YrTotal: r.total10Yr !== null && minTotal !== null && r.total10Yr === minTotal,
  }));

  // Generate summary sentence purely from computed numbers (never hard-coded)
  const cheapestToBuy = rows.find((r) => r.isCheapestToBuy);
  const lowestTotal = rows.find((r) => r.isLowest10YrTotal);

  let summarySentence: string;
  if (!cheapestToBuy || !lowestTotal || validTotals.length === 0) {
    summarySentence = `Not enough efficiency data across vendor offers to compare ${settings.assetLifeYears}-year total cost of ownership.`;
  } else if (cheapestToBuy.vendorId === lowestTotal.vendorId) {
    summarySentence = `${cheapestToBuy.shortName} is both the cheapest to buy (${formatCurrencyAmount(cheapestToBuy.purchasePrice, currency)}) and has the lowest ${settings.assetLifeYears}-year total (${formatCurrencyAmount(lowestTotal.total10Yr!, currency)}).`;
  } else if (cheapestToBuy.energyCost10Yr !== null && lowestTotal.energyCost10Yr !== null) {
    const energyDiff = Math.abs(cheapestToBuy.energyCost10Yr - lowestTotal.energyCost10Yr);
    const totalDiff = Math.abs((cheapestToBuy.total10Yr ?? 0) - (lowestTotal.total10Yr ?? 0));
    summarySentence = `${cheapestToBuy.shortName} is the cheapest to buy (${formatCurrencyAmount(cheapestToBuy.purchasePrice, currency)}) but costs ${formatCurrencyAmount(energyDiff, currency)} more in energy (${formatCurrencyAmount(totalDiff, currency)} more in total) over ${settings.assetLifeYears} years than ${lowestTotal.shortName}.`;
  } else {
    summarySentence = `${cheapestToBuy.shortName} is the cheapest to buy (${formatCurrencyAmount(cheapestToBuy.purchasePrice, currency)}), but its ${settings.assetLifeYears}-year energy cost cannot be calculated because pump efficiency is missing; ${lowestTotal.shortName} has the lowest verified ${settings.assetLifeYears}-year total (${formatCurrencyAmount(lowestTotal.total10Yr!, currency)}).`;
  }

  return {
    rows,
    summarySentence,
    assumptionsNote: TCO_ASSUMPTIONS_NOTE,
    currency,
    settings,
  };
}
