import { fetchFile } from './file'
import type { Lang } from './types'

/**
 * The 19 editions share nearly all their images and outlines.
 * Each page is stored in pieces and put back together here when it is shown:
 *   <!--paths:HASH--> → dictionary of outlines the page depends on, pages/<lang>/paths.HASH.json
 *   d="@12"           → outline number 12 of that dictionary
 *   "@a1b2c3d4e5f6"   → shared image, pages/shared/a1b2c3d4e5f6.webp
 * Names are content hashes. After a site update, an old page cannot be completed
 * with new outlines, which would show the wrong letters.
 */
const KEPT_PAGES = 4

interface Assembled {
  readonly url: string
  readonly pieces: readonly string[]
}

const pages = new Map<string, Promise<Assembled>>()
const dictionaries = new Map<string, Promise<readonly string[]>>()
/** files of the pages kept in memory */
const piecesOf = new Map<string, readonly string[]>()

function dictionary(url: string): Promise<readonly string[]> {
  const known = dictionaries.get(url)
  if (known) return known
  const loading = fetchFile(url).then((response) => response.json() as Promise<readonly string[]>)
  dictionaries.set(url, loading)
  loading.catch(() => dictionaries.delete(url)) // allows another try
  return loading
}

function asDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error ?? new Error('Unreadable image'))
    reader.readAsDataURL(blob)
  })
}

const imageUrl = (name: string): string => `./pages/shared/${name}.webp`

async function sharedImage(name: string): Promise<readonly [string, string]> {
  const bytes = await (await fetchFile(imageUrl(name))).arrayBuffer()
  return [name, await asDataUrl(new Blob([bytes], { type: 'image/webp' }))]
}

/** Replaces references with their content. An unknown reference is an error, never an incomplete page. */
export function fillPage(svg: string, paths: readonly string[], images: ReadonlyMap<string, string>): string {
  const found = <T>(value: T | undefined, reference: string): T => {
    if (value === undefined) throw new Error(`Missing piece of page: ${reference}`)
    return value
  }
  return svg
    .replace(/ d="@(\d+)"/g, (_, index: string) => ` d="${found(paths[Number(index)], index)}"`)
    .replace(/"@([0-9a-f]{12})"/g, (_, name: string) => `"${found(images.get(name), name)}"`)
}

export const imageNames = (svg: string): readonly string[] =>
  [...new Set([...svg.matchAll(/"@([0-9a-f]{12})"/g)].map((match) => match[1]))]

/** Dictionary file named at the top of the page. */
export function dictionaryFile(svg: string): string {
  const hash = /^<!--paths:([0-9a-f]{12})-->/.exec(svg)?.[1]
  if (!hash) throw new Error('Page without a dictionary')
  return `paths.${hash}.json`
}

async function assemble(lang: Lang, page: number): Promise<Assembled> {
  const folder = `./pages/${lang}`
  const file = `${folder}/${String(page).padStart(3, '0')}.svg`
  const svg = await (await fetchFile(file)).text()
  const paths = `${folder}/${dictionaryFile(svg)}`
  const names = imageNames(svg)
  const [traces, images] = await Promise.all([dictionary(paths), Promise.all(names.map(sharedImage))])
  const whole = fillPage(svg, traces, new Map(images))
  return { url: URL.createObjectURL(new Blob([whole], { type: 'image/svg+xml' })), pieces: [file, paths, ...names.map(imageUrl)] }
}

/** URL of a page image, ready to show. The latest pages stay in memory. */
export async function pageImage(lang: Lang, page: number): Promise<string> {
  if (page === 0) return `./pages/${lang}/cover.webp`
  const key = `${lang}/${page}`
  const image = pages.get(key) ?? assemble(lang, page)
  pages.delete(key) // moved to the end of the list: most recent
  pages.set(key, image)
  image.catch(() => pages.get(key) === image && pages.delete(key))
  for (const old of [...pages.keys()].slice(0, Math.max(0, pages.size - KEPT_PAGES))) {
    pages.get(old)?.then(({ url }) => URL.revokeObjectURL(url), () => undefined)
    pages.delete(old)
    piecesOf.delete(old)
  }
  const { url, pieces } = await image
  if (pages.has(key)) piecesOf.set(key, pieces)
  return url
}

/** Files of the pages in memory, so they can be kept for offline use. */
export const piecesInUse = (): readonly string[] => [...new Set([...piecesOf.values()].flat())]
