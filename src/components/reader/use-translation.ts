'use client'

// Les traductions d'un chapitre pendant la lecture : celles déjà gardées sur le PC arrivent d'un coup, sans
// connexion ; les autres sont demandées une par une, la page affichée d'abord, puis quelques pages d'avance.
import { useCallback, useEffect, useRef, useState } from 'react'
import type { PageTranslation, ReaderPage } from '../../../shared/types'
import { call, toAppError } from '@/lib/api'

export interface PageTranslations {
  translations: Record<number, PageTranslation>
  /** Page en cours de traduction */
  busy: number | null
  errors: Record<number, string>
  /** Après une erreur, plus rien ne part tout seul : l'utilisateur relance */
  paused: boolean
  retry: () => void
  /** Retraduit une page en ignorant ce qui est gardé */
  again: (index: number) => void
}

export function usePageTranslations({ mangaId, chapterId, pages, enabled, wanted }: {
  mangaId: string
  chapterId: string
  pages: ReaderPage[] | null
  enabled: boolean
  /** Pages à traduire, dans l'ordre de priorité */
  wanted: number[]
}): PageTranslations {
  const [translations, setTranslations] = useState<Record<number, PageTranslation>>({})
  const [loaded, setLoaded] = useState(false)
  const [busy, setBusy] = useState<number | null>(null)
  const [errors, setErrors] = useState<Record<number, string>>({})
  const [paused, setPaused] = useState(false)
  const [fresh, setFresh] = useState<number | null>(null)
  // Un changement de chapitre rend muettes les réponses de l'ancien
  const generation = useRef(0)

  useEffect(() => {
    const current = ++generation.current
    setTranslations({})
    setErrors({})
    setBusy(null)
    setPaused(false)
    setLoaded(false)
    if (!enabled) return
    call('translate.cached', mangaId, chapterId).then(
      (saved) => current === generation.current && (setTranslations(saved), setLoaded(true)),
      () => current === generation.current && setLoaded(true),
    )
  }, [mangaId, chapterId, enabled])

  const key = wanted.join()
  useEffect(() => {
    if (!enabled || !loaded || !pages || busy !== null || paused) return
    const index = fresh ?? wanted.find((i) => pages[i] && !translations[i] && !errors[i])
    if (index === undefined) return
    const current = generation.current
    setBusy(index)
    setFresh(null)
    call('translate.page', { mangaId, chapterId, index, src: pages[index].src }, fresh === index).then(
      (result) => {
        if (current !== generation.current) return
        setTranslations((all) => ({ ...all, [index]: result }))
        setBusy(null)
      },
      (error) => {
        if (current !== generation.current) return
        setErrors((all) => ({ ...all, [index]: toAppError(error).message }))
        setPaused(true)
        setBusy(null)
      },
    )
  }, [enabled, loaded, pages, busy, paused, key, translations, errors, fresh])

  const retry = useCallback(() => {
    setErrors({})
    setPaused(false)
  }, [])

  const again = useCallback((index: number) => {
    setErrors((all) => {
      const { [index]: _, ...rest } = all
      return rest
    })
    setPaused(false)
    setFresh(index)
  }, [])

  return { translations, busy, errors, paused, retry, again }
}
