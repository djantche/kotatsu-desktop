// Contrat entre le processus principal d'Electron et l'interface.
// Les identifiants 64 bits des parsers sont des chaînes : un number JavaScript les arrondirait.

import type { ChapterNames } from './chapters.ts'
import type { Language, Locale } from './i18n.ts'

export interface Tag {
  title: string
  key: string
}

export interface Chapter {
  id: string
  title: string | null
  number: number
  volume: number
  url: string
  scanlator: string | null
  uploadDate: number
  branch: string | null
}

export interface Manga {
  id: string
  title: string
  altTitles: string[]
  url: string
  publicUrl: string
  /** 0..1, ou -1 si inconnue */
  rating: number
  contentRating: 'SAFE' | 'SUGGESTIVE' | 'ADULT' | null
  coverUrl: string | null
  largeCoverUrl: string | null
  tags: Tag[]
  state: string | null
  authors: string[]
  description: string | null
  source: string
  chapters?: Chapter[]
}

/** Un manga tel qu'affiché dans une liste, avec l'état de la bibliothèque. */
export interface MangaItem extends Manga {
  /** 0..1, ou -1 si jamais lu */
  percent: number
  favourite: boolean
  newChapters: number
  chapterCount: number
  downloadedCount: number
  /** Titre d'origine, quand le manga a été renommé */
  originalTitle?: string
  /** Manga local dont les fichiers ont disparu */
  missing?: boolean
}

export interface Source {
  name: string
  title: string
  locale: string
  contentType: string
  isBroken: boolean
  pinned: boolean
  enabled: boolean
  usedAt: number
}

export interface ConfigItem {
  key: string
  type: 'domain' | 'string' | 'boolean' | 'select'
  value: string | boolean
  options?: string[] | { value: string; label: string }[]
}

export interface SourceInfo {
  sortOrders: string[]
  capabilities: {
    multipleTags: boolean
    tagsExclusion: boolean
    search: boolean
    searchWithFilters: boolean
    year: boolean
    yearRange: boolean
    originalLocale: boolean
    author: boolean
  }
  domain: string
  authUrl: string | null
  config: ConfigItem[]
}

export interface FilterOptions {
  tags: Tag[]
  states: string[]
  contentRating: string[]
  types: string[]
  demographics: string[]
  locales: string[]
}

export interface MangaFilter {
  query?: string
  tags?: Tag[]
  tagsExclude?: Tag[]
  states?: string[]
  contentRating?: string[]
  types?: string[]
  demographics?: string[]
  locale?: string
  originalLocale?: string
  year?: number
  author?: string
}

export interface AuthState {
  supported: boolean
  authorized?: boolean
  username?: string | null
  authUrl?: string
}

export interface History {
  mangaId: string
  chapterId: string
  page: number
  scroll: number
  percent: number
  chapters: number
  createdAt: number
  updatedAt: number
}

export interface HistoryItem {
  manga: MangaItem
  history: History
}

export interface Category {
  id: number
  title: string
  sortKey: number
  createdAt: number
  track: boolean
  count: number
}

export interface Bookmark {
  mangaId: string
  chapterId: string
  pageId: string
  page: number
  scroll: number
  imageUrl: string
  createdAt: number
  percent: number
}

export interface BookmarkGroup {
  manga: MangaItem
  bookmarks: (Bookmark & { src: string })[]
}

export interface MangaPrefs {
  readerMode?: ReaderMode
  branch?: string | null
  colorFilter?: ColorFilter | null
}

export interface Details {
  manga: Manga
  history: History | null
  categories: number[]
  bookmarks: (Bookmark & { src: string })[]
  downloaded: string[]
  newChapters: number
  prefs: MangaPrefs
  readingMs: number
  /** Les données viennent du cache et gagneraient à être rafraîchies auprès de la source. */
  stale: boolean
  /** L'utilisateur a corrigé la fiche ou choisi sa couverture */
  edited: boolean
}

