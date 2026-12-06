'use client'

import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import type { AppError } from '../../shared/types'
import { call } from '@/lib/api'
import { Icon, type IconName } from './icons'
import { t } from '../../shared/i18n'

const VARIANTS = {
  primary: 'bg-accent text-white hover:brightness-110',
  soft: 'bg-soft text-ink hover:bg-softer',
  ghost: 'text-muted hover:bg-soft hover:text-ink',
  danger: 'bg-red-500/10 text-red-600 hover:bg-red-500/20 dark:text-red-400',
  'danger-solid': 'bg-red-500 text-white hover:bg-red-600',
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: keyof typeof VARIANTS
  icon?: IconName
  small?: boolean
}

export function Button({ variant = 'soft', icon, small, className = '', children, ...props }: ButtonProps) {
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition disabled:opacity-40 ${
        small ? 'h-8 px-3 text-xs' : 'h-10 px-4'
      } ${VARIANTS[variant]} ${className}`}
    >
      {icon && <Icon name={icon} size={small ? 15 : 17} />}
      {children}
    </button>
  )
}

export function IconButton({ icon, label, active, filled, size = 18, className = '', ...props }:
  ButtonHTMLAttributes<HTMLButtonElement> & { icon: IconName; label: string; active?: boolean; filled?: boolean; size?: number }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      {...props}
      className={`inline-flex size-9 shrink-0 items-center justify-center rounded-xl transition disabled:opacity-30 ${
        active ? 'bg-accent/12 text-accent' : 'text-muted hover:bg-soft hover:text-ink'
      } ${className}`}
    >
      <Icon name={icon} size={size} filled={filled} />
    </button>
  )
}

export function Page({ title, subtitle, actions, onBack, children }: {
  onBack?: () => void
  title: ReactNode
  subtitle?: ReactNode
  actions?: ReactNode
  children: ReactNode
}) {
  return (
    <div className="mx-auto w-full max-w-[1500px] px-6 pt-9 pb-16 lg:px-10">
      <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
        {/* Sous cette largeur de titre, les actions passent à la ligne au lieu de l'écraser */}
        <div className="flex min-w-0 grow basis-72 items-start gap-3">
          {onBack && <IconButton icon="back" label={t('Back')} onClick={onBack} className="bg-soft" />}
          <div className="min-w-0">
            <h1 className="truncate text-[28px] leading-tight font-extrabold tracking-tight">{title}</h1>
            {subtitle && <p className="mt-1 text-muted">{subtitle}</p>}
          </div>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </header>
      <div className="animate-rise">{children}</div>
    </div>
  )
}

export function Tabs<T extends string | number>({ value, options, onChange }: {
  value: T
  options: { value: T; label: ReactNode }[]
  onChange: (value: T) => void
}) {
  return (
    <div className="no-scrollbar inline-flex max-w-full gap-1 overflow-x-auto rounded-2xl bg-soft p-1">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          onClick={() => onChange(option.value)}
          className={`h-8 shrink-0 rounded-xl px-3.5 text-[13px] font-semibold transition ${
            option.value === value ? 'bg-surface text-ink shadow-sm dark:bg-softer' : 'text-muted hover:text-ink'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

export function Chip({ active, tone, onClick, children }: {
  active?: boolean
  tone?: 'exclude'
  onClick?: () => void
  children: ReactNode
}) {
  const style = tone === 'exclude'
    ? 'bg-red-500/10 text-red-600 line-through dark:text-red-400'
    : active
      ? 'bg-accent text-white'
      : 'bg-soft text-muted hover:bg-softer hover:text-ink'
  return (
    <button type="button" onClick={onClick} className={`rounded-full px-3 py-1 text-xs font-semibold transition ${style}`}>
      {children}
    </button>
  )
}

export const inputClass =
  'h-10 rounded-xl border border-transparent bg-soft px-3.5 text-ink placeholder:text-muted transition focus:border-accent focus:outline-none'

export function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`${inputClass} ${props.className ?? ''}`} />
}

