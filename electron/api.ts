// Toutes les méthodes que l'interface peut appeler (voir `Api` dans shared/types).
import { app, BrowserWindow, clipboard, dialog, powerSaveBlocker, shell } from 'electron'
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { existsSync, readdirSync, statSync } from 'node:fs'
import { mkdir, rm, writeFile, stat } from 'node:fs/promises'
import path from 'node:path'
import type { Api, ApiMethod, AppError, AuthState, ImportCandidate, Manga, Settings, SyncStep, SyncSummary } from '../shared/types'
import type { Accounts } from './accounts'
import { backupFileName, exportBackup, importBackup } from './backup'
import { browse, solveChallenge, sourceSession } from './browser'
import type { Database } from './db'
import { mergeDuplicates, tidyLocalTitles } from './duplicates'
import type { Downloads } from './downloads'
import type { Engine } from './engine'
import { cacheSize, loadImage } from './images'
import {
  ARCHIVE, archiveEntries, discover, localId, localPages, matchingEntries, readIndexed, scanLocal,
  seriesParts, type IndexedManga,
} from './local'
import { cleanTitle, mergeChapters, safeName, similarity } from './names'
import { trashTargets } from './removal'
import { reachable, signature, topEntries } from './sync'
import type { Sources } from './sources'
import type { Tracker } from './tracker'
import { getLocale, t } from '../shared/i18n.ts'

export interface Context {
  db: Database
  engine: () => Engine
  sources: Sources
  downloads: Downloads
  tracker: Tracker
  accounts: Accounts
  window: () => BrowserWindow | null
  settings: () => Settings
  applySettings: (patch: Partial<Settings>) => Promise<Settings>
  allowedPath: (file: string) => boolean
  userAgent: string
  cacheDir: string
  backupDir: string
  emit: (event: string, payload?: unknown) => void
  lock: { locked: boolean }
}

type Handlers = { [M in ApiMethod]: (...args: Parameters<Api[M]>) => ReturnType<Api[M]> | Promise<ReturnType<Api[M]>> }

const EXTENSIONS: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp' }

function hashPassword(password: string, salt = randomBytes(16).toString('hex')): string {
  return `${salt}:${scryptSync(password, salt, 32).toString('hex')}`
}

function checkPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(':')
  return timingSafeEqual(Buffer.from(hash, 'hex'), scryptSync(password, salt, 32))
}

