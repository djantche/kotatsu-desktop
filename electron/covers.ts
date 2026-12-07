// Couvertures gardées sur le disque : choisies par l'utilisateur, reprises d'une autre fiche, ou copiées au
// premier téléchargement pour que la fiche s'affiche sans connexion.
import { createHash } from 'node:crypto'
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { Manga } from '../shared/types'
import type { Database } from './db'
import { fileUrl } from './local'

const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/avif': 'avif',
}

export type CoverKind = 'custom' | 'saved'

const prefix = (mangaId: string, kind: CoverKind) => `${mangaId.replace(/[^\w-]/g, '_')}-${kind}-`

/** Écrit l'image et rend son URL kimg ; l'ancienne image du même genre est effacée. */
export async function storeCover(dir: string, mangaId: string, kind: CoverKind, data: Buffer, mime: string): Promise<string> {
  const extension = EXTENSIONS[mime]
  if (!extension) throw new Error('Unsupported image')
  await mkdir(dir, { recursive: true })
  const start = prefix(mangaId, kind)
  // Le contenu dans le nom : une nouvelle image a une nouvelle adresse, et le cache des miniatures suit
  const file = path.join(dir, `${start}${createHash('sha1').update(data).digest('hex').slice(0, 12)}.${extension}`)
  await writeFile(file, data)
  for (const name of await readdir(dir)) {
    if (name.startsWith(start) && path.join(dir, name) !== file) await rm(path.join(dir, name), { force: true })
  }
  return fileUrl(file)
}

export async function removeCovers(dir: string, mangaId: string, kind: CoverKind): Promise<void> {
  const start = prefix(mangaId, kind)
  for (const name of await readdir(dir).catch(() => [])) {
    if (name.startsWith(start)) await rm(path.join(dir, name), { force: true })
  }
}

/** Copie la couverture du site d'un manga téléchargé ; une erreur réseau laisse l'ancienne copie en place. */
export async function keepCover(
  db: Database,
  dir: string,
  manga: Manga,
  load: (src: string) => Promise<{ data: Buffer; mime: string }>,
): Promise<void> {
  const url = manga.largeCoverUrl ?? manga.coverUrl
  if (manga.source === 'LOCAL' || !url || url.startsWith('kimg:')) return
  const { data, mime } = await load(`kimg://cover/?s=${encodeURIComponent(manga.source)}&u=${encodeURIComponent(url)}`)
  const savedCover = await storeCover(dir, manga.id, 'saved', data, mime)
  db.setCustom(manga.id, { savedCover })
}
