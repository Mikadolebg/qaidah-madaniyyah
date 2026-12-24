/** editions of the book, that is, page languages */
export type Lang = 'ar' | 'en' | 'fr' | 'ur' | 'id' | 'ms' | 'bn' | 'hi' | 'fa' | 'ru' | 'es' | 'it' | 'pt' | 'sq' | 'ha' | 'sw' | 'ff' | 'ml' | 'zh'
export type Direction = 'rtl' | 'ltr'
/** x, y, width, height as a percentage of the page */
export type Box = readonly [number, number, number, number]
export type Span = readonly [number, number]
export type UnitKind = 'head' | 'title' | 'label' | 'cell' | 'word' | 'join' | 'text'

export interface Unit {
  readonly k: UnitKind
  readonly tx: string
  /** module of the page (lesson, set of examples); -1 = header */
  readonly g: number
  /** boxes per edition (translations inherit the French ones, see boxesOf); several boxes when a text spans two lines */
  readonly b: Partial<Record<Lang, readonly Box[]>>
  /** audio segments (seconds) in the recording of the page */
  readonly a: readonly Span[]
  /** units joined by a linked reading */
  readonly of?: readonly number[]
  /** letters read in each segment: [start, width] in % of the box */
  readonly st?: readonly Span[]
  /** quiz answer: two boxes with the same sound share the same key */
  readonly q?: string
}

export interface Page {
  readonly n: number
  readonly ch: number
  /** the page has a recording */
  readonly sound: boolean
  readonly u: readonly Unit[]
}

export interface Chapter {
  readonly n: number
  readonly page: number
}

export interface Book {
  readonly pages: readonly Page[]
  readonly chapters: readonly Chapter[]
}
