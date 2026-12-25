import { h, icon, type IconName } from './dom'
import { findLangs, langName, shownLang, textDirection, textOf, translatedName, type AnyLang, type AppLang } from './i18n'
import { stepper } from './stepper'
import { MAX_TIMES, RATE, readingDirection, SILENCE, type Progress, type Settings } from './store'
import type { Book, Direction } from './types'

const RATE_SHORTCUTS = [0.5, 1, 2] as const
const SILENCE_SHORTCUTS = [0, 0.5, 1] as const

/** side of the screen where a panel opens: the side of its button, following the app language */
export type Side = 'start' | 'end'

/** Removed right away: the "close" event can arrive much later. */
export function closeSheet(dialog: HTMLDialogElement): void {
  dialog.close()
  dialog.remove()
}

export function openSheet(title: string, closeLabel: string, content: HTMLElement, side: Side): HTMLDialogElement {
  const dialog = h('dialog', { class: `sheet ${side}`, 'aria-label': title },
    h('header', {}, h('h2', {}, title), h('button', { class: 'tool', type: 'button', 'aria-label': closeLabel, onclick: () => closeSheet(dialog) }, icon('close'))),
    content,
  )
  dialog.addEventListener('click', (event) => event.target === dialog && closeSheet(dialog))
  dialog.addEventListener('close', () => dialog.remove())
  document.body.append(dialog)
  dialog.showModal()
  return dialog
}

export interface ContentsActions {
  go(page: number): void
  showArabicTitles(arabic: boolean): void
}

/** Table of contents, with titles in Arabic or in the app language. */
export function contentsList(book: Book, settings: Settings, progress: Progress, { go, showArabicTitles }: ContentsActions): HTMLElement {
  const root = h('div', {})
  const draw = (arabic: boolean): void => {
    const titles = chapterList(book, settings, progress, arabic ? 'ar' : shownLang(settings.ui), go)
    if (settings.ui === 'ar') {
      root.replaceChildren(titles)
      return
    }
    const pick = (value: 'ar' | 'app'): void => {
      showArabicTitles(value === 'ar')
      draw(value === 'ar')
      root.querySelector<HTMLElement>('input:checked')?.focus()
    }
    root.replaceChildren(titleSwitch(arabic ? 'ar' : 'app', shownLang(settings.ui), pick), titles)
  }
  draw(settings.arabicTitles)
  return root
}

function titleSwitch(value: 'ar' | 'app', ui: AppLang, pick: (value: 'ar' | 'app') => void): HTMLElement {
  const option = (key: 'ar' | 'app', code: AppLang) =>
    h('label', {},
      h('input', { type: 'radio', name: 'titles', checked: key === value, onchange: () => pick(key) }),
      h('span', {}, h('bdi', { lang: code }, langName(code))),
    )
  return h('div', { class: 'switch', role: 'radiogroup', 'aria-label': `${textOf(ui).contents} : ${langName(ui)} / ${langName('ar')}` }, option('app', ui), option('ar', 'ar'))
}

function chapterList(book: Book, settings: Settings, progress: Progress, titles: AppLang, go: (page: number) => void): HTMLElement {
  const t = textOf(titles)
  const item = (page: number, last: number, number: string, label: string) => {
    const audible = book.pages.filter((p) => p.n >= page && p.n <= last && p.sound)
    const heard = audible.filter((p) => progress.heard.includes(p.n)).length
    const earned = Object.entries(progress.stars).reduce((sum, [n, s]) => (+n >= page && +n <= last ? sum + s : sum), 0)
    const current = settings.page >= page && settings.page <= last
    return h('li', {},
      h('button', { type: 'button', 'aria-current': current ? 'page' : undefined, onclick: () => go(page) },
        h('span', { class: 'num' }, number),
        h('span', { class: 'name' }, label, audible.length ? h('span', { class: 'bar', role: 'img', 'aria-label': `${heard}/${audible.length} ${t.listened}` }, h('i', { style: `width:${(100 * heard) / audible.length}%` })) : null),
        earned ? h('span', { class: 'earned' }, `★ ${earned}`) : null,
        h('span', { class: 'at' }, page ? String(page) : ''),
      ),
    )
  }
  const chapters = book.chapters.map((c, i) => item(c.page, (book.chapters[i + 1]?.page ?? 101) - 1, String(c.n), t.chapters[c.n - 1]))
  return h('ol', { class: 'contents', lang: titles, dir: textDirection(titles) }, item(0, 0, '', t.cover), item(3, 11, '', t.intro), ...chapters)
}

function choice<T extends string | number>(key: string, legend: string, options: readonly { value: T; label: string }[], value: T, pick: (value: T) => void): HTMLElement {
  return h('fieldset', {}, h('legend', {}, legend),
    h('div', { class: 'choices' }, ...options.map((o) =>
      h('label', {}, h('input', { type: 'radio', name: key, checked: o.value === value, onchange: () => pick(o.value) }), h('span', {}, o.label)),
    )),
  )
}

