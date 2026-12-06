// Ce que l'application Android fait avec ses WebView : exécuter le JavaScript des parsers,
// observer les requêtes d'une page, passer les vérifications CloudFlare et connecter un compte.
import { BrowserWindow, session, type Cookie, type Session, type WebContents } from 'electron'
import { matchesFilterScript } from './predicate'
import { t } from '../shared/i18n.ts'

const PARTITION = 'persist:sources'

export interface EngineCookie {
  name: string
  value: string
  domain: string
  path: string
  secure: boolean
  httpOnly: boolean
  hostOnly: boolean
  expires: number
}

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export function sourceSession(): Session {
  return session.fromPartition(PARTITION)
}

export function setupSourceSession(userAgent: string): void {
  const ses = sourceSession()
  ses.setUserAgent(userAgent)
  ses.setPermissionRequestHandler((_contents, _permission, callback) => callback(false))
  ses.on('will-download', (event) => event.preventDefault())
}

async function importCookies(cookies: EngineCookie[]): Promise<void> {
  for (const c of cookies) {
    await sourceSession()
      .cookies.set({
        url: `${c.secure ? 'https' : 'http'}://${c.domain}${c.path}`,
        name: c.name,
        value: c.value,
        domain: c.hostOnly ? undefined : `.${c.domain}`,
        path: c.path,
        secure: c.secure,
        httpOnly: c.httpOnly,
        expirationDate: c.expires,
      })
      .catch(() => {})
  }
}

function toEngineCookie(c: Cookie): EngineCookie {
  return {
    name: c.name,
    value: c.value,
    domain: (c.domain ?? '').replace(/^\./, ''),
    path: c.path ?? '/',
    secure: !!c.secure,
    httpOnly: !!c.httpOnly,
    hostOnly: !!c.hostOnly,
    expires: Math.floor(c.expirationDate ?? 0),
  }
}

export async function exportCookies(url: string): Promise<EngineCookie[]> {
  if (!/^https?:/.test(url)) return []
  return (await sourceSession().cookies.get({ url })).map(toEngineCookie)
}

