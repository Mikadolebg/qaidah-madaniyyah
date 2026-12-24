import { registerPlugin } from '@capacitor/core'

/** Version publiée, telle que décrite par latest.json dans les versions GitHub. */
export interface Release {
  readonly version: string
  readonly size: number
  readonly sha256: string
}

/** Partie Android ; absente du site et de la version Google Play, qui se mettent à jour autrement. */
export interface UpdaterPlugin {
  latest(): Promise<{ manifest: string; metered: boolean }>
  prepared(options: { version: string }): Promise<{ ready: boolean }>
  download(options: Release & { wifiOnly: boolean }): Promise<void>
  install(options: { version: string }): Promise<void>
  addListener(event: 'progress', listener: (progress: { percent: number }) => void): Promise<unknown>
  addListener(event: 'failed', listener: () => void): Promise<unknown>
}

export type UpdateState =
  | { readonly step: 'idle' | 'checking' | 'current' }
  | { readonly step: 'available' | 'ready' | 'installing' | 'forbidden'; readonly release: Release }
  | { readonly step: 'downloading'; readonly release: Release; readonly percent: number }
  | { readonly step: 'error'; readonly release?: Release }

export const updater = registerPlugin<UpdaterPlugin>('Updater')

const VERSION = /^\d{1,3}\.\d{1,2}\.\d{1,2}$/

export function readRelease(text: string): Release {
  const { version, size, sha256 } = JSON.parse(text) as Partial<Release>
  if (typeof version !== 'string' || !VERSION.test(version)) throw new Error('Numéro de version illisible')
  if (typeof size !== 'number' || !Number.isInteger(size) || size <= 0) throw new Error('Taille illisible')
  if (typeof sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(sha256)) throw new Error('Empreinte illisible')
  return { version, size, sha256 }
}

export function isNewer(version: string, installed: string): boolean {
  const [a, b] = [version, installed].map((text) => text.split('.').map(Number))
  const at = a.findIndex((part, i) => part !== (b[i] ?? 0))
  return at >= 0 && a[at] > (b[at] ?? 0)
}

/** Cherche, télécharge et installe les nouvelles versions. */
export class Updates {
  private current: UpdateState = { step: 'idle' }

  constructor(private readonly plugin: UpdaterPlugin, readonly installed: string, private readonly onChange: (state: UpdateState) => void) {
    void plugin.addListener('progress', ({ percent }) => {
      if (this.current.step === 'downloading') this.set({ ...this.current, percent })
    })
    void plugin.addListener('failed', () => {
      if ('release' in this.current) this.set({ step: 'error', release: this.current.release })
    })
  }

  get state(): UpdateState {
    return this.current
  }

  /** Une version attend l'utilisateur : le bouton des réglages le signale. */
  get waiting(): boolean {
    return this.current.step === 'available' || this.current.step === 'ready'
  }

  async check(): Promise<void> {
    if (this.busy) return
    try {
      await this.look()
    } catch (error) {
      this.fail('Mise à jour non vérifiée', error)
    }
  }

  /** Au lancement, sans rien afficher en cas d'échec. Répond vrai si une version est déjà prête à installer. */
  async atLaunch(): Promise<boolean> {
    if (this.busy) return false
    const before = this.current
    try {
      const metered = await this.look()
      if (this.current.step === 'ready') return true
      if (this.current.step === 'available' && !metered) await this.fetch(this.current.release, true)
    } catch (error) {
      console.warn('Mise à jour automatique remise à plus tard', error)
      const { release } = this.current as { release?: Release }
      if (release) this.set({ step: 'available', release })
      else this.set(before.step === 'available' || before.step === 'ready' ? before : { step: 'idle' })
    }
    return false
  }

  async download(): Promise<void> {
    if (this.busy || !('release' in this.current) || !this.current.release) return
    const { release } = this.current
    try {
      await this.fetch(release, false)
    } catch (error) {
      this.fail('Mise à jour non téléchargée', error, release)
    }
  }

  async install(): Promise<void> {
    if (this.busy || !('release' in this.current) || !this.current.release) return
    const { release } = this.current
    this.set({ step: 'installing', release })
    try {
      await this.plugin.install({ version: release.version })
      this.set({ step: 'ready', release }) // Android demande confirmation : si l'utilisateur refuse, tout reste prêt
    } catch (error) {
      if ((error as { code?: string }).code === 'NOT_ALLOWED') this.set({ step: 'forbidden', release })
      else this.fail('Mise à jour non installée', error, release)
    }
  }

  private get busy(): boolean {
    return ['checking', 'downloading', 'installing'].includes(this.current.step)
  }

  private async look(): Promise<boolean> {
    this.set({ step: 'checking' })
    const { manifest, metered } = await this.plugin.latest()
    const release = readRelease(manifest)
    if (!isNewer(release.version, this.installed)) {
      this.set({ step: 'current' })
      return metered
    }
    const { ready } = await this.plugin.prepared({ version: release.version })
    this.set({ step: ready ? 'ready' : 'available', release })
    return metered
  }

  private async fetch(release: Release, wifiOnly: boolean): Promise<void> {
    this.set({ step: 'downloading', release, percent: 0 })
    await this.plugin.download({ ...release, wifiOnly })
    this.set({ step: 'ready', release })
  }

  private fail(message: string, error: unknown, release?: Release): void {
    console.error(message, error)
    this.set({ step: 'error', release })
  }

  private set(state: UpdateState): void {
    this.current = state
    this.onChange(state)
  }
}
