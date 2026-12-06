'use client'

import { useSearchParams } from 'next/navigation'
import { useState, type ReactNode } from 'react'
import type { ClearTarget, Settings } from '../../../shared/types'
import { MODES, SCALES, ShortcutsHelp, TapGrid } from '@/components/reader/panels'
import { VIEWS } from '@/components/manga'
import { AccountCard } from '@/components/tracking'
import { useAction, useSettings, useToast } from '@/components/shell'
import { Icon, type IconName } from '@/components/icons'
import { Button, Input, Page, Select, Spinner, Toggle, useConfirm } from '@/components/ui'
import { call, useQuery } from '@/lib/api'
import { formatBytes, formatDate } from '@/lib/format'

type KeysOf<T> = { [K in keyof Settings]: Settings[K] extends T ? K : never }[keyof Settings]

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-8">
      <h2 className="mb-2.5 px-1 text-[11px] font-bold tracking-wider text-muted uppercase">{title}</h2>
      <div className="divide-y divide-line overflow-hidden rounded-3xl bg-soft/60 ring-1 ring-line">{children}</div>
    </section>
  )
}

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-4">
      <div className="min-w-0 flex-1 basis-60">
        <p className="font-semibold">{label}</p>
        {hint && <p className="selectable text-xs break-words text-muted">{hint}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  )
}

function Switch({ name, label, hint }: { name: KeysOf<boolean>; label: string; hint?: string }) {
  const { settings, update } = useSettings()
  return (
    <Row label={label} hint={hint}>
      <Toggle label={label} checked={settings[name]} onChange={(v) => update({ [name]: v })} />
    </Row>
  )
}

function Choice<K extends keyof Settings>({ name, label, hint, options }: {
  name: K
  label: string
  hint?: string
  options: [Settings[K] & (string | number), string][]
}) {
  const { settings, update } = useSettings()
  const numeric = typeof settings[name] === 'number'
  return (
    <Row label={label} hint={hint}>
      <Select
        align="end"
        className="min-w-48"
        label={label}
        value={String(settings[name])}
        onChange={(v) => update({ [name]: numeric ? Number(v) : v } as Partial<Settings>)}
        options={options.map(([value, text]) => ({ value: String(value), label: text }))}
      />
    </Row>
  )
}

function Text({ name, label, hint, type = 'text' }: { name: KeysOf<string> | 'proxyPort'; label: string; hint?: string; type?: string }) {
  const { settings, update } = useSettings()
  return (
    <Row label={label} hint={hint}>
      <Input
        type={type}
        inputMode={name === 'proxyPort' ? 'numeric' : undefined}
        aria-label={label}
        defaultValue={String(settings[name])}
        onBlur={(e) => {
          const value = name === 'proxyPort' ? Number(e.target.value) : e.target.value
          if (value !== settings[name]) update({ [name]: value } as Partial<Settings>)
        }}
      />
    </Row>
  )
}

function Folder({ name, label, fallback }: { name: 'downloadDir' | 'savePagesDir' | 'periodicBackupDir'; label: string; fallback?: string }) {
  const { settings, update } = useSettings()
  const run = useAction()
  return (
    <Row label={label} hint={settings[name] || fallback}>
      <Button
        small
        icon="folder"
        onClick={() =>
          run(async () => {
            const dir = await call('app.pickDirectory')
            if (dir) update({ [name]: dir })
          })
        }
      >
        Choisir
      </Button>
    </Row>
  )
}

const ACCENTS = ['#6d5cf0', '#6366f1', '#d946ef', '#f43f5e', '#f97316', '#10b981', '#06b6d4', '#3b82f6']

