// Shows how often updates failed. When something goes wrong, the app downloads a tiny file
// of the release, and GitHub counts the downloads. Nothing else is sent.
import { pathToFileURL } from 'node:url'

const RELEASES = 'https://api.github.com/repos/Mikadolebg/qaidah-madaniyyah/releases'

/** Files counted, published with each version. UpdaterPlugin.java downloads them. */
export const PROBLEMS = {
  'problem-rebuild.txt': 'The app could not rebuild this version from the installed one, so it downloaded all of it.',
  'problem-install.txt': 'Android refused to install this version.',
}

async function github(url) {
  const response = await fetch(url, { headers: { accept: 'application/vnd.github+json' } })
  if (response.status === 403) throw new Error('GitHub only answers 60 of these requests an hour: try again later.')
  if (!response.ok) throw new Error(`GitHub answered ${response.status} for ${url}`)
  return response.json()
}

/** One line per version, or nothing for versions published before the counters. */
export function report(releases) {
  return releases.flatMap(({ tag_name: tag, assets }) => {
    const count = (name) => assets.find((asset) => asset.name === name)?.download_count
    const [rebuild, install] = Object.keys(PROBLEMS).map(count)
    if (rebuild === undefined || install === undefined) return []
    return [`${tag}: update prepared ${count('qaidah-madaniyyah.apk.pieces') ?? 0} times, ${rebuild} rebuilds failed, ${install} installs refused`]
  })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const lines = report(await github(RELEASES))
  console.log(lines.join('\n') || 'No published version counts problems yet.')
}
