import { beforeEach, describe, expect, test, vi } from 'vitest'
import { updatePanel } from '../src/updatepanel'
import { isNewer, readRelease, Updates, type UpdaterPlugin, type UpdateState } from '../src/updates'

const sha256 = 'a'.repeat(64)
const manifest = (version: string) => JSON.stringify({ version, size: 141_000_000, sha256 })

describe('published version', () => {
  test('compares numbers, not text', () => {
    expect(isNewer('1.0.1', '1.0.0')).toBe(true)
    expect(isNewer('1.10.0', '1.9.9')).toBe(true)
    expect(isNewer('2.0.0', '1.99.99')).toBe(true)
    expect(isNewer('1.0.0', '1.0.0')).toBe(false)
    expect(isNewer('1.0.9', '1.1.0')).toBe(false)
    expect(isNewer('1.0.1', '1.0')).toBe(true)
  })

  test('refuses an incomplete or malicious description', () => {
    expect(readRelease(manifest('1.2.3'))).toEqual({ version: '1.2.3', size: 141_000_000, sha256 })
    for (const bad of [{ version: '../x', size: 1, sha256 }, { version: '1.0', size: 1, sha256 }, { version: '1.0.0', size: 0, sha256 }, { version: '1.0.0', size: 1, sha256: 'x' }, {}])
      expect(() => readRelease(JSON.stringify(bad))).toThrow()
    expect(() => readRelease('<html>')).toThrow()
  })
})

describe('update', () => {
  let steps: UpdateState['step'][]
  let plugin: { [K in keyof UpdaterPlugin]: ReturnType<typeof vi.fn> }
  let events: Record<string, (value?: unknown) => void>
  let updates: Updates

  beforeEach(() => {
    steps = []
    events = {}
    plugin = {
      latest: vi.fn(async () => ({ manifest: manifest('1.0.1'), metered: false })),
      prepared: vi.fn(async () => ({ ready: false })),
      download: vi.fn(async () => {}),
      install: vi.fn(async () => {}),
      addListener: vi.fn(async (name: string, listener: () => void) => { events[name] = listener }),
    }
    updates = new Updates(plugin as unknown as UpdaterPlugin, '1.0.0', (state) => steps.push(state.step))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  test('the button checks without downloading, then each step waits for the user', async () => {
    await updates.check()
    expect(plugin.download).not.toHaveBeenCalled()
    expect(updates.waiting).toBe(true)
    await updates.download()
    await updates.install()
    expect(steps).toEqual(['checking', 'available', 'downloading', 'ready', 'installing', 'ready'])
    expect(plugin.install).toHaveBeenCalledWith({ version: '1.0.1' })
  })

  test('announces what is really downloaded, or the whole app when Android cannot tell', async () => {
    plugin.prepared.mockResolvedValue({ ready: false, download: 3_100_000 })
    await updates.check()
    expect(plugin.prepared).toHaveBeenCalledWith({ version: '1.0.1', size: 141_000_000 })
    expect(updatePanel(updates, 'en').querySelector('button')?.textContent).toBe('Download (4 MB)')
    await updates.download()
    expect(plugin.download).toHaveBeenCalledWith({ version: '1.0.1', size: 141_000_000, sha256, download: 3_100_000, wifiOnly: false })
    plugin.prepared.mockResolvedValue({ ready: false })
    await updates.check()
    expect(updatePanel(updates, 'en').querySelector('button')?.textContent).toBe('Download (141 MB)')
  })

  test('says when everything is up to date', async () => {
    plugin.latest.mockResolvedValue({ manifest: manifest('1.0.0'), metered: false })
    await updates.check()
    expect(updates.state.step).toBe('current')
    expect(updates.waiting).toBe(false)
  })

  test('at launch, downloads over Wi-Fi but never installs by itself', async () => {
    expect(await updates.atLaunch()).toBe(false)
    expect(updates.state.step).toBe('ready')
    expect(plugin.download).toHaveBeenCalledWith(expect.objectContaining({ version: '1.0.1', wifiOnly: true }))
    expect(plugin.install).not.toHaveBeenCalled()
  })

  test('at launch, downloads nothing over mobile data', async () => {
    plugin.latest.mockResolvedValue({ manifest: manifest('1.0.1'), metered: true })
    expect(await updates.atLaunch()).toBe(false)
    expect(plugin.download).not.toHaveBeenCalled()
    expect(updates.state.step).toBe('available')
  })

  test('at launch, offers the version already downloaded', async () => {
    plugin.prepared.mockResolvedValue({ ready: true })
    expect(await updates.atLaunch()).toBe(true)
    expect(plugin.download).not.toHaveBeenCalled()
  })

  test('offline: silent at launch, a message when the user asked', async () => {
    plugin.latest.mockRejectedValue(new Error('offline'))
    await updates.atLaunch()
    expect(updates.state.step).toBe('idle')
    await updates.check()
    expect(updates.state.step).toBe('error')
  })

  test('when asked by hand, also downloads over mobile data', async () => {
    plugin.latest.mockResolvedValue({ manifest: manifest('1.0.1'), metered: true })
    await updates.check()
    await updates.download()
    expect(plugin.download).toHaveBeenCalledWith(expect.objectContaining({ wifiOnly: false }))
  })

  test('a ready version stays ready when the connection drops', async () => {
    await updates.atLaunch()
    plugin.latest.mockRejectedValue(new Error('offline'))
    await updates.atLaunch()
    expect(updates.state.step).toBe('ready')
  })

  test('an interrupted automatic download is still offered', async () => {
    plugin.download.mockRejectedValue(new Error('cut'))
    await updates.atLaunch()
    expect(updates.state.step).toBe('available')
  })

  test('after a failed download, the user can try again', async () => {
    plugin.download.mockRejectedValueOnce(new Error('cut'))
    await updates.check()
    await updates.download()
    expect(updates.state.step).toBe('error')
    await updates.download()
    expect(updates.state.step).toBe('ready')
  })

  test('reports a missing permission and a late failure from Android', async () => {
    await updates.check()
    await updates.download()
    plugin.install.mockRejectedValueOnce(Object.assign(new Error('no'), { code: 'NOT_ALLOWED' }))
    await updates.install()
    expect(updates.state.step).toBe('forbidden')
    await updates.install()
    events.failed()
    expect(updates.state.step).toBe('error')
  })

  test('follows progress and ignores duplicate requests', async () => {
    let finish = (): void => {}
    plugin.download.mockImplementation(() => new Promise<void>((done) => { finish = done }))
    await updates.check()
    const first = updates.download()
    void updates.download()
    void updates.check()
    events.progress({ percent: 42 })
    expect(updates.state).toMatchObject({ step: 'downloading', percent: 42 })
    finish()
    await first
    expect(plugin.download).toHaveBeenCalledTimes(1)
    expect(plugin.latest).toHaveBeenCalledTimes(1)
  })
})
