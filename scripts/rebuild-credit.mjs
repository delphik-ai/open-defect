// Rebuild reported_by, corroborated_by and first_reported_at of every defect from the judged candidates.
//   node scripts/rebuild-credit.mjs [--dry-run]
// A defect's threads are the latest candidate of every issue or pull request whose verdict is confirmed or
// duplicate_evidence and whose linked_defect_id is that defect, plus the threads the record already names. Run it after
// anything that writes verdicts into candidates/ without going through apply-candidates.mjs.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { threadOf, withCredit } from './lib/credit.mjs'

const root = process.cwd()
const dryRun = process.argv.includes('--dry-run')
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'))

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name)
    return entry.isDirectory() ? walk(full) : entry.name.endsWith('.json') ? [full] : []
  })
}

// Latest candidate per source: run folders sort by time (YYMMDD_HHMMSS), so a later run overwrites an earlier one.
// Only the link and the thread are kept: candidate files carry whole threads and diffs.
const latest = new Map()
for (const file of walk(path.join(root, 'candidates')).sort()) {
  let candidate
  try { candidate = readJson(file) } catch { continue }
  if (!candidate.source_url) continue
  const counts = ['confirmed', 'duplicate_evidence'].includes(candidate.terminal_status) && candidate.linked_defect_id
  latest.set(candidate.source_url, counts ? { defect: candidate.linked_defect_id, thread: threadOf(candidate) } : null)
}
const linked = new Map()
for (const link of latest.values()) {
  if (!link?.thread) continue
  if (!linked.has(link.defect)) linked.set(link.defect, [])
  linked.get(link.defect).push(link.thread)
}

let changed = 0
let reporterChanged = 0
for (const file of walk(path.join(root, 'defects'))) {
  const text = readFileSync(file, 'utf8')
  const defect = JSON.parse(text)
  const next = withCredit(defect, linked.get(defect.id) || [])
  const out = `${JSON.stringify(next, null, 2)}\n`
  if (out === text) continue
  changed += 1
  if (next.reported_by?.login !== defect.reported_by?.login) {
    reporterChanged += 1
    if (dryRun) console.log(`${defect.id}: ${defect.reported_by?.login ?? '(none)'} -> ${next.reported_by.login}`)
  }
  if (!dryRun) writeFileSync(file, out)
}
console.log(`${dryRun ? 'Would change' : 'Changed'} ${changed} defect file(s); reporter differs in ${reporterChanged}.`)
