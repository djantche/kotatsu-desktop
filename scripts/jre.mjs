// Construit un Java réduit, embarqué dans l'application distribuée.
import { spawnSync } from 'node:child_process'
import { existsSync, rmSync } from 'node:fs'
import path from 'node:path'

const home = [process.env.JDK17_HOME, '/usr/lib/jvm/java-17-openjdk', process.env.JAVA_HOME].find((d) => d && existsSync(d))
if (!home) throw new Error('JDK 17 introuvable : définissez JDK17_HOME')
const out = path.join(import.meta.dirname, '..', 'build', 'jre')
rmSync(out, { recursive: true, force: true })
const modules = ['java.base', 'java.desktop', 'java.logging', 'java.management', 'java.naming', 'jdk.crypto.ec', 'jdk.unsupported', 'jdk.zipfs']
const result = spawnSync(
  path.join(home, 'bin', 'jlink'),
  ['--add-modules', modules.join(','), '--strip-debug', '--no-header-files', '--no-man-pages', '--output', out],
  { stdio: 'inherit' },
)
process.exit(result.status ?? 1)
