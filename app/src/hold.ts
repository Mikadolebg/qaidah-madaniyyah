export interface PressHandlers {
  /** short press */
  tap(): void
  /** long press, called while the finger is still down */
  hold(): void
  /** the long press is on its way, or no longer */
  swell(on: boolean): void
  /** false: a long press does nothing special for now */
  canHold(): boolean
}

/** A normal tap is over before this, so nothing moves. */
const SWELL_AFTER_MS = 130
export const SWELL_MS = 370
/** A finger is never perfectly still. */
const MOVE_PX = 10

/** Tells a short press from a long one. Scrolling, zooming and turning the page cancel the long press. */
export function tapOrHold(node: HTMLElement, { tap, hold, swell, canHold }: PressHandlers): void {
  let timer: number | undefined
  let held = false
  let from = { x: 0, y: 0 }

  const cancel = (): void => {
    if (timer === undefined) return
    window.clearTimeout(timer)
    timer = undefined
    swell(false)
  }
  const finish = (): void => {
    cancel()
    if (!node.isConnected) return // the page was turned meanwhile
    held = true
    hold()
  }
  const grow = (): void => {
    swell(true)
    timer = window.setTimeout(finish, SWELL_MS)
  }

  node.addEventListener('pointerdown', (event) => {
    cancel()
    held = false
    if (event.button !== 0 || !event.isPrimary || !canHold()) return
    from = { x: event.clientX, y: event.clientY }
    timer = window.setTimeout(grow, SWELL_AFTER_MS)
  })
  node.addEventListener('pointermove', (event) => {
    if (Math.hypot(event.clientX - from.x, event.clientY - from.y) > MOVE_PX) cancel()
  })
  node.addEventListener('pointerup', cancel)
  node.addEventListener('pointercancel', cancel)
  node.addEventListener('pointerleave', cancel)
  // the menu that phones open on a long press
  node.addEventListener('contextmenu', (event) => (timer !== undefined || held) && event.preventDefault())
  node.addEventListener('click', (event) => {
    const ignored = held && event.detail !== 0 // detail = 0: keyboard or screen reader, never the end of a long press
    held = false
    if (!ignored) tap()
  })
}
