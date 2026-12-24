import type { Box, Lang, Page, Unit } from './types'

export interface Clip {
  readonly unit: number
  readonly step: number
  /** nombre de lectures de cette unité */
  readonly steps: number
  readonly start: number
  readonly end: number
  /** rang dans l'enregistrement complet de la page : deux rangs qui se suivent s'enchaînent sans coupure */
  readonly order: number
}

const LEAD = 0.06
const TAIL = 0.12

const OWN_LAYOUT: readonly Lang[] = ['ar', 'en', 'fr']

/** Les éditions traduites ont la mise en page française ; seuls les cadres qui diffèrent sont enregistrés. */
export const boxesOf = (unit: Unit, lang: Lang): readonly Box[] =>
  unit.b[lang] ?? (OWN_LAYOUT.includes(lang) ? undefined : unit.b.fr) ?? []

/**
 * Quelques mots diffèrent d'une édition à l'autre : une case absente de l'édition affichée
 * n'est jamais lue, pour ne pas faire entendre autre chose que ce qui est écrit.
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

/** Dernier segment d'une unité : le mot ou la lettre complète. */
export function answerClip(page: Page, unit: number, lang: Lang): Clip | undefined {
  return clipsFor(page, [unit], lang).at(-1)
}

export const pageUnits = (page: Page): readonly number[] => page.u.map((_, i) => i)

export const moduleUnits = (page: Page, group: number): readonly number[] =>
  pageUnits(page).filter((i) => page.u[i].g === group)

/** Une phrase = ses mots et leurs lectures liées ; sinon l'unité seule. */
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
