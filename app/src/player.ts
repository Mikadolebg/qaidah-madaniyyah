import type { Clip } from './sequence'

export interface PlayOptions {
  /** laisse à l'élève le temps de répéter après chaque lecture */
  readonly echo: boolean
  readonly rate: number
  /** nombre de lectures de chaque segment */
  readonly times: number
}

export interface PlayerEvents {
  onClip(clip: Clip, echoing: boolean): void
  onStop(finished: boolean): void
  onError(error: unknown): void
}

const POLL_MS = 15
const ECHO_FACTOR = 1.25
const ECHO_EXTRA_MS = 450

/** Au-delà de ce silence, on saute directement au segment suivant. */
const MAX_NATURAL_GAP = 2.6

export function echoPause(clip: Clip, rate: number): number {
  return ((clip.end - clip.start) / rate) * 1000 * ECHO_FACTOR + ECHO_EXTRA_MS
}

export function flowsInto(current: Clip, next: Clip): boolean {
  const gap = next.start - current.end
  return next.order === current.order + 1 && gap >= -0.2 && gap <= MAX_NATURAL_GAP
}

export class Player {
  private readonly audio = new Audio()
  private source = ''
  private loading: Promise<void> | undefined
  private objectUrl = ''
  private timer: number | undefined
  private run = 0

  constructor(private readonly events: PlayerEvents) {
    this.audio.preload = 'auto'
    this.audio.preservesPitch = true
  }

  get playing(): boolean {
    return this.timer !== undefined
  }

  /** Le fichier complet est gardé en mémoire : le déplacement est alors immédiat et exact. */
  load(url: string): Promise<void> {
    if (url === this.source && this.loading) return this.loading
    this.stop(false)
    this.source = url
    const loading = this.fetchAudio(url).catch((error: unknown) => {
      if (this.source === url) this.source = '' // un nouvel essai reste possible
      throw error
    })
    this.loading = loading
    return loading
  }

  private async fetchAudio(url: string): Promise<void> {
    const response = await fetch(url)
    if (!response.ok) throw new Error(`Audio ${url}: HTTP ${response.status}`)
    const blob = await response.blob()
    if (url !== this.source) return // une autre page a été ouverte entre-temps
    const next = URL.createObjectURL(new Blob([blob], { type: 'audio/mpeg' }))
    if (this.objectUrl) URL.revokeObjectURL(this.objectUrl)
    this.objectUrl = next
    this.audio.src = next
    this.audio.load()
  }

  async play(clips: readonly Clip[], options: PlayOptions): Promise<void> {
    this.halt()
    if (!clips.length) return
    const run = ++this.run
    try {
      this.audio.playbackRate = options.rate
      this.audio.currentTime = clips[0].start
      this.events.onClip(clips[0], false)
      this.timer = window.setTimeout(() => {}, 0)
      await this.audio.play()
      if (run === this.run) this.follow(clips, 0, 1, options, run)
    } catch (error) {
      if (run !== this.run) return
      this.stop(false)
      this.events.onError(error)
    }
  }

  stop(finished = false): void {
    const was = this.playing
    this.run++
    this.halt()
    if (was) this.events.onStop(finished)
  }

  /** Appel, casque débranché, touche média : le système a coupé le son, on s'arrête proprement. */
  private interrupted(): boolean {
    if (!this.audio.paused || this.audio.ended) return false
    this.stop(false)
    return true
  }

  private halt(): void {
    window.clearTimeout(this.timer)
    this.timer = undefined
    this.audio.pause()
  }

  private follow(clips: readonly Clip[], index: number, time: number, options: PlayOptions, run: number): void {
    const clip = clips[index]
    const next = clips[index + 1]
    const again = time < options.times
    const step = () => {
      if (run !== this.run || this.interrupted()) return
      const now = this.audio.currentTime
      if (now < clip.end && !this.audio.ended) {
        this.timer = window.setTimeout(step, POLL_MS)
        return
      }
      if (options.echo) {
        this.audio.pause()
        this.events.onClip(clip, true)
        this.timer = window.setTimeout(() => this.jump(clips, again ? index : index + 1, again ? time + 1 : 1, options, run), echoPause(clip, options.rate))
        return
      }
      if (!again && next && flowsInto(clip, next) && !this.audio.ended) {
        this.waitFor(clips, index + 1, options, run)
        return
      }
      this.jump(clips, again ? index : index + 1, again ? time + 1 : 1, options, run)
    }
    step()
  }

  private waitFor(clips: readonly Clip[], index: number, options: PlayOptions, run: number): void {
    const step = () => {
      if (run !== this.run || this.interrupted()) return
      if (this.audio.currentTime < clips[index].start && !this.audio.ended) {
        this.timer = window.setTimeout(step, POLL_MS)
        return
      }
      this.events.onClip(clips[index], false)
      this.follow(clips, index, 1, options, run)
    }
    step()
  }

  private jump(clips: readonly Clip[], index: number, time: number, options: PlayOptions, run: number): void {
    if (run !== this.run) return
    const clip = clips[index]
    if (!clip) {
      this.stop(true)
      return
    }
    this.audio.currentTime = clip.start
    this.events.onClip(clip, false)
    this.audio
      .play()
      .then(() => {
        if (run === this.run) this.follow(clips, index, time, options, run)
      })
      .catch((error: unknown) => {
        if (run !== this.run) return
        this.stop(false)
        this.events.onError(error)
      })
  }
}
