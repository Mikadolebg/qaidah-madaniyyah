import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import type { Book, Lang, Reader } from '../src/types'

const book = JSON.parse(readFileSync('public/data/book.json', 'utf8')) as Book
const LANGS: Lang[] = ['ar', 'en', 'fr']
const file = (n: number) => String(n).padStart(3, '0')

describe('données du livre', () => {
  test('contient les 13 chapitres et toutes les pages non vides', () => {
    expect(book.chapters).toHaveLength(13)
    expect(book.pages).toHaveLength(93)
  })

  test('chaque page a son dessin dans les trois éditions et ses enregistrements', () => {
    for (const p of book.pages) {
      for (const lang of LANGS) expect(existsSync(`public/pages/${lang}/${file(p.n)}.svg`), `${lang} ${p.n}`).toBe(true)
      for (const reader of p.readers) expect(existsSync(`public/audio/${reader}/${file(p.n)}.mp3`), `${reader} ${p.n}`).toBe(true)
    }
  })

  test('chaque case et chaque mot a un cadre arabe et un son', () => {
    for (const p of book.pages)
      for (const u of p.u.filter((x) => x.k === 'cell' || x.k === 'word')) {
        expect(u.b.ar, `page ${p.n} ${u.tx}`).toHaveLength(1)
        expect(u.a.abdullah?.length, `page ${p.n} ${u.tx}`).toBeGreaterThan(0)
      }
  })

  test('tous les cadres restent dans la page', () => {
    for (const p of book.pages)
      for (const u of p.u)
        for (const lang of LANGS)
          for (const [x, y, w, h] of u.b[lang] ?? []) {
            expect(Math.min(x, y), `${p.n} ${lang} ${u.tx}`).toBeGreaterThanOrEqual(-1)
            expect(Math.max(x + w, y + h), `${p.n} ${lang} ${u.tx}`).toBeLessThanOrEqual(101)
          }
  })

  test('les segments se suivent sans se chevaucher', () => {
    for (const p of book.pages)
      for (const reader of p.readers as Reader[]) {
        const spans = p.u.flatMap((u) => u.a[reader] ?? [])
        spans.forEach(([s, e], i) => {
          expect(e, `page ${p.n}`).toBeGreaterThan(s)
          if (i) expect(s, `page ${p.n}`).toBeGreaterThanOrEqual(spans[i - 1][1])
        })
      }
  })

  test('le mot qui diffère de l’enregistrement reste muet dans les éditions traduites', () => {
    const unit = book.pages.find((p) => p.n === 92)!.u.find((u) => u.tx === 'الشِّتَاءِ')!
    expect(unit.b.ar).toBeDefined()
    expect(unit.b.en).toBeUndefined()
    expect(unit.b.fr).toBeUndefined()
  })
})
