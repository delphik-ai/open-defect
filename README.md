# Open Defect

An open record of defects in the benchmarks frontier labs cite: what was reported, what is real, and what got fixed. Updated daily.

- Browse: [posttrain.dev/open-defect](https://posttrain.dev/open-defect)
- How it works: [posttrain.dev/open-defect/how-it-works](https://posttrain.dev/open-defect/how-it-works) (the daily update and the judging rules, in short)
- It is also the raw material for [Task Verification Bench](https://posttrain.dev/tvb).

## What is here

- `defects/`: one JSON file per confirmed defect, by benchmark and task. See an [example](defects/scale-ai__swe-atlas-qna/tasks/task-6905333b74f22949d97baa22/scaleapi__swe-atlas__issue-10.json) and the [schema](schemas/v5.defect-artifact.schema.json).
- `candidates/`: every issue, pull request and commit that was judged, with its verdict.
- `config/`: the GitHub repositories and Hugging Face datasets watched for each benchmark.
- `docs/curation-rules.md`: the rules the judge follows. The judge is an LLM agent (Codex or Claude).
- `scripts/`, `schemas/`, `sql/`: code that builds, checks and loads the records.

## Reading a record

- `verdict`: is it a defect? The maintainer's judgment comes first (a merged fix, or a statement about the behavior); without one, Delphik's. `verdict_by` says whose it is, and `delphik_verdict` keeps Delphik's own.
  - Only records with `verdict: defect` are counted. A found record whose issue threads were all closed without a fix (`issue_threads_open: false`) is counted as closed without a fix.
- `resolution`: is the defect still in the latest version of the benchmark?
  - `found`: yes, and no fix is open.
  - `fixing`: yes, and a pull request that would fix it is open.
  - `fixed`: no. It was fixed, or the task was removed.
- `audit_level`: how far the check went. `L1` read the thread, `L2` read the source or the fix, `L3` reproduced it by running the benchmark.
- `canonical_source_url`: the issue, pull request or commit the record is filed under. `evidence_urls`: everything else that was read.
- `reported_by`: the GitHub user who opened the first issue or pull request about the defect. This is who gets credit.
- Reports with the same root cause share one record.

## Report or correct

- Report a defect: open an issue on the benchmark's own repository. The next daily run reads it.
- The benchmark has no public issue tracker: use the [defect report form](https://github.com/delphik-ai/open-defect/issues/new?template=report-defect.yml).
- An entry is wrong: use the [correction form](https://github.com/delphik-ai/open-defect/issues/new?template=correction.yml).
- A benchmark is missing: use the [benchmark request form](https://github.com/delphik-ai/open-defect/issues/new?template=benchmark-request.yml).

More in [CONTRIBUTING.md](CONTRIBUTING.md).

## Limits

- Delphik's judgments are made by an LLM and can be wrong. A maintainer's judgment, where there is one, comes first.
- Only public GitHub and Hugging Face sources are read.
- A benchmark with no records may simply not have been read yet.
- For about 400 older records, `audit_level` was filled in afterwards, not recorded when they were judged. They carry a `migration` object.

## License

Code: [Apache-2.0](LICENSE). Text written by Delphik: [CC BY 4.0](DATA_LICENSE.md). Text copied from upstream keeps its original terms.

## Citation

```bibtex
@misc{delphik2026opendefect,
  title  = {Open Defect},
  author = {{Delphik}},
  year   = {2026},
  url    = {https://github.com/delphik-ai/open-defect}
}
```
