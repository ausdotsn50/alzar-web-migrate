import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { openLocalCopy, renderWithLocalCopy } from '../test/local-copy'
import { Tabs } from './Tabs'

const MARA = '6f0d7c1e-3a52-4f4b-9a37-0c3f6d1b2a10'

async function stationWithProducts() {
  const db = await openLocalCopy()
  await db.execute('INSERT INTO staff (id, name) VALUES (?, ?)', [MARA, 'Mara'])
  await db.execute('INSERT INTO products (id, name, base_price_centavos) VALUES (?, ?, ?)', ['0b9a7c55-1d1e-4c39-8f1e-2f1b0c7d9e01', 'Round gallon refill', 2800])
  await db.execute('INSERT INTO products (id, name, base_price_centavos) VALUES (?, ?, ?)', ['0b9a7c55-1d1e-4c39-8f1e-2f1b0c7d9e02', 'Slim gallon refill', 2500])
  return db
}

describe('Register', () => {
  it('greets the Staff member by name and says what to do', async () => {
    renderWithLocalCopy(<Tabs staffId={MARA} />, await stationWithProducts())

    expect(await screen.findByRole('heading', { name: 'Hi, Mara' })).toBeInTheDocument()
    expect(screen.getByText('Log an order below')).toBeInTheDocument()
  })

  it('shows a tile with the name and price of each Product', async () => {
    renderWithLocalCopy(<Tabs staffId={MARA} />, await stationWithProducts())

    const round = await screen.findByRole('button', { name: /Round gallon refill/ })
    expect(within(round).getByText('₱28.00')).toBeInTheDocument()
    const slim = screen.getByRole('button', { name: /Slim gallon refill/ })
    expect(within(slim).getByText('₱25.00')).toBeInTheDocument()
  })

  it('leaves out a Product that is deleted on this phone', async () => {
    const db = await stationWithProducts()
    await db.execute("UPDATE products SET deleted_at = '2026-12-14T08:00:00.000Z' WHERE name = 'Slim gallon refill'")

    renderWithLocalCopy(<Tabs staffId={MARA} />, db)

    expect(await screen.findByRole('button', { name: /Round gallon refill/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Slim gallon refill/ })).not.toBeInTheDocument()
  })
})

describe('Tabs', () => {
  it('opens on Register and shows the five tabs in order', async () => {
    renderWithLocalCopy(<Tabs staffId={MARA} />, await stationWithProducts())

    const tabs = within(screen.getByRole('navigation')).getAllByRole('button')
    expect(tabs.map((t) => t.textContent)).toEqual(['Register', 'Today', 'Products', 'Customers', 'More'])
    expect(screen.getByRole('button', { name: 'Register' })).toHaveAttribute('aria-current', 'page')
  })

  it('moves to another tab when the Staff member taps it', async () => {
    renderWithLocalCopy(<Tabs staffId={MARA} />, await stationWithProducts())

    await userEvent.click(screen.getByRole('button', { name: 'Products' }))

    expect(screen.getByRole('heading', { name: 'Products' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Products' })).toHaveAttribute('aria-current', 'page')
  })
})
