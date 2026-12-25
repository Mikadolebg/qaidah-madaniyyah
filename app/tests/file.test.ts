import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { fetchFile } from '../src/file'

describe('files of the book', () => {
  const answers: (() => Promise<Response>)[] = []
  const asked = vi.fn(() => answers.shift()!())
  const lost = () => Promise.reject(new TypeError('Failed to fetch'))
  const status = (code: number) => () => Promise.resolve(new Response('x', { status: code }))

  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal('fetch', asked)
    asked.mockClear()
    answers.length = 0
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  test('asks again after a connection lost for a moment or a busy server', async () => {
    answers.push(lost, status(503), status(200))
    const file = fetchFile('a.svg')
    await vi.advanceTimersByTimeAsync(5000)
    expect((await file).status).toBe(200)
    expect(asked).toHaveBeenCalledTimes(3)
  })

  test('gives up after four tries, and at once without a connection', async () => {
    answers.push(lost, lost, lost, lost)
    const failed = expect(fetchFile('a.svg')).rejects.toThrow('Failed to fetch')
    await vi.advanceTimersByTimeAsync(6000)
    await failed
    expect(asked).toHaveBeenCalledTimes(4)
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    answers.push(lost, lost)
    await expect(fetchFile('a.svg')).rejects.toThrow('Failed to fetch')
    expect(asked).toHaveBeenCalledTimes(6)
  })

  test('a missing file is not asked twice', async () => {
    answers.push(status(404))
    await expect(fetchFile('a.svg')).rejects.toThrow('HTTP 404')
    expect(asked).toHaveBeenCalledTimes(1)
  })
})