export interface ReaderPage {
  id: string
  url: string
  src: string
}

export type DownloadStatus = 'queued' | 'running' | 'paused' | 'done' | 'error'

/** Ce que fait le téléchargement en cours : demander la liste des pages, les recevoir, ranger l'archive ou réessayer. */
export type DownloadPhase = 'listing' | 'images' | 'packing' | 'retrying'

export interface DownloadJob {
  id: number
  mangaId: string
  title: string
  cover: string | null
  source: string
  total: number
  done: number
  /** Progression du chapitre en cours, 0..1 */
  current: number
  status: DownloadStatus
  error: string | null
  /** Les chapitres du lot, dans l'ordre de téléchargement */
  chapterIds: string[]
  /** Le reste n'est renseigné que pour le lot en cours */
  chapterId: string | null
  chapterTitle: string | null
  phase: DownloadPhase | null
  pagesDone: number
  pagesTotal: number
  /** Octets reçus depuis le début du lot */
  bytes: number
  /** Octets par seconde, sur les dernières secondes */
  speed: number
  /** Secondes restantes estimées pour tout le lot, null tant que l'on n'en sait pas assez */
  eta: number | null
  /** Pourquoi on réessaie, pendant la phase « retrying » */
  retry: string | null
}

/** Ce que les fichiers sur le disque disent d'un chapitre. */
export interface ChapterInfo {
  /** Première page, en URL kimg */
  cover: string | null
  pages: number
  bytes: number
}

/** Première page d'un chapitre en ligne, et son nombre de pages. */
export interface ChapterPreview {
  src: string
  pages: number
}

/** Ce que l'utilisateur a corrigé sur une fiche ; une actualisation de la source ne l'efface pas. */
export interface MangaEdit {
  description?: string | null
  authors?: string[]
  tags?: string[]
  state?: string | null
  altTitles?: string[]
}

export type MetadataField = 'cover' | 'description' | 'authors' | 'tags' | 'state' | 'altTitles'

/** Une fiche trouvée ailleurs (AniList, ou la même série sur une source) dont on peut reprendre les informations. */
export interface MetadataResult {
  origin: 'anilist' | 'source'
  /** Identifiant AniList, ou du manga sur la source */
  id: string
  title: string
  altTitles: string[]
  /** Couverture à afficher (URL kimg) */
  cover: string | null
  description: string | null
  authors: string[]
  tags: string[]
  state: string | null
  year: number | null
  volumes: number
  chapters: number
  /** Nom de la source, pour une fiche de source */
  source: string | null
}

export interface DownloadedManga {
  manga: MangaItem
  chapters: number
  bytes: number
}

export interface UpdateItem {
  manga: MangaItem
  chapters: string[]
  createdAt: number
}

export interface StatsEntry {
  manga: MangaItem
  ms: number
  pages: number
}

/** Le style d'une lecture, déduit du type de la source */
export type StatsStyle = 'manga' | 'webtoon' | 'comics' | 'other' | 'local'

export interface Stats {
  totalMs: number
  totalPages: number
  /** Séries lues sur la période */
  series: number
  activeDays: number
  /** Jours de la période, y compris ceux sans lecture, du plus ancien au plus récent */
  days: { day: string; ms: number }[]
  /** Lundi à dimanche */
  weekdays: number[]
  best: { day: string; ms: number } | null
  /** Jours consécutifs de lecture, sur tout l'historique */
  streak: { current: number; longest: number }
  styles: { style: StatsStyle; ms: number; pages: number; series: number }[]
  genres: { key: string; title: string; ms: number; series: number }[]
  manga: StatsEntry[]
}

export type ReaderMode = 'standard' | 'reversed' | 'vertical' | 'webtoon'
export type ScaleMode = 'fit-center' | 'fit-width' | 'fit-height' | 'original'
export type TapAction = 'prev' | 'next' | 'menu' | 'none'
export type ListMode = 'grid' | 'covers' | 'detailed' | 'list'

