'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { AppError, FilterOptions, MangaFilter, MangaItem, SourceInfo } from '../../../shared/types'
import { MangaCollection, ViewSwitch } from '@/components/manga'
import { useSettings } from '@/components/shell'
import { SourceSettings } from '@/components/source-settings'
import { Button, Chip, Empty, ErrorView, IconButton, Input, Modal, Page, Select, Spinner } from '@/components/ui'
import { call, toAppError, useQuery } from '@/lib/api'
import { label, languageName } from '@/lib/format'
import { t } from '../../../shared/i18n'

interface ListState {
  items: MangaItem[]
  /** Nombre reçu de la source, avant tout filtrage : c'est le décalage de la suite */
  offset: number
  end: boolean
  scroll: number
}

const cache = new Map<string, ListState>()
const EMPTY: ListState = { items: [], offset: 0, end: false, scroll: 0 }

function toggle(list: string[] | undefined, value: string): string[] {
  const current = list ?? []
  return current.includes(value) ? current.filter((v) => v !== value) : [...current, value]
}

function Filters({ info, options, value, onApply, onClose }: {
  info: SourceInfo
  options: FilterOptions
  value: MangaFilter
  onApply: (filter: MangaFilter) => void
  onClose: () => void
}) {
  const [draft, setDraft] = useState(value)
  const [search, setSearch] = useState('')
  const { multipleTags, tagsExclusion, year, author, originalLocale } = info.capabilities

  // Un clic inclut, un second exclut (si la source le permet), un troisième retire
  const cycleTag = (key: string) => {
    const tag = options.tags.find((t) => t.key === key)!
    const included = draft.tags?.some((t) => t.key === key)
    const excluded = draft.tagsExclude?.some((t) => t.key === key)
    const tags = (draft.tags ?? []).filter((t) => t.key !== key)
    const tagsExclude = (draft.tagsExclude ?? []).filter((t) => t.key !== key)
    if (!included && !excluded) return setDraft({ ...draft, tags: multipleTags ? [...tags, tag] : [tag], tagsExclude })
    if (included && tagsExclusion) tagsExclude.push(tag)
    setDraft({ ...draft, tags, tagsExclude })
  }

  const group = (title: string, field: 'states' | 'contentRating' | 'types' | 'demographics', values: string[]) =>
    values.length > 0 && (
      <section className="mb-5">
        <h3 className="mb-2 text-xs font-bold text-muted">{title}</h3>
        <div className="flex flex-wrap gap-1.5">
          {values.map((v) => (
            <Chip key={v} active={draft[field]?.includes(v)} onClick={() => setDraft({ ...draft, [field]: toggle(draft[field], v) })}>
              {label(v)}
            </Chip>
          ))}
        </div>
      </section>
    )

  const locales = (title: string, field: 'locale' | 'originalLocale') => (
    <section className="mb-5">
      <h3 className="mb-2 text-xs font-bold text-muted">{title}</h3>
      <Select
        value={draft[field] ?? ''}
        onChange={(v) => setDraft({ ...draft, [field]: v || undefined })}
        options={[{ value: '', label: t('Any') }, ...options.locales.map((l) => ({ value: l, label: languageName(l) }))]}
      />
    </section>
  )

  return (
    <Modal
      title={t('Filters')}
      wide
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={() => setDraft({ query: draft.query })}>
            {t('Reset')}
          </Button>
          <Button variant="primary" onClick={() => onApply(draft)}>
            {t('Apply')}
          </Button>
        </>
      }
    >
      {group(t('Status'), 'states', options.states)}
      {group(t('Content rating'), 'contentRating', options.contentRating)}
      {group('Type', 'types', options.types)}
      {group(t('Demographic'), 'demographics', options.demographics)}
      {options.locales.length > 0 && locales(t('Language'), 'locale')}
      {originalLocale && options.locales.length > 0 && locales(t('Original language'), 'originalLocale')}
      <div className="mb-5 flex flex-wrap gap-2">
        {year && (
          <Input
            type="number"
            placeholder={t('Year')}
            className="w-28"
            value={draft.year ?? ''}
            onChange={(e) => setDraft({ ...draft, year: e.target.value ? Number(e.target.value) : undefined })}
          />
        )}
        {author && (
          <Input placeholder={t('Author')} value={draft.author ?? ''} onChange={(e) => setDraft({ ...draft, author: e.target.value || undefined })} />
        )}
      </div>
      {options.tags.length > 0 && (
        <section>
          <div className="mb-3 flex items-center justify-between gap-3">
            <h3 className="text-xs font-bold text-muted">
              Genres{tagsExclusion && t(' · click twice to exclude')}
            </h3>
            <Input className="!h-8 w-44" placeholder={t('Search a genre')} value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {options.tags
              .filter((t) => t.title.toLowerCase().includes(search.toLowerCase()))
              .map((t) => (
                <Chip
                  key={t.key}
                  active={draft.tags?.some((x) => x.key === t.key)}
                  tone={draft.tagsExclude?.some((x) => x.key === t.key) ? 'exclude' : undefined}
                  onClick={() => cycleTag(t.key)}
                >
                  {t.title}
                </Chip>
              ))}
          </div>
        </section>
      )}
    </Modal>
  )
}

export default function SourcePage() {
  const params = useSearchParams()
  const name = params.get('name') ?? ''
  const q = params.get('q') ?? ''
  const tagKey = params.get('tag') ?? ''
  return <SourceList key={`${name} ${q} ${tagKey}`} name={name} initialQuery={q} tagKey={tagKey} tagTitle={params.get('tagTitle') ?? ''} />
}

