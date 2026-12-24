/**
 * Charge un fichier du livre. Quand un fichier manque, beaucoup d'hébergeurs répondent par la page
 * d'accueil avec un statut « 200 » : ce n'est pas le fichier demandé, donc c'est une erreur.
 */
export async function fetchFile(url: string): Promise<Response> {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${url} : HTTP ${response.status}`)
  if (response.headers.get('content-type')?.includes('text/html')) throw new Error(`${url} : fichier absent`)
  return response
}
