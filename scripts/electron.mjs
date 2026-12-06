import { build } from 'esbuild'
import { existsSync } from 'node:fs'
import path from 'node:path'

const env = path.join(import.meta.dirname, '..', '.env')
if (existsSync(env)) process.loadEnvFile(env)

await build({
  entryPoints: ['electron/main.ts', 'electron/preload.ts'],
  outdir: 'dist-electron',
  bundle: true,
  platform: 'node',
  target: 'node24',
  format: 'cjs',
  external: ['electron'],
  // L'identifiant AniList est public ; le secret n'est jamais intégré (la connexion ne s'en sert pas)
  define: { 'process.env.ANILIST_CLIENT_ID': JSON.stringify(process.env.ANILIST_CLIENT_ID ?? '') },
  sourcemap: true,
  logLevel: 'warning',
})
