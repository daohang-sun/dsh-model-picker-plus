/**
 * Session-scoped context window override for dsh-model-picker-plus.
 *
 * DSH 0.4 derives the context window from model-route metadata
 * (`llm.resolveModelInfo(provider, model).context.contextWindow`). Compaction
 * reads that inside its `agent/pre-step` listener, token-meter reads the
 * `request/context` event, and the request header carries the routed
 * `maxTokens`. This module overlays a per-session value on all three without
 * touching the model configuration:
 *
 *   1. `agent/pre-step` runs inside an AsyncLocalStorage scope carrying the
 *      session; `llm.resolveModelInfo` / `llm.prepareCall` wrappers swap in
 *      the session window while that scope is active (compaction, summaries).
 *   2. Session `requestContext()` / `append()` are wrapped so the
 *      `request/context` event (and therefore the UI ring) records the
 *      override, and `requestHeader()` clamps a routed `maxTokens` for the
 *      compaction decision when the session window is smaller than it.
 *   3. The UI reads/writes the override through a small authenticated
 *      same-origin route (`webServer.register`), persisted under
 *      `$DSH_HOME/model-picker-plus/session-windows.json`.
 *
 * The official compaction engine is never replaced; only the window it sees
 * changes. Removing the override (or disabling the plugin) leaves the model's
 * configured capacity in charge.
 */
import { AsyncLocalStorage } from 'node:async_hooks'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

const ROUTE_PATH = '/api/model-picker-plus/session-window'
const MIN_WINDOW = 65536
const MAX_WINDOW = 10_000_000
const STORE_VERSION = 1
const REQUEST_CONTEXT = 'request/context'
const als = new AsyncLocalStorage()

function logLine(value) {
  if (process.env.DSH_MODEL_PICKER_DEBUG !== '1') return
  try { process.stderr.write(`[dsh-model-picker-plus] ${String(value)}\n`) } catch { /* ignore */ }
}

function dshHome() {
  if (typeof process.env.DSH_HOME === 'string' && process.env.DSH_HOME.length > 0) return process.env.DSH_HOME
  const home = process.env.USERPROFILE ?? process.env.HOME ?? '.'
  return join(home, '.dsh')
}

function installMethod(owner, name, original, patched, restorers) {
  if (owner === null || owner === undefined) return false
  if (typeof original !== 'function') return false
  try {
    owner[name] = patched
    if (owner[name] === patched) {
      restorers.push(() => {
        try { if (owner[name] === patched) owner[name] = original } catch { /* ignore */ }
      })
      return true
    }
  } catch { /* try the prototype */ }
  try {
    const proto = Object.getPrototypeOf(owner)
    if (proto !== null && proto !== undefined && proto[name] === original) {
      proto[name] = patched
      if (proto[name] === patched) {
        restorers.push(() => {
          try { if (proto[name] === patched) proto[name] = original } catch { /* ignore */ }
        })
        return true
      }
    }
  } catch { /* give up */ }
  return false
}

/**
 * Install the host half of the session context window.
 * @param ctx - host root context.
 * @param log - diagnostic logger.
 */
