'use client'

// Le calque de traduction posé sur une page : chaque bulle est repeinte de sa propre couleur, à sa forme exacte
// (lue dans les pixels de l'image), puis la traduction y est écrite à la plus grande taille qui tient.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { PageTranslation, TranslatedBubble } from '../../../shared/types'

/** Bulle repérée dans l'image : sa forme à repeindre et le rectangle où écrire, en pixels de l'image */
interface Cleaned {
  /** Zone analysée, en pixels de l'image */
  area: { x: number; y: number; w: number; h: number }
  /** Masque à peindre (pixels de [area]), en PNG */
  mask: string
  /** Rectangle libre pour le texte, en pixels de l'image */
  text: { x: number; y: number; w: number; h: number }
  /** Forme ronde : le texte reste au centre */
  round: boolean
  color: string
}

const cache = new Map<string, (Cleaned | null)[]>()

/** Luminance d'un pixel */
const lum = (d: Uint8ClampedArray, i: number) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]

/**
 * Cherche la bulle autour d'un texte : la région claire et continue qui part du fond du texte, bornée par le
 * trait de la bulle. Ce qu'elle entoure (les lettres) est repeint avec elle. null si le texte n'est pas dans une
 * bulle (posé sur le dessin, ou sur un fond sombre) : un cadre simple le couvrira.
 */
function findBubble(pixels: ImageData, offsetX: number, offsetY: number, box: { x: number; y: number; w: number; h: number }): Cleaned | null {
  const { width: W, height: H, data } = pixels
  const inX0 = Math.max(0, Math.floor(box.x - offsetX))
  const inY0 = Math.max(0, Math.floor(box.y - offsetY))
  const inX1 = Math.min(W - 1, Math.ceil(box.x + box.w - offsetX))
  const inY1 = Math.min(H - 1, Math.ceil(box.y + box.h - offsetY))
  if (inX1 - inX0 < 4 || inY1 - inY0 < 4) return null

  // Couleur du fond : la plus claire qui revient souvent dans la zone du texte
  const levels = new Array<number>(52).fill(0)
  for (let y = inY0; y <= inY1; y += 2) for (let x = inX0; x <= inX1; x += 2) levels[Math.floor(lum(data, (y * W + x) * 4) / 5)]++
  let total = 0
  for (const n of levels) total += n
  let background = 51
  for (let acc = 0; background > 0; background--) {
    acc += levels[background]
    if (acc > total * 0.25) break
  }
  const backgroundLum = background * 5 + 2
  // Un texte clair sur fond sombre n'est pas une bulle à repeindre
  if (backgroundLum < 150) return null
  const light = (i: number) => lum(data, i) >= backgroundLum - 42

  const boxArea = (inX1 - inX0) * (inY1 - inY0)
  const leak = (W + H) * 0.08

  // Les régions claires et continues qui touchent la zone du texte, chacune à part : la zone donnée par le modèle
  // est souvent un peu décalée, elle peut déborder de la bulle sur le fond de la case ou une bulle voisine
  const label = new Int32Array(W * H)
  const stack: number[] = []
  const regions: { id: number; size: number; touches: number; overlap: number }[] = []
  for (let y = inY0; y <= inY1; y++)
    for (let x = inX0; x <= inX1; x++) {
      const start = y * W + x
      if (label[start] || !light(start * 4)) continue
      const region = { id: regions.length + 1, size: 0, touches: 0, overlap: 0 }
      regions.push(region)
      label[start] = region.id
      stack.push(start)
      while (stack.length) {
        const p = stack.pop()!
        const px = p % W
        const py = (p - px) / W
        region.size++
        if (px >= inX0 && px <= inX1 && py >= inY0 && py <= inY1) region.overlap++
        if (px === 0 || py === 0 || px === W - 1 || py === H - 1) {
          region.touches++
          continue
        }
        for (const q of [p - 1, p + 1, p - W, p + W]) {
          if (label[q] || !light(q * 4)) continue
          label[q] = region.id
          stack.push(q)
        }
      }
    }

  // Une bulle : fermée (elle ne s'échappe pas de la zone analysée), assez grande pour le texte, bien recoupée par
  // la zone du modèle, et qui enferme des lettres
  const candidates = regions
    .filter((r) => r.touches <= leak && r.size >= boxArea * 0.2 && r.overlap >= Math.min(boxArea, r.size) * 0.15)
    .sort((a, b) => b.overlap - a.overlap)
    .slice(0, 3)
  let chosen: { id: number; size: number; outside: Uint8Array; painted: number; minX: number; minY: number; maxX: number; maxY: number } | null = null
  for (const candidate of candidates) {
    // Ce qui n'est pas relié au bord en passant hors de la région est enfermé dedans : les lettres
    const outside = new Uint8Array(W * H)
    const inside = (p: number) => label[p] === candidate.id
    for (let x = 0; x < W; x++) for (const y of [0, H - 1]) if (!inside(y * W + x)) (outside[y * W + x] = 1), stack.push(y * W + x)
    for (let y = 0; y < H; y++) for (const x of [0, W - 1]) if (!inside(y * W + x)) (outside[y * W + x] = 1), stack.push(y * W + x)
    while (stack.length) {
      const p = stack.pop()!
      const x = p % W
      for (const q of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p - W, p + W]) {
        if (q < 0 || q >= W * H || outside[q] || inside(q)) continue
        outside[q] = 1
        stack.push(q)
      }
    }
    let painted = 0
    let minX = W
    let minY = H
    let maxX = 0
    let maxY = 0
    for (let p = 0; p < W * H; p++) {
      if (outside[p]) continue
      const x = p % W
      const y = (p - x) / W
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (y < minY) minY = y
      if (y > maxY) maxY = y
      painted++
    }
    // Sans lettres à l'intérieur, ce n'est qu'un aplat clair du dessin
    if (painted - candidate.size < candidate.size * 0.015) continue
    chosen = { ...candidate, outside, painted, minX, minY, maxX, maxY }
    break
  }
  if (!chosen) return null
  const { outside, painted, minX, minY, maxX, maxY, size } = chosen
  const mask = new ImageData(W, H)
  let r = 0
  let g = 0
  let b = 0
  for (let p = 0; p < W * H; p++) {
    if (label[p] !== chosen.id) continue
    r += data[p * 4]
    g += data[p * 4 + 1]
    b += data[p * 4 + 2]
  }
  r = Math.round(r / size)
  g = Math.round(g / size)
  b = Math.round(b / size)
  for (let p = 0; p < W * H; p++) {
    if (outside[p]) continue
    mask.data[p * 4] = r
    mask.data[p * 4 + 1] = g
    mask.data[p * 4 + 2] = b
    mask.data[p * 4 + 3] = 255
  }
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  canvas.getContext('2d')!.putImageData(mask, 0, 0)

  // Une forme ronde perd ses coins : le texte se tient dans le rectangle inscrit dans l'ellipse
  const fill = painted / ((maxX - minX + 1) * (maxY - minY + 1))
  const round = fill < 0.9
  const inset = round ? 0.15 : 0.06
  const bw = maxX - minX + 1
  const bh = maxY - minY + 1
  return {
    area: { x: offsetX, y: offsetY, w: W, h: H },
    mask: canvas.toDataURL('image/png'),
    text: { x: offsetX + minX + bw * inset, y: offsetY + minY + bh * inset, w: bw * (1 - 2 * inset), h: bh * (1 - 2 * inset) },
    round,
    color: `rgb(${r}, ${g}, ${b})`,
  }
}

