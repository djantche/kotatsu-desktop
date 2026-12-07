// Réduction des images que nativeImage ne sait pas lire (WebP, AVIF) : une fenêtre cachée les décode avec le moteur
// de Chromium. Sans elle, une « miniature » WebP partait en taille réelle (2700 × 4200 px, 45 Mo une fois décodée).
import { BrowserWindow } from 'electron'

/** Deux images décodées à la fois : chacune peut peser plusieurs dizaines de Mo le temps de la réduction. */
const PARALLEL = 2
/** La fenêtre et sa mémoire sont rendues après ce délai sans travail. */
const IDLE_MS = 15_000

let window: BrowserWindow | null = null
let loaded: Promise<unknown> | null = null
let idle: ReturnType<typeof setTimeout> | undefined
let running = 0
const waiting: (() => void)[] = []

// Exécuté dans la fenêtre cachée : décode, réduit avec le meilleur filtre, rend un JPEG en base64 (null si déjà petite)
const SCRIPT = String.raw`(async (data, width, always) => {
  const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0))
  const bitmap = await createImageBitmap(new Blob([bytes]))
  try {
    if (bitmap.width <= width && !always) return null
    width = Math.min(width, bitmap.width)
    const height = Math.max(1, Math.round((bitmap.height * width) / bitmap.width))
    const canvas = new OffscreenCanvas(width, height)
    const context = canvas.getContext('2d')
    context.imageSmoothingQuality = 'high'
    context.drawImage(bitmap, 0, 0, width, height)
    const out = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.88 })).arrayBuffer())
    let text = ''
    for (let i = 0; i < out.length; i += 0x8000) text += String.fromCharCode(...out.subarray(i, i + 0x8000))
    return btoa(text)
  } finally {
    bitmap.close()
  }
})`

function open(): Promise<unknown> {
  if (window && !window.isDestroyed() && loaded) return loaded
  window = new BrowserWindow({
    show: false,
    width: 64,
    height: 64,
    skipTaskbar: true,
    paintWhenInitiallyHidden: false,
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false, spellcheck: false },
  })
  window.on('closed', () => {
    window = null
    loaded = null
  })
  loaded = window.loadURL('about:blank')
  return loaded
}

/** Ferme la fenêtre cachée : sans cela, l'application ne se fermerait pas avec sa fenêtre principale. */
export function closeResizer(): void {
  clearTimeout(idle)
  if (window && !window.isDestroyed()) window.destroy()
  window = null
  loaded = null
}

async function slot(): Promise<void> {
  if (running < PARALLEL) {
    running++
    return
  }
  await new Promise<void>((resolve) => waiting.push(resolve))
}

function release(): void {
  const next = waiting.shift()
  if (next) return next()
  running--
  if (running === 0) {
    clearTimeout(idle)
    idle = setTimeout(closeResizer, IDLE_MS)
  }
}

/**
 * L'image réduite à [width] pixels de large, en JPEG ; null si elle est déjà assez petite ou illisible.
 * [always] : convertie en JPEG même si elle est déjà petite.
 */
export async function resizeWithChromium(data: Buffer, width: number, always = false): Promise<Buffer | null> {
  await slot()
  clearTimeout(idle)
  try {
    await open()
    const result: string | null = await window!.webContents.executeJavaScript(`${SCRIPT}(${JSON.stringify(data.toString('base64'))}, ${width}, ${always})`)
    return result ? Buffer.from(result, 'base64') : null
  } catch {
    return null
  } finally {
    release()
  }
}
