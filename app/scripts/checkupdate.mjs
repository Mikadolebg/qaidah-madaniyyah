// Before publishing: updates the published APK to the new one, with the code of the updater.
import { execSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { bytesToDownload } from './pieces.mjs'
import { github, RELEASES } from './problems.mjs'

const APK_NAME = 'qaidah-madaniyyah.apk'
const MB = 1_000_000

const digest = (path) => `sha256:${createHash('sha256').update(readFileSync(path)).digest('hex')}`

/** The APK people have now, kept between two runs. */
async function publishedApk(app) {
  const { tag_name: version, assets } = await github(`${RELEASES}/latest`)
  const asset = assets.find(({ name }) => name === APK_NAME)
  if (!asset) throw new Error(`${version} has no APK on GitHub`)
  const folder = join(app, 'node_modules', '.cache', 'qaidah')
  const path = join(folder, `${version}.apk`)
  if (existsSync(path) && digest(path) === asset.digest) return { version, path }
  console.log(`Downloading ${version} from GitHub`)
  const response = await fetch(asset.browser_download_url)
  if (!response.ok) throw new Error(`GitHub answered ${response.status} for ${version}`)
  mkdirSync(folder, { recursive: true })
  writeFileSync(path, Buffer.from(await response.arrayBuffer()))
  if (digest(path) !== asset.digest) throw new Error(`${version} was not downloaded correctly`)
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
