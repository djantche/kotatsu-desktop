import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { createInterface } from 'node:readline'
import type { AppError } from '../shared/types'
import { t, tx } from '../shared/i18n.ts'

export class EngineError extends Error {
  constructor(readonly info: AppError) {
    super(info.message)
  }
}

type HostHandler = (method: string, params: any) => Promise<unknown>

export interface EngineOptions {
  libDir: string
  javaHome?: string
  init: { dataDir: string; cacheDir: string; userAgent: string; locales: string[] }
  network: () => Record<string, unknown>
  onHostCall: HostHandler
}

/** Processus Java qui fait tourner les parsers. Relancé à la demande s'il s'arrête. */
/** Les messages du moteur sont en anglais ; « Host not found » porte en plus le nom de l'hôte. */
function translated(message: string | undefined): string {
  const host = message?.match(/^Host not found: (.*)$/)
  return host ? t('Host not found: {host}', { host: host[1] }) : tx(message ?? '')
}

export class Engine {
  private child: ChildProcessWithoutNullStreams | null = null
  private starting: Promise<void> | null = null
  private readonly pending = new Map<number, { resolve: (v: any) => void; reject: (e: Error) => void }>()
  private nextId = 0
  private stderrTail = ''
  revision = ''

  constructor(private readonly options: EngineOptions) {}

  async call<T = any>(method: string, params: Record<string, unknown> = {}): Promise<T> {
    await this.start()
    return this.send<T>(method, params)
  }

  start(): Promise<void> {
    this.starting ??= this.boot().catch((error) => {
      this.starting = null
      this.stop()
      throw error
    })
    return this.starting
  }

  stop(): void {
    this.child?.stdin.end()
    this.child?.kill()
    this.child = null
    this.starting = null
  }

  private async boot(): Promise<void> {
    const { libDir, javaHome } = this.options
    if (!existsSync(libDir)) {
      throw new EngineError({ type: 'error', message: t('Engine not found ({dir}). Run “npm run engine”.', { dir: libDir }) })
    }
    const executable = process.platform === 'win32' ? 'java.exe' : 'java'
    const java = javaHome ? path.join(javaHome, 'bin', executable) : executable
    const child = spawn(java, [
      '-Djava.awt.headless=true',
      '-Dfile.encoding=UTF-8',
      '-Xmx768m',
      '-cp',
      path.join(libDir, '*'),
      'desktop.MainKt',
    ])
    this.child = child
    child.stderr.on('data', (data: Buffer) => {
      this.stderrTail = (this.stderrTail + data.toString()).slice(-4000)
    })
    child.stdin.on('error', () => {})
    const fail = (message: string) => {
      if (this.child !== child) return
      this.child = null
      this.starting = null
      for (const { reject } of this.pending.values()) reject(new EngineError({ type: 'error', message }))
      this.pending.clear()
    }
    child.on('error', (error) => fail(t('Could not start Java: {message}', { message: error.message })))
    child.on('exit', (code) => fail(`${t('The engine stopped (code {code}).', { code: String(code) })} ${this.stderrTail.slice(-600)}`))
    createInterface({ input: child.stdout }).on('line', (line) => this.onLine(line))

    const result = await this.send<{ revision: string }>('init', this.options.init)
    this.revision = result.revision
    await this.send('setNetwork', this.options.network())
  }

  private send<T>(method: string, params: object): Promise<T> {
    const child = this.child
    if (!child) return Promise.reject(new EngineError({ type: 'error', message: t('Engine stopped') }))
    const id = ++this.nextId
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      child.stdin.write(JSON.stringify({ id, method, params }) + '\n')
    })
  }

  private onLine(line: string): void {
    let message: any
    try {
      message = JSON.parse(line)
    } catch {
      return
    }
    if (message.call) {
      this.options.onHostCall(message.method, message.params).then(
        (result) => this.child?.stdin.write(JSON.stringify({ reply: message.call, result }) + '\n'),
        (error) => this.child?.stdin.write(JSON.stringify({ reply: message.call, error: String(error) }) + '\n'),
      )
      return
    }
    const waiting = this.pending.get(message.id)
    if (!waiting) return
    this.pending.delete(message.id)
    if (message.error) waiting.reject(new EngineError({ ...message.error, message: translated(message.error.message) }))
    else waiting.resolve(message.result)
  }
}
