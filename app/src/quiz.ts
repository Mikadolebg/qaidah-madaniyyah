import { inEdition } from './sequence'
import type { Lang, Page } from './types'

export const ROUNDS = 10
const MIN_ANSWERS = 4

export const quizUnits = (page: Page, lang: Lang): readonly number[] =>
  page.u.flatMap((unit, i) => (unit.q && inEdition(unit, lang) ? [i] : []))

export function canQuiz(page: Page, lang: Lang): boolean {
  return new Set(quizUnits(page, lang).map((i) => page.u[i].q)).size >= MIN_ANSWERS
}

export interface QuizState {
  readonly questions: readonly number[]
  readonly index: number
  readonly score: number
  /** la première réponse compte ; l'élève peut ensuite réessayer */
  readonly missed: boolean
}

export function shuffle<T>(items: readonly T[], random: () => number = Math.random): readonly T[] {
  return items
    .map((item) => ({ item, key: random() }))
    .sort((a, b) => a.key - b.key)
    .map(({ item }) => item)
}

export function startQuiz(page: Page, lang: Lang, random?: () => number): QuizState {
  return { questions: shuffle(quizUnits(page, lang), random).slice(0, ROUNDS), index: 0, score: 0, missed: false }
}

export const isCorrect = (page: Page, state: QuizState, unit: number): boolean =>
  page.u[unit].q !== undefined && page.u[unit].q === page.u[state.questions[state.index]].q

export function answer(page: Page, state: QuizState, unit: number): QuizState {
  if (!isCorrect(page, state, unit)) return { ...state, missed: true }
  return { ...state, index: state.index + 1, score: state.score + (state.missed ? 0 : 1), missed: false }
}

export const isOver = (state: QuizState): boolean => state.index >= state.questions.length

export function stars(score: number, total: number): number {
  const ratio = total ? score / total : 0
  if (ratio >= 0.9) return 3
  if (ratio >= 0.7) return 2
  return ratio >= 0.4 ? 1 : 0
}
