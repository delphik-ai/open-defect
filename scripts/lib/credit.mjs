// Reporter credit: the first public report of a defect gets it.
// A defect's threads are its canonical issue or pull request and every thread judged duplicate evidence of it. The
// author of the thread opened first is reported_by; the authors of the others are corroborated_by; and
// first_reported_at is when that first thread was opened. canonical_source_url and the record's id do not move.

const thread = (t) => ({
  login: t.login,
  association: t.association ?? null,
  source_url: t.source_url,
  reported_at: t.reported_at ?? null,
})

// One thread entry from a judged candidate, or null when the candidate has no GitHub author (a commit, a dataset).
export function threadOf(candidate) {
  if (!candidate?.github_author || !candidate.source_url) return null
  return thread({
    login: candidate.github_author,
    association: candidate.github_author_association,
    source_url: candidate.source_url,
    reported_at: candidate.github_created_at,
  })
}

// The defect with its credit fields set from its own threads plus `more`. A record with no thread is returned as is.
// Keys keep their place in the file; corroborated_by entries keep their shape (login, source_url, reported_at).
export function withCredit(defect, more = []) {
  const byUrl = new Map()
  for (const t of [defect.reported_by, ...(defect.corroborated_by || []), ...more]) {
    if (!t?.login || !t.source_url) continue
    const known = byUrl.get(t.source_url)
    // The same thread listed twice: keep what either entry knows (an association, a date).
    byUrl.set(t.source_url, known
      ? { ...thread(t), association: known.association ?? t.association ?? null, reported_at: known.reported_at ?? t.reported_at ?? null }
      : thread(t))
  }
  const threads = [...byUrl.values()]
  if (threads.length === 0) return defect
  const canonical = defect.canonical_source_url
  threads.sort((a, b) =>
    String(a.reported_at ?? '9').localeCompare(String(b.reported_at ?? '9')) ||
    Number(b.source_url === canonical) - Number(a.source_url === canonical) ||
    a.source_url.localeCompare(b.source_url))
  const [first, ...others] = threads
  const next = { ...defect }
  next.first_reported_at = first.reported_at ?? defect.first_reported_at
  next.reported_by = first
  if (others.length) next.corroborated_by = others.map(({ login, source_url, reported_at }) => ({ login, source_url, reported_at }))
  else delete next.corroborated_by
  return next
}

// What validate checks: no corroborating thread was opened before the reporting one.
export function creditProblem(defect) {
  const first = defect.reported_by?.reported_at
  if (!first) return null
  const earlier = (defect.corroborated_by || []).find((t) => t.reported_at && t.reported_at < first)
  return earlier ? `reported_by (${defect.reported_by.source_url}) was opened after corroborating thread ${earlier.source_url}; run npm run rebuild:credit` : null
}
