import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect } from 'vitest'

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

/** Waits until the screen shows the tab asked for, with its rows (#122). */
export const tabShows = () => waitFor(() => expect(screen.getByRole('main')).toHaveAttribute('aria-busy', 'false'))

/** Taps a tab in the tab bar and waits until the screen shows it. */
export async function openTab(name: 'Walk-in' | 'Log book' | 'Products' | 'Customers' | 'More') {
  await userEvent.click(await screen.findByRole('button', { name }))
  await tabShows()
}
