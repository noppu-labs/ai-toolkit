# Agent instructions

AI Toolkit is a plugin marketplace: the product is the plugins in `laravel/`, `inertia-react/`,
`review/` and `investigate/`, plus the shared package in `packages/opencode-toolkit-core/`.
[CONTRIBUTING.md](CONTRIBUTING.md) has the setup, the checks and the versioning rules, and
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) shows how the parts fit. This file holds what a
change most often misses.

## Before a change is done

- Run what CI runs: `npm run lint`, `npm run typecheck`, `npm run coverage-ci`,
  `npm run sync -- verify`, and `npm run lint:python` when the comment-audit helper changed.
  `coverage-ci` enforces the thresholds in `vitest.config.ts` (98% of statements, branches,
  functions and lines), which plain `npm test` does not. CI's fuzz job runs `npm run fuzz`
  (1,000 fast-check runs per property), so a property that passes at the default run count can
  still fail there.
- Any edit inside a skill directory, its scripts and references included, changes the hashes in
  that plugin's `skills-lock.json`. Run `npm run sync -- accept <plugin>/<skill>` after the
  edit, and regenerate the lock the same way when a merge conflicts on it; never merge it by
  hand.
- A consumer-facing change bumps the plugin's version in the same commit (CONTRIBUTING.md has
  the semver rules). For `review/`, the version lives in `review/package.json`,
  `review/.claude-plugin/plugin.json` and `PLUGIN_VERSION` in
  `review/workflows/pr-review-stages.js`. A test pins that constant to `package.json`. Search
  for the old version string to find the docs and site pages that state it.
- A change to what a plugin does on a user's machine (flags, files written, processes started)
  updates `docs/ARCHITECTURE.md`, and `docs/SECURITY_ASSESSMENT.md` when it changes a risk, in
  the same pull request.
- Tests must not hard-code `/tmp` paths: SonarCloud flags them, and its gate also fails on
  duplicated lines in new code.
- This repository is public. Keep names of private repositories, clients and internal systems
  out of files, commit messages and pull request text.

## The pr-review run record is a contract

The `pr-review` skill writes a run record (`run.json`, or the path a caller passes as
`record=<path>`) that tools outside this repository read. It says, per pull request, whether
the brief and each stage reported, which checks each stage ran, the naming-check rulings, the
first pass, and notes. A check or field that never reaches the record is invisible to those
tools, and a renamed one breaks them. Keep every part below in step in the same pull request.

| Part | Where |
| --- | --- |
| Schema, `additionalProperties: false` at every level | `review/skills/pr-review/references/run-record.schema.json` |
| Record the workflow builds (`makeRecord`) and the report it renders | `review/workflows/pr-review-stages.js` |
| Reading, carrying over and amending the record; the by-hand marker | `review/skills/pr-review/scripts/workflow-result.mjs` and `scripts/lib/workflow-result/` |
| What the orchestrator runs and when | `review/skills/pr-review/SKILL.md`, under "Workflow path" |
| What readers are told the record holds | the "The run record" section of `review/README.md` |
| Typed shapes and schema validation in tests | `scripts/review-workflow/helpers.ts`, `scripts/review-workflow-result/helpers.ts`, `scripts/run-record-schema.ts` |

### Adding a check a stage reports

A check is a `{ id, status, detail }` item a stage returns about something it did, such as
running the tests (`tests`) or ruling on added function names (`naming`).

1. Add the id to the stage's list in `EXPECTED_CHECKS` and its meaning to `CHECK_MEANINGS`
   in `review/workflows/pr-review-stages.js`. A check whose meaning depends on the pull
   request goes through `meaningOf`, as `naming` does. The prompt's request for checks, the
   per-stage enum in the stage schema, the record's `checks` entries and the
   "no report on ..." roll-up line are all derived from these two constants, so do not write
   them out anywhere else.
2. Make the same change to the `EXPECTED_CHECKS` copy in `scripts/review-workflow/helpers.ts`,
   which `prompts.test.ts` and `record.test.ts` compare against.
3. When the stage needs new instructions to carry out the check, edit its template in
   `review/skills/pr-review/SKILL.md`, the copy in `pr-review-stages.js`, and the OpenCode copy
   in `review/opencode/skills/pr-review/SKILL.md`. The drift tests
   (`scripts/review-workflow/prompts.test.ts`, `scripts/opencode-pr-review-drift.test.ts`) fail
   when the copies differ. The OpenCode `SKILL.md` is close to its size limit, so keep added
   text short.
4. List the new id where `review/README.md` names each stage's checks.
5. The schema leaves `checks[].id` as a free string, so it needs no change for a new id. It
   does need one for a new `status` value.
6. Raise the record version's minor part (see below).

### Adding or changing a record field

1. Add the field to the schema, at the right level and with an `attested` value that says who
   stands behind it: `script` when code observed it, `stage` when a stage said it,
   `orchestrator` when the orchestrating model said it.
2. Write it in `makeRecord` (or in the `amend` subcommand that sets it), and decide what
   `read --keep` carries over for it in `scripts/lib/workflow-result/record.mjs`.
3. Update the typed shapes in both test helpers. `scripts/review-workflow/record.test.ts`
   validates the workflow's real record against the schema; add a case that exercises the new
   field.
4. Describe the field in the "The run record" section of `review/README.md`. When the
   orchestrator has to do something new, describe that in `SKILL.md` too.
5. Raise the record version (see below).

### The record version

Every change to what the record holds raises its `version`, a `MAJOR.MINOR.PATCH` string,
judged from the side of a tool that reads the record:

| Part | When |
| --- | --- |
| Major | a field is removed or renamed, a field becomes required, a type changes, an allowed value is removed, or what a value means changes |
| Minor | an optional field, a check id or an allowed value is added |
| Patch | the schema changes in a way that changes nothing written, such as a description |

A new allowed value is minor, but it can still break a reader that handles every value
explicitly, so name it in the release notes. The version is written in two places, because
the workflow script cannot import files: `RECORD_VERSION` in
`review/skills/pr-review/scripts/lib/workflow-result/record.mjs` (used by `by-hand`) and its
copy in `review/workflows/pr-review-stages.js` (used by `makeRecord`). Change both;
`scripts/review-workflow/record.test.ts` fails when they differ. The record version is separate
from the plugin version, which the record carries in `plugin`; a plugin release that leaves
the record alone keeps its version.

Anything a stage or the script cannot do goes in the report's `## Not available in this run`
section and, once a record exists, into the record's notes. A new failure mode needs both.
