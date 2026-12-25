import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { APP_LANG_CODES, APP_LANGS, findLangs, langName, loadText, PAGE_LANGS, pageDirection, textDirection, textOf, type Text } from '../src/i18n'

const read = (code: string) => JSON.parse(readFileSync(`src/locales/${code}.json`, 'utf8')) as Text
const english = read('en')
const keys = Object.keys(english).sort()
const flat = (text: Text): string[] => Object.values(text).flat()

/** expected script for each language that does not use the Latin alphabet */
const SCRIPTS: Record<string, RegExp> = {
  ar: /\p{Script=Arabic}/u, ur: /\p{Script=Arabic}/u, fa: /\p{Script=Arabic}/u, ps: /\p{Script=Arabic}/u,
  ru: /\p{Script=Cyrillic}/u, kk: /\p{Script=Cyrillic}/u, ky: /\p{Script=Cyrillic}/u, tg: /\p{Script=Cyrillic}/u,
  bn: /\p{Script=Bengali}/u, hi: /\p{Script=Devanagari}/u, am: /\p{Script=Ethiopic}/u,
  ta: /\p{Script=Tamil}/u, ml: /\p{Script=Malayalam}/u, zh: /\p{Script=Han}/u,
}

describe('app languages', () => {
  test('each listed language has its file, and the other way round', () => {
    const files = readdirSync('src/locales').map((file) => file.replace('.json', ''))
    expect(files.sort()).toEqual(APP_LANGS.map(({ code }) => code as string).sort())
  })

  test.each(APP_LANGS.map(({ code }) => code))('%s: complete, in the right script', (code) => {
    const text = read(code)
    expect(Object.keys(text).sort()).toEqual(keys)
    expect(text.chapters).toHaveLength(13)
    for (const value of flat(text)) {
      expect(value.trim(), code).not.toBe('')
      expect(value).not.toMatch(/[|;]|�/)
      if (SCRIPTS[code]) expect(value, value).toMatch(SCRIPTS[code])
    }
    if (code !== 'en') for (const key of ['repeatHelp', 'soundError', 'bookError', 'noSound', 'quizStart', 'privacyText'] as const) expect(text[key]).not.toBe(english[key])
  })

  test('written right to left only where it should be', () => {
    expect(APP_LANGS.filter(({ code }) => textDirection(code) === 'rtl').map(({ code }) => code)).toEqual(['ar', 'ur', 'fa', 'ps'])
  })

  test('finds a language by its native, translated or English name, without accents', () => {
    expect(findLangs('turkce', 'fr', APP_LANG_CODES)).toEqual(['tr'])
    expect(findLangs('Turc', 'fr', APP_LANG_CODES)).toEqual(['tr'])
    expect(findLangs('Turkish', 'fr', APP_LANG_CODES)).toEqual(['tr'])
    expect(findLangs('اردو', 'en', APP_LANG_CODES)).toEqual(['ur'])
    expect(findLangs("o'zbek", 'fr', APP_LANG_CODES)).toEqual(['uz'])
    expect(findLangs('ozbek', 'fr', APP_LANG_CODES)).toEqual(['uz'])
    expect(findLangs('', 'en', APP_LANG_CODES)).toHaveLength(APP_LANGS.length)
    expect(findLangs('zzz', 'en', APP_LANG_CODES)).toEqual([])
  })

  test('page languages have their own name and search', () => {
    expect(PAGE_LANGS).toHaveLength(19)
    expect(PAGE_LANGS.map(langName).every((name) => name.length > 2 || /\p{Script=Han}/u.test(name))).toBe(true)
    expect(findLangs('peul', 'fr', PAGE_LANGS)).toEqual(['ff'])
    expect(findLangs('turc', 'fr', PAGE_LANGS)).toEqual([])
    expect(PAGE_LANGS.filter((lang) => pageDirection(lang) === 'rtl')).toEqual(['ar', 'ur', 'fa'])
  })

  test('Arabic contents titles are available without loading anything', () => {
    expect(textOf('ar').chapters[2]).toBe('الحروف مع التنوين')
  })

  test('stays in English until the language is loaded', async () => {
    expect(textOf('tr').settings).toBe('Settings')
    await loadText('tr')
    expect(textOf('tr').settings).toBe('Ayarlar')
  })
})

test.each(APP_LANGS.map(({ code }) => code))('%s: update messages keep their placeholders', (code) => {
  const text = read(code)
  for (const key of ['installed', 'available', 'ready'] as const) expect(text[key].split('{version}'), key).toHaveLength(2)
  expect(text.download.split('{size}')).toHaveLength(2)
  for (const value of flat(text)) expect(value.replace(/\{(version|size)\}/g, '')).not.toMatch(/[{}]/)
})
