import { h } from './dom'
import type { PageView } from './pageview'

export interface PagerOptions {
  /** the page after (1) or before (-1) this one, if there is one */
  beside(number: number, step: 1 | -1): number | undefined
  build(number: number): PageView
  /** the next page is on the left, as in an Arabic book */
  rtl(): boolean
  /** the finger slid far enough to turn the page */
  turn(step: 1 | -1): void
}

export const SLIDE_MS = 280
const FADE_MS = 180
/** A page that is slow to load is shown empty after this, rather than keeping the old one. */
const PATIENCE_MS = 500
/** space between two pages, also in style.css */
const GAP_PX = 24
const DRAG_PX = 10
const TURN_PX = 48
/** a short but quick movement also turns the page */
const FLICK = { px: 24, pxPerMs: 0.35 }

interface Drag {
  readonly id: number
  readonly x: number
  readonly y: number
  readonly time: number
  /** where the pages were when the drag began; undefined until the finger has clearly moved */
  readonly offset?: number
}

/**
 * The page on screen with its two neighbours on either side, already drawn.
 * Pages sit in a row and the whole row moves, so one can turn again before the previous slide is over.
 */
export class Pager {
  private readonly track = h('div', { class: 'track' })
  private readonly slots = new Map<number, { readonly view: PageView; readonly node: HTMLElement }>()
  /** place of the current page in the row */
  private at = 0
  private timer = 0
  private drag: Drag | undefined
  private dragged = false

  constructor(private readonly stage: HTMLElement, private readonly options: PagerOptions) {
    stage.append(this.track)
    stage.addEventListener('pointerdown', (event) => this.press(event))
    stage.addEventListener('pointermove', (event) => this.follow(event))
    stage.addEventListener('pointerup', (event) => this.release(event, true))
    stage.addEventListener('pointercancel', (event) => this.release(event, false))
    // the end of a slide is not a tap. detail = 0: keyboard or screen reader
    stage.addEventListener('click', (event) => this.dragged && event.detail && event.stopPropagation(), true)
  }

  /** Shows a page: sliding if it is the next (1) or previous (-1) one, otherwise (0) in place of the current one. */
  show(number: number, step: -1 | 0 | 1): PageView {
    window.clearTimeout(this.timer)
    this.letGo()
    if (step) this.at += this.side(step)
    const view = step ? this.place(this.at, number) : this.replace(number)
    for (const [at, slot] of this.slots) slot.node.inert = at !== this.at
    view.retry()
    this.move()
    this.timer = window.setTimeout(() => this.settle(), step ? SLIDE_MS : 0)
    // without waiting for the end of the slide: the reader may already turn again
    void view.ready.then(() => {
      if (this.slots.get(this.at)?.view === view && this.drag?.offset === undefined) this.prepare()
    })
    return view
  }

  private side(step: 1 | -1): 1 | -1 {
    return this.options.rtl() === (step === 1) ? -1 : 1
  }

  private place(at: number, number: number): PageView {
    const known = this.slots.get(at)
    if (known?.view.pageNumber === number) return known.view
    known?.node.remove()
    const view = this.options.build(number)
    const node = h('div', { class: 'slot', style: `--at:${at}` }, view.root)
    node.inert = at !== this.at
    this.slots.set(at, { view, node })
    this.track.append(node)
    return view
  }

  /** The old page stays until the new one is ready, then fades: no white flash. */
  private replace(number: number): PageView {
    const old = [...this.slots.values()].map(({ node }) => node)
    this.slots.clear()
    const view = this.place(this.at, number)
    if (!old.length) return view
    for (const node of old) node.inert = true
    view.root.classList.add('waiting')
    void Promise.race([view.ready, new Promise((done) => window.setTimeout(done, PATIENCE_MS))]).then(() => {
      view.root.classList.remove('waiting')
      window.setTimeout(() => old.forEach((node) => node.remove()), FADE_MS)
    })
    return view
  }

  /** Once still, only the neighbours are kept. */
  private settle(): void {
    for (const [at, { node }] of this.slots)
      if (Math.abs(at - this.at) > 1) {
        node.remove()
        this.slots.delete(at)
      }
  }

  /** Draws the pages on both sides of the current one. */
  prepare(): void {
    const number = this.slots.get(this.at)?.view.pageNumber
    if (number === undefined) return
    for (const step of [1, -1] as const) {
      const beside = this.options.beside(number, step)
      const at = this.at + this.side(step)
      if (beside !== undefined) this.place(at, beside)
      else {
        this.slots.get(at)?.node.remove()
        this.slots.delete(at)
      }
    }
  }

  /** Puts the current page in the middle, or a few pixels away while a finger holds it. */
  private move(offset = 0): void {
    this.track.style.transform = `translateX(calc(${-this.at} * (100% + ${GAP_PX}px) + ${offset}px))`
  }

  /** Distance left before the current page is in the middle, when a slide is not over. */
  private offset(): number {
    const { transform } = getComputedStyle(this.track)
    const x = transform.startsWith('matrix(') ? Number(transform.slice(7, -1).split(',')[4]) : 0
    return x + this.at * (this.stage.clientWidth + GAP_PX)
  }

  private press(event: PointerEvent): void {
    this.dragged = false
    if (!event.isPrimary || event.button !== 0 || (window.visualViewport?.scale ?? 1) > 1.05) return
    this.drag = { id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp }
  }

  private follow(event: PointerEvent): void {
    const { drag } = this
    if (!drag || event.pointerId !== drag.id) return
    // the button was released where we could not see it
    if (event.pointerType === 'mouse' && !(event.buttons & 1)) {
      this.letGo()
      this.move()
      return
    }
    const dx = event.clientX - drag.x
    if (drag.offset === undefined) {
      if (Math.abs(dx) < DRAG_PX || Math.abs(dx) < 1.4 * Math.abs(event.clientY - drag.y)) return
      this.drag = { ...drag, offset: this.offset() }
      this.dragged = true
      this.prepare()
      this.stage.setPointerCapture?.(event.pointerId) // keeps following if the finger leaves the page
      this.track.classList.add('held')
    }
    // nothing on that side: the page resists
    const free = this.options.beside(this.slots.get(this.at)?.view.pageNumber ?? 0, this.stepTo(dx)) !== undefined
    this.move((this.drag?.offset ?? 0) + (free ? dx : dx / 4))
  }

  /** Sliding to the right brings the page that is on the left. */
  private stepTo(dx: number): 1 | -1 {
    return dx > 0 === this.options.rtl() ? 1 : -1
  }

  /** The finger no longer moves the page, until it touches the screen again. */
  letGo(): void {
    this.drag = undefined
    this.track.classList.remove('held')
  }

  private release(event: PointerEvent, turns: boolean): void {
    const { drag } = this
    if (!drag || event.pointerId !== drag.id) return
    this.letGo()
    if (drag.offset === undefined) return
    const dx = event.clientX - drag.x
    const quick = Math.abs(dx) > FLICK.px && Math.abs(dx) / Math.max(1, event.timeStamp - drag.time) > FLICK.pxPerMs
    this.move()
    if (turns && (Math.abs(dx) > TURN_PX || quick)) this.options.turn(this.stepTo(dx))
  }
}
