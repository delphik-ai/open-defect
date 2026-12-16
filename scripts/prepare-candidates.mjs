import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { MAX_DIFF_CHARS, normalizeRepo, requireGithubSourceUrl } from './lib/artifact-keys.mjs'

const root = process.cwd()

function argValue(name) {
  const prefix = `${name}=`
  const found = process.argv.slice(2).find((arg) => arg.startsWith(prefix))
  return found ? found.slice(prefix.length) : null
}

function usage() {
  console.error('Usage: npm run prepare:candidates -- --run=<YYMMDD_HHMMSS> --input=<file-or-dir> [--watch-map=config/repo-watch-map.json]')
  process.exit(1)
}

const runId = argValue('--run')
const inputPath = argValue('--input')
const watchMapPath = argValue('--watch-map') || 'config/repo-watch-map.json'
const reportSourcesPath = argValue('--report-sources') || 'config/report-sources.json'

if (!runId || !/^\d{6}_\d{6}$/.test(runId)) usage()
if (!inputPath) usage()

function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8'))
}

function readWatchMap(file) {
  const json = readJson(path.resolve(file))
  return new Map(Object.entries(json).map(([repo, benchmarks]) => [
    normalizeRepo(repo),
    [...new Set(benchmarks)].sort(),
  ]))
}

function inputFiles(target) {
  const full = path.resolve(target)
  const stat = statSync(full)
  if (stat.isFile()) return [full]
  return readdirSync(full, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.json'))
    .map((entry) => path.join(full, entry.name))
    .sort()
}

// fetch-threads.mjs writes one thread per line ("[", then each thread and a comma, then "]"), so a
// batch whose diffs add up past the longest string Node can hold (about 512 MB) is read line by line.
function* threadsByLine(file) {
  const fd = openSync(file, 'r')
  const chunk = Buffer.alloc(64 * 1024 * 1024)
  let rest = Buffer.alloc(0)
  try {
    for (let n; (n = readSync(fd, chunk, 0, chunk.length, null)) > 0;) {
      const buf = Buffer.concat([rest, chunk.subarray(0, n)])
      let start = 0
      for (let i; (i = buf.indexOf(10, start)) !== -1; start = i + 1) {
        const line = buf.toString('utf8', start, i)
        if (line && line !== '[' && line !== ']') yield JSON.parse(line.endsWith(',') ? line.slice(0, -1) : line)
      }
      rest = Buffer.from(buf.subarray(start))
    }
    const line = rest.toString('utf8').trim()
    if (line && line !== ']') yield JSON.parse(line.endsWith(',') ? line.slice(0, -1) : line)
  } finally {
    closeSync(fd)
  }
}

function startsWithThreadLines(file) {
  const fd = openSync(file, 'r')
  const head = Buffer.alloc(3)
  readSync(fd, head, 0, 3, 0)
  closeSync(fd)
  return head.toString() === '[\n{'
}

function candidateItemsFromFile(file) {
  if (startsWithThreadLines(file)) return threadsByLine(file)
  const json = readJson(file)
  if (Array.isArray(json)) return json
  if (Array.isArray(json.threads)) return json.threads
  if (Array.isArray(json.items)) return json.items
  return [json]
}

function normalizeCandidate(raw) {
  const sourceUrl = raw.source_url || raw.html_url || raw.url
  const parsed = requireGithubSourceUrl(sourceUrl)
  const sourceType = raw.source_type || raw.kind || parsed.sourceType
  const normalizedSourceType = sourceType === 'pull_request'
    ? 'github_pr'
    : sourceType === 'issue'
      ? 'github_issue'
      : sourceType
  if (normalizedSourceType !== parsed.sourceType) {
    throw new Error(`source_type does not match source_url for ${sourceUrl}`)
  }

  const reportSource = reportSources.get(`${parsed.owner}/${parsed.repo}`)
  const candidateBenchmarks = reportSource ? reportedBenchmarks(raw, reportSource) : watchMap.get(`${parsed.owner}/${parsed.repo}`) || []
  if (!reportSource && !candidateBenchmarks.length) {
    throw new Error(`Repo is missing from ${watchMapPath}: ${parsed.owner}/${parsed.repo}`)
  }

  return {
    schema_version: 'v5.source-candidate.1',
    source_url: sourceUrl,
    repo: `${parsed.owner}/${parsed.repo}`,
    source_type: parsed.sourceType,
    github_number: parsed.number,
    title: raw.title || '',
    body: raw.body || '',
    comments: Array.isArray(raw.comments) ? raw.comments : [],
    linked_pr_diff: cappedDiff(raw.linked_pr_diff ?? null, sourceUrl),
    github_state: raw.github_state || raw.state || '',
    ...('github_state_reason' in raw ? { github_state_reason: raw.github_state_reason } : {}),
    github_created_at: raw.github_created_at || raw.created_at,
    github_updated_at: raw.github_updated_at || raw.updated_at,
    ...('github_author' in raw ? {
      github_author: raw.github_author,
      github_author_association: raw.github_author_association ?? null,
      github_closed_at: raw.github_closed_at ?? null,
      github_merged_at: raw.github_merged_at ?? null,
    } : {}),
    candidate_benchmark_names: [...new Set(candidateBenchmarks.filter(Boolean))].sort(),
    ...(Array.isArray(raw.github_labels) ? { github_labels: raw.github_labels } : {}),
  }
}

// Candidates are committed to a public GitHub repo, which refuses files over 100 MB.
function cappedDiff(diff, sourceUrl) {
  if (typeof diff !== 'string' || diff.length <= MAX_DIFF_CHARS) return diff
  return `${diff.slice(0, MAX_DIFF_CHARS)}\n\n[Diff cut at ${MAX_DIFF_CHARS} characters. Full diff: ${sourceUrl}/files]`
}

const outDir = path.join(root, 'candidates', runId)
mkdirSync(outDir, { recursive: true })
const watchMap = readWatchMap(watchMapPath)
const reportSources = new Map(Object.entries(existsSync(reportSourcesPath) ? JSON.parse(readFileSync(reportSourcesPath, 'utf8')) : {})
  .map(([repo, source]) => [normalizeRepo(repo), source]))

// A report names its benchmark in the issue form's Benchmark field (a posttrain.dev/benchmarks slug);
// a benchmark:<slug> label added by a maintainer counts too. Empty means the audit attributes it.
function reportedBenchmarks(raw, source) {
  const names = []
  const heading = new RegExp(`^###\\s+${source.benchmark_heading}\\s*\\n+([^\\n]+)`, 'm')
  const value = (raw.body || '').match(heading)?.[1]?.trim()
  // A pasted page URL (posttrain.dev/benchmarks/<slug>) counts as its last path segment.
  const slug = value?.replace(/[?#].*$/, '').split('/').filter(Boolean).pop()
  if (slug && value !== '_No response_') names.push(slug.toLowerCase())
  for (const label of raw.github_labels || []) {
    if (label.startsWith(source.benchmark_label_prefix)) names.push(label.slice(source.benchmark_label_prefix.length).trim().toLowerCase())
  }
  return names
}

let written = 0
for (const file of inputFiles(inputPath)) {
  for (const item of candidateItemsFromFile(file)) {
    const candidate = normalizeCandidate(item)
    const key = requireGithubSourceUrl(candidate.source_url).key
    const outPath = path.join(outDir, `${key}.json`)
    writeFileSync(outPath, `${JSON.stringify(candidate, null, 2)}\n`)
    written += 1
  }
}

console.log(`Prepared ${written} candidate file(s) in ${path.relative(root, outDir)}`)
