'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { Fragment, createContext, Suspense, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { DEFAULT_SETTINGS, type MangaItem, type Settings, type SyncStep, type SyncSummary } from '../../shared/types'
import { call, refreshQueries, toAppError, useEvent, useQuery } from '@/lib/api'
import { coverSrc, thumbSrc } from '@/lib/format'
import { ConfirmProvider, TooltipLayer, useScrollbarActivity } from './controls'
import { Icon, type IconName } from './icons'
import { ReaderView, type ReaderTarget } from './reader/reader'
import { Button, Input, Modal, Spinner } from './ui'
import { getLocale, setLocale, t, tn, tx } from '../../shared/i18n'
import type { Locale } from '../../shared/i18n'

interface SettingsValue {
  settings: Settings
  update: (patch: Partial<Settings>) => void
  reload: () => void
}

const SettingsContext = createContext<SettingsValue>({ settings: DEFAULT_SETTINGS, update: () => {}, reload: () => {} })
export const useSettings = () => useContext(SettingsContext)

/** Ouvre le lecteur par-dessus l'application, sans toucher à l'historique de navigation. */
const ReaderContext = createContext<(target: ReaderTarget) => void>(() => {})
export const useReader = () => useContext(ReaderContext)

type Toast = (message: string) => void
const ToastContext = createContext<Toast>(() => {})
export const useToast = () => useContext(ToastContext)

/** Exécute une action et affiche son échec au lieu de le perdre. */
export function useAction() {
  const toast = useToast()
  return useCallback(
    (action: () => Promise<unknown>, success?: string) =>
      action().then(
        () => success && toast(success),
        (error) => toast(toAppError(error).message),
      ),
    [toast],
  )
}

const NAV: { title: string; items: { href: string; label: string; icon: IconName }[] }[] = [
  {
    title: 'Library',
    items: [
      { href: '/', label: 'Resume', icon: 'history' },
      { href: '/favourites/', label: 'Favourites', icon: 'heart' },
      { href: '/bookmarks/', label: 'Bookmarks', icon: 'bookmark' },
      { href: '/local/', label: 'On this PC', icon: 'folder' },
    ],
  },
  {
    title: 'Discover',
    items: [
      { href: '/explore/', label: 'Explore', icon: 'compass' },
      { href: '/updates/', label: 'Updates', icon: 'bell' },
      { href: '/suggestions/', label: 'For you', icon: 'sparkles' },
    ],
  },
  {
    title: 'Activity',
    items: [
      { href: '/downloads/', label: 'Downloads', icon: 'download' },
      { href: '/stats/', label: 'Statistics', icon: 'chart' },
    ],
  },
]

function NavLink({ href, label, icon, badge }: { href: string; label: string; icon: IconName; badge?: number }) {
  const pathname = usePathname()
  const active = href === '/' ? pathname === '/' : pathname.startsWith(href.replace(/\/$/, ''))
  return (
    <Link
      href={href}
      title={label}
      draggable={false}
      aria-current={active ? 'page' : undefined}
      className={`relative flex h-10 items-center justify-center gap-3 rounded-xl px-3 font-semibold transition lg:justify-start ${
        active ? 'bg-accent/10 text-accent' : 'text-muted hover:bg-ink/5 hover:text-ink'
      }`}
    >
      <Icon name={icon} />
      <span className="hidden flex-1 truncate lg:block">{label}</span>
      {!!badge && (
        <span className="absolute top-1 right-1 min-w-4 rounded-full bg-accent px-1 text-center text-[10px] leading-4 font-bold text-white lg:static lg:min-w-5 lg:px-1.5 lg:text-[11px] lg:leading-5">
          {badge > 99 ? '99+' : badge}
        </span>
      )}
    </Link>
  )
}

