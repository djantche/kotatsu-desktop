// Où l'application range ses fichiers, sur Linux comme sur Windows.
import path from 'node:path'

/**
 * La configuration suit le dossier standard d'Electron (~/.config, %APPDATA%).
 * Le cache, lui, ne doit ni se synchroniser ni se sauvegarder avec le profil.
 */
export function cacheRoot(appName: string, platform: string, env: Record<string, string | undefined>, home: string): string {
  if (platform === 'win32') {
    const base = env.LOCALAPPDATA || path.win32.join(home, 'AppData', 'Local')
    return path.win32.join(base, appName, 'Cache')
  }
  if (platform === 'darwin') return path.posix.join(home, 'Library', 'Caches', appName)
  return path.posix.join(env.XDG_CACHE_HOME || path.posix.join(home, '.cache'), appName)
}

/** Dossiers visibles de l'utilisateur, dans ses Documents (localisés par le système). */
export const userDirs = (documents: string, join: (...parts: string[]) => string = path.join) => ({
  downloads: join(documents, 'Kotatsu'),
  backups: join(documents, 'Kotatsu', 'Sauvegardes'),
})
