import { beforeAll, describe, expect, test, vi } from 'vitest'
import { contentsList, openSheet, settingsForm } from '../src/sheets'
import { DEFAULTS } from '../src/store'
import type { Book } from '../src/types'
import { drawUpdatePanel, updatePanel } from '../src/updatepanel'
import type { Updates, UpdateState } from '../src/updates'

const book: Book = { pages: [{ n: 13, ch: 1, sound: true, u: [] }], chapters: [{ n: 1, page: 13 }, { n: 2, page: 21 }] }

describe('sommaire', () => {
  const build = (settings: Partial<typeof DEFAULTS>) => {
    const chosen: boolean[] = []
    const opened: number[] = []
    const root = contentsList(book, { ...DEFAULTS, ...settings }, { heard: [], stars: {} }, { go: (page) => opened.push(page), showArabicTitles: (arabic) => chosen.push(arabic) })
    document.body.replaceChildren(root)
    const titles = () => [...root.querySelectorAll('.name')].map((name) => name.textContent)
    return { root, titles, chosen, opened }
  }

  test('passe les titres en arabe et revient, sans changer la langue de l’application', () => {
    const { root, titles, chosen } = build({ ui: 'en' })
    expect(titles()).toContain('The Alphabet')
    root.querySelectorAll<HTMLInputElement>('.switch input')[1].click()
    expect(titles()).toContain('الحروف الهجائية')
    expect(root.querySelector('ol')?.dir).toBe('rtl')
    root.querySelectorAll<HTMLInputElement>('.switch input')[0].click()
    expect(titles()).toContain('The Alphabet')
    expect(chosen).toEqual([true, false])
  })

  test('se souvient du choix et ouvre la bonne page', () => {
    const { root, titles, opened } = build({ ui: 'en', arabicTitles: true })
    expect(titles()).toContain('الحروف الهجائية')
    root.querySelectorAll<HTMLButtonElement>('ol button')[2].click()
    expect(opened).toEqual([13])
  })

  test('n’a pas de sélecteur quand l’application est déjà en arabe', () => {
    expect(build({ ui: 'ar' }).root.querySelector('.switch')).toBeNull()
  })
})

describe('côté des panneaux', () => {
  beforeAll(() => {
    // jsdom n'ouvre pas les <dialog>
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true }
  })

  test('chaque panneau s’ouvre du côté de son bouton', () => {
    const contents = openSheet('Sommaire', 'Fermer', document.createElement('div'), 'start')
    const settings = openSheet('Réglages', 'Fermer', document.createElement('div'), 'end')
    expect(contents.className).toBe('sheet start')
    expect(settings.className).toBe('sheet end')
  })
})

describe('mises à jour dans les réglages', () => {
  const actions = { change: () => {}, chooseAppLang: () => {}, choosePageLang: () => {} }
  const release = { version: '1.0.1', size: 141_000_000, sha256: 'a'.repeat(64) }
  const fake = (state: UpdateState) => ({ state, installed: '1.0.0', check: vi.fn(async () => {}), download: vi.fn(async () => {}), install: vi.fn(async () => {}) })
  const panelOf = (updates: ReturnType<typeof fake>) => updatePanel(updates as unknown as Updates, 'en')

  test('la section n’existe que dans l’application qui sait se mettre à jour', () => {
    expect(settingsForm(DEFAULTS, actions).querySelectorAll('section')).toHaveLength(2)
    expect(settingsForm(DEFAULTS, actions, panelOf(fake({ step: 'idle' }))).querySelectorAll('section')).toHaveLength(3)
  })

  test('le bouton propose toujours l’étape suivante', () => {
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

  test('l’avancement fait bouger la barre sans réécrire le message', () => {
    const panel = panelOf(fake({ step: 'downloading', release, percent: 3 }))
    const told = panel.querySelector('.told')
    drawUpdatePanel(panel, fake({ step: 'downloading', release, percent: 60 }) as unknown as Updates, 'en')
    expect(panel.querySelector('progress')?.value).toBe(60)
    expect(panel.querySelector('.told')).toBe(told)
  })
})