function Appearance() {
  const { settings, update } = useSettings()
  return (
    <>
      <Card title="Thème">
        <Choice name="theme" label="Apparence" options={[['system', 'Comme le système'], ['light', 'Claire'], ['dark', 'Sombre']]} />
        <Switch name="amoled" label="Noir pur" hint="En thème sombre, pour les écrans OLED." />
        <Row label="Couleur d’accent">
          {ACCENTS.map((color) => (
            <button
              key={color}
              type="button"
              aria-label={`Accent ${color}`}
              onClick={() => update({ accent: color })}
              className={`size-7 rounded-full transition ${settings.accent === color ? 'ring-2 ring-ink ring-offset-2 ring-offset-surface' : 'hover:scale-110'}`}
              style={{ background: color }}
            />
          ))}
        </Row>
      </Card>
      <Card title="Listes et fiches">
        <Choice name="listMode" label="Présentation" options={VIEWS.map((v) => [v.value, v.label])} />
        <Choice name="chapterView" label="Chapitres d’une fiche" options={[['list', 'Liste'], ['grid', 'Couvertures']]} />
        <Switch name="showProgress" label="Progression sur les couvertures" />
        <Switch name="showBadges" label="Badges (favoris, nouveautés)" />
        <Switch name="collapseDescription" label="Replier les longues descriptions" />
        <Switch name="confirmExit" label="Confirmer avant de quitter" />
      </Card>
    </>
  )
}

function ReaderSection() {
  const { settings, update } = useSettings()
  const [help, setHelp] = useState(false)
  return (
    <>
      <Card title="Pages">
        <Choice name="readerMode" label="Mode par défaut" options={MODES.map((m) => [m.value, m.label])} />
        <Switch name="autoDetectWebtoon" label="Détecter les webtoons" />
        <Switch name="doublePage" label="Double page" />
        <Switch name="singleCover" label="Couverture seule en double page" hint="La première page reste seule, les suivantes vont par deux." />
        <Choice name="scaleMode" label="Ajustement" options={SCALES.map((s) => [s.value, s.label])} />
        <Switch name="pageAnimation" label="Animation de changement de page" />
        <Switch name="cropPages" label="Rogner les marges" />
        <Choice name="readerBackground" label="Fond" options={[['default', 'Du thème'], ['white', 'Blanc'], ['gray', 'Gris'], ['black', 'Noir']]} />
        <Choice name="preloadPages" label="Pages chargées à l’avance" options={[[0, 'Aucune'], [2, '2'], [4, '4'], [8, '8'], [15, '15']]} />
        <Choice name="webtoonZoom" label="Largeur en mode webtoon" options={[[35, '35 %'], [50, '50 %'], [65, '65 %'], [80, '80 %'], [100, '100 %']]} />
        <Switch name="webtoonGaps" label="Espaces en mode webtoon" />
      </Card>
      <Card title="Commandes">
        <Row label="Zones cliquables" hint="La page est découpée en neuf zones : choisissez l’action de chacune.">
          <TapGrid className="w-80" value={settings.tapGrid} onChange={(tapGrid) => update({ tapGrid })} />
        </Row>
        <Switch name="invertControls" label="Inverser les commandes" />
        <Switch name="zoomButtons" label="Boutons de zoom" />
        <Row label="Raccourcis clavier" hint="Aussi depuis le lecteur, avec la touche ?">
          <Button small icon="keyboard" onClick={() => setHelp(true)}>
            Afficher
          </Button>
        </Row>
        {help && <ShortcutsHelp onClose={() => setHelp(false)} />}
      </Card>
      <Card title="Écran">
        <Switch name="fullscreen" label="Lire en plein écran" />
        <Switch name="keepScreenOn" label="Empêcher la mise en veille" />
        <Switch name="pinReaderBar" label="Titre toujours visible" hint="Sinon la barre du haut revient dès qu’on remonte." />
        <Switch name="infoBar" label="Barre d’information" />
        <Switch name="infoBarTransparent" label="Barre d’information translucide" />
        <Switch name="chapterToast" label="Annoncer le chapitre" />
      </Card>
      <Card title="Écran à encre électronique">
        <Switch name="einkFlash" label="Flash au changement de page" />
        <Choice name="einkFlashMs" label="Durée du flash" options={[[50, '50 ms'], [100, '100 ms'], [200, '200 ms'], [400, '400 ms']]} />
        <Choice name="einkFlashEvery" label="Fréquence" options={[[1, 'Chaque page'], [3, 'Toutes les 3'], [5, 'Toutes les 5'], [10, 'Toutes les 10']]} />
        <Choice name="einkFlashColor" label="Couleur" options={[['black', 'Noir'], ['white', 'Blanc']]} />
      </Card>
    </>
  )
}

