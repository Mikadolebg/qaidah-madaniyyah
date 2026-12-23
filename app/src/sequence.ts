import type { Lang, Page, Reader, Span, Unit } from './types'

export interface Clip {
  readonly unit: number
  readonly step: number
  /** nombre de lectures de cette unité par ce récitateur */
  readonly steps: number
  readonly start: number
  readonly end: number
  /** rang dans l'enregistrement complet de la page : deux rangs qui se suivent s'enchaînent sans coupure */
  readonly order: number
}

const LEAD = 0.06
const TAIL = 0.12

const spansOf = (unit: Unit, reader: Reader): readonly Span[] => unit.a[reader] ?? []

/**
 * Quelques mots diffèrent d'une édition à l'autre : une case absente de l'édition affichée
 * n'est jamais lue, pour ne pas faire entendre autre chose que ce qui est écrit.
 */
export function inEdition(unit: Unit, lang: Lang): boolean {
  return (unit.k !== 'cell' && unit.k !== 'word') || !!unit.b[lang]?.length
}

export function clipsFor(page: Page, units: readonly number[], reader: Reader, lang: Lang): readonly Clip[] {
  const starts = page.u.flatMap((unit) => spansOf(unit, reader).map(([s]) => s)).sort((a, b) => a - b)
  return units
    .filter((i) => inEdition(page.u[i], lang))
    .flatMap((i) =>
      spansOf(page.u[i], reader).map(([s, e], step, all) => ({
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
export function answerClip(page: Page, unit: number, reader: Reader, lang: Lang): Clip | undefined {
  return clipsFor(page, [unit], reader, lang).at(-1)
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
    const box = unit.b[lang]?.[0]
    if (!box) return
    const last = rows.at(-1)
    if (last && Math.abs(last.top - box[1]) < ROW_TOLERANCE) last.units.push(i)
    else rows.push({ units: [i], top: box[1], height: box[3] })
  })
  return rows
}
