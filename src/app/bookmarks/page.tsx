'use client'

import Link from 'next/link'
import { useAction, useReader } from '@/components/shell'
import { Empty, ErrorView, IconButton, Page, Spinner } from '@/components/ui'
import { call, useQuery } from '@/lib/api'
import { mangaHref } from '@/lib/format'

export default function BookmarksPage() {
  const run = useAction()
  const read = useReader()
  const query = useQuery(() => call('bookmarks.list'), [], ['library'])
  return (
    <Page title="Signets" subtitle="Les pages que vous avez voulu garder.">
      {query.error ? (
        <ErrorView error={query.error} onRetry={query.reload} />
      ) : !query.data ? (
        <Spinner />
      ) : query.data.length === 0 ? (
        <Empty icon="bookmark" title="Aucun signet">
          <p>Pendant la lecture, appuyez sur B pour marquer une page.</p>
        </Empty>
      ) : (
        query.data.map(({ manga, bookmarks }) => (
          <section key={manga.id} className="mb-10">
            <Link href={mangaHref(manga.id)} className="mb-4 inline-block text-base font-bold hover:text-accent">
              {manga.title}
            </Link>
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(130px,1fr))] gap-4">
              {bookmarks.map((b) => (
                <li key={`${b.chapterId}-${b.page}`} className="group relative">
                  <button type="button" className="block w-full rounded-2xl text-left" onClick={() => read({ manga: manga.id, chapter: b.chapterId, page: b.page })}>
                    <div className="aspect-[2/3] overflow-hidden rounded-2xl bg-soft">
                      <img src={b.src} alt="" loading="lazy" className="size-full object-cover transition group-hover:scale-105" />
                    </div>
                    <p className="mt-2 text-xs font-semibold text-muted">
                      Page {b.page + 1} · {Math.round(b.percent * 100)} %
                    </p>
                  </button>
                  <IconButton
                    icon="trash"
                    label="Supprimer le signet"
                    className="absolute top-2 right-2 bg-raised opacity-0 shadow group-hover:opacity-100 focus-visible:opacity-100"
                    onClick={() =>
                      run(async () => {
                        const { src: _, createdAt: __, ...bookmark } = b
                        await call('bookmarks.toggle', bookmark)
                        query.reload()
                      })
                    }
                  />
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </Page>
  )
}
