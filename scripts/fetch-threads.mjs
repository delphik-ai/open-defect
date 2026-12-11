import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { normalizeRepo } from './lib/artifact-keys.mjs'
import { isBackfilling, nextRepoState, orderRepos, readRepoStates, repoSince } from './lib/fetch-state.mjs'

const root = process.cwd()
const apiBase = 'https://api.github.com'

function argValue(name) {
  const prefix = `${name}=`
  const found = process.argv.slice(2).find((arg) => arg.startsWith(prefix))
  return found ? found.slice(prefix.length) : null
}

function hasArg(name) {
  return process.argv.slice(2).includes(name)
}

function usage() {
  console.error([
    'Usage:',
    '  npm run fetch:threads -- --run=<YYMMDD_HHMMSS> --state-file=data/github-fetch-state.json',
    '  npm run fetch:threads -- --run=<YYMMDD_HHMMSS> --since=<ISO8601>',
    '  npm run fetch:threads -- --run=<YYMMDD_HHMMSS> --full-backfill',
    '',
    'The state file keeps one cursor per repo (scripts/lib/fetch-state.mjs). A watched repo is',
    'backfilled from its first thread until a run reaches its newest thread; backfilling repos',
    'share --backfill-limit threads per run (default 100). Caught-up repos are fetched in full.',
  ].join('\n'))
  process.exit(1)
}

const runId = argValue('--run')
const sinceArg = argValue('--since')
const stateFile = argValue('--state-file') || 'data/github-fetch-state.json'
const watchMapPath = argValue('--watch-map') || 'config/repo-watch-map.json'
const repoFilter = argValue('--repo')
const fullBackfill = hasArg('--full-backfill')
const skipPrDiff = hasArg('--skip-pr-diff')
const metadataOnly = hasArg('--metadata-only')
const threadLimit = Number(argValue('--limit') || 0)
const maxPages = Number(argValue('--max-pages') || 10)
const backfillLimit = Number(argValue('--backfill-limit') || 100)
const token = process.env.GITHUB_TOKEN

if (!runId || !/^\d{6}_\d{6}$/.test(runId)) usage()

function readJson(file, fallback = null) {
  try {
    return JSON.parse(readFileSync(path.resolve(file), 'utf8'))
  } catch (error) {
    if (fallback !== null && error.code === 'ENOENT') return fallback
    throw error
  }
}

function readWatchMap(file) {
  const json = readJson(file)
  return new Map(Object.entries(json).map(([repo, benchmarks]) => [
    normalizeRepo(repo),
    [...new Set(benchmarks)].sort(),
  ]))
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

// How long to wait before retrying a rate-limited response, or null if it is not one.
function rateLimitWait(res) {
  if (res.status !== 403 && res.status !== 429) return null
  const retryAfter = Number(res.headers.get('retry-after'))
  if (retryAfter > 0) return retryAfter * 1000
  if (res.headers.get('x-ratelimit-remaining') !== '0') return null
  return Math.max(Number(res.headers.get('x-ratelimit-reset')) * 1000 - Date.now(), 0) + 5000
}

// Threads are written only when the whole fetch ends, so a rate limit or a passing network or
// server error is waited out instead of failing the run.
async function gh(url, opts = {}) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(opts.headers || {}),
  }
  for (let attempt = 1; ; attempt += 1) {
    let res
    try {
      res = await fetch(url.startsWith('http') ? url : `${apiBase}${url}`, { ...opts, headers })
    } catch (error) {
      if (attempt >= 4) throw error
      await sleep(2 ** attempt * 1000)
      continue
    }
    if (res.ok) return res
    const wait = rateLimitWait(res)
    if (wait !== null) {
      console.log(`[fetch] GitHub rate limit, waiting ${Math.ceil(wait / 1000)}s`)
      await sleep(wait)
      continue
    }
    if (res.status >= 500 && attempt < 4) {
      await sleep(2 ** attempt * 1000)
      continue
    }
    const body = await res.text()
    throw new Error(`GitHub ${res.status} ${url}: ${body.slice(0, 500)}`)
  }
}

async function ghPaginate(url, pages, maxItems = Infinity) {
  let next = url
  const out = []
  for (let page = 0; next && page < pages && out.length < maxItems; page += 1) {
    const res = await gh(next)
    out.push(...await res.json())
    const link = res.headers.get('link') || ''
    const match = link.match(/<([^>]+)>;\s*rel="next"/)
    next = match ? match[1] : null
  }
  // reachedEnd: GitHub had nothing after the last item kept.
  return { items: out.slice(0, maxItems), reachedEnd: !next && out.length <= maxItems }
}

