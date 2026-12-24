import { APP_LANG_CODES, PAGE_LANGS, pageDirection, type AppLang } from './i18n'
import { snap } from './stepper'
import type { Direction, Lang } from './types'

export interface Settings {
  /** langue des boutons et des menus */
  readonly ui: AppLang
  /** édition du livre affichée */
  readonly lang: Lang
  /** sens dans lequel on tourne les pages ; absent = celui de la langue des pages */
  readonly direction?: Direction
  /** titres du sommaire en arabe, même si l'application est dans une autre langue */
  readonly arabicTitles: boolean
  readonly rate: number
  readonly times: number
  readonly echo: boolean
  readonly autoTurn: boolean
  /** application Android de GitHub : cherche les nouvelles versions au lancement */
  readonly autoUpdate: boolean
  readonly page: number
}

export interface Progress {
  readonly heard: readonly number[]
  readonly stars: Readonly<Record<string, number>>
}

const DIRECTIONS: readonly Direction[] = ['rtl', 'ltr']
export const LAST_PAGE = 100
export const MAX_TIMES = 99
/** sous ×0,5 les navigateurs coupent ou déforment la voix */
export const RATE = { min: 0.5, max: 3, step: 0.25 } as const

/** Réglages du tout premier lancement : application en anglais, livre arabe. */
export const DEFAULTS: Settings = {
  ui: 'en',
  lang: 'ar',
  arabicTitles: false,
  rate: 1,
  times: 1,
  echo: false,
  autoTurn: false,
  autoUpdate: true,
  page: 0,
}

/** Tant que l'utilisateur n'a rien choisi, le sens suit la langue des pages. */
export const readingDirection = (settings: Settings): Direction =>
  settings.direction ?? pageDirection(settings.lang)

const oneOf = <T>(allowed: readonly T[], value: unknown): T | undefined => allowed.find((item) => item === value)

const within = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && value >= min && value <= max

/** Le contenu enregistré peut venir d'une ancienne version : chaque champ est contrôlé. */
export function readSettings(raw: string | null): Settings {
  if (!raw) return DEFAULTS
  try {
    const saved = JSON.parse(raw) as Partial<Settings>
    return {
      // avant la séparation des deux langues, « lang » servait aussi pour l'interface
      ui: oneOf(APP_LANG_CODES, saved.ui) ?? oneOf(APP_LANG_CODES, saved.lang) ?? DEFAULTS.ui,
      lang: oneOf(PAGE_LANGS, saved.lang) ?? DEFAULTS.lang,
      direction: oneOf(DIRECTIONS, saved.direction),
      arabicTitles: saved.arabicTitles === true,
      rate: within(saved.rate, RATE.min, RATE.max) ? snap(saved.rate, RATE.min, RATE.max, RATE.step) : DEFAULTS.rate,
      times: within(saved.times, 1, MAX_TIMES) && Number.isInteger(saved.times) ? saved.times : DEFAULTS.times,
      echo: saved.echo === true,
      autoTurn: saved.autoTurn === true,
      autoUpdate: saved.autoUpdate !== false,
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
const OFFERED = 'qaidah.updateOffered'
const DAY_MS = 24 * 60 * 60 * 1000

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

/** Une mise à jour n'est proposée au lancement qu'une fois par jour. */
export const postponeUpdate = (now = Date.now()): void => write(OFFERED, now)
export const updatePostponed = (now = Date.now()): boolean => Math.abs(now - Number(read(OFFERED) ?? 0)) < DAY_MS

export const withHeard = (progress: Progress, page: number): Progress =>
  progress.heard.includes(page) ? progress : { ...progress, heard: [...progress.heard, page] }

export const withStars = (progress: Progress, page: number, stars: number): Progress => ({
  ...progress,
  stars: { ...progress.stars, [page]: Math.max(stars, progress.stars[page] ?? 0) },
})
