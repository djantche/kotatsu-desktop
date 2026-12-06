'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Chapter, ColorFilter, ReaderMode, ReaderPage, ScaleMode, Settings, TapAction } from '../../../shared/types'
import { chapterTitle, formatDate, thumbSrc } from '@/lib/format'
import { Icon, type IconName } from '../icons'
import { Button, IconButton, Input, Kbd, Modal, Segmented, Select, Slider, Toggle, type Option } from '../ui'

// ---- Valeurs partagées avec les réglages ----

export const MODES: Option<ReaderMode>[] = [
  { value: 'standard', label: 'Gauche à droite', short: 'Classique', icon: 'arrowRight', hint: 'Bandes dessinées, comics' },
  { value: 'reversed', label: 'Manga', icon: 'arrowLeft', hint: 'De droite à gauche' },
  { value: 'vertical', label: 'Vertical', icon: 'arrowDown', hint: 'Une page sous l’autre' },
  { value: 'webtoon', label: 'Webtoon', icon: 'strip', hint: 'Défilement continu' },
]

export const SCALES: Option<ScaleMode>[] = [
  { value: 'fit-center', label: 'Page entière', short: 'Entière', icon: 'page' },
  { value: 'fit-width', label: 'Largeur', icon: 'fitWidth' },
  { value: 'fit-height', label: 'Hauteur', icon: 'fitHeight' },
  { value: 'original', label: 'Taille réelle', short: 'Réelle', icon: 'actualSize' },
]

export const BACKGROUNDS: { value: Settings['readerBackground']; label: string; swatch: string }[] = [
  { value: 'default', label: 'Thème', swatch: 'var(--frame)' },
  { value: 'white', label: 'Blanc', swatch: '#ffffff' },
  { value: 'gray', label: 'Gris', swatch: '#404040' },
  { value: 'black', label: 'Noir', swatch: '#000000' },
]

export const TAP_ACTIONS: Option<TapAction>[] = [
  { value: 'prev', label: 'Précédente', icon: 'back' },
  { value: 'next', label: 'Suivante', icon: 'forward' },
  { value: 'menu', label: 'Menu', icon: 'list' },
  { value: 'none', label: 'Rien', icon: 'close' },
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
          label={`Zone ${i + 1}`}
          className={`h-14 w-full !border-transparent ${
            action === 'next' ? '!bg-accent/12 !text-accent' : action === 'prev' ? '!bg-surface' : action === 'menu' ? '!bg-softer' : '!bg-transparent !text-muted'
          }`}
          value={action}
          options={TAP_ACTIONS}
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
      [['→', '←'], 'Page suivante, précédente (selon le sens)'],
      [['Espace', 'Maj Espace'], 'Page suivante, précédente'],
      [['↓', '↑'], 'Défiler ou changer de page'],
      [['Origine', 'Fin'], 'Première, dernière page'],
      [['G'], 'Aller à la page…'],
      [['N', 'P'], 'Chapitre suivant, précédent'],
      [[']', '['], 'Chapitre suivant, précédent'],
    ],
  },
  {
    title: 'Affichage',
    icon: 'monitor',
    keys: [
      [['M'], 'Changer de mode de lecture'],
      [['D'], 'Double page'],
      [['X'], 'Décaler les doubles pages'],
      [['A'], 'Changer d’ajustement'],
      [['R', 'Maj R'], 'Pivoter'],
      [['+', '−', '0'], 'Zoom, taille normale'],
      [['Ctrl molette'], 'Zoom'],
      [['L'], 'Loupe'],
      [['Molette', 'Maj molette'], 'Loupe : grossissement, taille'],
      [['F', 'F11'], 'Plein écran'],
    ],
  },
  {
    title: 'Panneaux',
    icon: 'layers',
    keys: [
      [['C'], 'Chapitres'],
      [['T'], 'Vignettes des pages'],
      [['O'], 'Réglages du lecteur'],
      [['H'], 'Masquer l’interface'],
      [['I'], 'Barre d’information'],
      [['?'], 'Cette aide'],
    ],
  },
  {
    title: 'Actions',
    icon: 'bookmark',
    keys: [
      [['B'], 'Signet sur la page'],
      [['S'], 'Défilement automatique'],
      [['Ctrl S'], 'Enregistrer la page'],
      [['Échap'], 'Fermer, quitter le lecteur'],
    ],
  },
]

