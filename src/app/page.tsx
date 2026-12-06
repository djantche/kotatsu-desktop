'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import type { HistoryItem } from '../../shared/types'
import { Cover, MangaCollection, ViewSwitch } from '@/components/manga'
import { useAction, useReader } from '@/components/shell'
import { Button, Empty, ErrorView, Input, Menu, Page, Spinner, useConfirm } from '@/components/ui'
import { call, useQuery } from '@/lib/api'
import { formatDate, mangaHref } from '@/lib/format'
import { t } from '../../shared/i18n'

function Resume({ item }: { item: HistoryItem }) {
  const { manga, history } = item
  const read = useReader()
  return (
    <section className="mb-10 flex items-center gap-6 rounded-3xl bg-soft p-5">
      <Link href={mangaHref(manga.id)} className="w-28 shrink-0 rounded-2xl">
        <Cover manga={manga} className="shadow-float" />
      </Link>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-bold tracking-widest text-accent uppercase">{t('Continue reading')}</p>
        <h2 className="mt-1 truncate text-xl font-extrabold tracking-tight">{manga.title}</h2>
        <div className="mt-3 flex max-w-sm items-center gap-3">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-softer">
            <div className="h-full rounded-full bg-accent" style={{ width: `${Math.max(history.percent, 0) * 100}%` }} />
          </div>
          <span className="text-xs font-bold text-muted">{Math.round(Math.max(history.percent, 0) * 100)} %</span>
        </div>
        <Button variant="primary" icon="play" className="mt-4 !px-5" onClick={() => read({ manga: manga.id, chapter: history.chapterId, page: history.page })}>
          {t('Resume')}
        </Button>
      </div>
    </section>
  )
}

export default function HistoryPage() {
  const confirm = useConfirm()
  const run = useAction()
  const query = useQuery(() => call('history.list'), [], ['library'])
  const [search, setSearch] = useState('')

  const groups = useMemo(() => {
    const needle = search.trim().toLowerCase()
    const matching = (query.data ?? []).filter((x) => x.manga.title.toLowerCase().includes(needle))
    return [...Map.groupBy(matching, (x) => formatDate(x.history.updatedAt))]
  }, [query.data, search])

  const items = query.data ?? []

  return (
    <Page
      title={t('Resume')}
      subtitle={t('Where you left off.')}
      actions={
        items.length > 0 && (
          <>
            <Input placeholder={t('Filter history')} value={search} onChange={(e) => setSearch(e.target.value)} />
            <ViewSwitch />
            <Menu
              items={[
                {
                  label: t('Clear all history'),
                  icon: 'trash',
                  danger: true,
                  onSelect: async () => {
                    if (await confirm({ title: t('Clear all history?'), message: t('The progress of every manga will be forgotten.'), confirm: t('Clear'), danger: true }))
                      run(() => call('data.clear', 'history'))
                  },
                },
              ]}
            />
          </>
        )
      }
    >
      {query.error ? (
        <ErrorView error={query.error} onRetry={query.reload} />
      ) : !query.data ? (
        <Spinner />
      ) : items.length === 0 ? (
        <Empty icon="history" title={t('Nothing to resume yet')}>
          <p>{t('Find something to read, or import the backup from your phone.')}</p>
          <div className="flex gap-2">
            <Link href="/explore/" className="inline-flex h-10 items-center rounded-xl bg-accent px-4 font-semibold text-white">
              {t('Explore')}
            </Link>
            <Button
              onClick={() =>
                run(async () => {
                  const result = await call('backup.import')
                  if (result) query.reload()
                })
              }
            >
              {t('Import a backup')}
            </Button>
          </div>
        </Empty>
      ) : (
        <>
          {!search && <Resume item={items[0]} />}
          {groups.map(([date, list]) => (
            <section key={date} className="mb-10">
              <h3 className="mb-4 text-sm font-bold text-muted first-letter:uppercase">{date}</h3>
              <MangaCollection
                items={list.map((x) => x.manga)}
                showSource
                menu={(manga) => [
                  {
                    label: t('Remove from history'),
                    icon: 'trash',
                    danger: true,
                    onSelect: () => run(() => call('history.remove', [manga.id])),
                  },
                ]}
              />
            </section>
          ))}
        </>
      )}
    </Page>
  )
}
