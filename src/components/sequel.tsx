'use client'

// La suite d'un manga importé : la même série sur une source, comparée à vos fichiers pour ne proposer que ce qui
// vient après.
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Manga } from '../../shared/types'
import { chapterFacts, coverage, isCovered, type ChapterFacts } from '../../shared/chapters'
import { call, toAppError, useQuery } from '@/lib/api'
import { chapterTitle, mangaHref } from '@/lib/format'
import { searchSameSeries, type SameSeries } from '@/lib/sources'
import { DownloadDialog } from './downloads'
import { Icon } from './icons'
import { Cover } from './manga'
import { useAction, useReader } from './shell'
import { Button, Input, Menu, Modal, Spinner } from './ui'
import { t, tn } from '../../shared/i18n'

type Local = Manga & { originalTitle?: string }

/** Cherche la série sur les sources activées ; le choix lie la fiche locale à celle de la source. */
export function SequelFinder({ manga, onClose, onLinked }: { manga: Local; onClose: () => void; onLinked: () => void }) {
  const run = useAction()
  const [query, setQuery] = useState(manga.originalTitle ?? manga.title)
  const [found, setFound] = useState<SameSeries[]>([])
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const busy = !!progress && progress.done < progress.total
  // Une nouvelle recherche rend la précédente muette : ses réponses tardives ne se mélangent pas aux nouvelles
  const generation = useRef(0)

  const search = () => {
    const current = ++generation.current
    const live = () => current === generation.current
    setFound([])
    setError(null)
    searchSameSeries({
      mangaId: manga.id,
      query,
      perSource: 2,
      onProgress: (done, total) => live() && setProgress({ done, total }),
      onFound: (result) => live() && setFound((list) => (list.some((r) => r.item.id === result.item.id) ? list : [...list, result])),
    }).catch((e) => {
      if (!live()) return
      setError(toAppError(e).message)
      setProgress(null)
    })
  }
  useEffect(() => {
    search()
    return () => void generation.current++
  }, [])

  const link = (result: SameSeries) =>
    run(async () => {
      await call('manga.setSequel', manga.id, result.item.id)
      onLinked()
    }, t('Linked to {source}', { source: result.source.title }))

  return (
    <Modal title={t('Find what comes next')} onClose={onClose} wide>
      <p className="mb-4 text-sm text-muted">
        {t('Choose the same series on one of your sources: the app compares it with your files and offers to download the chapters that follow.')}
      </p>
      <form
        className="mb-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          search()
        }}
      >
        <Input autoFocus className="flex-1" value={query} onChange={(e) => setQuery(e.target.value)} aria-label={t('Title')} />
        <Button type="submit" icon="search" disabled={busy || !query.trim()}>
          {t('Search')}
        </Button>
      </form>
      {progress && (
        <div className="mb-3 flex items-center gap-3 text-xs font-semibold text-muted">
          <div className="h-1 flex-1 overflow-hidden rounded-full bg-softer">
            <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${(progress.done / Math.max(progress.total, 1)) * 100}%` }} />
          </div>
          {busy ? t('{done} of {total} sources searched', progress) : tn(found.length, '{n} result', '{n} results')}
        </div>
      )}
      {error && <p className="py-6 text-center text-sm text-muted">{error}</p>}
      {!error && !busy && progress && !found.length && (
        <p className="py-6 text-center text-sm text-muted">{t('Not found on your sources: try a shorter title, or enable other sources in Explore.')}</p>
      )}
      <ul className="flex flex-col gap-1">
        {found.map((result) => (
          <li key={result.item.id}>
            <button
              type="button"
              onClick={() => link(result)}
              className="group flex w-full items-center gap-4 rounded-2xl p-2 text-left transition hover:bg-soft"
            >
              <Cover manga={result.item} className="w-12 shrink-0 !rounded-lg" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-bold">{result.item.title}</span>
                <span className="block truncate text-xs text-muted">
                  {[result.source.title, result.item.chapterCount ? tn(result.item.chapterCount, '{n} chapter', '{n} chapters') : null, result.item.authors.join(', ')]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </span>
              <span className="flex items-center gap-1 text-xs font-bold text-accent opacity-0 transition group-hover:opacity-100">
                {t('Choose')}
                <Icon name="forward" size={14} />
              </span>
            </button>
          </li>
        ))}
        {busy && !found.length && <Spinner label={t('Searching your sources')} />}
      </ul>
    </Modal>
  )
}

/**
 * Sur la fiche d'un manga importé : où en sont vos fichiers face à la source liée, et de quoi télécharger
 * ou lire la suite. Sans lien, une invitation à le créer.
 */
export function SequelCard({ manga, facts, finding, setFinding }: {
  manga: Local
  /** Faits des chapitres de vos fichiers */
  facts: ChapterFacts[]
  finding: boolean
  setFinding: (open: boolean) => void
}) {
  const run = useAction()
  const read = useReader()
  const router = useRouter()
  const linked = useQuery(() => call('manga.sequel', manga.id), [manga.id])
  const sequel = linked.data ?? null
  const sources = useQuery(() => call('sources.list'), [])
  const [downloading, setDownloading] = useState(false)

  const done = () => {
    setFinding(false)
    linked.reload()
    setDownloading(true)
  }

  return (
    <>
      {sequel ? (
        <Linked
          sequel={sequel}
          facts={facts}
          sourceTitle={sources.data?.find((s) => s.name === sequel.source)?.title ?? sequel.source}
          onDownload={() => setDownloading(true)}
          onRead={(chapterId) => read({ manga: sequel.id, chapter: chapterId, page: 0 })}
          onOpen={() => router.push(mangaHref(sequel.id))}
          onChange={() => setFinding(true)}
          onUnlink={() => run(async () => (await call('manga.setSequel', manga.id, null), linked.reload()), t('Link removed'))}
        />
      ) : (
        linked.data === null && (
          <button
            type="button"
            onClick={() => setFinding(true)}
            className="mt-3 flex max-w-xl items-center gap-3 rounded-2xl border border-dashed border-line px-4 py-3 text-left transition hover:border-accent/50 hover:bg-soft"
          >
            <Icon name="compass" size={20} className="shrink-0 text-accent" />
            <span>
              <span className="block font-bold">{t('Find what comes next on a source')}</span>
              <span className="block text-xs text-muted">{t('Download the chapters that follow your files, from the same series online.')}</span>
            </span>
          </button>
        )
      )}
      {finding && <SequelFinder manga={manga} onClose={() => setFinding(false)} onLinked={done} />}
      {downloading && sequel && <DownloadDialog key={sequel.id} mangaId={sequel.id} after={facts} onClose={() => setDownloading(false)} />}
    </>
  )
}

function Linked({ sequel, facts, sourceTitle, onDownload, onRead, onOpen, onChange, onUnlink }: {
  sequel: Manga
  facts: ChapterFacts[]
  sourceTitle: string
  onDownload: () => void
  onRead: (chapterId: string) => void
  onOpen: () => void
  onChange: () => void
  onUnlink: () => void
}) {
  const details = useQuery(() => call('manga.details', sequel.id), [sequel.id], ['downloads'])
  const summary = useMemo(() => {
    const chapters = details.data?.manga.chapters
    if (!chapters) return null
    const remote = chapters.map((c) => chapterFacts(c))
    const reach = coverage(facts, remote)
    const state = remote.map((f) => isCovered(reach, f))
    const next = chapters.filter((_, i) => state[i] === false)
    const saved = new Set(details.data!.downloaded)
    return { next, unsure: state.filter((s) => s === null).length, saved: next.filter((c) => saved.has(c.id)).length }
  }, [details.data, facts])

  const status = details.error
    ? t('The source could not be reached.')
    : !summary
      ? t('Looking for new chapters…')
      : summary.next.length
        ? [
            tn(summary.next.length, '{n} chapter after your files', '{n} chapters after your files'),
            summary.saved ? tn(summary.saved, '{n} downloaded', '{n} downloaded|plural') : null,
          ]
            .filter(Boolean)
            .join(' · ')
        : summary.unsure
          ? t('Tell the app where your files stop: the source does not group its chapters by volume.')
          : t('You have everything this source offers for now.')

  return (
    <div className="mt-3 flex max-w-xl items-center gap-4 rounded-2xl bg-soft p-3 pr-2">
      <button type="button" onClick={onOpen} className="w-11 shrink-0 rounded-lg" aria-label={t('Open the page')}>
        <Cover manga={sequel} className="!rounded-lg" />
      </button>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-bold">{t('What comes next, on {source}', { source: sourceTitle })}</p>
        <p className="truncate text-xs text-muted" title={summary?.next[0] ? t('From {chapter}', { chapter: chapterTitle(summary.next[0]) }) : undefined}>
          {status}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {summary && summary.next.length > 0 && (
          <Button small variant="ghost" icon="play" onClick={() => onRead(summary.next[0].id)}>
            {t('Read')}
          </Button>
        )}
        <Button small variant="primary" icon="download" onClick={onDownload} disabled={!details.data}>
          {t('Download')}
        </Button>
        <Menu
          items={[
            { label: t('Open the page'), icon: 'external', onSelect: onOpen },
            { label: t('Choose another source…'), icon: 'swap', onSelect: onChange },
            { label: t('Remove the link'), icon: 'close', danger: true, onSelect: onUnlink },
          ]}
        />
      </div>
    </div>
  )
}
