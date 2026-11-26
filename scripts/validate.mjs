#!/usr/bin/env node
/**
 * Validate every plugin package in this repository and the root market index.
 *
 * The checks mirror what DSH actually enforces when it composes a bundle or
 * validates a format-1 market index, so a clean run means the package is shaped
 * correctly — not that the plugin's runtime behavior has been exercised.
 *
 * Usage:
 *   node scripts/validate.mjs
 *   node scripts/validate.mjs --source ../esp-dev-skill --plugin dsh-plugin-esp-dev-skill
 *
 * Exit code 1 when an error is found; warnings alone never fail the run.
 */

import { readFile, readdir, stat } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const PLUGINS_DIR = join(ROOT, 'plugins')
const INDEX_FILE = join(ROOT, 'market-index.json')
const SKILL_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const PACKAGE_NAME = /^(?:@[a-z0-9][a-z0-9._~-]*\/)?[a-z0-9][a-z0-9._~-]*$/
const SEMVER = /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*)?(?:\+[0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*)?$/
const COMMIT = /^[0-9a-f]{40}$/
const PATH_SEGMENT = /^[A-Za-z0-9._@+-]+$/

const errors = []
const warnings = []
const notes = []

/** Record a failure for one subject. */
function error(subject, message) {
  errors.push(`${subject}: ${message}`)
}

/** Record a non-fatal problem for one subject. */
function warn(subject, message) {
  warnings.push(`${subject}: ${message}`)
}

/** Read a file as UTF-8, or return undefined when it is missing. */
async function readText(path) {
  try {
    return await readFile(path, 'utf8')
  } catch {
    return undefined
  }
}

/** Whether a path is an existing regular file. */
async function isFile(path) {
  try {
    return (await stat(path)).isFile()
  } catch {
    return false
  }
}

/** Parse the command line flags this script understands. */
function parseArgs(argv) {
  const options = { source: undefined, plugin: undefined }
  for (let index = 0; index < argv.length; index += 1) {
    const flag = argv[index]
    if (flag === '--source') options.source = argv[++index]
    else if (flag === '--plugin') options.plugin = argv[++index]
  }
  return options
}

/** Check one locale file's display metadata. */
async function checkLocale(pluginDir, label, localePath, packageSkills) {
  const raw = await readText(localePath)
  if (raw === undefined) {
    error(label, 'locale/en.json is required')
    return undefined
  }
  let data
  try {
    data = JSON.parse(raw)
  } catch (cause) {
    error(label, `locale file is not valid JSON (${cause.message})`)
    return undefined
  }
  const meta = data?.meta
  if (typeof meta !== 'object' || meta === null) {
    error(label, 'locale file requires a "meta" object')
    return undefined
  }
  for (const field of ['title', 'description']) {
    const value = meta[field]
    if (typeof value !== 'string' || value.trim() === '') {
      error(label, `meta.${field} must be a non-empty string`)
    }
  }
  if (meta.title !== undefined && typeof meta.title === 'string' && meta.title.length > 40) {
    warn(label, `meta.title is ${meta.title.length} characters; Plugin Manager shows a short title`)
  }
  if (meta.detail !== undefined) {
    if (typeof meta.detail !== 'string' || !meta.detail.endsWith('.md')) {
      error(label, 'meta.detail must be a relative Markdown path')
    } else {
      const detailPath = join(pluginDir, meta.detail)
      if (!(await isFile(detailPath))) {
        error(label, `meta.detail points at a missing file: ${meta.detail}`)
      } else {
        const detail = await readText(detailPath)
        const images = [...detail.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)]
        if (images.length === 0) {
          warn(label, `${meta.detail} declares no image; the detail page is then just text`)
        }
        for (const [, src] of images) {
          if (/^https?:/u.test(src)) {
            warn(label, `${meta.detail} references a remote image, which the detail page cannot serve`)
            continue
          }
          const imagePath = join(dirname(detailPath), src)
          if (!(await isFile(imagePath))) {
            error(label, `${meta.detail} references a missing image: ${src}`)
            continue
          }
          const svg = await readText(imagePath)
          if (svg !== undefined) {
            if (/<script|<style|<foreignObject|<image\b/u.test(svg)) {
              error(label, `${src} uses script, style, foreignObject, or a remote image; the detail page rejects them`)
            }
            if (/<text\b/u.test(svg)) {
              warn(label, `${src} draws lettering with <text>; browsers may substitute a different font`)
            }
          }
        }
      }
    }
  } else if (localePath.endsWith(`${sep}en.json`)) {
    notes.push(`${label}: meta.detail is omitted, so the detail page falls back to README.md`)
  }
  return data
}

