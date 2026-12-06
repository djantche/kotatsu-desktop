'use client'

// Choix manuel des chapitres à télécharger.
import { useRef, useState } from 'react'
import type { Chapter, Details } from '../../shared/types'
import { call, useQuery } from '@/lib/api'
import { chapterTitle, formatDate } from '@/lib/format'
import { Icon } from './icons'
import { useAction } from './shell'
import { Button, Checkbox, ErrorView, Input, Modal, Select, Spinner } from './ui'
import { t } from '../../shared/i18n'

export function DownloadDialog({ mangaId, onClose }: { mangaId: string; onClose: () => void }) {
  const query = useQuery(() => call('manga.details', mangaId), [mangaId])
  if (!query.data) {
    return (
      <Modal title={t('Download')} onClose={onClose}>
        {query.error ? <ErrorView error={query.error} onRetry={query.reload} /> : <Spinner />}
      </Modal>
    )
  }
  return <Picker details={query.data} onClose={onClose} />
}

function Picker({ details, onClose }: { details: Details; onClose: () => void }) {
  const run = useAction()
  const { manga, history, downloaded, prefs } = details
  const everything = manga.chapters ?? []
  const branches = [...new Set(everything.map((c) => c.branch ?? null))]
  const reading = everything.find((c) => c.id === history?.chapterId)
  const [branch, setBranch] = useState<string | null>(
    prefs.branch !== undefined && branches.includes(prefs.branch) ? prefs.branch : (reading?.branch ?? branches[0] ?? null),
  )
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const anchor = useRef<string | null>(null)
  const shift = useRef(false)

  const chapters = everything.filter((c) => (c.branch ?? null) === branch)
  const saved = new Set(downloaded)
  const available = chapters.filter((c) => !saved.has(c.id))
  const readIndex = chapters.findIndex((c) => c.id === history?.chapterId)
  const unread = chapters.slice(Math.max(readIndex, 0)).filter((c) => !saved.has(c.id))
  const shown = chapters.filter((c) => chapterTitle(c).toLowerCase().includes(search.trim().toLowerCase()))

  const choose = (list: Chapter[]) => setSelected(new Set(list.map((c) => c.id)))
  const toggle = (chapter: Chapter, on: boolean) => {
    const next = new Set(selected)
    const from = shown.findIndex((c) => c.id === anchor.current)
    // Maj + clic étend le choix depuis le dernier chapitre cliqué
    const range = shift.current && from >= 0 ? shown.slice(Math.min(from, shown.indexOf(chapter)), Math.max(from, shown.indexOf(chapter)) + 1) : [chapter]
    for (const c of range) if (on && !saved.has(c.id)) next.add(c.id)
    else next.delete(c.id)
    anchor.current = chapter.id
    setSelected(next)
  }
  const download = () =>
    run(async () => {
      // Dans l'ordre de lecture, quel que soit l'ordre des clics
      await call('downloads.add', manga.id, everything.filter((c) => selected.has(c.id)).map((c) => c.id))
      onClose()
    }, t('{n} chapter(s) queued', { n: selected.size }))

  return (
    <Modal
      title={`${t('Download')} · ${manga.title}`}
      onClose={onClose}
      wide
      footer={
        <>
          <span className="mr-auto self-center text-xs font-semibold text-muted">
            {t('{n} of {total} selected', { n: selected.size, total: chapters.length })}
          </span>
          <Button variant="ghost" onClick={onClose}>
            {t('Cancel')}
          </Button>
          <Button variant="primary" icon="download" disabled={!selected.size} onClick={download}>
            {t('Download')}
          </Button>
        </>
      }
    >
      <div className="sticky top-0 z-10 flex flex-col gap-2.5 bg-raised px-1 pt-1 pb-3">
        <div className="flex flex-wrap gap-2">
          <Input autoFocus className="!h-9 min-w-40 flex-1" placeholder={t('Search a chapter')} value={search} onChange={(e) => setSearch(e.target.value)} />
          {branches.length > 1 && (
            <Select
              small
              label={t('Translation')}
              value={branch}
              onChange={(next) => {
                setBranch(next)
                setSelected(new Set())
              }}
              options={branches.map((b) => ({ value: b, label: b ?? t('Default') }))}
            />
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Button small disabled={!available.length} onClick={() => choose(available)}>{t('All')} ({available.length})</Button>
          <Button small disabled={!unread.length} onClick={() => choose(unread)}>{t('Unread')} ({unread.length})</Button>
          <Button small disabled={!unread.length} onClick={() => choose(unread.slice(0, 5))}>{t('Next 5')}</Button>
          <Button small disabled={!unread.length} onClick={() => choose(unread.slice(0, 10))}>{t('Next 10')}</Button>
          <Button small variant="ghost" onClick={() => setSelected(new Set())} disabled={!selected.size}>{t('None')}</Button>
        </div>
        <p className="text-[11px] text-muted">
          {available.length ? t('Tick a chapter, then Shift + click another to take the whole range.') : t('All chapters are already downloaded.')}
        </p>
      </div>
      <ul className="flex min-h-40 flex-col gap-0.5" onClickCapture={(e) => (shift.current = e.shiftKey)}>
        {shown.map((chapter) => {
          const have = saved.has(chapter.id)
          return (
            <li key={chapter.id} style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 48px' }}>
              <Checkbox
                className={`min-h-12 w-full rounded-xl px-3 py-1.5 hover:bg-soft ${selected.has(chapter.id) ? '!bg-accent/10' : ''}`}
                checked={have || selected.has(chapter.id)}
                disabled={have}
                onChange={(on) => toggle(chapter, on)}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{chapterTitle(chapter)}</span>
                  <span className="block truncate text-xs text-muted">
                    {[formatDate(chapter.uploadDate), chapter.scanlator, have && t('Already downloaded')].filter(Boolean).join(' · ')}
                  </span>
                </span>
                {have && <Icon name="check" size={15} className="text-emerald-500" />}
                {chapter.id === history?.chapterId && <span className="text-[11px] font-bold text-accent">{t('In progress')}</span>}
              </Checkbox>
            </li>
          )
        })}
      </ul>
    </Modal>
  )
}
