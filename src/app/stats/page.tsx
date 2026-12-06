'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Cover } from '@/components/manga'
import { useAction } from '@/components/shell'
import { Button, Empty, Page, Spinner, Tabs, useConfirm } from '@/components/ui'
import { call, useQuery } from '@/lib/api'
import { formatDuration, mangaHref } from '@/lib/format'
import { getLocale, t, tn } from '../../../shared/i18n'

export default function StatsPage() {
  const confirm = useConfirm()
  const run = useAction()
  const [days, setDays] = useState(7)
  const query = useQuery(() => call('stats.get', days), [days])
  const data = query.data
  const peak = Math.max(1, ...(data?.days.map((d) => d.ms) ?? []))
  return (
    <Page
      title={t('Statistics')}
      subtitle={t('Your reading time, kept on this PC.')}
      actions={
        <Tabs
          value={days}
          onChange={setDays}
          options={[
            { value: 7, label: t('7 days') },
            { value: 30, label: t('30 days') },
            { value: 365, label: t('1 year') },
            { value: 0, label: t('All') },
          ]}
        />
      }
    >
      {!data ? (
        <Spinner />
      ) : data.totalMs === 0 ? (
        <Empty icon="chart" title={t('No reading over this period yet')} />
      ) : (
        <>
          <div className="mb-8 grid grid-cols-3 gap-4">
            {[
              [t('Reading time'), formatDuration(data.totalMs)],
              [t('Pages read'), data.totalPages.toLocaleString(getLocale())],
              [t('Series|plural'), String(data.manga.length)],
            ].map(([name, value]) => (
              <div key={name} className="rounded-3xl bg-soft p-5">
                <p className="text-xs font-bold text-muted">{name}</p>
                <p className="mt-1 text-2xl font-extrabold tracking-tight">{value}</p>
              </div>
            ))}
          </div>
          <div className="mb-8 flex h-36 items-end gap-1 rounded-3xl border border-line p-5" aria-label={t('Reading time per day')}>
            {data.days.map((d) => (
              <div
                key={d.day}
                title={`${d.day} : ${formatDuration(d.ms)}`}
                className="max-w-10 min-w-0.5 flex-1 rounded-t-md bg-accent/80 hover:bg-accent"
                style={{ height: `${Math.max(3, (d.ms / peak) * 100)}%` }}
              />
            ))}
          </div>
          <ul className="flex flex-col gap-1">
            {data.manga.map(({ manga, ms, pages }) => (
              <li key={manga.id}>
                <Link href={mangaHref(manga.id)} className="flex items-center gap-4 rounded-2xl p-2.5 hover:bg-soft">
                  <Cover manga={manga} className="w-10 shrink-0 !rounded-lg" />
                  <span className="min-w-0 flex-1 truncate font-bold">{manga.title}</span>
                  <span className="text-xs text-muted">{tn(pages, '{n} page', '{n} pages')}</span>
                  <span className="w-36 shrink-0 text-right font-semibold whitespace-nowrap">{formatDuration(ms)}</span>
                </Link>
              </li>
            ))}
          </ul>
          <Button
            variant="danger"
            className="mt-8"
            onClick={async () => {
              if (await confirm({ title: t('Clear statistics?'), confirm: t('Clear'), danger: true }))
                run(async () => {
                  await call('stats.clear')
                  query.reload()
                })
            }}
          >
            {t('Clear statistics')}
          </Button>
        </>
      )}
    </Page>
  )
}