function SourcesSection() {
  return (
    <Card title="Sources">
      <Switch name="autoMirror" label="Changer de miroir automatiquement" hint="Essaie les autres domaines d’un site quand il ne répond plus." />
      <Switch name="hideBroken" label="Masquer les sources hors service" />
      <Switch name="disableNsfw" label="Désactiver le contenu adulte" />
      <Switch name="incognitoNsfw" label="Navigation privée pour le contenu adulte" hint="Ni historique ni notification." />
    </Card>
  )
}

function Discovery() {
  return (
    <>
      <Card title="Nouveaux chapitres">
        <Switch name="trackerEnabled" label="Vérifier automatiquement" hint="Tant que l’application est ouverte." />
        <Choice name="trackerHours" label="Fréquence" options={[[1, 'Toutes les heures'], [3, 'Toutes les 3 h'], [6, 'Toutes les 6 h'], [12, 'Toutes les 12 h'], [24, 'Chaque jour']]} />
        <Switch name="trackerHistory" label="Suivre aussi l’historique" hint="Les catégories suivies se choisissent dans Favoris." />
        <Switch name="trackerNotifications" label="Notifications" />
        <Switch name="trackerAutoDownload" label="Télécharger les nouveaux chapitres" />
      </Card>
      <Card title="Suggestions">
        <Switch name="suggestionsEnabled" label="Activer les suggestions" />
        <Switch name="suggestionsIncludeDisabled" label="Inclure les sources non activées" />
        <Text name="suggestionsExclude" label="Genres exclus" hint="Séparés par des virgules." />
      </Card>
    </>
  )
}

function Downloads() {
  const { settings, update } = useSettings()
  const run = useAction()
  return (
    <>
      <Card title="Téléchargements">
        <Folder name="downloadDir" label="Dossier de téléchargement" />
        <Choice name="downloadFormat" label="Format" options={[['cbz', 'Archive CBZ'], ['folder', 'Dossier d’images']]} />
        <Switch name="deleteReadDownloads" label="Supprimer les chapitres lus" />
      </Card>
      <Card title="Enregistrement des pages">
        <Switch name="askSaveDir" label="Demander l’emplacement à chaque fois" />
        <Folder name="savePagesDir" label="Dossier par défaut" fallback="Dossier Images" />
      </Card>
      <Card title="Dossiers de bibliothèque locale">
        {settings.localDirs.map((dir) => (
          <Row key={dir} label={dir.split(/[/\\]/).pop() || dir} hint={dir}>
            <Button small variant="danger" onClick={() => update({ localDirs: settings.localDirs.filter((d) => d !== dir) })}>
              Retirer
            </Button>
          </Row>
        ))}
        <Row label="Ajouter un dossier" hint="Chaque archive ou sous-dossier devient un manga.">
          <Button
            small
            icon="plus"
            onClick={() =>
              run(async () => {
                const dir = await call('app.pickDirectory')
                if (dir && !settings.localDirs.includes(dir)) update({ localDirs: [...settings.localDirs, dir] })
              })
            }
          >
            Ajouter
          </Button>
        </Row>
      </Card>
    </>
  )
}

function Backups() {
  const { settings, reload } = useSettings()
  const run = useAction()
  const toast = useToast()
  return (
    <>
      <Card title="Sauvegarde et restauration">
        <Row label="Importer une sauvegarde" hint="Compatible avec les sauvegardes de l’application Android : favoris, catégories, historique, signets et sources.">
          <Button
            variant="primary"
            onClick={() =>
              run(async () => {
                const r = await call('backup.import')
                if (!r) return
                reload()
                toast(
                  `Importé : ${r.favourites} favoris, ${r.history} lectures, ${r.categories} catégories, ${r.bookmarks} signets` +
                    (r.settings ? ', réglages' : '') +
                    (r.errors.length ? ` · ${r.errors.length} erreur(s) : ${r.errors[0]}` : ''),
                )
              })
            }
          >
            Importer
          </Button>
        </Row>
        <Row label="Créer une sauvegarde">
          <Button
            onClick={() =>
              run(async () => {
                const file = await call('backup.export')
                if (file) toast(`Sauvegarde créée : ${file}`)
              })
            }
          >
            Exporter
          </Button>
        </Row>
      </Card>
      <Card title="Sauvegardes périodiques">
        <Switch name="periodicBackup" label="Activer" hint={settings.lastBackupAt ? `Dernière : ${formatDate(settings.lastBackupAt)}` : 'Choisissez aussi un dossier.'} />
        <Folder name="periodicBackupDir" label="Dossier" fallback="Aucun dossier choisi" />
        <Choice name="periodicBackupDays" label="Fréquence" options={[[1, 'Chaque jour'], [3, 'Tous les 3 jours'], [7, 'Chaque semaine'], [30, 'Chaque mois']]} />
        <Choice name="periodicBackupKeep" label="Conserver" options={[[3, '3 sauvegardes'], [10, '10 sauvegardes'], [30, '30 sauvegardes'], [0, 'Toutes']]} />
      </Card>
    </>
  )
}

