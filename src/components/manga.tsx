'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ListMode, Manga, MangaItem } from '../../shared/types'
import { call, useQuery } from '@/lib/api'
import { coverSrc, label, mangaHref, readerHref, thumbSrc } from '@/lib/format'
import { Icon } from './icons'
import { useSourceTitle } from './source'
import { useAction, useSettings } from './shell'
import { Button, Checkbox, IconButton, Input, MenuList, Modal, Slider, Spinner, type MenuItem } from './ui'

export function Cover({ manga, className = '' }: { manga: Pick<Manga, 'coverUrl' | 'source' | 'title'>; className?: string }) {
  const src = coverSrc(manga)
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  // 0 : miniature, 1 : image d'origine, 2 : rien d'affichable
  const [attempt, setAttempt] = useState(0)
  const [loaded, setLoaded] = useState(false)
  useEffect(() => {
    setAttempt(0)
    setLoaded(false)
  }, [src])
  useLayoutEffect(() => {
    const element = box.current
    if (!element) return
    const measure = () => setWidth((w) => Math.max(w, element.offsetWidth))
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  const shown = src && width && attempt < 2 ? (attempt === 0 ? thumbSrc(src, width) : src) : null
  return (
    <div ref={box} className={`relative aspect-[2/3] overflow-hidden rounded-2xl bg-soft ${className}`}>
      {shown ? (
        <img
          src={shown}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          onLoad={() => setLoaded(true)}
          onError={() => setAttempt((n) => n + 1)}
          className={`size-full object-cover transition-opacity duration-300 ${loaded ? 'opacity-100' : 'opacity-0'}`}
        />
      ) : src && attempt < 2 ? null : (
        <div className="flex size-full items-center justify-center p-3 text-center text-xs font-semibold text-muted">
          {manga.title}
        </div>
      )}
    </div>
  )
}

export function FavouriteModal({ mangaIds, onClose }: { mangaIds: string[]; onClose: () => void }) {
  const run = useAction()
  const categories = useQuery(() => call('categories.list'), [])
  const [selected, setSelected] = useState<number[] | null>(null)
  const [title, setTitle] = useState('')

  useEffect(() => {
    if (mangaIds.length !== 1) return setSelected([])
    call('manga.details', mangaIds[0]).then((d) => setSelected(d.categories), () => setSelected([]))
  }, [mangaIds[0]])

  const create = async () => {
    const id = await call('categories.create', title)
    setTitle('')
    setSelected((s) => [...(s ?? []), id])
    categories.reload()
  }
  const save = () =>
    run(async () => {
      for (const id of mangaIds) await call('favourites.set', id, selected ?? [])
      onClose()
    })

  return (
    <Modal
      title="Ranger dans les favoris"
      onClose={onClose}
      footer={
        <Button variant="primary" onClick={save} disabled={!selected}>
          Enregistrer
        </Button>
      }
    >
      {!selected || !categories.data ? (
        <Spinner />
      ) : (
        <div className="flex flex-col gap-1">
          {categories.data.map((c) => (
            <Checkbox
              key={c.id}
              className="w-full rounded-xl px-3 py-2.5 font-semibold hover:bg-soft"
              checked={selected.includes(c.id)}
              onChange={(on) => setSelected(on ? [...selected, c.id] : selected.filter((x) => x !== c.id))}
            >
              <span className="flex-1">{c.title}</span>
              <span className="text-xs text-muted">{c.count}</span>
            </Checkbox>
          ))}
          <form
            className="mt-3 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              if (title.trim()) run(create)
            }}
          >
            <Input className="min-w-0 flex-1" placeholder="Nouvelle catégorie" value={title} onChange={(e) => setTitle(e.target.value)} />
            <Button type="submit" icon="plus" disabled={!title.trim()}>
              Créer
            </Button>
          </form>
        </div>
      )}
    </Modal>
  )
}

interface CollectionProps {
  items: MangaItem[]
  /** Texte secondaire sous le titre */
  caption?: (manga: MangaItem) => string | undefined
  menu?: (manga: MangaItem) => MenuItem[]
  mode?: ListMode
  showSource?: boolean
}

function useCardMenu(extra?: CollectionProps['menu']) {
  const router = useRouter()
  const run = useAction()
  const [open, setOpen] = useState<{ manga: MangaItem; x: number; y: number } | null>(null)
  const [favourite, setFavourite] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    const close = () => setOpen(null)
    window.addEventListener('click', close)
    window.addEventListener('wheel', close)
    window.addEventListener('blur', close)
    return () => {
      window.removeEventListener('click', close)
      window.removeEventListener('wheel', close)
      window.removeEventListener('blur', close)
    }
  }, [open])

  const resume = async (manga: MangaItem) => {
    const details = await call('manga.details', manga.id)
    const chapter = details.history?.chapterId ?? details.manga.chapters?.[0]?.id
    if (chapter) router.push(readerHref(manga.id, chapter, details.history?.page ?? 0))
    else router.push(mangaHref(manga.id))
  }

  const element = (
    <>
      {open && (
        <div
          role="menu"
          className="animate-fade fixed z-50 w-60 rounded-2xl border border-line bg-raised p-1.5 shadow-float"
          style={{ left: Math.min(open.x, window.innerWidth - 250), top: Math.min(open.y, window.innerHeight - 280) }}
        >
          <MenuList
            onDone={() => setOpen(null)}
            items={[
              { label: 'Lire', icon: 'play', onSelect: () => run(() => resume(open.manga)) },
              { label: 'Favoris…', icon: 'heart', onSelect: () => setFavourite(open.manga.id) },
              { label: 'Marquer comme lu', icon: 'check', onSelect: () => run(() => call('history.markRead', open.manga.id)) },
              ...(open.manga.publicUrl
                ? [{ label: 'Ouvrir le site', icon: 'external' as const, onSelect: () => run(() => call('app.openExternal', open.manga.publicUrl)) }]
                : []),
              ...(extra?.(open.manga) ?? []),
            ]}
          />
        </div>
      )}
      {favourite && <FavouriteModal mangaIds={[favourite]} onClose={() => setFavourite(null)} />}
    </>
  )
  const onContextMenu = (manga: MangaItem) => (e: React.MouseEvent) => {
    e.preventDefault()
    setOpen({ manga, x: e.clientX, y: e.clientY })
  }
  return { element, onContextMenu }
}

