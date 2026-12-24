import { describe, expect, test } from 'vitest'
import { echoPause, flowsInto } from '../src/player'
import { answer, canQuiz, isOver, stars, startQuiz } from '../src/quiz'
import { answerClip, boxesOf, clipsFor, rowsOf } from '../src/sequence'
import { readingDirection, readProgress, readSettings, withHeard, withStars } from '../src/store'
import type { Page, Unit } from '../src/types'

const cell = (tx: string, x: number, y: number, spans: [number, number][], extra: Partial<Unit> = {}): Unit => ({
  k: 'cell', tx, g: 0, b: { ar: [[x, y, 20, 10]], fr: [[x, y, 20, 10]] }, a: spans, q: tx, ...extra,
})

const page: Page = {
  n: 23, ch: 2, sound: true,
  u: [
    cell('أ', 75, 10, [[1, 1.5]]),
    cell('ب', 50, 10, [[3, 3.5], [5, 5.6]]),
    cell('ت', 75, 20, [[7, 7.5]]),
    cell('ث', 50, 20, [[9, 9.5]], { b: { ar: [[50, 20, 20, 10]] } }),
  ],
}

describe('séquence de lecture', () => {
  test('lit les segments dans l’ordre de l’enregistrement avec une petite marge', () => {
    const clips = clipsFor(page, [1, 0], 'ar')
    expect(clips.map((c) => [c.unit, c.step])).toEqual([[0, 0], [1, 0], [1, 1]])
    expect(clips[0].start).toBeLessThan(1)
    expect(clips[0].end).toBeGreaterThan(1.5)
  })

  test('ne lit jamais une case absente de l’édition affichée', () => {
    expect(clipsFor(page, [2, 3], 'fr').map((c) => c.unit)).toEqual([2])
    expect(clipsFor(page, [2, 3], 'ar').map((c) => c.unit)).toEqual([2, 3])
  })

  test('une traduction hérite des cadres français, sauf quand elle a les siens', () => {
    const unit = cell('أ', 75, 10, [[1, 2]], { b: { ar: [[1, 1, 5, 5]], fr: [[2, 2, 5, 5]], ur: [[3, 3, 5, 5]] } })
    expect(boxesOf(unit, 'ru')).toEqual([[2, 2, 5, 5]])
    expect(boxesOf(unit, 'ur')).toEqual([[3, 3, 5, 5]])
    expect(boxesOf(unit, 'en')).toEqual([])
    expect(clipsFor(page, [2, 3], 'ru').map((c) => c.unit)).toEqual([2])
  })

  test('prend le dernier segment comme réponse complète', () => {
    expect(answerClip(page, 1, 'ar')?.step).toBe(1)
  })

  test('regroupe les cases par ligne', () => {
    expect(rowsOf(page, 'ar').map((r) => r.units)).toEqual([[0, 1], [2, 3]])
  })

  test('enchaîne les segments proches mais saute les longs vides', () => {
    const [a, b] = clipsFor(page, [0, 1], 'ar')
    expect(flowsInto(a, b)).toBe(true)
    expect(flowsInto(a, { ...b, start: 30 })).toBe(false)
    expect(flowsInto(a, { ...b, order: 5 })).toBe(false)
  })

  test('laisse plus de temps à l’élève quand la lecture est lente', () => {
    const clip = { unit: 0, step: 0, steps: 1, start: 0, end: 1, order: 0 }
    expect(echoPause(clip, 0.6)).toBeGreaterThan(echoPause(clip, 1))
  })
})

describe('quiz', () => {
  test('exige au moins quatre réponses différentes', () => {
    expect(canQuiz(page, 'ar')).toBe(true)
    expect(canQuiz(page, 'fr')).toBe(false)
  })

  test('ne compte que les bonnes réponses du premier coup', () => {
    let state = startQuiz(page, 'ar', () => 0.5)
    const [first, second] = state.questions
    state = answer(page, state, second)
    expect(state).toMatchObject({ index: 0, score: 0, missed: true })
    state = answer(page, state, first)
    expect(state).toMatchObject({ index: 1, score: 0, missed: false })
    for (const q of state.questions.slice(1)) state = answer(page, state, q)
    expect(isOver(state)).toBe(true)
    expect(state.score).toBe(3)
  })

  test('accorde de zéro à trois étoiles', () => {
    expect([10, 8, 5, 1].map((s) => stars(s, 10))).toEqual([3, 2, 1, 0])
    expect(stars(0, 0)).toBe(0)
  })
})

describe('mémoire', () => {
  test('ignore les réglages abîmés ou inconnus', () => {
    expect(readSettings('{oops').rate).toBe(1)
    expect(readSettings('{"rate":99,"page":-4,"lang":"xx"}')).toMatchObject({ rate: 1, page: 0 })
    expect(readSettings('{"rate":0.8,"page":24,"lang":"fr","echo":true}')).toMatchObject({ rate: 0.75, page: 24, lang: 'fr', echo: true })
  })

  test('sépare la langue de l’application de celle des pages', () => {
    expect(readSettings('{"ui":"fr","lang":"ar"}')).toMatchObject({ ui: 'fr', lang: 'ar' })
    expect(readSettings('{"ui":"xx","lang":"ar"}')).toMatchObject({ ui: 'ar', lang: 'ar' })
    expect(readSettings('{"ui":"tr","lang":"tr"}')).toMatchObject({ ui: 'tr', lang: 'ar' })
    expect(readSettings('{"ui":"en","lang":"ff"}')).toMatchObject({ ui: 'en', lang: 'ff' })
  })

  test('reprend l’ancienne langue unique pour les deux réglages', () => {
    expect(readSettings('{"lang":"fr","times":3}')).toMatchObject({ ui: 'fr', lang: 'fr', times: 3 })
  })

  test('accepte tout nombre de lectures entre 1 et 99', () => {
    expect([7, 99, 0, 100, 2.5, '4'].map((times) => readSettings(JSON.stringify({ times })).times)).toEqual([7, 99, 1, 1, 1, 1])
  })

  test('premier lancement : application en anglais, pages arabes', () => {
    expect(readSettings(null)).toMatchObject({ ui: 'en', lang: 'ar', rate: 1, times: 1 })
    expect(readingDirection(readSettings(null))).toBe('rtl')
  })

  test('le sens suit la langue des pages jusqu’à ce qu’on le choisisse', () => {
    expect(readingDirection(readSettings('{"lang":"fr"}'))).toBe('ltr')
    expect(readingDirection(readSettings('{"lang":"fr","direction":"rtl"}'))).toBe('rtl')
    expect(readingDirection(readSettings('{"lang":"ar","direction":"oblique"}'))).toBe('rtl')
  })

  test('oublie l’ancien choix de récitateur', () => {
    expect(readSettings('{"reader":"ibraheem","page":24}')).not.toHaveProperty('reader')
  })

  test('ramène les anciennes vitesses au cran de 0,25 le plus proche', () => {
    expect([0.6, 0.8, 1.25, 3, 0.1, 9].map((rate) => readSettings(JSON.stringify({ rate })).rate)).toEqual([0.5, 0.75, 1.25, 3, 1, 1])
  })

  test('garde le meilleur nombre d’étoiles sans modifier l’ancien état', () => {
    const before = readProgress(null)
    const after = withStars(withStars(before, 24, 3), 24, 1)
    expect(after.stars[24]).toBe(3)
    expect(before.stars).toEqual({})
    expect(withHeard(withHeard(before, 5), 5).heard).toEqual([5])
  })
})
