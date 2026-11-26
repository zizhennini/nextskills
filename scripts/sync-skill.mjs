#!/usr/bin/env node
/**
 * Mirror a standalone skill source tree into a plugin package.
 *
 * Keeping one copy of the skill source outside the plugin makes authoring easy,
 * but the plugin must ship a real copy because a Git install only carries the
 * package. This script copies the source over the bundled copy and removes
 * files that no longer exist upstream, so the two never drift silently.
 *
 * Usage:
 *   node scripts/sync-skill.mjs --from ../esp-dev-skill --to plugins/dsh-plugin-esp-dev-skill/skills/esp-dev-skill
 *
 * Follow it with: node scripts/validate.mjs
 */

import { copyFile, mkdir, readdir, rm } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
/** Build artifacts that never belong in a synchronized skill. */
const IGNORED = new Set(['__pycache__'])

/** Parse `--from` and `--to`. */
function parseArgs(argv) {
  const options = {}
  for (let index = 0; index < argv.length; index += 1) {
    const flag = argv[index]
    if (flag === '--from') options.from = argv[++index]
    else if (flag === '--to') options.to = argv[++index]
  }
  return options
}

/** Resolve a user path against the invocation directory, or the repo root. */
function resolveTarget(value) {
  const absolute = resolve(process.cwd(), value)
  return existsSync(absolute) && dirname(absolute) !== ROOT ? absolute : absolute
}

/** Recursively copy `from` onto `to`, returning the relative paths written. */
async function mirror(from, to, written, prefix = '') {
  await mkdir(to, { recursive: true })
  const entries = await readdir(from, { withFileTypes: true })
  const keep = new Set()
  for (const entry of entries) {
    if (entry.name === '.git' || IGNORED.has(entry.name) || entry.name.endsWith('.pyc')) continue
    keep.add(entry.name)
    const sourcePath = join(from, entry.name)
    const targetPath = join(to, entry.name)
    const shown = prefix === '' ? entry.name : `${prefix}/${entry.name}`
    if (entry.isDirectory()) {
      await mirror(sourcePath, targetPath, written, shown)
      continue
    }
    if (!entry.isFile()) continue
    await mkdir(dirname(targetPath), { recursive: true })
    await copyFile(sourcePath, targetPath)
    written.push(shown)
  }
  // Remove entries that the source no longer has.
  for (const entry of await readdir(to, { withFileTypes: true })) {
    if (keep.has(entry.name)) continue
    await rm(join(to, entry.name), { recursive: true, force: true })
  }
}

const options = parseArgs(process.argv.slice(2))
if (options.from === undefined || options.to === undefined) {
  console.error('usage: node scripts/sync-skill.mjs --from <source-dir> --to <plugin-skill-dir>')
  process.exitCode = 1
} else {
  const from = resolveTarget(options.from)
  const to = resolveTarget(options.to)
  if (!existsSync(from)) {
    console.error(`ERROR: source directory does not exist: ${from}`)
    process.exitCode = 1
  } else {
    const written = []
    await mirror(from, to, written)
    console.log(`synced ${written.length} file(s)`)
    console.log(`  from ${from}`)
    console.log(`  to   ${to}`)
    console.log(`  ${relative(ROOT, to).split(sep).join('/')} is now identical to the source`)
    console.log('next: node scripts/validate.mjs')
  }
}