function Network() {
  const { settings } = useSettings()
  return (
    <>
      <Card title="Proxy">
        <Choice name="proxyType" label="Type" options={[['none', 'Aucun'], ['http', 'HTTP'], ['socks', 'SOCKS']]} />
        {settings.proxyType !== 'none' && (
          <>
            <Text name="proxyAddress" label="Adresse" />
            <Text name="proxyPort" label="Port" />
            <Text name="proxyUsername" label="Identifiant (facultatif)" />
            <Text name="proxyPassword" label="Mot de passe" type="password" />
          </>
        )}
      </Card>
      <Card title="Connexion">
        <Choice name="doh" label="DNS over HTTPS" options={[['none', 'Désactivé'], ['google', 'Google'], ['cloudflare', 'Cloudflare'], ['adguard', 'AdGuard']]} />
        <Switch name="ignoreSslErrors" label="Ignorer les erreurs SSL" hint="Dangereux : vos connexions peuvent être interceptées." />
      </Card>
    </>
  )
}

function Privacy() {
  const run = useAction()
  const toast = useToast()
  const info = useQuery(() => call('app.info'), [])
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')

  const confirm = useConfirm()
  const clear = async (target: ClearTarget, question?: string) => {
    if (question && !(await confirm({ title: question, confirm: 'Effacer', danger: true }))) return
    run(async () => {
      await call('data.clear', target)
      info.reload()
    }, 'Effacé')
  }
  const item = (label: string, target: ClearTarget, hint?: string, question?: string) => (
    <Row label={label} hint={hint}>
      <Button small variant="danger" onClick={() => clear(target, question)}>
        Effacer
      </Button>
    </Row>
  )

  return (
    <>
      <Card title="Protection">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            run(async () => {
              if (!(await call('app.setPassword', current, next))) return toast('Mot de passe actuel incorrect')
              toast(next ? 'Mot de passe enregistré' : 'Protection retirée')
              setCurrent('')
              setNext('')
              info.reload()
            })
          }}
        >
          <Row label="Mot de passe à l’ouverture" hint="Laissez le nouveau vide pour retirer la protection. Les données ne sont pas chiffrées.">
            {info.data?.hasPassword && <Input type="password" placeholder="Actuel" value={current} onChange={(e) => setCurrent(e.target.value)} />}
            <Input type="password" placeholder="Nouveau" value={next} onChange={(e) => setNext(e.target.value)} />
            <Button type="submit">Valider</Button>
          </Row>
        </form>
        {info.data && info.data.platform !== 'linux' && <Switch name="contentProtection" label="Bloquer les captures d’écran" />}
        <Switch name="statsEnabled" label="Statistiques de lecture" />
      </Card>
      <Card title="Effacer des données">
        {item('Historique de recherche', 'searchHistory')}
        {item('Fil des nouveautés', 'updates')}
        {item('Cache des couvertures', 'covers', info.data && formatBytes(info.data.cacheBytes.covers))}
        {item('Cache des pages', 'pages', info.data && formatBytes(info.data.cacheBytes.pages))}
        {item('Cookies', 'cookies', 'Vous serez déconnecté des sources.')}
        {item('Données du navigateur intégré', 'browser')}
        {item('Historique de lecture', 'history', undefined, 'Effacer tout l’historique de lecture ?')}
        {item('Fiches inutilisées', 'database', 'Garde favoris, historique, signets et fichiers.')}
      </Card>
    </>
  )
}

