import { beforeEach, describe, expect, test, vi } from 'vitest'

const SVG = '<!--paths:abcdefabcdef--><svg><image xlink:href="@0123456789ab"/><path d="@1"/><path d="M0 0"/></svg>'

describe('image d’une page', () => {
  let asked: string[]
  let revoked: string[]
  let broken: string
  let pageImage: (lang: 'fr' | 'ur', page: number) => Promise<string>

  beforeEach(async () => {
    vi.resetModules()
    asked = []
    revoked = []
    broken = ''
    let made = 0
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => `blob:${++made}`, revokeObjectURL: (url: string) => revoked.push(url) }))
    vi.stubGlobal('fetch', (url: string) => {
      asked.push(url)
      if (broken && url.includes(broken)) return Promise.resolve(new Response('', { status: 404 }))
      return Promise.resolve(new Response(url.endsWith('.json') ? '["M1","M2"]' : url.endsWith('.svg') ? SVG : 'x'))
    })
    ;({ pageImage } = await import('../src/pageimage'))
  })

  test('assemble la page, son dictionnaire et ses images', async () => {
    expect(await pageImage('fr', 24)).toBe('blob:1')
    expect(asked.sort()).toEqual(['./pages/fr/024.svg', './pages/fr/paths.abcdefabcdef.json', './pages/shared/0123456789ab.webp'])
  })

  test('ne recharge ni la même page, ni le dictionnaire de l’édition', async () => {
    await pageImage('fr', 24)
    await pageImage('fr', 24)
    await pageImage('fr', 25)
    expect(asked.filter((url) => url.endsWith('024.svg'))).toHaveLength(1)
    expect(asked.filter((url) => url.includes('paths.'))).toHaveLength(1)
  })

  test('libère les plus anciennes pages et connaît les fichiers des autres', async () => {
    const { piecesInUse } = await import('../src/pageimage')
    for (const page of [1, 2, 3, 4, 5]) await pageImage('fr', page)
    await Promise.resolve()
    expect(revoked).toEqual(['blob:1'])
    expect(piecesInUse().filter((url) => url.endsWith('.svg'))).toEqual(['./pages/fr/002.svg', './pages/fr/003.svg', './pages/fr/004.svg', './pages/fr/005.svg'])
    expect(piecesInUse()).toContain('./pages/fr/paths.abcdefabcdef.json')
  })

  test('signale un échec puis accepte un nouvel essai', async () => {
    broken = 'shared'
    await expect(pageImage('ur', 24)).rejects.toThrow('HTTP 404')
    broken = ''
    await expect(pageImage('ur', 24)).resolves.toMatch('blob:')
  })

  test('une page sans dictionnaire connu est refusée plutôt qu’affichée de travers', async () => {
    broken = 'paths.abcdefabcdef'
    await expect(pageImage('fr', 24)).rejects.toThrow('HTTP 404')
    const { dictionaryFile, fillPage } = await import('../src/pageimage')
    expect(() => dictionaryFile('<svg/>')).toThrow('Page sans dictionnaire')
    expect(() => fillPage('<path d="@9"/>', ['M0'], new Map())).toThrow('Morceau de page absent')
  })

  test('la couverture n’a pas besoin d’assemblage', async () => {
    expect(await pageImage('ur', 0)).toBe('./pages/ur/cover.webp')
    expect(asked).toEqual([])
  })
})
