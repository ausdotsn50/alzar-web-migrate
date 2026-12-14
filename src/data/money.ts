const pesoFormat = new Intl.NumberFormat('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** 2800 centavos → "₱28.00". */
export function peso(centavos: number): string {
  return `₱${pesoFormat.format(centavos / 100)}`
}

/**
 * The largest amount a peso field takes: ₱99,999.99. Any Order total from it still fits the server's columns,
 * so no upload can fail on its size and block the changes behind it.
 */
export const MAX_PESO_CENTAVOS = 9_999_999

/**
 * A typed peso amount → centavos: "28", "28.5", and "28.50" → 2800, 2850, 2850.
 * Null when it is not an amount above ₱0 and up to ₱99,999.99, with at most 2 decimals.
 */
export function parsePeso(text: string): number | null {
  const centavos = parsePesoOrZero(text)
  return centavos !== null && centavos > 0 ? centavos : null
}

/** Like parsePeso, but ₱0 counts too, for example a Delivery fee of ₱0. */
export function parsePesoOrZero(text: string): number | null {
  const t = text.trim()
  if (!/^\d*(\.\d{0,2})?$/.test(t) || !/\d/.test(t)) return null
  const [whole, part = ''] = t.split('.')
  const centavos = Number(whole || '0') * 100 + Number(part.padEnd(2, '0'))
  return centavos <= MAX_PESO_CENTAVOS ? centavos : null
}

/** Centavos as the text of a peso field: 2800 → "28.00". */
export function pesoField(centavos: number): string {
  return (centavos / 100).toFixed(2)
}

/** A peso amount that can be below zero, such as Net income: "−₱174.00", with a true minus sign. */
export function signedPeso(centavos: number): string {
  return centavos < 0 ? `−${peso(-centavos)}` : peso(centavos)
}
