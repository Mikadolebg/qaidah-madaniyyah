import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { PROBLEMS, report } from '../scripts/problems.mjs'

test('the app downloads the counters that are published', () => {
  const plugin = readFileSync('android/app/src/github/java/org/qaidah/madaniyyah/UpdaterPlugin.java', 'utf8')
  expect(plugin.match(/problem-\w+\.txt/g)).toEqual(Object.keys(PROBLEMS)) // otherwise the counts would stay at 0
})

test('reports the versions that have counters', () => {
  const assets = (counts) => Object.entries(counts).map(([name, download_count]) => ({ name, download_count }))
  expect(report([
    { tag_name: 'v1.0.1', assets: assets({ 'qaidah-madaniyyah.apk.pieces': 250, 'problem-rebuild.txt': 3, 'problem-install.txt': 0 }) },
    { tag_name: 'v1.0.0', assets: assets({ 'qaidah-madaniyyah.apk': 12, 'latest.json': 4 }) },
  ])).toEqual(['v1.0.1: update prepared 250 times, 3 rebuilds failed, 0 installs refused'])
})
