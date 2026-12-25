import type { Box, Lang, Page, Unit } from './types'

export interface Clip {
  readonly unit: number
  readonly step: number
  /** how many readings this unit has */
  readonly steps: number
  readonly start: number
  readonly end: number
  /** rank in the full recording of the page: two consecutive ranks play without a cut */
  readonly order: number
}

const LEAD = 0.06
const TAIL = 0.12

const OWN_LAYOUT: readonly Lang[] = ['ar', 'en', 'fr']

/** Translated editions use the French layout; only the boxes that differ are stored. */
export const boxesOf = (unit: Unit, lang: Lang): readonly Box[] =>
  unit.b[lang] ?? (OWN_LAYOUT.includes(lang) ? undefined : unit.b.fr) ?? []

/**
 * A few words differ between editions. A box missing from the edition on screen
 * is never played, so that nobody hears something other than what is printed.
 */
export function inEdition(unit: Unit, lang: Lang): boolean {
  return (unit.k !== 'cell' && unit.k !== 'word') || boxesOf(unit, lang).length > 0
}

export function clipsFor(page: Page, units: readonly number[], lang: Lang): readonly Clip[] {
  const starts = page.u.flatMap((unit) => unit.a.map(([s]) => s)).sort((a, b) => a - b)
  return units
    .filter((i) => inEdition(page.u[i], lang))
    .flatMap((i) =>
      page.u[i].a.map(([s, e], step, all) => ({
        unit: i,
        step,
        steps: all.length,
        start: Math.max(0, s - LEAD),
        end: e + TAIL,
        order: starts.indexOf(s),
      })),
    )
    .sort((a, b) => a.start - b.start)
}

/** Last segment of a unit: the full word or letter. */
export function answerClip(page: Page, unit: number, lang: Lang): Clip | undefined {
  return clipsFor(page, [unit], lang).at(-1)
}

export const pageUnits = (page: Page): readonly number[] => page.u.map((_, i) => i)

/** From one unit to the end of the page. */
export const unitsFrom = (page: Page, index: number): readonly number[] => pageUnits(page).slice(index)

/** Nothing but titles before this unit: from here to the end, the whole page is heard. */
export const opensPage = (page: Page, index: number): boolean =>
  page.u.slice(0, index).every((unit) => !unit.a.length || unit.k === 'head' || unit.k === 'title' || unit.k === 'label')

/** Next page with a recording: a few pages have none, and reading goes on after them. */
export const nextAudible = (pages: readonly Page[], number: number): number | undefined =>
  pages.find((page) => page.n > number && page.sound)?.n

export const moduleUnits = (page: Page, group: number): readonly number[] =>
  pageUnits(page).filter((i) => page.u[i].g === group)

/** A sentence is its words and their joined readings; otherwise the unit alone. */
export interface Row {
  readonly units: readonly number[]
  readonly top: number
  readonly height: number
}

const ROW_TOLERANCE = 1.2

export function rowsOf(page: Page, lang: Lang): readonly Row[] {
  const rows: { units: number[]; top: number; height: number }[] = []
  page.u.forEach((unit, i) => {
    if (unit.k === 'join') {
      rows.at(-1)?.units.push(i)
      return
    }
    if (unit.k !== 'cell' && unit.k !== 'word') return
    const box = boxesOf(unit, lang)[0]
    if (!box) return
    const last = rows.at(-1)
    if (last && Math.abs(last.top - box[1]) < ROW_TOLERANCE) last.units.push(i)
    else rows.push({ units: [i], top: box[1], height: box[3] })
  })
  return rows
}
