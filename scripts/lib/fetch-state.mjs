// GitHub fetch cursor, kept per watched repo.
//
// data/github-fetch-state.json:
//   { "repos": { "<owner/repo>": { "cursor": ISO8601, "caught_up_at": ISO8601 | null } } }
//
// cursor        updated_at of the newest thread already fetched; the next run asks GitHub for
//               threads updated since then (threads come oldest first, so a cut-off run
//               resumes where it stopped).
// caught_up_at  when a run last reached the end of the repo's thread list. A repo without it
//               is still being backfilled; its benchmarks have no health baseline yet.
//
// A repo in the watch map without an entry is new: it is backfilled from its first thread over
// as many runs as the per-run backfill budget needs, so adding a repo needs no manual fetch.

export function readRepoStates(state) {
  if (state.repos) return state.repos
  if (state.last_synced_at) {
    throw new Error('Fetch state uses the old single cursor (last_synced_at). Convert it to per-repo "repos" entries first.')
  }
  return {}
}

// A repo is backfilling until a run reaches the end of its thread list. Backfilling repos share
// the per-run backfill budget; caught-up repos are always fetched in full.
export function isBackfilling(repoState) {
  return !repoState?.caught_up_at
}

// Caught-up repos first (small deltas, never starved), then the backfill already under way,
// then new repos in watch-map order (the watch map lists new repos by priority).
export function orderRepos(watchedRepos, repoStates) {
  const caughtUp = watchedRepos.filter((repo) => !isBackfilling(repoStates[repo])).sort((a, b) => a.localeCompare(b))
  const started = watchedRepos.filter((repo) => isBackfilling(repoStates[repo]) && repoStates[repo]?.cursor)
  const fresh = watchedRepos.filter((repo) => !repoStates[repo]?.cursor)
  return [...caughtUp, ...started, ...fresh]
}

// Returned `since` null means: fetch from the repo's first thread.
export function repoSince(repoState, { sinceArg = null, fullBackfill = false } = {}) {
  if (fullBackfill) return null
  if (sinceArg) return sinceArg
  return repoState?.cursor ?? null
}

export function nextRepoState(previous, { newestUpdatedAt, reachedEnd, fetchedAt }) {
  const cursor = newestUpdatedAt || previous?.cursor || (reachedEnd ? fetchedAt : null)
  return {
    cursor,
    caught_up_at: reachedEnd ? fetchedAt : previous?.caught_up_at ?? null,
  }
}

// Benchmark health baseline: the time all of a benchmark's watched repos were last caught up.
export function benchmarkCaughtUp(watchMap, repoStates) {
  const out = new Map()
  const pending = new Set()
  for (const [repo, benchmarks] of watchMap) {
    const at = repoStates[repo]?.caught_up_at ?? null
    for (const name of benchmarks) {
      if (!at) pending.add(name)
      else if (!out.has(name) || Date.parse(at) < Date.parse(out.get(name))) out.set(name, at)
    }
  }
  for (const name of pending) out.delete(name)
  return out
}
