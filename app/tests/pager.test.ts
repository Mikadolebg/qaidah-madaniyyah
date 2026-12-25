import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { Pager, SLIDE_MS } from '../src/pager'
import type { PageView } from '../src/pageview'

const NUMBERS = [0, 1, 2, 3, 4, 5, 6, 7]

/** A page whose loading is decided by the test. */
class FakeView {
  static made: FakeView[] = []
  readonly root = document.createElement('div')
  ready: Promise<boolean>
  loaded!: (well: boolean) => void
  retry = vi.fn()
  constructor(readonly pageNumber: number, instant: boolean) {
    this.root.textContent = String(pageNumber)
    this.ready = new Promise((done) => (this.loaded = done))
    if (instant) this.loaded(true)
    FakeView.made.push(this)
  }
}

const touch = (type: string, x: number, y = 100, init: { isPrimary?: boolean; pointerId?: number; at?: number; pointerType?: string; buttons?: number } = {}) => {
  const event = Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, buttons: init.buttons ?? 1, clientX: x, clientY: y }), { isPrimary: init.isPrimary ?? true, pointerId: init.pointerId ?? 1, pointerType: init.pointerType ?? 'touch' })
  Object.defineProperty(event, 'timeStamp', { value: init.at ?? 0 })
  return event
}

