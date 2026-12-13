export interface Money {
  minor: bigint; // integer minor units, never floats
  currency: string; // ISO 4217
}

export function isValidCurrency(code: string): boolean {
  return /^[A-Z]{3}$/.test(code) && Intl.supportedValuesOf('currency').includes(code);
}

/** Totals per currency. Different currencies are never added together (no verified FX source). */
export function sumByCurrency(items: readonly Money[]): Map<string, bigint> {
  const totals = new Map<string, bigint>();
  for (const { minor, currency } of items)
    totals.set(currency, (totals.get(currency) ?? 0n) + minor);
  return totals;
}
