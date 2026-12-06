// Suivi de lecture sur AniList et MyAnimeList. Aucun secret : chacun enregistre sa propre application
// et ne fournit que son identifiant client.
import { randomBytes } from 'node:crypto'
import type { TrackerEntry, TrackerResult, TrackerService, TrackerStatus, TrackerUser } from '../shared/types'
import { t } from '../shared/i18n.ts'

export const REDIRECT_URI = 'http://localhost/kotatsu-desktop'

export type Fetch = (url: string, init?: RequestInit) => Promise<Response>

export interface Tokens {
  access: string
  refresh?: string
  /** Époque en millisecondes */
  expiresAt: number
}

export interface Authorization {
  url: string
  /** Transforme l'adresse de retour en jetons */
  finish: (redirected: string) => Promise<Tokens>
}

export interface Service {
  authorize(clientId: string): Authorization
  refresh(clientId: string, tokens: Tokens): Promise<Tokens>
  user(token: string): Promise<TrackerUser>
  search(token: string, query: string): Promise<TrackerResult[]>
  entry(token: string, id: string): Promise<{ result: TrackerResult; entry: TrackerEntry }>
  save(token: string, id: string, patch: Partial<TrackerEntry>): Promise<TrackerEntry>
}

const EMPTY: TrackerEntry = { status: null, score: 0, progress: 0, volumes: 0 }

async function json(fetcher: Fetch, url: string, init: RequestInit = {}): Promise<any> {
  const response = await fetcher(url, init)
  const body: any = await response.json().catch(() => null)
  if (!response.ok || body?.errors) {
    const reason = body?.errors?.[0]?.message ?? body?.message ?? body?.error ?? t('error {status}', { status: response.status })
    if (response.status === 401) throw new Error(t('Session expired: sign in to the account again.'))
    throw new Error(t('Tracking service: {reason}', { reason }))
  }
  return body
}

// ---- AniList ----

const ANILIST_STATUS: Record<TrackerStatus, string> = {
  reading: 'CURRENT',
  planned: 'PLANNING',
  completed: 'COMPLETED',
  paused: 'PAUSED',
  dropped: 'DROPPED',
  rereading: 'REPEATING',
}

const MEDIA = 'id siteUrl chapters volumes format startDate { year } title { userPreferred } coverImage { large }'
const LIST = 'status score(format: POINT_10_DECIMAL) progress progressVolumes'

export function anilist(fetcher: Fetch): Service {
  const query = async (token: string, text: string, variables: Record<string, unknown> = {}) =>
    (
      await json(fetcher, 'https://graphql.anilist.co', {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify({ query: text, variables }),
      })
    ).data

  const toResult = (m: any): TrackerResult => ({
    id: String(m.id),
    title: m.title.userPreferred,
    cover: m.coverImage?.large ?? null,
    url: m.siteUrl,
    chapters: m.chapters ?? 0,
    volumes: m.volumes ?? 0,
    year: m.startDate?.year ?? null,
  })
  const toEntry = (e: any): TrackerEntry =>
    e
      ? {
          status: (Object.keys(ANILIST_STATUS) as TrackerStatus[]).find((k) => ANILIST_STATUS[k] === e.status) ?? null,
          score: e.score ?? 0,
          progress: e.progress ?? 0,
          volumes: e.progressVolumes ?? 0,
        }
      : { ...EMPTY }

  return {
    authorize: (clientId) => ({
      url: `https://anilist.co/api/v2/oauth/authorize?client_id=${encodeURIComponent(clientId)}&response_type=token`,
      finish: async (redirected) => {
        const params = new URLSearchParams(new URL(redirected).hash.slice(1))
        const access = params.get('access_token')
        if (!access) throw new Error(t('Authorisation refused.'))
        return { access, expiresAt: Date.now() + Number(params.get('expires_in') ?? 31_536_000) * 1000 }
      },
    }),
    // Les jetons AniList durent un an et ne se renouvellent pas
    refresh: async () => {
      throw new Error(t('Session expired: sign in to the account again.'))
    },
    user: async (token) => {
      const { Viewer } = await query(token, '{ Viewer { name avatar { medium } } }')
      return { name: Viewer.name, avatar: Viewer.avatar?.medium ?? null }
    },
    search: async (token, search) => {
      const data = await query(token, `query ($search: String) { Page(perPage: 12) { media(search: $search, type: MANGA) { ${MEDIA} } } }`, { search })
      return data.Page.media.map(toResult)
    },
    entry: async (token, id) => {
      const { Media } = await query(token, `query ($id: Int) { Media(id: $id) { ${MEDIA} mediaListEntry { ${LIST} } } }`, { id: Number(id) })
      return { result: toResult(Media), entry: toEntry(Media.mediaListEntry) }
    },
    save: async (token, id, patch) => {
      const data = await query(
        token,
        `mutation ($mediaId: Int, $status: MediaListStatus, $scoreRaw: Int, $progress: Int, $progressVolumes: Int) {
           SaveMediaListEntry(mediaId: $mediaId, status: $status, scoreRaw: $scoreRaw, progress: $progress, progressVolumes: $progressVolumes) { ${LIST} }
         }`,
        {
          mediaId: Number(id),
          status: patch.status ? ANILIST_STATUS[patch.status] : undefined,
          scoreRaw: patch.score === undefined ? undefined : Math.round(patch.score * 10),
          progress: patch.progress,
          progressVolumes: patch.volumes,
        },
      )
      return toEntry(data.SaveMediaListEntry)
    },
  }
}

// ---- MyAnimeList ----

