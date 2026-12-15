import assert from 'node:assert/strict'
import { test } from 'node:test'
import { creditProblem, threadOf, withCredit } from './credit.mjs'

const pr = { login: 'fixer', association: 'NONE', source_url: 'https://github.com/o/r/pull/9', reported_at: '2026-10-28T00:00:00Z' }
const issue = { github_author: 'finder', github_author_association: 'CONTRIBUTOR', source_url: 'https://github.com/o/r/issues/5', github_created_at: '2026-10-27T00:00:00Z' }
const defect = { id: 'b__o__r__pr-9', canonical_source_url: pr.source_url, first_reported_at: pr.reported_at, reported_by: pr }

test('an earlier duplicate-evidence thread takes the report; the canonical author corroborates', () => {
  const next = withCredit(defect, [threadOf(issue)])
  assert.equal(next.reported_by.login, 'finder')
  assert.equal(next.reported_by.association, 'CONTRIBUTOR')
  assert.equal(next.first_reported_at, '2026-10-27T00:00:00Z')
  assert.deepEqual(next.corroborated_by, [{ login: 'fixer', source_url: pr.source_url, reported_at: pr.reported_at }])
  assert.equal(next.canonical_source_url, pr.source_url)
  assert.equal(creditProblem(next), null)
})

test('a later thread only corroborates, and a record with no thread is left alone', () => {
  const later = withCredit(defect, [{ login: 'late', source_url: 'https://github.com/o/r/issues/12', reported_at: '2026-11-01T00:00:00Z' }])
  assert.equal(later.reported_by.login, 'fixer')
  assert.equal(later.corroborated_by.length, 1)
  const fromCommit = { id: 'x', canonical_source_url: 'https://github.com/o/r/commit/abc' }
  assert.equal(withCredit(fromCommit), fromCommit)
  assert.equal(threadOf({ source_url: 'https://github.com/o/r/commit/abc' }), null)
})

test('validate flags a reporter whose thread came after a corroborating one', () => {
  assert.match(creditProblem({ ...defect, corroborated_by: [{ login: 'finder', source_url: issue.source_url, reported_at: issue.github_created_at }] }), /rebuild:credit/)
})
