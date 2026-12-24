import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { Effects, EFFECT_MS } from '../src/effects'

interface Tone { from: number; start: number; stop: number }

const param = (set: (value: number) => void = () => {}) => ({ setValueAtTime: set, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} })

describe('quiz sounds', () => {
  let tones: Tone[]
  let resumed: number

  class FakeContext {
    state = 'suspended'
    currentTime = 5
    destination = {}
    resume() {
      resumed++
      this.state = 'running'
      return Promise.resolve()
    }
    createGain() {
      return { gain: param(), connect: (next: unknown) => next }
    }
    createOscillator() {
      const tone: Tone = { from: 0, start: 0, stop: 0 }
      tones.push(tone)
      return { type: '', frequency: param((value) => { tone.from = value }), connect: (next: unknown) => next, start: (at: number) => { tone.start = at }, stop: (at: number) => { tone.stop = at } }
    }
  }

  beforeEach(() => {
    tones = []
    resumed = 0
    vi.stubGlobal('AudioContext', FakeContext)
  })
  afterEach(() => vi.unstubAllGlobals())

  test('right goes up, wrong goes down and stays lower', async () => {
    const effects = new Effects()
    await effects.play('right')
    const right = tones.map((tone) => tone.from)
    tones = []
    await effects.play('wrong')
    const wrong = tones.map((tone) => tone.from)
    expect(right[1]).toBeGreaterThan(right[0])
    expect(wrong[1]).toBeLessThan(wrong[0])
    expect(Math.max(...wrong)).toBeLessThan(Math.min(...right))
  })

  test('each sound ends before the voice resumes', async () => {
    const effects = new Effects()
    for (const effect of ['right', 'wrong'] as const) await effects.play(effect)
    for (const tone of tones) {
      expect(tone.start).toBeGreaterThanOrEqual(5)
      expect((tone.stop - 5) * 1000).toBeLessThanOrEqual(EFFECT_MS)
    }
  })

  test('wakes the browser audio only once', async () => {
    const effects = new Effects()
    await effects.play('right')
    await effects.play('wrong')
    expect(resumed).toBe(1)
  })

  test('a sound that wakes up too late is dropped', async () => {
    let wake = (): void => {}
    vi.stubGlobal('AudioContext', class extends FakeContext {
      override resume() {
        return new Promise<void>((done) => { wake = done })
      }
    })
    const clock = vi.spyOn(performance, 'now').mockReturnValue(1000)
    const played = new Effects().play('wrong')
    clock.mockReturnValue(1600)
    wake()
    await played
    expect(tones).toEqual([])
    clock.mockRestore()
  })

  test('without Web Audio, the quiz goes on silently', async () => {
    vi.stubGlobal('AudioContext', undefined)
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    await expect(new Effects().play('right')).resolves.toBeUndefined()
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })
})
