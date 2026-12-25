/** Waits before asking again when the connection drops for a moment. */
const RETRY_MS = [400, 1200, 3000] as const

const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms))

/** A lost connection or a busy server may be fine a second later; a missing file will not. */
async function ask(url: string): Promise<Response> {
  for (const pause of RETRY_MS) {
    const response = await fetch(url).catch(() => undefined)
    if (response && response.status < 500) return response
    if (!navigator.onLine) break // the page asks again when the connection is back
    await wait(pause)
  }
  return fetch(url)
}

/**
 * Loads a file of the book. When a file is missing, many hosts answer with the home page
 * and a 200 status. That is not the requested file, so it counts as an error.
 */
export async function fetchFile(url: string): Promise<Response> {
  const response = await ask(url)
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`)
  if (response.headers.get('content-type')?.includes('text/html')) throw new Error(`${url}: file not found`)
  return response
}
