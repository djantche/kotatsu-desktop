'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Chapter, Details } from '../../../shared/types'
import { Cover, FavouriteModal, MangaCollection, RenameModal } from '@/components/manga'
import { Alternatives } from '@/components/alternatives'
import { DownloadDialog } from '@/components/downloads'
import { Icon } from '@/components/icons'
import { RemoveDialog } from '@/components/library'
import { useAction, useReader, useSettings } from '@/components/shell'
import { TrackingDialog } from '@/components/tracking'
import { Button, Chip, Empty, ErrorView, IconButton, Input, Menu, Segmented, Spinner, Tabs } from '@/components/ui'
import { call, useQuery } from '@/lib/api'
import { chapterTitle, coverSrc, formatDate, formatDuration, label, plainText, sourceHref, thumbSrc } from '@/lib/format'
import { t } from '../../../shared/i18n'

export default function MangaPage() {
  const id = useSearchParams().get('id') ?? ''
  return <MangaView key={id} id={id} />
}

function Description({ text, collapsible }: { text: string; collapsible: boolean }) {
  const [open, setOpen] = useState(!collapsible)
  const plain = useMemo(() => plainText(text), [text])
  const paragraph = useRef<HTMLParagraphElement>(null)
  // Le bouton n'a de sens que si le texte est réellement coupé, ce que seule la mise en page sait
  const [cut, setCut] = useState(false)
  useEffect(() => {
    const element = paragraph.current
    if (!element || open) return
    const measure = () => setCut(element.scrollHeight > element.clientHeight + 1)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [plain, open])
  return (
    <div className="max-w-3xl">
      <p ref={paragraph} className={`selectable leading-relaxed whitespace-pre-line text-muted ${!open ? 'line-clamp-4' : ''}`}>{plain}</p>
      {cut && collapsible && (
        <button type="button" onClick={() => setOpen(!open)} className="mt-1 text-xs font-bold text-accent">
          {open ? t('Show less') : t('Read more')}
        </button>
      )}
    </div>
  )
}

/** La branche (traduction) à montrer : celle choisie, sinon celle de la lecture en cours, sinon la plus fournie. */
function pickBranch(details: Details): string | null {
  const chapters = details.manga.chapters ?? []
  const branches = new Map<string | null, number>()
  for (const c of chapters) branches.set(c.branch ?? null, (branches.get(c.branch ?? null) ?? 0) + 1)
  if (details.prefs.branch !== undefined && branches.has(details.prefs.branch)) return details.prefs.branch
  const reading = chapters.find((c) => c.id === details.history?.chapterId)
  if (reading) return reading.branch ?? null
  return [...branches].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
}

function Chapters({ details, branch, reload }: { details: Details; branch: string | null; reload: () => void }) {
  const run = useAction()
  const read = useReader()
  const { settings, update } = useSettings()
  const grid = settings.chapterView === 'grid'
  // La première page de chaque chapitre présent sur le disque sert de couverture
  const covers = useQuery(
    async (): Promise<Record<string, string>> => (grid ? call('library.chapterCovers', details.manga.id) : {}),
    [details.manga.id, grid, details.downloaded.length],
  )
  const [newestFirst, setNewestFirst] = useState(true)
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [removing, setRemoving] = useState<string[] | null>(null)
  const [anchor, setAnchor] = useState<string | null>(null)
  const { manga, history, downloaded, bookmarks, newChapters } = details

  const all = (manga.chapters ?? []).filter((c) => (c.branch ?? null) === branch)
  const readIndex = all.findIndex((c) => c.id === history?.chapterId)
  const shown = all.filter((c) => chapterTitle(c).toLowerCase().includes(search.trim().toLowerCase()))
  if (newestFirst) shown.reverse()

  const select = (chapter: Chapter, range: boolean) => {
    const next = new Set(selected)
    if (range && anchor) {
      const from = shown.findIndex((c) => c.id === anchor)
      const to = shown.findIndex((c) => c.id === chapter.id)
      for (const c of shown.slice(Math.min(from, to), Math.max(from, to) + 1)) next.add(c.id)
    } else if (next.has(chapter.id)) next.delete(chapter.id)
    else next.add(chapter.id)
    setAnchor(chapter.id)
    setSelected(next)
  }

  const act = (action: () => Promise<unknown>, message: string) =>
    run(async () => {
      await action()
      setSelected(new Set())
      reload()
    }, message)

  const ids = [...selected]
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Input placeholder={t('Search a chapter')} className="!h-9" value={search} onChange={(e) => setSearch(e.target.value)} />
        <Button small variant="ghost" icon="sort" onClick={() => setNewestFirst(!newestFirst)}>
          {newestFirst ? t('Newest first') : t('Oldest first')}
        </Button>
        <Segmented
          label={t('Chapter layout')}
          value={settings.chapterView}
          onChange={(chapterView) => update({ chapterView })}
          options={[
            { value: 'list', label: t('List'), icon: 'list' },
            { value: 'grid', label: t('Covers'), icon: 'grid' },
          ]}
        />
        <span className="flex-1" />
        {selected.size > 0 ? (
          <>
            <span className="text-xs font-bold">{t('{n} selected', { n: selected.size })}</span>
            {manga.source !== 'LOCAL' && (
              <Button small icon="download" onClick={() => act(() => call('downloads.add', manga.id, ids), t('Added to the queue'))}>
                {t('Download')}
              </Button>
            )}
            {ids.some((x) => downloaded.includes(x)) && (
              <Button small icon="trash" onClick={() => setRemoving(ids.filter((x) => downloaded.includes(x)))}>
                {t('Remove from offline')}
              </Button>
            )}
            <Button small variant="ghost" onClick={() => setSelected(new Set(shown.map((c) => c.id)))}>
              {t('All')}
            </Button>
            <Button small variant="ghost" onClick={() => setSelected(new Set())}>
              {t('Cancel')}
            </Button>
          </>
        ) : (
          <span className="text-xs text-muted">{t('Ctrl or Shift + click to select')}</span>
        )}
      </div>
      {shown.length === 0 ? (
        <Empty icon="list" title={t('No chapters')} />
      ) : (
        <ul
          className={grid ? 'grid gap-x-4 gap-y-6' : 'flex flex-col gap-0.5'}
          style={grid ? { gridTemplateColumns: `repeat(auto-fill, minmax(${settings.gridSize}px, 1fr))` } : undefined}
        >
          {shown.map((chapter) => {
            const index = all.indexOf(chapter)
            const current = index === readIndex
            const done = readIndex >= 0 && (index < readIndex || (current && history!.percent >= 1))
            const isNew = newChapters > 0 && index >= all.length - newChapters
            const open = (e: React.MouseEvent) => {
              if (selected.size || e.ctrlKey || e.metaKey || e.shiftKey) return select(chapter, e.shiftKey)
              read({ manga: manga.id, chapter: chapter.id, page: current ? history!.page : 0 })
            }
            const menu = (e: React.MouseEvent) => {
              e.preventDefault()
              select(chapter, false)
            }
            const marks = (
              <>
                {bookmarks.some((b) => b.chapterId === chapter.id) && <Icon name="bookmark" size={15} filled className="text-accent" />}
                {downloaded.includes(chapter.id) && (
                  <span title={t('Available on this PC')} aria-label={t('Available on this PC')} className="shrink-0 rounded-lg bg-emerald-500/12 p-1.5 text-emerald-600 dark:text-emerald-400">
                    <Icon name="drive" size={18} />
                  </span>
                )}
                {done && <Icon name="check" size={15} className="text-muted" />}
              </>
            )
            if (grid) {
              const cover = covers.data?.[chapter.id]
              return (
                <li key={chapter.id}>
                  <button type="button" onClick={open} onContextMenu={menu} className="group block w-full rounded-2xl text-left">
                    <div className={`relative overflow-hidden rounded-2xl ${selected.has(chapter.id) ? 'ring-3 ring-accent' : current ? 'ring-2 ring-accent/60' : ''}`}>
                      <Cover
                        manga={cover ? { source: manga.source, title: manga.title, coverUrl: cover } : manga}
                        className={`transition duration-300 group-hover:scale-105 ${done ? 'opacity-55' : ''} ${cover ? '' : 'brightness-50'}`}
                      />
                      {/* Sans fichier local, pas de première page : le numéro distingue les chapitres */}
                      {!cover && (
                        <span className="absolute inset-0 flex items-center justify-center text-2xl font-extrabold text-white">
                          {chapter.number > 0 ? Number(chapter.number.toFixed(2)) : index + 1}
                        </span>
                      )}
                      {isNew && <span className="absolute top-2 left-2 size-2.5 rounded-full bg-emerald-500" />}
                    </div>
                    <span className="mt-2 flex items-center gap-1.5">
                      <span className={`line-clamp-2 min-w-0 flex-1 text-xs leading-snug font-semibold ${done ? 'text-muted' : ''}`}>{chapterTitle(chapter)}</span>
                      {marks}
                    </span>
                  </button>
                </li>
              )
            }
            return (
              <li key={chapter.id} style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 52px' }}>
                <button
                  type="button"
                  onClick={open}
                  onContextMenu={menu}
                  className={`flex min-h-[52px] w-full items-center gap-3 rounded-xl px-3.5 py-2 text-left transition hover:bg-soft ${
                    selected.has(chapter.id) ? '!bg-accent/12' : current ? 'bg-soft' : ''
                  }`}
                >
                  <span className={`size-2 shrink-0 rounded-full ${current ? 'bg-accent' : isNew ? 'bg-emerald-500' : 'bg-transparent'}`} />
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate font-semibold ${done ? 'text-muted' : ''}`}>{chapterTitle(chapter)}</span>
                    <span className="block truncate text-xs text-muted">
                      {[formatDate(chapter.uploadDate), chapter.scanlator].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  {marks}
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {removing && (
        <RemoveDialog
          manga={manga}
          chapterIds={removing}
          onClose={() => setRemoving(null)}
          onDone={() => {
            setSelected(new Set())
            reload()
          }}
        />
      )}
    </>
  )
}

function Related({ id }: { id: string }) {
  const query = useQuery(() => call('manga.related', id), [id])
  if (query.error) return <ErrorView error={query.error} onRetry={query.reload} />
  if (!query.data) return <Spinner />
  if (!query.data.length) return <Empty icon="compass" title={t('Nothing similar found')} />
  return <MangaCollection items={query.data} />
}

function MangaView({ id }: { id: string }) {
  const router = useRouter()
  const run = useAction()
  const read = useReader()
  const { settings } = useSettings()
  const [renaming, setRenaming] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [tracking, setTracking] = useState(false)
  const links = useQuery(() => call('tracking.links', id), [id, tracking])
  const query = useQuery(() => call('manga.details', id), [id], ['library', 'downloads', 'updates'])
  // La fiche déjà connue s'affiche pendant que la source répond
  const known = useQuery(() => call('manga.get', id), [id])
  const sources = useQuery(() => call('sources.list'), [])
  const [tab, setTab] = useState<'chapters' | 'bookmarks' | 'related'>('chapters')
  const [favourite, setFavourite] = useState(false)
  const [alternatives, setAlternatives] = useState(false)
  const details = query.data
  const manga = details?.manga ?? known.data

  // La fiche s'affiche avec ce qui est en mémoire ; la source est interrogée ensuite, sans rien bloquer
  const refreshed = useRef<string | null>(null)
  const { setData } = query
  useEffect(() => {
    if (!details?.stale || refreshed.current === id) return
    refreshed.current = id
    call('manga.details', id, true).then(setData, () => {})
  }, [details?.stale, id, setData])

  if (!manga) {
    return query.error ? <ErrorView error={query.error} onRetry={query.reload} /> : <Spinner />
  }

  const branch = details ? pickBranch(details) : null
  const chapters = details?.manga.chapters?.filter((c) => (c.branch ?? null) === branch) ?? []
  const branches = [...new Set(details?.manga.chapters?.map((c) => c.branch ?? null) ?? [])]
  const history = details?.history
  const resume = chapters.find((c) => c.id === history?.chapterId)
  const start = resume ?? chapters[0]
  const sourceTitle = sources.data?.find((s) => s.name === manga.source)?.title ?? (manga.source === 'LOCAL' ? t('On this PC') : manga.source)
  const remote = manga.source !== 'LOCAL'

  const backdrop = coverSrc(manga)
  return (
    <div className="relative">
      {/* Ambiance tirée de la couverture, estompée vers le bas */}
      {backdrop && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-[460px] overflow-hidden opacity-40 dark:opacity-30"
          style={{ maskImage: 'linear-gradient(to bottom, #000 10%, transparent)' }}
        >
          <img src={thumbSrc(backdrop, 160)} alt="" className="size-full scale-125 object-cover blur-3xl saturate-150" draggable={false} />
        </div>
      )}
    <div className="relative mx-auto w-full max-w-[1200px] px-6 pt-5 pb-16 lg:px-10">
      <div className="mb-5 flex items-center justify-between">
        <IconButton icon="back" label={t('Back')} onClick={() => router.back()} />
        <div className="flex items-center gap-1">
          <IconButton icon="refresh" label={t('Refresh')} onClick={() => run(async () => query.setData(await call('manga.details', id, true)))} />
          <Menu
            items={[
              ...(manga.publicUrl
                ? [
                    { label: t('Open in browser'), icon: 'external' as const, onSelect: () => run(() => call('app.openExternal', manga.publicUrl)) },
                    { label: t('Copy link'), icon: 'link' as const, onSelect: () => run(() => call('app.copy', manga.publicUrl), t('Link copied')) },
                    { label: t('Open here (check, account)'), icon: 'compass' as const, onSelect: () => run(() => call('browser.open', manga.publicUrl)) },
                  ]
                : []),
              ...(remote ? [{ label: t('Search other sources'), icon: 'swap' as const, onSelect: () => setAlternatives(true) }] : []),
              { label: t('Rename…'), icon: 'edit', onSelect: () => setRenaming(true) },
              { label: t('Mark as read'), icon: 'check', onSelect: () => run(() => call('history.markRead', id)) },
              ...(history
                ? [{ label: t('Remove from history'), icon: 'trash' as const, danger: true, onSelect: () => run(() => call('history.remove', [id])) }]
                : []),
            ]}
          />
        </div>
      </div>

      <div className="animate-rise flex flex-col gap-8 md:flex-row">
        <Cover
          manga={{ ...manga, coverUrl: manga.largeCoverUrl ?? manga.coverUrl }}
          className="mx-auto w-52 shrink-0 self-start !rounded-3xl shadow-float md:mx-0 md:w-60"
        />
        <div className="min-w-0 flex-1">
          <div className="mb-2 flex flex-wrap items-center gap-2 text-xs font-bold">
            {remote ? (
              <Link href={sourceHref(manga.source)} className="rounded-full bg-accent/12 px-3 py-1 text-accent">
                {sourceTitle}
              </Link>
            ) : (
              <span className="rounded-full bg-accent/12 px-3 py-1 text-accent">{sourceTitle}</span>
            )}
            {manga.state && <span className="rounded-full bg-soft px-3 py-1">{label(manga.state)}</span>}
            {manga.contentRating === 'ADULT' && <span className="rounded-full bg-red-500/10 px-3 py-1 text-red-500">18+</span>}
            {manga.rating > 0 && (
              <span className="flex items-center gap-1 rounded-full bg-soft px-3 py-1">
                <Icon name="star" size={12} filled /> {(manga.rating * 10).toFixed(1)}
              </span>
            )}
          </div>
          <h1 className="selectable text-3xl leading-tight font-extrabold tracking-tight">{manga.title}</h1>
          {manga.altTitles.length > 0 && <p className="selectable mt-1 line-clamp-2 text-muted">{manga.altTitles.join(' · ')}</p>}
          {manga.authors.length > 0 && (
            <p className="mt-2 flex flex-wrap gap-x-3 font-semibold">
              {manga.authors.map((a) => (
                <Link key={a} href={`/search/?q=${encodeURIComponent(a)}`} className="hover:text-accent">
                  {a}
                </Link>
              ))}
            </p>
          )}

          <div className="mt-6 flex flex-wrap items-center gap-2">
            {!details && !query.error && (
              <Button variant="primary" icon="play" className="!h-12 !rounded-2xl !px-7" disabled>
                {t('Loading…')}
              </Button>
            )}
            {start && (
              <>
                <Button
                  variant="primary"
                  className="!h-12 !rounded-2xl !pr-6 !pl-5 shadow-lg shadow-accent/25"
                  onClick={() => read({ manga: id, chapter: start.id, page: resume ? history!.page : 0 })}
                >
                  <Icon name="play" size={18} filled />
                  <span className="flex flex-col items-start leading-tight">
                    <span>{resume ? t('Resume') : t('Start')}</span>
                    <span className="max-w-56 truncate text-[11px] font-semibold opacity-80">
                      {chapterTitle(start)}
                      {resume && history!.page > 0 ? ` · page ${history!.page + 1}` : ''}
                    </span>
                  </span>
                </Button>
                <IconButton
                  icon="eyeOff"
                  label={t('Read incognito')}
                  className="!size-12 !rounded-2xl bg-soft"
                  onClick={() => read({ manga: id, chapter: start.id, incognito: true })}
                />
              </>
            )}
            <Button icon="heart" className={`!h-12 !rounded-2xl ${details?.categories.length ? '!text-accent' : ''}`} onClick={() => setFavourite(true)}>
              {details?.categories.length ? t('In favourites') : t('Add to favourites')}
            </Button>
            <Button icon="sync" className={`!h-12 !rounded-2xl ${links.data?.length ? '!text-accent' : ''}`} onClick={() => setTracking(true)}>
              {links.data?.length ? t('Tracked') : t('Tracking')}
            </Button>
            {remote && chapters.length > 0 && (
              <Button icon="download" className="!h-12 !rounded-2xl" onClick={() => setDownloading(true)}>
                {t('Download')}
              </Button>
            )}
          </div>

          {history && (
            <p className="mt-4 text-xs font-semibold text-muted">
              {t('{percent}% read', { percent: Math.round(Math.max(history.percent, 0) * 100) })} · {formatDate(history.updatedAt)}
              {details!.readingMs > 60_000 && ` · ${t('{duration} of reading', { duration: formatDuration(details!.readingMs) })}`}
            </p>
          )}

          {manga.tags.length > 0 && (
            <div className="mt-5 flex flex-wrap gap-1.5">
              {manga.tags.map((t) => (
                <Chip
                  key={t.key}
                  onClick={() => remote && router.push(sourceHref(manga.source, `&tag=${encodeURIComponent(t.key)}&tagTitle=${encodeURIComponent(t.title)}`))}
                >
                  {t.title}
                </Chip>
              ))}
            </div>
          )}
          {manga.description && (
            <div className="mt-5">
              <Description text={manga.description} collapsible={settings.collapseDescription} />
            </div>
          )}
        </div>
      </div>

      <div className="mt-10 mb-5 flex flex-wrap items-center justify-between gap-3">
        <Tabs
          value={tab}
          onChange={setTab}
          options={[
            { value: 'chapters', label: `${t('Chapters')}${chapters.length ? ` · ${chapters.length}` : ''}` },
            { value: 'bookmarks', label: t('Bookmarks') },
            ...(remote ? [{ value: 'related' as const, label: t('Related') }] : []),
          ]}
        />
        {tab === 'chapters' && branches.length > 1 && (
          <div className="flex flex-wrap gap-1.5">
            {branches.map((b) => (
              <Chip
                key={b ?? ''}
                active={b === branch}
                onClick={() =>
                  run(async () => {
                    await call('manga.setPrefs', id, { branch: b })
                    query.reload()
                  })
                }
              >
                {b ?? t('Default')} · {details!.manga.chapters!.filter((c) => (c.branch ?? null) === b).length}
              </Chip>
            ))}
          </div>
        )}
      </div>

      {tab === 'related' ? (
        <Related id={id} />
      ) : !details ? (
        query.error ? <ErrorView error={query.error} onRetry={query.reload} /> : <Spinner />
      ) : tab === 'chapters' ? (
        <Chapters key={branch ?? ''} details={details} branch={branch} reload={query.reload} />
      ) : details.bookmarks.length === 0 ? (
        <Empty icon="bookmark" title={t('No bookmarks')} />
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(130px,1fr))] gap-4">
          {details.bookmarks.map((b) => (
            <li key={`${b.chapterId}-${b.page}`}>
              <button type="button" className="block w-full rounded-2xl text-left" onClick={() => read({ manga: id, chapter: b.chapterId, page: b.page })}>
                <img src={b.src} alt="" loading="lazy" className="aspect-[2/3] w-full rounded-2xl bg-soft object-cover" />
                <p className="mt-2 text-xs font-semibold text-muted">{t('Page')} {b.page + 1}</p>
              </button>
            </li>
          ))}
        </ul>
      )}

      {favourite && (
        <FavouriteModal
          mangaIds={[id]}
          onClose={() => {
            setFavourite(false)
            query.reload()
          }}
        />
      )}
      {alternatives && <Alternatives manga={manga} onClose={() => setAlternatives(false)} />}
      {renaming && <RenameModal manga={{ id, title: manga.title, originalTitle: (manga as { originalTitle?: string }).originalTitle }} onClose={() => setRenaming(false)} />}
      {downloading && (
        <DownloadDialog
          mangaId={id}
          onClose={() => {
            setDownloading(false)
            query.reload()
          }}
        />
      )}
      {tracking && (
        <TrackingDialog
          mangaId={id}
          title={(manga as { originalTitle?: string }).originalTitle ?? manga.title}
          onClose={() => setTracking(false)}
          onSettings={() => router.push('/settings/?section=tracking')}
        />
      )}
    </div>
    </div>
  )
}
