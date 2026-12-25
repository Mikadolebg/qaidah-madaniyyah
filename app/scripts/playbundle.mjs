// The Google Play file and the APK on GitHub come from the same code. This checks that they hold
// the same book, and that the Google Play one contains nothing Google forbids.
import { inflateRawSync } from 'node:zlib'
import { packedFiles } from './pieces.mjs'

/** What only the APK on GitHub may contain: Google Play does not let apps update themselves. */
const FORBIDDEN = ['UpdaterPlugin', 'REQUEST_INSTALL_PACKAGES', 'UPDATE_PACKAGES_WITHOUT_USER_ACTION']

/** Checksums of the pages, sounds and texts. */
const site = (files, folder) =>
  new Map(files.filter(({ name }) => name.startsWith(folder)).map(({ name, crc }) => [name.slice(folder.length), crc]))

export function checkPlayBundle(bundle, apk, version) {
  const files = packedFiles(bundle)
  const open = ({ compressed, start, end }) => (compressed ? inflateRawSync(bundle.subarray(start, end)) : bundle.subarray(start, end))
  const manifest = files.find(({ name }) => name === 'base/manifest/AndroidManifest.xml')
  const code = files.filter(({ name }) => /^base\/dex\/.*\.dex$/.test(name))
  if (!manifest || !code.length) throw new Error('This is not an app bundle.')
  if (!open(manifest).includes(version)) throw new Error(`The bundle is not version ${version}.`)
  for (const file of [manifest, ...code]) {
    const found = FORBIDDEN.find((word) => open(file).includes(word))
    if (found) throw new Error(`${file.name} contains ${found}, which Google Play forbids.`)
  }
  const [here, there] = [site(files, 'base/assets/public/'), site(packedFiles(apk), 'assets/public/')]
  const different = [...new Set([...here.keys(), ...there.keys()])].filter((name) => here.get(name) !== there.get(name))
  if (!here.size || different.length) throw new Error(`The two apps do not hold the same files: ${different.slice(0, 5).join(', ') || 'no file at all'}`)
}