const MAL_STATUS: Record<TrackerStatus, string> = {
  reading: 'reading',
  planned: 'plan_to_read',
  completed: 'completed',
  paused: 'on_hold',
  dropped: 'dropped',
  rereading: 'reading',
}

const MAL_FIELDS = 'id,title,main_picture,num_chapters,num_volumes,start_date'

export function myanimelist(fetcher: Fetch): Service {
  const api = (token: string, path: string, init: RequestInit = {}) =>
    json(fetcher, `https://api.myanimelist.net/v2${path}`, { ...init, headers: { ...init.headers, authorization: `Bearer ${token}` } })

  const token = async (fields: Record<string, string>): Promise<Tokens> => {
    const body = await json(fetcher, 'https://myanimelist.net/v1/oauth2/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(fields).toString(),
    })
    return { access: body.access_token, refresh: body.refresh_token, expiresAt: Date.now() + body.expires_in * 1000 }
  }

  const toResult = (m: any): TrackerResult => ({
    id: String(m.id),
    title: m.title,
    cover: m.main_picture?.large ?? m.main_picture?.medium ?? null,
    url: `https://myanimelist.net/manga/${m.id}`,
    chapters: m.num_chapters ?? 0,
    volumes: m.num_volumes ?? 0,
    year: m.start_date ? Number(m.start_date.slice(0, 4)) : null,
  })
  const toEntry = (s: any): TrackerEntry =>
    s
      ? {
          status: s.is_rereading ? 'rereading' : ((Object.keys(MAL_STATUS) as TrackerStatus[]).find((k) => MAL_STATUS[k] === s.status) ?? null),
          score: s.score ?? 0,
          progress: s.num_chapters_read ?? 0,
          volumes: s.num_volumes_read ?? 0,
        }
      : { ...EMPTY }

  return {
    authorize: (clientId) => {
      // MyAnimeList n'accepte que la méthode « plain » : le défi est le vérificateur lui-même
      const verifier = randomBytes(48).toString('base64url')
      const state = randomBytes(12).toString('base64url')
      const params = new URLSearchParams({
        response_type: 'code',
        client_id: clientId,
        code_challenge: verifier,
        code_challenge_method: 'plain',
        redirect_uri: REDIRECT_URI,
        state,
      })
      return {
        url: `https://myanimelist.net/v1/oauth2/authorize?${params}`,
        finish: async (redirected) => {
          const back = new URL(redirected).searchParams
          const code = back.get('code')
          if (!code || back.get('state') !== state) throw new Error(t('Authorisation refused.'))
          return token({ client_id: clientId, grant_type: 'authorization_code', code, code_verifier: verifier, redirect_uri: REDIRECT_URI })
        },
      }
    },
    refresh: (clientId, tokens) => token({ client_id: clientId, grant_type: 'refresh_token', refresh_token: tokens.refresh ?? '' }),
    user: async (t) => {
      const me = await api(t, '/users/@me')
      return { name: me.name, avatar: me.picture ?? null }
    },
    search: async (t, text) => {
      // L'API refuse moins de trois caractères et plus de soixante-quatre
      const q = text.trim().slice(0, 64)
      if (q.length < 3) return []
      const body = await api(t, `/manga?${new URLSearchParams({ q, limit: '12', fields: MAL_FIELDS, nsfw: 'true' })}`)
      return body.data.map((d: any) => toResult(d.node))
    },
    entry: async (t, id) => {
      const body = await api(t, `/manga/${Number(id)}?fields=${MAL_FIELDS},my_list_status{status,score,num_chapters_read,num_volumes_read,is_rereading}`)
      return { result: toResult(body), entry: toEntry(body.my_list_status) }
    },
    save: async (t, id, patch) => {
      const fields: Record<string, string> = {}
      if (patch.status) {
        fields.status = MAL_STATUS[patch.status]
        fields.is_rereading = String(patch.status === 'rereading')
      }
      if (patch.score !== undefined) fields.score = String(Math.round(patch.score))
      if (patch.progress !== undefined) fields.num_chapters_read = String(patch.progress)
      if (patch.volumes !== undefined) fields.num_volumes_read = String(patch.volumes)
      const body = await api(t, `/manga/${Number(id)}/my_list_status`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams(fields).toString(),
      })
      return toEntry(body)
    },
  }
}

export const SERVICES: Record<TrackerService, (fetcher: Fetch) => Service> = { anilist, mal: myanimelist }

/**
 * Ce qu'il faut envoyer quand un chapitre vient d'être terminé : rien si le suivi est déjà plus avancé.
 * Un fichier nommé « Volume 3 » ou « Tome 3 » fait avancer les volumes, pas les chapitres.
 */
export function progressPatch(
  chapter: { title: string | null; number: number },
  index: number,
  entry: TrackerEntry,
  totals: { chapters: number; volumes: number },
): Partial<TrackerEntry> | null {
  const volume = /(^|[\s._-])(volume|vol\.?|tome|t)\s?0*\d+/i.test(chapter.title ?? '') && !/chap/i.test(chapter.title ?? '')
  const titled = Number(/\d+/.exec(chapter.title ?? '')?.[0])
  const number = Math.floor(chapter.number > 0 ? chapter.number : (volume && titled) || index + 1)
  const field = volume ? 'volumes' : 'progress'
  if (number <= entry[field]) return null
  const total = volume ? totals.volumes : totals.chapters
  const patch: Partial<TrackerEntry> = { [field]: number }
  if (total > 0 && number >= total) patch.status = 'completed'
  else if (entry.status === null || entry.status === 'planned' || entry.status === 'paused') patch.status = 'reading'
  return patch
}