export interface ColorFilter {
  brightness: number
  contrast: number
  inverted: boolean
  grayscale: boolean
  book: boolean
}

export interface Settings {
  /** Langue de l'interface ; « system » suit celle du PC, l'anglais en repli */
  language: Language
  /** Télécharge les nouvelles versions en arrière-plan ; elles s'installent à la fermeture */
  autoUpdate: boolean
  theme: 'system' | 'light' | 'dark'
  amoled: boolean
  accent: string
  listMode: ListMode
  /** Chapitres d'une fiche : en liste, ou en grille avec leur première page */
  chapterView: 'list' | 'grid'
  /** Noms des chapitres tels quels, ou simplifiés en « Tome 16 », « Chapitre 12 » */
  chapterNames: ChapterNames
  /** La simplification des noms a déjà été proposée */
  chapterNamesAsked: boolean
  /** En grille, la première page des chapitres en ligne est demandée à la source */
  onlineChapterCovers: boolean
  /** La barre du haut du lecteur ne se masque jamais */
  pinReaderBar: boolean
  gridSize: number
  showProgress: boolean
  showBadges: boolean
  collapseDescription: boolean
  confirmExit: boolean

  sourceLanguages: string[]
  hideBroken: boolean
  disableNsfw: boolean
  incognitoNsfw: boolean
  autoMirror: boolean

  readerMode: ReaderMode
  doublePage: boolean
  /** En double page, une page plus large que haute reste seule */
  wideAlone: boolean
  /** En double page, la première page reste seule (couverture) */
  singleCover: boolean
  /** Diamètre de la loupe en pixels, et son grossissement */
  loupeSize: number
  loupeZoom: number
  autoDetectWebtoon: boolean
  scaleMode: ScaleMode
  pageAnimation: boolean
  cropPages: boolean
  readerBackground: 'default' | 'white' | 'black' | 'gray'
  pageNumbers: boolean
  webtoonZoom: number
  webtoonGaps: boolean
  /** 9 zones, de gauche à droite puis de haut en bas */
  tapGrid: TapAction[]
  invertControls: boolean
  zoomButtons: boolean
  fullscreen: boolean
  keepScreenOn: boolean
  infoBar: boolean
  infoBarTransparent: boolean
  chapterToast: boolean
  preloadPages: number
  colorFilter: ColorFilter
  einkFlash: boolean
  einkFlashMs: number
  einkFlashEvery: number
  einkFlashColor: 'white' | 'black'

  downloadDir: string
  downloadFormat: 'cbz' | 'folder'
  deleteReadDownloads: boolean
  savePagesDir: string
  askSaveDir: boolean
  localDirs: string[]

  trackerEnabled: boolean
  trackerHours: number
  /** null : tous les favoris suivis par leur catégorie */
  trackerHistory: boolean
  trackerNotifications: boolean
  trackerAutoDownload: boolean

  suggestionsEnabled: boolean
  suggestionsIncludeDisabled: boolean
  suggestionsExclude: string

  proxyType: 'none' | 'http' | 'socks'
  proxyAddress: string
  proxyPort: number
  proxyUsername: string
  proxyPassword: string
  doh: 'none' | 'google' | 'cloudflare' | 'adguard'
  ignoreSslErrors: boolean

  periodicBackup: boolean
  periodicBackupDir: string
  periodicBackupDays: number
  periodicBackupKeep: number
  lastBackupAt: number

  statsEnabled: boolean
  contentProtection: boolean
}

