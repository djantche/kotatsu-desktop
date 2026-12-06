'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import type { Manga, MangaItem, Source } from '../../shared/types'
import { call } from '@/lib/api'
import { mangaHref } from '@/lib/format'
import { Cover } from './manga'
import { useAction } from './shell'
import { Button, Modal, useConfirm } from './ui'
import { t } from '../../shared/i18n'

/** La même série ailleurs, avec la possibilité d'y transporter sa progression. */
export function Alternatives({ manga, onClose }: { manga: Manga; onClose: () => void }) {
  const confirm = useConfirm()
  const router = useRouter()
  const run = useAction()
  const [found, setFound] = useState<{ source: Source; item: MangaItem }[]>([])
  const [progress, setProgress] = useState({ done: 0, total: 0 })
  const [migrating, setMigrating] = useState(false)

  useEffect(() => {
    let alive = true
    run(async () => {
      const all = await call('sources.list')
      const origin = all.find((s) => s.name === manga.source)
      // Les sources que vous utilisez d'abord, sinon celles de la même langue
      let targets = all.filter((s) => (s.enabled || s.pinned) && !s.isBroken && s.name !== manga.source)
      if (!targets.length) {
        targets = all.filter((s) => !s.isBroken && s.name !== manga.source && s.locale === origin?.locale).slice(0, 25)
      }
      setProgress({ done: 0, total: targets.length })
      let index = 0
      const worker = async () => {
        while (alive && index < targets.length) {
          const source = targets[index++]
          try {
            const items = await call('manga.alternatives', manga.id, source.name)
            if (alive && items.length) setFound((f) => [...f, { source, item: items[0] }])
          } catch {
            // Une source en échec n'empêche pas les autres
          }
          if (alive) setProgress((p) => ({ ...p, done: p.done + 1 }))
        }
      }
      await Promise.all(Array.from({ length: 4 }, worker))
    })
    return () => {
      alive = false
    }
  }, [manga.id])

  const migrate = async (item: MangaItem) => {
    if (!(await confirm({ title: t('Switch source?'), message: t('Favourites and progress will be moved to this source.'), confirm: t('Move') }))) return
    run(async () => {
      setMigrating(true)
      try {
        await call('manga.migrate', manga.id, item.id)
        onClose()
        router.replace(mangaHref(item.id))
      } finally {
        setMigrating(false)
      }
    })
  }

  return (
    <Modal title={t('On other sources')} onClose={onClose} wide>
      <p className="mb-4 text-xs font-semibold text-muted">
        {progress.done < progress.total ? `${t('Searching…')} ${progress.done}/${progress.total}` : t('{n} result(s)', { n: found.length })}
      </p>
      <ul className="flex flex-col gap-2">
        {found.map(({ source, item }) => (
          <li key={item.id} className="flex items-center gap-4 rounded-2xl border border-line p-3">
            <Cover manga={item} className="w-12 shrink-0 !rounded-lg" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-bold">{item.title}</p>
              <p className="text-xs text-muted">{source.title}</p>
            </div>
            <Button
              small
              variant="ghost"
              onClick={() => {
                onClose()
                router.push(mangaHref(item.id))
              }}
            >
              {t('View')}
            </Button>
            <Button small icon="swap" disabled={migrating} onClick={() => migrate(item)}>
              {t('Migrate')}
            </Button>
          </li>
        ))}
      </ul>
    </Modal>
  )
}
