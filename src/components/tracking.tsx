'use client'

// Suivi de lecture AniList et MyAnimeList : comptes (réglages) et lien d'un manga (fiche).
import { useEffect, useState } from 'react'
import type { TrackerAccount, TrackerEntry, TrackerLink, TrackerResult, TrackerService, TrackerStatus } from '../../shared/types'
import { call, toAppError, useQuery } from '@/lib/api'
import { remoteSrc } from '@/lib/format'
import { Icon } from './icons'
import { useAction } from './shell'
import { Button, IconButton, Input, Modal, Select, Spinner, Tabs, useConfirm } from './ui'

export const TRACKERS: Record<TrackerService, { name: string; register: string; steps: string }> = {
  anilist: {
    name: 'AniList',
    register: 'https://anilist.co/settings/developer',
    steps: 'Créez un client (« Create New Client »), donnez-lui un nom et collez l’adresse de retour dans « Redirect URL ».',
  },
  mal: {
    name: 'MyAnimeList',
    register: 'https://myanimelist.net/apiconfig',
    steps: 'Créez un identifiant (« Create ID »), choisissez le type « other » et collez l’adresse de retour dans « App Redirect URL ».',
  },
}

const STATUSES: { value: TrackerStatus; label: string }[] = [
  { value: 'reading', label: 'En cours de lecture' },
  { value: 'planned', label: 'À lire' },
  { value: 'completed', label: 'Terminé' },
  { value: 'paused', label: 'En pause' },
  { value: 'dropped', label: 'Abandonné' },
  { value: 'rereading', label: 'Relecture' },
]

export function AccountCard({ account, reload }: { account: TrackerAccount; reload: () => void }) {
  const run = useAction()
  const confirm = useConfirm()
  const [clientId, setClientId] = useState(account.clientId)
  const [busy, setBusy] = useState(false)
  const info = TRACKERS[account.service]

  const login = () =>
    run(async () => {
      setBusy(true)
      try {
        await call('tracking.login', account.service, clientId)
      } finally {
        setBusy(false)
        reload()
      }
    }, `Compte ${info.name} connecté`)

  return (
    <section className="mb-6 rounded-3xl bg-soft/60 p-5 ring-1 ring-line">
      <h2 className="text-base font-extrabold">{info.name}</h2>
      {account.user ? (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          {account.user.avatar && <img src={remoteSrc(account.user.avatar)} alt="" className="size-10 rounded-full object-cover" />}
          <p className="min-w-0 flex-1 font-semibold">Connecté en tant que {account.user.name}</p>
          <Button
            variant="ghost"
            onClick={async () => {
              if (await confirm({ title: `Déconnecter ${info.name} ?`, message: 'Les liens entre vos mangas et ce compte seront oubliés. Votre liste en ligne ne change pas.', confirm: 'Déconnecter', danger: true }))
                run(async () => {
                  await call('tracking.logout', account.service)
                  reload()
                })
            }}
          >
            Déconnecter
          </Button>
        </div>
      ) : (
        <>
          <p className="mt-1 text-xs text-muted">{info.steps} Copiez ensuite ici l’identifiant client (« Client ID »).</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button small icon="external" onClick={() => run(() => call('app.openExternal', info.register))}>
              Ouvrir la page de création
            </Button>
            <Button small icon="link" onClick={() => run(() => call('app.copy', account.redirectUri), 'Adresse copiée')}>
              Copier l’adresse de retour
            </Button>
            <code className="selectable text-xs break-all text-muted">{account.redirectUri}</code>
          </div>
          <form
            className="mt-3 flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              if (clientId.trim() && !busy) login()
            }}
          >
            <Input className="min-w-52 flex-1" placeholder="Identifiant client" value={clientId} onChange={(e) => setClientId(e.target.value)} />
            <Button type="submit" variant="primary" disabled={!clientId.trim() || busy}>
              {busy ? 'Connexion…' : 'Se connecter'}
            </Button>
          </form>
        </>
      )}
    </section>
  )
}

function Stepper({ label, value, total, onChange }: { label: string; value: number; total: number; onChange: (value: number) => void }) {
  const [text, setText] = useState(String(value))
  useEffect(() => setText(String(value)), [value])
  const commit = (next: number) => {
    const clean = Math.max(0, total > 0 ? Math.min(total, next) : next)
    setText(String(clean))
    if (clean !== value) onChange(clean)
  }
  return (
    <div>
      <p className="mb-1 text-xs font-semibold text-muted">
        {label}
        {total > 0 && ` · ${total} au total`}
      </p>
      <div className="flex items-center gap-1">
        <IconButton icon="minus" label={`${label} : un de moins`} className="bg-soft" onClick={() => commit(value - 1)} />
        <Input
          aria-label={label}
          inputMode="numeric"
          className="!h-9 w-20 text-center"
          value={text}
          onChange={(e) => setText(e.target.value.replace(/\D/g, ''))}
          onBlur={() => commit(Number(text))}
          onKeyDown={(e) => e.key === 'Enter' && commit(Number(text))}
        />
        <IconButton icon="plus" label={`${label} : un de plus`} className="bg-soft" onClick={() => commit(value + 1)} />
      </div>
    </div>
  )
}