export const DEFAULT_SETTINGS: Settings = {
  language: 'system',
  autoUpdate: true,
  theme: 'system',
  amoled: false,
  accent: '#6d5cf0',
  listMode: 'grid',
  chapterView: 'list',
  chapterNames: 'original',
  chapterNamesAsked: false,
  onlineChapterCovers: true,
  pinReaderBar: false,
  gridSize: 160,
  showProgress: true,
  showBadges: true,
  collapseDescription: true,
  confirmExit: false,

  sourceLanguages: [],
  hideBroken: true,
  disableNsfw: false,
  incognitoNsfw: false,
  autoMirror: true,

  readerMode: 'standard',
  doublePage: false,
  wideAlone: true,
  singleCover: true,
  loupeSize: 480,
  loupeZoom: 2.5,
  autoDetectWebtoon: true,
  scaleMode: 'fit-center',
  pageAnimation: true,
  cropPages: false,
  readerBackground: 'default',
  pageNumbers: false,
  webtoonZoom: 50,
  webtoonGaps: false,
  tapGrid: ['prev', 'prev', 'next', 'prev', 'menu', 'next', 'prev', 'next', 'next'],
  invertControls: false,
  zoomButtons: true,
  fullscreen: false,
  keepScreenOn: true,
  infoBar: true,
  infoBarTransparent: true,
  chapterToast: true,
  preloadPages: 4,
  colorFilter: { brightness: 0, contrast: 0, inverted: false, grayscale: false, book: false },
  einkFlash: false,
  einkFlashMs: 100,
  einkFlashEvery: 1,
  einkFlashColor: 'black',

  downloadDir: '',
  downloadFormat: 'cbz',
  deleteReadDownloads: false,
  savePagesDir: '',
  askSaveDir: true,
  localDirs: [],

  trackerEnabled: true,
  trackerHours: 6,
  trackerHistory: false,
  trackerNotifications: true,
  trackerAutoDownload: false,

  suggestionsEnabled: false,
  suggestionsIncludeDisabled: false,
  suggestionsExclude: '',

  proxyType: 'none',
  proxyAddress: '',
  proxyPort: 8080,
  proxyUsername: '',
  proxyPassword: '',
  doh: 'none',
  ignoreSslErrors: false,

  periodicBackup: false,
  periodicBackupDir: '',
  periodicBackupDays: 7,
  periodicBackupKeep: 10,
  lastBackupAt: 0,

  statsEnabled: true,
  contentProtection: false,
}

export interface AppError {
  type:
    | 'cloudflare'
    | 'blocked'
    | 'browser'
    | 'auth'
    | 'rate_limit'
    | 'not_found'
    | 'unavailable'
    | 'network'
    | 'error'
  message: string
  url?: string
  source?: string | null
  userAgent?: string | null
}

export type ClearTarget = 'searchHistory' | 'updates' | 'covers' | 'pages' | 'cookies' | 'browser' | 'history' | 'database'

export interface AppInfo {
  version: string
  parsersRevision: string
  dataDir: string
  cacheDir: string
  backupDir: string
  cacheBytes: { covers: number; pages: number }
  hasPassword: boolean
  platform: string
}

export interface ImportCandidate {
  path: string
  title: string
  /** `kotatsu` : téléchargement de l'application Android, rattaché à sa source */
  kind: 'kotatsu' | 'series' | 'volume'
  chapters: number
  bytes: number
  /** Déjà présent dans la bibliothèque */
  already: boolean
}

export interface ImportSkipped {
  path: string
  reason: string
}

export interface ImportChoice {
  path: string
  title: string
  /** Un manga par fichier plutôt qu'une série */
  split: boolean
}

/** Une étape de la vérification de la bibliothèque, au démarrage. */
export interface SyncStep {
  done: number
  total: number
  title: string
  mangaId: string | null
  status: 'ok' | 'added' | 'updated' | 'missing'
}

export interface SyncSummary {
  checked: number
  changed: number
  /** Chapitres dont le fichier a disparu */
  removed: number
  missing: { id: string; title: string; path: string }[]
  ms: number
}

export type TrackerService = 'anilist' | 'mal'
export type TrackerStatus = 'reading' | 'planned' | 'completed' | 'paused' | 'dropped' | 'rereading'

