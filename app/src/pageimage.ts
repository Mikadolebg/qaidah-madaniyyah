import { fetchFile } from './file'
import type { Lang } from './types'

/**
 * Les 19 éditions partagent presque toutes leurs images et leurs tracés.
 * Chaque page est donc rangée en morceaux, puis reconstituée ici au moment de l'afficher :
 *   <!--paths:HASH--> → dictionnaire de tracés dont dépend la page, pages/<langue>/paths.HASH.json
 *   d="@12"           → tracé n° 12 de ce dictionnaire
 *   "@a1b2c3d4e5f6"   → image commune, pages/shared/a1b2c3d4e5f6.webp
 * Les noms sont des empreintes du contenu : après une mise à jour du site, une ancienne page ne peut
 * pas être complétée avec de nouveaux tracés, ce qui afficherait de mauvaises lettres.
 */
const KEPT_PAGES = 4

interface Assembled {
  readonly url: string
  readonly pieces: readonly string[]
}

const pages = new Map<string, Promise<Assembled>>()
const dictionaries = new Map<string, Promise<readonly string[]>>()
/** fichiers des pages gardées en mémoire */
const piecesOf = new Map<string, readonly string[]>()

function dictionary(url: string): Promise<readonly string[]> {
  const known = dictionaries.get(url)
  if (known) return known
  const loading = fetchFile(url).then((response) => response.json() as Promise<readonly string[]>)
  dictionaries.set(url, loading)
  loading.catch(() => dictionaries.delete(url)) // un nouvel essai reste possible
  return loading
}

function asDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error ?? new Error('Image illisible'))
    reader.readAsDataURL(blob)
  })
}

const imageUrl = (name: string): string => `./pages/shared/${name}.webp`

async function sharedImage(name: string): Promise<readonly [string, string]> {
  const bytes = await (await fetchFile(imageUrl(name))).arrayBuffer()
  return [name, await asDataUrl(new Blob([bytes], { type: 'image/webp' }))]
}

/** Remplace les renvois par leur contenu ; un renvoi inconnu est une erreur, jamais une page incomplète. */
export function fillPage(svg: string, paths: readonly string[], images: ReadonlyMap<string, string>): string {
  const found = <T>(value: T | undefined, reference: string): T => {
    if (value === undefined) throw new Error(`Morceau de page absent : ${reference}`)
    return value
  }
  return svg
    .replace(/ d="@(\d+)"/g, (_, index: string) => ` d="${found(paths[Number(index)], index)}"`)
    .replace(/"@([0-9a-f]{12})"/g, (_, name: string) => `"${found(images.get(name), name)}"`)
}

export const imageNames = (svg: string): readonly string[] =>
  [...new Set([...svg.matchAll(/"@([0-9a-f]{12})"/g)].map((match) => match[1]))]

/** Fichier du dictionnaire nommé en tête de page. */
export function dictionaryFile(svg: string): string {
  const hash = /^<!--paths:([0-9a-f]{12})-->/.exec(svg)?.[1]
  if (!hash) throw new Error('Page sans dictionnaire')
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

/** Adresse de l'image d'une page, prête à afficher. Les dernières pages restent en mémoire. */
export async function pageImage(lang: Lang, page: number): Promise<string> {
  if (page === 0) return `./pages/${lang}/cover.webp`
  const key = `${lang}/${page}`
  const image = pages.get(key) ?? assemble(lang, page)
  pages.delete(key) // remise en fin de liste : la plus récente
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

/** Fichiers des pages en mémoire, pour pouvoir les garder hors connexion. */
export const piecesInUse = (): readonly string[] => [...new Set([...piecesOf.values()].flat())]
