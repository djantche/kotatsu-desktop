// Construit un Java réduit, embarqué dans l'application distribuée, dans build/jre/<arch>.
// Par défaut pour l'architecture de la machine ; JDK17_HOME_X64 ou JDK17_HOME_ARM64 en ajoutent une autre
// (le build macOS produit ainsi les versions Apple Silicon et Intel sur la même machine).
import { spawnSync } from 'node:child_process'
import { existsSync, rmSync } from 'node:fs'
import path from 'node:path'

const host = [process.env.JDK17_HOME, '/usr/lib/jvm/java-17-openjdk', process.env.JAVA_HOME].find((d) => d && existsSync(d))
const targets = { [process.arch]: host }
for (const arch of ['x64', 'arm64']) {
  const home = process.env[`JDK17_HOME_${arch.toUpperCase()}`]
  if (home) targets[arch] = home
}

const root = path.join(import.meta.dirname, '..', 'build', 'jre')
rmSync(root, { recursive: true, force: true })
const modules = ['java.base', 'java.desktop', 'java.logging', 'java.management', 'java.naming', 'jdk.crypto.ec', 'jdk.unsupported', 'jdk.zipfs']

for (const [arch, home] of Object.entries(targets)) {
  if (!home) throw new Error(`JDK 17 introuvable pour ${arch} : définissez JDK17_HOME`)
  // Le jlink du JDK visé produit un Java pour sa propre architecture
  const result = spawnSync(
    path.join(home, 'bin', 'jlink'),
    ['--add-modules', modules.join(','), '--strip-debug', '--no-header-files', '--no-man-pages', '--output', path.join(root, arch)],
    { stdio: 'inherit' },
  )
  if (result.status !== 0) process.exit(result.status ?? 1)
}