export function installSessionWindow(ctx, log = () => {}) {
  const overrides = new Map()
  const file = join(dshHome(), 'model-picker-plus', 'session-windows.json')

  // Load persisted overrides. Invalid entries are dropped silently; a broken
  // file must never stop the plugin (and the model defaults stay in charge).
  try {
    const raw = readFileSync(file, 'utf8')
    const parsed = JSON.parse(raw)
    const sessions = parsed !== null && typeof parsed === 'object' && parsed.sessions !== null && typeof parsed.sessions === 'object'
      ? parsed.sessions
      : {}
    for (const [sessionId, value] of Object.entries(sessions)) {
      if (typeof sessionId === 'string' && Number.isInteger(value) && value >= MIN_WINDOW && value <= MAX_WINDOW) {
        overrides.set(sessionId, value)
      }
    }
  } catch (error) {
    if (error === null || error === undefined || error.code !== 'ENOENT') {
      log(`session window store unreadable: ${error && error.message !== undefined ? error.message : String(error)}`)
    }
  }

  const persist = () => {
    try {
      mkdirSync(dirname(file), { recursive: true })
      const sessions = {}
      for (const [sessionId, value] of overrides) sessions[sessionId] = value
      writeFileSync(file, `${JSON.stringify({ version: STORE_VERSION, sessions }, null, 2)}\n`, 'utf8')
    } catch (error) {
      log(`session window store write failed: ${error && error.message !== undefined ? error.message : String(error)}`)
    }
  }

  const windowOf = sessionId => {
    if (typeof sessionId !== 'string' || sessionId.length === 0) return undefined
    return overrides.get(sessionId)
  }

  const completionCapFor = window => Math.max(1024, Math.floor(window / 4))

  const findSession = sessionId => {
    if (typeof sessionId !== 'string' || sessionId.length === 0) return undefined
    try {
      const agents = ctx.get('agents')
      const agent = agents === null || agents === undefined ? undefined : agents.get?.(sessionId)
      const live = agent === null || agent === undefined ? undefined : agent.session
      if (live !== undefined && live !== null) return live
    } catch { /* fall through to the store */ }
    try {
      const sessions = ctx.get('sessions')
      const stored = sessions === null || sessions === undefined ? undefined : sessions.get?.(sessionId)
      if (stored !== undefined && stored !== null) return stored
    } catch { /* not found */ }
    return undefined
  }

  /* ---------------- session patches ---------------- */

  const patchedSessions = new WeakSet()
  const sessionRestorers = []
  const warned = new WeakSet()

  const wrapSession = session => {
    if (session === null || session === undefined || typeof session !== 'object') return
    if (patchedSessions.has(session)) return
    const added = []

    // request/context: make reads report the override so agent-loop notices a
    // change, and make writes record the override for token-meter's ring.
    const originalRequestContext = session.requestContext
    if (typeof originalRequestContext === 'function') {
      const patchedRequestContext = function requestContext() {
        const current = originalRequestContext.call(this)
        const override = windowOf(this === null || this === undefined ? undefined : this.id)
        if (override === undefined) return current
        if (current === null || typeof current !== 'object') return { contextWindow: override }
        if (current.contextWindow === override) return current
        return { ...current, contextWindow: override }
      }
      if (installMethod(session, 'requestContext', originalRequestContext, patchedRequestContext, added)) {
        // success
      }
    }

    const originalAppend = session.append
    if (typeof originalAppend === 'function') {
      const patchedAppend = function append(type, data, ...opts) {
        if (type === REQUEST_CONTEXT && data !== null && typeof data === 'object') {
          const override = windowOf(this === null || this === undefined ? undefined : this.id)
          if (override !== undefined && data.contextWindow !== override) {
            return originalAppend.call(this, type, { ...data, contextWindow: override }, ...opts)
          }
        }
        return originalAppend.call(this, type, data, ...opts)
      }
      if (installMethod(session, 'append', originalAppend, patchedAppend, added)) {
        // success
      }
    }

    // Compaction decides its output reservation from requestHeader().config
    // (maxTokens ?? adapter default). With a smaller session window that
    // reservation could exceed the window and make compaction throw; clamp it
    // only while this session's pre-step scope is active, so the real request
    // header and the persisted log keep the model's configured cap.
    const originalHeader = session.requestHeader
    if (typeof originalHeader === 'function') {
      const patchedHeader = function requestHeader() {
        const header = originalHeader.call(this)
        if (header === null || header === undefined || typeof header !== 'object') return header
        const override = windowOf(this === null || this === undefined ? undefined : this.id)
        if (override === undefined) return header
        let active = false
        try { active = als.getStore() === this } catch { active = false }
        if (!active) return header
        const config = header.config
        if (config === null || config === undefined || typeof config !== 'object') return header
        const cap = completionCapFor(override)
        if (typeof config.maxTokens !== 'number' || config.maxTokens <= cap) return header
        return { ...header, config: { ...config, maxTokens: cap } }
      }
      if (installMethod(session, 'requestHeader', originalHeader, patchedHeader, added)) {
        // success
      }
    }

    if (added.length > 0) {
      patchedSessions.add(session)
      sessionRestorers.push(...added)
    } else if (!warned.has(session)) {
      warned.add(session)
      log('could not wrap session requestContext/append/requestHeader (frozen session?)')
    }
  }

  /* ---------------- llm patches ---------------- */

  let llmPatched = false
  let llmRestorers = []

  const wrapLlm = llm => {
    if (llm === null || llm === undefined || llmPatched) return
    const added = []
    const names = ['resolveModelInfo', 'prepareCall']
    for (const name of names) {
      const original = llm[name]
      if (typeof original !== 'function') continue
      const patched = async function patchedLlmMethod(...args) {
        const result = await original.apply(this, args)
        let session
        try { session = als.getStore() } catch { session = undefined }
        if (session === undefined || session === null) return result
        const override = windowOf(session.id)
        if (override === undefined) return result
        if (result === null || typeof result !== 'object') return result
        const current = result.context !== null && typeof result.context === 'object' ? result.context : undefined
        const next = { ...result, context: { ...(current || {}), contextWindow: override } }
        if (name === 'resolveModelInfo' && typeof result.defaultMaxTokens === 'number') {
          const cap = completionCapFor(override)
          if (result.defaultMaxTokens > cap) next.defaultMaxTokens = cap
        }
        return next
      }
      if (installMethod(llm, name, original, patched, added)) {
        logLine(`patched llm.${name}`)
      } else {
        log(`could not patch llm.${name}; session window will not affect that path`)
      }
    }
    if (added.length > 0) {
      llmPatched = true
      llmRestorers = added
    }
  }

  try {
    if (typeof ctx.inject === 'function') {
      ctx.inject(['llm'], scope => { wrapLlm(scope.llm) })
    } else {
      wrapLlm(ctx.get('llm'))
    }
  } catch (error) {
    log(`llm injection failed: ${error && error.message !== undefined ? error.message : String(error)}`)
  }

  /* ---------------- pre-step scope ---------------- */

  try {
    ctx.on('agent/pre-step', (payload, next) => {
      const session = payload === null || payload === undefined ? undefined : payload.agent?.session
      if (session === undefined || session === null) return next()
      wrapSession(session)
      let entered = false
      try {
        return als.run(session, () => {
          entered = true
          return next()
        })
      } catch (error) {
        if (entered) throw error
        logLine(`pre-step ALS failed, falling back to next(): ${error && error.message !== undefined ? error.message : String(error)}`)
        return next()
      }
    }, { prepend: true, global: true })
  } catch (error) {
    log(`pre-step listener registration failed: ${error && error.message !== undefined ? error.message : String(error)}`)
  }

  /* ---------------- UI route ---------------- */

  const sameOrigin = request => {
    const site = request.headers['sec-fetch-site']
    if (site === 'cross-site') return false
    const origin = request.headers.origin
    if (typeof origin !== 'string' || origin === '') return true
    try {
      const host = request.headers.host
      return typeof host === 'string' && host.length > 0 && new URL(origin).host === host
    } catch {
      return false
    }
  }

  const sendJson = (res, status, body) => {
    const text = JSON.stringify(body)
    res.writeHead(status, {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'content-length': Buffer.byteLength(text),
    })
    res.end(text)
  }

  const fail = (res, status, code, message) => sendJson(res, status, { ok: false, error: { code, message } })

  const readJsonBody = async req => {
    const chunks = []
    let size = 0
    for await (const chunk of req) {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
      size += buffer.length
      if (size > 8192) {
        const error = new Error('request body is too large')
        error.code = 'TOO_LARGE'
        throw error
      }
      chunks.push(buffer)
    }
    const text = Buffer.concat(chunks).toString('utf8')
    try { return JSON.parse(text) } catch { return undefined }
  }

  const handle = async (request, response) => {
    try {
      if (!sameOrigin(request)) return fail(response, 403, 'FORBIDDEN', 'cross-origin requests are not allowed')
      const url = new URL(request.url ?? '/', 'http://127.0.0.1')
      if (request.method === 'GET') {
        const sessionId = url.searchParams.get('sessionId') ?? ''
        if (sessionId.length === 0) return fail(response, 400, 'BAD_SESSION', 'sessionId is required')
        if (findSession(sessionId) === undefined) return fail(response, 404, 'SESSION_NOT_FOUND', `no session "${sessionId}"`)
        return sendJson(response, 200, { ok: true, sessionId, window: windowOf(sessionId) ?? null })
      }
      if (request.method === 'POST') {
        let body
        try { body = await readJsonBody(request) } catch (error) {
          if (error !== null && error !== undefined && error.code === 'TOO_LARGE') return fail(response, 413, 'TOO_LARGE', 'request body is too large')
          throw error
        }
        if (body === null || typeof body !== 'object') return fail(response, 400, 'BAD_JSON', 'body must be a JSON object')
        const sessionId = typeof body.sessionId === 'string' ? body.sessionId : ''
        if (sessionId.length === 0) return fail(response, 400, 'BAD_SESSION', 'sessionId is required')
        if (findSession(sessionId) === undefined) return fail(response, 404, 'SESSION_NOT_FOUND', `no session "${sessionId}"`)
        if (body.clear === true || body.window === null) {
          overrides.delete(sessionId)
          persist()
          return sendJson(response, 200, { ok: true, sessionId, window: null })
        }
        const value = body.window
        if (!Number.isInteger(value) || value < MIN_WINDOW || value > MAX_WINDOW) {
          return fail(response, 400, 'BAD_WINDOW', `window must be an integer between ${MIN_WINDOW} and ${MAX_WINDOW}`)
        }
        overrides.set(sessionId, value)
        persist()
        return sendJson(response, 200, { ok: true, sessionId, window: value })
      }
      response.setHeader('allow', 'GET, POST')
      return fail(response, 405, 'METHOD_NOT_ALLOWED', 'GET or POST only')
    } catch (error) {
      try {
        if (!response.headersSent) return fail(response, 500, 'INTERNAL', error && error.message !== undefined ? error.message : String(error))
      } catch { /* the connection is already gone */ }
      try { response.end() } catch { /* ignore */ }
    }
  }

  try {
    if (typeof ctx.inject === 'function') {
      ctx.inject(['webServer'], scope => {
        try {
          scope.effect(() => scope.webServer.register({
            kind: 'exact',
            path: ROUTE_PATH,
            auth: 'required',
            handler: (request, response) => handle(request, response),
          }), 'model-picker-plus: session window route')
        } catch (error) {
          log(`session window route registration failed: ${error && error.message !== undefined ? error.message : String(error)}`)
        }
      })
    }
  } catch (error) {
    log(`webServer injection failed: ${error && error.message !== undefined ? error.message : String(error)}`)
  }

  /* ---------------- unload ---------------- */

  const dispose = () => {
    for (const restore of llmRestorers.reverse()) {
      try { restore() } catch { /* ignore */ }
    }
    llmRestorers = []
    llmPatched = false
    for (const restore of sessionRestorers.reverse()) {
      try { restore() } catch { /* ignore */ }
    }
    sessionRestorers.length = 0
  }
  if (ctx !== undefined && ctx !== null && typeof ctx.effect === 'function') {
    ctx.effect(() => dispose, 'model-picker-plus: session window patches')
  } else if (ctx !== undefined && ctx !== null && typeof ctx.on === 'function') {
    ctx.on('dispose', dispose)
  }
}
