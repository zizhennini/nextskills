/**
 * dsh-plugin-esp-dev-skill — Host entry.
 *
 * Registers one skill provider on `ctx.skills` for the bundled `esp-dev-skill`
 * catalog entry. The skill body routes an agent into the 41 Espressif
 * repository modules stored beside it under `skills/esp-dev-skill/`.
 *
 * The package is Host-only and dependency-free on purpose: it needs no build
 * step, so a Git install runs the file exactly as committed.
 *
 * @module dsh-plugin-esp-dev-skill
 */

import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

/** Precedence rank for packaged skill providers (`BUNDLED_SKILL_RANK`). */
const RANK = 600
/** Provider id; must equal `provider` on every candidate it returns. */
const PROVIDER = 'esp-dev-skill'
/** Kebab-case skill name; the registry rejects any other grammar. */
const SKILL_NAME = 'esp-dev-skill'
/** Skill directory shipped inside this package, without a trailing separator. */
const SKILL_DIR = fileURLToPath(new URL('./skills/esp-dev-skill/', import.meta.url)).replace(/[\\/]+$/u, '')
/** Instruction file read on catalog discovery and on each load. */
const SKILL_FILE = join(SKILL_DIR, 'SKILL.md')
/** Both the model and the human `/`-command surface may load this skill. */
const INVOCATION = { modelInvocable: true, userInvocable: true }
/** Skill names are lower-case ASCII words joined by single hyphens. */
const NAME_GRAMMAR = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/** Cordis plugin name. */
export const name = 'esp-dev-skill'
/** Skill registry used by the provider. */
export const inject = ['skills']

/**
 * Read a scalar or block scalar field out of YAML front matter.
 *
 * Only the front-matter shape this package ships is supported, which keeps the
 * bundle free of a YAML dependency. Nested maps such as `metadata:` are ignored.
 * @param yaml - front-matter body between the `---` fences.
 * @param key - top-level field name to read.
 * @returns the trimmed scalar value, or undefined when absent.
 */
function readScalar(yaml, key) {
  const lines = yaml.split(/\r?\n/u)
  const head = new RegExp(`^${key}\\s*:\\s*(.*)$`, 'u')
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]
    if (line.startsWith(' ') || line.startsWith('\t')) continue
    const match = head.exec(line)
    if (match === null) continue
    const inline = match[1].trim()
    // Block scalars (`>`, `>-`, `|`, `|-`) continue on the indented lines below.
    if (/^[>|][+-]?$/u.test(inline)) {
      const block = []
      for (const next of lines.slice(index + 1)) {
        if (next.length > 0 && !next.startsWith(' ') && !next.startsWith('\t')) break
        block.push(next.trim())
      }
      return block.join(inline.startsWith('|') ? '\n' : ' ').trim()
    }
    return inline === '' ? undefined : inline.replace(/^["'](.*)["']$/u, '$1')
  }
  return undefined
}

/**
 * Parse the shipped instruction file into catalog fields plus a body.
 * @param raw - complete `SKILL.md` text.
 * @param path - absolute path, used in errors.
 * @returns the declared name, description, optional when-to-use, and body.
 * @throws {Error} when the front matter is missing or declares an unusable name or description.
 */
function parseInstructionFile(raw, path) {
  const front = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/u.exec(raw)
  const yaml = front?.[1]
  if (yaml === undefined) throw new Error(`esp-dev-skill: ${path} has no YAML front matter`)
  const declaredName = readScalar(yaml, 'name') ?? SKILL_NAME
  if (!NAME_GRAMMAR.test(declaredName)) {
    throw new Error(`esp-dev-skill: ${path} declares invalid skill name "${declaredName}"`)
  }
  const description = readScalar(yaml, 'description')
  if (description === undefined || description.length === 0) {
    throw new Error(`esp-dev-skill: ${path} has no description`)
  }
  const whenToUse = readScalar(yaml, 'whenToUse') ?? readScalar(yaml, 'when-to-use')
  return {
    name: declaredName,
    description,
    ...whenToUse === undefined ? {} : { whenToUse },
    content: raw.slice(front[0].length).trim(),
  }
}

/** Whether a read failure is permanent until the file changes. */
function persistentReadFailure(error) {
  const code = error instanceof Error && 'code' in error ? error.code : undefined
  return code === 'ENOENT' || code === 'ENOTDIR'
}

/**
 * Register the bundled `esp-dev-skill` provider on `ctx.skills`.
 * @param ctx - context carrying the skill registry and logger.
 */
export function apply(ctx) {
  /** Distinct failure already reported, so a broken checkout logs once. */
  let reported

  /**
   * Read and parse the instruction file.
   * @param signal - cancels the read when the caller aborts.
   * @returns the parsed skill, or a failure that may clear on a later read.
   */
  async function readSkill(signal) {
    let raw
    try {
      raw = await readFile(SKILL_FILE, { encoding: 'utf8', signal })
    } catch (error) {
      if (signal?.aborted === true) throw error
      return { ok: false, error, persistent: persistentReadFailure(error) }
    }
    try {
      return { ok: true, skill: parseInstructionFile(raw, SKILL_FILE) }
    } catch (error) {
      return { ok: false, error, persistent: true }
    }
  }

  /**
   * Report one distinct failure so a missing or malformed file is diagnosable.
   * @param error - the failure to report.
   */
  function report(error) {
    const failure = String(error)
    if (reported === failure) return
    reported = failure
    ctx.logger.warn(`esp-dev-skill: skill "${SKILL_NAME}" is unavailable: ${failure}`)
  }

  ctx.skills.registerProvider(control => ({
    name: PROVIDER,
    async list(options) {
      const read = await readSkill(options.signal)
      if (!read.ok) {
        report(read.error)
        // A missing file is authoritative; other failures keep discovery retryable.
        return { candidates: [], complete: read.persistent }
      }
      reported = undefined
      return [{
        name: read.skill.name,
        description: read.skill.description,
        ...read.skill.whenToUse === undefined ? {} : { whenToUse: read.skill.whenToUse },
        invocation: INVOCATION,
        provider: PROVIDER,
        source: 'custom',
        rank: RANK,
        path: SKILL_FILE,
        resourceBase: { kind: 'directory', path: SKILL_DIR },
        locator: SKILL_FILE,
      }]
    },
    async get(candidate, options) {
      const read = await readSkill(options.signal)
      if (!read.ok) {
        report(read.error)
        if (!read.persistent) throw read.error
        control.invalidate()
        return undefined
      }
      if (read.skill.name !== candidate.name) {
        control.invalidate()
        return undefined
      }
      const { rank: _rank, locator: _locator, ...summary } = candidate
      return { ...summary, content: read.skill.content }
    },
  }))
}