function Sidebar() {
  const router = useRouter()
  const updates = useQuery(() => call('updates.list'), [], ['updates', 'library'])
  const jobs = useQuery(() => call('downloads.jobs'), [], ['downloads'])
  const badges: Record<string, number> = {
    '/updates/': updates.data?.reduce((sum, u) => sum + u.chapters.length, 0) ?? 0,
    '/downloads/': jobs.data?.filter((j) => j.status === 'queued' || j.status === 'running').length ?? 0,
  }
  return (
    <aside className="flex w-[72px] shrink-0 flex-col gap-1 px-3 py-4 lg:w-60">
      <div className="mb-4 flex h-10 items-center justify-center gap-2.5 lg:justify-start lg:px-1.5">
        <img src="/icon.svg" alt="" draggable={false} className="size-9 shrink-0 drop-shadow-sm" />
        <span className="hidden leading-tight lg:block">
          <span className="block text-[15px] font-extrabold tracking-tight">Kotatsu</span>
          <span className="block text-[11px] font-semibold text-muted">Desktop</span>
        </span>
      </div>
      <button
        type="button"
        onClick={() => router.push('/search/')}
        title={t('Search (Ctrl+K)')}
        className="mb-3 flex h-10 items-center justify-center gap-3 rounded-xl bg-ink/[0.045] px-3 text-muted transition hover:bg-ink/[0.07] hover:text-ink lg:justify-start"
      >
        <Icon name="search" />
        <span className="hidden flex-1 text-left lg:block">{t('Search')}</span>
        <kbd className="hidden rounded-md bg-surface px-1.5 text-[11px] font-bold shadow-sm lg:block">Ctrl K</kbd>
      </button>
      <nav className="no-scrollbar flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto">
        {NAV.map((group) => (
          <div key={tx(group.title)} className="flex flex-col gap-0.5">
            <p className="hidden px-3 pb-1 text-[11px] font-bold tracking-wider text-muted/80 uppercase lg:block">{tx(group.title)}</p>
            {group.items.map((item) => (
              <NavLink key={item.href} {...item} label={tx(item.label)} badge={badges[item.href]} />
            ))}
          </div>
        ))}
      </nav>
      <NavLink href="/settings/" label={t('Settings')} icon="settings" />
    </aside>
  )
}

function LockScreen({ onUnlock }: { onUnlock: () => void }) {
  const [password, setPassword] = useState('')
  const [wrong, setWrong] = useState(false)
  const [busy, setBusy] = useState(false)
  return (
    <form
      className="flex h-full flex-col items-center justify-center gap-4"
      onSubmit={async (e) => {
        e.preventDefault()
        setBusy(true)
        const ok = await call('app.unlock', password)
        setBusy(false)
        setWrong(!ok)
        if (ok) onUnlock()
      }}
    >
      <div className="flex size-16 items-center justify-center rounded-3xl bg-soft">
        <Icon name="lock" size={28} />
      </div>
      <h1 className="text-xl font-extrabold">{t('App locked')}</h1>
      <Input type="password" autoFocus placeholder={t('Password')} value={password} onChange={(e) => setPassword(e.target.value)} />
      {wrong && <p className="text-sm text-red-500">{t('Wrong password')}</p>}
      <Button type="submit" variant="primary" disabled={busy || !password}>
        {t('Unlock')}
      </Button>
    </form>
  )
}

function Progress() {
  const [state, setState] = useState<{ label: string; done: number; total: number } | null>(null)
  useEvent('progress', (p) => setState(p.done >= p.total ? null : p))
  if (!state) return null
  return (
    <div className="animate-rise fixed right-5 bottom-5 z-40 w-72 rounded-2xl border border-line bg-raised p-4 shadow-float">
      <p className="mb-2 flex justify-between text-xs font-semibold">
        <span>{state.label}</span>
        <span className="text-muted">
          {state.done}/{state.total}
        </span>
      </p>
      <div className="h-1.5 overflow-hidden rounded-full bg-softer">
        <div className="h-full bg-accent transition-all" style={{ width: `${(state.done / state.total) * 100}%` }} />
      </div>
    </div>
  )
}

type StartStatus = SyncStep['status'] | 'pending'

const STATUS: Record<StartStatus, { icon: IconName | null; label: string; tone: string }> = {
  pending: { icon: null, label: 'Waiting', tone: 'text-muted' },
  ok: { icon: 'check', label: 'Up to date', tone: 'text-emerald-500' },
  added: { icon: 'plus', label: 'Added', tone: 'text-accent' },
  updated: { icon: 'refresh', label: 'Updated', tone: 'text-accent' },
  missing: { icon: 'close', label: 'Not found', tone: 'text-red-500' },
}

/**
 * Au lancement : la bibliothèque s'affiche tout de suite depuis l'index, pendant que les fichiers
 * sont comparés à l'index. Seuls les dossiers modifiés sont relus.
 */
