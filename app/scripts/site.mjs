// Builds the website and publishes it on GitHub Pages. The address is the name of the repository
// that holds the built files, so they are kept apart from the code.
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'

const REPO = 'Mikadolebg/rules-of-medina'
const SITE = 'https://mikadolebg.github.io/rules-of-medina/'
const SOURCE = 'https://github.com/Mikadolebg/qaidah-madaniyyah'
const GO_LIVE_MINUTES = 10
const app = resolve(import.meta.dirname, '..')
const dist = join(app, 'dist')
// the history of the published files. If it is missing, it is downloaded again
const history = join(app, '.site.git')

const stop = (message) => {
  console.error(`\n${message}`)
  process.exit(1)
}
const start = (command) => new Promise((done, fail) => {
  spawn(command, { cwd: app, stdio: 'inherit', shell: true }).on('exit', (code) => (code === 0 ? done() : fail(new Error(`Failed: ${command}`))))
})
const code = (...args) => execFileSync('git', args, { cwd: app, encoding: 'utf8' }).trim()
const SIGN_IN = ['-c', 'credential.helper=', '-c', 'credential.helper=!gh auth git-credential']
const site = (args, input) =>
  execFileSync('git', [...SIGN_IN, '--git-dir', history, '--work-tree', dist, ...args], { cwd: app, encoding: 'utf8', input, stdio: ['pipe', 'pipe', 'inherit'], maxBuffer: 2 ** 26 }).trim()

if (code('status', '--porcelain')) stop('Some files are not committed.')
code('fetch', 'origin')
const commit = code('rev-parse', 'HEAD')
if (commit !== code('rev-parse', 'origin/main')) stop('The main branch on GitHub is at a different commit: run git push.')

// both are waited for: stopping at the first failure would leave the other one running
const failed = (await Promise.allSettled([start('npm test'), start('npm run build')])).find(({ status }) => status === 'rejected')
if (failed) stop(failed.reason.message)

if (!existsSync(history)) site(['init', '--quiet', '--initial-branch=main'])
const settings = {
  'core.autocrlf': 'false', // files are published exactly as they were built
  'user.name': code('config', 'user.name'),
  'user.email': code('config', 'user.email'),
}
for (const [name, value] of Object.entries(settings)) site(['config', name, value])
const remote = `https://github.com/${REPO}.git`
if (site(['ls-remote', '--heads', remote, 'main'])) {
  site(['fetch', '--quiet', '--depth=1', remote, '+main:refs/remotes/origin/main'])
  site(['reset', '--quiet', '--soft', 'refs/remotes/origin/main'])
}

site(['add', '--all', '--force', '.'])
// not in dist/, which is also copied into the Android app
const extra = {
  '.nojekyll': '', // GitHub publishes the files as they are
  'README.md': `# Qaidah Madaniyyah, the website\n\nLearn to read Arabic by tapping a letter and hearing it: **<${SITE}>**\n\nThis repository only holds the built files. The code, the Android app and the place to report a mistake are in [qaidah-madaniyyah](${SOURCE}).\n`,
}
for (const [name, content] of Object.entries(extra)) {
  site(['update-index', '--add', '--cacheinfo', `100644,${site(['hash-object', '-w', '--stdin'], content)},${name}`])
}

if (site(['diff', '--cached', '--name-only'])) {
  site(['commit', '--quiet', '-m', `Site built from ${SOURCE}/commit/${commit}`])
} else console.log('Nothing changed since the last time.')
// even when nothing changed: the last push may have failed
site(['push', remote, 'HEAD:main'])

// sw.js contains a hash of the pages, sounds and scripts. Once these two are the same online, the new site is there
const expected = ['index.html', 'sw.js'].map((name) => ({ name, content: readFileSync(join(dist, name), 'utf8') }))
const isLive = async () => {
  try {
    const same = await Promise.all(expected.map(async ({ name, content }) => {
      const response = await fetch(`${SITE}${name}?${Date.now()}`)
      return response.ok && (await response.text()) === content
    }))
    return same.every(Boolean)
  } catch {
    return false // no connection for a moment: asked again
  }
}
const limit = Date.now() + GO_LIVE_MINUTES * 60_000
while (!(await isLive())) {
  if (Date.now() > limit) stop(`The files were sent, but the site has not changed after ${GO_LIVE_MINUTES} minutes. See https://github.com/${REPO}/deployments`)
  await wait(10_000)
}
console.log(`\nOnline: ${SITE}`)
