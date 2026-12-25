import { crc32, deflateRawSync } from 'node:zlib'
import { expect, test } from 'vitest'
import { checkPlayBundle } from '../scripts/playbundle.mjs'

/** A small archive, compressed like an app bundle. */
function archive(contents) {
  const locals = []
  const list = []
  let at = 0
  for (const [name, text] of Object.entries(contents)) {
    const data = deflateRawSync(Buffer.from(text))
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(name.length, 26)
    const entry = Buffer.alloc(46)
    entry.writeUInt32LE(0x02014b50, 0)
    entry.writeUInt16LE(8, 10)
    entry.writeUInt32LE(crc32(text), 16)
    entry.writeUInt32LE(data.length, 20)
    entry.writeUInt16LE(name.length, 28)
    entry.writeUInt32LE(at, 42)
    locals.push(local, Buffer.from(name), data)
    list.push(entry, Buffer.from(name))
    at += local.length + name.length + data.length
  }
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(Object.keys(contents).length, 10)
  end.writeUInt32LE(at, 16)
  return Buffer.concat([...locals, ...list, end])
}

const apk = archive({ 'classes.dex': 'UpdaterPlugin', 'assets/public/index.html': 'book', 'assets/public/audio/a.mp3': 'ba' })
const bundle = (changes = {}) => archive({
  'base/manifest/AndroidManifest.xml': 'version 1.0.2 INTERNET',
  'base/dex/classes.dex': 'MainActivity',
  'base/assets/public/index.html': 'book',
  'base/assets/public/audio/a.mp3': 'ba',
  ...changes,
})

test('accepts a Google Play file made from the same version as the APK', () => {
  expect(() => checkPlayBundle(bundle(), apk, '1.0.2')).not.toThrow()
})

test.each([
  ['the updater', { 'base/dex/classes2.dex': 'org.qaidah.madaniyyah.UpdaterPlugin' }, 'UpdaterPlugin'],
  ['a permission to install apps', { 'base/manifest/AndroidManifest.xml': '1.0.2 REQUEST_INSTALL_PACKAGES' }, 'REQUEST_INSTALL_PACKAGES'],
  ['another version', { 'base/manifest/AndroidManifest.xml': '1.0.1' }, 'not version 1.0.2'],
  ['another sound', { 'base/assets/public/audio/a.mp3': 'bi' }, 'audio/a.mp3'],
  ['one page too many', { 'base/assets/public/pages/1.svg': 'x' }, 'pages/1.svg'],
])('refuses a Google Play file with %s', (_, changes, message) => {
  expect(() => checkPlayBundle(bundle(changes), apk, '1.0.2')).toThrow(message)
})

test('refuses the APK in place of the Google Play file', () => {
  expect(() => checkPlayBundle(apk, apk, '1.0.2')).toThrow('not an app bundle')
})
