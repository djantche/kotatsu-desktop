// Que mettre à la corbeille pour effacer les fichiers d'un manga, sans emporter autre chose.
import nodePath from 'node:path'

/** Fichiers qui n'ont de sens qu'avec le manga qu'ils accompagnent. */
const COMPANION = /^(index\.json|cover(\.\w+)?|\.nomedia|thumbs\.db|desktop\.ini|\.ds_store)$/i

export interface TrashPlan {
  /** Fichiers à effacer */
  files: string[]
  /** Dossiers propres au manga : emportés entiers s'il n'y reste rien d'autre */
  folders: string[]
  /** Dossiers qui ne doivent jamais disparaître (bibliothèques, dossier personnel) */
  protectedDirs: string[]
}

export function trashTargets(
  { files, folders, protectedDirs }: TrashPlan,
  list: (dir: string) => string[],
  path: typeof nodePath = nodePath,
): string[] {
  const targets = new Set(files)
  const guarded = new Set(protectedDirs.filter(Boolean).map((d) => path.resolve(d)))
  const roots = folders.map((d) => path.resolve(d))
  const owned = (dir: string) => roots.some((r) => dir === r || dir.startsWith(r + path.sep))
  const depth = (p: string) => p.split(path.sep).length

  // Des plus profonds vers la racine : un dossier vidé peut à son tour vider son parent
  const queue = new Set([...targets].map((f) => path.dirname(f)))
  while (queue.size) {
    const dir = [...queue].sort((a, b) => depth(b) - depth(a))[0]
    queue.delete(dir)
    const resolved = path.resolve(dir)
    if (!owned(resolved) || guarded.has(resolved) || path.dirname(resolved) === resolved) continue
    const entries = list(dir)
    if (!entries.every((name) => targets.has(path.join(dir, name)) || COMPANION.test(name))) continue
    for (const name of entries) targets.delete(path.join(dir, name))
    targets.add(dir)
    queue.add(path.dirname(dir))
  }
  return [...targets]
}
