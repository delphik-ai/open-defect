# Open Defect

An open record of defects in the benchmarks frontier labs cite: what was reported, what is real, and what got fixed. Updated daily.

- Site: [posttrain.dev/open-defect](https://posttrain.dev/open-defect)
- Benchmarks: [posttrain.dev/benchmarks](https://posttrain.dev/benchmarks)

## How a record is made

- **Sources.** Issues and pull requests of the watched GitHub repositories ([config/repo-watch-map.json](config/repo-watch-map.json)), commits that reached their default branch without a pull request, and commits of the watched Hugging Face datasets ([config/hf-watch-map.json](config/hf-watch-map.json)).
- **Verdict.** An LLM agent (Codex or Claude) judges each source against [docs/curation-rules.md](docs/curation-rules.md) and gives it one status:
  - `confirmed`: a new defect. It gets a record in `defects/`.
  - `duplicate_evidence`: same root cause as an existing record. It is added to that record's evidence and not counted again.
  - `not_present`: the claim does not hold for any released version, for example because it was caught before release.
  - `unverified`: looks like a defect, but the required check could not confirm it.
  - `out_of_scope`: belongs to another benchmark, split or version.
  - `rejected`: not a benchmark defect.
- **Evidence level** (`audit_level`).
  - `L1`: the thread itself shows the defect.
  - `L2`: the benchmark's source, data or fix diff was read.
  - `L3`: the defect was reproduced by running the benchmark.
- **Resolution.** One question: is the defect still in the latest version (the latest release and the default branch)?
  - `found`: still there, and no fix is open.
  - `fixing`: still there, and a pull request that would fix it is open.
  - `fixed`: gone, by a fix or by the task's removal. A closed issue alone does not count.
- **Re-check.** A record is checked again when its task, the benchmark's shared code or data, a release, or a linked pull request changes. `last_reviewed_at` is the date of the last check.
- **Counts.** On a benchmark page, found, fixing and fixed count affected tasks plus benchmark-level defects. Duplicate sources never add to a count.

## Files

```text
defects/      one JSON file per confirmed defect
              defects/<benchmark>/tasks/<task>/        a defect in one task
              defects/<benchmark>/tasks/_multi-task/   a defect in several tasks
              defects/<benchmark>/common/              a benchmark-level defect (shared harness, grader or data)
candidates/   every judged source with its status, including the ones that are not defects
config/       repositories and datasets watched for each benchmark
docs/         the judging rules
schemas/      JSON schemas of both file types
scripts/      fetch threads, prepare candidates, apply verdicts, validate, load the site database
data/         fetch cursor of the thread reader
sql/          tables the site reads
```

## Fields of a defect record

Example: [defects/scale-ai__swe-atlas-qna/tasks/task-6905333b74f22949d97baa22/scaleapi__swe-atlas__issue-10.json](defects/scale-ai__swe-atlas-qna/tasks/task-6905333b74f22949d97baa22/scaleapi__swe-atlas__issue-10.json). Schema: [schemas/v5.defect-artifact.schema.json](schemas/v5.defect-artifact.schema.json).

- `id`: unique. It starts with `benchmark_name`, the benchmark's name in `posttrain.dev/benchmarks/<benchmark_name>`.
- `scope`: `task_specific` (affected tasks in `task_names`) or `benchmark_level` (`task_names` is empty).
- `title`, `summary`, `decision_note`: written by the judge. `decision_note` says what was checked.
- `canonical_source_url`: the issue, pull request or commit the record is filed under.
- `evidence_urls`: that source plus duplicates, fixes and source links.
- `audit_level`, `resolution`: see above.
- `first_reported_at`, `last_reviewed_at`: when the canonical source appeared, and when the record was last checked.
- `reported_by`: the GitHub author of the canonical issue or pull request. Absent when the record comes from a commit.
- `corroborated_by`: authors of the other linked threads.
- Fixed records also have `fix` (the pull request or commit that removed the defect), `fixed_in` (the first release tag that contains it) and `fix_touched_lines` (lines the fix removed or changed). `fix` and `fixed_in` are `null` when not known.

## Credit and badges

- Credit goes to the GitHub user who opened a record's canonical issue or pull request (`reported_by`).
- Reporter badge:

  ```markdown
  [![Open Defect](https://posttrain.dev/api/reporters/<login>/badge.svg)](https://posttrain.dev/open-defect/reporters/<login>)
  ```

- Benchmark badge, for maintainers:

  ```markdown
  [![Open Defect](https://posttrain.dev/api/benchmarks/<benchmark_name>/badge.svg)](https://posttrain.dev/benchmarks/<benchmark_name>)
  ```

## Report or correct

- Report a defect: open an issue on the benchmark's own GitHub repository, under your own account. If the repository is watched, the next daily run reads it.
- The benchmark has no public issue tracker: use the [defect report form](https://github.com/delphik-ai/open-defect/issues/new?template=report-defect.yml).
- An entry is wrong: use the [correction form](https://github.com/delphik-ai/open-defect/issues/new?template=correction.yml).
- A benchmark is missing: use the [benchmark request form](https://github.com/delphik-ai/open-defect/issues/new?template=benchmark-request.yml).
- Optional self-check before you file: `npx skills add delphik-ai/delphik --skill report-defect`.

More in [CONTRIBUTING.md](CONTRIBUTING.md).

## Limits

- Verdicts are made by an LLM and can be wrong.
- Only public GitHub and Hugging Face sources are read. A defect reported only in a paper, a blog post or a private channel is not here until someone files it.
- A benchmark with no records is not necessarily clean. It may not have been read yet.
- About 400 records were imported from an earlier version of this ledger. They carry a `migration` object, and their evidence level was inferred.
- Some `fixed` records link no fix pull request or commit.

## Task Verification Bench

Open Defect's data, after further filtering, feeds [Task Verification Bench](https://posttrain.dev/tvb).

## License and citation

- Code (`scripts/`, `schemas/`, `sql/`): Apache-2.0, see [LICENSE](LICENSE).
- Text written by Delphik (titles, summaries, decision notes and other judgment fields): CC BY 4.0, see [DATA_LICENSE.md](DATA_LICENSE.md).
- Text copied from upstream sources stays under its original terms.
- To cite Open Defect, use [CITATION.cff](CITATION.cff).
