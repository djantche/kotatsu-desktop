'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Cover } from '@/components/manga'
import { useAction } from '@/components/shell'
import { Button, Empty, ErrorView, Page, Spinner } from '@/components/ui'
import { call, useQuery } from '@/lib/api'
import { formatDate, mangaHref } from '@/lib/format'
import { t } from '../../../shared/i18n'

export default function UpdatesPage() {
  const run = useAction()
  const [checking, setChecking] = useState(false)
  const query = useQuery(() => call('updates.list'), [], ['updates', 'library'])
  const check = () =>
    run(async () => {
      setChecking(true)
      try {
        await call('updates.check')
      } finally {
        setChecking(false)
        query.reload()
      }
    })
  return (
    <Page
      title={t('Updates')}
      subtitle={t('Chapters released in your tracked favourites.')}
      actions={
        <>
          <Button variant="primary" icon="refresh" disabled={checking} onClick={check}>
            {checking ? t('Checking…') : t('Check now')}
          </Button>
          {!!query.data?.length && <Button onClick={() => run(() => call('updates.clear'))}>{t('Mark all as seen')}</Button>}
        </>
      }
    >
      {query.error ? (
        <ErrorView error={query.error} onRetry={query.reload} />
      ) : !query.data ? (
        <Spinner />
      ) : query.data.length === 0 ? (
        <Empty icon="bell" title={t('You are up to date')}>
          <p>{t('New chapters of your favourites will appear here.')}</p>
        </Empty>
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {query.data.map(({ manga, chapters, createdAt }) => (
            <li key={manga.id}>
              <Link href={mangaHref(manga.id)} className="flex items-center gap-4 rounded-2xl border border-line p-3 transition hover:bg-soft">
                <Cover manga={manga} className="w-16 shrink-0 !rounded-xl" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold">{manga.title}</p>
                  <p className="truncate text-xs text-muted">{chapters.slice(-3).reverse().join(' · ')}</p>
                  <p className="mt-1 text-xs text-muted">{formatDate(createdAt)}</p>
                </div>
                <span className="rounded-full bg-accent px-2.5 py-0.5 text-xs font-bold text-white">+{chapters.length}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Page>
  )
}