export function createHandlers(ctx: Context): Handlers {
  const { db, sources, downloads, tracker, accounts } = ctx
  const engine = () => ctx.engine()
  let blocker: number | null = null

  const withSrc = (b: ReturnType<Database['bookmarks']>[number], manga: Manga) => ({
    ...b,
    // Les pages d'une source sont redemandées à travers le moteur, les locales sont déjà des URL kimg
    src: b.imageUrl.startsWith('kimg:')
      ? b.imageUrl
      : `kimg://page/?s=${encodeURIComponent(manga.source)}&i=${b.pageId}&u=${encodeURIComponent(b.imageUrl)}`,
  })

  const items = (sql: string, ...params: (string | number)[]) =>
    db.items(db.all<{ data: string }>(sql, ...params)).filter((m) => !sources.isHidden(m))

  const authState = (name: string) => engine().call<AuthState>('auth', { source: name })

  const changed = () => ctx.emit('library')

  // Chemins que l'utilisateur a retirés en gardant les fichiers : un nouveau balayage les laisse de côté
  const ignored = () => new Set(db.value<string[]>('ignoredPaths', []))
  const ignoreKey = (file: string, pattern: string | null) => (pattern ? `${file}\n${pattern}` : file)
  const forget = (target: string) => {
    const inside = (p: string) => p === target || p.startsWith(target + path.sep) || p.startsWith(`${target}\n`)
    db.setValue('ignoredPaths', [...ignored()].filter((p) => !inside(p)))
  }

  const addLocal = (found: Manga[]) => {
    const skip = ignored()
    const kept = found.filter((m) => !skip.has(m.url))
    db.transaction(() =>
      kept.forEach((m) => db.saveManga({ ...m, title: db.manga(m.id)?.title ?? m.title })),
    )
    const ids = new Set([...db.value<string[]>('localManga', []), ...kept.map((m) => m.id)])
    db.setValue('localManga', [...ids])
    return kept
  }

  /** Rattache les chapitres déjà sur le disque à leur manga, pour les lire hors ligne. */
  const addDownloaded = async (found: IndexedManga[]) => {
    const skip = ignored()
    for (const { manga, files } of found) {
      const wanted = files.filter((f) => !skip.has(ignoreKey(f.path, f.pattern)))
      if (!wanted.length) continue
      // Un dossier vu avant que son index n'arrive (copie en cours) ne doit pas rester en double
      const anonymous = localId(wanted[0].pattern ? wanted[0].path : path.dirname(wanted[0].path))
      db.setValue('localManga', db.value<string[]>('localManga', []).filter((id) => id !== anonymous))
      const known = db.manga(manga.id)
      if (known?.source === 'LOCAL') {
        // Fiche venue d'une sauvegarde du téléphone : l'index dit de quelle source elle sort
        db.run('UPDATE manga SET source = ?, data = ?, chapters = NULL WHERE id = ?', manga.source, JSON.stringify({ ...manga, chapters: undefined }), manga.id)
      }
      const listed = db.chapters(manga.id)
      if (!listed) {
        db.saveManga(manga)
        // La liste ne contient que les chapitres téléchargés : à redemander à la source dès que possible
        db.run('UPDATE manga SET details_at = 0 WHERE id = ?', manga.id)
      } else {
        const onDisk = new Set(wanted.map((f) => f.chapterId))
        const merged = mergeChapters(listed, (manga.chapters ?? []).filter((c) => onDisk.has(c.id)))
        if (merged !== listed) db.run('UPDATE manga SET chapters = ? WHERE id = ?', JSON.stringify(merged), manga.id)
      }
      for (const file of wanted) {
        if (db.get('SELECT 1 FROM downloads WHERE manga_id = ? AND chapter_id = ?', manga.id, file.chapterId)) continue
        const pages = await (file.pattern ? matchingEntries(file.path, file.pattern) : archiveEntries(file.path)).catch(() => [])
        if (!pages.length) continue
        const { size, mtimeMs } = await stat(file.path)
        // Une archive partagée n'est comptée qu'une fois dans la place occupée
        const counted = db.get('SELECT 1 FROM downloads WHERE path = ?', file.path) ? 0 : size
        db.run(
          'INSERT INTO downloads (manga_id, chapter_id, path, pages, bytes, created_at, pattern) VALUES (?, ?, ?, ?, ?, ?, ?)',
          manga.id, file.chapterId, file.path, pages.length, counted, Math.round(mtimeMs), file.pattern,
        )
      }
    }
  }

  interface Row { chapter_id: string; path: string; pattern: string | null; bytes: number }

  /** Les fichiers d'un manga (ou de certains chapitres), et ses dossiers propres. */
  const filesOf = async (mangaId: string, chapterIds: string[] | null) => {
    const manga = db.requireManga(mangaId)
    const rows = db
      .all<Row>('SELECT chapter_id, path, pattern, bytes FROM downloads WHERE manga_id = ?', mangaId)
      .filter((r) => !chapterIds || chapterIds.includes(r.chapter_id))
    const files = new Set<string>()
    const folders = new Set<string>()
    const { downloadDir } = ctx.settings()

    for (const row of rows) {
      // Une archive encore utile à d'autres chapitres n'est pas à effacer
      const others = db
        .all<{ chapter_id: string }>('SELECT chapter_id FROM downloads WHERE path = ?', row.path)
        .some((o) => !rows.some((r) => r.chapter_id === o.chapter_id))
      if (others) continue
      files.add(row.path)
      const parent = path.dirname(row.path)
      if (!row.pattern && (existsSync(path.join(parent, 'index.json')) || path.dirname(parent) === downloadDir)) {
        folders.add(parent)
      }
    }

    if (manga.source === 'LOCAL' && !chapterIds) {
      const isDirectory = (await stat(manga.url).catch(() => null))?.isDirectory()
      if (isDirectory) folders.add(manga.url)
      for (const chapter of db.chapters(mangaId) ?? []) {
        const target = chapter.url.split('\u0000')[0]
        const info = await stat(target).catch(() => null)
        if (!info) continue
        // D'un dossier on n'efface que les images : le reste n'appartient pas au manga
        if (info.isDirectory()) for (const page of await localPages(target)) files.add(new URL(page.src).searchParams.get('f')!)
        else files.add(target)
      }
    }

    const bytes = [...files].reduce((sum, f) => sum + (statSync(f, { throwIfNoEntry: false })?.size ?? 0), 0)
    return { manga, rows, files: [...files], folders: [...folders], bytes }
  }

  const trash = async (files: string[], folders: string[]): Promise<string[]> => {
    const s = ctx.settings()
    const targets = trashTargets(
      { files, folders, protectedDirs: [app.getPath('home'), s.downloadDir, ...s.localDirs] },
      (dir) => readdirSync(dir),
    )
    const failed: string[] = []
    // La corbeille plutôt qu'un effacement définitif : une erreur reste réparable
    for (const target of targets) {
      if (existsSync(target)) await shell.trashItem(target).catch(() => failed.push(target))
    }
    return failed
  }

  let lastScan = new Map<string, ImportCandidate>()

  /**
   * Compare l'index aux fichiers : seuls les dossiers et archives dont l'empreinte a changé sont relus.
   * Les fichiers disparus (disque présent) quittent la bibliothèque ; un manga local disparu est signalé.
   */
  const sync = async (): Promise<SyncSummary> => {
    const started = Date.now()
    // Pour chaque dossier ou archive : son empreinte et le manga qu'il a donné
    const index = db.value<Record<string, { print: string; id: string | null }>>('localIndex', {})
    const next: typeof index = {}
    const summary: SyncSummary = { checked: 0, changed: 0, removed: 0, missing: [], ms: 0 }

    const entries: string[] = []
    for (const dir of ctx.settings().localDirs) {
      if (!existsSync(dir)) continue
      if (existsSync(path.join(dir, 'index.json'))) entries.push(dir)
      else entries.push(...(await topEntries(dir)))
    }
    const files = db.all<{ path: string }>('SELECT DISTINCT path FROM downloads').map((r) => r.path)
    const total = entries.length + db.value<string[]>('localManga', []).length + 1
    let done = 0
    const step = (s: Omit<SyncStep, 'done' | 'total'>) => ctx.emit('sync', { ...s, done: ++done, total } satisfies SyncStep)

    for (const entry of entries) {
      summary.checked++
      const print = await signature(entry)
      if (!print) continue
      const before = index[entry]
      if (before?.print === print) {
        next[entry] = before
        const known = before.id ? db.manga(before.id) : undefined
        step({ title: known ? db.shown(known).title : cleanTitle(path.basename(entry).replace(ARCHIVE, '')), mangaId: known?.id ?? null, status: 'ok' })
        continue
      }
      summary.changed++
      const status = before ? 'updated' : 'added'
      const indexed = await readIndexed(entry).catch(() => null)
      if (indexed) {
        await addDownloaded([indexed])
        next[entry] = { print, id: indexed.manga.id }
        step({ title: db.manga(indexed.manga.id)?.title ?? indexed.manga.title, mangaId: indexed.manga.id, status })
        continue
      }
      const manga = await scanLocal(entry).catch(() => null)
      const kept = manga ? addLocal([{ ...manga, title: cleanTitle(manga.title) }]) : []
      next[entry] = { print, id: kept[0]?.id ?? null }
      step({ title: kept[0] ? db.shown(db.manga(kept[0].id)!).title : path.basename(entry), mangaId: kept[0]?.id ?? null, status: kept.length ? status : 'ok' })
    }
    db.setValue('localIndex', next)

    const merged = mergeDuplicates(db)
    tidyLocalTitles(db)
    summary.changed += merged

    for (const file of files) {
      if (existsSync(file) || !reachable(file)) continue
      db.run('DELETE FROM downloads WHERE path = ?', file)
      summary.removed++
    }
    step({ title: t('Downloaded chapters'), mangaId: null, status: summary.removed ? 'updated' : 'ok' })

    for (const id of db.value<string[]>('localManga', [])) {
      const manga = db.manga(id)
      if (!manga) continue
      const target = manga.url.split('\u0000')[0]
      const gone = !existsSync(target) && reachable(target)
      const { title } = db.shown(manga)
      if (gone) summary.missing.push({ id, title, path: target })
      step({ title, mangaId: id, status: gone ? 'missing' : 'ok' })
    }
    db.setValue('missingLocal', summary.missing.map((m) => m.id))

    summary.ms = Date.now() - started
    if (summary.changed || summary.removed) {
      ctx.emit('downloads')
      changed()
    }
    return summary
  }
  let syncing: Promise<SyncSummary> | null = null

  const requireWindow = () => {
    const window = ctx.window()
    if (!window) throw new Error(t('Window unavailable'))
    return window
  }

  return {
    'sources.list': () => sources.list(),
    'sources.update': (names, patch) => {
      db.transaction(() => {
        for (const name of names) {
          db.run('INSERT OR IGNORE INTO sources (name) VALUES (?)', name)
          if (patch.pinned !== undefined) db.run('UPDATE sources SET pinned = ? WHERE name = ?', +patch.pinned, name)
          if (patch.enabled !== undefined) db.run('UPDATE sources SET enabled = ? WHERE name = ?', +patch.enabled, name)
        }
      })
    },
    'source.info': (name) => engine().call('sourceInfo', { source: name }),
    'source.filters': (name) => engine().call('filterOptions', { source: name }),
    'source.list': async (name, offset, order, filter) => {
      if (offset === 0) db.touchSource(name)
      return (await sources.search(name, offset, order, filter)).map((m) => db.item(m))
    },
    'source.setConfig': async (name, key, value) => {
      await engine().call('setConfig', { source: name, key, value })
    },
    'source.auth': authState,
    'source.login': async (name) => {
      const state = await authState(name)
      if (!state.authUrl) return state
      const cookies = await browse(state.authUrl, ctx.userAgent, ctx.window())
      await engine().call('cookiesImport', { cookies })
      return authState(name)
    },
    'source.clearCookies': async (name) => {
      const { domain } = await engine().call<{ domain: string }>('sourceInfo', { source: name })
      await engine().call('cookiesClear', { host: domain })
      for (const cookie of await sourceSession().cookies.get({ domain })) {
        const host = (cookie.domain ?? domain).replace(/^\./, '')
        await sourceSession().cookies.remove(`https://${host}${cookie.path}`, cookie.name)
      }
    },

    'manga.get': (id) => {
      const manga = db.manga(id)
      return manga ? db.item(manga) : null
    },
    'manga.details': async (id, force) => {
      let manga = db.requireManga(id)
      let chapters = db.chapters(id)
      let offline: string | null = null
      const stale = db.get<{ details_at: number }>('SELECT details_at FROM manga WHERE id = ?', id)!.details_at
      if (force || !chapters || Date.now() - stale > 10 * 60_000) {
        try {
          manga = await sources.refresh(id)
          chapters = manga.chapters
        } catch (error) {
          if (!chapters) throw error
          offline = (error as Error).message
        }
      }
      const readingMs = db.get<{ ms: number }>('SELECT COALESCE(SUM(ms), 0) AS ms FROM stats WHERE manga_id = ?', id)!.ms
      return {
        manga: { ...db.shown(db.requireManga(id)), chapters },
        history: db.history(id),
        categories: db.mangaCategories(id),
        bookmarks: db.bookmarks(id).map((b) => withSrc(b, manga)),
        downloaded: db.all<{ chapter_id: string }>('SELECT chapter_id FROM downloads WHERE manga_id = ?', id).map((r) => r.chapter_id),
        newChapters: db.item(manga).newChapters,
        prefs: db.prefs(id),
        readingMs,
        offline,
      }
    },
    'manga.related': async (id) => {
      const manga = db.requireManga(id)
      if (manga.source === 'LOCAL') return []
      const related = await engine().call<Manga[]>('related', { manga })
      db.transaction(() => related.forEach((m) => db.saveManga(m)))
      return related.filter((m) => !sources.isHidden(m)).map((m) => db.item(m))
    },
    'manga.alternatives': async (id, source) => {
      const manga = db.requireManga(id)
      const titles = [manga.title, ...manga.altTitles]
      const found = await sources.search(source, 0, null, { query: manga.title })
      const score = (m: Manga) =>
        Math.max(...titles.flatMap((a) => [m.title, ...m.altTitles].map((b) => similarity(a, b))))
      return found
        .filter((m) => m.id !== id && !sources.isHidden(m))
        .map((m) => ({ m, s: score(m) }))
        .filter((x) => x.s >= 0.6)
        .sort((a, b) => b.s - a.s)
        .slice(0, 5)
        .map((x) => db.item(x.m))
    },
    'manga.migrate': async (fromId, toId) => {
      const from = db.requireManga(fromId)
      const to = await sources.refresh(toId)
      const history = db.history(fromId)
      const oldChapter = db.chapters(fromId)?.find((c) => c.id === history?.chapterId)
      db.transaction(() => {
        db.run('INSERT OR IGNORE INTO favourites SELECT ?, category_id, created_at FROM favourites WHERE manga_id = ?', toId, from.id)
        db.run('DELETE FROM favourites WHERE manga_id = ?', fromId)
        const chapters = to.chapters ?? []
        if (history && chapters.length) {
          // La reprise se fait au chapitre de même numéro, à défaut à la même position dans la liste
          const match =
            chapters.find((c) => oldChapter && oldChapter.number > 0 && c.number === oldChapter.number) ??
            chapters[Math.min(Math.floor(Math.max(history.percent, 0) * chapters.length), chapters.length - 1)]
          db.saveHistory({ ...history, mangaId: toId, chapterId: match.id, chapters: chapters.length, updatedAt: Date.now() })
          db.run('DELETE FROM history WHERE manga_id = ?', fromId)
        }
        db.setPrefs(toId, db.prefs(fromId))
        db.run('UPDATE OR IGNORE scrobbles SET manga_id = ? WHERE manga_id = ?', toId, fromId)
        db.run('DELETE FROM tracks WHERE manga_id = ?', fromId)
      })
      changed()
    },
    'manga.resolveLink': async (url) => {
      const { manga } = await engine().call<{ manga: Manga | null }>('resolveLink', { url })
      if (!manga) return null
      db.saveManga(manga)
      return sources.isHidden(manga) ? null : db.item(manga)
    },
    'manga.setPrefs': (id, prefs) => sources.setPrefs(id, prefs),

    'reader.pages': async (mangaId, chapterId) => {
      const manga = db.requireManga(mangaId)
      const chapter = (await sources.chapters(mangaId)).find((c) => c.id === chapterId)
      if (!chapter) throw new Error(t('Chapter not found'))
      return sources.pages(manga, chapter)
    },
    'reader.savePage': async (src, name) => {
      const { data, mime } = await loadImage(src, engine(), ctx.allowedPath)
      const file = `${safeName(name)}.${EXTENSIONS[mime] ?? 'img'}`
      const s = ctx.settings()
      let target = path.join(s.savePagesDir || app.getPath('pictures'), file)
      if (s.askSaveDir) {
        const result = await dialog.showSaveDialog(requireWindow(), { defaultPath: target })
        if (result.canceled || !result.filePath) return null
        target = result.filePath
      }
      await writeFile(target, data)
      return target
    },
    'tracking.accounts': () => accounts.list(),
    'tracking.login': (service, clientId) => accounts.login(service, clientId),
    'tracking.logout': (service) => accounts.logout(service),
    'tracking.search': (service, query) => accounts.search(service, query),
    'tracking.links': (mangaId) => accounts.links(mangaId),
    'tracking.link': (mangaId, service, remoteId) => accounts.link(mangaId, service, remoteId),
    'tracking.update': (mangaId, service, patch) => accounts.update(mangaId, service, patch),
    'tracking.unlink': (mangaId, service) => accounts.unlink(mangaId, service),

    'reader.progress': async (progress, incognito, finished) => {
      if (incognito) return
      const manga = db.requireManga(progress.mangaId)
      if (ctx.settings().incognitoNsfw && manga.contentRating === 'ADULT') return
      const previous = db.history(progress.mangaId)
      db.saveHistory(progress)
      if (finished) {
        const chapters = db.chapters(manga.id) ?? []
        const current = chapters.find((c) => c.id === progress.chapterId)
        // Sans attendre : le réseau ne doit pas retarder la lecture
        if (current) {
          const index = chapters.filter((c) => c.branch === current.branch).indexOf(current)
          void accounts.finished(manga.id, current, index).catch((error) => console.error('Tracking:', error))
        }
      }
      // Ouvrir un nouveau chapitre le retire des nouveautés
      const track = db.get('SELECT fresh FROM tracks WHERE manga_id = ?', manga.id)
      if (track) {
        const fresh = (JSON.parse(track.fresh) as string[]).filter((id) => id !== progress.chapterId)
        db.run('UPDATE tracks SET fresh = ? WHERE manga_id = ?', JSON.stringify(fresh), manga.id)
      }
      if (previous && previous.chapterId !== progress.chapterId && ctx.settings().deleteReadDownloads) {
        const list = (await sources.chapters(manga.id)).map((c) => c.id)
        // Seulement quand on avance : revenir en arrière ne supprime rien
        if (list.indexOf(progress.chapterId) > list.indexOf(previous.chapterId)) {
          await downloads.delete(manga.id, [previous.chapterId])
        }
      }
    },
    'reader.time': (mangaId, ms, pages) => {
      if (!ctx.settings().statsEnabled || ms < 1000 || !db.manga(mangaId)) return
      db.run(
        `INSERT INTO stats VALUES (?, date('now', 'localtime'), ?, ?)
         ON CONFLICT(manga_id, day) DO UPDATE SET ms = ms + excluded.ms, pages = pages + excluded.pages`,
        mangaId,
        Math.round(ms),
        pages,
      )
    },

    'history.list': () =>
      db
        .all(
          `SELECT m.data, h.* FROM history h JOIN manga m ON m.id = h.manga_id ORDER BY h.updated_at DESC LIMIT 1000`,
        )
        .map((row) => ({ manga: db.item(JSON.parse(row.data)), history: db.history(row.manga_id)! }))
        .filter((x) => !sources.isHidden(x.manga)),
    'history.remove': (ids) => {
      db.transaction(() => ids.forEach((id) => db.run('DELETE FROM history WHERE manga_id = ?', id)))
      changed()
    },
    'history.markRead': async (mangaId) => {
      const chapters = await sources.chapters(mangaId)
      const last = chapters.at(-1)
      if (!last) return
      db.saveHistory({ mangaId, chapterId: last.id, page: 0, scroll: 0, percent: 1, chapters: chapters.length })
      void accounts.finished(mangaId, last, chapters.length - 1).catch((error) => console.error('Tracking:', error))
      db.run("UPDATE tracks SET fresh = '[]' WHERE manga_id = ?", mangaId)
      changed()
    },

    'categories.list': () => db.categories(),
    'categories.create': (title) => db.createCategory(title.trim() || t('Untitled')),
    'categories.update': (id, patch) => {
      if (patch.title?.trim()) db.run('UPDATE categories SET title = ? WHERE id = ?', patch.title.trim(), id)
      if (patch.track !== undefined) db.run('UPDATE categories SET track = ? WHERE id = ?', +patch.track, id)
    },
    'categories.remove': (id) => {
      db.run('DELETE FROM categories WHERE id = ?', id)
      changed()
    },
    'categories.move': (id, delta) => {
      const list = db.categories().map((c) => c.id)
      const from = list.indexOf(id)
      const to = from + delta
      if (from < 0 || to < 0 || to >= list.length) return
      list.splice(to, 0, ...list.splice(from, 1))
      db.transaction(() => list.forEach((cid, i) => db.run('UPDATE categories SET sort_key = ? WHERE id = ?', i, cid)))
    },
    'favourites.list': (categoryId) =>
      categoryId === null
        ? items(
            `SELECT m.data FROM manga m JOIN favourites f ON f.manga_id = m.id
             GROUP BY m.id ORDER BY MAX(f.created_at) DESC`,
          )
        : items(
            `SELECT m.data FROM manga m JOIN favourites f ON f.manga_id = m.id
             WHERE f.category_id = ? ORDER BY f.created_at DESC`,
            categoryId,
          ),
    'favourites.set': (mangaId, categoryIds) => {
      db.transaction(() => {
        const current = new Set(db.mangaCategories(mangaId))
        for (const id of current) {
          if (!categoryIds.includes(id)) {
            db.run('DELETE FROM favourites WHERE manga_id = ? AND category_id = ?', mangaId, id)
          }
        }
        for (const id of categoryIds) {
          if (!current.has(id)) db.run('INSERT INTO favourites VALUES (?, ?, ?)', mangaId, id, Date.now())
        }
      })
      changed()
    },

    'bookmarks.list': () => {
      const grouped = Map.groupBy(db.bookmarks(), (b) => b.mangaId)
      return [...grouped].map(([id, list]) => {
        const manga = db.requireManga(id)
        return { manga: db.item(manga), bookmarks: list.map((b) => withSrc(b, manga)) }
      })
    },
    'bookmarks.toggle': (bookmark) => {
      const removed = db.run(
        'DELETE FROM bookmarks WHERE manga_id = ? AND chapter_id = ? AND page = ?',
        bookmark.mangaId,
        bookmark.chapterId,
        bookmark.page,
      ).changes
      if (removed) return false
      db.addBookmark({ ...bookmark, createdAt: Date.now() })
      return true
    },

    'downloads.jobs': () => downloads.list(),
    'downloads.library': () =>
      db
        .all('SELECT manga_id, COUNT(*) AS chapters, SUM(bytes) AS bytes FROM downloads GROUP BY manga_id')
        .map((r) => ({ manga: db.item(db.requireManga(r.manga_id)), chapters: r.chapters, bytes: r.bytes })),
    'downloads.add': async (mangaId, chapterIds) => {
      await sources.chapters(mangaId)
      downloads.add(mangaId, chapterIds)
    },
    'downloads.pause': (id) => downloads.pause(id),
    'downloads.resume': (id) => downloads.resume(id),
    'downloads.cancel': (id) => downloads.cancel(id),

    'library.sync': () => {
      syncing ??= sync().finally(() => (syncing = null))
      return syncing
    },
    // L'index suffit : les fichiers sont comparés par library.sync, au démarrage ou sur demande
    'local.list': () => {
      const missing = new Set(db.value<string[]>('missingLocal', []))
      const downloaded = db.all<{ manga_id: string }>('SELECT DISTINCT manga_id FROM downloads').map((r) => r.manga_id)
      const ids = [...new Set([...db.value<string[]>('localManga', []), ...downloaded])]
      return ids.flatMap((id) => {
        const manga = db.manga(id)
        return manga ? [{ ...db.item(manga), missing: missing.has(id) }] : []
      })
    },
    'local.import': async () => {
      const result = await dialog.showOpenDialog(requireWindow(), {
        properties: ['openFile', 'multiSelections'],
        filters: [{ name: t('Comic books'), extensions: ['cbz', 'cbr', 'zip'] }],
      })
      if (result.canceled) return 0
      let count = 0
      for (const file of result.filePaths.filter((f) => ARCHIVE.test(f))) {
        forget(file)
        const download = await readIndexed(file)
        if (download) {
          await addDownloaded([download])
          count++
          continue
        }
        const manga = await scanLocal(file).catch(() => null)
        if (manga) count += addLocal([{ ...manga, title: cleanTitle(manga.title) }]).length
      }
      changed()
      return count
    },
    'local.scan': async () => {
      const result = await dialog.showOpenDialog(requireWindow(), { properties: ['openDirectory'] })
      if (result.canceled) return null
      const root = result.filePaths[0]
      const { candidates, skipped } = await discover(root)
      const known = new Set(db.value<string[]>('localManga', []))
      for (const candidate of candidates) {
        candidate.already =
          known.has(localId(candidate.path)) ||
          !!db.get('SELECT 1 FROM downloads WHERE path = ? OR substr(path, 1, ?) = ?', candidate.path, candidate.path.length + 1, candidate.path + path.sep)
      }
      lastScan = new Map(candidates.map((c) => [c.path, c]))
      return { root, candidates, skipped }
    },
    'local.add': async (choices, categoryId) => {
      const added: string[] = []
      for (const choice of choices) {
        // Seul ce que l'utilisateur vient de désigner puis de voir peut être ajouté
        const candidate = lastScan.get(choice.path)
        if (!candidate) continue
        forget(candidate.path)
        if (candidate.kind === 'kotatsu') {
          const download = await readIndexed(candidate.path)
          if (!download) continue
          await addDownloaded([download])
          added.push(download.manga.id)
          continue
        }
        const targets = choice.split && candidate.kind === 'series' ? await seriesParts(candidate.path) : [candidate.path]
        for (const target of targets) {
          const manga = await scanLocal(target).catch(() => null)
          if (!manga) continue
          const title = choice.split ? cleanTitle(manga.title) : choice.title.trim() || candidate.title
          db.saveManga({ ...manga, title })
          addLocal([{ ...manga, title }])
          added.push(manga.id)
        }
      }
      if (categoryId !== null) {
        for (const id of added) {
          db.run('INSERT OR IGNORE INTO favourites VALUES (?, ?, ?)', id, categoryId, Date.now())
        }
      }
      changed()
      return added.length
    },

    'library.rename': (mangaId, title) => {
      db.rename(mangaId, title)
      changed()
      ctx.emit('downloads')
    },
    'library.chapterCovers': async (mangaId) => {
      const manga = db.requireManga(mangaId)
      const saved = db.all<{ chapter_id: string; path: string; pattern: string | null }>(
        'SELECT chapter_id, path, pattern FROM downloads WHERE manga_id = ?',
        mangaId,
      )
      const files = new Map(saved.map((r) => [r.chapter_id, { target: r.path, pattern: r.pattern }]))
      if (manga.source === 'LOCAL') {
        for (const c of db.chapters(mangaId) ?? []) files.set(c.id, { target: c.url, pattern: null })
      }
      const covers: Record<string, string> = {}
      for (const [id, file] of files) {
        const first = await localPages(file.target, file.pattern).then((pages) => pages[0], () => undefined)
        if (first) covers[id] = first.src
      }
      return covers
    },
    'library.files': async (mangaId, chapterIds) => {
      const { files, bytes } = await filesOf(mangaId, chapterIds)
      return { paths: files, bytes }
    },
    'library.remove': async (mangaId, chapterIds, deleteFiles) => {
      const { manga, rows, files, folders } = await filesOf(mangaId, chapterIds)
      const failed = deleteFiles ? await trash(files, folders) : []
      // Un fichier qui n'a pas pu être effacé reste dans la bibliothèque
      if (failed.length) return { failed }

      if (!deleteFiles) {
        const skip = ignored()
        for (const row of rows) skip.add(ignoreKey(row.path, row.pattern))
        if (manga.source === 'LOCAL' && !chapterIds) skip.add(manga.url)
        db.setValue('ignoredPaths', [...skip])
      }
      for (const row of rows) db.run('DELETE FROM downloads WHERE manga_id = ? AND chapter_id = ?', mangaId, row.chapter_id)
      if (!chapterIds) {
        db.run('DELETE FROM jobs WHERE manga_id = ?', mangaId)
        db.setValue('localManga', db.value<string[]>('localManga', []).filter((id) => id !== mangaId))
        // Un manga d'une source reste suivi en ligne ; un manga fait de fichiers n'a plus rien à montrer
        if (manga.source === 'LOCAL') {
          for (const table of ['history', 'favourites', 'bookmarks']) db.run(`DELETE FROM ${table} WHERE manga_id = ?`, mangaId)
        }
      }
      ctx.emit('downloads')
      changed()
      return { failed: [] }
    },

    'updates.list': () => tracker.list(),
    'updates.check': async () => {
      const count = await tracker.check()
      ctx.emit('updates')
      return count
    },
    'updates.clear': () => {
      db.run("UPDATE tracks SET fresh = '[]'")
      ctx.emit('updates')
    },

    'suggestions.list': () => items('SELECT m.data FROM manga m JOIN suggestions s ON s.manga_id = m.id ORDER BY s.rank'),
    'suggestions.refresh': () => tracker.suggest(),

    'stats.get': (days) => {
      const since = days > 0 ? `date('now', 'localtime', '-${Math.floor(days) - 1} days')` : `'0000-00-00'`
      const total = db.get<{ ms: number; pages: number }>(
        `SELECT COALESCE(SUM(ms), 0) AS ms, COALESCE(SUM(pages), 0) AS pages FROM stats WHERE day >= ${since}`,
      )!
      return {
        totalMs: total.ms,
        totalPages: total.pages,
        days: db.all(`SELECT day, SUM(ms) AS ms FROM stats WHERE day >= ${since} GROUP BY day ORDER BY day`),
        manga: db
          .all(
            `SELECT manga_id, SUM(ms) AS ms, SUM(pages) AS pages FROM stats WHERE day >= ${since}
             GROUP BY manga_id ORDER BY ms DESC LIMIT 50`,
          )
          .map((r) => ({ manga: db.item(db.requireManga(r.manga_id)), ms: r.ms, pages: r.pages })),
      }
    },
    'stats.clear': () => {
      db.run('DELETE FROM stats')
    },

    'search.history': () => db.value<string[]>('searchHistory', []),
    'search.remember': (query) => {
      const list = db.value<string[]>('searchHistory', []).filter((q) => q !== query)
      db.setValue('searchHistory', [query, ...list].slice(0, 30))
    },

    'backup.export': async () => {
      await mkdir(ctx.backupDir, { recursive: true })
      const result = await dialog.showSaveDialog(requireWindow(), {
        defaultPath: path.join(ctx.backupDir, backupFileName()),
        filters: [{ name: t('Kotatsu backup'), extensions: ['zip'] }],
      })
      if (result.canceled || !result.filePath) return null
      await exportBackup(db, result.filePath)
      return result.filePath
    },
    'backup.import': async () => {
      const result = await dialog.showOpenDialog(requireWindow(), {
        properties: ['openFile'],
        defaultPath: existsSync(ctx.backupDir) ? ctx.backupDir : undefined,
        filters: [
          { name: t('Kotatsu backup'), extensions: ['zip', 'bk'] },
          { name: t('All files'), extensions: ['*'] },
        ],
      })
      if (result.canceled) return null
      const imported = await importBackup(db, result.filePaths[0])
      await ctx.applySettings({})
      changed()
      return imported
    },

    'settings.get': () => ctx.settings(),
    'settings.set': (patch) => ctx.applySettings(patch),

    'data.clear': async (target) => {
      if (target === 'searchHistory') db.setValue('searchHistory', [])
      if (target === 'updates') db.run("UPDATE tracks SET fresh = '[]'")
      if (target === 'covers' || target === 'pages') await rm(path.join(ctx.cacheDir, target), { recursive: true, force: true })
      if (target === 'covers') await rm(path.join(ctx.cacheDir, 'thumbs'), { recursive: true, force: true })
      if (target === 'cookies') {
        await engine().call('cookiesClear', { host: null })
        await sourceSession().clearStorageData({ storages: ['cookies'] })
      }
      if (target === 'browser') {
        await sourceSession().clearStorageData()
        await sourceSession().clearCache()
      }
      if (target === 'history') db.run('DELETE FROM history')
      if (target === 'database') {
        // Retire les fiches auxquelles plus rien ne se rattache
        const local = JSON.stringify(db.value<string[]>('localManga', []))
        db.run(
          `DELETE FROM manga WHERE id NOT IN (
             SELECT manga_id FROM history UNION SELECT manga_id FROM favourites UNION SELECT manga_id FROM bookmarks
             UNION SELECT manga_id FROM scrobbles
             UNION SELECT manga_id FROM downloads UNION SELECT manga_id FROM jobs UNION SELECT manga_id FROM stats
             UNION SELECT value FROM json_each(?))`,
          local,
        )
      }
      changed()
    },

    'app.info': async () => ({
      version: app.getVersion(),
      parsersRevision: engine().revision,
      dataDir: app.getPath('userData'),
      cacheDir: ctx.cacheDir,
      backupDir: ctx.backupDir,
      cacheBytes: {
        covers: await cacheSize(path.join(ctx.cacheDir, 'covers')),
        pages: await cacheSize(path.join(ctx.cacheDir, 'pages')),
      },
      hasPassword: !!db.value('password', ''),
      platform: process.platform,
    }),
    'app.openExternal': async (url) => {
      if (/^https?:\/\//i.test(url)) await shell.openExternal(url)
    },
    'app.openFolder': async (which) => {
      const dir = { data: app.getPath('userData'), cache: ctx.cacheDir, backups: ctx.backupDir }[which]
      if (!dir) return
      await mkdir(dir, { recursive: true })
      await shell.openPath(dir)
    },
    'app.copy': (text) => clipboard.writeText(text),
    'app.pickDirectory': async () => {
      const result = await dialog.showOpenDialog(requireWindow(), { properties: ['openDirectory', 'createDirectory'] })
      return result.canceled ? null : result.filePaths[0]
    },
    'app.fullscreen': (value) => {
      ctx.window()?.setFullScreen(value)
    },
    'app.keepAwake': (value) => {
      if (value && blocker === null) blocker = powerSaveBlocker.start('prevent-display-sleep')
      if (!value && blocker !== null) {
        powerSaveBlocker.stop(blocker)
        blocker = null
      }
    },
    'app.setPassword': (current, next) => {
      const stored = db.value('password', '')
      if (stored && !checkPassword(current, stored)) return false
      db.setValue('password', next ? hashPassword(next) : '')
      return true
    },
    'app.unlock': async (password) => {
      const ok = checkPassword(password, db.value('password', ''))
      if (ok) ctx.lock.locked = false
      // Freine les essais en série
      else await new Promise((resolve) => setTimeout(resolve, 800))
      return ok
    },
    'app.locked': () => ctx.lock.locked,
    'app.locale': () => getLocale(),
    'browser.resolve': async (error: AppError) => {
      if (!error.url) return false
      const userAgent = error.userAgent ?? ctx.userAgent
      if (error.type === 'cloudflare') {
        const { solved, cookies } = await solveChallenge(error.url, userAgent, ctx.window())
        await engine().call('cookiesImport', { cookies, source: error.source, userAgent })
        return solved
      }
      const cookies = await browse(error.url, userAgent, ctx.window())
      await engine().call('cookiesImport', { cookies })
      return true
    },
    'browser.open': async (url) => {
      if (!/^https?:\/\//i.test(url)) return
      const cookies = await browse(url, ctx.userAgent, ctx.window())
      await engine().call('cookiesImport', { cookies })
    },
  }
}
