// Lists what an APK is made of, so that installed apps download only what changed.
//
// Format, gzipped, big-endian: the number 1, then for each packed file
//   length + bytes found before it (names, dates, alignment: small and different in every version)
//   length + SHA-256 of its packed content
// The last one has a length of 0 and no hash. Recipe.java reads this.
import { createHash } from 'node:crypto'
import { gzipSync } from 'node:zlib'

// apps already installed only read format 1: after a change, they all download the whole APK once
const FORMAT = 1
const END_SIGNATURE = 0x06054b50
const END_BYTES = 22
const ENTRY_SIGNATURE = 0x02014b50
const ENTRY_BYTES = 46
const LOCAL_BYTES = 30

/** Name, checksum and place of each packed file, in file order. */
export function packedFiles(apk) {
  const end = apk.length - END_BYTES
  if (end < 0 || apk.readUInt32LE(end) !== END_SIGNATURE) throw new Error('Not an APK, or one that ends with a comment')
  const files = []
  let at = apk.readUInt32LE(end + 16)
  for (let left = apk.readUInt16LE(end + 10); left > 0; left--) {
    if (apk.readUInt32LE(at) !== ENTRY_SIGNATURE) throw new Error('Unreadable list of files')
    const local = apk.readUInt32LE(at + 42)
    const start = local + LOCAL_BYTES + apk.readUInt16LE(local + 26) + apk.readUInt16LE(local + 28)
    files.push({
      name: apk.toString('utf8', at + ENTRY_BYTES, at + ENTRY_BYTES + apk.readUInt16LE(at + 28)),
      crc: apk.readUInt32LE(at + 16),
      compressed: apk.readUInt16LE(at + 10) !== 0,
      start,
      end: start + apk.readUInt32LE(at + 20),
    })
    at += ENTRY_BYTES + apk.readUInt16LE(at + 28) + apk.readUInt16LE(at + 30) + apk.readUInt16LE(at + 32)
  }
  return files.filter((file) => file.end > file.start).sort((a, b) => a.start - b.start)
}

const sha256 = (content) => createHash('sha256').update(content).digest()

/** Bytes that an app already installed has to download to become this APK. */
export function bytesToDownload(installed, apk) {
  const known = new Set(packedFiles(installed).map(({ start, end }) => sha256(installed.subarray(start, end)).toString('hex')))
  return packedFiles(apk)
    .filter(({ start, end }) => !known.has(sha256(apk.subarray(start, end)).toString('hex')))
    .reduce((total, { start, end }) => total + end - start, 0)
}

const number = (value) => {
  const bytes = Buffer.alloc(4)
  bytes.writeUInt32BE(value)
  return bytes
}

export function describePieces(apk) {
  const files = packedFiles(apk)
  const between = (from, to) => {
    if (to < from) throw new Error('Two packed files overlap')
    return [number(to - from), apk.subarray(from, to)]
  }
  const parts = files.flatMap(({ start, end }, i) => [
    ...between(files[i - 1]?.end ?? 0, start),
    number(end - start),
    sha256(apk.subarray(start, end)),
  ])
  const rest = between(files.at(-1)?.end ?? 0, apk.length)
  return gzipSync(Buffer.concat([number(FORMAT), ...parts, ...rest, number(0)]), { level: 9 })
}
