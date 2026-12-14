const pesoFormat = new Intl.NumberFormat('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** 2800 centavos → "₱28.00". */
export function peso(centavos: number): string {
  return `₱${pesoFormat.format(centavos / 100)}`
}
