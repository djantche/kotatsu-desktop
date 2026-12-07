// Informations d'un manga reprises d'AniList : sa recherche est publique, aucun compte n'est demandé.
import type { MetadataResult } from '../shared/types'
import { t } from '../shared/i18n.ts'

type Fetch = (url: string, init?: RequestInit) => Promise<Response>

const STATES: Record<string, string> = {
  RELEASING: 'ONGOING',
  FINISHED: 'FINISHED',
  HIATUS: 'PAUSED',
  CANCELLED: 'ABANDONED',
  NOT_YET_RELEASED: 'UPCOMING',
}

const QUERY = `query ($search: String) {
  Page(perPage: 10) {
    media(search: $search, type: MANGA, sort: SEARCH_MATCH) {
      id status volumes chapters genres synonyms description(asHtml: false)
      title { romaji english native userPreferred }
      startDate { year }
      coverImage { extraLarge large }
      staff(perPage: 6, sort: RELEVANCE) { edges { role node { name { full } } } }
    }
  }
}`

/** Le texte d'AniList garde quelques balises et sauts de ligne HTML. */
function plain(text: string | null): string | null {
  if (!text) return null
  const cleaned = text
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, '’')
    .replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return cleaned || null
}

export async function searchAnilist(fetcher: Fetch, search: string): Promise<MetadataResult[]> {
  const response = await fetcher('https://graphql.anilist.co', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ query: QUERY, variables: { search } }),
  })
  if (response.status === 429) throw new Error(t('AniList receives too many requests: try again in a minute.'))
  if (!response.ok) throw new Error(t('AniList: error {status}', { status: response.status }))
  const body = (await response.json()) as { data?: { Page: { media: any[] } } }
  return (body.data?.Page.media ?? []).map((media): MetadataResult => {
    const title = media.title.userPreferred ?? media.title.romaji ?? media.title.english ?? ''
    const others = [media.title.english, media.title.romaji, media.title.native, ...(media.synonyms ?? [])]
    const cover = media.coverImage?.extraLarge ?? media.coverImage?.large ?? null
    // Les auteurs : l'histoire et le dessin, pas les traducteurs ni les éditeurs
    const authors = (media.staff?.edges ?? [])
      .filter((e: any) => /story|art|original/i.test(e.role ?? ''))
      .map((e: any) => e.node.name.full as string)
    return {
      origin: 'anilist',
      id: String(media.id),
      title,
      altTitles: [...new Set(others.filter((x): x is string => !!x && x !== title))],
      cover: cover && `kimg://remote/?u=${encodeURIComponent(cover)}`,
      description: plain(media.description),
      authors: [...new Set<string>(authors)],
      tags: media.genres ?? [],
      state: STATES[media.status] ?? null,
      year: media.startDate?.year ?? null,
      volumes: media.volumes ?? 0,
      chapters: media.chapters ?? 0,
      source: null,
    }
  })
}