/** Check the plugin icon. */
async function checkIcon(pluginDir, manifest, label) {
  const iconField = typeof manifest.icon === 'string' ? manifest.icon : undefined
  const iconPath = iconField === undefined ? undefined : join(pluginDir, iconField)
  if (iconPath === undefined || !(await isFile(iconPath))) {
    error(label, `icon ${JSON.stringify(iconField)} does not exist`)
    return
  }
  if (!iconPath.toLowerCase().endsWith('.svg')) return
  const svg = await readText(iconPath)
  if (svg === undefined) {
    error(label, 'icon.svg cannot be read')
    return
  }
  if (!/viewBox="0 0 36 36"/u.test(svg)) {
    warn(label, 'icon should declare viewBox="0 0 36 36" for Plugin Manager row and card sizes')
  }
  for (const tag of ['script', 'style', 'text', 'image', 'foreignObject']) {
    if (new RegExp(`<${tag}\\b`, 'u').test(svg)) {
      error(label, `icon.svg must not use <${tag}>`)
    }
  }
}

/** Check one SKILL.md front matter block. */
async function checkSkill(pluginDir, skillDirName, label) {
  const skillFile = join(pluginDir, 'skills', skillDirName, 'SKILL.md')
  if (!(await isFile(skillFile))) {
    error(label, `missing skills/${skillDirName}/SKILL.md`)
    return
  }
  const raw = await readText(skillFile)
  const front = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/u.exec(raw ?? '')
  if (front === null) {
    error(label, `skills/${skillDirName}/SKILL.md has no YAML front matter`)
    return
  }
  const field = name => new RegExp(`^${name}\\s*:\\s*(.+)$`, 'mu').exec(front[1])?.[1]?.trim()
  const declared = field('name')?.replace(/^["'](.*)["']$/u, '$1')
  const description = field('description')
  if (declared === undefined || !SKILL_NAME.test(declared)) {
    error(label, `skills/${skillDirName}/SKILL.md front matter needs a kebab-case "name"`)
  } else if (declared !== skillDirName) {
    error(label, `skills/${skillDirName}/SKILL.md declares name "${declared}"; the directory must match`)
  }
  if (description === undefined || description === '' || /^[>|][+-]?$/u.test(description)) {
    const block = field('description') === undefined
    if (block) error(label, `skills/${skillDirName}/SKILL.md front matter needs a "description"`)
  }
  if (!(await isFile(join(pluginDir, 'skills', skillDirName, 'agents', 'openai.yaml')))) {
    warn(label, `skills/${skillDirName}/agents/openai.yaml is missing; Codex-family hosts then show no display name`)
  }
}

/** Check the bundle patch for an insert list. */
async function checkPatch(pluginDir, patchField, label) {
  const patchPath = join(pluginDir, patchField)
  if (!(await isFile(patchPath))) {
    error(label, `dsh.bundle.patch points at a missing file: ${patchField}`)
    return
  }
  const raw = (await readText(patchPath)) ?? ''
  const lines = raw.split(/\r?\n/u)
  const insertIndex = lines.findIndex(line => /^\s*-\s*insert:\s*$/u.test(line) || /^\s*insert:\s*$/u.test(line))
  if (insertIndex < 0) {
    error(label, 'cordis.patch.yml has no "insert:" list; a bare "- id:" only overrides an existing row')
    return
  }
  const inserted = lines.slice(insertIndex + 1).filter(line => /^\s+-\s*id:/u.test(line) || /^\s+id:/u.test(line))
  if (inserted.length === 0) error(label, 'cordis.patch.yml has no plugin row under "insert:"')
}

/** Check one plugin package. */
async function checkPlugin(pluginDirName, options) {
  const pluginDir = join(PLUGINS_DIR, pluginDirName)
  const label = `plugins/${pluginDirName}`
  if (options.plugin !== undefined && options.plugin !== pluginDirName) return undefined

  const manifestPath = join(pluginDir, 'package.json')
  const raw = await readText(manifestPath)
  if (raw === undefined) {
    error(label, 'package.json is missing')
    return undefined
  }
  let manifest
  try {
    manifest = JSON.parse(raw)
  } catch (cause) {
    error(label, `package.json is not valid JSON (${cause.message})`)
    return undefined
  }

  if (manifest.name !== pluginDirName) {
    error(label, `package.json name "${manifest.name}" must equal the directory name`)
  }
  if (typeof manifest.version !== 'string' || !SEMVER.test(manifest.version)) {
    error(label, 'package.json version must be an exact SemVer version')
  }
  if (manifest.type !== 'module') warn(label, 'package.json should set "type": "module"')
  if (typeof manifest.description !== 'string' || manifest.description.trim() === '') {
    error(label, 'package.json needs a description')
  }

  // Every declared entry point must exist on disk.
  const exportsField = manifest.exports
  const exportPaths = new Set()
  if (typeof exportsField === 'string') exportPaths.add(exportsField)
  if (exportsField !== null && typeof exportsField === 'object') {
    for (const value of Object.values(exportsField)) {
      if (typeof value === 'string' && !value.includes('*')) exportPaths.add(value)
    }
  }
  for (const entry of exportPaths) {
    if (!(await isFile(join(pluginDir, entry)))) error(label, `exports entry is missing on disk: ${entry}`)
  }
  for (const required of ['./locale/*.json', './icon']) {
    if (exportsField === null || typeof exportsField !== 'object' || !(required in exportsField)) {
      if (required === './icon' && typeof manifest.icon === 'string') continue
      error(label, `package.json exports must declare "${required}"`)
    }
  }
  if (manifest.main !== undefined && !(await isFile(join(pluginDir, manifest.main)))) {
    error(label, `main file is missing on disk: ${manifest.main}`)
  }
  if (manifest.icon === undefined && (exportsField === null || typeof exportsField !== 'object' || !('./icon' in exportsField))) {
    error(label, 'package.json needs an "icon" field or a "./icon" export')
  }

  // The bundle patch is what makes DSH treat this as a bundle.
  const bundlePatch = manifest.dsh?.bundle?.patch
  if (bundlePatch === undefined) {
    error(label, 'package.json needs dsh.bundle.patch; a package without it is not a bundle')
  } else if (typeof bundlePatch === 'string') {
    await checkPatch(pluginDir, bundlePatch, label)
  } else if (Array.isArray(bundlePatch)) {
    for (const patch of bundlePatch) await checkPatch(pluginDir, patch, label)
  } else {
    error(label, 'dsh.bundle.patch must be a path or a list of paths')
  }

  // Packed installs only carry what "files" lists.
  const files = Array.isArray(manifest.files) ? manifest.files : []
  for (const required of ['index.js', 'cordis.patch.yml', 'icon.svg', 'skills', 'locale/*.json']) {
    if (!files.includes(required)) {
      error(label, `"files" must include ${JSON.stringify(required)}, or a packed install omits it`)
    }
  }

  if (manifest.engines?.dsh !== undefined) {
    const range = manifest.engines.dsh
    if (typeof range !== 'string') {
      error(label, 'engines.dsh must be a string range')
    } else {
      notes.push(`${label}: engines.dsh = ${JSON.stringify(range)}`)
      checkPrereleaseRange(label, range)
    }
  }

  // Display metadata.
  const en = await checkLocale(pluginDir, label, join(pluginDir, 'locale', 'en.json'))
  await checkLocale(pluginDir, label, join(pluginDir, 'locale', 'zh.json'))
  if (en !== undefined && en.meta?.detail !== undefined && files.length > 0 && !files.includes('docs')) {
    error(label, '"files" must include "docs" when meta.detail is declared')
  }

  await checkIcon(pluginDir, manifest, label)

  // Bundled skills.
  const skillsRoot = join(pluginDir, 'skills')
  let skillDirs = []
  try {
    skillDirs = (await readdir(skillsRoot, { withFileTypes: true })).filter(entry => entry.isDirectory()).map(entry => entry.name)
  } catch {
    error(label, 'skills/ directory is missing')
  }
  if (skillDirs.length === 0) error(label, 'skills/ contains no skill directory')
  for (const skillDirName of skillDirs) await checkSkill(pluginDir, skillDirName, label)
  if (skillDirs.length > 1) {
    notes.push(`${label}: bundles ${skillDirs.length} skills; the catalog summary grows with each one`)
  }

  if (options.source !== undefined) await checkSync(resolve(options.source), pluginDir, skillDirs, label)

  return { name: manifest.name, version: manifest.version, icon: manifest.icon ?? './icon' }
}

/** Warn when a declared range cannot match a prerelease host. */
function checkPrereleaseRange(label, range) {
  const hasComparator = /[<>~^*]|\bx\b|\d/u.test(range)
  if (!hasComparator) return
  if (range.includes('-')) return
  warn(label, `engines.dsh "${range}" has no prerelease comparator, so it cannot match a prerelease DSH such as 0.2.2-rc.5`)
}

/** Compare a bundled skill with a standalone source tree. */
async function checkSync(sourceDir, pluginDir, skillDirs, label) {
  if (!existsSync(sourceDir)) {
    error(label, `--source directory does not exist: ${sourceDir}`)
    return
  }
  const target = skillDirs.length === 1 ? join(pluginDir, 'skills', skillDirs[0]) : undefined
  if (target === undefined) {
    error(label, '--source needs exactly one bundled skill directory')
    return
  }
  const differences = []
  await compareTrees(sourceDir, target, differences)
  if (differences.length > 0) {
    error(label, `bundled skill differs from ${sourceDir} in ${differences.length} path(s)`)
    for (const difference of differences.slice(0, 20)) notes.push(`${label}: ${difference}`)
  } else {
    notes.push(`${label}: bundled skill matches ${sourceDir}`)
  }
}

/** Collect path differences between two directory trees. */
async function compareTrees(left, right, differences, prefix = '') {
  const [leftEntries, rightEntries] = await Promise.all([listTree(left), listTree(right)])
  const all = new Set([...leftEntries.keys(), ...rightEntries.keys()])
  for (const name of [...all].sort()) {
    const leftEntry = leftEntries.get(name)
    const rightEntry = rightEntries.get(name)
    const shown = prefix === '' ? name : `${prefix}/${name}`
    if (leftEntry === undefined || rightEntry === undefined) {
      differences.push(`${shown}: only in ${leftEntry === undefined ? 'bundle' : 'source'}`)
      continue
    }
    if (leftEntry.isDirectory() !== rightEntry.isDirectory()) {
      differences.push(`${shown}: directory in one tree, file in the other`)
      continue
    }
    if (leftEntry.isDirectory()) {
      await compareTrees(join(left, name), join(right, name), differences, shown)
      continue
    }
    const [leftBytes, rightBytes] = await Promise.all([readFile(join(left, name)), readFile(join(right, name))])
    if (!leftBytes.equals(rightBytes)) differences.push(`${shown}: content differs`)
  }
}

/** Map directory entry names to their kind. */
async function listTree(dir) {
  const entries = new Map()
  let list
  try {
    list = await readdir(dir, { withFileTypes: true })
  } catch {
    return entries
  }
  for (const entry of list) {
    if (entry.name === '__pycache__' || entry.name.endsWith('.pyc')) continue
    entries.set(entry.name, entry)
  }
  return entries
}

/** Check one market entry against its package. */
async function checkMarket(index, plugins) {
  const label = 'market-index.json'
  if (index === null || typeof index !== 'object' || Array.isArray(index)) {
    error(label, 'must be a JSON object')
    return
  }
  if (index.format !== 1) error(label, 'format must be 1')
  if (typeof index.title !== 'object' || typeof index.title?.en !== 'string' || index.title.en.trim() === '') {
    error(label, 'title must be a localized object containing a non-empty "en"')
  }
  const categories = Object.keys(index.metadata?.categories ?? {})
  const labels = Object.keys(index.metadata?.labels ?? {})
  if (!Array.isArray(index.plugins)) {
    error(label, 'plugins must be an array')
    return
  }

  const indexed = new Map()
  index.plugins.forEach((plugin, position) => {
    const at = `plugins[${position}]`
    if (typeof plugin.name !== 'string' || !PACKAGE_NAME.test(plugin.name)) {
      error(label, `${at}.name must be a valid npm package name`)
      return
    }
    if (indexed.has(plugin.name)) error(label, `${at}.name duplicates ${plugin.name}`)
    indexed.set(plugin.name, plugin)
    if (plugin.author !== undefined && typeof plugin.author !== 'string') {
      error(label, `${at}.author must be a string, not an object`)
    }
    if (plugin.metadata?.category !== undefined && !categories.includes(plugin.metadata.category)) {
      error(label, `${at}.metadata.category references undeclared id ${JSON.stringify(plugin.metadata.category)}`)
    }
    for (const id of plugin.metadata?.labels ?? []) {
      if (!labels.includes(id)) error(label, `${at}.metadata.labels references undeclared id ${JSON.stringify(id)}`)
    }
    if (!Array.isArray(plugin.versions) || plugin.versions.length === 0) {
      error(label, `${at}.versions must be a non-empty array`)
      return
    }
    const seen = new Set()
    plugin.versions.forEach((version, versionPosition) => {
      const versionAt = `${at}.versions[${versionPosition}]`
      if (typeof version.version !== 'string' || !SEMVER.test(version.version)) {
        error(label, `${versionAt}.version must be an exact SemVer version`)
      } else if (seen.has(version.version)) {
        error(label, `${versionAt}.version duplicates ${version.version}`)
      } else {
        seen.add(version.version)
      }
      if (!Number.isInteger(version.publishTimestamp) || version.publishTimestamp < 0 || version.publishTimestamp >= 1e11) {
        error(label, `${versionAt}.publishTimestamp must be integer Unix seconds in [0, 10^11)`)
      }
      const source = version.source
      if (source?.type === 'git') {
        if (typeof source.url !== 'string' || !/^https:\/\/[^/]+\/[^/]+\/[^/]+/u.test(source.url)) {
          error(label, `${versionAt}.source.url must be a canonical https repository URL`)
        }
        if (typeof source.commit !== 'string' || !COMMIT.test(source.commit)) {
          error(label, `${versionAt}.source.commit must be a lowercase 40-hex commit SHA`)
        }
        if (source.path !== undefined) {
          const segments = source.path.split('/')
          if (segments.some(segment => segment === '' || segment === '.' || segment === '..' || !PATH_SEGMENT.test(segment))) {
            error(label, `${versionAt}.source.path must be a relative directory`)
          }
        }
      } else if (source?.type === 'npm') {
        if (source.registry !== undefined) {
          if (typeof source.registry !== 'string' || !/^https?:\/\//u.test(source.registry)) {
            error(label, `${versionAt}.source.registry must be an absolute http(s) URL`)
          }
        }
      } else {
        error(label, `${versionAt}.source.type must be "git" or "npm"`)
      }
      if (version.engines?.dsh !== undefined) {
        if (typeof version.engines.dsh !== 'string') error(label, `${versionAt}.engines.dsh must be a string`)
        else checkPrereleaseRange(label, version.engines.dsh)
      }
    })
    if (plugin.icon !== undefined) {
      if (typeof plugin.icon !== 'string') {
        error(label, `${at}.icon must be a string`)
      } else if (!plugin.icon.startsWith('data:')) {
        const match = /^https:\/\/raw\.githubusercontent\.com\/[^/]+\/[^/]+\/[^/]+\/(.+)$/u.exec(plugin.icon)
        if (match === null) {
          warn(label, `${at}.icon should be a raw.githubusercontent.com URL on the default branch`)
        } else if (!existsSync(join(ROOT, match[1]))) {
          error(label, `${at}.icon points at a repository path that does not exist: ${match[1]}`)
        }
      }
    }
    if (typeof plugin.repository?.directory === 'string' && !existsSync(join(ROOT, plugin.repository.directory))) {
      error(label, `${at}.repository.directory does not exist: ${plugin.repository.directory}`)
    }
  })

  // Every package in plugins/ must be listed, at the version it declares.
  for (const [name, manifest] of plugins) {
    const entry = indexed.get(name)
    if (entry === undefined) {
      error(label, `${name} is not listed in market-index.json`)
      continue
    }
    const versions = (entry.versions ?? []).map(version => version.version)
    if (!versions.includes(manifest.version)) {
      error(label, `${name} lists ${versions.join(', ') || 'no version'} but plugins/${name}/package.json declares ${manifest.version}`)
    }
    for (const version of entry.versions ?? []) {
      if (version.source?.type !== 'git') continue
      if (version.source.path !== `plugins/${name}`) {
        warn(label, `${name}@${version.version} source.path should be plugins/${name}`)
      }
    }
  }
}

/** Run every check and print the report. */
async function main() {
  const options = parseArgs(process.argv.slice(2))
  const entries = await readdir(PLUGINS_DIR, { withFileTypes: true }).catch(() => [])
  const pluginDirs = entries.filter(entry => entry.isDirectory()).map(entry => entry.name).sort()
  if (pluginDirs.length === 0) error('plugins/', 'contains no plugin directory')

  const plugins = new Map()
  for (const pluginDirName of pluginDirs) {
    const result = await checkPlugin(pluginDirName, options)
    if (result !== undefined) plugins.set(result.name, result)
  }

  if (options.plugin !== undefined) {
    notes.push(`checked one plugin: ${options.plugin}`)
  } else {
    const raw = await readText(INDEX_FILE)
    if (raw === undefined) {
      error('market-index.json', 'file is missing')
    } else {
      let index
      try {
        index = JSON.parse(raw)
      } catch (cause) {
        error('market-index.json', `not valid JSON (${cause.message})`)
      }
      if (index !== undefined) await checkMarket(index, plugins)
    }
  }

  for (const note of notes) console.log(`NOTE: ${note}`)
  for (const warning of warnings) console.log(`WARN: ${warning}`)
  for (const failure of errors) console.log(`ERROR: ${failure}`)
  const subject = options.plugin === undefined
    ? `${pluginDirs.length} plugin(s) + market index`
    : `plugin ${options.plugin}`
  if (errors.length > 0) {
    console.log(`FAILED: ${errors.length} error(s), ${warnings.length} warning(s) — ${subject}`)
    process.exitCode = 1
    return
  }
  console.log(`OK: ${subject} (${warnings.length} warning(s))`)
}

await main().catch(error => {
  console.error(`ERROR: ${error instanceof Error ? error.message : String(error)}`)
  process.exitCode = 1
})