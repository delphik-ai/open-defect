// A source is a GitHub issue or pull request, or a commit (a fix that came without a thread: a squash
// release commit, a direct push; 12-14). A commit's key uses the first 12 hex digits of its sha.
// A Hugging Face dataset is a source too (12-15): a commit of the dataset repository, or a discussion
// (the Hub's issues and pull requests). Its key starts with hf- so it never meets a GitHub owner's key.
export function parseHfSourceUrl(url) {
  const m = String(url || '').match(/^https:\/\/huggingface\.co\/datasets\/([^/]+)\/([^/]+)\/(commit\/([0-9a-f]{40})|discussions\/(\d+))$/)
  if (!m) return null
  const [, owner, repo, , sha, number] = m
  const base = `hf-${owner.toLowerCase()}__${repo.toLowerCase()}`
  if (sha) {
    return { owner: owner.toLowerCase(), repo: repo.toLowerCase(), sourceKind: 'commit', sourceType: 'hf_commit', number: null, sha,
      key: `${base}__commit-${sha.slice(0, 12)}`, repoKey: `hf:${owner.toLowerCase()}/${repo.toLowerCase()}` }
  }
  return { owner: owner.toLowerCase(), repo: repo.toLowerCase(), sourceKind: 'discussion', sourceType: 'hf_discussion', number: Number(number),
    key: `${base}__discussion-${number}`, repoKey: `hf:${owner.toLowerCase()}/${repo.toLowerCase()}` }
}

export function parseGithubSourceUrl(url) {
  const hf = parseHfSourceUrl(url)
  if (hf) return hf
  const commit = String(url || '').match(/^https:\/\/github\.com\/([^/]+)\/([^/]+)\/commit\/([0-9a-f]{40})$/)
  if (commit) {
    const [, owner, repo, sha] = commit
    return {
      owner: owner.toLowerCase(),
      repo: repo.toLowerCase(),
      sourceKind: 'commit',
      sourceType: 'github_commit',
      number: null,
      sha,
      key: `${owner.toLowerCase()}__${repo.toLowerCase()}__commit-${sha.slice(0, 12)}`,
      repoKey: `${owner.toLowerCase()}/${repo.toLowerCase()}`,
    }
  }
  const match = String(url || '').match(/^https:\/\/github\.com\/([^/]+)\/([^/]+)\/(issues|pull)\/(\d+)/)
  if (!match) return null
  const [, owner, repo, kind, number] = match
  const sourceType = kind === 'issues' ? 'github_issue' : 'github_pr'
  const sourceKind = kind === 'issues' ? 'issue' : 'pr'
  return {
    owner: owner.toLowerCase(),
    repo: repo.toLowerCase(),
    sourceKind,
    sourceType,
    number: Number(number),
    key: `${owner.toLowerCase()}__${repo.toLowerCase()}__${sourceKind}-${number}`,
    repoKey: `${owner.toLowerCase()}/${repo.toLowerCase()}`,
  }
}

export function requireGithubSourceUrl(url) {
  const parsed = parseGithubSourceUrl(url)
  if (!parsed) throw new Error(`Invalid GitHub issue, PR or commit URL, or Hugging Face commit or discussion URL: ${url}`)
  return parsed
}

export function isSourceUrl(url) {
  return typeof url === 'string' && (url.startsWith('https://github.com/') || url.startsWith('https://huggingface.co/'))
}

export function normalizeRepo(repo) {
  return String(repo || '').trim().replace(/^https:\/\/github\.com\//, '').replace(/\.git$/, '').toLowerCase()
}

export function taskPathKey(taskName) {
  return encodeURIComponent(taskName)
}

export function defectId(benchmarkName, defectKey) {
  return `${benchmarkName}__${defectKey}`
}

export function defectRelativePath({ benchmarkName, scope, taskNames, defectKey }) {
  if (scope === 'benchmark_level') {
    return `defects/${benchmarkName}/common/${defectKey}.json`
  }
  if (scope === 'task_specific') {
    const taskDir = taskNames.length === 1 ? taskPathKey(taskNames[0]) : '_multi-task'
    return `defects/${benchmarkName}/tasks/${taskDir}/${defectKey}.json`
  }
  throw new Error(`Invalid defect scope: ${scope}`)
}

// A candidate keeps at most this much of a PR diff, about 250k tokens: past what an audit reads at
// once (the cut-off note links the full diff), and it keeps PRs that add large data files from
// growing the public repository by megabytes each. The fetch stops reading a diff just past it.
export const MAX_DIFF_CHARS = 1_000_000