export interface TrackerUser {
  name: string
  avatar: string | null
}

export interface TrackerAccount {
  service: TrackerService
  /** L'application a son propre identifiant : il ne reste qu'à se connecter */
  builtIn: boolean
  clientId: string
  /** null : non connecté */
  user: TrackerUser | null
  redirectUri: string
}

export interface TrackerResult {
  id: string
  title: string
  cover: string | null
  url: string
  /** 0 si le total n'est pas connu */
  chapters: number
  volumes: number
  year: number | null
}

export interface TrackerEntry {
  status: TrackerStatus | null
  /** 0 à 10, 0 = pas de note */
  score: number
  progress: number
  volumes: number
}

/** Un manga de la bibliothèque relié à une fiche d'un service de suivi. */
export interface TrackerLink extends Omit<TrackerResult, 'volumes'>, TrackerEntry {
  service: TrackerService
  /** Nombre de volumes de l'œuvre ; `volumes` est le nombre lu */
  totalVolumes: number
  error: string | null
}

export interface ImportSummary {
  history: number
  favourites: number
  categories: number
  bookmarks: number
  stats: number
  settings: boolean
  errors: string[]
}

export interface Api {
  'sources.list'(): Source[]
  'sources.update'(names: string[], patch: { pinned?: boolean; enabled?: boolean }): void
  'source.info'(name: string): SourceInfo
  'source.filters'(name: string): FilterOptions
  'source.list'(name: string, offset: number, order: string | null, filter: MangaFilter): MangaItem[]
  'source.setConfig'(name: string, key: string, value: string | boolean): void
  'source.auth'(name: string): AuthState
  'source.login'(name: string): AuthState
  'source.clearCookies'(name: string): void

  'manga.get'(id: string): MangaItem | null
  'manga.details'(id: string, refresh?: boolean): Details
  'manga.related'(id: string): MangaItem[]
  /** La même série sur une autre source ; [query] remplace le titre enregistré */
  'manga.alternatives'(id: string, source: string, query?: string): MangaItem[]
  'manga.migrate'(fromId: string, toId: string): void
  /** La même série sur une source, où chercher la suite d'un manga importé ; null s'il n'est lié à rien */
  'manga.sequel'(mangaId: string): MangaItem | null
  'manga.setSequel'(mangaId: string, sourceMangaId: string | null): void
  'manga.resolveLink'(url: string): MangaItem | null
  'manga.setPrefs'(id: string, prefs: MangaPrefs): void

  'reader.pages'(mangaId: string, chapterId: string): ReaderPage[]
  'reader.savePage'(src: string, name: string): string | null
  'reader.progress'(progress: Omit<History, 'createdAt' | 'updatedAt'>, incognito: boolean, finished?: boolean): void
  'reader.time'(mangaId: string, ms: number, pages: number): void

  'history.list'(): HistoryItem[]
  'history.remove'(mangaIds: string[]): void
  'history.markRead'(mangaId: string): void

  'categories.list'(): Category[]
  'categories.create'(title: string): number
  'categories.update'(id: number, patch: { title?: string; track?: boolean }): void
  'categories.remove'(id: number): void
  'categories.move'(id: number, delta: number): void
  'favourites.list'(categoryId: number | null): MangaItem[]
  'favourites.set'(mangaId: string, categoryIds: number[]): void

  'bookmarks.list'(): BookmarkGroup[]
  'bookmarks.toggle'(bookmark: Omit<Bookmark, 'createdAt'>): boolean

  'downloads.jobs'(): DownloadJob[]
  'downloads.library'(): DownloadedManga[]
  'downloads.add'(mangaId: string, chapterIds: string[]): void
  'downloads.pause'(jobId: number): void
  'downloads.resume'(jobId: number): void
  'downloads.cancel'(jobId: number): void