function Startup({ onDone }: { onDone: () => void }) {
  const [items, setItems] = useState<{ id: string | null; title: string; manga?: MangaItem; status: StartStatus }[] | null>(null)
  const [progress, setProgress] = useState({ done: 0, total: 0 })
  const [summary, setSummary] = useState<SyncSummary | null>(null)
  const finished = useRef(onDone)
  finished.current = onDone

  useEvent('sync', (step: SyncStep) => {
    setProgress({ done: step.done, total: step.total })
    if (!step.mangaId) return
    setItems((list) => {
      const current = list ?? []
      const index = current.findIndex((i) => i.id === step.mangaId)
      if (index < 0) return [...current, { id: step.mangaId, title: step.title, status: step.status }]
      const next = [...current]
      next[index] = { ...next[index], status: step.status === 'ok' && next[index].status !== 'pending' ? next[index].status : step.status }
      return next
    })
  })

  useEffect(() => {
    let alive = true
    call('local.list').then(
      (list) => {
        if (!alive) return
        if (!list.length) finished.current()
        setItems(list.sort((a, b) => a.title.localeCompare(b.title, getLocale())).map((m) => ({ id: m.id, title: m.title, manga: m, status: 'pending' })))
      },
      () => finished.current(),
    )
    call('library.sync').then(
      (result) => {
        if (!alive) return
        setSummary(result)
        setItems((list) => list?.map((i) => (i.status === 'pending' ? { ...i, status: 'ok' } : i)) ?? list)
        setTimeout(() => finished.current(), result.changed || result.missing.length ? 1400 : 500)
      },
      () => finished.current(),
    )
    return () => {
      alive = false
    }
  }, [])

  const percent = summary ? 100 : progress.total ? (progress.done / progress.total) * 100 : 4
  return (
    <div className="flex h-full items-center justify-center p-6">
      <div className="animate-rise flex max-h-full w-full max-w-md flex-col items-center">
        <img src="/icon.svg" alt="" className="mb-5 size-20 drop-shadow-lg" draggable={false} />
        <h1 className="text-xl font-extrabold tracking-tight">Kotatsu Desktop</h1>
        <p className="mt-1 text-sm text-muted">
          {summary
            ? summary.changed || summary.removed || summary.missing.length
              ? `${summary.changed} manga(s) relu(s)${summary.missing.length ? ` · ${summary.missing.length} introuvable(s)` : ''}`
              : t('Library up to date')
            : items
              ? tn(items.length, 'Checking {n} manga…', 'Checking {n} manga…|plural')
              : t('Loading the library…')}
        </p>
        <div className="mt-5 h-1.5 w-full overflow-hidden rounded-full bg-softer">
          <div className="h-full rounded-full bg-accent transition-[width] duration-300" style={{ width: `${percent}%` }} />
        </div>
        {items && items.length > 0 && (
          <ul className="fade-edges mt-5 min-h-0 w-full flex-1 overflow-y-auto py-2" style={{ maxHeight: '46vh' }}>
            {items.map((item, i) => {
              const status = STATUS[item.status]
              const cover = item.manga && coverSrc(item.manga)
              return (
                <li key={item.id ?? i} className="flex items-center gap-3 rounded-xl px-2 py-1.5">
                  <span className="h-10 w-7 shrink-0 overflow-hidden rounded-md bg-soft">
                    {cover && <img src={thumbSrc(cover, 64)} alt="" className="size-full object-cover" draggable={false} />}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold">{item.title}</span>
                  <span className={`flex items-center gap-1 text-xs font-semibold ${status.tone}`} title={tx(status.label)}>
                    {status.icon ? <Icon name={status.icon} size={15} /> : <span className="size-3 animate-spin rounded-full border-2 border-softer border-t-muted" />}
                  </span>
                </li>
              )
            })}
          </ul>
        )}
        <button type="button" onClick={onDone} className="mt-4 text-xs font-bold text-muted hover:text-accent">
          {summary ? t('Open') : t('Continue without waiting')}
        </button>
      </div>
    </div>
  )
}