function About() {
  const run = useAction()
  const info = useQuery(() => call('app.info'), [])
  if (!info.data) return <Spinner />
  return (
    <Card title="À propos">
      <Row label="Kotatsu Desktop" hint={`Version ${info.data.version} · Sources ${info.data.parsersRevision || 'non démarrées'}`}>
        <span />
      </Row>
      {(
        [
          ['data', 'Configuration et bibliothèque', info.data.dataDir],
          ['backups', 'Sauvegardes', info.data.backupDir],
          ['cache', 'Cache des images', info.data.cacheDir],
        ] as const
      ).map(([which, title, dir]) => (
        <Row key={which} label={title} hint={dir}>
          <Button small icon="folder" onClick={() => run(() => call('app.openFolder', which))}>
            Ouvrir
          </Button>
        </Row>
      ))}
      <Row label="Logiciel libre (GPL-3.0)" hint="Inspiré de Kotatsu-Redo. L’application n’héberge aucun contenu.">
        <Button small icon="external" onClick={() => run(() => call('app.openExternal', 'https://github.com/Kotatsu-Redo/Kotatsu-Redo'))}>
          Projet d’origine
        </Button>
      </Row>
    </Card>
  )
}

function Tracking() {
  const accounts = useQuery(() => call('tracking.accounts'), [])
  if (!accounts.data) return <Spinner />
  return (
    <>
      <p className="mb-5 px-1 text-muted">
        Reliez vos mangas à AniList ou MyAnimeList : chaque chapitre terminé est reporté sur votre compte. Chaque service demande que vous créiez
        gratuitement votre propre identifiant, une seule fois.
      </p>
      {accounts.data.map((account) => (
        <AccountCard key={account.service} account={account} reload={accounts.reload} />
      ))}
    </>
  )
}

const SECTIONS = {
  appearance: ['Apparence', 'palette', Appearance],
  reader: ['Lecteur', 'book', ReaderSection],
  tracking: ['Suivi', 'sync', Tracking],
  sources: ['Sources', 'compass', SourcesSection],
  discovery: ['Nouveautés', 'bell', Discovery],
  downloads: ['Stockage', 'folder', Downloads],
  backups: ['Sauvegardes', 'download', Backups],
  network: ['Réseau', 'link', Network],
  privacy: ['Confidentialité', 'lock', Privacy],
  about: ['À propos', 'info', About],
} as const satisfies Record<string, readonly [string, IconName, () => ReactNode]>

type SectionKey = keyof typeof SECTIONS

export default function SettingsPage() {
  const wanted = useSearchParams().get('section')
  const [section, setSection] = useState<SectionKey>(wanted && wanted in SECTIONS ? (wanted as SectionKey) : 'appearance')
  const Section = SECTIONS[section][2]
  const keys = Object.keys(SECTIONS) as SectionKey[]
  return (
    <Page title="Réglages">
      <div className="mx-auto flex max-w-5xl flex-col gap-8 md:flex-row">
        {/* Sur une fenêtre étroite, la liste des rubriques devient une liste déroulante */}
        <Select
          className="w-full md:hidden"
          label="Rubrique"
          value={section}
          onChange={setSection}
          options={keys.map((key) => ({ value: key, label: SECTIONS[key][0], icon: SECTIONS[key][1] }))}
        />
        <nav className="sticky top-6 hidden w-52 shrink-0 flex-col gap-0.5 self-start md:flex">
          {keys.map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setSection(key)}
              className={`flex h-10 items-center gap-3 rounded-xl px-3 text-left font-semibold transition ${
                section === key ? 'bg-accent/10 text-accent' : 'text-muted hover:bg-soft hover:text-ink'
              }`}
            >
              <Icon name={SECTIONS[key][1]} size={17} />
              {SECTIONS[key][0]}
            </button>
          ))}
        </nav>
        <div key={section} className="animate-rise min-w-0 flex-1">
          <Section />
        </div>
      </div>
    </Page>
  )
}