  'library.sync'(): SyncSummary
  'local.list'(): MangaItem[]
  'local.import'(): number
  'local.scan'(): { root: string; candidates: ImportCandidate[]; skipped: ImportSkipped[] } | null
  'local.add'(choices: ImportChoice[], categoryId: number | null): number

  'library.files'(mangaId: string, chapterIds: string[] | null): { paths: string[]; bytes: number }
  /** Titre montré dans l'application seulement ; null revient à l'original */
  'library.rename'(mangaId: string, title: string | null): void
  /** Première page, pages et taille de chaque chapitre présent sur le disque */
  'library.chapterInfo'(mangaId: string): Record<string, ChapterInfo>
  /** Première page d'un chapitre en ligne ; null si la source n'en donne pas */
  'chapter.preview'(mangaId: string, chapterId: string, refresh?: boolean): ChapterPreview | null
  /** Corrige la fiche ; un champ à null revient à ce que dit la source */
  'manga.edit'(mangaId: string, patch: { [K in keyof MangaEdit]: MangaEdit[K] | null }): void
  /** Choisit une image du disque comme couverture */
  'manga.pickCover'(mangaId: string): boolean
  /** Oublie toutes les corrections et la couverture choisie */
  'manga.resetInfo'(mangaId: string): void
  'metadata.search'(query: string): MetadataResult[]
  'metadata.apply'(mangaId: string, result: MetadataResult, fields: MetadataField[]): void
  'library.remove'(mangaId: string, chapterIds: string[] | null, deleteFiles: boolean): { failed: string[] }

  'tracking.accounts'(): TrackerAccount[]
  'tracking.login'(service: TrackerService, clientId: string): TrackerAccount
  'tracking.logout'(service: TrackerService): void
  'tracking.search'(service: TrackerService, query: string): TrackerResult[]
  'tracking.links'(mangaId: string): TrackerLink[]
  'tracking.link'(mangaId: string, service: TrackerService, remoteId: string): TrackerLink
  'tracking.update'(mangaId: string, service: TrackerService, patch: Partial<TrackerEntry>): TrackerLink
  'tracking.unlink'(mangaId: string, service: TrackerService): void

  'updates.list'(): UpdateItem[]
  'updates.check'(): number
  'updates.clear'(): void

  'suggestions.list'(): MangaItem[]
  'suggestions.refresh'(): number

  'stats.get'(days: number, style: StatsStyle | null, genre: string | null): Stats
  'stats.clear'(): void

  'search.history'(): string[]
  'search.remember'(query: string): void

  'backup.export'(): string | null
  'backup.import'(): ImportSummary | null

  'settings.get'(): Settings
  'settings.set'(patch: Partial<Settings>): Settings

  'data.clear'(target: ClearTarget): void

  'app.info'(): AppInfo
  'app.openExternal'(url: string): void
  'app.openFolder'(which: 'data' | 'cache' | 'backups'): void
  'app.copy'(text: string): void
  'app.pickDirectory'(): string | null
  'app.fullscreen'(value: boolean): void
  'app.keepAwake'(value: boolean): void
  'app.setPassword'(current: string, next: string): boolean
  'app.unlock'(password: string): boolean
  'app.locked'(): boolean
  'app.locale'(): Locale
  'update.state'(): UpdateState
  'update.check'(): UpdateState
  'update.download'(): void
  'update.install'(): void
  'browser.resolve'(error: AppError): boolean
  'browser.open'(url: string): void
}

export type ApiMethod = keyof Api

export type ApiResponse<T> = { ok: true; value: T } | { ok: false; error: AppError }

export interface UpdateState {
  status: 'unsupported' | 'idle' | 'checking' | 'none' | 'available' | 'downloading' | 'ready' | 'error'
  version?: string
  percent?: number
  error?: string
}

export type AppEvent = 'update' | 'downloads' | 'library' | 'updates' | 'fullscreen' | 'progress' | 'navigate' | 'sync'