export function ShortcutsHelp({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="Raccourcis clavier" wide onClose={onClose}>
      <div className="grid gap-x-8 gap-y-6 pb-2 sm:grid-cols-2">
        {SHORTCUTS.map((group) => (
          <section key={group.title}>
            <h3 className="mb-2 flex items-center gap-2 text-xs font-bold tracking-wider text-muted uppercase">
              <Icon name={group.icon} size={14} />
              {group.title}
            </h3>
            <ul className="flex flex-col gap-1.5">
              {group.keys.map(([keys, text]) => (
                <li key={text + keys.join()} className="flex items-center justify-between gap-3 text-[13px]">
                  <span>{text}</span>
                  <span className="flex shrink-0 gap-1">
                    {keys.map((k) => (
                      <Kbd key={k}>{k}</Kbd>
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
        <IconButton icon="close" label="Fermer (Échap)" onClick={onClose} />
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
          <Input placeholder="Chercher un chapitre" className="!h-9 w-full" value={search} onChange={(e) => setSearch(e.target.value)} />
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
        <h2 className="flex-1 font-bold">Pages · {pages.length}</h2>
        <button type="button" onClick={onClose} className="rounded-xl p-2 text-white/70 hover:bg-white/10 hover:text-white" title="Fermer (Échap)">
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
    <Modal title="Aller à la page" onClose={onClose}>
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
        <span className="flex-1 text-muted">sur {count}</span>
        <Button type="submit" variant="primary" disabled={!valid}>
          Aller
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
  { value: 'display', label: 'Affichage', icon: 'book' },
  { value: 'navigation', label: 'Commandes', short: 'Clics', icon: 'tap' },
  { value: 'colors', label: 'Couleurs', icon: 'palette' },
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
      <Segmented stacked value={tab} options={TABS} onChange={setTab} label="Catégorie" className="sticky top-0 z-10 mb-4" />

      {tab === 'display' && (
        <>
          <Group title="Mode de lecture">
            <Segmented stacked value={p.mode} options={MODES} onChange={p.setMode} label="Mode de lecture" />
            <p className="mt-1.5 px-1 text-xs text-muted">{MODES.find((m) => m.value === p.mode)?.hint} · touche M</p>
          </Group>
          {paged ? (
            <Group title="Pages">
              <Row label="Double page" icon="book" hint="Touche D">
                <Toggle label="Double page" checked={s.doublePage} onChange={(v) => update({ doublePage: v })} />
              </Row>
              {s.doublePage && (
                <Row label="Couverture seule" icon="spread" hint="Touche X pour décaler">
                  <Toggle label="Couverture seule" checked={s.singleCover} onChange={(v) => update({ singleCover: v })} />
                </Row>
              )}
              <p className="mt-2 mb-1.5 text-xs font-semibold text-muted">Ajustement · touche A</p>
              <Segmented stacked value={s.scaleMode} options={SCALES} onChange={(v) => update({ scaleMode: v })} label="Ajustement" />
              <p className="mt-3 mb-1.5 text-xs font-semibold text-muted">Rotation · touches R et Maj R</p>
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
              <p className="mb-1 text-xs font-semibold text-muted">Largeur</p>
              <Slider label="Largeur" min={25} max={100} step={5} value={s.webtoonZoom} format={(v) => `${v} %`} onChange={(v) => update({ webtoonZoom: v })} />
              <Row label="Espaces entre les pages" icon="strip">
                <Toggle label="Espaces entre les pages" checked={s.webtoonGaps} onChange={(v) => update({ webtoonGaps: v })} />
              </Row>
            </Group>
          )}
          <Group title="Page">
            <Row label="Rogner les marges" icon="crop">
              <Toggle label="Rogner les marges" checked={s.cropPages} onChange={(v) => update({ cropPages: v })} />
            </Row>
            <p className="mt-2 mb-1.5 text-xs font-semibold text-muted">Fond</p>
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
                  {b.label}
                </button>
              ))}
            </div>
          </Group>
        </>
      )}

      {tab === 'navigation' && (
        <>
          <Group title="Zones cliquables">
            <TapGrid value={s.tapGrid} onChange={(tapGrid) => update({ tapGrid })} />
            <Row label="Inverser les commandes" icon="swap">
              <Toggle label="Inverser les commandes" checked={s.invertControls} onChange={(v) => update({ invertControls: v })} />
            </Row>
          </Group>
          <Group title="Loupe">
            <Row label="Activer" icon="loupe" hint="Touche L">
              <Toggle label="Loupe" checked={p.loupe} onChange={p.setLoupe} />
            </Row>
            <p className="mb-1 text-xs font-semibold text-muted">Taille</p>
            <Slider label="Taille de la loupe" min={240} max={900} step={60} value={s.loupeSize} format={(v) => `${v} px`} onChange={(v) => update({ loupeSize: v })} />
            <p className="mt-3 mb-1 text-xs font-semibold text-muted">Grossissement</p>
            <Slider label="Grossissement" min={1.5} max={6} step={0.5} value={s.loupeZoom} format={(v) => `× ${v}`} onChange={(v) => update({ loupeZoom: v })} />
          </Group>
          <Group title="Défilement automatique">
            <Row label="Activer" icon="play" hint="Touche S">
              <Toggle label="Défilement automatique" checked={p.autoScroll} onChange={p.setAutoScroll} />
            </Row>
            <p className="mb-1 text-xs font-semibold text-muted">Vitesse</p>
            <Slider label="Vitesse" min={1} max={10} value={p.speed} format={(v) => `Vitesse ${v}`} onChange={p.setSpeed} />
          </Group>
          <Group title="Chargement">
            <Row label="Pages préparées à l’avance" icon="layers">
              <Select
                small
                align="end"
                className="w-24"
                value={s.preloadPages}
                onChange={(v) => update({ preloadPages: v })}
                options={[0, 2, 4, 8, 15].map((n) => ({ value: n, label: n ? String(n) : 'Aucune' }))}
              />
            </Row>
          </Group>
        </>
      )}

      {tab === 'colors' && (
        <>
          <Group title="Portée">
            <Row label="Pour ce manga seulement" icon="book">
              <Toggle label="Pour ce manga seulement" checked={p.filterForManga} onChange={p.setFilterForManga} />
            </Row>
          </Group>
          <Group title="Réglages">
            <p className="mb-1 flex items-center gap-2 text-xs font-semibold text-muted">
              <Icon name="sun" size={14} /> Luminosité
            </p>
            <Slider label="Luminosité" min={-0.6} max={0.6} step={0.05} value={filter.brightness} format={percent} onChange={(v) => setFilter({ ...filter, brightness: v })} />
            <p className="mt-3 mb-1 flex items-center gap-2 text-xs font-semibold text-muted">
              <Icon name="contrast" size={14} /> Contraste
            </p>
            <Slider label="Contraste" min={-0.6} max={0.6} step={0.05} value={filter.contrast} format={percent} onChange={(v) => setFilter({ ...filter, contrast: v })} />
            <div className="mt-3">
              <Row label="Inverser" icon="contrast">
                <Toggle label="Inverser" checked={filter.inverted} onChange={(v) => setFilter({ ...filter, inverted: v })} />
              </Row>
              <Row label="Niveaux de gris" icon="palette">
                <Toggle label="Niveaux de gris" checked={filter.grayscale} onChange={(v) => setFilter({ ...filter, grayscale: v })} />
              </Row>
              <Row label="Effet papier" icon="book">
                <Toggle label="Effet papier" checked={filter.book} onChange={(v) => setFilter({ ...filter, book: v })} />
              </Row>
            </div>
            <Button small variant="ghost" icon="undo" className="mt-2" onClick={() => setFilter(NO_FILTER)}>
              Réinitialiser
            </Button>
          </Group>
        </>
      )}

      {tab === 'interface' && (
        <>
          <Group title="Pendant la lecture">
            <Row label="Titre toujours visible" icon="pin" hint="Sinon il revient quand on remonte">
              <Toggle label="Titre toujours visible" checked={s.pinReaderBar} onChange={(v) => update({ pinReaderBar: v })} />
            </Row>
            <Row label="Numéros de page" icon="hash">
              <Toggle label="Numéros de page" checked={s.pageNumbers} onChange={(v) => update({ pageNumbers: v })} />
            </Row>
            <Row label="Barre d’information" icon="info" hint="Touche I">
              <Toggle label="Barre d’information" checked={s.infoBar} onChange={(v) => update({ infoBar: v })} />
            </Row>
            <Row label="Annoncer le chapitre" icon="list">
              <Toggle label="Annoncer le chapitre" checked={s.chapterToast} onChange={(v) => update({ chapterToast: v })} />
            </Row>
            <Row label="Boutons de zoom" icon="loupe">
              <Toggle label="Boutons de zoom" checked={s.zoomButtons} onChange={(v) => update({ zoomButtons: v })} />
            </Row>
          </Group>
          <Group title="Écran">
            <Row label="Ouvrir en plein écran" icon="expand">
              <Toggle label="Ouvrir en plein écran" checked={s.fullscreen} onChange={(v) => update({ fullscreen: v })} />
            </Row>
            <Row label="Empêcher la mise en veille" icon="sun">
              <Toggle label="Empêcher la mise en veille" checked={s.keepScreenOn} onChange={(v) => update({ keepScreenOn: v })} />
            </Row>
            <Row label="Flash pour encre électronique" icon="monitor">
              <Toggle label="Flash pour encre électronique" checked={s.einkFlash} onChange={(v) => update({ einkFlash: v })} />
            </Row>
          </Group>
        </>
      )}
    </div>
  )
}
