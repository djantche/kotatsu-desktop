'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Cover } from '@/components/manga'
import { useAction } from '@/components/shell'
import { Button, Empty, Page, Spinner, Tabs, useConfirm } from '@/components/ui'
import { call, useQuery } from '@/lib/api'
import { formatDuration, mangaHref } from '@/lib/format'

export default function StatsPage() {
  const confirm = useConfirm()
  const run = useAction()
  const [days, setDays] = useState(7)
  const query = useQuery(() => call('stats.get', days), [days])
  const data = query.data
  const peak = Math.max(1, ...(data?.days.map((d) => d.ms) ?? []))
  return (
    <Page
      title="Statistiques"
      subtitle="Votre temps de lecture, gardé sur ce PC."
      actions={
        <Tabs
          value={days}
          onChange={setDays}
          options={[
            { value: 7, label: '7 jours' },
            { value: 30, label: '30 jours' },
            { value: 365, label: '1 an' },
            { value: 0, label: 'Tout' },
          ]}
        />
      }
    >
      {!data ? (
        <Spinner />
      ) : data.totalMs === 0 ? (
        <Empty icon="chart" title="Pas encore de lecture sur cette période" />
      ) : (
        <>
          <div className="mb-8 grid grid-cols-3 gap-4">
            {[
              ['Temps de lecture', formatDuration(data.totalMs)],
              ['Pages lues', data.totalPages.toLocaleString('fr')],
              ['Séries', String(data.manga.length)],
            ].map(([name, value]) => (
              <div key={name} className="rounded-3xl bg-soft p-5">
                <p className="text-xs font-bold text-muted">{name}</p>
                <p className="mt-1 text-2xl font-extrabold tracking-tight">{value}</p>
              </div>
            ))}
          </div>
          <div className="mb-8 flex h-36 items-end gap-1 rounded-3xl border border-line p-5" aria-label="Temps de lecture par jour">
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
                  <span className="text-xs text-muted">{pages} page{pages > 1 ? 's' : ''}</span>
                  <span className="w-24 text-right font-semibold">{formatDuration(ms)}</span>
                </Link>
              </li>
            ))}
          </ul>
          <Button
            variant="danger"
            className="mt-8"
            onClick={async () => {
              if (await confirm({ title: 'Effacer les statistiques ?', confirm: 'Effacer', danger: true }))
                run(async () => {
                  await call('stats.clear')
                  query.reload()
                })
            }}
          >
            Effacer les statistiques
          </Button>
        </>
      )}
    </Page>
  )
}
