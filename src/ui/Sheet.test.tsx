import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Page } from './Page'
import { Sheet } from './Sheet'

const nothing = () => {}
const sheet = (
  <Sheet title="Payment" onClose={nothing} footer={<button>Save</button>}>
    <input aria-label="Amount" />
  </Sheet>
)

/** Stands in for the part of the screen that the phone leaves visible. jsdom has none. */
function fakeVisibleArea(height: number) {
  const area = Object.assign(new EventTarget(), { height, offsetTop: 0, scale: 1 })
  vi.stubGlobal('visualViewport', area)
  return (next: number) =>
    act(() => {
      area.height = next
      area.dispatchEvent(new Event('resize'))
    })
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('The screen behind a sheet', () => {
  it('stays locked when a sheet closes over an open page, and unlocks when the page closes', () => {
    const page = (inside: React.ReactNode) => (
      <>
        <Page title="Customer" subtitle="" onBack={nothing}>
          <p>Balance</p>
        </Page>
        {inside}
      </>
    )
    const { rerender } = render(page(sheet))
    expect(document.body.style.overflow).toBe('hidden')

    rerender(page(null))
    expect(document.body.style.overflow).toBe('hidden')

    rerender(<p>Tab</p>)
    expect(document.body.style.overflow).toBe('')
  })

  it('does not move with a swipe on a part of the sheet that does not scroll, only while the sheet is open', () => {
    const { rerender } = render(sheet)
    // fireEvent returns false when a listener stops the swipe.
    expect(fireEvent.touchMove(screen.getByRole('button', { name: 'Save' }), { touches: [{}] })).toBe(false)

    rerender(<p>Tab</p>)
    expect(fireEvent.touchMove(screen.getByText('Tab'), { touches: [{}] })).toBe(true)
  })
})

describe('A sheet and the keyboard', () => {
  it('stands above the keyboard while it shows, and goes back after', () => {
    const setHeight = fakeVisibleArea(window.innerHeight)
    render(sheet)
    const space = screen.getByRole('dialog').parentElement!
    expect(space).toHaveStyle({ height: '100%' })

    setHeight(window.innerHeight - 300)
    expect(space).toHaveStyle({ top: '0px', height: `${window.innerHeight - 300}px` })

    setHeight(window.innerHeight)
    expect(space).toHaveStyle({ height: '100%' })
  })

  it('does not move for a browser bar that slides away', () => {
    const setHeight = fakeVisibleArea(window.innerHeight)
    render(sheet)

    setHeight(window.innerHeight - 60)
    expect(screen.getByRole('dialog').parentElement!).toHaveStyle({ height: '100%' })
  })
})

it('has no transform at rest, so a question inside it can cover the whole screen', () => {
  render(sheet)
  expect(screen.getByRole('dialog').style.transform).toBe('')
})
