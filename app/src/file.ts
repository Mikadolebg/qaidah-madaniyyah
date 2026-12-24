/**
 * Loads a file of the book. When a file is missing, many hosts answer with the home page
 * and a 200 status. That is not the requested file, so it counts as an error.
 */
export async function fetchFile(url: string): Promise<Response> {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`)
  if (response.headers.get('content-type')?.includes('text/html')) throw new Error(`${url}: file not found`)
  return response
}
