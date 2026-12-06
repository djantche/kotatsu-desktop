'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Chapter, ColorFilter, ReaderMode, ReaderPage, ScaleMode, Settings, TapAction } from '../../../shared/types'
import { chapterTitle, formatDate, localize, thumbSrc } from '@/lib/format'
import { Icon, type IconName } from '../icons'
import { Button, IconButton, Input, Kbd, Modal, Segmented, Select, Slider, Toggle, type Option } from '../ui'
import { t, tx } from '../../../shared/i18n'

// ---- Valeurs partagées avec les réglages ----

export const MODES: Option<ReaderMode>[] = [
  { value: 'standard', label: 'Left to right', short: 'Standard', icon: 'arrowRight', hint: 'Comics and western books' },
  { value: 'reversed', label: 'Manga', icon: 'arrowLeft', hint: 'Right to left' },
  { value: 'vertical', label: 'Vertical', icon: 'arrowDown', hint: 'One page below another' },
  { value: 'webtoon', label: 'Webtoon', icon: 'strip', hint: 'Continuous scrolling' },
]

export const SCALES: Option<ScaleMode>[] = [
  { value: 'fit-center', label: 'Whole page', short: 'Whole', icon: 'page' },
  { value: 'fit-width', label: 'Width', icon: 'fitWidth' },
  { value: 'fit-height', label: 'Height', icon: 'fitHeight' },
  { value: 'original', label: 'Actual size', short: 'Actual', icon: 'actualSize' },
]

export const BACKGROUNDS: { value: Settings['readerBackground']; label: string; swatch: string }[] = [
  { value: 'default', label: 'Theme', swatch: 'var(--frame)' },
  { value: 'white', label: 'White', swatch: '#ffffff' },
  { value: 'gray', label: 'Grey', swatch: '#404040' },
  { value: 'black', label: 'Black', swatch: '#000000' },
]

export const TAP_ACTIONS: Option<TapAction>[] = [
  { value: 'prev', label: 'Previous', icon: 'back' },
  { value: 'next', label: 'Next', icon: 'forward' },
  { value: 'menu', label: 'Menu', icon: 'list' },
  { value: 'none', label: 'Nothing', icon: 'close' },
]

/** Les neuf zones de la page : chacune ouvre une liste de ses actions possibles. */
export function TapGrid({ value, onChange, className = '' }: { value: TapAction[]; onChange: (grid: TapAction[]) => void; className?: string }) {
  return (
    <div className={`grid grid-cols-3 gap-1.5 rounded-2xl bg-soft p-1.5 ${className}`}>
      {value.map((action, i) => (
        <Select
          key={i}
          stacked
          align="center"
          label={`${t('Zone')} ${i + 1}`}
          className={`h-14 w-full !border-transparent ${
            action === 'next' ? '!bg-accent/12 !text-accent' : action === 'prev' ? '!bg-surface' : action === 'menu' ? '!bg-softer' : '!bg-transparent !text-muted'
          }`}
          value={action}
          options={localize(TAP_ACTIONS)}
          onChange={(next) => onChange(value.map((a, j) => (i === j ? next : a)))}
        />
      ))}
    </div>
  )
}

// ---- Raccourcis ----

