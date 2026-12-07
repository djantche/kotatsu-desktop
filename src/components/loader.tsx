'use client'

// L'ouverture d'un manga : sa couverture s'ouvre comme un livre, des pages tournent pendant le chargement.
import { useEffect, useState, type ReactNode, type RefObject } from 'react'
import { coverSrc, thumbSrc } from '@/lib/format'
import { t } from '../../shared/i18n'

/** Durée minimale de l'animation : assez pour voir le livre s'ouvrir et une page tourner. */
export const MANGA_INTRO_MS = 1600
/** Au-delà, la fiche s'affiche avec ce qu'on sait, même si la source n'a pas répondu. */
const MANGA_INTRO_MAX_MS = 5000

/**
 * L'écran d'ouverture reste au moins le temps de son animation, puis s'efface quand la fiche est prête.
 * Rien d'imposé à qui a demandé moins d'animations au système.
 */
export function useIntro(ready: boolean): 'show' | 'leaving' | 'done' {
  const [elapsed, setElapsed] = useState<'min' | 'max' | null>(null)
  const [phase, setPhase] = useState<'show' | 'leaving' | 'done'>('show')
  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const min = setTimeout(() => setElapsed((e) => e ?? 'min'), reduced ? 0 : MANGA_INTRO_MS)
    const max = setTimeout(() => setElapsed('max'), MANGA_INTRO_MAX_MS)
    return () => {
      clearTimeout(min)
      clearTimeout(max)
    }
  }, [])
  useEffect(() => {
    if (phase === 'show' && (elapsed === 'max' || (elapsed === 'min' && ready))) setPhase('leaving')
    if (phase !== 'leaving') return
    const timer = setTimeout(() => setPhase('done'), 280)
    return () => clearTimeout(timer)
  }, [elapsed, ready, phase])
  return phase
}

/**
 * Les images visibles de [stage] sont-elles chargées ? Une image hors de l'écran ne retient rien ; il faut deux relevés
 * calmes de suite, le temps que des images arrivées avec les données (premières pages des chapitres) soient demandées.
 */
export function useImagesSettled(stage: RefObject<HTMLElement | null>, active: boolean): boolean {
  const [settled, setSettled] = useState(false)
  useEffect(() => {
    if (!active) return setSettled(false)
    let calm = 0
    const timer = setInterval(() => {
      const root = stage.current
      if (!root) return
      const bottom = window.innerHeight
      const pending = [...root.querySelectorAll('img')].some((img) => {
        if (img.complete) return false
        const box = img.getBoundingClientRect()
        return box.width > 0 && box.bottom > 0 && box.top < bottom
      })
      calm = pending ? 0 : calm + 1
      if (calm < 2) return
      clearInterval(timer)
      setSettled(true)
    }, 100)
    return () => clearInterval(timer)
  }, [active, stage])
  return settled
}

/**
 * La fiche se construit sous l'animation, invisible : sa couverture, son fond et les premières pages des chapitres se
 * chargent pendant que le livre s'ouvre, et la fiche apparaît complète quand le voile se lève.
 */
export function IntroFrame({ phase, manga, stage, children }: {
  phase: 'show' | 'leaving' | 'done'
  manga?: { coverUrl: string | null; source: string; title: string } | null
  stage: RefObject<HTMLDivElement | null>
  children?: ReactNode
}) {
  const covering = phase !== 'done'
  return (
    <div className={`relative ${covering ? 'h-[calc(100vh-1rem)] overflow-hidden' : ''}`}>
      <div ref={stage} inert={covering}>
        {children}
      </div>
      {covering && (
        <div className={`absolute inset-0 z-30 flex items-center justify-center bg-surface ${phase === 'leaving' ? 'loader-leave' : ''}`}>
          <MangaLoader manga={manga} />
        </div>
      )}
    </div>
  )
}

export function MangaLoader({ manga }: { manga?: { coverUrl: string | null; source: string; title: string } | null }) {
  const src = manga ? coverSrc(manga) : null
  const [loaded, setLoaded] = useState(false)
  return (
    <div role="status" className="animate-fade flex min-h-[72vh] flex-col items-center justify-center px-6">
      <div className="loader-stage">
        <div className="loader-book">
          <div className="loader-glow" />
          {/* Le dos du livre, puis les pages qui tournent, et la couverture par-dessus */}
          <div className="loader-sheet">
            <div className="loader-panels" />
          </div>
          {[2, 1, 0].map((i) => (
            <div key={i} className="loader-sheet loader-page" style={{ '--i': i } as React.CSSProperties}>
              <div className="loader-panels" />
              <div className="loader-panels back" />
            </div>
          ))}
          <div className="loader-sheet loader-cover">
            <div className="front bg-gradient-to-br from-accent to-accent/60">
              {src && (
                <img
                  src={thumbSrc(src, 140)}
                  alt=""
                  draggable={false}
                  onLoad={() => setLoaded(true)}
                  className={`size-full object-cover transition-opacity duration-300 ${loaded ? 'opacity-100' : 'opacity-0'}`}
                />
              )}
            </div>
            <div className="inside" />
          </div>
        </div>
      </div>
      <p className="animate-rise mt-12 line-clamp-2 max-w-md text-center text-lg font-extrabold tracking-tight">{manga?.title ?? ''}</p>
      <p className="mt-1 text-xs font-semibold text-muted">{t('Opening the manga…')}</p>
      <div className="mt-4 h-1 w-44 overflow-hidden rounded-full bg-softer">
        <div className="loader-progress h-full origin-left rounded-full bg-accent">
          <div className="loader-shimmer size-full" />
        </div>
      </div>
    </div>
  )
}
