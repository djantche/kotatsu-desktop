'use client'

// Corriger la fiche d'un manga, à la main ou d'après AniList ou une source qui publie la même série.
import { useEffect, useState, type ReactNode } from 'react'
import type { Manga, MangaEdit, MetadataField, MetadataResult } from '../../shared/types'
import { call, toAppError } from '@/lib/api'
import { coverSrc, label, plainText } from '@/lib/format'
import { searchSameSeries } from '@/lib/sources'
import { Icon } from './icons'
import { Cover } from './manga'
import { useAction } from './shell'
import { Button, Checkbox, Input, inputClass, Modal, Select, Spinner, Tabs } from './ui'
import { t } from '../../shared/i18n'

type Shown = Manga & { originalTitle?: string }

const STATES = ['ONGOING', 'FINISHED', 'PAUSED', 'ABANDONED', 'UPCOMING'] as const

const split = (text: string, separator: RegExp) => text.split(separator).map((x) => x.trim()).filter(Boolean)

function Field({ label: text, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-bold text-muted">{text}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-muted">{hint}</span>}
    </label>
  )
}

export function EditInfoDialog({ manga, edited, start, onClose }: {
  manga: Shown
  edited: boolean
  start: 'edit' | 'search'
  onClose: () => void
}) {
  const [tab, setTab] = useState(start)
  const [current, setCurrent] = useState<Shown>(manga)
  const reload = async () => {
    const fresh = await call('manga.get', manga.id)
    if (fresh) setCurrent(fresh)
  }
  return (
    <Modal title={t('Manga information')} onClose={onClose} wide>
      <div className="mb-4">
        <Tabs
          value={tab}
          onChange={setTab}
          options={[
            { value: 'edit', label: t('Edit') },
            { value: 'search', label: t('Find online') },
          ]}
        />
      </div>
      {tab === 'edit' ? (
        <EditForm key={JSON.stringify(current)} manga={current} edited={edited} onSaved={onClose} onCover={reload} />
      ) : (
        <Finder manga={current} onApplied={onClose} />
      )}
    </Modal>
  )
}

function EditForm({ manga, edited, onSaved, onCover }: { manga: Shown; edited: boolean; onSaved: () => void; onCover: () => Promise<void> }) {
  const run = useAction()
  const [title, setTitle] = useState(manga.title)
  const [description, setDescription] = useState(manga.description ? plainText(manga.description) : '')
  const [authors, setAuthors] = useState(manga.authors.join(', '))
  const [tags, setTags] = useState(manga.tags.map((x) => x.title).join(', '))
  const [state, setState] = useState<string | null>(manga.state)
  const [altTitles, setAltTitles] = useState(manga.altTitles.join('\n'))

  const save = () =>
    run(async () => {
      const patch: MangaEdit = {}
      // Seul ce qui a changé devient une correction : le reste suit toujours la source
      if (description !== (manga.description ? plainText(manga.description) : '')) patch.description = description
      if (authors !== manga.authors.join(', ')) patch.authors = split(authors, /,/)
      if (tags !== manga.tags.map((x) => x.title).join(', ')) patch.tags = split(tags, /,/)
      if (state !== manga.state) patch.state = state
      if (altTitles !== manga.altTitles.join('\n')) patch.altTitles = split(altTitles, /\n/)
      if (Object.keys(patch).length) await call('manga.edit', manga.id, patch)
      if (title.trim() && title.trim() !== manga.title) await call('library.rename', manga.id, title)
      onSaved()
    }, t('Information saved'))

  const reset = () =>
    run(async () => {
      await call('manga.resetInfo', manga.id)
      onSaved()
    }, t('Information reset'))

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        save()
      }}
    >
      <div className="flex gap-5">
        <div className="w-32 shrink-0">
          <Cover manga={manga} />
          <Button
            small
            icon="image"
            className="mt-2 w-full"
            onClick={() =>
              run(async () => {
                if (await call('manga.pickCover', manga.id)) await onCover()
              })
            }
          >
            {t('Choose…')}
          </Button>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <Field label={t('Title')} hint={manga.originalTitle && `${t('Original title')}: ${manga.originalTitle}`}>
            <Input className="w-full" value={title} onChange={(e) => setTitle(e.target.value)} />
          </Field>
          <Field label={t('Authors')} hint={t('Separated by commas')}>
            <Input className="w-full" value={authors} onChange={(e) => setAuthors(e.target.value)} />
          </Field>
          <div className="flex flex-wrap gap-3">
            <Field label={t('Status')}>
              <Select
                className="min-w-44"
                label={t('Status')}
                value={state}
                onChange={setState}
                options={[{ value: null, label: t('Unknown') }, ...STATES.map((s) => ({ value: s, label: label(s) }))]}
              />
            </Field>
          </div>
        </div>
      </div>
      <Field label={t('Genres')} hint={t('Separated by commas')}>
        <Input className="w-full" value={tags} onChange={(e) => setTags(e.target.value)} />
      </Field>
      <Field label={t('Summary')}>
        <textarea className={`${inputClass} h-36 w-full resize-y py-2.5 leading-relaxed`} value={description} onChange={(e) => setDescription(e.target.value)} />
      </Field>
      <Field label={t('Other titles')} hint={t('One per line')}>
        <textarea className={`${inputClass} h-20 w-full resize-y py-2.5`} value={altTitles} onChange={(e) => setAltTitles(e.target.value)} />
      </Field>
      <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
        {edited && (
          <Button variant="ghost" icon="undo" className="mr-auto" onClick={reset}>
            {t('Back to the original information')}
          </Button>
        )}
        <Button type="submit" variant="primary">
          {t('Save')}
        </Button>
      </div>
    </form>
  )
}

