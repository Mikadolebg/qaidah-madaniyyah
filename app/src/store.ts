import { snap } from './stepper'
import type { Direction, Lang, Reader } from './types'

export interface Settings {
  /** langue des boutons et des menus */
  readonly ui: Lang
  /** édition du livre affichée */
  readonly lang: Lang
  /** sens dans lequel on tourne les pages ; absent = celui de la langue des pages */
  readonly direction?: Direction
  readonly reader: Reader
  readonly rate: number
  readonly times: number
  readonly echo: boolean
  readonly autoTurn: boolean
  readonly page: number
}

export interface Progress {
  readonly heard: readonly number[]
  readonly stars: Readonly<Record<string, number>>
}

const LANGS: readonly Lang[] = ['ar', 'en', 'fr']
const DIRECTIONS: readonly Direction[] = ['rtl', 'ltr']
export const LAST_PAGE = 100
export const MAX_TIMES = 99
/** sous ×0,5 les navigateurs coupent ou déforment la voix */
export const RATE = { min: 0.5, max: 3, step: 0.25 } as const

/** Réglages du tout premier lancement : application en anglais, livre arabe, récitateur adulte. */
export const DEFAULTS: Settings = {
  ui: 'en',
  lang: 'ar',
  reader: 'abdullah',
  rate: 1,
  times: 1,
  echo: false,
  autoTurn: false,
  page: 0,
}

/** Tant que l'utilisateur n'a rien choisi, le sens suit la langue des pages. */
export const readingDirection = (settings: Settings): Direction =>
  settings.direction ?? (settings.lang === 'ar' ? 'rtl' : 'ltr')

const oneOf = <T>(allowed: readonly T[], value: unknown): T | undefined => allowed.find((item) => item === value)

const within = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && value >= min && value <= max

/** Le contenu enregistré peut venir d'une ancienne version : chaque champ est contrôlé. */
export function readSettings(raw: string | null): Settings {
  if (!raw) return DEFAULTS
  try {
    const saved = JSON.parse(raw) as Partial<Settings>
    const lang = oneOf(LANGS, saved.lang)
    return {
      // avant la séparation des deux langues, « lang » servait aussi pour l'interface
      ui: oneOf(LANGS, saved.ui) ?? lang ?? DEFAULTS.ui,
      lang: lang ?? DEFAULTS.lang,
      direction: oneOf(DIRECTIONS, saved.direction),
      reader: saved.reader === 'ibraheem' ? 'ibraheem' : 'abdullah',
      rate: within(saved.rate, RATE.min, RATE.max) ? snap(saved.rate, RATE.min, RATE.max, RATE.step) : DEFAULTS.rate,
      times: within(saved.times, 1, MAX_TIMES) && Number.isInteger(saved.times) ? saved.times : DEFAULTS.times,
      echo: saved.echo === true,
      autoTurn: saved.autoTurn === true,
      page: within(saved.page, 0, LAST_PAGE) && Number.isInteger(saved.page) ? saved.page : DEFAULTS.page,
    }
  } catch {
    return DEFAULTS
  }
}

export function readProgress(raw: string | null): Progress {
  try {
    const saved = JSON.parse(raw ?? '{}') as Partial<Progress>
    return {
      heard: Array.isArray(saved.heard) ? saved.heard.filter(Number.isInteger) : [],
      stars: saved.stars && typeof saved.stars === 'object' ? saved.stars : {},
    }
  } catch {
    return { heard: [], stars: {} }
  }
}

const SETTINGS = 'qaidah.settings'
const PROGRESS = 'qaidah.progress'

function read(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null // navigation privée : l'app marche, sans mémoire
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch (error) {
    console.warn('Préférences non enregistrées', error)
  }
}

export const loadSettings = (): Settings => readSettings(read(SETTINGS))
export const saveSettings = (value: Settings): void => write(SETTINGS, value)
export const loadProgress = (): Progress => readProgress(read(PROGRESS))
export const saveProgress = (value: Progress): void => write(PROGRESS, value)

export const withHeard = (progress: Progress, page: number): Progress =>
  progress.heard.includes(page) ? progress : { ...progress, heard: [...progress.heard, page] }

export const withStars = (progress: Progress, page: number, stars: number): Progress => ({
  ...progress,
  stars: { ...progress.stars, [page]: Math.max(stars, progress.stars[page] ?? 0) },
})
