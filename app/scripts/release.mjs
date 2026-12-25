// Builds the signed APK and publishes the version on GitHub. The steps are in README.md.
import { execFileSync, execSync, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { checkUpdate } from './checkupdate.mjs'
import { describePieces } from './pieces.mjs'
import { checkPlayBundle } from './playbundle.mjs'
import { PROBLEMS } from './problems.mjs'

const REPO = 'Mikadolebg/qaidah-madaniyyah'
const APK_NAME = 'qaidah-madaniyyah.apk'
const app = resolve(import.meta.dirname, '..')
const out = join(app, 'release')
const bundle = join(app, 'android/app/build/outputs/bundle/playRelease/app-play-release.aab')
const publish = process.argv.includes('--publish')
const play = publish || process.argv.includes('--play')

const run = (command, cwd = app) => execSync(command, { cwd, stdio: 'inherit' })
const start = (command) => new Promise((done, fail) => {
  spawn(command, { cwd: app, stdio: 'inherit', shell: true }).on('exit', (code) => (code === 0 ? done() : fail(new Error(`Failed: ${command}`))))
})
const read = (command, ...args) => execFileSync(command, args, { cwd: app, encoding: 'utf8' }).trim()
const stop = (message) => {
  console.error(`\n${message}`)
  process.exit(1)
}

const { version } = JSON.parse(readFileSync(join(app, 'package.json'), 'utf8'))
const tag = `v${version}`
const notes = readFileSync(join(app, '..', 'CHANGELOG.md'), 'utf8').split(/^## /m).find((part) => part.startsWith(version))
if (!notes) stop(`CHANGELOG.md does not mention version ${version} yet.`)

if (publish) {
  if (read('git', 'status', '--porcelain')) stop('Some files are not committed.')
  read('git', 'fetch', 'origin', '--tags')
  if (read('git', 'rev-parse', 'HEAD') !== read('git', 'rev-parse', 'origin/main')) stop('The main branch on GitHub is at a different commit: run git push.')
  if (read('git', 'tag', '--list', tag)) stop(`Version ${version} is already published: change the number in package.json.`)
}

// both are waited for: stopping at the first failure would leave the other one running
const failed = (await Promise.allSettled([start('npm test'), start('npm run build')])).find(({ status }) => status === 'rejected')
if (failed) stop(failed.reason.message)
run('npx cap sync android')
// packaging again from scratch is enough: otherwise the file keeps gaps and grows. A published version starts from nothing, to be safe.
const steps = publish ? 'clean testGithubReleaseUnitTest assembleGithubRelease' : 'testGithubReleaseUnitTest :app:packageGithubRelease --rerun assembleGithubRelease'
run(`${process.platform === 'win32' ? '.\\gradlew.bat' : './gradlew'} ${steps}${play ? ' bundlePlayRelease' : ''}`, join(app, 'android'))

rmSync(out, { recursive: true, force: true })
mkdirSync(out)
const apk = join(out, APK_NAME)
copyFileSync(join(app, 'android/app/build/outputs/apk/github/release/app-github-release.apk'), apk)
const manifest = join(out, 'latest.json')
const content = readFileSync(apk)
const sha256 = createHash('sha256').update(content).digest('hex')
writeFileSync(manifest, `${JSON.stringify({ version, size: content.length, sha256 }, null, 2)}\n`)
const pieces = join(out, `${APK_NAME}.pieces`)
writeFileSync(pieces, describePieces(content))
const counters = Object.entries(PROBLEMS).map(([name, meaning]) => {
  writeFileSync(join(out, name), `${meaning}\nThe app downloads this file when that happens, only so that GitHub counts it.\n`)
  return join(out, name)
})
const notesFile = join(out, 'notes.md')
writeFileSync(notesFile, notes.slice(notes.indexOf('\n')).trim())
console.log(`\n${apk}\n${readFileSync(manifest, 'utf8')}`)

if (play) {
  try {
    checkPlayBundle(readFileSync(bundle), content, version)
  } catch (error) {
    stop(`The Google Play file is not usable, so nothing was published.\n${error.message}`)
  }
}

await checkUpdate(app, out).catch((error) => stop(`Updating from the published version could not be verified, so nothing was published.\n${error.message}`))

if (publish) {
  // files are uploaded first; the release only shows up once complete
  read('gh', 'release', 'create', tag, apk, pieces, ...counters, manifest, '--repo', REPO, '--target', read('git', 'rev-parse', 'HEAD'), '--title', `Qaidah Madaniyyah ${version}`, '--notes-file', notesFile, '--latest')
  console.log(`Published: https://github.com/${REPO}/releases/tag/${tag}`)
}

if (play) {
  // last, so that this folder only ever holds a file that passed every check
  const folder = join(app, 'play')
  const target = join(folder, `qaidah-madaniyyah-${version}${publish ? '' : '-test'}.aab`)
  if (publish) rmSync(folder, { recursive: true, force: true })
  mkdirSync(folder, { recursive: true })
  copyFileSync(bundle, target)
  console.log(`${publish ? 'For Google Play' : 'Google Play file, only to try it'}: ${target}`)
}
