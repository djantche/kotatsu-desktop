// La même série sur les sources que vous utilisez : quelques-unes interrogées à la fois, chaque trouvaille
// annoncée dès qu'elle arrive.
import type { MangaItem, Source } from '../../shared/types'
import { call } from './api'
import { t } from '../../shared/i18n'

export interface SameSeries {
  item: MangaItem
  source: Source
}

export async function searchSameSeries({ mangaId, query, exclude, perSource = 1, onFound, onProgress }: {
  mangaId: string
  query: string
  /** Source à laisser de côté : celle du manga lui-même */
  exclude?: string
  /** Résultats gardés par source, les plus ressemblants d'abord */
  perSource?: number
  onFound: (found: SameSeries) => void
  onProgress: (done: number, total: number) => void
}): Promise<void> {
  const targets = (await call('sources.list')).filter((s) => (s.enabled || s.pinned) && !s.isBroken && s.name !== exclude && s.name !== 'LOCAL')
  if (!targets.length) throw new Error(t('Enable a few sources first, in Explore.'))
  let index = 0
  let done = 0
  onProgress(0, targets.length)
  const worker = async () => {
    while (index < targets.length) {
      const source = targets[index++]
      try {
        const items = await call('manga.alternatives', mangaId, source.name, query.trim())
        for (const item of items.slice(0, perSource)) onFound({ item, source })
      } catch {
        // Une source en échec n'empêche pas les autres
      }
      onProgress(++done, targets.length)
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker))
}
