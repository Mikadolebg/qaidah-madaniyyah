import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { tapOrHold } from '../src/hold'
import { textOf } from '../src/i18n'
import { PageView } from '../src/pageview'
import type { Page } from '../src/types'

const pointer = (type: string, init: MouseEventInit = {}, isPrimary = true) =>
  Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: 50, clientY: 50, ...init }), { isPrimary })
/** what a browser sends after a finger or a mouse button is lifted */
const click = () => new MouseEvent('click', { bubbles: true, detail: 1 })

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

describe('long press', () => {
  const setup = (canHold = true) => {
    const node = document.createElement('button')
    document.body.replaceChildren(node)
    const heard: string[] = []
    tapOrHold(node, { tap: () => heard.push('tap'), hold: () => heard.push('hold'), swell: (on) => heard.push(on ? 'grow' : 'shrink'), canHold: () => canHold })
    return { node, heard }
  }

  test('a tap stays a tap, and nothing moves', () => {
    const { node, heard } = setup()
    node.dispatchEvent(pointer('pointerdown'))
    vi.advanceTimersByTime(100)
    node.dispatchEvent(pointer('pointerup'))
    node.dispatchEvent(click())
    vi.advanceTimersByTime(2000)
    expect(heard.filter((what) => what !== 'shrink')).toEqual(['tap'])
  })

  test('the box grows, then it starts while the finger is still down, and only once', () => {
    const { node, heard } = setup()
    node.dispatchEvent(pointer('pointerdown'))
    vi.advanceTimersByTime(200)
    expect(heard).toEqual(['grow'])
    vi.advanceTimersByTime(400)
    expect(heard).toEqual(['grow', 'shrink', 'hold'])
    node.dispatchEvent(pointer('pointerup'))
    node.dispatchEvent(click())
    vi.advanceTimersByTime(2000)
    expect(heard).toEqual(['grow', 'shrink', 'hold'])
  })

  test('the next tap works, even if the phone sent no click after the long press', () => {
    const { node, heard } = setup()
    node.dispatchEvent(pointer('pointerdown'))
    vi.advanceTimersByTime(600)
    node.dispatchEvent(pointer('pointerup'))
    node.dispatchEvent(pointer('pointerdown'))
    node.dispatchEvent(pointer('pointerup'))
    node.dispatchEvent(click())
    expect(heard.at(-1)).toBe('tap')
  })

  test.each([
    ['sliding', () => pointer('pointermove', { clientX: 80 })],
    ['scrolling or zooming', () => pointer('pointercancel')],
    ['lifting the finger early', () => pointer('pointerup')],
  ])('%s cancels it', (_, event) => {
    const { node, heard } = setup()
    node.dispatchEvent(pointer('pointerdown'))
    vi.advanceTimersByTime(300)
    node.dispatchEvent(event())
    vi.advanceTimersByTime(2000)
    expect(heard).toEqual(['grow', 'shrink'])
  })

  test('a finger that trembles does not cancel it', () => {
    const { node, heard } = setup()
    node.dispatchEvent(pointer('pointerdown'))
    node.dispatchEvent(pointer('pointermove', { clientX: 54, clientY: 47 }))
    vi.advanceTimersByTime(600)
    expect(heard).toContain('hold')
  })

  test('does nothing during the quiz, with a right click, or if the page was turned', () => {
    const quiz = setup(false)
    quiz.node.dispatchEvent(pointer('pointerdown'))
    vi.advanceTimersByTime(2000)
    quiz.node.dispatchEvent(click())
    expect(quiz.heard).toEqual(['tap'])
    const right = setup()
    right.node.dispatchEvent(pointer('pointerdown', { button: 2 }))
    vi.advanceTimersByTime(2000)
    expect(right.heard).toEqual([])
    const turned = setup()
    turned.node.dispatchEvent(pointer('pointerdown'))
    vi.advanceTimersByTime(200)
    turned.node.remove()
    vi.advanceTimersByTime(2000)
    expect(turned.heard).not.toContain('hold')
  })

  test('the menu of the phone does not open, but a right click still opens its own', () => {
    const { node } = setup()
    const menu = () => node.dispatchEvent(pointer('contextmenu'))
    expect(menu()).toBe(true)
    node.dispatchEvent(pointer('pointerdown'))
    expect(menu()).toBe(false)
    vi.advanceTimersByTime(600)
    expect(menu()).toBe(false)
  })
})

describe('long press on a page', () => {
  test('gives the box that was held, and leaves no trace on it', () => {
    vi.stubGlobal('fetch', () => new Promise(() => {}))
    const page: Page = { n: 15, ch: 1, sound: true, u: ['ا', 'ب'].map((tx, i) => ({ k: 'cell', tx, g: 0, b: { ar: [[60 - 30 * i, 20, 25, 10]] }, a: [[i, i + 0.5]] })) }
    const from = vi.fn()
    const unit = vi.fn()
    const view = new PageView(page, 15, 'ar', textOf('en'), { unit, units: () => {}, from, canHold: () => true, failed: () => {} })
    document.body.replaceChildren(view.root)
    const box = view.root.querySelector<HTMLElement>('[data-unit="1"]')!
    const before = box.style.cssText
    box.dispatchEvent(pointer('pointerdown'))
    vi.advanceTimersByTime(300)
    expect(box.classList.contains('held')).toBe(true)
    expect(box.style.backgroundSize).toBe('400% 1000%')
    vi.advanceTimersByTime(300)
    box.dispatchEvent(pointer('pointerup'))
    box.dispatchEvent(click())
    expect(from).toHaveBeenCalledExactlyOnceWith(1)
    expect(unit).not.toHaveBeenCalled()
    expect(box.classList.contains('held')).toBe(false)
    expect(box.style.cssText).toBe(before)
    vi.unstubAllGlobals()
  })
})
