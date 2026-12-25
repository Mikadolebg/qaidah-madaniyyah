import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { PAGE_LANGS } from '../src/i18n'
import { dictionaryFile, fillPage, imageNames } from '../src/pageimage'
import { boxesOf, clipsFor, inEdition, unitsFrom } from '../src/sequence'
import type { Book, Lang } from '../src/types'

const book = JSON.parse(readFileSync('public/data/book.json', 'utf8')) as Book
const LANGS: readonly Lang[] = PAGE_LANGS
const file = (n: number) => String(n).padStart(3, '0')

describe('book data', () => {
  test('has the 13 chapters and every non-blank page', () => {
    expect(book.chapters).toHaveLength(13)
    expect(book.pages).toHaveLength(93)
  })

  test('every page has its drawing in all 19 editions, and its recording', () => {
    for (const p of book.pages) {
      for (const lang of LANGS) expect(existsSync(`public/pages/${lang}/${file(p.n)}.svg`), `${lang} ${p.n}`).toBe(true)
      expect(existsSync(`public/audio/abdullah/${file(p.n)}.mp3`), `sound ${p.n}`).toBe(p.sound)
    }
  })

  test('every box and every word has an Arabic frame and a sound', () => {
    for (const p of book.pages)
      for (const u of p.u.filter((x) => x.k === 'cell' || x.k === 'word')) {
        expect(u.b.ar, `page ${p.n} ${u.tx}`).toHaveLength(1)
        expect(u.a.length, `page ${p.n} ${u.tx}`).toBeGreaterThan(0)
      }
  })

  const unitsOf = (n: number) => book.pages.find((p) => p.n === n)?.u ?? []
  const counts = (n: number, kind: string) => unitsOf(n).filter((u) => u.k === kind).map((u) => u.a.length)

  test.each([26, 27, 29, 30, 32, 33])('page %i: the reader starts with the title, the unread header stays silent', (n) => {
    expect(counts(n, 'head')).toEqual([0, 0])
    expect(counts(n, 'title')[0]).toBeGreaterThan(0)
  })

  test('page 75: each word keeps its own sounds, including the reading with a stop', () => {
    expect(counts(75, 'word')).toEqual([8, 8, 5, 5, 8, 7, 7, 7, 8, 7, 7, 7, 7, 7])
  })

  test.each([14, 22, 36, 44, 52, 62, 66, 70, 74, 78, 82, 90, 98])('page %i: "للمعلم" highlights the framed title', (n) => {
    const [x, y, w] = unitsOf(n)[2].b.ar![0]
    expect(y).toBeLessThan(10)
    expect(x + w / 2).toBeCloseTo(50, 0)
    expect(w).toBeGreaterThan(9)
  })

  test('titles and labels are at the same height in all 19 editions', () => {
    const middle = ([, y, , h]: readonly number[]) => y + h / 2
    for (const p of book.pages)
      for (const u of p.u.filter((x) => x.k === 'head' || x.k === 'title' || x.k === 'label'))
        for (const lang of LANGS) {
          const box = boxesOf(u, lang)[0]
          expect(box, `${p.n} ${lang} ${u.k}`).toBeDefined()
          expect(Math.abs(middle(box) - middle(u.b.ar![0])), `${p.n} ${lang} ${u.k}`).toBeLessThan(4)
        }
  })

  test('every frame stays inside the page', () => {
    for (const p of book.pages)
      for (const u of p.u)
        for (const lang of LANGS)
          for (const [x, y, w, h] of boxesOf(u, lang)) {
            expect(Math.min(x, y), `${p.n} ${lang} ${u.tx}`).toBeGreaterThanOrEqual(-1)
            expect(Math.max(x + w, y + h), `${p.n} ${lang} ${u.tx}`).toBeLessThanOrEqual(101)
          }
  })

  test('segments follow each other without overlapping', () => {
    for (const p of book.pages) {
      const spans = p.u.flatMap((u) => u.a)
      spans.forEach(([s, e], i) => {
        expect(e, `page ${p.n}`).toBeGreaterThan(s)
        if (i) expect(s, `page ${p.n}`).toBeGreaterThanOrEqual(spans[i - 1][1])
      })
    }
  })

  test.each(LANGS)('%s: every page can be fully put back together', (lang) => {
    const shared = new Map(readdirSync('public/pages/shared').map((name) => [name.replace('.webp', ''), 'data:x']))
    const dictionaries = readdirSync(`public/pages/${lang}`).filter((name) => name.endsWith('.json'))
    expect(dictionaries).toHaveLength(1)
    const text = readFileSync(`public/pages/${lang}/${dictionaries[0]}`, 'utf8')
    expect(dictionaries[0]).toBe(`paths.${createHash('sha1').update(text).digest('hex').slice(0, 12)}.json`)
    const paths = JSON.parse(text) as string[]
    for (const p of book.pages) {
      const svg = readFileSync(`public/pages/${lang}/${file(p.n)}.svg`, 'utf8')
      expect(dictionaryFile(svg)).toBe(dictionaries[0])
      const whole = fillPage(svg, paths, shared)
      expect(whole, `${lang} ${p.n}`).not.toMatch(/"@/)
      expect(whole.trimEnd().endsWith('</svg>'), `${lang} ${p.n}`).toBe(true)
    }
    expect(existsSync(`public/pages/${lang}/cover.webp`)).toBe(true)
  })

  test('every shared image is used', () => {
    const used = new Set(LANGS.flatMap((lang) => book.pages.flatMap((p) => imageNames(readFileSync(`public/pages/${lang}/${file(p.n)}.svg`, 'utf8')))))
    expect(used.size).toBe(readdirSync('public/pages/shared').length)
  })

  test('the four words that differ from the recording stay silent in every translation', () => {
    const silent = (lang: Lang) =>
      book.pages.filter((p) => p.n < 98).flatMap((p) => p.u.filter((u) => !inEdition(u, lang)).map((u) => `${p.n} ${u.tx}`))
    expect(silent('ar')).toEqual([])
    expect(silent('en')).toEqual(['92 الشِّتَاءِ'])
    for (const lang of LANGS.filter((l) => l !== 'ar' && l !== 'en'))
      expect(silent(lang), lang).toEqual(['91 وَالشَّجَرُ', '91 وَالصَّيْفِ', '91 وَالنَّاسِ', '92 الشِّتَاءِ'])
  })

  test('from any box, reading starts with that box and never goes back', () => {
    for (const p of book.pages)
      p.u.forEach((unit, index) => {
        if (!unit.a.length || !inEdition(unit, 'ar')) return
        const clips = clipsFor(p, unitsFrom(p, index), 'ar')
        expect(clips[0].unit, `page ${p.n} ${unit.tx}`).toBe(index)
      })
  })
})