async function clean(src: string, bubbles: TranslatedBubble[]): Promise<(Cleaned | null)[]> {
  const image = new Image()
  image.crossOrigin = 'anonymous'
  image.src = src
  await image.decode()
  const { naturalWidth: width, naturalHeight: height } = image
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d', { willReadFrequently: true })!
  context.drawImage(image, 0, 0)
  const result = bubbles.map((bubble) => {
    if (bubble.kind === 'sfx') return null
    const [bx, by, bw, bh] = bubble.box
    const box = { x: bx * width, y: by * height, w: bw * width, h: bh * height }
    // La bulle s'étend autour du texte : une marge proportionnelle à sa taille, et à la page
    const margin = Math.max(box.w, box.h) * 0.9 + width * 0.02
    const x = Math.max(0, Math.floor(box.x - margin))
    const y = Math.max(0, Math.floor(box.y - margin))
    const w = Math.min(width, Math.ceil(box.x + box.w + margin)) - x
    const h = Math.min(height, Math.ceil(box.y + box.h + margin)) - y
    try {
      return findBubble(context.getImageData(x, y, w, h), x, y, box)
    } catch {
      return null
    }
  })
  canvas.width = canvas.height = 0
  return result
}

/** Le texte, à la plus grande taille (entre deux bornes) qui tient dans son cadre */
function FitText({ text, kind, max }: { text: string; kind: TranslatedBubble['kind']; /** Taille maximale, en px */ max: number }) {
  const box = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLSpanElement>(null)
  const [size, setSize] = useState(0)

  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const fit = () => {
      const span = inner.current
      if (!span || !el.clientWidth || !el.clientHeight) return
      let low = 6
      let high = Math.max(8, Math.min(max, el.clientHeight * 0.6))
      for (let i = 0; i < 9; i++) {
        const middle = (low + high) / 2
        span.style.fontSize = `${middle}px`
        // Le bloc garde une petite marge (94 % de large) : les lettres ne touchent pas le bord de la bulle
        if (span.scrollWidth <= span.clientWidth && span.offsetHeight <= el.clientHeight * 0.96) low = middle
        else high = middle
      }
      span.style.fontSize = `${low}px`
      setSize(low)
    }
    fit()
    // La police arrive parfois après le premier calcul : ses lettres n'ont pas la même largeur
    let alive = true
    void document.fonts.ready.then(() => alive && fit())
    const observer = new ResizeObserver(fit)
    observer.observe(el)
    return () => {
      alive = false
      observer.disconnect()
    }
  }, [text, max])

  return (
    <div ref={box} className="flex size-full items-center justify-center overflow-hidden">
      <span
        ref={inner}
        className={`translation-text block w-[94%] text-center ${kind === 'narration' || kind === 'sign' ? 'font-semibold' : 'font-bold'} ${kind === 'thought' ? 'italic' : ''}`}
        style={{ fontSize: size || undefined, visibility: size ? undefined : 'hidden' }}
      >
        {text}
      </span>
    </div>
  )
}