describe('row of pages', () => {
  let stage: HTMLElement
  let pager: Pager
  let current: number
  let rtl: boolean
  let instant: boolean

  const show = (number: number, step: -1 | 0 | 1) => {
    current = number
    return pager.show(number, step)
  }
  const slots = () => [...stage.querySelectorAll<HTMLElement>('.slot')]
  const inRow = () => Object.fromEntries(slots().map((slot) => [slot.style.getPropertyValue('--at'), Number(slot.textContent)]))
  const active = () => slots().filter((slot) => !slot.inert).map((slot) => Number(slot.textContent))
  const track = () => stage.querySelector<HTMLElement>('.track')!
  const still = () => vi.advanceTimersByTimeAsync(1000)
  const swipe = (dx: number, { dy = 0, ms = 1000, end = 'pointerup' } = {}) => {
    stage.dispatchEvent(touch('pointerdown', 200))
    for (const part of [0.5, 1]) stage.dispatchEvent(touch('pointermove', 200 + dx * part, 100 + dy * part))
    stage.dispatchEvent(touch(end, 200 + dx, 100 + dy, { at: ms }))
  }

  beforeEach(() => {
    vi.useFakeTimers()
    FakeView.made = []
    rtl = true
    instant = true
    stage = document.createElement('main')
    document.body.replaceChildren(stage)
    pager = new Pager(stage, {
      beside: (number, step) => NUMBERS[NUMBERS.indexOf(number) + step],
      build: (number) => new FakeView(number, instant) as unknown as PageView,
      rtl: () => rtl,
      turn: (step) => {
        const next = NUMBERS[NUMBERS.indexOf(current) + step]
        if (next !== undefined) show(next, step)
      },
    })
  })
  afterEach(() => void vi.useRealTimers())

  test('draws the neighbours on the right sides, and only the page on screen reacts', async () => {
    show(3, 0)
    await still()
    expect(inRow()).toEqual({ '-1': 4, '0': 3, '1': 2 })
    expect(active()).toEqual([3])
    rtl = false
    pager.prepare()
    expect(inRow()).toEqual({ '-1': 2, '0': 3, '1': 4 })
  })

  test('the neighbours wait for the page on screen', async () => {
    instant = false
    show(3, 0)
    await still()
    expect(FakeView.made.map((view) => view.pageNumber)).toEqual([3])
    FakeView.made[0].loaded(true)
    await still()
    expect(FakeView.made.map((view) => view.pageNumber)).toEqual([3, 4, 2])
  })

  test('turning uses the page already drawn, and never keeps more than three', async () => {
    show(3, 0)
    await still()
    for (const number of [4, 5, 6]) {
      show(number, 1)
      await still()
      expect(active()).toEqual([number])
      expect(slots()).toHaveLength(3)
    }
    expect(FakeView.made.filter((view) => view.pageNumber === 5)).toHaveLength(1)
  })

  test('turning again before the slide is over keeps the pages that are still passing', async () => {
    show(1, 0)
    await still()
    for (const number of [2, 3, 4]) show(number, 1)
    expect(slots().map((slot) => Number(slot.textContent)).sort()).toEqual([0, 1, 2, 3, 4])
    expect(active()).toEqual([4])
    await vi.advanceTimersByTimeAsync(SLIDE_MS + 10)
    expect(Object.values(inRow()).sort()).toEqual([3, 4, 5])
  })

  test('a jump keeps the old page until the new one is drawn, but not for long', async () => {
    show(1, 0)
    await still()
    instant = false
    show(6, 0)
    await vi.advanceTimersByTimeAsync(400)
    expect(slots().map((slot) => slot.textContent)).toContain('1')
    expect(active()).toEqual([6])
    await still()
    expect(slots().map((slot) => slot.textContent)).toEqual(['6'])
  })

  test('the page follows the finger, then turns: to the right for the next page of an Arabic book', async () => {
    show(3, 0)
    await still()
    stage.dispatchEvent(touch('pointerdown', 100))
    stage.dispatchEvent(touch('pointermove', 160))
    expect(track().style.transform).toContain('60px')
    expect(track().classList.contains('held')).toBe(true)
    stage.dispatchEvent(touch('pointerup', 160, 100, { at: 1000 }))
    expect(track().classList.contains('held')).toBe(false)
    expect(current).toBe(4)
    await still()
    swipe(-60)
    expect(current).toBe(3)
    rtl = false
    swipe(-60)
    expect(current).toBe(4)
  })

  test('a slow short slide comes back, a quick one turns the page', async () => {
    show(3, 0)
    await still()
    swipe(40)
    expect(current).toBe(3)
    expect(track().style.transform).toContain('+ 0px')
    swipe(40, { ms: 80 })
    expect(current).toBe(4)
  })

  test.each([
    ['a vertical movement', () => swipe(60, { dy: 200 })],
    ['a zoom, or a scroll', () => swipe(200, { end: 'pointercancel' })],
    ['a tremble', () => swipe(6)],
  ])('%s does not turn the page', async (_, move) => {
    show(3, 0)
    await still()
    move()
    expect(current).toBe(3)
    expect(track().classList.contains('held')).toBe(false)
  })

  test('the first and last pages resist, and stay', async () => {
    show(7, 0)
    await still()
    stage.dispatchEvent(touch('pointerdown', 100))
    stage.dispatchEvent(touch('pointermove', 180))
    expect(track().style.transform).toContain('20px')
    stage.dispatchEvent(touch('pointerup', 180, 100, { at: 500 }))
    expect(current).toBe(7)
    expect(track().style.transform).toContain('+ 0px')
  })

  test('the end of a slide is not a tap, but the next tap is', async () => {
    show(3, 0)
    await still()
    const tapped = vi.fn()
    const click = () => track().dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
    track().addEventListener('click', tapped)
    swipe(30)
    click()
    expect(tapped).not.toHaveBeenCalled()
    stage.dispatchEvent(touch('pointerdown', 100))
    stage.dispatchEvent(touch('pointerup', 100))
    click()
    expect(tapped).toHaveBeenCalledTimes(1)
  })

  test('if the page turns by itself during a slide, the finger lets go', async () => {
    show(3, 0)
    await still()
    stage.dispatchEvent(touch('pointerdown', 100))
    stage.dispatchEvent(touch('pointermove', 180))
    show(4, 1)
    stage.dispatchEvent(touch('pointermove', 260))
    stage.dispatchEvent(touch('pointerup', 260))
    expect(current).toBe(4)
    expect(track().classList.contains('held')).toBe(false)
  })

  test('after a long press, the page no longer follows the finger', async () => {
    show(3, 0)
    await still()
    stage.dispatchEvent(touch('pointerdown', 100))
    pager.letGo()
    stage.dispatchEvent(touch('pointermove', 260))
    stage.dispatchEvent(touch('pointerup', 260))
    expect(current).toBe(3)
    expect(track().style.transform).toContain('+ 0px')
  })

  test('a mouse that moves with no button down never drags the page', async () => {
    show(3, 0)
    await still()
    stage.dispatchEvent(touch('pointerdown', 100, 100, { pointerType: 'mouse' }))
    // released outside the window: no pointerup
    stage.dispatchEvent(touch('pointermove', 260, 100, { pointerType: 'mouse', buttons: 0 }))
    expect(track().classList.contains('held')).toBe(false)
    expect(track().style.transform).toContain('+ 0px')
  })

  test('a page that failed in advance is tried again when it comes on screen', async () => {
    show(3, 0)
    await still()
    show(4, 1)
    expect(FakeView.made.find((view) => view.pageNumber === 4)?.retry).toHaveBeenCalledTimes(1)
  })
})
