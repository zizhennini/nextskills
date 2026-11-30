/**
 * dsh-plugin-nexlink-mcp — Host entry.
 *
 * NexLink is an ESP32-S3 wireless debugger whose repository ships a Model
 * Context Protocol server (mcp/mcp_server.py, 24 tools). This bundle mounts
 * that server through the DSH MCP client so an agent can read serial output,
 * inspect protocol captures, drive PWM/SPI/I2C, reset the target, and switch
 * the USB role.
 *
 * Everything is resolved from the running installation and from this package's
 * own location, so a linked checkout, an npm install, and a git install all
 * behave the same:
 *
 *   - the MCP server is `server/mcp_server.py` next to this file;
 *   - `@deepseek-ai/dsh-mcp-client` is resolved from the DSH installation;
 *   - the device file (`mcp_config.json`) lives in a writable data directory,
 *     never inside the package.
 *
 * @module dsh-plugin-nexlink-mcp
 */

import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const SERVER_SCRIPT = join(HERE, 'server', 'mcp_server.py')
const CLIENT_PACKAGE = ['@deepseek-ai', 'dsh-mcp-client']
const DATA_DIR_ENV = 'NEXLINK_MCP_DATA'
const PYTHON_ENV = 'NEXLINK_PYTHON'
const IP_ENV = 'NEXLINK_IP'
const CHECK_TIMEOUT_MS = 15_000

/** Cordis plugin name. */
export const name = 'nexlink-mcp'

/**
 * Directories that may hold the DSH installation, most specific first.
 * `DSH_INSTALL_DIR` covers CLI and Desktop launches; `process.resourcesPath`
 * covers the packaged Desktop app, whose `app.asar` sits under `resources`.
 * @returns {string[]} candidate installation roots
 */
function installCandidates() {
  const candidates = []
  if (process.env.DSH_INSTALL_DIR) candidates.push(process.env.DSH_INSTALL_DIR)
  if (typeof process.resourcesPath === 'string' && process.resourcesPath) {
    candidates.push(join(process.resourcesPath, 'app.asar'))
    candidates.push(join(process.resourcesPath, 'app'))
  }
  const execDir = dirname(process.execPath)
  candidates.push(join(execDir, 'resources', 'app.asar'))
  candidates.push(join(execDir, 'resources', 'app'))
  return candidates
}

/**
 * Resolve the installed `@deepseek-ai/dsh-mcp-client` package directory.
 * @returns {string | undefined} absolute package directory
 */
function resolveClientDir() {
  for (const root of installCandidates()) {
    const dir = join(root, 'node_modules', ...CLIENT_PACKAGE)
    if (existsSync(join(dir, 'package.json'))) return dir
  }
  return undefined
}

/**
 * Writable directory for the device file and the optional config file.
 * @returns {string} absolute path
 */
function resolveDataDir(config) {
  const explicit = config.dataDir ?? process.env[DATA_DIR_ENV]
  if (explicit) return explicit
  if (process.env.DSH_PROFILE_DIR) return join(process.env.DSH_PROFILE_DIR, '.nexlink-mcp')
  return join(homedir(), '.dsh', 'nexlink-mcp')
}

/**
 * Run the interpreter to confirm the two Python dependencies are importable.
 * @param {string} python - interpreter command
 * @returns {Promise<{ ok: boolean, detail: string }>}
 */
function checkDependencies(python) {
  return new Promise(resolve => {
    execFile(
      python,
      ['-c', 'import mcp, httpx; print("ok")'],
      { timeout: CHECK_TIMEOUT_MS, windowsHide: true },
      (error, stdout, stderr) => {
        if (error) {
          const detail = String(stderr || error.message).trim().split(/\r?\n/u).slice(-1)[0] ?? ''
          resolve({ ok: false, detail })
          return
        }
        resolve({ ok: stdout.includes('ok'), detail: '' })
      },
    )
  })
}

/**
 * Read `nexlink-mcp.json`, first from the data directory, then from beside this
 * package. The package-local copy exists so a checkout can be configured without
 * touching the profile; it is not shipped in the npm tarball.
 * @param {string} dataDir - data directory
 * @returns {Promise<Record<string, unknown>>} parsed settings, or {}
 */
