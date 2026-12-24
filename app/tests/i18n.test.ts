import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { APP_LANG_CODES, APP_LANGS, findLangs, langName, loadText, PAGE_LANGS, pageDirection, textDirection, textOf, type Text } from '../src/i18n'

const read = (code: string) => JSON.parse(readFileSync(`src/locales/${code}.json`, 'utf8')) as Text
const english = read('en')
const keys = Object.keys(english).sort()
const flat = (text: Text): string[] => Object.values(text).flat()

/** écriture attendue pour chaque langue qui n'utilise pas l'alphabet latin */
const SCRIPTS: Record<string, RegExp> = {
  ar: /\p{Script=Arabic}/u, ur: /\p{Script=Arabic}/u, fa: /\p{Script=Arabic}/u, ps: /\p{Script=Arabic}/u,
  ru: /\p{Script=Cyrillic}/u, kk: /\p{Script=Cyrillic}/u, ky: /\p{Script=Cyrillic}/u, tg: /\p{Script=Cyrillic}/u,
  bn: /\p{Script=Bengali}/u, hi: /\p{Script=Devanagari}/u, am: /\p{Script=Ethiopic}/u,
  ta: /\p{Script=Tamil}/u, ml: /\p{Script=Malayalam}/u, zh: /\p{Script=Han}/u,
}

describe('langues de l’application', () => {
  test('chaque langue proposée a son fichier, et inversement', () => {
    const files = readdirSync('src/locales').map((file) => file.replace('.json', ''))
    expect(files.sort()).toEqual(APP_LANGS.map(({ code }) => code as string).sort())
  })

  test.each(APP_LANGS.map(({ code }) => code))('%s : complète, dans la bonne écriture', (code) => {
    const text = read(code)
    expect(Object.keys(text).sort()).toEqual(keys)
    expect(text.chapters).toHaveLength(13)
    for (const value of flat(text)) {
      expect(value.trim(), code).not.toBe('')
      expect(value).not.toMatch(/[|;]|�/)
      if (SCRIPTS[code]) expect(value, value).toMatch(SCRIPTS[code])
    }
    if (code !== 'en') for (const key of ['repeatHelp', 'soundError', 'bookError', 'noSound', 'quizStart'] as const) expect(text[key]).not.toBe(english[key])
  })

  test('écrit de droite à gauche seulement là où il le faut', () => {
    expect(APP_LANGS.filter(({ code }) => textDirection(code) === 'rtl').map(({ code }) => code)).toEqual(['ar', 'ur', 'fa', 'ps'])
  })

  test('trouve une langue par son nom d’origine, traduit ou anglais, sans les accents', () => {
    expect(findLangs('turkce', 'fr', APP_LANG_CODES)).toEqual(['tr'])
    expect(findLangs('Turc', 'fr', APP_LANG_CODES)).toEqual(['tr'])
    expect(findLangs('Turkish', 'fr', APP_LANG_CODES)).toEqual(['tr'])
    expect(findLangs('اردو', 'en', APP_LANG_CODES)).toEqual(['ur'])
    expect(findLangs("o'zbek", 'fr', APP_LANG_CODES)).toEqual(['uz'])
    expect(findLangs('ozbek', 'fr', APP_LANG_CODES)).toEqual(['uz'])
    expect(findLangs('', 'en', APP_LANG_CODES)).toHaveLength(APP_LANGS.length)
    expect(findLangs('zzz', 'en', APP_LANG_CODES)).toEqual([])
  })

  test('les langues des pages ont un nom et une recherche à elles', () => {
    expect(PAGE_LANGS).toHaveLength(19)
    expect(PAGE_LANGS.map(langName).every((name) => name.length > 2 || /\p{Script=Han}/u.test(name))).toBe(true)
    expect(findLangs('peul', 'fr', PAGE_LANGS)).toEqual(['ff'])
    expect(findLangs('turc', 'fr', PAGE_LANGS)).toEqual([])
    expect(PAGE_LANGS.filter((lang) => pageDirection(lang) === 'rtl')).toEqual(['ar', 'ur', 'fa'])
  })

  test('les titres arabes du sommaire sont disponibles sans rien charger', () => {
    expect(textOf('ar').chapters[2]).toBe('الحروف مع التنوين')
  })

  test('reste en anglais tant que la langue n’est pas chargée', async () => {
    expect(textOf('tr').settings).toBe('Settings')
    await loadText('tr')
    expect(textOf('tr').settings).toBe('Ayarlar')
  })
})

test.each(APP_LANGS.map(({ code }) => code))('%s : les messages de mise à jour gardent leurs emplacements', (code) => {
  const text = read(code)
  for (const key of ['installed', 'available', 'ready'] as const) expect(text[key].split('{version}'), key).toHaveLength(2)
  expect(text.download.split('{size}')).toHaveLength(2)
  for (const value of flat(text)) expect(value.replace(/\{(version|size)\}/g, '')).not.toMatch(/[{}]/)
})
