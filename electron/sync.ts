// Index de la bibliothèque locale : une empreinte par dossier ou archive suffit à savoir s'il faut relire.
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { readdir, stat } from 'node:fs/promises'
import path from 'node:path'
import { ARCHIVE } from './local'

/**
 * Empreinte d'un manga sur le disque, sans ouvrir aucune archive.
 * Un dossier change d'empreinte quand un fichier ou un sous-dossier direct est ajouté, retiré ou modifié.
 */
export async function signature(target: string): Promise<string | null> {
  const info = await stat(target).catch(() => null)
  if (!info) return null
  if (!info.isDirectory()) return `${info.size}:${Math.round(info.mtimeMs)}`
  const hash = createHash('sha1').update(String(Math.round(info.mtimeMs)))
  const entries = (await readdir(target).catch(() => [] as string[])).sort()
  for (const name of entries) {
    const child = await stat(path.join(target, name)).catch(() => null)
    if (child) hash.update(`\n${name}:${child.isDirectory() ? 'd' : child.size}:${Math.round(child.mtimeMs)}`)
  }
  return hash.digest('hex')
}

/** Ce qu'un dossier de bibliothèque contient au premier niveau : un manga par dossier ou par archive. */
export async function topEntries(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => [])
  return entries
    .filter((e) => !e.name.startsWith('.') && (e.isDirectory() || (e.isFile() && ARCHIVE.test(e.name))))
    .map((e) => path.join(dir, e.name))
}

/**
 * Un fichier absent n'est réellement disparu que si son disque est là : un disque débranché
 * ne doit pas vider la bibliothèque. Le dossier qui contient son dossier sert de témoin.
 */
export function reachable(file: string, exists: (p: string) => boolean = existsSync): boolean {
  const witness = path.dirname(path.dirname(file))
  return witness !== path.dirname(witness) && exists(witness)
}
