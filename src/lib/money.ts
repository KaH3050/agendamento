/**
 * Reads a price typed the Brazilian way ("40", "40,5", "R$ 1.234,56")
 * and returns it in cents. Returns null when it is not a price.
 * Works on the text itself, so no floating point rounding gets in.
 */
export function parsePrice(text: string): number | null {
  const cleaned = text.replace(/R\$/i, '').replace(/\s/g, '')
  const match = /^(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/.exec(cleaned)
  if (!match) return null
  const reais = Number(match[1].replace(/\./g, ''))
  const cents = Number((match[2] ?? '0').padEnd(2, '0'))
  return reais * 100 + cents
}

/** Cents as the text a price field shows: 4000 → "40,00". */
export function formatPriceInput(cents: number): string {
  const reais = Math.floor(cents / 100)
  return `${reais},${String(cents % 100).padStart(2, '0')}`
}