async function readSettings(dataDir) {
  for (const candidate of [join(dataDir, 'nexlink-mcp.json'), join(HERE, 'nexlink-mcp.json')]) {
    try {
      const raw = await readFile(candidate, 'utf8')
      const parsed = JSON.parse(raw)
      if (typeof parsed === 'object' && parsed !== null) return parsed
    } catch {
      // Missing or unreadable: try the next location.
    }
  }
  return {}
}

/**
 * Pick the first interpreter that can import both dependencies.
 * @param {string} preferred - configured or default interpreter
 * @returns {Promise<{ python: string, detail: string } | { python: undefined, detail: string }>}
 */
async function pickInterpreter(preferred) {
  const candidates = [...new Set([preferred, 'python3', 'py'].filter(Boolean))]
  const failures = []
  for (const candidate of candidates) {
    const result = await checkDependencies(candidate)
    if (result.ok) return { python: candidate, detail: '' }
    failures.push(`${candidate}: ${result.detail || 'unavailable'}`)
  }
  // A missing executable is less informative than a real import error, so prefer
  // the latter when the report has both.
  const importError = failures.find(item => !/ENOENT/u.test(item))
  return { python: undefined, detail: importError ?? failures.join('; ') }
}

/**
 * Mount the MCP client against the bundled server once the environment is ready.
 * @param {import('@deepseek-ai/cordis').Context} ctx - plugin context
 * @param {Record<string, unknown>} config - bundle row configuration
 */
async function start(ctx, config) {
  const dataDir = resolveDataDir(config)
  const settings = await readSettings(dataDir)
  const merged = { ...settings, ...config }
  const preferred = String(merged.python ?? process.env[PYTHON_ENV] ?? 'python')
  const deviceIp = String(merged.deviceIp ?? process.env[IP_ENV] ?? '').trim()
  const serverName = String(merged.serverName ?? 'nexlink')
  // Overridable so a checkout of the upstream repository can be used instead of
  // the bundled copy; the default is this package's own server.
  const serverScript = String(merged.serverScript ?? SERVER_SCRIPT)

  const clientDir = resolveClientDir()
  if (clientDir === undefined) {
    ctx.logger.warn(
      'nexlink-mcp: could not locate @deepseek-ai/dsh-mcp-client in this DSH installation; '
      + 'NexLink tools are unavailable. Install or upgrade DSH, then re-enable this plugin.',
    )
    return
  }

  const interpreter = await pickInterpreter(preferred)
  if (interpreter.python === undefined) {
    ctx.logger.warn(
      `nexlink-mcp: no interpreter could import mcp and httpx (${interpreter.detail}); `
      + 'NexLink tools are unavailable. Run `pip install -r server/requirements.txt` with '
      + `the interpreter you want to use, then set "python" in ${join(dataDir, 'nexlink-mcp.json')}.`,
    )
    return
  }
  const python = interpreter.python

  await mkdir(dataDir, { recursive: true })
  const configFile = join(dataDir, 'mcp_config.json')
  if (deviceIp) {
    await writeFile(configFile, JSON.stringify({ ip: deviceIp }, null, 2), 'utf8')
  }

  const mod = await import(pathToFileURL(join(clientDir, 'lib', 'index.js')).href)
  const plugin = { ...mod, ...(mod.default ?? {}) }
  ctx.plugin(plugin, {
    serverName,
    transport: 'stdio',
    command: python,
    args: [serverScript],
    cwd: dataDir,
    env: {
      NEXLINK_CONFIG: configFile,
      NEXLINK_IP: deviceIp,
      PYTHONUTF8: '1',
      PYTHONIOENCODING: 'utf-8',
    },
    toolCallTimeoutMs: Number(merged.toolCallTimeoutMs ?? 120_000),
    failOnStartupError: false,
  })
  ctx.logger.info(
    `nexlink-mcp: mounted MCP server "${serverName}" from ${serverScript}`
    + (deviceIp ? ` (device ${deviceIp})` : ' (no device IP configured yet)'),
  )
}

/**
 * Register the NexLink MCP bridge.
 * @param {import('@deepseek-ai/cordis').Context} ctx - plugin context
 * @param {Record<string, unknown>} [config] - row configuration
 */
export function apply(ctx, config = {}) {
  if (config.enabled === false) return
  // Startup is asynchronous: the dependency probe runs an interpreter. A failure
  // logs one actionable warning instead of taking the plugin tree down.
  void start(ctx, config).catch(error => {
    ctx.logger.warn(`nexlink-mcp: startup failed: ${error instanceof Error ? error.message : String(error)}`)
  })
}
