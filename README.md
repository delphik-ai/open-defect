# Open Defect

An open record of defects in the benchmarks frontier labs report. It is public infrastructure that shows whether those benchmarks are actually maintained: what was reported, what is real, and what got fixed.

- Browse: [posttrain.dev/benchmarks](https://posttrain.dev/benchmarks)
- About: [posttrain.dev/open-defect](https://posttrain.dev/open-defect)

## What it tracks

- We watch the GitHub repositories of benchmarks that frontier labs cite when they release models. The list is [config/repo-watch-map.json](config/repo-watch-map.json). Benchmarks whose tasks live on Hugging Face are watched there too: [config/hf-watch-map.json](config/hf-watch-map.json).
- An LLM agent (Codex or Claude) judges, against written rules ([docs/curation-rules.md](docs/curation-rules.md)): every issue and pull request in those repositories; every commit that reached a default branch without a pull request (a direct push or a release commit), one task's part at a time; and every new commit and discussion of the watched Hugging Face datasets. For each: is it a real defect in the current version of the benchmark, which tasks does it affect, and is it fixed.
- Every judged source (a thread, or one task's part of a commit) ends with one status:
  - `confirmed`: a new defect in the current benchmark. It gets its own record in `defects/`.
  - `duplicate_evidence`: same root cause as an existing defect. It is added to that defect's evidence and not counted again.
  - `not_present`: the claim may have been true once, but the current benchmark no longer has the problem.
  - `unverified`: looks like a defect, but the required check could not confirm it.
  - `out_of_scope`: may be real, but belongs to another benchmark, split or version.
  - `rejected`: not a benchmark defect.
- Evidence level (`audit_level`) says how far the check went:
  - `L1`: the thread itself (body, comments, linked PR) shows the defect.
  - `L2`: the benchmark's source, data or fix diff was read.
  - `L3`: the defect was reproduced by running the benchmark.
- Resolution, set by one check: is the defect still in the latest version (the latest release and the default branch)?
  - `fixed`: it is gone. The record names the commit or pull request that removed it (a fix, or the task's removal) and the first release with it. A closed issue alone does not count as fixed.
  - `fixing`: it is still there and a pull request that would fix it is open.
  - `found`: it is still there and no fix is open.
- A record is checked again whenever its task, the benchmark's shared code or data, its other repositories or Hugging Face data, a new release, or a linked pull request changes. A fixed record is checked again too, so a fix that is reverted turns the record back to `found`.
- Counts on posttrain.dev and on the benchmark badge are per resolution: distinct affected tasks plus benchmark-level defects. Duplicate threads never add to a count.

## Limits

- Judgments are made by an LLM (Codex or Claude) and can be wrong. Use the [correction form](https://github.com/delphik-ai/open-defect/issues/new?template=correction.yml) when you see one.
- About 400 entries were imported from an earlier version of this ledger. Their evidence level was inferred, not recorded at the time. They carry a `migration` object with `"legacy_audit_level_inferred": true`.
- Some entries marked `fixed`, most of them imported, do not link a fix PR or commit; they rest on other evidence that the defect is gone.
- A watched repository is not a covered one. Many watched repositories are still being read from their oldest threads. A benchmark with no records may simply not have been read yet.
- Only public GitHub threads are read. A defect reported only in a paper, a blog post or a private channel is not in the record until someone files it.

## Layout

```text
defects/      one JSON file per confirmed defect
              defects/<benchmark>/tasks/<task>/      defect in one task
              defects/<benchmark>/tasks/_multi-task/ defect in several tasks
              defects/<benchmark>/common/            benchmark-level defect
candidates/   every judged GitHub issue and PR with its status (pipeline output)
config/       GitHub repositories watched for each benchmark, and where reports filed here are read from
scripts/      fetch threads, prepare candidates, apply decisions, validate, sync the database
schemas/      JSON schemas for candidates and defects
data/         per-repository fetch cursor
docs/         judging rules the LLM agent runs with
sql/          tables the site reads
```

## Reading a defect

[defects/scale-ai__swe-atlas-qna/tasks/task-6905333b74f22949d97baa22/scaleapi__swe-atlas__issue-10.json](defects/scale-ai__swe-atlas-qna/tasks/task-6905333b74f22949d97baa22/scaleapi__swe-atlas__issue-10.json):

```json
{
  "schema_version": "v5.defect-artifact.1",
  "id": "scale-ai__swe-atlas-qna__scaleapi__swe-atlas__issue-10",
  "benchmark_name": "scale-ai__swe-atlas-qna",
  "scope": "task_specific",
  "task_names": ["task-6905333b74f22949d97baa22"],
  "resolution": "fixed",
  "title": "Rubric for task-6905333b74f22949d97baa22 marks two desirable behaviors as negative",
  "summary": "SWE-Atlas QnA task task-6905333b74f22949d97baa22 marked two desirable rubric behaviors as negative, reversing judge polarity until merged PR #12 rewrote them as actual negative behaviors.",
  "canonical_source_url": "https://github.com/scaleapi/SWE-Atlas/issues/10",
  "evidence_urls": [
    "https://github.com/scaleapi/SWE-Atlas/issues/10",
    "https://github.com/scaleapi/SWE-Atlas/issues/10#issuecomment-4995285591",
    "https://github.com/scaleapi/SWE-Atlas/pull/12/files",
    "https://github.com/scaleapi/SWE-Atlas/pull/12"
  ],
  "audit_level": "L2",
  "first_reported_at": "2026-07-16T09:20:09Z",
  "last_reviewed_at": "2026-07-17T00:06:57.153Z",
  "decision_note": "L2 audit: issue #10 identifies swe-atlas-qna and task-6905333b74f22949d97baa22; maintainer comment says the rubrics were fixed; merged PR #12 diff changes data/qa/task-6905333b74f22949d97baa22/tests/rubrics.json. No existing QnA defect has this root cause.",
  "reported_by": {
    "login": "jinghan-he",
    "association": "NONE",
    "source_url": "https://github.com/scaleapi/SWE-Atlas/issues/10",
    "reported_at": "2026-07-16T09:20:09Z"
  },
  "corroborated_by": [
    {
      "login": "mohit-rag",
      "source_url": "https://github.com/scaleapi/SWE-Atlas/pull/12",
      "reported_at": "2026-07-16T18:26:21Z"
    }
  ]
}
```

- `id`: `<benchmark>__<owner>__<repo>__<issue|pr>-<number>`.
- `benchmark_name`: the benchmark's name on posttrain.dev, as in `posttrain.dev/benchmarks/<benchmark_name>`.
- `scope`: `task_specific` lists the affected tasks in `task_names`. `benchmark_level` means a shared harness, grader or dataset problem, and `task_names` is empty.
- `resolution`, `audit_level`: see above.
- `title`, `summary`, `decision_note`: written by the judge. `decision_note` says what was checked.
- `canonical_source_url`: the first thread that reported the defect. `evidence_urls`: that thread plus duplicates, fix PRs and source links.
- `first_reported_at`: when the canonical thread was opened.
- `reported_by`: the author of the canonical thread. This is who gets credit.
- `corroborated_by`: authors of the other linked threads (duplicates, fix PRs). Shown, not counted.
- Some records also have `defect_type_main` and `defect_type_sub`, and imported records have `migration`.
- Fixed records also have `fix` (`repo`, `pr`, `merge_commit` of the merged fix; `null` when the fix evidence is not a pull request or commit), `fixed_in` (the first tag of that repository that contains the fix, or `null`) and `fix_touched_lines` (lines of the commit before the fix that the fix removed or changed, with `commit`, `path`, `line`, `text`). These are filled mechanically from the fix's diff: what the fix touched, not a judgment that each line is the defect.

## Credit

- The GitHub user who opened the canonical issue or PR for a defect gets the credit (`reported_by`).
- Users who opened duplicate or fix threads are listed in `corroborated_by` and are not counted in the badge number.
- Reporter badge: how many defects you reported were confirmed, and how many of those are fixed.

  ```markdown
  [![Open Defect](https://posttrain.dev/api/reporters/<login>/badge.svg)](https://posttrain.dev/open-defect/reporters/<login>)
  ```

- Benchmark badge, for maintainers: found, fixing and fixed counts for one benchmark.

  ```markdown
  [![Open Defect](https://posttrain.dev/api/benchmarks/<benchmark_name>/badge.svg)](https://posttrain.dev/benchmarks/<benchmark_name>)
  ```

## Reporting a defect

- Open an issue on the benchmark's own GitHub repository, under your own account. If that repository is watched, the next scheduled run picks it up and judges it.
- If the benchmark has no public issue tracker (no repository, issues turned off, or archived), use this repository's [defect report form](https://github.com/delphik-ai/open-defect/issues/new?template=report-defect.yml).
- Optional check before you file: `npx skills add delphik-ai/delphik --skill report-defect`. It looks for the defect in Open Defect and in the upstream tracker, walks your own agent through Open Defect's judging criteria, and drafts the issue for you to file. Nothing is sent to Delphik. It is a self-check, not a judgment; official judging happens after the issue is filed.
- A benchmark is missing: use the [benchmark request form](https://github.com/delphik-ai/open-defect/issues/new?template=benchmark-request.yml).
- An entry is wrong: use the [correction form](https://github.com/delphik-ai/open-defect/issues/new?template=correction.yml).

More in [CONTRIBUTING.md](CONTRIBUTING.md).

## Task Verification Bench

Open Defect's data, after further filtering, feeds [Task Verification Bench](https://posttrain.dev/tvb): task defects that maintainers fixed are candidates for its labels.

## License and citation

- Code (`scripts/`, `schemas/`, `sql/`): Apache-2.0, see [LICENSE](LICENSE).
- Fields written by Delphik (titles, summaries, decision notes and other judgment fields): CC BY 4.0, see [DATA_LICENSE.md](DATA_LICENSE.md).
- Text copied from GitHub (issue and PR titles and bodies, comments, diffs in `candidates/`) stays under its original terms.
- To cite Open Defect, use [CITATION.cff](CITATION.cff).
