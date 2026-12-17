import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { markSynced, openLocalCopy, renderWithLocalCopy } from '../test/local-copy'
import { Tabs } from './Tabs'

const MARA = '6f0d7c1e-3a52-4f4b-9a37-0c3f6d1b2a10'

async function stationWithProducts() {
  const db = await openLocalCopy()
  await db.execute('INSERT INTO staff (id, name) VALUES (?, ?)', [MARA, 'Mara'])
  await db.execute('INSERT INTO products (id, name, base_price_centavos) VALUES (?, ?, ?)', ['0b9a7c55-1d1e-4c39-8f1e-2f1b0c7d9e01', 'Round gallon refill', 2800])
  await db.execute('INSERT INTO products (id, name, base_price_centavos) VALUES (?, ?, ?)', ['0b9a7c55-1d1e-4c39-8f1e-2f1b0c7d9e02', 'Slim gallon refill', 2500])
  return db
}

describe('Walk-in', () => {
  it('greets the Staff member by name and says what to do', async () => {
    renderWithLocalCopy(<Tabs staffId={MARA} online />, await stationWithProducts())

    expect(await screen.findByRole('heading', { name: 'Hi, Mara' })).toBeInTheDocument()
    expect(screen.getByText('Log a walk-in sale')).toBeInTheDocument()
  })

  it('shows a tile with the name and price of each Product', async () => {
    renderWithLocalCopy(<Tabs staffId={MARA} online />, await stationWithProducts())

    const round = await screen.findByRole('button', { name: /Round gallon refill/ })
    expect(within(round).getByText('₱28.00')).toBeInTheDocument()
    const slim = screen.getByRole('button', { name: /Slim gallon refill/ })
    expect(within(slim).getByText('₱25.00')).toBeInTheDocument()
  })

  it('leaves out a Product that is deleted on this phone', async () => {
    const db = await stationWithProducts()
    await db.execute("UPDATE products SET deleted_at = '2026-12-14T08:00:00.000Z' WHERE name = 'Slim gallon refill'")

    renderWithLocalCopy(<Tabs staffId={MARA} online />, db)

    expect(await screen.findByRole('button', { name: /Round gallon refill/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Slim gallon refill/ })).not.toBeInTheDocument()
  })
})

describe('Tabs', () => {
  it('opens on Walk-in and shows the five tabs in order', async () => {
    renderWithLocalCopy(<Tabs staffId={MARA} online />, await stationWithProducts())

    const tabs = within(screen.getByRole('navigation')).getAllByRole('button')
    expect(tabs.map((t) => t.textContent)).toEqual(['Walk-in', 'Log book', 'Products', 'Customers', 'More'])
    expect(screen.getByRole('button', { name: 'Walk-in' })).toHaveAttribute('aria-current', 'page')
  })

  it('moves to another tab when the Staff member taps it', async () => {
    renderWithLocalCopy(<Tabs staffId={MARA} online />, await stationWithProducts())

    await userEvent.click(screen.getByRole('button', { name: 'Products' }))

    expect(screen.getByRole('heading', { name: 'Products' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Products' })).toHaveAttribute('aria-current', 'page')
  })
})

describe('Sync status', () => {
  it('says Synced in the header while the phone is online', async () => {
    renderWithLocalCopy(<Tabs staffId={MARA} online />, await stationWithProducts())

    expect(within(screen.getByRole('banner')).getByText('Synced')).toBeInTheDocument()
    expect(within(screen.getByRole('banner')).queryByText('Offline')).not.toBeInTheDocument()
  })

  it('says Offline in the header while the phone is offline, and that new orders save on the phone', async () => {
    const db = await stationWithProducts()
    await markSynced(db)
    renderWithLocalCopy(<Tabs staffId={MARA} online={false} />, db)

    expect(within(screen.getByRole('banner')).getByText('Offline')).toBeInTheDocument()
    expect(await screen.findByText('New orders save on this phone. They sync when you are back online.')).toBeInTheDocument()
  })

  it('counts the changes that wait to sync while the phone is offline', async () => {
    const db = await stationWithProducts()
    await markSynced(db)
    renderWithLocalCopy(<Tabs staffId={MARA} online={false} />, db)

    await userEvent.click(await screen.findByRole('button', { name: /Round gallon refill/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Log walk-in ₱28.00' }))
    expect(await screen.findByText('1 change waits on this phone. It syncs when you are back online.')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /Slim gallon refill/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Log walk-in ₱25.00' }))
    expect(await screen.findByText('2 changes wait on this phone. They sync when you are back online.')).toBeInTheDocument()
  })

  it('shows no strip while the phone is online, even with changes that wait', async () => {
    const db = await stationWithProducts()
    renderWithLocalCopy(<Tabs staffId={MARA} online />, db)

    await screen.findByRole('button', { name: /Round gallon refill/ })
    expect(screen.queryByText(/wait on this phone|waits on this phone|save on this phone/)).not.toBeInTheDocument()
  })
})