const toggle = (label: string, help: string, value: boolean, set: (value: boolean) => void): HTMLElement =>
  h('label', { class: 'toggle' },
    h('span', {}, label, help ? h('small', {}, help) : null),
    h('input', { type: 'checkbox', role: 'switch', checked: value, onchange: (e: Event) => set((e.target as HTMLInputElement).checked) }),
  )

const section = (title: string, ...fields: HTMLElement[]): HTMLElement =>
  h('section', { 'aria-label': title }, h('h3', {}, title), ...fields)

/** Searchable language list, for both the app and the pages. */
export function languageList<T extends AnyLang>(among: readonly T[], current: T, ui: AppLang, pick: (code: T) => void): HTMLElement {
  const list = h('ul', { class: 'langs' })
  const fill = (query: string): void =>
    list.replaceChildren(...findLangs(query, ui, among).map((code) =>
      h('li', {},
        h('button', { type: 'button', 'aria-current': code === current ? 'true' : undefined, onclick: () => pick(code) },
          h('bdi', { lang: code }, langName(code)),
          code === ui ? null : h('small', {}, translatedName(code, ui)),
        ),
      ),
    ))
  const label = textOf(ui).search
  const search = h('input', { type: 'search', class: 'search', placeholder: label, 'aria-label': label, autocomplete: 'off', oninput: () => fill(search.value) })
  fill('')
  return h('div', {}, search, list)
}

export interface SettingsActions {
  change(patch: Partial<Settings>): void
  chooseAppLang(): void
  choosePageLang(): void
}

const PRIVACY_POLICY = 'https://github.com/Mikadolebg/qaidah-madaniyyah/blob/main/PRIVACY.md'

/** updates: only given by the Android app distributed on GitHub. */
export function settingsForm(settings: Settings, { change, chooseAppLang, choosePageLang }: SettingsActions, updates?: HTMLElement): HTMLElement {
  const t = textOf(settings.ui)
  // same digits everywhere, but the decimal separator of the language
  const number = new Intl.NumberFormat(`${settings.ui}-u-nu-latn`)
  const multiple = (value: number): string => `×${number.format(value)}`
  const mirrored = textDirection(settings.ui) === 'rtl'
  const langButton = (key: string, label: string, code: AnyLang, symbol: IconName, open: () => void): HTMLElement =>
    h('fieldset', {}, h('legend', {}, label),
      h('button', { type: 'button', class: 'open-langs', 'data-key': key, 'aria-label': `${label} : ${langName(code)}`, onclick: open },
        icon(symbol), h('bdi', { lang: code }, langName(code)), icon(mirrored ? 'left' : 'right')),
    )
  // the arrow stays on the side it points to, whatever the writing direction
  const directions: readonly { value: Direction; label: string }[] = [
    { value: 'rtl', label: mirrored ? `${t.rtl} ←` : `← ${t.rtl}` },
    { value: 'ltr', label: mirrored ? `→ ${t.ltr}` : `${t.ltr} →` },
  ]
  return h('div', { class: 'settings' },
    section(t.appSection,
      langButton('ui', t.appLang, settings.ui, 'globe', chooseAppLang),
      langButton('lang', t.edition, settings.lang, 'book', choosePageLang),
      choice<Direction>('direction', t.direction, directions, readingDirection(settings), (direction) => change({ direction })),
    ),
    section(t.playSection,
      stepper({ label: t.speed, less: t.slower, more: t.faster, value: settings.rate, ...RATE, presets: RATE_SHORTCUTS, format: multiple, change: (rate) => change({ rate }) }),
      stepper({ label: t.silence, less: t.shorter, more: t.longer, value: settings.silence, ...SILENCE, presets: SILENCE_SHORTCUTS, format: multiple, change: (silence) => change({ silence }) }),
      stepper({ label: t.times, less: t.less, more: t.more, value: settings.times, min: 1, max: MAX_TIMES, step: 1, format: String, change: (times) => change({ times }) }),
      toggle(t.repeat, t.repeatHelp, settings.echo, (echo) => change({ echo })),
      toggle(t.autoTurn, t.holdHelp, settings.autoTurn, (autoTurn) => change({ autoTurn })),
    ),
    ...(updates ? [section(t.updates, toggle(t.autoUpdate, t.autoUpdateHelp, settings.autoUpdate, (autoUpdate) => change({ autoUpdate })), updates)] : []),
    section(t.privacy,
      h('p', { class: 'privacy' }, t.privacyText, ' ', h('a', { href: PRIVACY_POLICY, target: '_blank', rel: 'noopener' }, t.privacyLink)),
    ),
  )
}
