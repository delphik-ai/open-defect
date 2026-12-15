# Data license

This repository holds two kinds of text: text written by Delphik, and text copied from public GitHub and Hugging Face sources. They are licensed differently.

## Written by Delphik: CC BY 4.0

Licensed under [Creative Commons Attribution 4.0 International (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/):

- In `defects/`: the records and the fields Delphik writes in them, including `title`, `summary`, `decision_note`, `scope`, `task_names`, `resolution`, `audit_level`, `defect_type_main` and `defect_type_sub`.
- In `candidates/`: the judgment fields Delphik adds to each source, including `terminal_status`, `defect_title`, `summary`, `decision_note`, `benchmark_name`, `scope`, `task_names`, `resolution`, `audit_level`, `linked_defect_id` and `checked_urls`.
- `config/repo-watch-map.json` and `config/hf-watch-map.json`.

Attribution: "Open Defect by Delphik", with a link to https://github.com/delphik-ai/open-defect.

## Copied from upstream: original terms

Not licensed by Delphik. These stay under the terms their authors and repositories apply, and under the terms of the site they come from:

- In `candidates/`: `title`, `body`, `comments` and `linked_pr_diff`, which are copied from upstream issues, pull requests and commits.
- In `defects/`: the `text` of each `fix_touched_lines` entry, which is copied from the upstream repository.
- Any upstream text quoted inside a field written by Delphik.

## Code

Scripts, schemas and SQL (`scripts/`, `schemas/`, `sql/`) are licensed under Apache-2.0. See [LICENSE](LICENSE).
