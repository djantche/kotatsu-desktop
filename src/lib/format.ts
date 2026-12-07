import type { ReactNode } from 'react'
import { chapterFacts, chapterName, type ChapterNames } from '../../shared/chapters'
import type { Chapter, Manga } from '../../shared/types'
import { getLocale, t, tx } from '../../shared/i18n'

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

export const remoteSrc = (url: string) => `kimg://remote/?u=${encodeURIComponent(url)}`

export const faviconSrc = (source: string) => `kimg://favicon/?s=${encodeURIComponent(source)}`

export const mangaHref = (id: string) => `/manga/?id=${encodeURIComponent(id)}`

export const sourceHref = (name: string, extra = '') => `/source/?name=${encodeURIComponent(name)}${extra}`

let names: ChapterNames = 'original'
/** Le réglage des noms de chapitres, appliqué par la coque de l'application à chaque rendu. */
export const setChapterNames = (value: ChapterNames) => {
  names = value
}

/** Le nom d'un chapitre selon le réglage : tel quel, ou « Tome 16 », « Chapitre 12 ». */
export function chapterTitle(chapter: Chapter): string {
  return chapterName(chapter, chapterFacts(chapter), names)
}

// Les formats suivent la langue choisie, connue seulement après le démarrage
const formats = new Map<string, { date: Intl.DateTimeFormat; relative: Intl.RelativeTimeFormat; languages: Intl.DisplayNames }>()
function format() {
  const locale = getLocale()
  let found = formats.get(locale)
  if (!found) {
    found = {
      date: new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' }),
      relative: new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }),
      languages: new Intl.DisplayNames([locale], { type: 'language' }),
    }
    formats.set(locale, found)
  }
  return found
}

const startOfDay = (time: number) => new Date(time).setHours(0, 0, 0, 0)

export function formatDate(time: number): string {
  if (!time) return ''
  const days = Math.round((startOfDay(time) - startOfDay(Date.now())) / 86_400_000)
  return days <= 0 && days > -7 ? format().relative.format(days, 'day') : format().date.format(time)
}

export function formatDuration(ms: number): string {
  const minutes = Math.round(ms / 60_000)
  if (minutes < 1) return t('less than a minute')
  if (minutes < 60) return `${minutes} min`
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return t('{n} KB', { n: Math.round(bytes / 1024) })
  if (bytes < 1024 ** 3) return t('{n} MB', { n: (bytes / 1024 ** 2).toFixed(1) })
  return t('{n} GB', { n: (bytes / 1024 ** 3).toFixed(2) })
}

/** Temps restant arrondi : « moins d'une minute », « 12 min », « 1 h 05 ». */
export function formatEta(seconds: number): string {
  if (seconds < 60) return t('less than a minute')
  return formatDuration(seconds * 1000)
}

/** Texte brut d'une description HTML : rien venant d'un site n'est injecté dans la page. */
export function plainText(html: string): string {
  const marked = html.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li)>/gi, '\n')
  const text = new DOMParser().parseFromString(marked, 'text/html').body.textContent ?? ''
  return text.replace(/\n{3,}/g, '\n\n').trim()
}

export function languageName(code: string): string {
  if (!code) return t('Multilingual')
  try {
    const name = format().languages.of(code) ?? code
    return name.charAt(0).toUpperCase() + name.slice(1)
  } catch {
    return code
  }
}

export const LABELS: Record<string, string> = {
  UPDATED: 'Updated',
  UPDATED_ASC: 'Updated (oldest)',
  POPULARITY: 'Popularity',
  POPULARITY_ASC: 'Least popular',
  RATING: 'Best rated',
  RATING_ASC: 'Worst rated',
  NEWEST: 'Newest',
  NEWEST_ASC: 'Oldest',
  ALPHABETICAL: 'A → Z',
  ALPHABETICAL_DESC: 'Z → A',
  ADDED: 'Recently added|source',
  ADDED_ASC: 'Added long ago',
  RELEVANCE: 'Relevance',
  POPULARITY_HOUR: 'Popular (hour)',
  POPULARITY_TODAY: 'Popular (day)',
  POPULARITY_WEEK: 'Popular (week)',
  POPULARITY_MONTH: 'Popular (month)',
  POPULARITY_YEAR: 'Popular (year)',
  ONGOING: 'Ongoing',
  FINISHED: 'Completed',
  ABANDONED: 'Abandoned',
  PAUSED: 'Paused',
  UPCOMING: 'Upcoming',
  RESTRICTED: 'Restricted',
  SAFE: 'All audiences',
  SUGGESTIVE: 'Suggestive',
  ADULT: 'Adult',
  MANGA: 'Manga',
  MANHWA: 'Manhwa',
  MANHUA: 'Manhua',
  HENTAI: 'Hentai',
  COMICS: 'Comics',
  NOVEL: 'Novel',
  ONE_SHOT: 'One shot',
  DOUJINSHI: 'Doujinshi',
  IMAGE_SET: 'Gallery',
  ARTIST_CG: 'Artist CG',
  GAME_CG: 'Game CG',
  OTHER: 'Other',
  SHOUNEN: 'Shōnen',
  SHOUJO: 'Shōjo',
  SEINEN: 'Seinen',
  JOSEI: 'Josei',
  KODOMO: 'Kodomo',
  NONE: 'None',
}

export const label = (value: string) => tx(LABELS[value] ?? value)

/** Les listes constantes gardent leurs clés anglaises ; elles sont traduites à l'affichage. */
export const localize = <T extends { label: ReactNode; short?: string; hint?: string }>(options: readonly T[]): T[] =>
  options.map((o) => ({
    ...o,
    label: typeof o.label === 'string' ? tx(o.label) : o.label,
    short: o.short && tx(o.short),
    hint: o.hint && tx(o.hint),
  }))
