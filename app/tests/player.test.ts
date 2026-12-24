import { beforeEach, describe, expect, test, vi } from 'vitest'
import { Player } from '../src/player'
import type { Clip } from '../src/sequence'

/** Fake player: the clock moves while playing. */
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

describe('player', () => {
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

  test('plays segments in a row, skips long silences and stops', async () => {
    void player.play(clips, normal)
    await vi.advanceTimersByTimeAsync(1700)
    expect(heard).toEqual(['0', '1', '2'])
    expect(FakeAudio.last.currentTime).toBeGreaterThan(20)
    await vi.advanceTimersByTimeAsync(1000)
    expect(ends).toEqual([true])
    expect(player.playing).toBe(false)
  })

  test('leaves a silence after each reading in repeat mode', async () => {
    void player.play(clips.slice(0, 2), { ...normal, echo: true })
    await vi.advanceTimersByTimeAsync(700)
    expect(heard).toEqual(['0', '0?'])
    await vi.advanceTimersByTimeAsync(4000)
    expect(heard).toEqual(['0', '0?', '1', '1?'])
    expect(ends).toEqual([true])
  })

  test('reads each segment the requested number of times', async () => {
    void player.play(clips.slice(0, 2), { ...normal, times: 2 })
    await vi.advanceTimersByTimeAsync(4000)
    expect(heard).toEqual(['0', '0', '1', '1'])
  })

  test('stops cleanly if the system cuts the sound', async () => {
    void player.play(clips, normal)
    await vi.advanceTimersByTimeAsync(200)
    FakeAudio.last.pause()
    await vi.advanceTimersByTimeAsync(100)
    expect(ends).toEqual([false])
    expect(player.playing).toBe(false)
  })

  test('stopping cancels the rest', async () => {
    void player.play(clips, normal)
    await vi.advanceTimersByTimeAsync(200)
    player.stop()
    await vi.advanceTimersByTimeAsync(3000)
    expect(heard).toEqual(['0'])
    expect(ends).toEqual([false])
  })

  test('two requests for the same sound load it once, and a failure can be retried', async () => {
    const fetching = vi.fn(() => Promise.resolve(new Response(new Blob(['x']))))
    vi.stubGlobal('fetch', fetching)
    await Promise.all([player.load('a.mp3'), player.load('a.mp3')])
    expect(fetching).toHaveBeenCalledTimes(1)
    fetching.mockImplementationOnce(() => Promise.reject(new Error('offline')))
    await expect(player.load('b.mp3')).rejects.toThrow('offline')
    fetching.mockImplementationOnce(() => Promise.resolve(new Response('<html>', { headers: { 'content-type': 'text/html' } })))
    await expect(player.load('b.mp3')).rejects.toThrow('file not found')
    await player.load('b.mp3')
    expect(fetching).toHaveBeenCalledTimes(4)
  })
})
