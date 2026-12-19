import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StrictMode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { setSlowSwitch } from '../data/preview'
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

    expect(await screen.findByRole('heading', { name: 'Products' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Products' })).toHaveAttribute('aria-current', 'page')
  })
})

const tabBar = () => within(screen.getByRole('navigation'))
const tapTab = (name: string) => userEvent.click(tabBar().getByRole('button', { name }))
const heading = () => screen.getByRole('heading', { level: 1 }).textContent

/** What staff see: the title in the header, then the words of the content. Parts that load out of sight are left out. */
function shown(): string {
  const main = screen.getByRole('main').cloneNode(true) as HTMLElement
  main.querySelectorAll('[hidden]').forEach((el) => el.remove())
  return `${heading()} | ${main.textContent}`
}

/** Records each different thing that `read` gives, at every change of the screen, until stop. */
function record(read: () => string | null) {
  const seen = [read()]
  const note = () => {
    const now = read()
    if (now !== seen.at(-1)) seen.push(now)
  }
  const watch = new MutationObserver(note)
  watch.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true })
  return {
    stop: () => {
      watch.disconnect()
      return seen
    },
  }
}

describe('A change of tab in one step (#122)', () => {
  const ANA = '1c2d3e4f-0000-4000-8000-000000000001'
  const ROUND = '0b9a7c55-1d1e-4c39-8f1e-2f1b0c7d9e01'

  /** A Station with rows in every query of the tabs: one walk-in Utang of ₱56.00 and one Expense of ₱10.00 today. */
  async function busyStation() {
    const db = await stationWithProducts()
    const now = new Date().toISOString()
    await db.execute('INSERT INTO customers (id, name, address) VALUES (?, ?, ?)', [ANA, 'Ana Reyes', 'Purok 4'])
    await db.execute("INSERT INTO station_settings (id, delivery_fee_centavos) VALUES ('station', 500)")
    await db.execute(
      `INSERT INTO orders (id, product_id, customer_id, type, quantity, unit_price_centavos, delivery_fee_centavos, total_centavos, logged_by, logged_at, is_utang)
       VALUES (uuid(), ?, ?, 'walk-in', 2, 2800, 0, 5600, ?, ?, 1)`,
      [ROUND, ANA, MARA, now],
    )
    await db.execute("INSERT INTO expenses (id, title, amount_centavos, logged_by, logged_at) VALUES (uuid(), 'Ice', 1000, ?, ?)", [MARA, now])
    return db
  }

  /** Waits until the screen shows all of the words given. */
  const showsAll = (words: string[]) => waitFor(() => words.forEach((w) => expect(shown()).toContain(w)))

  const WALK_IN = ['Hi, Mara |', '₱56.00 1 order', 'Round gallon refill', 'Slim gallon refill']

  // The app runs in StrictMode on this computer, which starts each effect twice.
  it('goes from the old tab to the complete new tab, with nothing between them', async () => {
    renderWithLocalCopy(
      <StrictMode>
        <Tabs staffId={MARA} online={false} />
      </StrictMode>,
      await busyStation(),
    )
    await showsAll(WALK_IN)

    const complete: [tab: string, words: string[]][] = [
      ['Log book', ['Log book |', 'Net income today₱46.00', 'Ice', 'Ana Reyes']],
      ['Products', ['Products |', 'Round gallon refill', 'Slim gallon refill']],
      ['Customers', ['Customers |', 'Who owes', 'Purok 4']],
      ['More', ['More |', '₱5.00 for each unit', 'Signed in as Mara']],
      ['Walk-in', WALK_IN],
    ]
    for (const [tab, words] of complete) {
      const before = shown()
      const page = record(shown)
      await tapTab(tab)
      await showsAll(words)
      expect(page.stop()).toEqual([before, shown()])
    }
  })

  it('goes to the top when the new tab shows, and on a tap on the tab that shows', async () => {
    // New versions of Chrome return a Promise here. React must not take it for the cleanup of an effect.
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation((() => Promise.resolve()) as unknown as typeof window.scrollTo)
    renderWithLocalCopy(<Tabs staffId={MARA} online={false} />, await busyStation())
    await showsAll(WALK_IN)
    scrollTo.mockClear()

    await tapTab('Products')
    await showsAll(['Products |', 'Round gallon refill'])
    expect(scrollTo.mock.calls).toEqual([[0, 0]])

    await tapTab('Products')
    expect(scrollTo.mock.calls).toEqual([[0, 0], [0, 0]])
    scrollTo.mockRestore()
  })

  it('shows Walk-in with its rows when the app opens, not ₱0.00 first', async () => {
    renderWithLocalCopy(<Tabs staffId={MARA} online={false} />, await busyStation())

    const page = record(() => shown().split(' | ')[1])
    await showsAll(WALK_IN)

    expect(page.stop()).toEqual(['', shown().split(' | ')[1]])
  })

  it('shows the tab after an error in one of its queries, so it does not wait without end', async () => {
    const db = await busyStation()
    renderWithLocalCopy(<Tabs staffId={MARA} online={false} />, db)
    await showsAll(WALK_IN)
    await db.execute('DROP VIEW customers')

    await tapTab('Customers')

    expect(await screen.findByRole('button', { name: 'New customer' })).toBeInTheDocument()
    expect(heading()).toBe('Customers')
  })

  describe('with the slow switch of the preview on', () => {
    afterEach(() => localStorage.clear())

    async function openSlow() {
      renderWithLocalCopy(<Tabs staffId={MARA} online={false} />, await busyStation())
      await showsAll(WALK_IN)
      setSlowSwitch(true)
    }
    const blocks = () => screen.queryByRole('status', { name: 'Loading the tab' })

    it('marks the new tab at once, and after 1 second shows blocks in its place until its rows arrive', { timeout: 15000 }, async () => {
      await openSlow()

      await tapTab('Products')
      expect(tabBar().getByRole('button', { name: 'Products' })).toHaveAttribute('aria-current', 'page')
      expect(heading()).toBe('Hi, Mara')
      expect(screen.getByRole('button', { name: /^Today ₱/ })).toBeInTheDocument()
      expect(blocks()).not.toBeInTheDocument()

      expect(await screen.findByRole('status', { name: 'Loading the tab' }, { timeout: 2500 })).toBeInTheDocument()
      expect(shown()).toBe('Products | ')

      expect(await screen.findByRole('button', { name: 'Edit Round gallon refill' }, { timeout: 5000 })).toBeInTheDocument()
      expect(heading()).toBe('Products')
      expect(blocks()).not.toBeInTheDocument()
    })

    it('goes to the top when the blocks take the place of the old tab, and not again when the rows arrive', { timeout: 15000 }, async () => {
      await openSlow()
      const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})

      await tapTab('Products')
      expect(scrollTo).not.toHaveBeenCalled()

      await screen.findByRole('status', { name: 'Loading the tab' }, { timeout: 2500 })
      expect(scrollTo.mock.calls).toEqual([[0, 0]])

      await screen.findByRole('button', { name: 'Edit Round gallon refill' }, { timeout: 5000 })
      expect(scrollTo.mock.calls).toEqual([[0, 0]])
      scrollTo.mockRestore()
    })

    it('goes straight to the last tab of fast taps', { timeout: 15000 }, async () => {
      await openSlow()

      const titles = record(heading)
      for (const tab of ['Log book', 'Products', 'Customers']) await tapTab(tab)
      expect(await screen.findByRole('button', { name: 'Edit Ana Reyes' }, { timeout: 6000 })).toBeInTheDocument()

      expect(titles.stop()).toEqual(['Hi, Mara', 'Customers'])
    })

    it('opens the old tab fresh on a tap back after the blocks took its place', { timeout: 15000 }, async () => {
      renderWithLocalCopy(<Tabs staffId={MARA} online={false} />, await busyStation())
      await showsAll(WALK_IN)
      await tapTab('Log book')
      await userEvent.click(await screen.findByRole('button', { name: 'Day before' }))
      expect(await screen.findByRole('heading', { name: /^Yesterday, / })).toBeInTheDocument()
      setSlowSwitch(true)

      await tapTab('Products')
      await screen.findByRole('status', { name: 'Loading the tab' }, { timeout: 2500 })
      await tapTab('Log book')

      expect(await screen.findByRole('heading', { name: /^Today, / }, { timeout: 5000 })).toBeInTheDocument()
      expect(heading()).toBe('Log book')
      expect(blocks()).not.toBeInTheDocument()
    })

    it('keeps the tab on the screen when staff tap back on it before the other one shows', async () => {
      await openSlow()

      await tapTab('Products')
      await tapTab('Walk-in')

      expect(tabBar().getByRole('button', { name: 'Walk-in' })).toHaveAttribute('aria-current', 'page')
      expect(screen.getByRole('main')).toHaveAttribute('aria-busy', 'false')
      await showsAll(WALK_IN)
    })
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
