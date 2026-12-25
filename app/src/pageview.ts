import { h, icon } from './dom'
import { SWELL_MS, tapOrHold } from './hold'
import { pageImage } from './pageimage'
import { boxesOf, rowsOf, type Clip } from './sequence'
import type { Text } from './i18n'
import type { Box, Lang, Page } from './types'

export interface PageHandlers {
  unit(index: number): void
  units(list: readonly number[]): void
  /** long press on a box */
  from(index: number): unknown
  canHold(): boolean
  failed(error: unknown): void
}

const MARK_MS = 700
/** A box under a long press grows by this much: a small box by a sixth, a wide one by a few pixels. */
const SWELL = { most: 0.16, px: 14 }
const PAGE_W = 481.89
const PAGE_H = 680.315

const place = (box: Box): string => `left:${box[0]}%;top:${box[1]}%;width:${box[2]}%;height:${box[3]}%`

/** Only the Arabic and English PDFs give the position of each letter. */
const WITH_LETTERS: readonly Lang[] = ['ar', 'en']

/** A page of the book, with invisible areas placed exactly over each box. */
export class PageView {
  readonly root: HTMLElement
  /** true once the page is drawn, false if it could not be loaded */
  ready: Promise<boolean>
  private broken = false
  private readonly spots = new Map<number, HTMLElement[]>()
  private readonly image: HTMLImageElement
  private readonly letters = h('i', { class: 'letters', hidden: true })

  constructor(private readonly page: Page | undefined, private readonly number: number, private readonly lang: Lang, t: Text, private readonly on: PageHandlers) {
    this.image = h('img', { alt: number ? `${t.page} ${number}` : t.cover, draggable: 'false', width: PAGE_W, height: PAGE_H })
    this.root = h('div', { class: 'page loading', 'data-page': number }, this.image)
    this.ready = this.load()
    if (!page) return
    page.u.forEach((unit, index) => {
      const boxes = boxesOf(unit, lang)
      if (!boxes.length || !unit.a.length) return
      const nodes = boxes.map((box, k) =>
        h('button', { class: `spot ${unit.k}`, style: place(box), type: 'button', lang: 'ar', 'aria-label': unit.tx || `${t.page} ${number}`, tabindex: k ? -1 : 0, 'data-unit': index }),
      )
      for (const node of nodes)
        tapOrHold(node, { tap: () => on.unit(index), hold: () => on.from(index), swell: (big) => this.swell(boxes, nodes, big), canHold: () => on.canHold() })
      this.spots.set(index, nodes)
      this.root.append(...nodes)
    })
    this.addPlayButtons(page, t, on)
    this.root.append(this.letters)
  }

  private async load(): Promise<boolean> {
    try {
      this.image.src = await pageImage(this.lang, this.number)
      await this.image.decode?.()
    } catch (error) {
      this.broken = true
      this.on.failed(error)
      return false
    }
    this.root.classList.remove('loading')
    return true
  }

  /** A page prepared in advance may have failed to load: tries again when it comes on screen. */
  retry(): void {
    if (!this.broken) return
    this.broken = false
    this.ready = this.load()
  }

  private addPlayButtons(page: Page, t: Text, on: PageHandlers): void {
    const groups = [...new Set(page.u.map((u) => u.g))].filter((g) => g >= 0)
    for (const group of groups) {
      const members = page.u.flatMap((u, i) => (u.g === group ? [i] : []))
      const title = page.u[members[0]]
      const box = title.k === 'title' || title.k === 'label' ? boxesOf(title, this.lang)[0] : undefined
      if (!box || members.length < 2) continue
      const right = 100 - box[0] - box[2]
      this.root.append(
        h('button', { class: 'part', type: 'button', title: t.playPart, 'aria-label': t.playPart, style: `top:${box[1] + box[3] / 2}%;right:${Math.max(0.6, right - 9.6)}%`, onclick: () => on.units(members) }, icon('play')),
      )
    }
    for (const row of rowsOf(page, this.lang)) {
      if (row.units.length < 2) continue
      this.root.append(
        h('button', { class: 'row', type: 'button', title: t.playRow, 'aria-label': t.playRow, style: `top:${row.top}%;height:${row.height}%`, onclick: () => on.units(row.units) }, icon('play')),
      )
    }
  }

  /** The boxes are invisible areas over a picture: to grow, they take the piece of picture they cover. */
  private swell(boxes: readonly Box[], nodes: readonly HTMLElement[], big: boolean): void {
    nodes.forEach((node, k) => {
      node.classList.toggle('held', big)
      const [x, y, w, height] = boxes[k]
      const along = (start: number, size: number): number => (size < 100 ? (100 * start) / (100 - size) : 0)
      Object.assign(node.style, {
        backgroundImage: big ? `url("${this.image.src}")` : '',
        backgroundSize: big ? `${10_000 / w}% ${10_000 / height}%` : '',
        backgroundPosition: big ? `${along(x, w)}% ${along(y, height)}%` : '',
        scale: big ? String(1 + Math.min(SWELL.most, SWELL.px / Math.max(1, node.offsetWidth))) : '',
        transitionDuration: big ? `${SWELL_MS}ms` : '',
      })
    })
  }

  highlight(clip: Clip | undefined, echoing = false): void {
    const index = clip?.unit
    for (const nodes of this.spots.values()) for (const node of nodes) node.classList.remove('on', 'echo')
    this.letters.hidden = true
    if (!clip || index === undefined || !this.page) return
    const unit = this.page.u[index]
    for (const target of unit.of ?? [index]) for (const node of this.spots.get(target) ?? []) node.classList.add('on', ...(echoing ? ['echo'] : []))
    const box = boxesOf(unit, this.lang)[0]
    const range = !WITH_LETTERS.includes(this.lang) || unit.st?.length !== clip.steps ? undefined : unit.st[clip.step]
    if (!box || !range) return
    this.letters.setAttribute('style', place([box[0] + (box[2] * range[0]) / 100, box[1], (box[2] * range[1]) / 100, box[3]]))
    this.letters.hidden = false
  }

  mark(index: number, kind: 'right' | 'wrong'): void {
    for (const node of this.spots.get(index) ?? []) {
      node.classList.remove('right', 'wrong')
      void node.offsetWidth // restarts the animation
      node.classList.add(kind)
      window.setTimeout(() => node.classList.remove(kind), MARK_MS)
    }
  }

  get pageNumber(): number {
    return this.number
  }
}
