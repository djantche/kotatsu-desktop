// File de téléchargement : un chapitre à la fois, quelques pages en parallèle.
import { createWriteStream } from 'node:fs'
import { mkdir, rename, rm, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { pipeline } from 'node:stream/promises'
import { ZipFile } from 'yazl'
import type { Chapter, DownloadJob, DownloadStatus, Manga, ReaderPage, Settings } from '../shared/types'
import type { Database } from './db'
import type { ImageData } from './images'
import { chapterLabel, safeName } from './names'
import { t } from '../shared/i18n.ts'

const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/avif': 'avif',
}

export interface DownloadDeps {
  db: Database
  settings: () => Settings
  pages: (manga: Manga, chapter: Chapter) => Promise<ReaderPage[]>
  image: (src: string) => Promise<ImageData>
  changed: () => void
}

class Stopped extends Error {}

export class Downloads {
  private active: number | null = null
  private stopRequested = false
  private current = 0

  constructor(private readonly deps: DownloadDeps) {
    deps.db.run("UPDATE jobs SET status = 'queued' WHERE status = 'running'")
  }

  list(): DownloadJob[] {
    const { db } = this.deps
    return db.all('SELECT * FROM jobs ORDER BY id DESC').map((row) => {
      const manga = db.requireManga(row.manga_id)
      return {
        id: row.id,
        mangaId: manga.id,
        title: db.shown(manga).title,
        cover: manga.coverUrl,
        source: manga.source,
        total: JSON.parse(row.chapters).length,
        done: row.done,
        current: row.id === this.active ? this.current : 0,
        status: row.status as DownloadStatus,
        error: row.error,
      }
    })
  }

  add(mangaId: string, chapterIds: string[]): void {
    const { db } = this.deps
    const known = new Set(
      db.all<{ chapter_id: string }>('SELECT chapter_id FROM downloads WHERE manga_id = ?', mangaId).map((r) => r.chapter_id),
    )
    const wanted = chapterIds.filter((id) => !known.has(id))
    if (!wanted.length) return
    db.run("INSERT INTO jobs (manga_id, chapters, status) VALUES (?, ?, 'queued')", mangaId, JSON.stringify(wanted))
    this.deps.changed()
    void this.pump()
  }

  pause(id: number): void {
    this.setStatus(id, 'paused')
    if (this.active === id) this.stopRequested = true
  }

  resume(id: number): void {
    this.setStatus(id, 'queued')
    void this.pump()
  }

  cancel(id: number): void {
    if (this.active === id) this.stopRequested = true
    this.deps.db.run('DELETE FROM jobs WHERE id = ?', id)
    this.deps.changed()
  }

  /** Efface définitivement des chapitres téléchargés (nettoyage après lecture). */
  async delete(mangaId: string, chapterIds: string[]): Promise<void> {
    const { db } = this.deps
    for (const chapterId of chapterIds) {
      const row = db.get<{ path: string }>('SELECT path FROM downloads WHERE manga_id = ? AND chapter_id = ?', mangaId, chapterId)
      if (!row) continue
      db.run('DELETE FROM downloads WHERE manga_id = ? AND chapter_id = ?', mangaId, chapterId)
      // Une archive peut porter plusieurs chapitres : elle reste tant que l'un d'eux en a besoin
      if (!db.get('SELECT 1 FROM downloads WHERE path = ?', row.path)) await rm(row.path, { recursive: true, force: true })
    }
    this.deps.changed()
  }

  async pump(): Promise<void> {
    if (this.active !== null) return
    const { db } = this.deps
    const job = db.get("SELECT * FROM jobs WHERE status = 'queued' ORDER BY id LIMIT 1")
    if (!job) return
    this.active = job.id
    this.stopRequested = false
    this.setStatus(job.id, 'running')
    try {
      const manga = db.requireManga(job.manga_id)
      const chapters = new Map(db.chapters(manga.id)?.map((c) => [c.id, c]) ?? [])
      const ids: string[] = JSON.parse(job.chapters)
      for (let i = job.done; i < ids.length; i++) {
        const chapter = chapters.get(ids[i])
        if (chapter) await this.chapter(manga, chapter)
        db.run('UPDATE jobs SET done = ? WHERE id = ?', i + 1, job.id)
        this.deps.changed()
      }
      this.setStatus(job.id, 'done')
    } catch (error) {
      if (!(error instanceof Stopped)) {
        db.run("UPDATE jobs SET status = 'error', error = ? WHERE id = ?", (error as Error).message, job.id)
        this.deps.changed()
      }
    } finally {
      this.active = null
      this.current = 0
      void this.pump()
    }
  }

  private setStatus(id: number, status: DownloadStatus): void {
    this.deps.db.run('UPDATE jobs SET status = ?, error = NULL WHERE id = ?', status, id)
    this.deps.changed()
  }

  private async chapter(manga: Manga, chapter: Chapter): Promise<void> {
    const { db, settings } = this.deps
    const { downloadDir, downloadFormat } = settings()
    const dir = path.join(downloadDir, safeName(`${manga.title} [${manga.source}]`))
    await mkdir(dir, { recursive: true })
    // La fin de l'identifiant distingue deux chapitres de même nom
    const name = `${safeName(chapterLabel(chapter))} (${chapter.id.slice(-6)})`
    const partial = path.join(dir, `.${name}.part`)
    await rm(partial, { recursive: true, force: true })
    await mkdir(partial)
    try {
      const pages = await this.deps.pages(manga, chapter)
      if (!pages.length) throw new Error(t('Chapter without pages'))
      const names: string[] = new Array(pages.length)
      let next = 0
      let done = 0
      let bytes = 0
      const worker = async () => {
        while (next < pages.length) {
          if (this.stopRequested) throw new Stopped()
          const index = next++
          const { data, mime } = await this.retry(() => this.deps.image(pages[index].src))
          names[index] = `${String(index + 1).padStart(4, '0')}.${EXTENSIONS[mime] ?? 'img'}`
          await writeFile(path.join(partial, names[index]), data)
          bytes += data.length
          this.current = ++done / pages.length
          this.deps.changed()
        }
      }
      const results = await Promise.allSettled([worker(), worker(), worker()])
      const failure = results.find((r) => r.status === 'rejected')
      if (failure) throw failure.reason

      let target: string
      if (downloadFormat === 'cbz') {
        target = path.join(dir, `${name}.cbz`)
        const zip = new ZipFile()
        // Les images sont déjà compressées
        for (const page of names) zip.addFile(path.join(partial, page), page, { compress: false })
        zip.end()
        await pipeline(zip.outputStream, createWriteStream(`${target}.tmp`))
        await rename(`${target}.tmp`, target)
        bytes = (await stat(target)).size
      } else {
        target = path.join(dir, name)
        await rm(target, { recursive: true, force: true })
        await rename(partial, target)
      }
      db.run(
        'INSERT OR REPLACE INTO downloads (manga_id, chapter_id, path, pages, bytes, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        manga.id,
        chapter.id,
        target,
        pages.length,
        bytes,
        Date.now(),
      )
    } finally {
      await rm(partial, { recursive: true, force: true })
    }
  }

  private async retry<T>(task: () => Promise<T>): Promise<T> {
    for (let attempt = 1; ; attempt++) {
      try {
        return await task()
      } catch (error) {
        if (attempt >= 3 || this.stopRequested) throw error
        await new Promise((resolve) => setTimeout(resolve, attempt * 1500))
      }
    }
  }
}
