import { h, icon } from './dom'
import { LANG_NAMES, READER_NAMES, TEXTS } from './i18n'
import { stepper } from './stepper'
import { MAX_TIMES, RATE, readingDirection, type Progress, type Settings } from './store'
import type { Book, Direction, Lang, Reader } from './types'

const RATE_SHORTCUTS = [0.5, 1, 2] as const
const LANGS = ['ar', 'en', 'fr'] as const

export function openSheet(title: string, closeLabel: string, content: HTMLElement): HTMLDialogElement {
  const dialog = h('dialog', { class: 'sheet', 'aria-label': title },
    h('header', {}, h('h2', {}, title), h('button', { class: 'tool', type: 'button', 'aria-label': closeLabel, onclick: () => dialog.close() }, icon('close'))),
    content,
  )
  dialog.addEventListener('click', (event) => event.target === dialog && dialog.close())
  dialog.addEventListener('close', () => dialog.remove())
  document.body.append(dialog)
  dialog.showModal()
  return dialog
}

export function contentsList(book: Book, settings: Settings, progress: Progress, go: (page: number) => void): HTMLElement {
  const t = TEXTS[settings.ui]
  const item = (page: number, last: number, number: string, label: string) => {
    const audible = book.pages.filter((p) => p.n >= page && p.n <= last && p.readers.length)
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
  const chapters = book.chapters.map((c, i) => item(c.page, (book.chapters[i + 1]?.page ?? 101) - 1, String(c.n), c.t[settings.ui]))
  return h('ol', { class: 'contents' }, item(0, 0, '', t.cover), item(3, 11, '', t.intro), ...chapters)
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

export function settingsForm(settings: Settings, change: (patch: Partial<Settings>) => void): HTMLElement {
  const t = TEXTS[settings.ui]
  const names = READER_NAMES[settings.ui]
  // chiffres latins partout, virgule en français
  const rate = new Intl.NumberFormat(settings.ui === 'ar' ? 'ar-u-nu-latn' : settings.ui)
  const languages = LANGS.map((value) => ({ value, label: LANG_NAMES[value] }))
  return h('div', { class: 'settings' },
    section(t.appSection,
      choice<Lang>('ui', t.appLang, languages, settings.ui, (ui) => change({ ui })),
      choice<Lang>('lang', t.edition, languages, settings.lang, (lang) => change({ lang })),
      choice<Direction>('direction', t.direction, [{ value: 'rtl', label: t.rtl }, { value: 'ltr', label: t.ltr }], readingDirection(settings), (direction) => change({ direction })),
    ),
    section(t.playSection,
      choice<Reader>('reader', t.reader, [{ value: 'abdullah', label: `${names.abdullah} (${t.adult})` }, { value: 'ibraheem', label: `${names.ibraheem} (${t.child})` }], settings.reader, (reader) => change({ reader })),
      stepper({ label: t.speed, less: t.slower, more: t.faster, value: settings.rate, ...RATE, presets: RATE_SHORTCUTS, format: (value) => `×${rate.format(value)}`, change: (value) => change({ rate: value }) }),
      stepper({ label: t.times, less: t.less, more: t.more, value: settings.times, min: 1, max: MAX_TIMES, step: 1, format: String, change: (times) => change({ times }) }),
      toggle(t.repeat, t.repeatHelp, settings.echo, (echo) => change({ echo })),
      toggle(t.autoTurn, '', settings.autoTurn, (autoTurn) => change({ autoTurn })),
    ),
  )
}
