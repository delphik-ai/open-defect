import assert from 'node:assert/strict'
import { test } from 'node:test'
import { benchmarkCaughtUp, isBackfilling, nextRepoState, orderRepos, readRepoStates, repoSince } from './fetch-state.mjs'

test('old single-cursor state must be converted, empty state means every repo is new', () => {
  assert.throws(() => readRepoStates({ last_synced_at: '2026-10-13T20:59:35Z' }), /old single cursor/)
  assert.deepEqual(readRepoStates({}), {})
})

test('caught-up repos first, then the backfill under way, then new repos in watch-map order', () => {
  const states = {
    'b/known': { cursor: 't1', caught_up_at: 't1' },
    'z/known': { cursor: 't2', caught_up_at: 't2' },
    'm/halfway': { cursor: 't0', caught_up_at: null },
  }
  assert.deepEqual(orderRepos(['z/known', 'q/new', 'm/halfway', 'b/known', 'a/new'], states),
    ['b/known', 'z/known', 'm/halfway', 'q/new', 'a/new'])
  assert.equal(isBackfilling(states['m/halfway']), true)
  assert.equal(isBackfilling(undefined), true)
  assert.equal(isBackfilling(states['b/known']), false)
})

test('a priority list orders the backfilling repos; caught-up repos and unlisted ones keep their place', () => {
  const states = {
    'b/known': { cursor: 't1', caught_up_at: 't1' },
    'm/halfway': { cursor: 't0', caught_up_at: null },
  }
  assert.deepEqual(orderRepos(['q/new', 'm/halfway', 'b/known', 'a/new', 'c/new'], states, ['a/new', 'b/known', 'm/halfway']),
    ['b/known', 'a/new', 'm/halfway', 'q/new', 'c/new'])
})

test('since: flags override the stored cursor; a new repo starts from its first thread', () => {
  assert.equal(repoSince({ cursor: 't1' }), 't1')
  assert.equal(repoSince(undefined), null)
  assert.equal(repoSince({ cursor: 't1' }, { sinceArg: 't0' }), 't0')
  assert.equal(repoSince({ cursor: 't1' }, { fullBackfill: true }), null)
})

test('next state: cut-off backfill keeps going, finished fetch marks caught up', () => {
  const at = '2026-12-11T00:00:00Z'
  assert.deepEqual(nextRepoState(undefined, { newestUpdatedAt: '2025-01-01T00:00:00Z', reachedEnd: false, fetchedAt: at }),
    { cursor: '2025-01-01T00:00:00Z', caught_up_at: null })
  assert.deepEqual(nextRepoState({ cursor: '2025-01-01T00:00:00Z', caught_up_at: null }, { newestUpdatedAt: '2026-12-10T00:00:00Z', reachedEnd: true, fetchedAt: at }),
    { cursor: '2026-12-10T00:00:00Z', caught_up_at: at })
  // nothing new since the cursor: cursor stays, catch-up time moves
  assert.deepEqual(nextRepoState({ cursor: 't1', caught_up_at: 't0' }, { newestUpdatedAt: null, reachedEnd: true, fetchedAt: at }),
    { cursor: 't1', caught_up_at: at })
  // empty repo
  assert.deepEqual(nextRepoState(undefined, { newestUpdatedAt: null, reachedEnd: true, fetchedAt: at }),
    { cursor: at, caught_up_at: at })
})

test('a benchmark has a baseline only when every repo it is watched through is caught up', () => {
  const watch = new Map([
    ['a/one', ['bench-a', 'bench-b']],
    ['a/two', ['bench-b']],
    ['a/three', ['bench-c']],
  ])
  const states = {
    'a/one': { cursor: 'x', caught_up_at: '2026-12-10T00:00:00Z' },
    'a/two': { cursor: 'x', caught_up_at: '2026-12-09T00:00:00Z' },
    'a/three': { cursor: 'x', caught_up_at: null },
  }
  assert.deepEqual([...benchmarkCaughtUp(watch, states)].sort(), [
    ['bench-a', '2026-12-10T00:00:00Z'],
    ['bench-b', '2026-12-09T00:00:00Z'],
  ])
})
