import { registerPlugin } from '@capacitor/core'

/** Published version, as described by latest.json in the GitHub releases. */
export interface Release {
  readonly version: string
  readonly size: number
  readonly sha256: string
}

/** Version on offer. The installed app already has most of it, so less than its size is downloaded. */
export interface Offer extends Release {
  readonly download: number
}

/** Android side. Missing from the website and the Google Play build, which update in other ways. */
export interface UpdaterPlugin {
  latest(): Promise<{ manifest: string; metered: boolean }>
  prepared(options: { version: string; size: number }): Promise<{ ready: boolean; download?: number }>
  download(options: Offer & { wifiOnly: boolean }): Promise<void>
  install(options: { version: string }): Promise<void>
  addListener(event: 'progress', listener: (progress: { percent: number }) => void): Promise<unknown>
  addListener(event: 'failed', listener: () => void): Promise<unknown>
}

export type UpdateState =
  | { readonly step: 'idle' | 'checking' | 'current' }
  | { readonly step: 'available' | 'ready' | 'installing' | 'forbidden'; readonly release: Offer }
  | { readonly step: 'downloading'; readonly release: Offer; readonly percent: number }
  | { readonly step: 'error'; readonly release?: Offer }

export const updater = registerPlugin<UpdaterPlugin>('Updater')

const VERSION = /^\d{1,3}\.\d{1,2}\.\d{1,2}$/

export function readRelease(text: string): Release {
  const { version, size, sha256 } = JSON.parse(text) as Partial<Release>
  if (typeof version !== 'string' || !VERSION.test(version)) throw new Error('Unreadable version number')
  if (typeof size !== 'number' || !Number.isInteger(size) || size <= 0) throw new Error('Unreadable size')
  if (typeof sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(sha256)) throw new Error('Unreadable hash')
  return { version, size, sha256 }
}

export function isNewer(version: string, installed: string): boolean {
  const [a, b] = [version, installed].map((text) => text.split('.').map(Number))
  const at = a.findIndex((part, i) => part !== (b[i] ?? 0))
  return at >= 0 && a[at] > (b[at] ?? 0)
}

/** Finds, downloads and installs new versions. */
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

  /** A version is waiting for the user: the settings button shows it. */
  get waiting(): boolean {
    return this.current.step === 'available' || this.current.step === 'ready'
  }

  async check(): Promise<void> {
    if (this.busy) return
    try {
      await this.look()
    } catch (error) {
      this.fail('Update check failed', error)
    }
  }

  /** At launch, failures stay silent. Returns true if a version is ready to install. */
  async atLaunch(): Promise<boolean> {
    if (this.busy) return false
    const before = this.current
    try {
      const metered = await this.look()
      if (this.current.step === 'ready') return true
      if (this.current.step === 'available' && !metered) await this.fetch(this.current.release, true)
    } catch (error) {
      console.warn('Automatic update postponed', error)
      const { release } = this.current as { release?: Offer }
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
      this.fail('Update download failed', error, release)
    }
  }

  async install(): Promise<void> {
    if (this.busy || !('release' in this.current) || !this.current.release) return
    const { release } = this.current
    this.set({ step: 'installing', release })
    try {
      await this.plugin.install({ version: release.version })
      this.set({ step: 'ready', release }) // Android asks for confirmation: if the user declines, everything stays ready
    } catch (error) {
      if ((error as { code?: string }).code === 'NOT_ALLOWED') this.set({ step: 'forbidden', release })
      else this.fail('Update install failed', error, release)
    }
  }

  private get busy(): boolean {
    return ['checking', 'downloading', 'installing'].includes(this.current.step)
  }

  private async look(): Promise<boolean> {
    this.set({ step: 'checking' })
    const { manifest, metered } = await this.plugin.latest()
    const published = readRelease(manifest)
    if (!isNewer(published.version, this.installed)) {
      this.set({ step: 'current' })
      return metered
    }
    const { ready, download = published.size } = await this.plugin.prepared({ version: published.version, size: published.size })
    this.set({ step: ready ? 'ready' : 'available', release: { ...published, download } })
    return metered
  }

  private async fetch(release: Offer, wifiOnly: boolean): Promise<void> {
    this.set({ step: 'downloading', release, percent: 0 })
    await this.plugin.download({ ...release, wifiOnly })
    this.set({ step: 'ready', release })
  }

  private fail(message: string, error: unknown, release?: Offer): void {
    console.error(message, error)
    this.set({ step: 'error', release })
  }

  private set(state: UpdateState): void {
    this.current = state
    this.onChange(state)
  }
}
