export type Lang = 'ar' | 'en' | 'fr'
export type Direction = 'rtl' | 'ltr'
export type Reader = 'abdullah' | 'ibraheem'
/** x, y, largeur, hauteur en pourcentage de la page */
export type Box = readonly [number, number, number, number]
export type Span = readonly [number, number]
export type UnitKind = 'head' | 'title' | 'label' | 'cell' | 'word' | 'join' | 'text'

export interface Unit {
  readonly k: UnitKind
  readonly tx: string
  /** module de la page (leçon, série d'exemples) ; -1 = en-tête */
  readonly g: number
  /** cadres par édition ; plusieurs cadres quand un texte court sur deux lignes */
  readonly b: Partial<Record<Lang, readonly Box[]>>
  /** segments audio (secondes) par récitateur */
  readonly a: Partial<Record<Reader, readonly Span[]>>
  /** unités réunies par une lecture liée */
  readonly of?: readonly number[]
  /** lettres lues à chaque segment : [début, largeur] en % du cadre */
  readonly st?: readonly Span[]
  /** réponse du quiz : deux cases de même son partagent la même clé */
  readonly q?: string
}

export interface Page {
  readonly n: number
  readonly ch: number
  readonly readers: readonly Reader[]
  readonly u: readonly Unit[]
}

export interface Chapter {
  readonly n: number
  readonly page: number
  readonly t: Record<Lang, string>
}

export interface Book {
  readonly pages: readonly Page[]
  readonly chapters: readonly Chapter[]
}
