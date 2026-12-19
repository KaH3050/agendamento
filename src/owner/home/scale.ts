/**
 * The top of a chart's scale: the next round number above the data (1.5 or 20
 * thousand, not 17.3), so that the top and its half are easy to read.
 */
export function niceMax(value: number): number {
  if (value <= 0) return 10_000
  const power = 10 ** Math.floor(Math.log10(value))
  const step = [1, 1.5, 2, 3, 4, 5, 6, 8, 10].find((s) => s * power >= value * 1.02)
  return (step ?? 15) * power
}

/** Cents as a short label: 1500000 → "R$ 15 mil", 75000 → "R$ 750". */
export function shortReais(cents: number): string {
  const reais = cents / 100
  if (reais < 1000) return `R$ ${Math.round(reais)}`
  return `R$ ${(reais / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil`
}