export { Checkbox, Disclosure, Kbd, Popover, Segmented, Select, Slider, useConfirm, type Option } from './controls'

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (value: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition ${checked ? 'bg-accent' : 'bg-softer'}`}
    >
      <span className={`absolute top-1 left-1 size-4 rounded-full bg-white shadow transition ${checked ? 'translate-x-5' : ''}`} />
    </button>
  )
}

export function Modal({ title, onClose, children, footer, wide }: {
  title: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  wide?: boolean
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Une liste ouverte dans la fenêtre se ferme d'abord
      if (e.key !== 'Escape' || document.querySelector('[data-popover]')) return
      e.stopPropagation()
      onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])
  return (
    <div
      className="animate-fade fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-6 backdrop-blur-sm"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal
        aria-label={title}
        className={`animate-rise flex max-h-full w-full flex-col rounded-3xl bg-raised text-ink shadow-float ${wide ? 'max-w-3xl' : 'max-w-md'}`}
      >
        <header className="flex items-center justify-between gap-3 px-6 pt-5 pb-3">
          <h2 className="truncate text-lg font-bold">{title}</h2>
          <IconButton icon="close" label={t('Close')} onClick={onClose} />
        </header>
        <div className="min-h-0 overflow-y-auto px-6 pb-5">{children}</div>
        {footer && <footer className="flex flex-wrap justify-end gap-2 border-t border-line px-6 py-4">{footer}</footer>}
      </div>
    </div>
  )
}

export interface MenuItem {
  label: string
  icon?: IconName
  danger?: boolean
  onSelect: () => void
}

export function MenuList({ items, onDone }: { items: MenuItem[]; onDone: () => void }) {
  return items.map((item) => (
    <button
      key={item.label}
      type="button"
      role="menuitem"
      onClick={() => {
        onDone()
        item.onSelect()
      }}
      className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left font-medium hover:bg-softer ${
        item.danger ? 'text-red-600 dark:text-red-400' : ''
      }`}
    >
      {item.icon && <Icon name={item.icon} size={16} />}
      {item.label}
    </button>
  ))
}

export function Menu({ items, icon = 'more', label = t('More actions') }: { items: MenuItem[]; icon?: IconName; label?: string }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    window.addEventListener('mousedown', close)
    return () => window.removeEventListener('mousedown', close)
  }, [open])
  return (
    <div ref={ref} className="relative">
      <IconButton icon={icon} label={label} active={open} onClick={() => setOpen(!open)} />
      {open && (
        <div role="menu" className="animate-rise absolute right-0 z-40 mt-1 w-60 rounded-2xl border border-line bg-raised p-1.5 shadow-float">
          <MenuList items={items} onDone={() => setOpen(false)} />
        </div>
      )}
    </div>
  )
}

export function Spinner({ label = t('Loading') }: { label?: string }) {
  return (
    <div role="status" className="flex items-center justify-center py-16">
      <span className="size-7 animate-spin rounded-full border-[3px] border-softer border-t-accent" />
      <span className="sr-only">{label}</span>
    </div>
  )
}

export function Empty({ icon, title, children }: { icon: IconName; title: string; children?: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-6 py-20 text-center">
      <div className="mb-5 flex size-16 items-center justify-center rounded-3xl bg-soft text-muted">
        <Icon name={icon} size={28} />
      </div>
      <h2 className="text-lg font-bold">{title}</h2>
      {children && <div className="mt-2 flex flex-col items-center gap-4 text-muted">{children}</div>}
    </div>
  )
}

/** Affiche une erreur et, quand c'est possible, le moyen de la lever. */
export function ErrorView({ error, onRetry }: { error: AppError; onRetry: () => void }) {
  const [busy, setBusy] = useState(false)
  const actionable = (error.type === 'cloudflare' || error.type === 'browser') && error.url
  const title: Record<AppError['type'], string> = {
    cloudflare: t('Check required'),
    blocked: t('Access blocked by the site'),
    browser: t('The site needs an action'),
    auth: t('Sign-in required'),
    rate_limit: t('Too many requests'),
    not_found: t('Not found'),
    unavailable: t('Content unavailable'),
    network: t('Network problem'),
    error: t('Something went wrong'),
  }
  const resolve = async () => {
    setBusy(true)
    try {
      await call('browser.resolve', error)
    } finally {
      setBusy(false)
      onRetry()
    }
  }
  const signIn = async () => {
    if (!error.source) return
    setBusy(true)
    try {
      await call('source.login', error.source)
    } finally {
      setBusy(false)
      onRetry()
    }
  }
  return (
    <Empty icon={error.type === 'auth' ? 'lock' : 'refresh'} title={title[error.type]}>
      <p className="selectable text-sm break-words">{error.message}</p>
      <div className="flex gap-2">
        {actionable && (
          <Button variant="primary" onClick={resolve} disabled={busy}>
            {t('Open and solve')}
          </Button>
        )}
        {error.type === 'auth' && (
          <Button variant="primary" onClick={signIn} disabled={busy}>
            {t('Sign in')}
          </Button>
        )}
        <Button icon="refresh" onClick={onRetry} disabled={busy}>
          {t('Try again')}
        </Button>
      </div>
    </Empty>
  )
}
