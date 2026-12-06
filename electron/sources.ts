// Accès aux sources à travers le moteur, avec repli sur ce qui est enregistré sur le disque.
import type { Chapter, Manga, MangaFilter, MangaPrefs, ReaderPage, Settings, Source } from '../shared/types'
import type { Database } from './db'
import type { Engine } from './engine'
import { mergeChapters } from './names'
import { localPages, scanLocal } from './local'
import { t } from '../shared/i18n.ts'

export class Sources {
  private catalog: Omit<Source, 'pinned' | 'enabled' | 'usedAt'>[] | null = null

  constructor(
    private readonly db: Database,
    private readonly engine: () => Engine,
    private readonly settings: () => Settings,
  ) {}

  async list(): Promise<Source[]> {
    this.catalog ??= await this.engine().call('sources')
    const state = new Map(this.db.all('SELECT * FROM sources').map((r) => [r.name, r]))
    return this.catalog!.map((source) => ({
      ...source,
      pinned: !!state.get(source.name)?.pinned,
      enabled: !!state.get(source.name)?.enabled,
      usedAt: state.get(source.name)?.used_at ?? 0,
    }))
  }

  isHidden(manga: Manga): boolean {
    return this.settings().disableNsfw && manga.contentRating === 'ADULT'
  }

  async search(source: string, offset: number, order: string | null, filter: MangaFilter): Promise<Manga[]> {
    const found = await this.engine().call<Manga[]>('list', { source, offset, order, filter })
    this.db.transaction(() => found.forEach((m) => this.db.saveManga(m)))
    // Pas de filtrage ici : le décalage de la page suivante compte tout ce que la source a renvoyé
    return found
  }

  /** Recharge la fiche et ses chapitres depuis la source, et l'enregistre. */
  async refresh(id: string): Promise<Manga> {
    const known = this.db.requireManga(id)
    let fresh: Manga | null
    if (known.source === 'LOCAL') {
      fresh = await scanLocal(known.url)
      if (!fresh) throw new Error(t('Files not found'))
      // Le titre choisi à l'import l'emporte sur le nom du fichier
      fresh.title = known.title
    } else {
      fresh = await this.engine().call<Manga>('details', { manga: known })
    }
    // Un chapitre téléchargé reste lisible même si la source l'a retiré
    const downloaded = new Set(
      this.db.all<{ chapter_id: string }>('SELECT chapter_id FROM downloads WHERE manga_id = ?', id).map((r) => r.chapter_id),
    )
    const kept = (this.db.chapters(id) ?? []).filter((c) => downloaded.has(c.id))
    // L'identifiant reste celui sous lequel la bibliothèque connaît le manga
    const manga = { ...fresh, id, chapters: mergeChapters(fresh.chapters ?? [], kept) }
    this.db.saveManga(manga)
    return manga
  }

  async chapters(id: string): Promise<Chapter[]> {
    return this.db.chapters(id) ?? (await this.refresh(id)).chapters!
  }

  async pages(manga: Manga, chapter: Chapter): Promise<ReaderPage[]> {
    const downloaded = this.db.get<{ path: string; pattern: string | null }>(
      'SELECT path, pattern FROM downloads WHERE manga_id = ? AND chapter_id = ?',
      manga.id,
      chapter.id,
    )
    if (downloaded) {
      const pages = await localPages(downloaded.path, downloaded.pattern).catch(() => [])
      if (pages.length) return pages
    }
    if (manga.source === 'LOCAL') return localPages(chapter.url)
    const pages = await this.engine().call<{ id: string; url: string }[]>('pages', {
      source: manga.source,
      chapter,
    })
    const source = encodeURIComponent(manga.source)
    return pages.map((p) => ({
      id: p.id,
      url: p.url,
      src: `kimg://page/?s=${source}&i=${p.id}&u=${encodeURIComponent(p.url)}`,
    }))
  }

  setPrefs(id: string, prefs: MangaPrefs): void {
    this.db.setPrefs(id, prefs)
  }
}
