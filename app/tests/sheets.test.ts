import { existsSync } from 'node:fs'
import { beforeAll, describe, expect, test, vi } from 'vitest'
import { contentsList, openSheet, settingsForm } from '../src/sheets'
import { DEFAULTS } from '../src/store'
import type { Book } from '../src/types'
import { drawUpdatePanel, updatePanel } from '../src/updatepanel'
import type { Updates, UpdateState } from '../src/updates'

const book: Book = { pages: [{ n: 13, ch: 1, sound: true, u: [] }], chapters: [{ n: 1, page: 13 }, { n: 2, page: 21 }] }

describe('contents', () => {
  const build = (settings: Partial<typeof DEFAULTS>) => {
    const chosen: boolean[] = []
    const opened: number[] = []
    const root = contentsList(book, { ...DEFAULTS, ...settings }, { heard: [], stars: {} }, { go: (page) => opened.push(page), showArabicTitles: (arabic) => chosen.push(arabic) })
    document.body.replaceChildren(root)
    const titles = () => [...root.querySelectorAll('.name')].map((name) => name.textContent)
    return { root, titles, chosen, opened }
  }

  test('switches titles to Arabic and back without changing the app language', () => {
    const { root, titles, chosen } = build({ ui: 'en' })
    expect(titles()).toContain('The Alphabet')
    root.querySelectorAll<HTMLInputElement>('.switch input')[1].click()
    expect(titles()).toContain('الحروف الهجائية')
    expect(root.querySelector('ol')?.dir).toBe('rtl')
    root.querySelectorAll<HTMLInputElement>('.switch input')[0].click()
    expect(titles()).toContain('The Alphabet')
    expect(chosen).toEqual([true, false])
  })

  test('remembers the choice and opens the right page', () => {
    const { root, titles, opened } = build({ ui: 'en', arabicTitles: true })
    expect(titles()).toContain('الحروف الهجائية')
    root.querySelectorAll<HTMLButtonElement>('ol button')[2].click()
    expect(opened).toEqual([13])
  })

  test('has no switch when the app is already in Arabic', () => {
    expect(build({ ui: 'ar' }).root.querySelector('.switch')).toBeNull()
  })
})

describe('panel sides', () => {
  beforeAll(() => {
    // jsdom does not open <dialog> elements
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true }
  })

  test('each panel opens on the side of its button', () => {
    const contents = openSheet('Contents', 'Close', document.createElement('div'), 'start')
    const settings = openSheet('Settings', 'Close', document.createElement('div'), 'end')
    expect(contents.className).toBe('sheet start')
    expect(settings.className).toBe('sheet end')
  })
})

describe('silences', () => {
  test('a shortcut removes them, everywhere in the app', () => {
    const change = vi.fn()
    const form = settingsForm(DEFAULTS, { change, chooseAppLang: () => {}, choosePageLang: () => {} })
    const field = [...form.querySelectorAll('fieldset')].find((item) => item.querySelector('legend')?.textContent === 'Pauses between sounds')!
    expect(field.querySelector('input')?.value).toBe('×1')
    ;[...field.querySelectorAll('button')].find((button) => button.textContent === '×0')!.click()
    expect(change).toHaveBeenCalledExactlyOnceWith({ silence: 0 })
    expect(field.querySelector('input')?.value).toBe('×0')
  })
})

describe('updates in settings', () => {
  const actions = { change: () => {}, chooseAppLang: () => {}, choosePageLang: () => {} }
  const release = { version: '1.0.1', size: 141_000_000, sha256: 'a'.repeat(64), download: 141_000_000 }
  const fake = (state: UpdateState) => ({ state, installed: '1.0.0', check: vi.fn(async () => {}), download: vi.fn(async () => {}), install: vi.fn(async () => {}) })
  const panelOf = (updates: ReturnType<typeof fake>) => updatePanel(updates as unknown as Updates, 'en')

  test('the section only exists in the app that can update itself', () => {
    expect(settingsForm(DEFAULTS, actions).querySelectorAll('section')).toHaveLength(3)
    expect(settingsForm(DEFAULTS, actions, panelOf(fake({ step: 'idle' }))).querySelectorAll('section')).toHaveLength(4)
  })

  test('always says what happens to personal data, as Google Play requires', () => {
    const link = settingsForm(DEFAULTS, actions).querySelector<HTMLAnchorElement>('.privacy a')
    expect(link?.textContent).toBe('Privacy policy')
    expect(link?.href).toMatch(/\/PRIVACY\.md$/)
    expect(existsSync('../PRIVACY.md')).toBe(true)
  })

  test('the button always offers the next step', () => {
    const cases = [
      [{ step: 'idle' }, 'Check for updates', 'check'],
      [{ step: 'current' }, 'Check for updates', 'check'],
      [{ step: 'error', release }, 'Check for updates', 'check'],
      [{ step: 'available', release }, 'Download (141 MB)', 'download'],
      [{ step: 'ready', release }, 'Install', 'install'],
      [{ step: 'forbidden', release }, 'Install', 'install'],
    ] as const
    for (const [state, label, action] of cases) {
      const updates = fake(state)
      const button = panelOf(updates).querySelector('button')!
      expect(button.textContent).toBe(label)
      button.click()
      expect(updates[action]).toHaveBeenCalledTimes(1)
    }
  })

  test('progress moves the bar without rewriting the message', () => {
    const panel = panelOf(fake({ step: 'downloading', release, percent: 3 }))
    const told = panel.querySelector('.told')
    drawUpdatePanel(panel, fake({ step: 'downloading', release, percent: 60 }) as unknown as Updates, 'en')
    expect(panel.querySelector('progress')?.value).toBe(60)
    expect(panel.querySelector('.told')).toBe(told)
  })
})