export function Shell({ children }: { children: ReactNode }) {
  const router = useRouter()
  const pathname = usePathname()
  const [ready, setReady] = useState(false)
  const [locked, setLocked] = useState(false)
  const [started, setStarted] = useState(false)
  const [settings, setSettings] = useState(DEFAULT_SETTINGS)
  const [locale, setShownLocale] = useState<Locale>('en')
  const [message, setMessage] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const scroller = useRef<HTMLElement>(null)
  const [reading, setReading] = useState<ReaderTarget | null>(null)
  const readerOpen = useRef(false)
  readerOpen.current = !!reading
  useScrollbarActivity()

  const closeReader = useCallback(() => {
    setReading(null)
    // Les listes restées affichées derrière reprennent la progression, une fois la dernière enregistrée
    setTimeout(refreshQueries, 50)
  }, [])

  // La langue est choisie par le processus principal, qui connaît celle du PC
  const applyLocale = useCallback((next: Locale) => {
    setLocale(next)
    setShownLocale(next)
    document.documentElement.lang = next
  }, [])
  const syncLocale = useCallback(() => call('app.locale').then(applyLocale), [applyLocale])

  const reload = useCallback(() => {
    call('settings.get').then(setSettings, () => {})
    syncLocale().catch(() => {})
  }, [syncLocale])

  useEffect(() => {
    Promise.all([call('app.locked'), call('settings.get'), call('app.locale')])
      .then(([isLocked, value, language]) => {
        setLocked(isLocked)
        setSettings(value)
        applyLocale(language)
      })
      .catch((error) => setMessage(toAppError(error).message))
      .finally(() => setReady(true))
  }, [applyLocale])

  useEffect(() => {
    const root = document.documentElement
    root.style.setProperty('--accent', settings.accent)
    root.dataset.amoled = String(settings.amoled)
  }, [settings.accent, settings.amoled])

  const update = useCallback((patch: Partial<Settings>) => {
    setSettings((s) => ({ ...s, ...patch }))
    call('settings.set', patch)
      .then((next) => {
        setSettings(next)
        if ('language' in patch) return syncLocale()
      })
      .catch((error) => setMessage(toAppError(error).message))
  }, [syncLocale])

  const toast = useCallback((text: string) => {
    clearTimeout(timer.current)
    setMessage(text)
    timer.current = setTimeout(() => setMessage(null), 4000)
  }, [])

  useEvent('navigate', (href) => {
    setReading(null)
    router.push(href)
  })

  useEffect(() => {
    scroller.current?.scrollTo(0, 0)
  }, [pathname])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Dans le lecteur, « précédent » le ferme et rien d'autre ne bouge derrière
      if (readerOpen.current) {
        if (e.altKey && e.key === 'ArrowLeft') closeReader()
        return
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        router.push('/search/')
      }
      if ((e.ctrlKey || e.metaKey) && e.key === ',') router.push('/settings/')
      if (e.altKey && e.key === 'ArrowLeft') router.back()
      if (e.altKey && e.key === 'ArrowRight') router.forward()
    }
    const onMouse = (e: MouseEvent) => {
      if (e.button !== 3 && e.button !== 4) return
      e.preventDefault()
      if (e.type !== 'mouseup') return
      if (readerOpen.current) {
        if (e.button === 3) closeReader()
      } else if (e.button === 3) router.back()
      else router.forward()
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('mousedown', onMouse)
    window.addEventListener('mouseup', onMouse)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('mousedown', onMouse)
      window.removeEventListener('mouseup', onMouse)
    }
  }, [router, closeReader])

  if (!ready) return <Spinner />

  return (
    <SettingsContext.Provider value={{ settings, update, reload }}>
      <ToastContext.Provider value={toast}>
        {/* Un changement de langue redessine toute l'interface */}
        <Fragment key={locale}>
        <ConfirmProvider
          render={(options, answer) => (
            <Modal
              title={options.title}
              onClose={() => answer(false)}
              footer={
                <>
                  <Button variant="ghost" onClick={() => answer(false)}>
                    {t('Cancel')}
                  </Button>
                  <Button variant={options.danger ? 'danger-solid' : 'primary'} autoFocus onClick={() => answer(true)}>
                    {options.confirm ?? t('Confirm')}
                  </Button>
                </>
              }
            >
              {options.message && <p className="text-muted">{options.message}</p>}
            </Modal>
          )}
        >
        {locked ? (
          <LockScreen
            onUnlock={() => {
              setLocked(false)
              reload()
            }}
          />
        ) : !started ? (
          <Startup onDone={() => setStarted(true)} />
        ) : (
          <ReaderContext.Provider value={setReading}>
          {/* Inerte sous le lecteur : ni le clavier ni le focus ne peuvent l'atteindre */}
          <div className="flex h-full" inert={!!reading}>
            <Sidebar />
            <main
              ref={scroller}
              id="scroller"
              className="my-2 mr-2 min-w-0 flex-1 overflow-y-auto rounded-[26px] bg-surface shadow-panel"
            >
              <Suspense fallback={<Spinner />}>{children}</Suspense>
            </main>
            <Progress />
          </div>
          {reading && (
            <div className="fixed inset-0 z-[45] bg-frame">
              <ReaderView key={`${reading.manga}:${reading.chapter}:${reading.page}`} target={reading} onClose={closeReader} />
            </div>
          )}
          </ReaderContext.Provider>
        )}
        </ConfirmProvider>
        <TooltipLayer />
        {message && (
          <div
            role="alert"
            className="animate-rise selectable fixed bottom-6 left-1/2 z-[60] max-w-lg -translate-x-1/2 rounded-2xl bg-ink px-4 py-3 text-sm font-semibold text-surface shadow-float"
          >
            {message}
          </div>
        )}
        </Fragment>
      </ToastContext.Provider>
    </SettingsContext.Provider>
  )
}
