import { beforeEach, describe, expect, test, vi } from 'vitest'
import { Player } from '../src/player'
import type { Clip } from '../src/sequence'

/** Lecteur simulé : l'horloge avance quand la lecture est lancée. */
class FakeAudio {
  static last: FakeAudio
  preload = ''
  preservesPitch = false
  playbackRate = 1
  src = ''
  ended = false
  private base = 0
  private since: number | undefined
  constructor() {
    FakeAudio.last = this
  }
  get currentTime() {
    return this.base + (this.since === undefined ? 0 : ((Date.now() - this.since) / 1000) * this.playbackRate)
  }
  set currentTime(value: number) {
    this.base = value
    if (this.since !== undefined) this.since = Date.now()
  }
  get paused() {
    return this.since === undefined
  }
  load() {}
  play() {
    this.since ??= Date.now()
    return Promise.resolve()
  }
  pause() {
    this.base = this.currentTime
    this.since = undefined
  }
}

const clips: Clip[] = [
  { unit: 0, step: 0, steps: 1, start: 1, end: 1.5, order: 0 },
  { unit: 1, step: 0, steps: 1, start: 2, end: 2.5, order: 1 },
  { unit: 2, step: 0, steps: 1, start: 20, end: 20.5, order: 2 },
]
const normal = { echo: false, rate: 1, times: 1 }

describe('lecteur', () => {
  let heard: string[]
  let ends: boolean[]
  let player: Player

  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal('Audio', FakeAudio)
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} }))
    heard = []
    ends = []
    player = new Player({ onClip: (c, echo) => heard.push(`${c.unit}${echo ? '?' : ''}`), onStop: (done) => ends.push(done), onError: (e) => { throw e } })
  })

  test('enchaîne les segments, saute les longs silences et s’arrête', async () => {
    void player.play(clips, normal)
    await vi.advanceTimersByTimeAsync(1700)
    expect(heard).toEqual(['0', '1', '2'])
    expect(FakeAudio.last.currentTime).toBeGreaterThan(20)
    await vi.advanceTimersByTimeAsync(1000)
    expect(ends).toEqual([true])
    expect(player.playing).toBe(false)
  })

  test('laisse un silence après chaque lecture en mode répétition', async () => {
    void player.play(clips.slice(0, 2), { ...normal, echo: true })
    await vi.advanceTimersByTimeAsync(700)
    expect(heard).toEqual(['0', '0?'])
    await vi.advanceTimersByTimeAsync(4000)
    expect(heard).toEqual(['0', '0?', '1', '1?'])
    expect(ends).toEqual([true])
  })

  test('relit chaque segment le nombre de fois demandé', async () => {
    void player.play(clips.slice(0, 2), { ...normal, times: 2 })
    await vi.advanceTimersByTimeAsync(4000)
    expect(heard).toEqual(['0', '0', '1', '1'])
  })

  test('s’arrête proprement si le système coupe le son', async () => {
    void player.play(clips, normal)
    await vi.advanceTimersByTimeAsync(200)
    FakeAudio.last.pause()
    await vi.advanceTimersByTimeAsync(100)
    expect(ends).toEqual([false])
    expect(player.playing).toBe(false)
  })

  test('un arrêt coupe la suite', async () => {
    void player.play(clips, normal)
    await vi.advanceTimersByTimeAsync(200)
    player.stop()
    await vi.advanceTimersByTimeAsync(3000)
    expect(heard).toEqual(['0'])
    expect(ends).toEqual([false])
  })

  test('deux demandes du même son ne le chargent qu’une fois, un échec peut être retenté', async () => {
    const fetching = vi.fn(() => Promise.resolve(new Response(new Blob(['x']))))
    vi.stubGlobal('fetch', fetching)
    await Promise.all([player.load('a.mp3'), player.load('a.mp3')])
    expect(fetching).toHaveBeenCalledTimes(1)
    fetching.mockImplementationOnce(() => Promise.reject(new Error('hors ligne')))
    await expect(player.load('b.mp3')).rejects.toThrow('hors ligne')
    fetching.mockImplementationOnce(() => Promise.resolve(new Response('<html>', { headers: { 'content-type': 'text/html' } })))
    await expect(player.load('b.mp3')).rejects.toThrow('fichier absent')
    await player.load('b.mp3')
    expect(fetching).toHaveBeenCalledTimes(4)
  })
})
