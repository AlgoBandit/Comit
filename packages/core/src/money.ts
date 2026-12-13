export interface Money {
  minor: bigint; // integer minor units, never floats
  currency: string; // ISO 4217
}

export function isValidCurrency(code: string): boolean {
  if (!/^[A-Z]{3}$/.test(code)) return false;
  // Hermes (mobile) lacks supportedValuesOf; the server, which has it, makes the final check.
  return (
    typeof Intl.supportedValuesOf !== 'function' ||
    Intl.supportedValuesOf('currency').includes(code)
  );
}

/** Digits after the decimal point for a currency (EUR 2, JPY 0). */
export function currencyDigits(currency: string): number {
  return (
    new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions()
      .maximumFractionDigits ?? 2
  );
}

/** Totals per currency. Different currencies are never added together (no verified FX source). */
export function sumByCurrency(items: readonly Money[]): Map<string, bigint> {
  const totals = new Map<string, bigint>();
  for (const { minor, currency } of items)
    totals.set(currency, (totals.get(currency) ?? 0n) + minor);
  return totals;
}
