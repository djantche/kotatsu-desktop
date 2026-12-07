'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { Button } from '../ui'
import { t } from '../../../shared/i18n'

const cropped = new Map<string, string>()

/** Rogne les marges unies (blanches, noires ou autres) autour d'une page. */
async function crop(src: string): Promise<string> {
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
  const { data } = context.getImageData(0, 0, width, height)
  const differs = (x: number, y: number) => {
    const i = (y * width + x) * 4
    return Math.abs(data[i] - data[0]) + Math.abs(data[i + 1] - data[1]) + Math.abs(data[i + 2] - data[2]) > 48
  }
  const step = 3
  const rowHasContent = (y: number) => {
    for (let x = 0; x < width; x += step) if (differs(x, y)) return true
    return false
  }
  const columnHasContent = (x: number) => {
    for (let y = 0; y < height; y += step) if (differs(x, y)) return true
    return false
  }
  let top = 0
  let bottom = height - 1
  let left = 0
  let right = width - 1
  while (top < height * 0.3 && !rowHasContent(top)) top++
  while (bottom > height * 0.7 && !rowHasContent(bottom)) bottom--
  while (left < width * 0.3 && !columnHasContent(left)) left++
  while (right > width * 0.7 && !columnHasContent(right)) right--
  if (top + left === 0 && bottom === height - 1 && right === width - 1) return src

  const result = document.createElement('canvas')
  result.width = right - left + 1
  result.height = bottom - top + 1
  result.getContext('2d')!.drawImage(canvas, left, top, result.width, result.height, 0, 0, result.width, result.height)
  const blob = await new Promise<Blob | null>((resolve) => result.toBlob(resolve, 'image/jpeg', 0.95))
  return blob ? URL.createObjectURL(blob) : src
}

export function releaseCropped(): void {
  for (const url of cropped.values()) if (url.startsWith('blob:')) URL.revokeObjectURL(url)
  cropped.clear()
}

/** Charge une page à l'avance, rognage compris. */
export function preload(src: string, cropping: boolean): void {
  if (!cropping) new Image().src = src
  else if (!cropped.has(src)) void crop(src).then((url) => cropped.set(src, url), () => {})
}

export function PageImage({ src, cropping, className, style, placeholder, onLoad, overlay }: {
  src: string
  cropping: boolean
  className?: string
  style?: React.CSSProperties
  placeholder?: string
  onLoad?: (image: HTMLImageElement) => void
  /** Posé sur l'image une fois chargée (la traduction), avec l'image affichée et son adresse */
  overlay?: (image: HTMLImageElement, shown: string) => ReactNode
}) {
  const [attempt, setAttempt] = useState(0)
  const [element, setElement] = useState<HTMLImageElement | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [display, setDisplay] = useState<string | null>(null)
  const url = attempt ? `${src}${src.includes('?') ? '&' : '?'}retry=${attempt}` : src

  useEffect(() => {
    let alive = true
    setState('loading')
    if (!cropping) {
      setDisplay(url)
      return
    }
    const ready = cropped.get(src)
    if (ready) return setDisplay(ready)
    setDisplay(null)
    crop(url).then(
      (result) => {
        cropped.set(src, result)
        if (alive) setDisplay(result)
      },
      () => alive && setDisplay(url),
    )
    return () => {
      alive = false
    }
  }, [url, cropping])

  if (state === 'error') {
    return (
      <div className={`flex flex-col items-center justify-center gap-3 p-8 ${placeholder ?? ''}`} onClick={(e) => e.stopPropagation()}>
        <p className="font-semibold opacity-70">{t('This page could not be loaded')}</p>
        <Button
          icon="refresh"
          onClick={() => {
            cropped.delete(src)
            setAttempt((n) => n + 1)
          }}
        >
          {t('Try again')}
        </Button>
      </div>
    )
  }

  return (
    <>
      {state === 'loading' && (
        <div className={`flex items-center justify-center ${placeholder ?? ''}`}>
          <span className="size-8 animate-spin rounded-full border-[3px] border-current/15 border-t-accent" />
        </div>
      )}
      {display && (
        <img
          src={display}
          alt=""
          draggable={false}
          className={`${className ?? ''} ${state === 'ready' ? '' : 'absolute size-0 opacity-0'}`}
          style={style}
          onLoad={(e) => {
            setState('ready')
            setElement(e.currentTarget)
            onLoad?.(e.currentTarget)
          }}
          onError={() => setState('error')}
        />
      )}
      {overlay && display && element && state === 'ready' && overlay(element, display)}
    </>
  )
}
