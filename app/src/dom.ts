type Child = Node | string | null | undefined | false
type Props = Record<string, unknown>

/** Petit constructeur d'éléments : jamais de HTML interprété, donc pas d'injection possible. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag)
  for (const [name, value] of Object.entries(props)) {
    if (value === undefined || value === false) continue
    if (name.startsWith('on') && typeof value === 'function') element.addEventListener(name.slice(2), value as EventListener)
    else element.setAttribute(name, value === true ? '' : String(value))
  }
  element.append(...children.filter((c): c is Node | string => c !== null && c !== undefined && c !== false))
  return element
}

/** Remplace le contenu d'une barre sans faire perdre le focus au clavier ni au lecteur d'écran. */
export function redraw(bar: HTMLElement, children: readonly HTMLElement[]): void {
  const active = document.activeElement
  const key = active instanceof HTMLElement && bar.contains(active) ? active.dataset.key : undefined
  bar.replaceChildren(...children)
  if (key) bar.querySelector<HTMLElement>(`[data-key="${key}"]:not(:disabled)`)?.focus()
}

const PATHS = {
  play: 'M8 5.2v13.6a.8.8 0 0 0 1.2.7l10.6-6.8a.8.8 0 0 0 0-1.4L9.2 4.5a.8.8 0 0 0-1.2.7Z',
  stop: 'M7 6h10a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1Z',
  left: 'M14.8 5.2 8 12l6.8 6.8',
  right: 'M9.2 5.2 16 12l-6.8 6.8',
  menu: 'M4 6.5h16M4 12h16M4 17.5h16',
  tune: 'M4 8h9m5 0h2M4 16h2m5 0h9M13 8a2.5 2.5 0 1 0 5 0 2.5 2.5 0 0 0-5 0ZM6 16a2.5 2.5 0 1 0 5 0 2.5 2.5 0 0 0-5 0Z',
  mic: 'M12 3.5a3 3 0 0 1 3 3V12a3 3 0 0 1-6 0V6.5a3 3 0 0 1 3-3ZM5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3',
  ear: 'M7 18.5c.4 1.5 1.5 2.5 3 2.5 3.5 0 2.8-4 5-6.3 1.6-1.7 2.5-3 2.5-5.2a6 6 0 0 0-12 0M9 9.5a2.7 2.7 0 0 1 5.4 0c0 2-2.4 2.2-2.4 4.5',
  close: 'm6 6 12 12M18 6 6 18',
  book: 'M12 6.2C10.3 4.9 7.6 4.5 4 4.7v13.6c3.6-.2 6.3.2 8 1.5 1.7-1.3 4.4-1.7 8-1.5V4.7c-3.6-.2-6.3.2-8 1.5Zm0 0v13.6',
  globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM3.6 9h16.8M3.6 15h16.8M12 3c2.4 2.6 3.6 5.6 3.6 9s-1.2 6.4-3.6 9c-2.4-2.6-3.6-5.6-3.6-9S9.6 5.6 12 3Z',
} as const

export type IconName = keyof typeof PATHS

export function icon(name: IconName): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns, 'svg')
  const path = document.createElementNS(ns, 'path')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('class', name === 'play' || name === 'stop' ? 'icon solid' : 'icon')
  path.setAttribute('d', PATHS[name])
  svg.append(path)
  return svg
}
