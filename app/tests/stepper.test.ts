import { beforeEach, describe, expect, test, vi } from 'vitest'
import { parseNumber, stepper } from '../src/stepper'

describe('reading counter', () => {
  let values: number[]
  let less: HTMLButtonElement
  let more: HTMLButtonElement
  let input: HTMLInputElement

  const build = (value: number, max = 99, step = 1, presets: number[] = []) => {
    values = []
    const root = stepper({ label: 'Lectures', less: '-', more: '+', value, min: step, max, step, presets, format: (v) => `×${v}`, change: (v) => values.push(v) })
    document.body.replaceChildren(root)
    ;[less, more] = root.querySelectorAll('button')
    input = root.querySelector('input')!
  }

  beforeEach(() => vi.useFakeTimers())

  test('the arrows add and remove a reading', () => {
    build(2)
    more.click()
    more.click()
    less.click()
    expect(values).toEqual([3, 4, 3])
    expect(input.value).toBe('×3')
  })

  test('stops at the limits', () => {
    build(1, 2)
    expect(less.disabled).toBe(true)
    more.click()
    expect(more.disabled).toBe(true)
    expect(less.disabled).toBe(false)
    expect(values).toEqual([2])
  })

  test('accepts a typed number and fixes an impossible one', () => {
    build(1)
    input.value = '12'
    input.dispatchEvent(new Event('input'))
    expect(values).toEqual([12])
    input.value = ''
    input.dispatchEvent(new Event('input'))
    input.dispatchEvent(new Event('change'))
    expect(input.value).toBe('×12')
    input.value = '500'
    input.dispatchEvent(new Event('input'))
    input.dispatchEvent(new Event('change'))
    expect(input.value).toBe('×99')
    expect(values).toEqual([12, 99])
  })

  test('holding an arrow keeps counting, and the release does not count', () => {
    build(1)
    more.dispatchEvent(new MouseEvent('pointerdown', { button: 0 }))
    vi.advanceTimersByTime(420 + 90 * 3)
    window.dispatchEvent(new Event('pointerup'))
    more.dispatchEvent(new MouseEvent('click', { detail: 1 }))
    vi.advanceTimersByTime(2000)
    expect(values).toEqual([2, 3, 4, 5])
  })

  test('two fingers on the same arrow do not keep it running', () => {
    build(1)
    more.dispatchEvent(new MouseEvent('pointerdown', { button: 0 }))
    vi.advanceTimersByTime(100)
    more.dispatchEvent(new MouseEvent('pointerdown', { button: 0 }))
    window.dispatchEvent(new Event('pointerup'))
    vi.advanceTimersByTime(3000)
    expect(values).toEqual([])
  })

  test('with a keyboard, focus moves to the other arrow at the limit', () => {
    build(1, 2)
    more.focus()
    more.click()
    expect(document.activeElement).toBe(less)
  })

  test('moves by quarters and rounds a speed typed between two steps', () => {
    build(1, 3, 0.25)
    more.click()
    expect(values).toEqual([1.25])
    input.value = '1,8'
    input.dispatchEvent(new Event('input'))
    input.dispatchEvent(new Event('change'))
    expect(input.value).toBe('×1.75')
    expect(values.at(-1)).toBe(1.75)
  })

  test('a shortcut picks the value and lights up', () => {
    build(1, 3, 0.25, [0.5, 1, 2])
    const [half, one, two] = document.querySelectorAll<HTMLButtonElement>('.presets button')
    expect(one.getAttribute('aria-pressed')).toBe('true')
    two.click()
    expect(values).toEqual([2])
    expect([half, one, two].map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'false', 'true'])
    more.click()
    expect(two.getAttribute('aria-pressed')).toBe('false')
  })

  test('reads commas and Arabic digits', () => {
    expect(['×1,25', '1.5', '٢٫٥', '١٢'].map(parseNumber)).toEqual([1.25, 1.5, 2.5, 12])
    expect(parseNumber('abc')).toBeNaN()
  })
})
