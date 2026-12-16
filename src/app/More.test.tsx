import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { markSynced, openLocalCopy, renderWithLocalCopy } from '../test/local-copy'
import { BEN, MARA, NOW } from '../test/screens'
import { Tabs } from './Tabs'

async function station() {
  const db = await openLocalCopy()
  await db.execute('INSERT INTO staff (id, name) VALUES (?, ?), (?, ?)', [MARA, 'Mara', BEN, 'Ben'])
  await db.execute("INSERT INTO station_settings (id, delivery_fee_centavos, last_changed_by, last_changed_at) VALUES ('station', 500, ?, '2026-12-11T03:00:00.000Z')", [BEN])
  await markSynced(db)
  return db
}

type Station = Awaited<ReturnType<typeof station>>

async function openMore(db: Station) {
  renderWithLocalCopy(<Tabs staffId={MARA} online />, db)
  await userEvent.click(screen.getByRole('button', { name: 'More' }))
}

async function openFeeSheet(db: Station) {
  await openMore(db)
  await userEvent.click(await screen.findByRole('button', { name: /^Delivery fee/ }))
  return screen.getByRole('dialog', { name: 'Delivery fee' })
}

afterEach(() => {
  vi.useRealTimers()
})

describe('More tab', () => {
  it('shows the Station group with the Delivery fee per unit', async () => {
    await openMore(await station())

    const group = await screen.findByRole('region', { name: 'Station' })
    expect(within(group).getByRole('heading', { name: 'Station' })).toBeInTheDocument()
    expect(await within(group).findByRole('button', { name: 'Delivery fee ₱5.00 for each unit' })).toBeInTheDocument()
  })
})

describe('Delivery fee sheet', () => {
  it('opens with the fee and its last change', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    const sheet = await openFeeSheet(await station())

    expect(within(sheet).getByLabelText('Fee for each unit of a delivery count')).toHaveValue('5.00')
    expect(within(sheet).getByText('Last changed by Ben on Friday')).toBeInTheDocument()
    expect(within(sheet).getByRole('button', { name: 'No change to save' })).toBeDisabled()
  })

  it('asks for a fee when the field is empty, and takes ₱0', async () => {
    const sheet = await openFeeSheet(await station())

    await userEvent.clear(within(sheet).getByLabelText('Fee for each unit of a delivery count'))
    expect(within(sheet).getByRole('button', { name: 'Enter a fee' })).toBeDisabled()

    await userEvent.type(within(sheet).getByLabelText('Fee for each unit of a delivery count'), '0')
    expect(within(sheet).getByRole('button', { name: 'Save delivery fee' })).toBeEnabled()
  })

  it('says that a new fee applies only to Orders logged from now on', async () => {
    const sheet = await openFeeSheet(await station())

    await userEvent.clear(within(sheet).getByLabelText('Fee for each unit of a delivery count'))
    await userEvent.type(within(sheet).getByLabelText('Fee for each unit of a delivery count'), '7')

    expect(within(sheet).getByText('Delivery counts logged before now keep ₱5.00. New delivery counts use ₱7.00 for each unit.')).toBeInTheDocument()
  })

  it('saves the new fee on the phone with the Staff member and the phone time, and queues it for upload', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    const db = await station()
    const sheet = await openFeeSheet(db)

    await userEvent.clear(within(sheet).getByLabelText('Fee for each unit of a delivery count'))
    await userEvent.type(within(sheet).getByLabelText('Fee for each unit of a delivery count'), '7')
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save delivery fee' }))

    expect(await screen.findByText('Delivery fee is now ₱7.00')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    const tx = await db.getNextCrudTransaction()
    expect(tx?.crud).toHaveLength(1)
    expect(tx!.crud[0].table).toBe('station_settings')
    expect(tx!.crud[0].id).toBe('station')
    expect(tx!.crud[0].opData).toEqual({ delivery_fee_centavos: 700, delivery_fee_centavos_changed_at: NOW.toISOString(), last_changed_by: MARA, last_changed_at: NOW.toISOString() })
    expect(await screen.findByRole('button', { name: 'Delivery fee ₱7.00 for each unit' })).toBeInTheDocument()
  })
})
