import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createPageQueries } from './query'
import type { PageQuery, PageReply } from './tools'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

type Answer = PageReply extends infer R ? R extends PageReply ? Omit<R, 'id'> : never : never

it.each<{ name: string; replies: Answer[]; waitMs: number; expected: string }>([
  { name: 'the first answer', replies: [{ status: 'done', value: 'a' }, { status: 'done', value: 'b' }], waitMs: 0, expected: 'a' },
  { name: 'a failure', replies: [{ status: 'failed', message: 'No such component' }], waitMs: 0, expected: 'No such component' },
  { name: 'no page', replies: [], waitMs: 10_000, expected: 'The app page did not answer. Is it open in a browser?' },
])('reports $name', async ({ replies, waitMs, expected }) => {
  let query: PageQuery | undefined
  const queries = createPageQueries(sent => { query = sent })
  let outcome: unknown = 'waiting'
  void queries.ask('list_components', {}).then(value => { outcome = value }, error => { outcome = error.message })
  for (const reply of replies) queries.reply({ ...reply, id: query!.id } as PageReply)
  await vi.advanceTimersByTimeAsync(waitMs)
  expect(outcome).toBe(expected)
})

it('repeats a question until a page picks it up', async () => {
  const sent: string[] = []
  const queries = createPageQueries(({ id }) => { sent.push(id) })
  const answer = queries.ask('list_components', {})
  await vi.advanceTimersByTimeAsync(1_000)
  expect(sent).toEqual([sent[0], sent[0], sent[0]])
  queries.reply({ id: sent[0]!, status: 'done', value: 'late' })
  await expect(answer).resolves.toBe('late')
  await vi.advanceTimersByTimeAsync(5_000)
  expect(sent).toHaveLength(3)
})
