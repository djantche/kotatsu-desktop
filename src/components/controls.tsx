'use client'

// Contrôles dessinés par l'application : aucun select, case à cocher, curseur ni infobulle du navigateur.
import {
  createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState,
  type CSSProperties, type ReactNode, type RefObject,
} from 'react'
import { createPortal } from 'react-dom'
import { Icon, type IconName } from './icons'

// ---- Panneau flottant ----

/** Place un panneau sous (ou au-dessus de) son ancre, sans jamais sortir de la fenêtre. */
function useFloating(anchor: RefObject<HTMLElement | null>, panel: RefObject<HTMLElement | null>, open: boolean, align: 'start' | 'end' | 'center') {
  const [style, setStyle] = useState<CSSProperties>({ position: 'fixed', visibility: 'hidden' })
  useLayoutEffect(() => {
    if (!open) return
    const place = () => {
      const a = anchor.current?.getBoundingClientRect()
      const p = panel.current
      if (!a || !p) return
      const width = Math.max(p.offsetWidth, a.width)
      const height = p.offsetHeight
      const margin = 8
      const below = window.innerHeight - a.bottom - margin
      const top = below >= height + 6 || below >= a.top ? a.bottom + 6 : Math.max(margin, a.top - height - 6)
      let left = align === 'end' ? a.right - width : align === 'center' ? a.left + a.width / 2 - width / 2 : a.left
      left = Math.min(Math.max(margin, left), window.innerWidth - width - margin)
      setStyle({
        position: 'fixed',
        top,
        left,
        minWidth: a.width,
        maxHeight: Math.max(160, (top > a.top ? window.innerHeight - top : a.top - 6) - margin),
      })
    }
    place()
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [open, anchor, panel, align])
  return style
}

export function Popover({ anchor, open, onClose, align = 'start', className = '', children }: {
  anchor: RefObject<HTMLElement | null>
  open: boolean
  onClose: () => void
  align?: 'start' | 'end' | 'center'
  className?: string
  children: ReactNode
}) {
  const panel = useRef<HTMLDivElement>(null)
  const style = useFloating(anchor, panel, open, align)
  useEffect(() => {
    if (!open) return
    const outside = (e: Event) => {
      const target = e.target as Node
      if (!panel.current?.contains(target) && !anchor.current?.contains(target)) onClose()
    }
    // Un défilement ailleurs que dans le panneau le détacherait de son ancre
    const scroll = (e: Event) => !panel.current?.contains(e.target as Node) && onClose()
    window.addEventListener('pointerdown', outside, true)
    window.addEventListener('scroll', scroll, true)
    window.addEventListener('blur', onClose)
    return () => {
      window.removeEventListener('pointerdown', outside, true)
      window.removeEventListener('scroll', scroll, true)
      window.removeEventListener('blur', onClose)
    }
  }, [open, onClose, anchor])
  if (!open) return null
  return createPortal(
    <div
      ref={panel}
      data-popover
      style={style}
      className={`animate-pop z-[70] overflow-y-auto rounded-2xl border border-line bg-raised p-1.5 text-ink shadow-float ${className}`}
    >
      {children}
    </div>,
    document.body,
  )
}

// ---- Liste déroulante ----

export interface Option<T> {
  value: T
  label: string
  /** Libellé court, pour les cases étroites */
  short?: string
  hint?: string
  icon?: IconName
}

export function Select<T extends string | number | null>({ value, options, onChange, label, className = '', small, align, placeholder, stacked }: {
  value: T
  options: Option<T>[]
  onChange: (value: T) => void
  /** Nom du réglage, pour les lecteurs d'écran */
  label?: string
  className?: string
  small?: boolean
  align?: 'start' | 'end' | 'center'
  placeholder?: string
  /** Icône au-dessus du libellé, sans flèche : pour une grille de petites cases */
  stacked?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const trigger = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const selected = options.find((o) => o.value === value)
  const close = useCallback(() => setOpen(false), [])

  const show = () => {
    setActive(Math.max(0, options.findIndex((o) => o.value === value)))
    setOpen(true)
  }
  const choose = (option: Option<T>) => {
    onChange(option.value)
    setOpen(false)
    trigger.current?.focus()
  }

  useEffect(() => {
    if (open) requestAnimationFrame(() => list.current?.focus())
  }, [open])
  useEffect(() => {
    list.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [active, open])

  const onListKey = (e: React.KeyboardEvent) => {
    const moves: Record<string, () => number> = {
      ArrowDown: () => Math.min(options.length - 1, active + 1),
      ArrowUp: () => Math.max(0, active - 1),
      Home: () => 0,
      End: () => options.length - 1,
    }
    if (moves[e.key]) setActive(moves[e.key]())
    else if (e.key === 'Enter' || e.key === ' ') options[active] && choose(options[active])
    else if (e.key === 'Escape' || e.key === 'Tab') {
      setOpen(false)
      trigger.current?.focus()
    } else if (e.key.length === 1) {
      // Saisie de la première lettre d'une option
      const letter = e.key.toLowerCase()
      const from = options.findIndex((o, i) => i > active && o.label.toLowerCase().startsWith(letter))
      const found = from >= 0 ? from : options.findIndex((o) => o.label.toLowerCase().startsWith(letter))
      if (found >= 0) setActive(found)
      else return
    } else return
    e.preventDefault()
    e.stopPropagation()
  }

  return (
    <>
      <button
        ref={trigger}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={label}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            show()
          }
        }}
        className={`group inline-flex rounded-xl border border-line bg-surface font-semibold transition hover:border-softer hover:bg-soft ${
          open ? 'border-accent/60' : ''
        } ${
          stacked
            ? 'flex-col items-center justify-center gap-1 px-1 py-2 text-[11px]'
            : `items-center justify-between gap-2 ${small ? 'h-8 px-2.5 text-xs' : 'h-10 px-3.5'}`
        } ${className}`}
      >
        {selected?.icon && <Icon name={selected.icon} size={stacked ? 17 : small ? 14 : 16} className={stacked ? '' : 'opacity-60'} />}
        <span className={`min-w-0 truncate ${stacked ? 'w-full text-center' : 'flex-1 text-left'}`}>{selected?.label ?? placeholder ?? '—'}</span>
        {!stacked && <Icon name="down" size={small ? 13 : 15} className={`opacity-60 transition ${open ? 'rotate-180' : ''}`} />}
      </button>
      <Popover anchor={trigger} open={open} onClose={close} align={align}>
        <div ref={list} role="listbox" tabIndex={-1} aria-label={label} onKeyDown={onListKey} className="outline-none">
          {options.map((option, i) => {
            const isSelected = option.value === value
            return (
              <div
                key={String(option.value)}
                role="option"
                data-index={i}
                aria-selected={isSelected}
                onPointerEnter={() => setActive(i)}
                onClick={() => choose(option)}
                className={`flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 ${i === active ? 'bg-soft' : ''} ${
                  small ? 'text-xs' : ''
                }`}
              >
                {option.icon && <Icon name={option.icon} size={16} className={isSelected ? 'text-accent' : 'text-muted'} />}
                <span className="min-w-0 flex-1">
                  <span className={`block truncate font-semibold ${isSelected ? 'text-accent' : ''}`}>{option.label}</span>
                  {option.hint && <span className="block text-xs text-muted">{option.hint}</span>}
                </span>
                <Icon name="check" size={15} className={isSelected ? 'text-accent' : 'invisible'} />
              </div>
            )
          })}
        </div>
      </Popover>
    </>
  )
}

