import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { normalizeRepo } from './lib/artifact-keys.mjs'
import { benchmarkCaughtUp, readRepoStates } from './lib/fetch-state.mjs'

const root = process.cwd()

function argValue(name) {
  const prefix = `${name}=`
  const found = process.argv.slice(2).find((arg) => arg.startsWith(prefix))
  return found ? found.slice(prefix.length) : null
}

const defectsDir = argValue('--defects-dir') || 'defects'
const stateFile = argValue('--state-file') || 'data/github-fetch-state.json'
const watchMapPath = argValue('--watch-map') || 'config/repo-watch-map.json'
const target = argValue('--target') || process.env.OPEN_DEFECT_SYNC_TARGET || null
const envFile = argValue('--env-file') || (target ? `.env.${target}` : null)

function loadEnvFile(file) {
  if (!file || !existsSync(file)) return
  const text = readFileSync(file, 'utf8')
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const index = line.indexOf('=')
    if (index === -1) continue
    const key = line.slice(0, index).trim()
    let value = line.slice(index + 1).trim()
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1)
    }
    if (!(key in process.env)) process.env[key] = value
  }
}

loadEnvFile(envFile)

if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY) {
  const hint = envFile ? ` in environment or ${envFile}` : ' in environment'
  throw new Error(`Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY${hint}`)
}

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) return walk(full)
    return [full]
  })
}

function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8'))
}

function gitCommit() {
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  } catch {
    return null
  }
}