export const SHORTCUTS: { title: string; icon: IconName; keys: [string[], string][] }[] = [
  {
    title: 'Navigation',
    icon: 'arrowRight',
    keys: [
      [['→', '←'], 'Next, previous page (follows the direction)'],
      [['Space', 'Shift Space'], 'Next, previous page'],
      [['↓', '↑'], 'Scroll or turn the page'],
      [['Home', 'End'], 'First, last page'],
      [['G'], 'Go to page…'],
      [['N', 'P'], 'Next, previous chapter'],
      [[']', '['], 'Next, previous chapter'],
    ],
  },
  {
    title: 'Display',
    icon: 'monitor',
    keys: [
      [['M'], 'Change reading mode'],
      [['D'], 'Double page'],
      [['X'], 'Shift double pages'],
      [['A'], 'Change fit'],
      [['R', 'Shift R'], 'Rotate'],
      [['+', '−', '0'], 'Zoom, normal size'],
      [['Ctrl wheel'], 'Zoom'],
      [['L'], 'Magnifier'],
      [['Wheel', 'Shift wheel'], 'Magnifier: zoom, size'],
      [['F', 'F11'], 'Full screen'],
    ],
  },
  {
    title: 'Panels',
    icon: 'layers',
    keys: [
      [['C'], 'Chapters'],
      [['T'], 'Page thumbnails'],
      [['O'], 'Reader settings'],
      [['H'], 'Hide the interface'],
      [['I'], 'Info bar'],
      [['?'], 'This help'],
    ],
  },
  {
    title: 'Actions',
    icon: 'bookmark',
    keys: [
      [['B'], 'Bookmark the page'],
      [['S'], 'Auto-scroll'],
      [['Ctrl S'], 'Save the page'],
      [['Esc'], 'Close, leave the reader'],
    ],
  },
]

