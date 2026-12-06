import assert from 'node:assert/strict'
import { test } from 'node:test'
import { anilist, myanimelist, progressPatch, REDIRECT_URI } from '../electron/scrobble.ts'

const entry = { status: null, score: 0, progress: 0, volumes: 0 } as const
const totals = { chapters: 0, volumes: 0 }
const reply = (body: unknown) => new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } })

test('un volume terminé avance les volumes, un chapitre avance les chapitres', () => {
  assert.deepEqual(progressPatch({ title: 'Volume 3', number: 0 }, 2, entry, totals), { volumes: 3, status: 'reading' })
  assert.deepEqual(progressPatch({ title: 'Série - Tome 07', number: 0 }, 0, entry, totals), { volumes: 7, status: 'reading' })
  assert.deepEqual(progressPatch({ title: 'Chapitre 12', number: 12 }, 3, entry, totals), { progress: 12, status: 'reading' })
  assert.deepEqual(progressPatch({ title: null, number: 0 }, 4, entry, totals), { progress: 5, status: 'reading' })
})

test('le suivi ne recule jamais et se termine au dernier chapitre', () => {
  assert.equal(progressPatch({ title: null, number: 3 }, 2, { ...entry, status: 'reading', progress: 8 }, totals), null)
  assert.deepEqual(progressPatch({ title: null, number: 10 }, 9, { ...entry, status: 'reading', progress: 9 }, { chapters: 10, volumes: 0 }), {
    progress: 10,
    status: 'completed',
  })
})

test('AniList lit le jeton dans l’adresse de retour', async () => {
  const flow = anilist(async () => reply({})).authorize('123')
  assert.match(flow.url, /client_id=123&response_type=token/)
  assert.equal((await flow.finish(`${REDIRECT_URI}#access_token=abc&token_type=Bearer&expires_in=3600`)).access, 'abc')
  await assert.rejects(flow.finish(REDIRECT_URI), /refusée/)
})

test('MyAnimeList échange le code avec le même vérificateur et refuse un état étranger', async () => {
  let sent = new URLSearchParams()
  const flow = myanimelist(async (_url, init) => {
    sent = new URLSearchParams(String(init?.body))
    return reply({ access_token: 'a', refresh_token: 'r', expires_in: 3600 })
  }).authorize('xyz')
  const asked = new URL(flow.url).searchParams
  const tokens = await flow.finish(`${REDIRECT_URI}?code=c1&state=${asked.get('state')}`)
  assert.equal(tokens.refresh, 'r')
  assert.equal(sent.get('code_verifier'), asked.get('code_challenge'))
  await assert.rejects(flow.finish(`${REDIRECT_URI}?code=c1&state=autre`), /refusée/)
})

test('les statuts et notes sont traduits dans les deux sens', async () => {
  let variables: Record<string, unknown> = {}
  const service = anilist(async (_url, init) => {
    variables = JSON.parse(String(init?.body)).variables
    return reply({ data: { SaveMediaListEntry: { status: 'PAUSED', score: 8, progress: 4, progressVolumes: 1 } } })
  })
  const saved = await service.save('t', '5', { status: 'paused', score: 8 })
  assert.equal(variables.status, 'PAUSED')
  assert.equal(variables.scoreRaw, 80)
  assert.deepEqual(saved, { status: 'paused', score: 8, progress: 4, volumes: 1 })
})
