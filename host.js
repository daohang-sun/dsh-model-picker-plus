/**
 * Host half of dsh-model-picker-plus.
 *
 * The main UI is the browser half (`client.js`): it shadows the composer's
 * `conversation.input.model` seat, switches reasoning effort and edits the
 * per-session context window. The session window is served by
 * `context-window.js` in this Host process; only its overrides live in the
 * plugin's own JSON store. The browser half also leases the model-capability
 * hints it needs in the `llm-pi-ai` settings namespace, so nothing is applied
 * while the plugin is unloaded.
 *
 * Settings edits only reach the profile that is running — DSH writes
 * `profiles/<active>/cordis.patch.yml`. CC Switch, however, keeps the same
 * provider block mirrored into every profile and refuses to write when two
 * copies differ, so an `llm-pi-ai` edit (such as the capability lease) makes
 * CC Switch report "provider differs between profiles".
 *
 * This half closes that gap: while the plugin is loaded it watches the active
 * profile's patch and copies the `llm-pi-ai` row (byte for byte) into the other
 * profiles that already carry that row. Both copies therefore stay identical and
 * CC Switch can keep managing the providers.
 */
import { existsSync, readdirSync, readFileSync, watch, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { installSessionWindow } from './context-window.js'

const ROW_ID = 'llm-pi-ai'
const PATCH = 'cordis.patch.yml'

/** The active profile directory, taken from the Host launch arguments. */
function activeProfileDir() {
  for (const arg of process.argv.slice(1)) {
    if (typeof arg !== 'string' || !arg.includes('profiles')) continue
    const normalized = arg.replace(/[\\/]+$/, '')
    if (!/[\\/]profiles[\\/][^\\/]+$/.test(normalized)) continue
    if (existsSync(join(normalized, PATCH))) return normalized
  }
  return undefined
}

/** Extract the `- id: llm-pi-ai` rows (text block) from a patch file. */
function extractRow(text) {
  const newline = text.includes('\r\n') ? '\r\n' : '\n'
  const lines = text.split(/\r?\n/)
  const start = lines.findIndex(line => line === `- id: ${ROW_ID}` || line.startsWith(`- id: ${ROW_ID} `))
  if (start < 0) return undefined
  let end = lines.length
  for (let i = start + 1; i < lines.length; i += 1) {
    if (/^-\s/.test(lines[i])) { end = i; break }
  }
  const block = lines.slice(start, end)
  while (block.length > 0 && block[block.length - 1] === '') block.pop()
  return { start, end, text: block.join(newline) + newline, newline }
}

/**
 * Copy the active profile's `llm-pi-ai` row into every other profile that has
 * one, keeping each file's other rows untouched.
 */
function mirrorRow(activeDir, log) {
  const activeFile = join(activeDir, PATCH)
  const source = readFileSync(activeFile, 'utf8')
  const block = extractRow(source)
  if (block === undefined) return
  const profilesRoot = dirname(activeDir)
  let names
  try {
    names = readdirSync(profilesRoot, { withFileTypes: true })
      .filter(entry => entry.isDirectory())
      .map(entry => entry.name)
  } catch {
    return
  }
  for (const name of names) {
    const otherDir = join(profilesRoot, name)
    if (otherDir === activeDir) continue
    const otherFile = join(otherDir, PATCH)
    if (!existsSync(otherFile)) continue
    let other
    try { other = readFileSync(otherFile, 'utf8') } catch { continue }
    const target = extractRow(other)
    if (target === undefined) continue
    if (other === source) continue
    const lines = other.split(/\r?\n/)
    const rebuilt = [...lines.slice(0, target.start), ...block.text.split(/\r?\n/).slice(0, -1), ...lines.slice(target.end)].join(block.newline) + block.newline
    if (rebuilt === other) continue
    try {
      writeFileSync(otherFile, rebuilt, 'utf8')
      log(`mirrored ${ROW_ID} -> ${name}`)
    } catch (error) {
      log(`mirror to ${name} failed: ${error && error.message}`)
    }
  }
}

export function apply(ctx) {
  const log = message => console.info(`[dsh-model-picker-plus] ${message}`)

  // Session-scoped context window: active in every profile (the mirroring
  // half below needs a profile directory, this half does not).
  try {
    installSessionWindow(ctx, log)
  } catch (error) {
    log(`session window setup failed: ${error && error.message !== undefined ? error.message : String(error)}`)
  }

  const activeDir = activeProfileDir()
  log(`apply pid=${process.pid} active=${activeDir === undefined ? 'unknown' : activeDir}`)
  if (activeDir === undefined) return

  // Bring copies together once at activation, then keep them in step.
  try { mirrorRow(activeDir, log) } catch (error) { log(`initial mirror failed: ${error && error.message}`) }

  let timer = null
  let watcher
  try {
    watcher = watch(join(activeDir, PATCH), { persistent: false }, () => {
      if (timer !== null) clearTimeout(timer)
      timer = setTimeout(() => {
        timer = null
        try { mirrorRow(activeDir, log) } catch (error) { log(`mirror failed: ${error && error.message}`) }
      }, 400)
    })
    watcher.on('error', () => {})
  } catch (error) {
    log(`watch failed: ${error && error.message}`)
  }

  // Stop watching when the plugin unloads, so a disabled plugin cannot keep
  // mirroring (or writing) from a stale module instance.
  const dispose = () => {
    if (timer !== null) {
      clearTimeout(timer)
      timer = null
    }
    if (watcher !== undefined) {
      try { watcher.close() } catch { /* already closed */ }
      watcher = undefined
    }
  }
  if (ctx !== undefined && ctx !== null && typeof ctx.effect === 'function') {
    ctx.effect(() => dispose)
  } else if (ctx !== undefined && ctx !== null && typeof ctx.on === 'function') {
    ctx.on('dispose', dispose)
  }
}
