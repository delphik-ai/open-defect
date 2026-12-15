# Contributing

There are two ways to help: report a defect, or correct an entry.

## Report a defect

- Open an issue on the benchmark's own GitHub repository, under your own account. If that repository is watched ([config/repo-watch-map.json](config/repo-watch-map.json)), a later scheduled run picks it up and judges it.
- If the benchmark has no public issue tracker (no repository, issues turned off, or archived), use the [defect report form](https://github.com/delphik-ai/open-defect/issues/new?template=report-defect.yml) here. The `Benchmark` field decides which benchmark the report is attributed to.
- Good reports name the affected tasks, point to the file and line or the run that shows the problem, and say how to reproduce it.
- Optional check before you file: `npx skills add delphik-ai/delphik --skill report-defect`. It is a self-check against Open Defect's judging criteria, not a judgment.

## Correct an entry

- Use the [correction form](https://github.com/delphik-ai/open-defect/issues/new?template=correction.yml): link the record (a posttrain.dev URL or the path of the file in `defects/` or `candidates/`), say what is wrong, and add the evidence (GitHub links, commits, or a run anyone can repeat).
- Typical corrections: wrong status, wrong benchmark or task attribution, wrong resolution, missing fix link, a summary that misstates the defect.
- A benchmark that frontier labs cite is missing: use the [benchmark request form](https://github.com/delphik-ai/open-defect/issues/new?template=benchmark-request.yml).

## Who reviews

- Delphik maintains this repository and reviews its issues and pull requests.
- Judging runs on a schedule, not on demand. There is no fixed turnaround time.
- Judgments are made by an LLM (Codex or Claude) against the written rules in [docs/curation-rules.md](docs/curation-rules.md). They can be wrong; that is what the correction form is for.

## Pull requests

- PRs that edit defect text in `defects/` (titles, summaries, task names, resolution, evidence links) are welcome.
- Link public evidence for every change: GitHub issues, PRs, commit or blob permalinks, or a command anyone can rerun.
- For task-specific defects, use the exact current task names.
- `npm run validate` must pass.
- Do not edit `candidates/` by hand. It is pipeline output: each file records one judgment as it was made. To dispute a judgment, use the correction form.
- Do not add secrets, tokens, env files, local paths, private data or scratch files.
