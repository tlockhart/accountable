const full = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

/** Whole cents to "US$48,000". */
export function formatMoney(cents: number): string {
  const dollars = Math.round(cents / 100);
  const sign = dollars < 0 ? "-" : "";
  return `${sign}US$${full.format(Math.abs(dollars))}`;
}

function trim(n: number): string {
  return n.toFixed(1).replace(/\.0$/, "");
}

/** Chart labels: "US$48k", "US$1.2m". */
export function formatMoneyShort(cents: number): string {
  const dollars = Math.abs(cents) / 100;
  const sign = cents < 0 ? "-" : "";
  if (dollars >= 1_000_000) return `${sign}US$${trim(dollars / 1_000_000)}m`;
  if (dollars >= 1_000) return `${sign}US$${trim(dollars / 1_000)}k`;
  return `${sign}US$${Math.round(dollars)}`;
}

/** Form text such as "48,000" or "48000.50" to cents; null when it isn't a number. */
export function dollarsToCents(text: string): number | null {
  const cleaned = text.replace(/[,\s]/g, "").replace(/^US\$/i, "");
  if (!/^-?\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  return Math.round(parseFloat(cleaned) * 100);
}

export function centsToDollars(cents: number): string {
  return String(cents / 100);
}
