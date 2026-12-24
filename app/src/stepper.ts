import { h, icon } from './dom'

export interface StepperOptions {
  readonly label: string
  readonly less: string
  readonly more: string
  readonly value: number
  readonly min: number
  readonly max: number
  readonly step: number
  readonly format: (value: number) => string
  /** optional shortcuts, shown next to the arrows */
  readonly presets?: readonly number[]
  readonly change: (value: number) => void
}

const HOLD_DELAY_MS = 420
const HOLD_EVERY_MS = 90

/** Brings a number within the limits, on the nearest step. */
export function snap(value: number, min: number, max: number, step: number): number {
  return Math.min(max, Math.max(min, Math.round(value / step) * step))
}

/** Reads "×1,25", "1.25" or "١٫٢٥"; NaN if nothing is readable. */
export function parseNumber(text: string): number {
  const latin = text.replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x660)).replace(/[,٫]/g, '.')
  return Number.parseFloat(latin.replace(/[^\d.]/g, ''))
}

/** Left arrow, editable number, right arrow. Holding an arrow keeps counting. */
export function stepper(options: StepperOptions): HTMLElement {
  const { label, min, max, step, format } = options
  let value = snap(options.value, min, max, step)

  const input = h('input', {
    type: 'text', inputmode: step < 1 ? 'decimal' : 'numeric', autocomplete: 'off', role: 'spinbutton',
    'aria-label': label, 'aria-valuemin': min, 'aria-valuemax': max,
    onfocus: () => input.select(),
    oninput: () => {
      const typed = parseNumber(input.value)
      if (typed === snap(typed, min, max, step)) set(typed, false)
    },
    // empty input, out of range or between two steps: show a valid number
    onchange: () => {
      const typed = parseNumber(input.value)
      set(Number.isFinite(typed) ? typed : value)
    },
    onkeydown: (event: KeyboardEvent) => {
      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
      event.preventDefault()
      set(value + (event.key === 'ArrowUp' ? step : -step))
    },
  })

  const set = (next: number, rewrite = true): void => {
    const wanted = snap(next, min, max, step)
    const changed = wanted !== value
    value = wanted
    show(rewrite)
    if (changed) options.change(value)
  }

  const show = (rewrite: boolean): void => {
    if (rewrite) input.value = format(value)
    input.setAttribute('aria-valuenow', String(value))
    input.setAttribute('aria-valuetext', format(value))
    const focused = document.activeElement
    less.disabled = value <= min
    more.disabled = value >= max
    // a disabled button loses focus: pass it to the other arrow
    if (focused === less && less.disabled) more.focus()
    if (focused === more && more.disabled) less.focus()
    for (const [preset, button] of shortcuts) button.setAttribute('aria-pressed', String(preset === value))
  }

  const arrow = (name: 'left' | 'right', text: string, by: number): HTMLButtonElement => {
    let timer = 0
    let held = false
    const release = () => window.clearTimeout(timer)
    const repeat = () => {
      held = true
      set(value + by)
      if (value > min && value < max) timer = window.setTimeout(repeat, HOLD_EVERY_MS)
    }
    return h('button', {
      type: 'button', 'aria-label': text, title: text,
      onpointerdown: (event: PointerEvent) => {
        if (event.button !== 0) return
        release() // a second finger must not leave the first repeat running
        held = false
        timer = window.setTimeout(repeat, HOLD_DELAY_MS)
        window.addEventListener('pointerup', release, { once: true })
        window.addEventListener('pointercancel', release, { once: true })
      },
      onpointerleave: release,
      oncontextmenu: (event: Event) => event.preventDefault(),
      onclick: (event: MouseEvent) => {
        release()
        // detail = 0: keyboard or screen reader, never the end of a long press
        if (!held || event.detail === 0) set(value + by)
        held = false
      },
    }, icon(name))
  }

  const less = arrow('left', options.less, -step)
  const more = arrow('right', options.more, step)
  const shortcuts = (options.presets ?? []).map((preset) =>
    [preset, h('button', { type: 'button', onclick: () => set(preset) }, format(preset))] as const,
  )
  show(true)
  return h('fieldset', {}, h('legend', {}, label),
    h('div', { class: 'stepper-row' },
      h('div', { class: 'stepper', dir: 'ltr' }, less, input, more),
      shortcuts.length ? h('div', { class: 'presets', dir: 'ltr' }, ...shortcuts.map(([, button]) => button)) : null,
    ),
  )
}