// ---- Liste avec recherche ----

/** Sans accents ni majuscules : « francais » trouve « Français » */
const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/**
 * Une liste où l'on tape pour chercher : le champ montre le choix en cours, la saisie filtre les options par leur
 * libellé, leur indication ou leur valeur.
 */
export function Combobox<T extends string>({ value, options, onChange, label, className = '', placeholder, empty, free }: {
  value: T
  options: Option<T>[]
  onChange: (value: T) => void
  label?: string
  className?: string
  placeholder?: string
  /** Texte quand rien ne correspond */
  empty?: string
  /** Entrée accepte aussi un texte hors de la liste */
  free?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const anchor = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const selected = options.find((o) => o.value === value)
  const id = useRef(`combo-${Math.random().toString(36).slice(2)}`).current

  const wanted = fold(query.trim())
  const shown = wanted ? options.filter((o) => [o.label, o.hint ?? '', String(o.value)].some((text) => fold(text).includes(wanted))) : options

  const close = useCallback(() => {
    setOpen(false)
    setQuery('')
  }, [])
  const show = () => {
    if (open) return
    setActive(Math.max(0, options.findIndex((o) => o.value === value)))
    setOpen(true)
  }
  const choose = (option: Option<T>) => {
    onChange(option.value)
    close()
    input.current?.blur()
  }

  useEffect(() => {
    if (open) list.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [active, open, query])

  const onKey = (e: React.KeyboardEvent) => {
    const last = shown.length - 1
    if (e.key === 'ArrowDown') open ? setActive(Math.min(last, active + 1)) : show()
    else if (e.key === 'ArrowUp') setActive(Math.max(0, active - 1))
    else if (e.key === 'Enter') {
      if (shown[active]) choose(shown[active])
      else if (free && query.trim()) choose({ value: query.trim() as T, label: query.trim() })
    }
    else if (e.key === 'Escape') {
      if (!open) return
      close()
    } else return
    e.preventDefault()
    e.stopPropagation()
  }

  return (
    <>
      <div
        ref={anchor}
        onClick={() => {
          input.current?.focus()
          show()
        }}
        className={`group inline-flex h-10 cursor-text items-center gap-2 rounded-xl border bg-surface px-3.5 font-semibold transition hover:border-softer hover:bg-soft ${
          open ? 'border-accent/60' : 'border-line'
        } ${className}`}
      >
        <Icon name="search" size={15} className={`shrink-0 transition ${open ? 'text-accent opacity-100' : 'opacity-40'}`} />
        <input
          ref={input}
          role="combobox"
          aria-label={label}
          aria-expanded={open}
          aria-controls={id}
          aria-autocomplete="list"
          aria-activedescendant={open && shown[active] ? `${id}-${active}` : undefined}
          autoComplete="off"
          spellCheck={false}
          // Fermée, la liste montre le choix ; ouverte, ce que l'on tape (le choix reste en indication)
          value={open ? query : (selected?.label ?? '')}
          placeholder={open ? (selected?.label ?? placeholder) : placeholder}
          onFocus={show}
          onChange={(e) => {
            setQuery(e.target.value)
            setActive(0)
            if (!open) setOpen(true)
          }}
          onKeyDown={onKey}
          className="min-w-0 flex-1 bg-transparent outline-none placeholder:font-medium placeholder:text-muted"
        />
        <Icon name="down" size={15} className={`shrink-0 opacity-60 transition ${open ? 'rotate-180' : ''}`} />
      </div>
      <Popover anchor={anchor} open={open} onClose={close} align="end">
        <div ref={list} id={id} role="listbox" aria-label={label}>
          {shown.map((option, i) => {
            const isSelected = option.value === value
            return (
              <div
                key={String(option.value)}
                id={`${id}-${i}`}
                role="option"
                data-index={i}
                aria-selected={isSelected}
                // Le champ garde le focus : la saisie continue pendant qu'on survole
                onPointerDown={(e) => e.preventDefault()}
                onPointerEnter={() => setActive(i)}
                onClick={() => choose(option)}
                className={`flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 ${i === active ? 'bg-soft' : ''}`}
              >
                <span className="min-w-0 flex-1">
                  <span className={`block truncate font-semibold ${isSelected ? 'text-accent' : ''}`}>{option.label}</span>
                  {option.hint && <span className="block truncate text-xs text-muted">{option.hint}</span>}
                </span>
                <Icon name="check" size={15} className={isSelected ? 'text-accent' : 'invisible'} />
              </div>
            )
          })}
          {!shown.length && <p className="px-3 py-6 text-center text-sm text-muted">{empty ?? '—'}</p>}
        </div>
      </Popover>
    </>
  )
}

// ---- Case à cocher ----

export function Checkbox({ checked, onChange, label, children, className = '', disabled }: {
  checked: boolean
  onChange: (value: boolean) => void
  label?: string
  children?: ReactNode
  className?: string
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation()
        onChange(!checked)
      }}
      className={`group inline-flex items-center gap-3 text-left disabled:opacity-40 ${className}`}
    >
      <span
        className={`flex size-[18px] shrink-0 items-center justify-center rounded-md border-[1.5px] transition ${
          checked ? 'border-accent bg-accent text-white' : 'border-muted/50 group-hover:border-accent'
        }`}
      >
        <svg viewBox="0 0 24 24" className={`size-3.5 transition ${checked ? 'scale-100 opacity-100' : 'scale-50 opacity-0'}`} fill="none" stroke="currentColor" strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12.5 10 17.5 19 7.5" />
        </svg>
      </span>
      {children}
    </button>
  )
}

