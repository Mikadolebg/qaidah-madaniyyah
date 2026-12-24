import { h, redraw } from './dom'
import { textOf, type AppLang } from './i18n'
import { closeSheet } from './sheets'
import type { Release, Updates, UpdateState } from './updates'

const BYTES_PER_MB = 1_000_000

function sizeText(release: Release, ui: AppLang): string {
  return new Intl.NumberFormat(`${ui}-u-nu-latn`, { style: 'unit', unit: 'megabyte', maximumFractionDigits: 0 }).format(release.size / BYTES_PER_MB)
}

function message(state: UpdateState, ui: AppLang): string {
  const t = textOf(ui)
  switch (state.step) {
    case 'idle': return ''
    case 'checking': return t.checking
    case 'current': return t.upToDate
    case 'available': return t.available.replace('{version}', state.release.version)
    case 'downloading': return t.downloading
    case 'ready': return `${t.ready.replace('{version}', state.release.version)} ${t.installHelp}`
    case 'installing': return t.installHelp
    case 'forbidden': return t.allowInstall
    case 'error': return t.updateError
  }
}

/** Le bouton propose toujours la suite logique ; sans rien à installer, il cherche une mise à jour. */
function button(updates: Updates, ui: AppLang): HTMLElement[] {
  const t = textOf(ui)
  const { state } = updates
  const make = (label: string, act: () => Promise<void>, disabled = false): HTMLElement[] =>
    [h('button', { type: 'button', class: 'wide', 'data-key': 'update', disabled, onclick: () => void act() }, label)]
  switch (state.step) {
    case 'available': return make(t.download.replace('{size}', sizeText(state.release, ui)), () => updates.download())
    case 'ready':
    case 'forbidden': return make(t.install, () => updates.install())
    case 'installing': return make(t.install, () => updates.install(), true)
    case 'checking': return make(t.checkUpdate, () => updates.check(), true)
    case 'downloading': return []
    default: return make(t.checkUpdate, () => updates.check())
  }
}

/** Version installée, état de la mise à jour et bouton. */
export function updatePanel(updates: Updates, ui: AppLang): HTMLElement {
  const panel = h('div', { class: 'updates' })
  drawUpdatePanel(panel, updates, ui)
  return panel
}

export function drawUpdatePanel(panel: HTMLElement, updates: Updates, ui: AppLang): void {
  const { state } = updates
  const bar = panel.querySelector('progress')
  if (state.step === 'downloading' && bar) {
    bar.value = state.percent // le reste ne change pas : un lecteur d'écran ne répète pas le message à chaque pour cent
    return
  }
  const text = message(state, ui)
  redraw(panel, [
    h('p', {}, textOf(ui).installed.replace('{version}', updates.installed)),
    h('p', { class: state.step === 'error' || state.step === 'forbidden' ? 'told problem' : 'told', role: 'status' }, text),
    ...(state.step === 'downloading' ? [h('progress', { max: 100, value: state.percent, 'aria-label': text })] : []),
    ...button(updates, ui),
  ])
}

/** Proposition d'installation, au lancement seulement : jamais au milieu d'une écoute ou d'un quiz. */
export function offerInstall(updates: Updates, ui: AppLang): void {
  const { state } = updates
  if (state.step !== 'ready') return
  const t = textOf(ui)
  const title = t.ready.replace('{version}', state.release.version)
  const dialog = h('dialog', { class: 'offer', 'aria-label': title },
    h('h2', {}, title),
    h('p', {}, t.installHelp),
    h('div', {},
      h('button', { type: 'button', class: 'plain', onclick: () => closeSheet(dialog) }, t.later),
      h('button', { type: 'button', class: 'wide', onclick: () => { closeSheet(dialog); void updates.install() } }, t.install),
    ),
  )
  document.body.append(dialog)
  dialog.showModal()
}