function createWindow(userAgent: string | undefined, options: Electron.BrowserWindowConstructorOptions): BrowserWindow {
  const window = new BrowserWindow({
    ...options,
    webPreferences: {
      partition: PARTITION,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  })
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.setAudioMuted(true)
  if (userAgent) window.webContents.setUserAgent(userAgent)
  return window
}

/** Même format que WebView.evaluateJavascript d'Android : le résultat encodé en JSON, ou null. */
async function run(contents: WebContents, script: string): Promise<string | null> {
  try {
    const value = await contents.executeJavaScript(script, true)
    return value === undefined || value === null ? null : JSON.stringify(value)
  } catch {
    return null
  }
}

let evaluation: Promise<unknown> = Promise.resolve()

/** Une seule évaluation à la fois, comme sur Android. */
function serialized<T>(task: () => Promise<T>): Promise<T> {
  const result = evaluation.then(task, task)
  evaluation = result.catch(() => {})
  return result
}

interface EvaluateParams {
  baseUrl: string
  script: string
  timeout: number
  userAgent: string
  cookies: EngineCookie[]
}

export function evaluateJs(params: EvaluateParams): Promise<{ value: string | null; cookies: EngineCookie[] }> {
  return serialized(async () => {
    await importCookies(params.cookies)
    const window = createWindow(params.userAgent, { show: false, width: 1280, height: 800 })
    try {
      const contents = window.webContents
      if (!params.baseUrl) {
        await contents.loadURL('about:blank')
        return { value: await run(contents, params.script), cookies: [] }
      }
      const host = new URL(params.baseUrl).hostname
      contents.on('will-navigate', (event, url) => {
        if (!new URL(url).hostname.includes(host)) event.preventDefault()
      })
      void contents.loadURL(params.baseUrl).catch(() => {})
      const deadline = Date.now() + params.timeout
      let value: string | null = null
      while (value === null && Date.now() < deadline) {
        await delay(500)
        if (contents.isLoadingMainFrame()) continue
        const result = await run(contents, params.script)
        if (result !== null && result.trim() !== '') value = result
      }
      return { value, cookies: await exportCookies(params.baseUrl) }
    } finally {
      window.destroy()
    }
  })
}

interface InterceptParams {
  url: string
  filterScript: string | null
  pageScript: string | null
  urlPattern: string | null
  ignoreCase: boolean
  maxRequests: number
  timeout: number
  userAgent: string
  cookies: EngineCookie[]
}

export function intercept(params: InterceptParams) {
  return serialized(async () => {
    await importCookies(params.cookies)
    const window = createWindow(params.userAgent, { show: false, width: 1280, height: 800 })
    const contents = window.webContents
    const captured: { url: string; method: string; headers: Record<string, string> }[] = []
    const pattern = params.urlPattern ? new RegExp(params.urlPattern, params.ignoreCase ? 'i' : '') : null
    const ses = sourceSession()
    let timer: NodeJS.Timeout | undefined
    try {
      ses.webRequest.onBeforeSendHeaders((details, callback) => {
        if (
          details.webContentsId === contents.id &&
          captured.length < params.maxRequests &&
          (!pattern || pattern.test(details.url)) &&
          matchesFilterScript(params.filterScript, details.url)
        ) {
          captured.push({ url: details.url, method: details.method, headers: details.requestHeaders })
        }
        callback({ requestHeaders: details.requestHeaders })
      })
      void contents.loadURL(params.url).catch(() => {})
      const script = params.pageScript
      if (script) {
        // Le script doit revenir à chaque navigation, et il est idempotent
        timer = setInterval(() => void contents.executeJavaScript(script, true).catch(() => {}), 250)
      }
      const deadline = Date.now() + params.timeout
      while (captured.length < params.maxRequests && Date.now() < deadline) await delay(200)
      return { requests: captured, cookies: await exportCookies(params.url) }
    } finally {
      clearInterval(timer)
      ses.webRequest.onBeforeSendHeaders(null)
      window.destroy()
    }
  })
}

const CHALLENGE_PASSED = `
  !document.querySelector('#challenge-error-title, #challenge-error-text, #challenge-form, #challenge-running, #cf-challenge-running, .cf-browser-verification, script[src*="challenge-platform/h/"]')
  && !/just a moment|un instant/i.test(document.title)
  && document.readyState === 'complete'`

/**
 * Ouvre une fenêtre visible sur la page protégée. Elle se ferme d'elle-même quand la vérification est
 * passée ; l'utilisateur peut aussi la fermer. Renvoie les cookies obtenus.
 */
export async function solveChallenge(
  url: string,
  userAgent: string,
  parent: BrowserWindow | null,
): Promise<{ solved: boolean; cookies: EngineCookie[] }> {
  const window = createWindow(userAgent, {
    width: 1000,
    height: 760,
    parent: parent ?? undefined,
    autoHideMenuBar: true,
    title: t('CloudFlare check'),
  })
  let solved = false
  let passes = 0
  const timer = setInterval(async () => {
    if (window.isDestroyed() || window.webContents.isLoadingMainFrame()) return
    const passed = await run(window.webContents, CHALLENGE_PASSED)
    passes = passed === 'true' ? passes + 1 : 0
    if (passes >= 3 && !window.isDestroyed()) {
      solved = true
      window.close()
    }
  }, 700)
  await new Promise<void>((resolve) => {
    window.once('closed', () => resolve())
    void window.loadURL(url).catch(() => {})
  })
  clearInterval(timer)
  const cookies = await exportCookies(url)
  return { solved: solved || cookies.some((c) => c.name === 'cf_clearance'), cookies }
}

/** Navigateur intégré, utilisé pour se connecter à une source. Se termine à la fermeture. */
export async function browse(url: string, userAgent: string, parent: BrowserWindow | null): Promise<EngineCookie[]> {
  const window = createWindow(userAgent, {
    width: 1100,
    height: 800,
    parent: parent ?? undefined,
    autoHideMenuBar: true,
  })
  const visited = new Set([url])
  window.webContents.on('did-navigate', (_event, next) => visited.add(next))
  window.webContents.on('before-input-event', (_event, input) => {
    if (input.type !== 'keyDown' || !input.alt) return
    const history = window.webContents.navigationHistory
    if (input.key === 'ArrowLeft' && history.canGoBack()) history.goBack()
    if (input.key === 'ArrowRight' && history.canGoForward()) history.goForward()
  })
  await new Promise<void>((resolve) => {
    window.once('closed', () => resolve())
    void window.loadURL(url).catch(() => {})
  })
  const all = new Map<string, EngineCookie>()
  for (const visit of visited) {
    for (const c of await exportCookies(visit)) all.set(`${c.domain}|${c.path}|${c.name}`, c)
  }
  return [...all.values()]
}
