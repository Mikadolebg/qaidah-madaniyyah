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
  /** raccourcis facultatifs, affichés à côté des flèches */
  readonly presets?: readonly number[]
  readonly change: (value: number) => void
}

const HOLD_DELAY_MS = 420
const HOLD_EVERY_MS = 90

/** Ramène un nombre dans les limites, sur le cran le plus proche. */
export function snap(value: number, min: number, max: number, step: number): number {
  return Math.min(max, Math.max(min, Math.round(value / step) * step))
}

/** Lit « ×1,25 », « 1.25 » ou « ١٫٢٥ » ; NaN si rien de lisible. */
export function parseNumber(text: string): number {
  const latin = text.replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x660)).replace(/[,٫]/g, '.')
  return Number.parseFloat(latin.replace(/[^\d.]/g, ''))
}

/** Flèche gauche, nombre modifiable, flèche droite. Garder une flèche appuyée fait défiler les nombres. */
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
    // saisie vide, hors limites ou entre deux crans : on affiche un nombre valable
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
    // un bouton désactivé perd le focus : on le passe à l'autre flèche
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
        release() // un second doigt ne doit pas laisser tourner le premier défilement
        held = false
        timer = window.setTimeout(repeat, HOLD_DELAY_MS)
        window.addEventListener('pointerup', release, { once: true })
        window.addEventListener('pointercancel', release, { once: true })
      },
      onpointerleave: release,
      oncontextmenu: (event: Event) => event.preventDefault(),
      onclick: (event: MouseEvent) => {
        release()
        // detail = 0 : clavier ou lecteur d'écran, jamais la fin d'un appui long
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
