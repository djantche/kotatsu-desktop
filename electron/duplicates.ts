// Fusionne les fiches « fichier anonyme » avec le manga auquel leurs fichiers appartiennent vraiment.
import path from 'node:path'
import type { Database } from './db'
import { cleanTitle } from './names'

interface Download {
  manga_id: string
  chapter_id: string
  path: string
}

/**
 * Un dossier ou une archive ajouté avant qu'on sache lire son index a donné une fiche LOCAL en double.
 * Historique, favoris, signets et statistiques passent à la vraie fiche, puis le doublon disparaît.
 */
export function mergeDuplicates(db: Database): number {
  let merged = 0
  for (const row of db.all<{ id: string; data: string; alias: string | null }>("SELECT id, data, alias FROM manga WHERE source = 'LOCAL'")) {
    const url: string = JSON.parse(row.data).url ?? ''
    const target = url.split('\u0000')[0]
    if (!target) continue
    const under = db.all<Download>(
      `SELECT d.manga_id, d.chapter_id, d.path FROM downloads d JOIN manga m ON m.id = d.manga_id
       WHERE m.source != 'LOCAL' AND (d.path = ?1 OR substr(d.path, 1, ?2) = ?3)`,
      target,
      target.length + 1,
      target + path.sep,
    )
    // Un dossier qui contient plusieurs mangas n'est le doublon d'aucun
    const owners = [...new Set(under.map((d) => d.manga_id))]
    if (owners.length !== 1) continue
    db.transaction(() => move(db, row.id, owners[0], under, row.alias))
    merged++
  }
  return merged
}

function move(db: Database, from: string, to: string, files: Download[], alias: string | null): void {
  const order = db.chapters(to)?.map((c) => c.id) ?? []
  const sorted = [...files].sort((a, b) => order.indexOf(a.chapter_id) - order.indexOf(b.chapter_id))
  const locals = db.chapters(from) ?? []
  // Le chapitre correspondant est celui qui vient du même fichier
  const equivalent = (chapterId: string): string => {
    const file = locals.find((c) => c.id === chapterId)?.url.split('\u0000')[0]
    return (sorted.find((d) => d.path === file) ?? sorted[0]).chapter_id
  }

  const history = db.history(from)
  const current = db.history(to)
  if (history && (!current || current.updatedAt < history.updatedAt)) {
    db.saveHistory({ ...history, mangaId: to, chapterId: equivalent(history.chapterId), chapters: Math.max(order.length, 1) })
    db.run('UPDATE history SET updated_at = ? WHERE manga_id = ?', history.updatedAt, to)
  }
  db.run('INSERT OR IGNORE INTO favourites SELECT ?, category_id, created_at FROM favourites WHERE manga_id = ?', to, from)
  for (const b of db.bookmarks(from)) db.addBookmark({ ...b, mangaId: to, chapterId: equivalent(b.chapterId) })
  db.run(
    `INSERT INTO stats SELECT ?, day, ms, pages FROM stats WHERE manga_id = ?
     ON CONFLICT(manga_id, day) DO UPDATE SET ms = ms + excluded.ms, pages = pages + excluded.pages`,
    to,
    from,
  )
  db.run('UPDATE OR IGNORE scrobbles SET manga_id = ? WHERE manga_id = ?', to, from)
  if (alias) db.run('UPDATE manga SET alias = COALESCE(alias, ?) WHERE id = ?', alias, to)
  db.run('DELETE FROM manga WHERE id = ?', from)
  db.setValue('localManga', db.value<string[]>('localManga', []).filter((id) => id !== from))
}

/** Les noms de fichiers restés tels quels (« Mon_Manga ») deviennent des titres lisibles. */
export function tidyLocalTitles(db: Database): void {
  for (const row of db.all<{ id: string; data: string }>("SELECT id, data FROM manga WHERE source = 'LOCAL'")) {
    const data = JSON.parse(row.data)
    if (!data.title.includes('_')) continue
    db.run('UPDATE manga SET data = ? WHERE id = ?', JSON.stringify({ ...data, title: cleanTitle(data.title) }), row.id)
  }
}
