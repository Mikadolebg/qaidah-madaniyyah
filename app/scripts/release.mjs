// Construit l'APK signé et publie la version sur GitHub. La marche à suivre est dans README.md.
import { execFileSync, execSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const REPO = 'Mikadolebg/qaidah-madaniyyah'
const APK_NAME = 'qaidah-madaniyyah.apk'
const app = resolve(import.meta.dirname, '..')
const out = join(app, 'release')
const publish = process.argv.includes('--publish')

const run = (command, cwd = app) => execSync(command, { cwd, stdio: 'inherit' })
const read = (command, ...args) => execFileSync(command, args, { cwd: app, encoding: 'utf8' }).trim()
const stop = (message) => {
  console.error(`\n${message}`)
  process.exit(1)
}

const { version } = JSON.parse(readFileSync(join(app, 'package.json'), 'utf8'))
const tag = `v${version}`
const notes = readFileSync(join(app, '..', 'CHANGELOG.md'), 'utf8').split(/^## /m).find((part) => part.startsWith(version))
if (!notes) stop(`CHANGELOG.md ne parle pas encore de la version ${version}.`)

if (publish) {
  if (read('git', 'status', '--porcelain')) stop('Des fichiers ne sont pas enregistrés dans git.')
  read('git', 'fetch', 'origin', '--tags')
  if (read('git', 'rev-parse', 'HEAD') !== read('git', 'rev-parse', 'origin/main')) stop('La branche main de GitHub n’est pas au même point : faire git push.')
  if (read('git', 'tag', '--list', tag)) stop(`La version ${version} est déjà publiée : changer le numéro dans package.json.`)
}

run('npm test')
run('npm run android')
run(process.platform === 'win32' ? '.\\gradlew.bat clean testGithubReleaseUnitTest assembleGithubRelease' : './gradlew clean testGithubReleaseUnitTest assembleGithubRelease', join(app, 'android'))

rmSync(out, { recursive: true, force: true })
mkdirSync(out)
const apk = join(out, APK_NAME)
copyFileSync(join(app, 'android/app/build/outputs/apk/github/release/app-github-release.apk'), apk)
const manifest = join(out, 'latest.json')
const sha256 = createHash('sha256').update(readFileSync(apk)).digest('hex')
writeFileSync(manifest, `${JSON.stringify({ version, size: statSync(apk).size, sha256 }, null, 2)}\n`)
const notesFile = join(out, 'notes.md')
writeFileSync(notesFile, notes.slice(notes.indexOf('\n')).trim())
console.log(`\n${apk}\n${readFileSync(manifest, 'utf8')}`)

if (publish) {
  // les fichiers sont envoyés d'abord, la version n'est visible qu'une fois complète
  read('gh', 'release', 'create', tag, apk, manifest, '--repo', REPO, '--target', read('git', 'rev-parse', 'HEAD'), '--title', `القاعدة المدنية ${version}`, '--notes-file', notesFile, '--latest')
  console.log(`Publié : https://github.com/${REPO}/releases/tag/${tag}`)
}
