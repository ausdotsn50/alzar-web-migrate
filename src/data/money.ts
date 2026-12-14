const pesoFormat = new Intl.NumberFormat('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** 2800 centavos → "₱28.00". */
export function peso(centavos: number): string {
  return `₱${pesoFormat.format(centavos / 100)}`
}

/** A typed peso amount → centavos: "28", "28.5", and "28.50" → 2800, 2850, 2850. Null when it is not an amount above 0 with at most 2 decimals. */
export function parsePeso(text: string): number | null {
  const t = text.trim()
  if (!/^\d+(\.\d{0,2})?$/.test(t) && !/^\.\d{1,2}$/.test(t)) return null
  const [whole, part = ''] = t.split('.')
  const centavos = Number(whole || '0') * 100 + Number(part.padEnd(2, '0'))
  return centavos > 0 ? centavos : null
}

/** Centavos as the text of a peso field: 2800 → "28.00". */
export function pesoField(centavos: number): string {
  return (centavos / 100).toFixed(2)
}
