import { screen } from '@testing-library/react'

/** Two Staff members for screen tests. */
export const MARA = '6f0d7c1e-3a52-4f4b-9a37-0c3f6d1b2a10'
export const BEN = '6f0d7c1e-3a52-4f4b-9a37-0c3f6d1b2a11'

/** Monday 14 December 2026, 10:00 AM in Manila. */
export const NOW = new Date('2026-12-14T02:00:00.000Z')

/** A UUID version 4, as the phone makes for a new record. */
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

/** The names in a Products or Customers list, in order, read from each row's edit button. */
export function listedNames(): string[] {
  return screen.getAllByRole('button', { name: /^Edit / }).map((b) => b.getAttribute('aria-label')!.replace(/^Edit /, ''))
}