export function ShortcutsHelp({ onClose }: { onClose: () => void }) {
  return (
    <Modal title={t('Keyboard shortcuts')} wide onClose={onClose}>
      <div className="grid gap-x-8 gap-y-6 pb-2 sm:grid-cols-2">
        {SHORTCUTS.map((group) => (
          <section key={group.title}>
            <h3 className="mb-2 flex items-center gap-2 text-xs font-bold tracking-wider text-muted uppercase">
              <Icon name={group.icon} size={14} />
              {tx(group.title)}
            </h3>
            <ul className="flex flex-col gap-1.5">
              {group.keys.map(([keys, text]) => (
                <li key={text + keys.join()} className="flex items-center justify-between gap-3 text-[13px]">
                  <span>{tx(text)}</span>
                  <span className="flex shrink-0 gap-1">
                    {keys.map((k) => (
                      <Kbd key={k}>{tx(k)}</Kbd>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Modal>
  )
}

// ---- Tiroirs ----

export function Drawer({ title, icon, side, onClose, children, header }: {
  title: string
  icon?: IconName
  side: 'left' | 'right'
  onClose: () => void
  children: ReactNode
  header?: ReactNode
}) {
  return (
    <aside
      onClick={(e) => e.stopPropagation()}
      className={`${side === 'left' ? 'animate-left left-3' : 'animate-right right-3'} absolute top-3 bottom-3 z-30 flex w-[360px] max-w-[calc(100%-24px)] flex-col rounded-3xl border border-line bg-raised/95 text-ink shadow-float backdrop-blur-xl`}
    >
      <header className="flex items-center gap-2 px-5 pt-4 pb-2">
        {icon && <Icon name={icon} className="text-accent" />}
        <h2 className="flex-1 font-bold">{title}</h2>
        <IconButton icon="close" label={t('Close (Esc)')} onClick={onClose} />
      </header>
      {header}
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">{children}</div>
    </aside>
  )
}

export function ChapterList({ chapters, current, downloaded, readUntil, onSelect }: {
  chapters: Chapter[]
  current: string
  downloaded: string[]
  /** Index du chapitre en cours de lecture : ceux d'avant sont lus */
  readUntil: number
  onSelect: (id: string) => void
}) {
  const active = useRef<HTMLButtonElement>(null)
  const [search, setSearch] = useState('')
  useEffect(() => {
    active.current?.scrollIntoView({ block: 'center' })
  }, [])
  const shown = chapters.filter((c) => chapterTitle(c).toLowerCase().includes(search.trim().toLowerCase()))
  return (
    <>
      {chapters.length > 12 && (
        <div className="sticky top-0 z-10 bg-raised/95 px-1 pb-2 backdrop-blur">
          <Input placeholder={t('Search a chapter')} className="!h-9 w-full" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      )}
      {shown.map((c) => {
        const index = chapters.indexOf(c)
        const isCurrent = c.id === current
        return (
          <button
            key={c.id}
            ref={isCurrent ? active : undefined}
            type="button"
            onClick={() => onSelect(c.id)}
            className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition hover:bg-soft ${isCurrent ? 'bg-accent/10 text-accent' : ''}`}
          >
            <span className="min-w-0 flex-1">
              <span className={`block truncate font-semibold ${index < readUntil && !isCurrent ? 'text-muted' : ''}`}>{chapterTitle(c)}</span>
              <span className="block truncate text-xs text-muted">{[formatDate(c.uploadDate), c.scanlator].filter(Boolean).join(' · ')}</span>
            </span>
            {downloaded.includes(c.id) && <Icon name="download" size={14} className="text-emerald-500" />}
            {index < readUntil && !isCurrent && <Icon name="check" size={14} className="text-muted" />}
          </button>
        )
      })}
    </>
  )
}

// ---- Vignettes et saut de page ----

/** Miniature d'une page ; l'image d'origine prend le relais si la réduction échoue. */
export function Thumb({ src, width, className }: { src: string; width: number; className?: string }) {
  const [full, setFull] = useState(false)
  return <img src={full ? src : thumbSrc(src, width)} alt="" loading="lazy" decoding="async" draggable={false} onError={() => setFull(true)} className={className} />
}

export function Thumbnails({ pages, current, reversed, onSelect, onClose }: {
  pages: ReaderPage[]
  current: number
  reversed: boolean
  onSelect: (index: number) => void
  onClose: () => void
}) {
  const active = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    active.current?.scrollIntoView({ block: 'center' })
  }, [])
  return (
    <div className="animate-fade absolute inset-0 z-40 flex flex-col bg-black/75 backdrop-blur-md" onClick={onClose}>
      <header className="flex items-center gap-3 px-6 pt-5 pb-3 text-white">
        <Icon name="grid" />
        <h2 className="flex-1 font-bold">{t('Pages')} · {pages.length}</h2>
        <button type="button" onClick={onClose} className="rounded-xl p-2 text-white/70 hover:bg-white/10 hover:text-white" title={t('Close (Esc)')}>
          <Icon name="close" />
        </button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-8">
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(120px,1fr))] gap-4" dir={reversed ? 'rtl' : 'ltr'}>
          {pages.map((p, i) => (
            <li key={p.id + i}>
              <button
                ref={i === current ? active : undefined}
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  onSelect(i)
                }}
                className={`group block w-full rounded-xl p-1 transition ${i === current ? 'bg-accent' : 'hover:bg-white/15'}`}
              >
                <Thumb src={p.src} width={130} className="aspect-[2/3] w-full rounded-lg bg-white/5 object-cover" />
                <span className={`mt-1 block text-center text-xs font-bold ${i === current ? 'text-white' : 'text-white/70'}`}>{i + 1}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

export function GoToPage({ count, current, onGo, onClose }: { count: number; current: number; onGo: (index: number) => void; onClose: () => void }) {
  const [value, setValue] = useState(String(current + 1))
  const page = Number(value)
  const valid = Number.isInteger(page) && page >= 1 && page <= count
  return (
    <Modal title={t('Go to page')} onClose={onClose}>
      <form
        className="flex items-center gap-2 pb-1"
        onSubmit={(e) => {
          e.preventDefault()
          if (!valid) return
          onGo(page - 1)
          onClose()
        }}
      >
        <Input autoFocus inputMode="numeric" className="w-24 text-center text-lg font-bold" value={value} onFocus={(e) => e.target.select()} onChange={(e) => setValue(e.target.value.replace(/\D/g, ''))} />
        <span className="flex-1 text-muted">{t('of {total}', { total: count })}</span>
        <Button type="submit" variant="primary" disabled={!valid}>
          {t('Go')}
        </Button>
      </form>
    </Modal>
  )
}

// ---- Réglages du lecteur ----

function Row({ label, icon, hint, children }: { label: string; icon?: IconName; hint?: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2">
      <span className="flex min-w-0 items-center gap-2.5">
        {icon && <Icon name={icon} size={16} className="shrink-0 text-muted" />}
        <span className="min-w-0">
          <span className="block font-semibold">{label}</span>
          {hint && <span className="block text-xs text-muted">{hint}</span>}
        </span>
      </span>
      {children}
    </div>
  )
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-5">
      <h3 className="mb-2 px-1 text-[11px] font-bold tracking-wider text-muted uppercase">{title}</h3>
      <div className="px-1">{children}</div>
    </section>
  )
}

export interface ReaderOptionsProps {
  settings: Settings
  update: (patch: Partial<Settings>) => void
  mode: ReaderMode
  setMode: (mode: ReaderMode) => void
  filter: ColorFilter
  setFilter: (filter: ColorFilter) => void
  filterForManga: boolean
  setFilterForManga: (value: boolean) => void
  autoScroll: boolean
  setAutoScroll: (value: boolean) => void
  speed: number
  setSpeed: (value: number) => void
  rotation: number
  setRotation: (value: number) => void
  loupe: boolean
  setLoupe: (value: boolean) => void
}

type Tab = 'display' | 'navigation' | 'colors' | 'interface'

const TABS: Option<Tab>[] = [
  { value: 'display', label: 'Display', icon: 'book' },
  { value: 'navigation', label: 'Controls', short: 'Clicks', icon: 'tap' },
  { value: 'colors', label: 'Colours', icon: 'palette' },
  { value: 'interface', label: 'Interface', icon: 'monitor' },
]

const NO_FILTER: ColorFilter = { brightness: 0, contrast: 0, inverted: false, grayscale: false, book: false }
const percent = (v: number) => `${v > 0 ? '+' : ''}${Math.round(v * 100)} %`

export function ReaderOptions(p: ReaderOptionsProps) {
  const [tab, setTab] = useState<Tab>('display')
  const { settings: s, update, filter, setFilter } = p
  const paged = p.mode !== 'webtoon'
  return (
    <div className="flex flex-col">
      <Segmented stacked value={tab} options={localize(TABS)} onChange={setTab} label={t('Category')} className="sticky top-0 z-10 mb-4" />

      {tab === 'display' && (
        <>
          <Group title={t('Reading mode')}>
            <Segmented stacked value={p.mode} options={localize(MODES)} onChange={p.setMode} label={t('Reading mode')} />
            <p className="mt-1.5 px-1 text-xs text-muted">{tx(MODES.find((m) => m.value === p.mode)?.hint ?? '')} · {t('M key')}</p>
          </Group>
          {paged ? (
            <Group title="Pages">
              <Row label={t('Double page')} icon="book" hint={t('D key')}>
                <Toggle label={t('Double page')} checked={s.doublePage} onChange={(v) => update({ doublePage: v })} />
              </Row>
              {s.doublePage && (
                <Row label={t('Cover alone')} icon="spread" hint={t('X key to shift')}>
                  <Toggle label={t('Cover alone')} checked={s.singleCover} onChange={(v) => update({ singleCover: v })} />
                </Row>
              )}
              {s.doublePage && (
                <Row label={t('Wide pages alone')} icon="page">
                  <Toggle label={t('Wide pages alone')} checked={s.wideAlone} onChange={(v) => update({ wideAlone: v })} />
                </Row>
              )}
              <p className="mt-2 mb-1.5 text-xs font-semibold text-muted">{t('Fit · A key')}</p>
              <Segmented stacked value={s.scaleMode} options={localize(SCALES)} onChange={(v) => update({ scaleMode: v })} label={t('Fit')} />
              <p className="mt-3 mb-1.5 text-xs font-semibold text-muted">{t('Rotation · R and Shift R keys')}</p>
              <Segmented
                stacked
                value={p.rotation}
                onChange={p.setRotation}
                label="Rotation"
                options={[0, 90, 180, 270].map((r) => ({ value: r, label: `${r}°`, icon: 'rotate' as const }))}
              />
              <Row label="Animation" icon="play">
                <Toggle label="Animation" checked={s.pageAnimation} onChange={(v) => update({ pageAnimation: v })} />
              </Row>
            </Group>
          ) : (
            <Group title="Webtoon">
              <p className="mb-1 text-xs font-semibold text-muted">{t('Width')}</p>
              <Slider label={t('Width')} min={25} max={100} step={5} value={s.webtoonZoom} format={(v) => `${v} %`} onChange={(v) => update({ webtoonZoom: v })} />
              <Row label={t('Gaps between pages')} icon="strip">
                <Toggle label={t('Gaps between pages')} checked={s.webtoonGaps} onChange={(v) => update({ webtoonGaps: v })} />
              </Row>
            </Group>
          )}
          <Group title={t('Page')}>
            <Row label={t('Crop margins')} icon="crop">
              <Toggle label={t('Crop margins')} checked={s.cropPages} onChange={(v) => update({ cropPages: v })} />
            </Row>
            <p className="mt-2 mb-1.5 text-xs font-semibold text-muted">{t('Background')}</p>
            <div className="grid grid-cols-4 gap-2">
              {BACKGROUNDS.map((b) => (
                <button
                  key={b.value}
                  type="button"
                  onClick={() => update({ readerBackground: b.value })}
                  className={`flex flex-col items-center gap-1.5 rounded-xl p-2 text-[11px] font-semibold transition ${
                    s.readerBackground === b.value ? 'bg-accent/10 text-accent' : 'text-muted hover:bg-soft'
                  }`}
                >
                  <span className="size-7 rounded-full border border-line shadow-inner" style={{ background: b.swatch }} />
                  {tx(b.label)}
                </button>
              ))}
            </div>
          </Group>
        </>
      )}

      {tab === 'navigation' && (
        <>
          <Group title={t('Tap zones')}>
            <TapGrid value={s.tapGrid} onChange={(tapGrid) => update({ tapGrid })} />
            <Row label={t('Invert controls')} icon="swap">
              <Toggle label={t('Invert controls')} checked={s.invertControls} onChange={(v) => update({ invertControls: v })} />
            </Row>
          </Group>
          <Group title={t('Magnifier')}>
            <Row label={t('Enable')} icon="loupe" hint={t('L key')}>
              <Toggle label={t('Magnifier')} checked={p.loupe} onChange={p.setLoupe} />
            </Row>
            <p className="mb-1 text-xs font-semibold text-muted">{t('Size')}</p>
            <Slider label={t('Magnifier size')} min={240} max={900} step={60} value={s.loupeSize} format={(v) => `${v} px`} onChange={(v) => update({ loupeSize: v })} />
            <p className="mt-3 mb-1 text-xs font-semibold text-muted">{t('Magnification')}</p>
            <Slider label={t('Magnification')} min={1.5} max={6} step={0.5} value={s.loupeZoom} format={(v) => `× ${v}`} onChange={(v) => update({ loupeZoom: v })} />
          </Group>
          <Group title={t('Auto-scroll')}>
            <Row label={t('Enable')} icon="play" hint={t('S key')}>
              <Toggle label={t('Auto-scroll')} checked={p.autoScroll} onChange={p.setAutoScroll} />
            </Row>
            <p className="mb-1 text-xs font-semibold text-muted">{t('Speed')}</p>
            <Slider label={t('Speed')} min={1} max={10} value={p.speed} format={(v) => `${t('Speed')} ${v}`} onChange={p.setSpeed} />
          </Group>
          <Group title={t('Loading')}>
            <Row label={t('Pages prepared in advance')} icon="layers">
              <Select
                small
                align="end"
                className="w-24"
                value={s.preloadPages}
                onChange={(v) => update({ preloadPages: v })}
                options={[0, 2, 4, 8, 15].map((n) => ({ value: n, label: n ? String(n) : t('None|f') }))}
              />
            </Row>
          </Group>
        </>
      )}

      {tab === 'colors' && (
        <>
          <Group title={t('Scope')}>
            <Row label={t('For this manga only')} icon="book">
              <Toggle label={t('For this manga only')} checked={p.filterForManga} onChange={p.setFilterForManga} />
            </Row>
          </Group>
          <Group title={t('Settings')}>
            <p className="mb-1 flex items-center gap-2 text-xs font-semibold text-muted">
              <Icon name="sun" size={14} />{' '}{t('Brightness')}
            </p>
            <Slider label={t('Brightness')} min={-0.6} max={0.6} step={0.05} value={filter.brightness} format={percent} onChange={(v) => setFilter({ ...filter, brightness: v })} />
            <p className="mt-3 mb-1 flex items-center gap-2 text-xs font-semibold text-muted">
              <Icon name="contrast" size={14} />{' '}{t('Contrast')}
            </p>
            <Slider label={t('Contrast')} min={-0.6} max={0.6} step={0.05} value={filter.contrast} format={percent} onChange={(v) => setFilter({ ...filter, contrast: v })} />
            <div className="mt-3">
              <Row label={t('Invert')} icon="contrast">
                <Toggle label={t('Invert')} checked={filter.inverted} onChange={(v) => setFilter({ ...filter, inverted: v })} />
              </Row>
              <Row label={t('Greyscale')} icon="palette">
                <Toggle label={t('Greyscale')} checked={filter.grayscale} onChange={(v) => setFilter({ ...filter, grayscale: v })} />
              </Row>
              <Row label={t('Paper effect')} icon="book">
                <Toggle label={t('Paper effect')} checked={filter.book} onChange={(v) => setFilter({ ...filter, book: v })} />
              </Row>
            </div>
            <Button small variant="ghost" icon="undo" className="mt-2" onClick={() => setFilter(NO_FILTER)}>
              {t('Reset')}
            </Button>
          </Group>
        </>
      )}

      {tab === 'interface' && (
        <>
          <Group title={t('While reading')}>
            <Row label={t('Title always visible')} icon="pin" hint={t('Otherwise it comes back when you scroll up')}>
              <Toggle label={t('Title always visible')} checked={s.pinReaderBar} onChange={(v) => update({ pinReaderBar: v })} />
            </Row>
            <Row label={t('Page numbers')} icon="hash">
              <Toggle label={t('Page numbers')} checked={s.pageNumbers} onChange={(v) => update({ pageNumbers: v })} />
            </Row>
            <Row label={t('Info bar')} icon="info" hint={t('I key')}>
              <Toggle label={t('Info bar')} checked={s.infoBar} onChange={(v) => update({ infoBar: v })} />
            </Row>
            <Row label={t('Announce the chapter')} icon="list">
              <Toggle label={t('Announce the chapter')} checked={s.chapterToast} onChange={(v) => update({ chapterToast: v })} />
            </Row>
            <Row label={t('Zoom buttons')} icon="loupe">
              <Toggle label={t('Zoom buttons')} checked={s.zoomButtons} onChange={(v) => update({ zoomButtons: v })} />
            </Row>
          </Group>
          <Group title={t('Screen')}>
            <Row label={t('Open in full screen')} icon="expand">
              <Toggle label={t('Open in full screen')} checked={s.fullscreen} onChange={(v) => update({ fullscreen: v })} />
            </Row>
            <Row label={t('Prevent sleep')} icon="sun">
              <Toggle label={t('Prevent sleep')} checked={s.keepScreenOn} onChange={(v) => update({ keepScreenOn: v })} />
            </Row>
            <Row label={t('E-ink flash')} icon="monitor">
              <Toggle label={t('E-ink flash')} checked={s.einkFlash} onChange={(v) => update({ einkFlash: v })} />
            </Row>
          </Group>
        </>
      )}
    </div>
  )
}