const FIELDS: [MetadataField, string][] = [
  ['cover', 'Cover'],
  ['description', 'Summary'],
  ['authors', 'Authors'],
  ['tags', 'Genres'],
  ['state', 'Status'],
  ['altTitles', 'Other titles'],
]

const available = (result: MetadataResult, field: MetadataField): boolean =>
  ({
    cover: !!result.cover,
    description: !!result.description,
    authors: result.authors.length > 0,
    tags: result.tags.length > 0,
    state: !!result.state,
    altTitles: result.altTitles.length > 0,
  })[field]

function Finder({ manga, onApplied }: { manga: Shown; onApplied: () => void }) {
  const run = useAction()
  const [query, setQuery] = useState(manga.originalTitle ?? manga.title)
  const [results, setResults] = useState<MetadataResult[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [fromSources, setFromSources] = useState<{ done: number; total: number } | null>(null)
  const [chosen, setChosen] = useState<MetadataResult | null>(null)
  const [fields, setFields] = useState<Set<MetadataField>>(new Set())
  const [applying, setApplying] = useState(false)

  const search = async (text: string) => {
    setResults(null)
    setError(null)
    setChosen(null)
    try {
      setResults(await call('metadata.search', text))
    } catch (e) {
      setError(toAppError(e).message)
      setResults([])
    }
  }
  useEffect(() => {
    void search(query)
  }, [])

  // La même série sur les sources que vous utilisez
  const searchSources = () =>
    run(async () => {
      setResults((list) => (list ?? []).filter((r) => r.origin !== 'source'))
      await searchSameSeries({
        mangaId: manga.id,
        query,
        exclude: manga.source,
        onProgress: (done, total) => setFromSources({ done, total }),
        onFound: ({ item, source }) => {
          const found: MetadataResult = {
            origin: 'source',
            id: item.id,
            title: item.title,
            altTitles: item.altTitles,
            cover: coverSrc(item),
            description: item.description,
            authors: item.authors,
            tags: item.tags.map((x) => x.title),
            state: item.state,
            year: null,
            volumes: 0,
            chapters: item.chapterCount,
            source: source.title,
          }
          setResults((list) => [...(list ?? []), found])
        },
      })
    })

  const choose = (result: MetadataResult) => {
    setChosen(result)
    // Les titres alternatifs ne remplacent les vôtres que si vous le demandez
    setFields(new Set(FIELDS.map(([f]) => f).filter((f) => f !== 'altTitles' && (result.origin === 'source' || available(result, f)))))
  }

  const apply = () =>
    run(async () => {
      setApplying(true)
      try {
        await call('metadata.apply', manga.id, chosen!, [...fields])
        onApplied()
      } finally {
        setApplying(false)
      }
    }, t('Information updated'))

  if (chosen) {
    return (
      <div>
        <div className="flex gap-4">
          <Cover manga={{ source: manga.source, title: chosen.title, coverUrl: chosen.cover }} className="w-28 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="text-lg font-extrabold">{chosen.title}</p>
            <p className="text-xs text-muted">{[chosen.source ?? 'AniList', chosen.year, chosen.authors.slice(0, 2).join(', ')].filter(Boolean).join(' · ')}</p>
            {chosen.description && <p className="mt-2 line-clamp-5 text-xs leading-relaxed text-muted">{chosen.description}</p>}
          </div>
        </div>
        <p className="mt-5 mb-2 text-xs font-bold text-muted">{t('Take from this page')}</p>
        <div className="grid grid-cols-2 gap-1">
          {FIELDS.map(([field, name]) => {
            // Le résumé d'une source n'est connu qu'en ouvrant sa fiche : il est proposé quand même
            const can = chosen.origin === 'source' || available(chosen, field)
            return (
              <Checkbox
                key={field}
                className="rounded-xl px-3 py-2 hover:bg-soft"
                disabled={!can}
                checked={can && fields.has(field)}
                onChange={(on) => {
                  const next = new Set(fields)
                  if (on) next.add(field)
                  else next.delete(field)
                  setFields(next)
                }}
              >
                {t(name as 'Cover')}
              </Checkbox>
            )
          })}
        </div>
        <p className="mt-3 text-[11px] text-muted">{t('Your files are not touched; you can go back to the original information at any time.')}</p>
        <div className="mt-4 flex justify-end gap-2 border-t border-line pt-4">
          <Button variant="ghost" icon="back" onClick={() => setChosen(null)}>
            {t('Other results')}
          </Button>
          <Button variant="primary" icon="check" disabled={!fields.size || applying} onClick={apply}>
            {applying ? t('Loading…') : t('Apply')}
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div>
      <form
        className="mb-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (query.trim()) void search(query.trim())
        }}
      >
        <Input autoFocus className="min-w-0 flex-1" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('Title to look for')} />
        <Button type="submit" icon="search">
          {t('Search')}
        </Button>
      </form>
      {!results ? (
        <Spinner />
      ) : (
        <>
          {error && <p className="mb-3 rounded-xl bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-500">{error}</p>}
          {results.length === 0 && !error && <p className="py-6 text-center text-sm text-muted">{t('Nothing found on AniList: try a shorter title, or search your sources below.')}</p>}
          <ul className="flex flex-col gap-1">
            {results.map((result) => (
              <li key={`${result.origin}:${result.id}`}>
                <button type="button" onClick={() => choose(result)} className="flex w-full gap-3 rounded-2xl p-2 text-left transition hover:bg-soft">
                  <Cover manga={{ source: manga.source, title: result.title, coverUrl: result.cover }} className="w-14 shrink-0 !rounded-xl" />
                  <span className="min-w-0 flex-1 py-0.5">
                    <span className="block truncate font-bold">{result.title}</span>
                    <span className="block truncate text-xs text-muted">
                      {[
                        result.source ?? 'AniList',
                        result.year,
                        result.volumes > 0 && t('{n} volumes', { n: result.volumes }),
                        result.state && label(result.state),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                    {result.description && <span className="mt-1 line-clamp-2 block text-xs text-muted">{plainText(result.description)}</span>}
                  </span>
                  <Icon name="arrowRight" size={16} className="mt-1 shrink-0 text-muted" />
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex items-center justify-between gap-3 border-t border-line pt-4">
            <p className="text-xs text-muted">
              {fromSources
                ? fromSources.done < fromSources.total
                  ? t('Searching your sources… {done}/{total}', fromSources)
                  : t('Your sources have been searched.')
                : t('The same series may be on one of your sources, with its summary and cover.')}
            </p>
            <Button small icon="compass" disabled={!!fromSources && fromSources.done < fromSources.total} onClick={searchSources}>
              {t('Search my sources')}
            </Button>
          </div>
        </>
      )}
    </div>
  )
}
