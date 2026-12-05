// Compile le moteur de sources (JDK 17 requis).
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import path from 'node:path'

const cwd = path.join(import.meta.dirname, '..', 'engine')
const windows = process.platform === 'win32'
const javaHome = [process.env.JDK17_HOME, '/usr/lib/jvm/java-17-openjdk'].find((dir) => dir && existsSync(dir))
const result = spawnSync(windows ? 'gradlew.bat' : './gradlew', ['installDist', '--console=plain', '-q'], {
  cwd,
  stdio: 'inherit',
  shell: windows,
  env: javaHome ? { ...process.env, JAVA_HOME: javaHome } : process.env,
})
process.exit(result.status ?? 1)
