import { describe, expect, test } from 'vitest'
import { echoPause, flowsInto } from '../src/player'
import { answer, canQuiz, isOver, stars, startQuiz } from '../src/quiz'
import { answerClip, boxesOf, clipsFor, nextAudible, opensPage, rowsOf, unitsFrom } from '../src/sequence'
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

describe('playing order', () => {
  test('plays segments in recording order with a small margin', () => {
    const clips = clipsFor(page, [1, 0], 'ar')
    expect(clips.map((c) => [c.unit, c.step])).toEqual([[0, 0], [1, 0], [1, 1]])
    expect(clips[0].start).toBeLessThan(1)
    expect(clips[0].end).toBeGreaterThan(1.5)
  })

  test('never plays a box missing from the edition on screen', () => {
    expect(clipsFor(page, [2, 3], 'fr').map((c) => c.unit)).toEqual([2])
    expect(clipsFor(page, [2, 3], 'ar').map((c) => c.unit)).toEqual([2, 3])
  })

  test('a translation inherits the French boxes, except where it has its own', () => {
    const unit = cell('أ', 75, 10, [[1, 2]], { b: { ar: [[1, 1, 5, 5]], fr: [[2, 2, 5, 5]], ur: [[3, 3, 5, 5]] } })
    expect(boxesOf(unit, 'ru')).toEqual([[2, 2, 5, 5]])
    expect(boxesOf(unit, 'ur')).toEqual([[3, 3, 5, 5]])
    expect(boxesOf(unit, 'en')).toEqual([])
    expect(clipsFor(page, [2, 3], 'ru').map((c) => c.unit)).toEqual([2])
  })

  test('uses the last segment as the full answer', () => {
    expect(answerClip(page, 1, 'ar')?.step).toBe(1)
  })

  test('a long press reads from the box to the end of the page, in order', () => {
    expect(clipsFor(page, unitsFrom(page, 1), 'ar').map((c) => [c.unit, c.step])).toEqual([[1, 0], [1, 1], [2, 0], [3, 0]])
    expect(clipsFor(page, unitsFrom(page, 3), 'ar').map((c) => c.unit)).toEqual([3])
  })

  test('the page counts as heard only if nothing but titles was skipped', () => {
    const titled: Page = { ...page, u: [cell('', 0, 0, [], { k: 'head' }), cell('', 0, 5, [[0.1, 0.5]], { k: 'title' }), ...page.u] }
    expect([0, 1, 2, 3].map((index) => opensPage(titled, index))).toEqual([true, true, true, false])
  })

  test('goes on after a page without a recording, and stops at the last one', () => {
    const pages = [3, 4, 5, 13].map((n): Page => ({ ...page, n, sound: n !== 4 }))
    expect([3, 5, 13].map((n) => nextAudible(pages, n))).toEqual([5, 13, undefined])
  })

  test('groups boxes by row', () => {
    expect(rowsOf(page, 'ar').map((r) => r.units)).toEqual([[0, 1], [2, 3]])
  })

  test('runs close segments together but skips long gaps', () => {
    const [a, b] = clipsFor(page, [0, 1], 'ar')
    expect(flowsInto(a, b)).toBe(true)
    expect(flowsInto(a, { ...b, start: 30 })).toBe(false)
    expect(flowsInto(a, { ...b, order: 5 })).toBe(false)
  })

  test('gives the student more time when the reading is slow', () => {
    const clip = { unit: 0, step: 0, steps: 1, start: 0, end: 1, order: 0 }
    expect(echoPause(clip, 0.6, 1)).toBeGreaterThan(echoPause(clip, 1, 1))
  })

  test('the time to repeat follows the chosen silences, but never gets shorter than the reading', () => {
    const clip = { unit: 0, step: 0, steps: 1, start: 0, end: 1, order: 0 }
    expect(echoPause(clip, 1, 2)).toBe(2 * echoPause(clip, 1, 1))
    expect(echoPause(clip, 1, 0)).toBe(1000)
    expect(echoPause(clip, 0.5, 0)).toBe(2000)
  })
})