function Linked({ mangaId, link, reload }: { mangaId: string; link: TrackerLink; reload: () => void }) {
  const run = useAction()
  const update = (patch: Partial<TrackerEntry>) =>
    run(async () => {
      await call('tracking.update', mangaId, link.service, patch)
      reload()
    })
  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-4">
        {link.cover && <img src={remoteSrc(link.cover)} alt="" className="h-28 w-20 shrink-0 rounded-xl bg-soft object-cover" />}
        <div className="min-w-0 flex-1">
          <p className="selectable line-clamp-2 font-bold">{link.title}</p>
          <p className="text-xs text-muted">{[link.year, TRACKERS[link.service].name].filter(Boolean).join(' · ')}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button small icon="external" onClick={() => run(() => call('app.openExternal', link.url))}>
              Voir la fiche
            </Button>
            <Button
              small
              variant="ghost"
              onClick={() =>
                run(async () => {
                  await call('tracking.unlink', mangaId, link.service)
                  reload()
                })
              }
            >
              Délier
            </Button>
          </div>
        </div>
      </div>
      {link.error && <p className="selectable rounded-xl bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-600">{link.error}</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <p className="mb-1 text-xs font-semibold text-muted">Statut</p>
          <Select
            className="w-full"
            label="Statut"
            placeholder="Pas dans votre liste"
            value={link.status as TrackerStatus}
            onChange={(status) => update({ status })}
            options={STATUSES}
          />
        </div>
        <div>
          <p className="mb-1 text-xs font-semibold text-muted">Votre note</p>
          <Select
            className="w-full"
            label="Note"
            value={Math.round(link.score)}
            onChange={(score) => update({ score })}
            options={[{ value: 0, label: 'Pas de note' }, ...Array.from({ length: 10 }, (_, i) => ({ value: i + 1, label: `${i + 1} / 10` }))]}
          />
        </div>
        <Stepper label="Chapitres lus" value={link.progress} total={link.chapters} onChange={(progress) => update({ progress })} />
        <Stepper label="Volumes lus" value={link.volumes} total={link.totalVolumes} onChange={(volumes) => update({ volumes })} />
      </div>
    </div>
  )
}

function Search({ mangaId, service, title, reload }: { mangaId: string; service: TrackerService; title: string; reload: () => void }) {
  const run = useAction()
  const [text, setText] = useState(title)
  const [results, setResults] = useState<TrackerResult[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  const search = async (value: string) => {
    setResults(null)
    setError(null)
    try {
      setResults(await call('tracking.search', service, value))
    } catch (e) {
      setError(toAppError(e).message)
      setResults([])
    }
  }
  useEffect(() => {
    search(title)
  }, [service, title])

  return (
    <>
      <form
        className="mb-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          search(text)
        }}
      >
        <Input className="min-w-0 flex-1" value={text} onChange={(e) => setText(e.target.value)} placeholder="Titre à chercher" />
        <Button type="submit" icon="search">
          Chercher
        </Button>
      </form>
      {error && <p className="selectable text-sm font-semibold text-red-500">{error}</p>}
      {!results ? (
        <Spinner />
      ) : (
        <ul className="flex min-h-40 flex-col gap-1">
          {!results.length && !error && <p className="py-8 text-center text-muted">Aucun résultat : essayez le titre original ou anglais.</p>}
          {results.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                className="flex w-full items-center gap-3 rounded-2xl p-2 text-left hover:bg-soft"
                onClick={() =>
                  run(async () => {
                    await call('tracking.link', mangaId, service, r.id)
                    reload()
                  }, 'Manga lié')
                }
              >
                {r.cover ? <img src={remoteSrc(r.cover)} alt="" loading="lazy" className="h-16 w-11 shrink-0 rounded-lg object-cover" /> : <span className="h-16 w-11 shrink-0 rounded-lg bg-soft" />}
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 font-semibold">{r.title}</span>
                  <span className="block text-xs text-muted">
                    {[r.year, r.volumes && `${r.volumes} volumes`, r.chapters && `${r.chapters} chapitres`].filter(Boolean).join(' · ')}
                  </span>
                </span>
                <Icon name="link" size={16} className="text-muted" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

export function TrackingDialog({ mangaId, title, onClose, onSettings }: { mangaId: string; title: string; onClose: () => void; onSettings: () => void }) {
  const accounts = useQuery(() => call('tracking.accounts'), [])
  const links = useQuery(() => call('tracking.links', mangaId), [mangaId])
  const [chosen, setChosen] = useState<TrackerService | null>(null)
  const connected = accounts.data?.filter((a) => a.user) ?? []
  const service = chosen ?? connected[0]?.service
  const link = links.data?.find((l) => l.service === service)

  return (
    <Modal title="Suivi de lecture" onClose={onClose}>
      {!accounts.data || !links.data ? (
        <Spinner />
      ) : !service ? (
        <div className="flex flex-col items-start gap-3">
          <p className="text-muted">Connectez votre compte AniList ou MyAnimeList pour suivre ce manga : les chapitres terminés y seront reportés tout seuls.</p>
          <Button variant="primary" onClick={onSettings}>
            Connecter un compte
          </Button>
        </div>
      ) : (
        <>
          {connected.length > 1 && (
            <div className="mb-4">
              <Tabs value={service} onChange={setChosen} options={connected.map((a) => ({ value: a.service, label: TRACKERS[a.service].name }))} />
            </div>
          )}
          {link ? <Linked mangaId={mangaId} link={link} reload={links.reload} /> : <Search key={service} mangaId={mangaId} service={service} title={title} reload={links.reload} />}
        </>
      )}
    </Modal>
  )
}