const pct = (value: number, of: number) => `${(value / of) * 100}%`

/**
 * Le calque, posé exactement sur l'image affichée (object-fit compris) : il suit les changements de taille, de zoom
 * et de mise en page. [src] est l'image affichée, d'où sont lues les formes des bulles.
 */
export function TranslationLayer({ image, src, translation, original }: {
  image: HTMLImageElement
  src: string
  translation: PageTranslation
  /** Montre l'original : le calque s'efface sans disparaître */
  original: boolean
}) {
  const [rect, setRect] = useState<{ left: number; top: number; width: number; height: number } | null>(null)
  const key = `${src}\n${translation.language}\n${translation.bubbles.map((b) => b.box.join()).join(';')}`
  const [cleaned, setCleaned] = useState<(Cleaned | null)[] | null>(() => cache.get(key) ?? null)

  useEffect(() => {
    const ready = cache.get(key)
    if (ready) return setCleaned(ready)
    let alive = true
    setCleaned(null)
    clean(src, translation.bubbles).then(
      (result) => {
        if (cache.size > 60) cache.delete(cache.keys().next().value!)
        cache.set(key, result)
        if (alive) setCleaned(result)
      },
      () => alive && setCleaned(translation.bubbles.map(() => null)),
    )
    return () => {
      alive = false
    }
  }, [key])

  // La partie de l'élément où l'image est dessinée, relativement à son parent positionné
  useLayoutEffect(() => {
    const measure = () => {
      const { naturalWidth: nw, naturalHeight: nh, offsetWidth: ew, offsetHeight: eh, offsetLeft, offsetTop } = image
      if (!nw || !nh || !ew || !eh) return
      const contain = getComputedStyle(image).objectFit === 'contain'
      const scale = contain ? Math.min(ew / nw, eh / nh) : 1
      const width = contain ? nw * scale : ew
      const height = contain ? nh * scale : eh
      setRect((old) => {
        const next = { left: offsetLeft + (ew - width) / 2, top: offsetTop + (eh - height) / 2, width, height }
        return old && Object.entries(next).every(([k, v]) => Math.abs(old[k as keyof typeof old] - v) < 0.5) ? old : next
      })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(image)
    if (image.offsetParent) observer.observe(image.offsetParent)
    return () => observer.disconnect()
  }, [image])

  const natural = useMemo(() => ({ w: image.naturalWidth, h: image.naturalHeight }), [image, image.naturalWidth])
  if (!rect || !cleaned || !natural.w) return null
  // Une bulle très grande n'appelle pas un texte énorme : la taille suit la page, comme le lettrage d'origine
  const maxFont = Math.max(10, rect.width * 0.032)

  return (
    <div
      lang={translation.language}
      aria-hidden={original}
      className={`translation-layer pointer-events-none absolute transition-opacity duration-200 ${original ? 'opacity-0' : 'opacity-100'}`}
      style={{ left: rect.left, top: rect.top, width: rect.width, height: rect.height }}
    >
      {translation.bubbles.map((bubble, i) => {
        const found = cleaned[i]
        const [bx, by, bw, bh] = bubble.box
        if (bubble.kind === 'sfx') {
          return (
            <span
              key={i}
              className="translation-sfx absolute"
              style={{ left: pct(bx, 1), top: pct(by + bh, 1), maxWidth: pct(Math.max(bw, 0.18), 1) }}
            >
              {bubble.text}
            </span>
          )
        }
        if (found) {
          const { area, text } = found
          return (
            <div key={i} title={bubble.original}>
              <img
                src={found.mask}
                alt=""
                draggable={false}
                className="absolute max-w-none"
                style={{ left: pct(area.x, natural.w), top: pct(area.y, natural.h), width: pct(area.w, natural.w), height: pct(area.h, natural.h) }}
              />
              <div
                className="absolute"
                style={{ left: pct(text.x, natural.w), top: pct(text.y, natural.h), width: pct(text.w, natural.w), height: pct(text.h, natural.h) }}
              >
                <FitText text={bubble.text} kind={bubble.kind} max={maxFont} />
              </div>
            </div>
          )
        }
        // Hors d'une bulle : un cadre clair, un peu plus grand que le texte d'origine
        const grow = 0.012
        return (
          <div
            key={i}
            title={bubble.original}
            className="translation-box absolute"
            style={{ left: pct(bx - grow, 1), top: pct(by - grow, 1), width: pct(bw + grow * 2, 1), height: pct(bh + grow * 2, 1) }}
          >
            <FitText text={bubble.text} kind={bubble.kind} max={maxFont} />
          </div>
        )
      })}
    </div>
  )
}
