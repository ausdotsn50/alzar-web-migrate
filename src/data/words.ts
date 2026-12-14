/** "order" or "orders", for a count. */
export const wordFor = (n: number, word: string) => (n === 1 ? word : `${word}s`)

/** "1 order", "3 orders". */
export const plural = (n: number, word: string) => `${n} ${wordFor(n, word)}`