describe('quiz', () => {
  test('needs at least four different answers', () => {
    expect(canQuiz(page, 'ar')).toBe(true)
    expect(canQuiz(page, 'fr')).toBe(false)
  })

  test('only counts answers that are right the first time', () => {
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

  test('gives zero to three stars', () => {
    expect([10, 8, 5, 1].map((s) => stars(s, 10))).toEqual([3, 2, 1, 0])
    expect(stars(0, 0)).toBe(0)
  })
})

describe('saved data', () => {
  test('ignores damaged or unknown settings', () => {
    expect(readSettings('{oops').rate).toBe(1)
    expect(readSettings('{"rate":99,"page":-4,"lang":"xx"}')).toMatchObject({ rate: 1, page: 0 })
    expect(readSettings('{"rate":0.8,"page":24,"lang":"fr","echo":true}')).toMatchObject({ rate: 0.75, page: 24, lang: 'fr', echo: true })
  })

  test('separates the app language from the page language', () => {
    expect(readSettings('{"ui":"fr","lang":"ar"}')).toMatchObject({ ui: 'fr', lang: 'ar' })
    expect(readSettings('{"ui":"xx","lang":"ar"}')).toMatchObject({ ui: 'ar', lang: 'ar' })
    expect(readSettings('{"ui":"tr","lang":"tr"}')).toMatchObject({ ui: 'tr', lang: 'ar' })
    expect(readSettings('{"ui":"en","lang":"ff"}')).toMatchObject({ ui: 'en', lang: 'ff' })
  })

  test('reuses the old single language for both settings', () => {
    expect(readSettings('{"lang":"fr","times":3}')).toMatchObject({ ui: 'fr', lang: 'fr', times: 3 })
  })

  test('accepts any number of readings from 1 to 99', () => {
    expect([7, 99, 0, 100, 2.5, '4'].map((times) => readSettings(JSON.stringify({ times })).times)).toEqual([7, 99, 1, 1, 1, 1])
  })

  test('first launch: app in English, pages in Arabic', () => {
    expect(readSettings(null)).toMatchObject({ ui: 'en', lang: 'ar', rate: 1, times: 1 })
    expect(readingDirection(readSettings(null))).toBe('rtl')
  })

  test('the direction follows the page language until it is chosen', () => {
    expect(readingDirection(readSettings('{"lang":"fr"}'))).toBe('ltr')
    expect(readingDirection(readSettings('{"lang":"fr","direction":"rtl"}'))).toBe('rtl')
    expect(readingDirection(readSettings('{"lang":"ar","direction":"oblique"}'))).toBe('rtl')
  })

  test('forgets the old choice of reader', () => {
    expect(readSettings('{"reader":"ibraheem","page":24}')).not.toHaveProperty('reader')
  })

  test('brings old speeds to the nearest 0.25 step', () => {
    expect([0.6, 0.8, 1.25, 3, 0.1, 9].map((rate) => readSettings(JSON.stringify({ rate })).rate)).toEqual([0.5, 0.75, 1.25, 3, 1, 1])
  })

  test('silences go from none to three times longer, and stay as recorded otherwise', () => {
    expect([0, 0.5, 0.6, 3, -1, 4, '0', null].map((silence) => readSettings(JSON.stringify({ silence })).silence)).toEqual([0, 0.5, 0.5, 3, 1, 1, 1, 1])
    expect(readSettings('{"rate":2}').silence).toBe(1)
  })

  test('keeps the best star count without changing the old state', () => {
    const before = readProgress(null)
    const after = withStars(withStars(before, 24, 3), 24, 1)
    expect(after.stars[24]).toBe(3)
    expect(before.stars).toEqual({})
    expect(withHeard(withHeard(before, 5), 5).heard).toEqual([5])
  })
})
