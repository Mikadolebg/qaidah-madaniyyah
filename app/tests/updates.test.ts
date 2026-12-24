import { beforeEach, describe, expect, test, vi } from 'vitest'
import { isNewer, readRelease, Updates, type UpdaterPlugin, type UpdateState } from '../src/updates'

const sha256 = 'a'.repeat(64)
const manifest = (version: string) => JSON.stringify({ version, size: 141_000_000, sha256 })

describe('version publiée', () => {
  test('compare les numéros, pas les textes', () => {
    expect(isNewer('1.0.1', '1.0.0')).toBe(true)
    expect(isNewer('1.10.0', '1.9.9')).toBe(true)
    expect(isNewer('2.0.0', '1.99.99')).toBe(true)
    expect(isNewer('1.0.0', '1.0.0')).toBe(false)
    expect(isNewer('1.0.9', '1.1.0')).toBe(false)
    expect(isNewer('1.0.1', '1.0')).toBe(true)
  })

  test('refuse une description incomplète ou piégée', () => {
    expect(readRelease(manifest('1.2.3'))).toEqual({ version: '1.2.3', size: 141_000_000, sha256 })
    for (const bad of [{ version: '../x', size: 1, sha256 }, { version: '1.0', size: 1, sha256 }, { version: '1.0.0', size: 0, sha256 }, { version: '1.0.0', size: 1, sha256: 'x' }, {}])
      expect(() => readRelease(JSON.stringify(bad))).toThrow()
    expect(() => readRelease('<html>')).toThrow()
  })
})

describe('mise à jour', () => {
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

  test('le bouton cherche sans télécharger, puis chaque étape attend l’utilisateur', async () => {
    await updates.check()
    expect(plugin.download).not.toHaveBeenCalled()
    expect(updates.waiting).toBe(true)
    await updates.download()
    await updates.install()
    expect(steps).toEqual(['checking', 'available', 'downloading', 'ready', 'installing', 'ready'])
    expect(plugin.install).toHaveBeenCalledWith({ version: '1.0.1' })
  })

  test('dit que tout est à jour', async () => {
    plugin.latest.mockResolvedValue({ manifest: manifest('1.0.0'), metered: false })
    await updates.check()
    expect(updates.state.step).toBe('current')
    expect(updates.waiting).toBe(false)
  })

  test('au lancement, télécharge en Wi-Fi mais n’installe jamais seule', async () => {
    expect(await updates.atLaunch()).toBe(false)
    expect(updates.state.step).toBe('ready')
    expect(plugin.download).toHaveBeenCalledWith(expect.objectContaining({ version: '1.0.1', wifiOnly: true }))
    expect(plugin.install).not.toHaveBeenCalled()
  })

  test('au lancement, ne télécharge rien sur les données mobiles', async () => {
    plugin.latest.mockResolvedValue({ manifest: manifest('1.0.1'), metered: true })
    expect(await updates.atLaunch()).toBe(false)
    expect(plugin.download).not.toHaveBeenCalled()
    expect(updates.state.step).toBe('available')
  })

  test('au lancement, propose la version déjà téléchargée', async () => {
    plugin.prepared.mockResolvedValue({ ready: true })
    expect(await updates.atLaunch()).toBe(true)
    expect(plugin.download).not.toHaveBeenCalled()
  })

  test('hors connexion : silence au lancement, message si l’on a demandé', async () => {
    plugin.latest.mockRejectedValue(new Error('hors ligne'))
    await updates.atLaunch()
    expect(updates.state.step).toBe('idle')
    await updates.check()
    expect(updates.state.step).toBe('error')
  })

  test('demandé à la main, le téléchargement marche aussi sur les données mobiles', async () => {
    plugin.latest.mockResolvedValue({ manifest: manifest('1.0.1'), metered: true })
    await updates.check()
    await updates.download()
    expect(plugin.download).toHaveBeenCalledWith(expect.objectContaining({ wifiOnly: false }))
  })

  test('une version prête le reste si l’on perd la connexion', async () => {
    await updates.atLaunch()
    plugin.latest.mockRejectedValue(new Error('hors ligne'))
    await updates.atLaunch()
    expect(updates.state.step).toBe('ready')
  })

  test('un téléchargement automatique coupé reste proposé', async () => {
    plugin.download.mockRejectedValue(new Error('coupé'))
    await updates.atLaunch()
    expect(updates.state.step).toBe('available')
  })

  test('après un téléchargement raté, on peut réessayer', async () => {
    plugin.download.mockRejectedValueOnce(new Error('coupé'))
    await updates.check()
    await updates.download()
    expect(updates.state.step).toBe('error')
    await updates.download()
    expect(updates.state.step).toBe('ready')
  })

  test('signale l’autorisation manquante et l’échec tardif d’Android', async () => {
    await updates.check()
    await updates.download()
    plugin.install.mockRejectedValueOnce(Object.assign(new Error('non'), { code: 'NOT_ALLOWED' }))
    await updates.install()
    expect(updates.state.step).toBe('forbidden')
    await updates.install()
    events.failed()
    expect(updates.state.step).toBe('error')
  })

  test('suit l’avancement et ignore les demandes en double', async () => {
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
