import ar from './locales/ar.json'
import en from './locales/en.json'
import type { Direction, Lang } from './types'

export type Text = typeof en

/**
 * App languages, independent from the page languages.
 * To add one: a line here and a file in locales/.
 */
export const APP_LANGS = [
  { code: 'ar', name: 'العربية' },
  { code: 'en', name: 'English' },
  { code: 'fr', name: 'Français' },
  { code: 'tr', name: 'Türkçe' },
  { code: 'ur', name: 'اردو' },
  { code: 'ru', name: 'Русский' },
  { code: 'id', name: 'Bahasa Indonesia' },
  { code: 'ms', name: 'Bahasa Melayu' },
  { code: 'bn', name: 'বাংলা' },
  { code: 'hi', name: 'हिन्दी' },
  { code: 'fa', name: 'فارسی' },
  { code: 'ps', name: 'پښتو' },
  { code: 'ha', name: 'Hausa' },
  { code: 'sw', name: 'Kiswahili' },
  { code: 'so', name: 'Soomaali' },
  { code: 'am', name: 'አማርኛ' },
  { code: 'uz', name: 'O‘zbekcha' },
  { code: 'kk', name: 'Қазақша' },
  { code: 'ky', name: 'Кыргызча' },
  { code: 'tg', name: 'Тоҷикӣ' },
  { code: 'az', name: 'Azərbaycanca' },
  { code: 'ku', name: 'Kurdî' },
  { code: 'sq', name: 'Shqip' },
  { code: 'bs', name: 'Bosanski' },
  { code: 'es', name: 'Español' },
  { code: 'de', name: 'Deutsch' },
  { code: 'it', name: 'Italiano' },
  { code: 'pt', name: 'Português' },
  { code: 'nl', name: 'Nederlands' },
  { code: 'zh', name: '中文' },
  { code: 'ta', name: 'தமிழ்' },
  { code: 'ml', name: 'മലയാളം' },
] as const

export type AppLang = (typeof APP_LANGS)[number]['code']

/** Editions of the book, in list order. */
export const PAGE_LANGS: readonly Lang[] = ['ar', 'en', 'fr', 'ur', 'id', 'ms', 'bn', 'hi', 'fa', 'ru', 'es', 'it', 'pt', 'sq', 'ha', 'sw', 'ff', 'ml', 'zh']

export type AnyLang = AppLang | Lang

const RTL_PAGES: readonly Lang[] = ['ar', 'ur', 'fa']

export const pageDirection = (lang: Lang): Direction => (RTL_PAGES.includes(lang) ? 'rtl' : 'ltr')

export const APP_LANG_CODES: readonly AppLang[] = APP_LANGS.map(({ code }) => code)

const RTL: readonly AppLang[] = ['ar', 'ur', 'fa', 'ps']
const files = import.meta.glob<Text>(['./locales/*.json', '!./locales/en.json', '!./locales/ar.json'], { import: 'default' })
// Arabic is always loaded: the contents can show Arabic titles in every language
const loaded = new Map<AppLang, Text>([['en', en], ['ar', ar]])

/** Name of a language in that language. Fula only exists as an edition of the book. */
export const langName = (code: AnyLang): string =>
  code === 'ff' ? 'Fulfulde' : (APP_LANGS.find((lang) => lang.code === code)?.name ?? code)

export const textDirection = (code: AppLang): Direction => (RTL.includes(code) ? 'rtl' : 'ltr')

/** Each language is loaded when it is chosen. */
export async function loadText(code: AppLang): Promise<void> {
  if (loaded.has(code)) return
  const load = files[`./locales/${code}.json`]
  if (!load) throw new Error(`Missing translation: ${code}`)
  loaded.set(code, await load())
}

/** Language actually shown: English until the requested one is loaded. */
export const shownLang = (code: AppLang): AppLang => (loaded.has(code) ? code : 'en')

/** English until the requested language is loaded. */
export const textOf = (code: AppLang): Text => loaded.get(code) ?? en

/** Name of a language in the app language: "Turkish", "turc"… */
export function translatedName(code: AnyLang, inLang: AppLang): string {
  try {
    return new Intl.DisplayNames([inLang, 'en'], { type: 'language' }).of(code) ?? code
  } catch {
    return langName(code)
  }
}

const plain = (text: string): string => text.normalize('NFD').replace(/[\p{M}'’‘ʻʼ]/gu, '').toLowerCase()

/** Searches the native name, the translated name, the English name and the code. */
export function findLangs<T extends AnyLang>(query: string, inLang: AppLang, among: readonly T[]): readonly T[] {
  const wanted = plain(query.trim())
  return among.filter((code) =>
    [langName(code), translatedName(code, inLang), translatedName(code, 'en'), code].some((text) => plain(text).includes(wanted)),
  )
}