function Badges({ manga }: { manga: MangaItem }) {
  const { settings } = useSettings()
  if (manga.missing) {
    return (
      <div className="absolute inset-0 flex items-center justify-center rounded-2xl bg-black/55 p-2 text-center text-xs font-bold text-white" title="Fichiers introuvables">
        <Icon name="warning" size={22} />
      </div>
    )
  }
  if (!settings.showBadges) return null
  return (
    <div className="absolute top-2 right-2 left-2 flex items-start justify-between">
      <span>
        {manga.newChapters > 0 && (
          <span className="rounded-full bg-accent px-2 py-0.5 text-[11px] font-bold text-white shadow">+{manga.newChapters}</span>
        )}
      </span>
      {manga.favourite && (
        <span className="flex size-6 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur">
          <Icon name="heart" size={12} filled />
        </span>
      )}
    </div>
  )
}

function ProgressBar({ manga }: { manga: MangaItem }) {
  const { settings } = useSettings()
  if (!settings.showProgress || manga.percent < 0) return null
  return (
    <div className="absolute inset-x-2 bottom-2 h-1 overflow-hidden rounded-full bg-black/45 backdrop-blur">
      <div className="h-full rounded-full bg-accent" style={{ width: `${Math.min(manga.percent, 1) * 100}%` }} />
    </div>
  )
}

export function MangaCollection({ items, caption, menu, mode, showSource }: CollectionProps) {
  const { settings } = useSettings()
  const view = mode ?? settings.listMode
  const { element, onContextMenu } = useCardMenu(menu)
  const sourceTitle = useSourceTitle()
  const secondary = (m: MangaItem) => caption?.(m) ?? (showSource ? sourceTitle(m.source) : m.authors[0])

  if (view === 'grid') {
    return (
      <>
        <ul className="grid gap-x-5 gap-y-8" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${settings.gridSize}px, 1fr))` }}>
          {items.map((manga) => (
            <li key={manga.id}>
              <Link href={mangaHref(manga.id)} draggable={false} onContextMenu={onContextMenu(manga)} className="group block rounded-2xl">
                <div className="relative transition duration-200 group-hover:-translate-y-1">
                  <Cover manga={manga} className="group-hover:shadow-float" />
                  <Badges manga={manga} />
                  <ProgressBar manga={manga} />
                </div>
                <p className="mt-2.5 line-clamp-2 leading-snug font-bold">{manga.title}</p>
                {secondary(manga) && <p className="mt-0.5 truncate text-xs text-muted">{secondary(manga)}</p>}
              </Link>
            </li>
          ))}
        </ul>
        {element}
      </>
    )
  }

  const detailed = view === 'detailed'
  return (
    <>
      <ul className={detailed ? 'grid gap-3 lg:grid-cols-2' : 'flex flex-col gap-1'}>
        {items.map((manga) => (
          <li key={manga.id}>
            <Link
              href={mangaHref(manga.id)}
              draggable={false}
              onContextMenu={onContextMenu(manga)}
              className={`flex items-center gap-4 rounded-2xl p-2.5 transition hover:bg-soft ${detailed ? 'border border-line' : ''}`}
            >
              <Cover manga={manga} className={`shrink-0 !rounded-xl ${detailed ? 'w-24' : 'w-11'}`} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold">{manga.title}</p>
                <p className="truncate text-xs text-muted">{secondary(manga)}</p>
                {detailed && (
                  <p className="mt-2 line-clamp-2 text-xs text-muted">
                    {[manga.state && label(manga.state), ...manga.tags.map((t) => t.title)].filter(Boolean).join(' · ')}
                  </p>
                )}
              </div>
              {manga.newChapters > 0 && (
                <span className="rounded-full bg-accent px-2 py-0.5 text-[11px] font-bold text-white">+{manga.newChapters}</span>
              )}
              {manga.percent >= 0 && <span className="text-xs font-semibold text-muted">{Math.round(manga.percent * 100)} %</span>}
            </Link>
          </li>
        ))}
      </ul>
      {element}
    </>
  )
}

export function ViewSwitch() {
  const { settings, update } = useSettings()
  const next: Record<ListMode, ListMode> = { grid: 'detailed', detailed: 'list', list: 'grid' }
  return (
    <>
      {settings.listMode === 'grid' && (
        <Slider
          label="Taille des couvertures"
          min={110}
          max={260}
          step={10}
          value={settings.gridSize}
          format={(v) => `${v} px`}
          onChange={(gridSize) => update({ gridSize })}
          className="w-24"
        />
      )}
      <IconButton
        icon={settings.listMode === 'grid' ? 'grid' : 'list'}
        label="Changer de présentation"
        onClick={() => update({ listMode: next[settings.listMode] })}
      />
    </>
  )
}