async function fetchDiff(repo, number) {
  if (skipPrDiff) return null
  try {
    return await (await gh(`/repos/${repo}/pulls/${number}`, { headers: { Accept: 'application/vnd.github.v3.diff' } })).text()
  } catch (error) {
    // 406: too many files for a diff; 5xx left after retries: GitHub cannot render this diff.
    if (!/GitHub (406|5\d\d) /.test(String(error.message || ''))) throw error
    const { items: files } = await ghPaginate(`/repos/${repo}/pulls/${number}/files?per_page=100`, 10)
    return [
      'Diff omitted by GitHub because it exceeded the maximum file count.',
      `Changed files fetched via pulls/{pull_number}/files: ${files.length}`,
      '',
      ...files.map((file) => [
        `--- ${file.filename}`,
        `status=${file.status} additions=${file.additions} deletions=${file.deletions} changes=${file.changes}`,
        file.patch ? file.patch.slice(0, 4000) : '(patch omitted by GitHub)',
      ].join('\n')),
    ].join('\n\n')
  }
}

async function buildThread(repo, issue) {
  const sourceType = issue.pull_request ? 'github_pr' : 'github_issue'
  const comments = metadataOnly || issue.comments === 0 ? [] : (await ghPaginate(`/repos/${repo}/issues/${issue.number}/comments?per_page=100`, 5)).items
  const linkedPrDiff = sourceType === 'github_pr' && !metadataOnly ? await fetchDiff(repo, issue.number) : null

  return {
    source_url: issue.html_url,
    repo,
    source_type: sourceType,
    github_number: issue.number,
    title: issue.title || '',
    body: issue.body || '',
    comments: comments.map((comment) => ({
      url: comment.html_url,
      user: comment.user?.login || null,
      created_at: comment.created_at,
      updated_at: comment.updated_at,
      body: comment.body || '',
    })),
    linked_pr_diff: linkedPrDiff,
    github_state: issue.state || '',
    github_created_at: issue.created_at || null,
    github_updated_at: issue.updated_at || null,
  }
}

const watchMap = readWatchMap(watchMapPath)
const state = readJson(stateFile, {})
const repoStates = readRepoStates(state)
const watched = [...watchMap.keys()].filter((repo) => !repoFilter || repo === normalizeRepo(repoFilter))
if (!sinceArg && !fullBackfill && !state.repos) {
  throw new Error(`Missing fetch state ${stateFile}. Provide --since=<ISO8601>, --full-backfill, or an existing state file.`)
}

const threads = []
const fetchedAt = new Date().toISOString()
const nextStates = { ...repoStates }
let backfillLeft = backfillLimit

for (const repo of orderRepos(watched, repoStates)) {
  const since = repoSince(repoStates[repo], { sinceArg, fullBackfill })
  const backfilling = isBackfilling(repoStates[repo])
  let budget = threadLimit ? threadLimit - threads.length : Infinity
  if (backfilling) budget = Math.min(budget, backfillLeft)
  if (budget <= 0) {
    console.log(`[fetch] ${repo} skipped (${backfilling ? 'backfill budget' : 'thread limit'} used up)`)
    continue
  }
  const sinceParam = since ? `&since=${encodeURIComponent(since)}` : ''
  const { items: issues, reachedEnd } = await ghPaginate(`/repos/${repo}/issues?state=all${sinceParam}&sort=updated&direction=asc&per_page=100`, maxPages, budget)
  let newestUpdatedAt = null
  for (const issue of issues) {
    const thread = await buildThread(repo, issue)
    threads.push(thread)
    if (!newestUpdatedAt || thread.github_updated_at > newestUpdatedAt) newestUpdatedAt = thread.github_updated_at
  }
  if (backfilling) backfillLeft -= issues.length
  nextStates[repo] = nextRepoState(repoStates[repo], { newestUpdatedAt, reachedEnd, fetchedAt })
  console.log(`[fetch] ${repo} fetched=${issues.length}${backfilling ? ' (backfill)' : ''}${reachedEnd ? '' : ' (continues next run)'}`)
}

const outDir = path.join(root, 'data', 'raw', runId)
mkdirSync(outDir, { recursive: true })
writeFileSync(path.join(outDir, 'threads.json'), `${JSON.stringify(threads, null, 2)}\n`)
const sortedStates = Object.fromEntries(Object.entries(nextStates).sort(([a], [b]) => a.localeCompare(b)))
writeFileSync(path.join(outDir, 'next-fetch-state.json'), `${JSON.stringify({ repos: sortedStates }, null, 2)}\n`)

console.log(`Fetched ${threads.length} thread(s) into ${path.relative(root, path.join(outDir, 'threads.json'))}`)
