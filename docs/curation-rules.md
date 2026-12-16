# Curation rules

How a GitHub issue, pull request or commit, or a Hugging Face dataset commit, becomes an Open Defect record, and how records are counted. Every candidate in `candidates/` and every defect in `defects/` was decided under these rules; the counts on posttrain.dev/benchmarks come from them.

## Deciding a candidate

Each candidate (`candidates/<run_id>/<source_key>.json`: one GitHub issue or pull request, or one task's part of a GitHub or Hugging Face commit) is decided on its own, in the seven steps below.

Commits are read from the default branch of every watched repository and from every watched Hugging Face dataset: each commit that came in without a pull request (a direct push, a release commit, a dataset revision), split by task, with the open records of that task listed. A part that fixes a shipped defect adds the commit to that defect's record with resolution `fixed`, or confirms the defect as fixed when no record has it; a part that reveals a shipped defect is confirmed; features, rewording, formatting and refactors are rejected. Commits that came in through a pull request are judged as that pull request.

A record's resolution is decided in one place, after it is found: the record is checked against the latest version of its benchmark (the latest release and the default branch), by its own root cause rather than by whether its evidence file changed. Gone: `fixed`, with the commit or pull request that removed it and the first release that has it. Still there with an open pull request that would fix it: `fixing`. Still there otherwise: `found`. The check runs again whenever the record's task, the benchmark's shared code or data, its other sources or a linked pull request changes.

### 1. Decide benchmark attribution.
This step is a required gate before confirmed or duplicate_evidence.
`candidate_benchmark_names` is a repo-derived candidate list, not benchmark attribution evidence.
If one GitHub repo contains multiple benchmark seeds/splits/versions/variants, first prove the exact current variant from thread/source/task evidence.
- Pick one benchmark from candidate_benchmark_names that matches the thread/source/task evidence.
- A report-source thread (`config/report-sources.json`: issues people file on this repository for benchmarks whose own repository takes no issues) gets candidate_benchmark_names from the issue form's Benchmark field and `benchmark:<slug>` labels. If that is empty or names no benchmark on posttrain.dev/benchmarks, pick the benchmark from the thread's evidence; if none fits, the candidate is out_of_scope.
- For multi-benchmark repos, verify current benchmark variant attribution from at least one of: benchmark name in title/body/comment, task id, dataset path, config, PR diff, or task table.
- For the SWE-bench repo, distinguish Verified, Multilingual, Multimodal and the full SWE-bench (SWE-bench Pro has its own repository).
- For Terminal-Bench repos, tell the three task sets apart: TB1 (`terminal-bench-1`, terminal-bench-core), TB2 (`terminal-bench`: 2.0, and 2.1 which fixes the same 89 tasks), TB3/4 (`terminal-bench-3-4`: one continuous set released as 3.0, 4.0, 4.1).
- For the Spider2 repo, distinguish Spider2-DBT from Spider2-Snow/Snowflake.
- If a GitHub repo is shared by multiple benchmark variants, count only the current variant. Example: Spider2-Snow/Snowflake credential issues from `xlang-ai/spider2` are not `spider2-dbt` defects.
- If the thread is outside the current benchmark seed/split/version, set terminal_status=out_of_scope.
- For a benchmark without imported Harbor tasks (no task count on posttrain.dev/benchmarks), the current variant is its release line: its public releases up to the latest one. A thread about an older release of that line counts if the defect shipped in a public release; if a merged fix or commit has removed it since, it is confirmed with resolution fixed.
- If variant attribution cannot be proven, the candidate cannot end as confirmed or duplicate_evidence. Read more source/task evidence; if still unresolved, end as unverified or out_of_scope.

### 2. Choose the required audit_level first.
Use the Audit Levels section below. Decide the required level before writing terminal_status.
Social proof means at least one of: merged upstream fix, maintainer acknowledgement, maintainer-authored fix PR, added upstream regression test, or clear upstream source/dataset diff.
A high-fanout claim without social proof requires L3; without L3 reproduction it must end as unverified.

### 3. Decide scope and candidate task_names.
- task_specific: maps to at least one current benchmark task row. Write affected task names in `task_names`.
- benchmark_level: affects shared harness/dataset/evaluator behavior, not one task. `task_names` must be `[]`.
- out_of_scope: outside this benchmark seed/split/version; also used for outside benchmark defect scope. `task_names` must be `[]`.

A task_specific candidate cannot end as confirmed or duplicate_evidence without non-empty `task_names`.
Use current benchmark task names. If multiple tasks are affected, put every affected task in the array.
For a benchmark without imported Harbor tasks, use the upstream dataset's task/instance/question id as the task name.

### 4. Compare with existing defects artifacts. This step decides canonical-vs-duplicate only.
- For task_specific candidates, first inspect artifacts for the same benchmark and related `task_names`.
- For benchmark_level candidates, first inspect `defects/<benchmark_name>/common/` artifacts for the same benchmark.
- If the same root cause already exists, the terminal_status candidate is duplicate_evidence.
- A candidate decided confirmed earlier in the same run counts as existing: link to its `linked_defect_id`.
- If no same root cause exists, the terminal_status candidate is confirmed.
- If ambiguous, open the existing canonical artifact's `canonical_source_url` and `evidence_urls`.

### 5. Execute the audit required by step 2.
Complete it before the candidate's decision is written.
- L1: verify the required evidence in thread body/comments/linked PR.
- L2: read the required PR diff/source/task artifact/task table and record URLs in `checked_urls`.
- L3: verify reproduction command, Docker/Harbor run, or equivalent reproduction evidence and record it in `checked_urls` and `decision_note`.

After the audit, set exactly one terminal_status.
- confirmed: no existing canonical with the same root cause, current benchmark defect, and required L1/L2/L3 audit passed.
- duplicate_evidence: existing canonical defect has the same root cause, and this thread is duplicate/fix/follow-up evidence.
- not_present: the claimed root cause never shipped in a public release of the current variant (caught in review before the task was released, for example in the pull request that adds the task), or the claim does not hold for any released version.

A defect that shipped in a public release of the current variant and was later removed by a merged fix or commit is a defect: confirmed (or duplicate_evidence) with resolution fixed, not not_present. Examples: a Terminal-Bench 3/4 task defect in 4.0 that 4.1 fixed; a TB2 defect in 2.0 that 2.1 fixed.
- unverified: looks like a defect claim, but Delphik cannot verify it after the required audit.
- out_of_scope: may be a real bug, but belongs to another benchmark seed/split/version.
- rejected: outside benchmark defect scope.

Do not use confirmed merely because the root cause looks new.
Do not use duplicate_evidence merely because it looks similar.
Both require completed audit evidence.

Final status values: confirmed / duplicate_evidence / not_present / unverified / out_of_scope / rejected.

### 6. Decide resolution.
Judge against the latest version of the benchmark (its latest release and its default branch):
- fixed: the defect is gone. Name the commit or pull request that removed it (a fix, or the removal of the task).
- fixing: the defect is still there and a pull request that would fix it is open.
- found: the defect is still there and no fix is open.

A closed issue alone is not a fix; an issue still open whose fix has landed is fixed. Another benchmark (another version line in its own repository, a sibling set sharing a repository) changing or dropping the task does not change this benchmark's resolution. After a record is created, the status check described above sets its resolution again whenever one of its sources changes.

### 7. Decide the verdict: the maintainer's judgment first.
Every record says whether its claim is a defect (`verdict`: `defect`, `not_defect` or `unverified`) and whose judgment that is (`verdict_by`: `maintainer` or `delphik`). One definition of a defect decides both judgments: what the current variant shipped rejects a correct submission, accepts a wrong or lazy one, cannot run as written, or gives the agent what it should not have.
- The maintainer's judgment comes first. It is the latest explicit judgment of this root cause by a human maintainer of the benchmark's repository, in any thread of the record:
  - `defect`: a maintainer merged a change that removes this root cause, or said the reported behavior is wrong.
  - `not_defect`: a maintainer said the reported behavior is intended or correct, or that the claim does not hold.
- These are not judgments, and leave the verdict to Delphik: closing a thread with no statement about the behavior (closed as not planned, stale, spam or out of scope), a statement about priority or timing, a question, a bot, a task author who is not a repository maintainer, or a statement about another claim in the same thread.
- A maintainer is a person with the OWNER, MEMBER or COLLABORATOR association on the repository, or one who merged a pull request there (the `maintainer` flag on the thread's comments in the candidate). Bots are not maintainers.
- Without a maintainer's judgment, the verdict is Delphik's own (`delphik_verdict`), decided in steps 1 to 5 under the same definition.
- `delphik_verdict` is kept also when the maintainer's judgment decides. A record where the two differ stays public with both.
- A thread that is already a source of a record keeps its link when it is decided again (duplicate_evidence to that record, also for the record's canonical thread). A new maintainer judgment in it changes the record's verdict; it does not end the thread as not_present, unverified or rejected.

### Decision fields
Every committed candidate must include these final decision fields.
- terminal_status
- audit_level
- decision_note
- reviewed_at
- checked_urls

confirmed / duplicate_evidence candidates must also include these fields.
- benchmark_name
- scope: one of task_specific, benchmark_level
- linked_defect_id
- task_names: affected task names for task_specific, [] for benchmark_level
- resolution
- summary
- delphik_verdict: `defect`, `not_defect` or `unverified`, Delphik's own judgment (step 7)
- maintainer_judgment: `{"verdict": "defect" | "not_defect" | "none", "source_url", "at", "login", "quote"}`, the latest maintainer judgment of this root cause in this thread (step 7); `none` with nulls when there is none

For not_present / unverified / out_of_scope / rejected candidates, write only the required final fields for that status.
terminal_status is one of confirmed / duplicate_evidence / not_present / unverified / out_of_scope / rejected.

## Scripts

- `npm run fetch:threads` (`scripts/fetch-threads.mjs`): new and updated threads of the watched repositories and report sources
- `npm run prepare:candidates` (`scripts/prepare-candidates.mjs`): one candidate file per thread
- `npm run apply:candidates` (`scripts/apply-candidates.mjs`): defects from confirmed candidates, evidence and credit from duplicates
- `npm run validate` (`scripts/validate-artifacts.mjs`): schema and consistency checks
- `npm run sync:db` (`scripts/sync-db.mjs`): loads `defects/` into the database behind the site

## Artifact Schema

Artifact text (`defect_title`, `summary`, `decision_note`) is written in English and cites public evidence only: no local machine paths, local work files or Delphik-internal sources. A confirmed candidate's `defect_title` names the defect in one line; without it the defect falls back to the thread title.

JSON schemas and validation:

- `schemas/v5.source-candidate.schema.json`
- `schemas/v5.defect-artifact.schema.json`
- `scripts/validate-artifacts.mjs`
- `npm run validate`

### Candidate

`candidates/<run_id>/<source_key>.json`

`run_id` uses the `YYMMDD_HHMMSS` format.

Build `source_key` from the source. `scripts/prepare-candidates.mjs` owns generation for threads.

```text
<owner>__<repo>__<issue|pr>-<number>                 a GitHub issue or pull request
<owner>__<repo>__commit-<sha12>__<part>              one task's part of a GitHub commit
hf-<owner>__<dataset>__commit-<sha12>__<part>        one part of a Hugging Face dataset commit
```

By default, `source_key` and `defect_key` are the same.
The difference is usage: `source_key` names the candidate file, while `defect_key` names the canonical defect file.
If one source represents one canonical defect, `defect_key` exactly equals `source_key`.
Only append a suffix to `defect_key` when one source contains multiple distinct canonical defect root causes.

Examples:

```text
candidates/260608_183000/swe-bench__swe-bench__issue-294.json
candidates/260608_183000/swe-bench__swe-bench__pr-171.json
```

Stores one candidate (a thread, or one part of a commit) and its final decision. Non-defects still stay in candidates.

```json
{
  "schema_version": "v5.source-candidate.1",
  "source_url": "https://github.com/org/repo/issues/123",
  "repo": "org/repo",
  "source_type": "github_issue",
  "github_number": 123,
  "title": "Issue title",
  "body": "GitHub source body.",
  "comments": [],
  "linked_pr_diff": null,
  "github_state": "open",
  "github_created_at": "2026-06-08T00:00:00Z",
  "github_updated_at": "2026-06-08T01:00:00Z",
  "candidate_benchmark_names": ["swebench-verified"],
  "terminal_status": "confirmed",
  "benchmark_name": "swebench-verified",
  "audit_level": "L2",
  "scope": "task_specific",
  "linked_defect_id": "swebench-verified__org__repo__issue-123",
  "task_names": ["django__django-10097"],
  "resolution": "found",
  "summary": "Short public summary.",
  "decision_note": "Why this decision is correct.",
  "reviewed_at": "2026-06-08T02:00:00Z",
  "checked_urls": ["https://github.com/org/repo/issues/123"]
}
```

At the end of a run, `terminal_status` must be exactly one of these.

| status | meaning |
|---|---|
| `confirmed` | new canonical defect |
| `duplicate_evidence` | evidence URL for an existing canonical defect |
| `not_present` | root cause never shipped in a public release of the current variant (a defect that shipped and was fixed later is `confirmed`, resolution `fixed`) |
| `unverified` | not verified after the required audit |
| `out_of_scope` | belongs to another benchmark seed/split/version |
| `rejected` | outside benchmark defect scope |

Candidate final field rules:

| status | required final fields |
|---|---|
| `confirmed` | `terminal_status`, `benchmark_name`, `audit_level`, `scope`, `linked_defect_id`, `task_names`, `resolution`, `summary`, `decision_note`, `reviewed_at`, `checked_urls` |
| `duplicate_evidence` | `terminal_status`, `benchmark_name`, `audit_level`, `scope`, `linked_defect_id`, `task_names`, `resolution`, `summary`, `decision_note`, `reviewed_at`, `checked_urls` |
| `not_present` | `terminal_status`, `audit_level`, `decision_note`, `reviewed_at`, `checked_urls` |
| `unverified` | `terminal_status`, `audit_level`, `decision_note`, `reviewed_at`, `checked_urls` |
| `out_of_scope` | `terminal_status`, `audit_level`, `decision_note`, `reviewed_at`, `checked_urls` |
| `rejected` | `terminal_status`, `audit_level`, `decision_note`, `reviewed_at`, `checked_urls` |

Committed candidate `terminal_status` enum: `confirmed`, `duplicate_evidence`, `not_present`, `unverified`, `out_of_scope`, `rejected`.

`task_names` rules:

- If `scope=task_specific`, include one or more affected current task names.
- If `scope=benchmark_level`, `task_names` must be `[]`.
- If `terminal_status=duplicate_evidence`, `task_names` must match the linked canonical defect's `task_names`.
- `linked_defect_id` must exactly match a canonical defect artifact `id`.

### Defect

`defects/<benchmark_name>/common/<defect_key>.json`
`defects/<benchmark_name>/tasks/<task_path_key>/<defect_key>.json`

Stores public canonical defects only.

Path rules:

- If `scope=benchmark_level`, use exactly `defects/<benchmark_name>/common/<defect_key>.json`
- If `scope=task_specific` and there is exactly one task, use exactly `defects/<benchmark_name>/tasks/<task_path_key>/<defect_key>.json`
- If `scope=task_specific` and there are at least two tasks, use exactly `defects/<benchmark_name>/tasks/_multi-task/<defect_key>.json`
- `task_path_key` is `encodeURIComponent(task_name)`.

Build `defect_key` from the canonical source. By default, it uses the same format as a candidate `source_key`.

```text
<owner>__<repo>__<issue|pr>-<number>
<owner>__<repo>__commit-<sha12>__<part>
hf-<owner>__<dataset>__commit-<sha12>__<part>
```

In the default case, `defect_key = source_key`.
Only in the exceptional case where one source contains multiple distinct canonical defect root causes, append a short root-cause suffix.

```text
<owner>__<repo>__<issue|pr>-<number>__<short-root-cause>
```

`id` always uses this format.

```text
<benchmark_name>__<defect_key>
```

```json
{
  "schema_version": "v5.defect-artifact.1",
  "id": "swebench-verified__org__repo__issue-123",
  "benchmark_name": "swebench-verified",
  "scope": "task_specific",
  "task_names": ["django__django-10097"],
  "resolution": "found",
  "title": "Public defect title",
  "summary": "Public root-cause summary.",
  "defect_type_main": "Evaluation correctness",
  "defect_type_sub": "Gold/reference answer bug",
  "canonical_source_url": "https://github.com/org/repo/issues/123",
  "evidence_urls": ["https://github.com/org/repo/issues/123"],
  "audit_level": "L2",
  "first_reported_at": "2026-06-08T00:00:00Z",
  "last_reviewed_at": "2026-06-08T02:00:00Z",
  "decision_note": "Why this belongs here.",
  "verdict": "defect",
  "verdict_by": "maintainer",
  "verdict_source_url": "https://github.com/org/repo/pull/130",
  "verdict_at": "2026-06-10T00:00:00Z",
  "delphik_verdict": "defect"
}
```

Rules:

- Only `confirmed` candidates create new defect artifacts.
- `duplicate_evidence` only updates an existing defect's `evidence_urls`.
- The canonical source is the thread or commit the record was created from. It does not change (the `id` is built from it); other threads and commits about the same root cause are added to `evidence_urls`.
- `reported_by` names the author of the earliest-opened thread about the defect, the canonical source or a thread linked to it as duplicate evidence; the other reporters are in `corroborated_by`. A record created from a commit has no `reported_by`.
- Task-specific defects list affected tasks in `task_names`.
- Benchmark-level defects use `task_names: []`.
- `verdict` is the latest maintainer judgment from any linked candidate (`verdict_by: maintainer`, with `verdict_source_url` and `verdict_at`); without one it is `delphik_verdict` (`verdict_by: delphik`, the other two null). A later candidate without a maintainer judgment does not replace a maintainer's.
- A record is created when its candidate is confirmed and either judgment is `defect`.
- `scripts/validate-artifacts.mjs` enforces filename, id, and path rules.

## Repo Watch Map

`config/repo-watch-map.json` is the public mapping from GitHub repos to candidate benchmarks.
`scripts/fetch-threads.mjs` uses this file to choose GitHub repos.
`scripts/prepare-candidates.mjs` uses this file to fill `candidate_benchmark_names`.

```json
{
  "SWE-bench/SWE-bench": [
    "swebench-verified",
    "swebench-lite",
    "swebench_multilingual"
  ],
  "harbor-framework/terminal-bench-2": [
    "terminal-bench"
  ]
}
```

The mapping key is GitHub repo `owner/repo`. The script normalizes it to lowercase.
The mapping value is an array of candidate benchmark names.
The judge (an LLM agent, Codex or Claude) reads thread/source/task evidence and decides the final `benchmark_name`.

Repos to watch:
- The benchmark's official repo, and official repos that fix its tasks, graders or data (for example `harbor-framework/terminal-bench-2-1`).
- Repos with issues turned off are watched too: the GitHub issues API still returns their pull requests.

Repos not to watch:
- General repos where the benchmark is a small part: model or eval-toolkit monorepos (for example `google-research/google-research`, `UKGovernmentBEIS/inspect_evals`, `Aider-AI/aider`).
- Repos for another version line only. Map each line to its own row: `harbor-framework/terminal-bench` (TB3/4) to `terminal-bench-3-4`, not to the TB2 row `terminal-bench`.
- Third-party variants, run tools and paper-artifact repos.

Adding a repo needs nothing else: the next run reads its threads from the first one.

## Audit Levels

`audit_level` is the evidence actually checked before final status.

- L1: thread-only. Use only when body/comments prove benchmark attribution, defect status, duplicate status, scope, and resolution.
- L2: source-read. Use when thread is insufficient but social proof plus PR diff/source/task artifact/task table proves the claim. Multi-task is allowed at L2 only with social proof.
- L3: reproduction. Required when social proof is missing for a high-fanout claim, or when Docker/build/env/eval/parser behavior cannot be trusted from source-read alone.

L3 rules:

- Run `npm run l3:preflight` before any Harbor L3 audit. If it fails, L3 is not started.
- Reproduce the claimed defect behavior, not just oracle pass/fail.
- Inspect the task verifier/config/root-cause artifact that decides pass/fail; explain why the observed run passed or failed.
- If the claim names a root-cause signature, inspect that signature directly in logs or artifacts. Examples: `_FailedTest`, missing P2P entries, wrong test ids, stale schema rows, external-service timeout, parser mismatch.
- For SWE-bench-derived Harbor adapters, use the verifier stdout `SWEBench results` line as the resolved signal; Harbor reward may only mean the parser ran.
- For SWE-bench-derived custom tasks, generate verifier scripts from `make_test_spec(...).eval_script` or an equivalent official harness script. Adapter command-string/list bugs are not L3 evidence.
- For stochastic/flakiness claims, a single run only proves reproducibility-at-least-once. Mark deterministic behavior only after repeated runs show the same result.
- For fixed PRs, compare pre-fix failure with post-fix success when feasible.
- If the source names a finite affected task list of 20 or fewer, run every named task.
- For larger affected sets, test deterministic sample 5 by SHA-256 sorting of `seed + task_name`; default seed is defect id.
- If L3 does not reproduce the claim, final status is unverified/not_present/out_of_scope/rejected, not confirmed.
- `decision_note` must state the preflight result, exact reproduction command, sampled task names, observed failure/success, and whether the observed result matches the claim.

Harbor:

- Check the official Harbor registry/docs/GitHub before declaring an adapter or dataset unavailable.
- If a public Harbor registry dataset exists, use `harbor run -d <dataset[@version]> -a <agent> -m <model>`.
- Use local `-p` only when the needed benchmark/variant/task is not in the registry, or when L3 needs a custom pre/post reproduction fixture.
- If a Harbor run fails because of missing local prerequisites such as `git-lfs`, install/fix the prerequisite, clear the bad task cache, and rerun before deciding terminal_status.
- Put benchmark-specific legacy adapter commands in `scripts/run-l3-harbor.mjs`.
- `scripts/run-l3-harbor.mjs` is only a helper; the judge must still verify that the run observes the claimed defect behavior.
- If an adapter emits legacy Terminal-Bench tasks, migrate them before running Harbor and add task package names before building the dataset.
- A failed adapter setup, missing credential, missing official dataset artifact, or Docker build failure is not L3 reproduction. Record the blocker in `decision_note` and leave the candidate unverified unless another valid audit level proves it.

## Counting Rules

- Only records with verdict `defect` are counted as defects. Records a maintainer judged `not_defect` are listed apart, with Delphik's judgment beside it.
- found, fixing and fixed follow the resolution. A found record whose issue threads are all closed (`issue_threads_open: false`, set mechanically from the threads' state) is counted as closed without a fix, not as found.
- The defect count is not a count of GitHub threads.
- Task-specific defects count affected current task rows.
- Benchmark-level defects count as one canonical defect.
- Duplicate/fix/follow-up threads are evidence for the canonical defect, not separate counts.
- One task can appear in found/fixing/fixed buckets at the same time.
