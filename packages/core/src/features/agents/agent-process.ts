import { spawn } from 'node:child_process'
import { Readable, Writable } from 'node:stream'
import { ndJsonStream, type Stream } from '@agentclientprotocol/sdk'
import type { AgentDefinition } from './types'

const STDERR_TAIL = 2_000

export interface AgentProcess {
  stream: Stream
  /** Resolves with a readable reason once the process ends or fails to start. */
  ended: Promise<string>
  kill(): void
}

/** Launches an agent speaking ACP over stdio. */
export function spawnAgent(definition: AgentDefinition, cwd: string): AgentProcess {
  const child = spawn(definition.command, [...definition.args ?? []], {
    cwd,
    env: { ...process.env, ...definition.env },
    stdio: ['pipe', 'pipe', 'pipe'],
    windowsHide: true,
    // Windows can only start `.cmd` shims such as npx through a shell. The
    // command comes from the dev server's config, never from the browser.
    shell: process.platform === 'win32',
  })

  let stderr = ''
  child.stderr.setEncoding('utf8').on('data', (chunk: string) => {
    stderr = (stderr + chunk).slice(-STDERR_TAIL)
  })
  // Writing to an agent that just died must not crash the dev server.
  child.stdin.on('error', () => {})

  const kill = (): void => {
    process.off('exit', kill)
    child.stdin.end()
    child.kill()
  }
  process.once('exit', kill)

  const ended = new Promise<string>(resolve => {
    child.once('error', error => {
      process.off('exit', kill)
      resolve(`Could not start ${definition.command}: ${error.message}`)
    })
    child.once('close', (code, signal) => {
      process.off('exit', kill)
      const reason = `${definition.name} stopped (${signal ?? `exit code ${code}`}).`
      resolve(stderr.trim() ? `${reason}\n${stderr.trim()}` : reason)
    })
  })

  return {
    stream: ndJsonStream(
      Writable.toWeb(child.stdin) as WritableStream<Uint8Array>,
      Readable.toWeb(child.stdout) as ReadableStream<Uint8Array>,
    ),
    ended,
    kill,
  }
}