// ---- Sélecteur segmenté ----

export function Segmented<T extends string | number>({ value, options, onChange, label, stacked, className = '' }: {
  value: T
  options: Option<T>[]
  onChange: (value: T) => void
  label?: string
  /** Icône au-dessus du texte, en cases de même largeur */
  stacked?: boolean
  className?: string
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={`gap-1 rounded-2xl bg-soft p-1 ${stacked ? 'grid' : 'inline-flex max-w-full flex-wrap'} ${className}`}
      style={stacked ? { gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` } : undefined}
    >
      {options.map((option) => {
        const active = option.value === value
        return (
          <button
            key={String(option.value)}
            type="button"
            role="radio"
            aria-checked={active}
            title={option.hint}
            onClick={() => onChange(option.value)}
            className={`flex items-center justify-center rounded-xl font-semibold transition ${
              stacked ? 'min-w-0 flex-col gap-1 px-1 py-2.5 text-[11px]' : 'h-8 gap-1.5 px-3 text-[13px]'
            } ${active ? 'bg-surface text-ink shadow-sm dark:bg-softer' : 'text-muted hover:text-ink'}`}
          >
            {option.icon && <Icon name={option.icon} size={stacked ? 19 : 15} className={active ? 'text-accent' : ''} />}
            <span className={stacked ? 'w-full truncate text-center' : ''}>{stacked ? (option.short ?? option.label) : option.label}</span>
          </button>
        )
      })}
    </div>
  )
}

// ---- Curseur ----

export function Slider({ value, min, max, step = 1, onChange, label, format, reversed, preview, className = '' }: {
  value: number
  min: number
  max: number
  step?: number
  onChange: (value: number) => void
  label: string
  format?: (value: number) => string
  /** De droite à gauche (lecture manga) */
  reversed?: boolean
  /** Contenu montré au-dessus du curseur pour la valeur survolée */
  preview?: (value: number) => ReactNode
  className?: string
}) {
  const track = useRef<HTMLDivElement>(null)
  const [dragging, setDragging] = useState(false)
  const [hover, setHover] = useState<number | null>(null)
  const span = max - min || 1
  const ratio = (v: number) => (Math.min(max, Math.max(min, v)) - min) / span
  const position = (v: number) => (reversed ? 1 - ratio(v) : ratio(v)) * 100

  const valueAt = (clientX: number) => {
    const box = track.current!.getBoundingClientRect()
    let r = Math.min(1, Math.max(0, (clientX - box.left) / box.width))
    if (reversed) r = 1 - r
    const raw = min + r * span
    const snapped = Math.round((raw - min) / step) * step + min
    return Number(Math.min(max, Math.max(min, snapped)).toFixed(4))
  }

  const onKey = (e: React.KeyboardEvent) => {
    const big = Math.max(step, (max - min) / 10)
    const forward = reversed ? -1 : 1
    const moves: Record<string, number> = {
      ArrowRight: value + step * forward,
      ArrowLeft: value - step * forward,
      ArrowUp: value + step,
      ArrowDown: value - step,
      PageUp: value + big,
      PageDown: value - big,
      Home: min,
      End: max,
    }
    if (!(e.key in moves)) return
    e.preventDefault()
    e.stopPropagation()
    onChange(Number(Math.min(max, Math.max(min, moves[e.key])).toFixed(4)))
  }

  const shown = dragging ? value : hover
  return (
    <div
      ref={track}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-valuetext={format?.(value)}
      onKeyDown={onKey}
      onPointerDown={(e) => {
        if (e.button !== 0) return
        e.stopPropagation()
        e.currentTarget.setPointerCapture(e.pointerId)
        setDragging(true)
        onChange(valueAt(e.clientX))
      }}
      onPointerMove={(e) => {
        const v = valueAt(e.clientX)
        setHover(v)
        if (dragging && v !== value) onChange(v)
      }}
      onPointerUp={() => setDragging(false)}
      onPointerCancel={() => setDragging(false)}
      onPointerLeave={() => setHover(null)}
      onClick={(e) => e.stopPropagation()}
      className={`group relative flex h-6 cursor-pointer touch-none items-center outline-none ${className}`}
    >
      <div className="relative h-1.5 w-full rounded-full bg-softer">
        <div
          className="absolute inset-y-0 rounded-full bg-accent"
          style={reversed ? { right: 0, width: `${100 - position(value)}%` } : { left: 0, width: `${position(value)}%` }}
        />
      </div>
      <span
        className={`absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-accent bg-white shadow transition-transform ${
          dragging ? 'scale-125' : 'group-hover:scale-110'
        }`}
        style={{ left: `${position(value)}%` }}
      />
      {shown !== null && (format || preview) && (
        <div
          className="pointer-events-none absolute bottom-full mb-2.5 -translate-x-1/2 rounded-xl bg-ink px-2 py-1 text-center text-xs font-bold whitespace-nowrap text-surface shadow-float"
          style={{ left: `${position(shown)}%` }}
        >
          {preview?.(shown)}
          {format && <span className="block">{format(shown)}</span>}
        </div>
      )}
    </div>
  )
}

// ---- Volet dépliable ----

export function Disclosure({ summary, children, className = '' }: { summary: ReactNode; children: ReactNode; className?: string }) {
  const [open, setOpen] = useState(false)
  return (
    <div className={className}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="inline-flex items-center gap-1.5 font-semibold hover:text-ink">
        <Icon name="forward" size={13} className={`transition ${open ? 'rotate-90' : ''}`} />
        {summary}
      </button>
      {open && <div className="animate-fade mt-2">{children}</div>}
    </div>
  )
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex h-6 min-w-6 items-center justify-center rounded-lg border border-line bg-surface px-1.5 font-sans text-[11px] font-bold text-ink shadow-[0_1px_0_var(--line)]">
      {children}
    </kbd>
  )
}

// ---- Infobulles ----

/**
 * Remplace les infobulles du navigateur : tout attribut title devient une bulle dessinée par l'application,
 * sans toucher aux composants qui le posent.
 */
export function TooltipLayer() {
  const [tip, setTip] = useState<{ text: string; x: number; y: number; below: boolean } | null>(null)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    let current: HTMLElement | null = null
    const hide = () => {
      clearTimeout(timer)
      current = null
      setTip(null)
    }
    const over = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return
      const element = (e.target as HTMLElement).closest?.<HTMLElement>('[title], [data-tip]')
      if (element === current) return
      hide()
      if (!element) return
      // Le titre natif est retiré pour qu'il ne s'affiche pas en plus de la bulle
      if (element.title) {
        element.dataset.tip = element.title
        element.removeAttribute('title')
      }
      const text = element.dataset.tip
      if (!text) return
      current = element
      timer = setTimeout(() => {
        if (!current?.isConnected) return
        const box = current.getBoundingClientRect()
        const below = box.top < 48
        setTip({ text, x: box.left + box.width / 2, y: below ? box.bottom + 8 : box.top - 8, below })
      }, 450)
    }
    window.addEventListener('pointerover', over)
    window.addEventListener('pointerdown', hide, true)
    window.addEventListener('scroll', hide, true)
    window.addEventListener('keydown', hide, true)
    window.addEventListener('blur', hide)
    return () => {
      hide()
      window.removeEventListener('pointerover', over)
      window.removeEventListener('pointerdown', hide, true)
      window.removeEventListener('scroll', hide, true)
      window.removeEventListener('keydown', hide, true)
      window.removeEventListener('blur', hide)
    }
  }, [])
  if (!tip) return null
  return (
    <div
      role="tooltip"
      className="animate-fade pointer-events-none fixed z-[80] max-w-xs rounded-lg bg-ink px-2.5 py-1.5 text-xs font-semibold text-surface shadow-float"
      style={{
        left: Math.min(Math.max(tip.x, 12), window.innerWidth - 12),
        top: tip.y,
        transform: `translate(-50%, ${tip.below ? '0' : '-100%'})`,
      }}
    >
      {tip.text}
    </div>
  )
}

/** Montre les barres de défilement le temps d'un défilement, puis les laisse s'effacer. */
export function useScrollbarActivity() {
  useEffect(() => {
    const timers = new WeakMap<Element, ReturnType<typeof setTimeout>>()
    const onScroll = (e: Event) => {
      const target = e.target instanceof Document ? document.documentElement : (e.target as Element)
      if (!(target instanceof Element)) return
      target.setAttribute('data-scrolling', '')
      clearTimeout(timers.get(target))
      timers.set(target, setTimeout(() => target.removeAttribute('data-scrolling'), 900))
    }
    window.addEventListener('scroll', onScroll, true)
    return () => window.removeEventListener('scroll', onScroll, true)
  }, [])
}

// ---- Confirmation ----

export interface ConfirmOptions {
  title: string
  message?: string
  confirm?: string
  danger?: boolean
}

type Confirm = (options: ConfirmOptions) => Promise<boolean>
const ConfirmContext = createContext<Confirm>(async () => false)
export const useConfirm = () => useContext(ConfirmContext)

export function ConfirmProvider({ children, render }: {
  children: ReactNode
  render: (options: ConfirmOptions, answer: (value: boolean) => void) => ReactNode
}) {
  const [pending, setPending] = useState<{ options: ConfirmOptions; resolve: (value: boolean) => void } | null>(null)
  const confirm = useCallback<Confirm>((options) => new Promise((resolve) => setPending({ options, resolve })), [])
  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {pending &&
        render(pending.options, (value) => {
          pending.resolve(value)
          setPending(null)
        })}
    </ConfirmContext.Provider>
  )
}
