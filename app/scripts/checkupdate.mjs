// Before publishing: updates the published APK to the new one, with the code of the updater.
import { execSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { bytesToDownload } from './pieces.mjs'

// the same addresses as in the app; GitHub's API would refuse after 60 requests in an hour
const LATEST = 'https://github.com/Mikadolebg/qaidah-madaniyyah/releases/latest/download'
const APK_NAME = 'qaidah-madaniyyah.apk'
const MB = 1_000_000

const digest = (path) => createHash('sha256').update(readFileSync(path)).digest('hex')

async function download(name) {
  const response = await fetch(`${LATEST}/${name}`)
  if (!response.ok) throw new Error(`GitHub answered ${response.status} for ${name}`)
  return response
}

/** The APK people have now, kept between two runs. */
async function publishedApk(app) {
  const { version, sha256 } = await (await download('latest.json')).json()
  const folder = join(app, 'node_modules', '.cache', 'qaidah')
  const path = join(folder, `${version}.apk`)
  if (existsSync(path) && digest(path) === sha256) return { version, path }
  console.log(`Downloading ${version} from GitHub`)
  const response = await download(APK_NAME)
  rmSync(folder, { recursive: true, force: true })
  mkdirSync(folder, { recursive: true })
  writeFileSync(path, Buffer.from(await response.arrayBuffer()))
  if (digest(path) !== sha256) throw new Error(`${version} was not downloaded correctly`)
  return { version, path }
}

/** Throws if a phone could not go from the published version to the one in this folder. */
export async function checkUpdate(app, release) {
  const { version, path } = await publishedApk(app)
  const size = bytesToDownload(readFileSync(path), readFileSync(join(release, APK_NAME)))
  const gradle = process.platform === 'win32' ? '.\\gradlew.bat' : './gradlew'
  execSync(`${gradle} -q testGithubReleaseUnitTest --rerun --tests "*ReleaseTest" "-PqaidahPublished=${path}" "-PqaidahRelease=${release}" -PqaidahBytes=${size}`, { cwd: join(app, 'android'), stdio: 'inherit' })
  const result = readFileSync(join(app, 'android/app/build/test-results/testGithubReleaseUnitTest/TEST-org.qaidah.madaniyyah.ReleaseTest.xml'), 'utf8')
  if (!result.includes('tests="1" skipped="0"')) throw new Error('ReleaseTest did not run') // it skips itself without its two APKs
  console.log(`\nThe update from ${version} works: about ${Math.ceil(size / MB)} MB to download.`)
}
