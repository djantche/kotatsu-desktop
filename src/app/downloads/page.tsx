'use client'

import Link from 'next/link'
import { useState } from 'react'
import type { MangaItem } from '../../../shared/types'
import { RemoveDialog } from '@/components/library'
import { Cover } from '@/components/manga'
import { useAction } from '@/components/shell'
import { Button, Empty, IconButton, Page, Spinner } from '@/components/ui'
import { call, useQuery } from '@/lib/api'
import { formatBytes, mangaHref } from '@/lib/format'
import { t, tn, tx } from '../../../shared/i18n'

const STATUS = { queued: 'Waiting', running: 'In progress', paused: 'Paused', done: 'Completed', error: 'Failed' }

export default function DownloadsPage() {
  const run = useAction()
  const jobs = useQuery(() => call('downloads.jobs'), [], ['downloads'])
  const library = useQuery(() => call('downloads.library'), [], ['downloads'])
  const [removing, setRemoving] = useState<MangaItem | null>(null)
  if (!jobs.data || !library.data) return <Spinner />
  return (
    <Page title={t('Downloads')} subtitle={t('To read without a connection.')}>
      {jobs.data.length === 0 && library.data.length === 0 && (
        <Empty icon="download" title={t('Nothing downloaded')}>
          <p>{t('On a manga page, choose “Download”.')}</p>
        </Empty>
      )}
      {jobs.data.length > 0 && (
        <section className="mb-10 flex flex-col gap-2">
          <div className="mb-1 flex items-center justify-between">
            <h2 className="text-sm font-bold text-muted">{t('Queue')}</h2>
            <Button
              small
              variant="ghost"
              onClick={() =>
                run(async () => {
                  for (const j of jobs.data!) if (j.status === 'done') await call('downloads.cancel', j.id)
                })
              }
            >
              {t('Remove finished')}
            </Button>
          </div>
          {jobs.data.map((job) => (
            <div key={job.id} className="flex items-center gap-4 rounded-2xl border border-line p-3">
              <Cover manga={{ title: job.title, source: job.source, coverUrl: job.cover }} className="w-11 shrink-0 !rounded-lg" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold">{job.title}</p>
                <p className="truncate text-xs text-muted">
                  {tx(STATUS[job.status])} · {t('{done}/{total} chapters', { done: job.done, total: job.total })} {job.error && `· ${job.error}`}
                </p>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-softer">
                  <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${((job.done + job.current) / job.total) * 100}%` }} />
                </div>
              </div>
              {(job.status === 'running' || job.status === 'queued') && (
                <IconButton icon="pause" label={t('Pause')} onClick={() => run(() => call('downloads.pause', job.id))} />
              )}
              {(job.status === 'paused' || job.status === 'error') && (
                <IconButton icon="play" label={t('Resume')} onClick={() => run(() => call('downloads.resume', job.id))} />
              )}
              <IconButton icon="close" label={t('Remove from queue')} onClick={() => run(() => call('downloads.cancel', job.id))} />
            </div>
          ))}
        </section>
      )}
      {library.data.length > 0 && (
        <section>
          <h2 className="mb-3 text-sm font-bold text-muted">
            {t('Available offline')} · {formatBytes(library.data.reduce((s, x) => s + x.bytes, 0))}
          </h2>
          <ul className="grid gap-3 lg:grid-cols-2">
            {library.data.map(({ manga, chapters, bytes }) => (
              <li key={manga.id} className="flex items-center gap-4 rounded-2xl border border-line p-3">
                <Link href={mangaHref(manga.id)} className="flex min-w-0 flex-1 items-center gap-4">
                  <Cover manga={manga} className="w-14 shrink-0 !rounded-xl" />
                  <div className="min-w-0">
                    <p className="truncate font-bold">{manga.title}</p>
                    <p className="text-xs text-muted">
                      {tn(chapters, '{n} chapter', '{n} chapters')} · {formatBytes(bytes)}
                    </p>
                  </div>
                </Link>
                <IconButton icon="trash" label={t('Remove…')} onClick={() => setRemoving(manga)} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {removing && <RemoveDialog manga={removing} onClose={() => setRemoving(null)} onDone={library.reload} />}
    </Page>
  )
}