async function request(method, endpoint, body = null, query = '', prefer = 'return=representation', extraHeaders = {}) {
  const url = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/${endpoint}${query}`
  const response = await fetch(url, {
    method,
    headers: {
      apikey: process.env.SUPABASE_SECRET_KEY,
      Authorization: `Bearer ${process.env.SUPABASE_SECRET_KEY}`,
      'Content-Type': 'application/json',
      Prefer: prefer,
      ...extraHeaders,
    },
    body: body === null ? undefined : JSON.stringify(body),
  })
  const text = await response.text()
  if (!response.ok) {
    throw new Error(`${method} ${endpoint}${query} failed: ${response.status} ${text}`)
  }
  return text ? JSON.parse(text) : null
}

// Insert or update in place (on the primary key), so a visitor never sees a record missing while a sync runs.
async function upsertRows(endpoint, rows, onConflict) {
  for (let i = 0; i < rows.length; i += 500) {
    await request('POST', endpoint, rows.slice(i, i + 500), `?on_conflict=${onConflict}`, 'resolution=merge-duplicates,return=minimal')
  }
}

async function getAll(endpoint, query) {
  const out = []
  for (let from = 0; ; from += 1000) {
    const rows = await request('GET', endpoint, null, query, 'count=none', { 'Range-Unit': 'items', Range: `${from}-${from + 999}` })
    out.push(...rows)
    if (rows.length < 1000) return out
  }
}

const inList = (values) => `(${values.map((v) => `"${String(v).replace(/(["\\])/g, '\\$1')}"`).join(',')})`

async function deleteIn(endpoint, column, values, extra = '') {
  for (let i = 0; i < values.length; i += 50) {
    await request('DELETE', endpoint, null, `?${column}=in.${encodeURIComponent(inList(values.slice(i, i + 50)))}${extra}`, 'return=minimal')
  }
}

// Is a record counted as a defect (curation-rules.md step 7 and Counting Rules): its verdict is defect, and it is not a
// found record whose issue threads were all closed without a fix. Records judged before 12-16 have no verdict yet.
function standingOf(artifact) {
  const verdict = artifact.verdict || 'defect'
  if (verdict !== 'defect') return verdict === 'not_defect' ? 'not_defect' : 'unverified'
  if (artifact.resolution === 'found' && artifact.issue_threads_open === false) return 'closed_unfixed'
  return artifact.resolution
}
const COUNTED = new Set(['found', 'fixing', 'fixed'])

const files = walk(path.resolve(defectsDir)).filter((file) => file.endsWith('.json')).sort()
const artifacts = files.map((file) => {
  const artifact = readJson(file)
  const artifactPath = path.relative(root, file)
  return {
    id: artifact.id,
    benchmark_name: artifact.benchmark_name,
    scope: artifact.scope,
    task_names: artifact.task_names,
    resolution: artifact.resolution,
    title: artifact.title,
    summary: artifact.summary,
    defect_type_main: artifact.defect_type_main ?? null,
    defect_type_sub: artifact.defect_type_sub ?? null,
    canonical_source_url: artifact.canonical_source_url,
    evidence_urls: artifact.evidence_urls,
    audit_level: artifact.audit_level,
    first_reported_at: artifact.first_reported_at,
    last_reviewed_at: artifact.last_reviewed_at,
    decision_note: artifact.decision_note,
    standing: standingOf(artifact),
    counted: COUNTED.has(standingOf(artifact)),
    artifact_path: artifactPath,
    artifact,
  }
})

const summary = artifacts.reduce((acc, artifact) => {
  acc.by_resolution[artifact.resolution] = (acc.by_resolution[artifact.resolution] || 0) + 1
  acc.by_standing[artifact.standing] = (acc.by_standing[artifact.standing] || 0) + 1
  acc.by_scope[artifact.scope] = (acc.by_scope[artifact.scope] || 0) + 1
  return acc
}, { by_resolution: {}, by_standing: {}, by_scope: {}, target })

const [run] = await request('POST', 'open_defect_sync_runs', {
  source_commit: gitCommit(),
  artifact_count: artifacts.length,
  status: 'running',
  summary,
})

// standing and counted need migration 20261216200000_open_defect_standing (post repository). A database without it
// (the legacy dev project gets no migrations) is synced without the two columns, so the daily run does not stop there.
let hasStanding = true
try {
  await request('GET', 'open_defect_artifacts', null, '?select=standing&limit=1')
} catch (error) {
  if (!/standing/.test(String(error.message))) throw error
  hasStanding = false
  console.warn('open_defect_artifacts has no standing column (migration 20261216200000 not applied): syncing without standing and counted')
  for (const artifact of artifacts) {
    delete artifact.standing
    delete artifact.counted
  }
}

try {
  // Upsert the new set, then delete only what left it. Until 12-15 this deleted every row first and inserted again,
  // so for the minute a sync ran (or for good, when it failed half way) the site showed missing records and 404s.
  const artifactRows = artifacts.map((artifact) => ({ ...artifact, sync_run_id: run.id }))
  await upsertRows('open_defect_artifacts', artifactRows, 'id')

  const taskRows = []
  for (const artifact of artifacts) {
    if (artifact.scope !== 'task_specific') continue
    for (const taskName of artifact.task_names) {
      taskRows.push({
        artifact_id: artifact.id,
        benchmark_name: artifact.benchmark_name,
        task_name: taskName,
        resolution: artifact.resolution,
        ...(hasStanding ? { counted: artifact.counted } : {}),
        artifact_path: artifact.artifact_path,
        sync_run_id: run.id,
      })
    }
  }
  await upsertRows('open_defect_artifact_tasks', taskRows, 'artifact_id,task_name')

  // Remove links and records that are no longer in the files.
  const wantLinks = new Set(taskRows.map((r) => `${r.artifact_id}\u0000${r.task_name}`))
  const staleLinks = new Map()
  for (const r of await getAll('open_defect_artifact_tasks', '?select=artifact_id,task_name&order=artifact_id,task_name')) {
    if (wantLinks.has(`${r.artifact_id}\u0000${r.task_name}`)) continue
    if (!staleLinks.has(r.artifact_id)) staleLinks.set(r.artifact_id, [])
    staleLinks.get(r.artifact_id).push(r.task_name)
  }
  for (const [artifactId, names] of staleLinks) {
    await deleteIn('open_defect_artifact_tasks', 'task_name', names, `&artifact_id=eq.${encodeURIComponent(artifactId)}`)
  }
  const wantIds = new Set(artifactRows.map((r) => r.id))
  const staleIds = (await getAll('open_defect_artifacts', '?select=id&order=id')).map((r) => r.id).filter((id) => !wantIds.has(id))
  await deleteIn('open_defect_artifacts', 'id', staleIds)

  // Health baseline: a benchmark is audited once every repo it is watched through has been
  // fetched to the end (committed fetch state, so a newly onboarded repo counts from the run
  // after its backfill finishes). The site shows "baseline pending" until then.
  const watchMap = new Map(Object.entries(readJson(watchMapPath)).map(([repo, names]) => [normalizeRepo(repo), names]))
  const caughtUp = benchmarkCaughtUp(watchMap, readRepoStates(existsSync(stateFile) ? readJson(stateFile) : {}))
  const benchmarkRows = await request('GET', 'benchmarks', null, '?select=name,last_synced_at')
  const known = new Map(benchmarkRows.map((row) => [row.name, row.last_synced_at]))
  const missingBenchmarks = [...new Set([...watchMap.values()].flat())].filter((name) => !known.has(name)).sort()
  let baselines = 0
  for (const [name, at] of caughtUp) {
    if (!known.has(name) || (known.get(name) && Date.parse(known.get(name)) >= Date.parse(at))) continue
    await request('PATCH', 'benchmarks', { last_synced_at: at }, `?name=eq.${encodeURIComponent(name)}`)
    baselines += 1
  }

  await request('PATCH', 'open_defect_sync_runs', {
    status: 'completed',
    completed_at: new Date().toISOString(),
  }, `?id=eq.${run.id}`)

  console.log(JSON.stringify({
    sync_run_id: run.id,
    target,
    artifacts: artifactRows.length,
    task_links: taskRows.length,
    removed_records: staleIds.length,
    removed_task_links: [...staleLinks.values()].reduce((n, v) => n + v.length, 0),
    benchmark_baselines_updated: baselines,
    watched_benchmarks_missing_in_db: missingBenchmarks,
    summary,
  }, null, 2))
} catch (error) {
  await request('PATCH', 'open_defect_sync_runs', {
    status: 'failed',
    completed_at: new Date().toISOString(),
    summary: { ...summary, error: error.message },
  }, `?id=eq.${run.id}`)
  throw error
}
