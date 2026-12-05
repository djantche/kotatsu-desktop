import type { Chapter, Manga } from '../../shared/types'

export const coverSrc = (manga: Pick<Manga, 'coverUrl' | 'source'>, url = manga.coverUrl): string | null => {
  if (!url) return null
  if (url.startsWith('kimg:')) return url
  return `kimg://cover/?s=${encodeURIComponent(manga.source)}&u=${encodeURIComponent(url)}`
}

/** Miniature réduite par l'application, nette à la taille affichée (écrans haute densité compris). */
export const thumbSrc = (src: string, cssWidth: number): string => {
  const wanted = Math.ceil(cssWidth * (typeof window === 'undefined' ? 2 : Math.max(1, window.devicePixelRatio)))
  // Mêmes paliers que le processus principal : une taille de fenêtre voisine réutilise la même miniature
  const width = [160, 240, 320, 480, 640, 800].find((w) => w >= wanted) ?? 800
  return `kimg://thumb/?w=${width}&u=${encodeURIComponent(src)}`
}

export const faviconSrc = (source: string) => `kimg://favicon/?s=${encodeURIComponent(source)}`

export const mangaHref = (id: string) => `/manga/?id=${encodeURIComponent(id)}`

export const readerHref = (mangaId: string, chapterId: string, page = 0, incognito = false) =>
  `/reader/?manga=${encodeURIComponent(mangaId)}&chapter=${encodeURIComponent(chapterId)}&page=${page}${incognito ? '&incognito=1' : ''}`

export const sourceHref = (name: string, extra = '') => `/source/?name=${encodeURIComponent(name)}${extra}`

export function chapterTitle(chapter: Chapter): string {
  if (chapter.title) return chapter.title
  const parts = []
  if (chapter.volume > 0) parts.push(`Vol. ${chapter.volume}`)
  parts.push(chapter.number > 0 ? `Chapitre ${Number(chapter.number.toFixed(2))}` : 'Chapitre')
  return parts.join(' · ')
}

const dateFormat = new Intl.DateTimeFormat('fr', { day: 'numeric', month: 'short', year: 'numeric' })
const relative = new Intl.RelativeTimeFormat('fr', { numeric: 'auto' })

const startOfDay = (time: number) => new Date(time).setHours(0, 0, 0, 0)

export function formatDate(time: number): string {
  if (!time) return ''
  const days = Math.round((startOfDay(time) - startOfDay(Date.now())) / 86_400_000)
  return days <= 0 && days > -7 ? relative.format(days, 'day') : dateFormat.format(time)
}

export function formatDuration(ms: number): string {
  const minutes = Math.round(ms / 60_000)
  if (minutes < 1) return 'moins d’une minute'
  if (minutes < 60) return `${minutes} min`
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} Mo`
  return `${(bytes / 1024 ** 3).toFixed(2)} Go`
}

/** Texte brut d'une description HTML : rien venant d'un site n'est injecté dans la page. */
export function plainText(html: string): string {
  const marked = html.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li)>/gi, '\n')
  const text = new DOMParser().parseFromString(marked, 'text/html').body.textContent ?? ''
  return text.replace(/\n{3,}/g, '\n\n').trim()
}

const languageNames = new Intl.DisplayNames(['fr'], { type: 'language' })

export function languageName(code: string): string {
  if (!code) return 'Multilingue'
  try {
    const name = languageNames.of(code) ?? code
    return name.charAt(0).toUpperCase() + name.slice(1)
  } catch {
    return code
  }
}

export const LABELS: Record<string, string> = {
  UPDATED: 'Mis à jour',
  UPDATED_ASC: 'Mis à jour (anciens)',
  POPULARITY: 'Popularité',
  POPULARITY_ASC: 'Moins populaires',
  RATING: 'Mieux notés',
  RATING_ASC: 'Moins bien notés',
  NEWEST: 'Plus récents',
  NEWEST_ASC: 'Plus anciens',
  ALPHABETICAL: 'A → Z',
  ALPHABETICAL_DESC: 'Z → A',
  ADDED: 'Ajoutés récemment',
  ADDED_ASC: 'Ajoutés il y a longtemps',
  RELEVANCE: 'Pertinence',
  POPULARITY_HOUR: 'Populaires (heure)',
  POPULARITY_TODAY: 'Populaires (jour)',
  POPULARITY_WEEK: 'Populaires (semaine)',
  POPULARITY_MONTH: 'Populaires (mois)',
  POPULARITY_YEAR: 'Populaires (année)',
  ONGOING: 'En cours',
  FINISHED: 'Terminé',
  ABANDONED: 'Abandonné',
  PAUSED: 'En pause',
  UPCOMING: 'À venir',
  RESTRICTED: 'Restreint',
  SAFE: 'Tout public',
  SUGGESTIVE: 'Suggestif',
  ADULT: 'Adulte',
  MANGA: 'Manga',
  MANHWA: 'Manhwa',
  MANHUA: 'Manhua',
  HENTAI: 'Hentai',
  COMICS: 'Comics',
  NOVEL: 'Roman',
  ONE_SHOT: 'One shot',
  DOUJINSHI: 'Doujinshi',
  IMAGE_SET: 'Galerie',
  ARTIST_CG: 'CG d’artiste',
  GAME_CG: 'CG de jeu',
  OTHER: 'Autre',
  SHOUNEN: 'Shōnen',
  SHOUJO: 'Shōjo',
  SEINEN: 'Seinen',
  JOSEI: 'Josei',
  KODOMO: 'Kodomo',
  NONE: 'Aucun',
}

export const label = (value: string) => LABELS[value] ?? value