function SourceList({ name, initialQuery, tagKey, tagTitle }: { name: string; initialQuery: string; tagKey: string; tagTitle: string }) {
  const router = useRouter()
  const { settings } = useSettings()
  const sources = useQuery(() => call('sources.list'), [name])
  const info = useQuery(() => call('source.info', name), [name])
  const options = useQuery(() => call('source.filters', name), [name])
  const source = sources.data?.find((s) => s.name === name)

  const [filter, setFilter] = useState<MangaFilter>(() => ({
    query: initialQuery || undefined,
    tags: tagKey ? [{ key: tagKey, title: tagTitle }] : undefined,
  }))
  const [order, setOrder] = useState<string>(() => (initialQuery ? 'RELEVANCE' : ''))
  const [text, setText] = useState(initialQuery)
  const [showFilters, setShowFilters] = useState(false)
  const [showSettings, setShowSettings] = useState(false)

  const key = `${name} ${order} ${JSON.stringify(filter)}`
  const [state, setState] = useState<ListState>(() => cache.get(key) ?? EMPTY)
  const [error, setError] = useState<AppError | null>(null)
  const [loading, setLoading] = useState(false)
  const busy = useRef('')
  const latest = useRef(key)
  latest.current = key
  const sentinel = useRef<HTMLDivElement>(null)

  const load = useCallback(async () => {
    const current = cache.get(key) ?? EMPTY
    if (busy.current === key || current.end) return
    busy.current = key
    setLoading(true)
    setError(null)
    try {
      const batch = await call('source.list', name, current.offset, order || null, filter)
      const known = new Set(current.items.map((m) => m.id))
      const added = batch.filter((m) => !known.has(m.id))
      const next = {
        items: [...current.items, ...added],
        offset: current.offset + batch.length,
        end: added.length === 0,
        scroll: current.scroll,
      }
      cache.set(key, next)
      if (latest.current === key) setState(next)
    } catch (e) {
      if (latest.current === key) setError(toAppError(e))
    } finally {
      if (busy.current === key) {
        busy.current = ''
        setLoading(false)
      }
    }
  }, [key])

  useEffect(() => {
    const cached = cache.get(key)
    setState(cached ?? EMPTY)
    setError(null)
    const scroller = document.getElementById('scroller')
    if (!cached) void load()
    else requestAnimationFrame(() => scroller?.scrollTo(0, cached.scroll))
    const remember = () => {
      const entry = cache.get(key)
      if (entry && scroller) entry.scroll = scroller.scrollTop
    }
    scroller?.addEventListener('scroll', remember)
    return () => scroller?.removeEventListener('scroll', remember)
  }, [key])

  useEffect(() => {
    const element = sentinel.current
    if (!element || error || loading || state.end || !state.items.length) return
    const observer = new IntersectionObserver((entries) => entries[0].isIntersecting && load(), {
      root: document.getElementById('scroller'),
      rootMargin: '600px',
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [load, error, loading, state])

  const refresh = () => {
    cache.delete(key)
    setState(EMPTY)
    void load()
  }

  const search = (value: string) => {
    const query = value.trim() || undefined
    const keep = info.data?.capabilities.searchWithFilters ? filter : {}
    setFilter({ ...keep, query })
    setOrder(query && info.data?.sortOrders.includes('RELEVANCE') ? 'RELEVANCE' : '')
  }

  const apply = (next: MangaFilter) => {
    setShowFilters(false)
    if (!info.data?.capabilities.searchWithFilters && next.query) {
      // Cette source ne combine pas recherche et filtres : les filtres l'emportent
      const { query: _, ...rest } = next
      setText('')
      return setFilter(rest)
    }
    setFilter(next)
  }

  const activeFilters = Object.entries(filter).filter(([k, v]) => k !== 'query' && v !== undefined && (!Array.isArray(v) || v.length)).length
  const visible = state.items.filter((m) => !(settings.disableNsfw && m.contentRating === 'ADULT'))

  return (
    <Page
      onBack={() => router.back()}
      title={source?.title ?? name}
      subtitle={source && `${languageName(source.locale)} · ${info.data?.domain ?? ''}`}
      actions={
        <>
          {info.data?.capabilities.search && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                search(text)
              }}
            >
              <Input placeholder={t('Search here')} value={text} onChange={(e) => setText(e.target.value)} />
            </form>
          )}
          {info.data && (
            <Select
              value={order || info.data.sortOrders[0]}
              onChange={setOrder}
              options={info.data.sortOrders.map((value) => ({ value, label: label(value) }))}
            />
          )}
          {options.data && (
            <Button icon="filter" variant={activeFilters ? 'primary' : 'soft'} onClick={() => setShowFilters(true)}>
              {t('Filters')}{activeFilters > 0 && ` · ${activeFilters}`}
            </Button>
          )}
          <ViewSwitch />
          <IconButton icon="refresh" label={t('Refresh')} onClick={refresh} />
          <IconButton
            icon="external"
            label={t('Open the site (for a check or to sign in)')}
            disabled={!info.data}
            onClick={async () => {
              await call('browser.open', `https://${info.data!.domain}/`)
              refresh()
            }}
          />
          <IconButton icon="settings" label={t('Source settings')} onClick={() => setShowSettings(true)} />
        </>
      }
    >
      {visible.length > 0 && <MangaCollection items={visible} />}
      {loading && <Spinner />}
      {error && <ErrorView error={error} onRetry={load} />}
      {!loading && !error && state.end && visible.length === 0 && <Empty icon="search" title={t('No results')} />}
      <div ref={sentinel} className="h-1" />

      {showFilters && info.data && options.data && (
        <Filters info={info.data} options={options.data} value={filter} onApply={apply} onClose={() => setShowFilters(false)} />
      )}
      {showSettings && (
        <SourceSettings
          name={name}
          onClose={() => {
            setShowSettings(false)
            info.reload()
            refresh()
          }}
        />
      )}
    </Page>
  )
}
