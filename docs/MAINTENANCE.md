# Maintenance

Guide for maintaining this marketplace (or a fork of it): syncing vendored skills with their
upstreams, adding new skills, and hosting privately.

## Syncing vendored skills with upstream

Most skills are vendored from upstream repos and carry local customizations; the vendored
copies here are canonical. Each plugin's `skills-lock.json` records the upstream source and
two whole-directory hashes (upstream + vendored) taken at the last sync baseline.

Requires `npm ci` (the sync CLI runs via tsx) and an authenticated `gh` CLI:

| Command | Purpose |
| --- | --- |
| `npm run sync -- status` | Classify every skill: `up-to-date`, `upstream-updated`, `locally-modified`, `diverged`, `local`, or `fetch-error` |
| `npm run sync -- diff <plugin>/<skill>` | Diff vendored copy against upstream |
| `npm run sync -- pull <plugin>/<skill> [--force]` | Overwrite vendored copy from upstream (refuses if locally modified unless `--force`) |
| `npm run sync -- accept <plugin>/<skill>` | Re-baseline the vendored hash after intentional local edits |
| `npm run sync -- seed [<plugin>/<skill>]` | Re-baseline both hashes (all skills when no argument) |
| `npm run sync -- verify` | Offline lock ↔ disk consistency check (CI gate) |

Notes:

- `status` fetches every upstream file through the GitHub API, so a full run takes a few
  minutes. Keep it out of CI; `verify` is the fast, offline gate.
- After hand-merging upstream changes into a **diverged** skill, re-baseline BOTH hashes with
  `seed <plugin>/<skill>`. `accept` alone leaves the upstream hash stale, and a later `pull`
  would overwrite your merge.
- In a Claude Code session in this repo, the `sync-skills` skill walks the whole workflow,
  including manual 3-way merges for diverged skills.

## Adding a new skill

**Custom (no upstream):** create `<plugin>/skills/<name>/SKILL.md`, add a lock entry
`"<name>": { "sourceType": "local" }` to that plugin's `skills-lock.json`, then run
`npm run sync -- seed <plugin>/<name>` and `verify`.

**Vendored from an upstream repo:** add a lock entry with the upstream coordinates:

```json
"<name>": {
  "source": "owner/repo",
  "sourceType": "github",
  "ref": "main",
  "skillPath": "path/to/skill-dir-in-upstream"
}
```

then create the directory and fetch the content with
`npm run sync -- pull <plugin>/<name> --force` (or copy the files in manually and
run `seed <plugin>/<name>`), and finish with `verify`.

## Adding a new plugin

1. Create `<plugin>/.claude-plugin/plugin.json` (`name` must equal the directory name), copy the
   root `LICENSE` into the plugin, add `<plugin>/skills-lock.json` with `{"version": 1, "skills": {}}`.
2. Register it in `.claude-plugin/marketplace.json`, the `PLUGINS` constant in
   `scripts/skills-sync/types.ts`, the manifest-sanity list in `.github/workflows/quality.yml`,
   the README table and install blocks, and the install command lists in
   `site/src/components/sections/Hero.tsx` (with its test and `site/scripts/build-catalog.test.ts`).
   The marketplace `source` must be `./<plugin>`, which the site's catalog build enforces.
   Write the plugin's page copy in `site/src/content/plugins/<plugin>.yaml` (see
   `docs/plugin-pages.md`). In `site/src/lib/plugins.ts`, add the plugin to `PLUGIN_ORDER`, to
   `COLOR_CLASSES` and `PRESSED_COLOR_CLASSES`, and to `LANGUAGE_AGNOSTIC_PLUGINS` when it is
   not tied to one language. Add its `--color-plugin-<plugin>` token to
   `site/src/css/tokens/semantic.css`. Without the accent entries the page falls back to the
   site's main colour (`bg-main`) and no test fails.
3. Add skills per the section above, `npm run sync -- seed <plugin>/<skill>`, then `verify`.
4. Run `claude plugin validate <plugin>` and `claude plugin validate .`.

## The OpenCode sync pull request

The pages of plugins from other repos, at `/plugins/<name>`, are copies of each plugin's
`docs/toolkit-page.yaml` and images, taken at its latest npm release.
`.github/workflows/opencode-sync.yml` runs the sync every day and opens a pull request from `chore/opencode-sync` when a copy changed. The format
and the CLI are in [plugin-pages.md](plugin-pages.md#plugins-from-other-repos), and the reasons
are in [ADR-013](adr/013-opencode-plugin-pages-from-plugin-manifests.md).

- The workflow needs the repository setting "Allow GitHub Actions to create and approve pull
  requests" (Settings, Actions, General). With it off, the run fails when it tries to open
  the pull request.
- The pull request changes `site/opencode-lock.json` and the folders under
  `site/src/content/opencode/`. Its description lists each plugin's old and new version and
  commit, and how many files changed.
- GitHub holds the checks of a pull request opened with `GITHUB_TOKEN`. Open its Checks tab
  and approve the workflows, or nothing runs.
- To review it, read the diff of the copies, since that is the text that will go live, and
  open the Cloudflare preview for the new pages. The lock's hashes and the `--check` step
  catch a copy that no longer matches the lock.
- While the pull request is open, every sync that changes something adds a commit to it.
  Commits pushed to `chore/opencode-sync` by hand are kept, but the next sync that changes
  something replaces any edit they made to `site/opencode-lock.json` or the copies. After it
  merges, the next release starts a fresh branch from `main`. If it is closed without
  merging, the next run opens it again for as long as that release is missing from `main`.
- A red scheduled run means the sync failed for at least one plugin. The sync job's log names
  the plugin and the field, such as a text field over its limit or an image path outside
  `docs/`. The other plugins' updates still reach the pull request, and the failed plugin
  keeps its last synced page until its repo publishes a fix.
- A fix to a manifest reaches the site only through a new npm release of the plugin, so a
  page-only fix needs a patch release.

## Versioning and releasing plugin changes

Each plugin's `.claude-plugin/plugin.json` `version` is what consumers' update checks compare
against. Claude Code resolves a plugin's version from `plugin.json` first, falling back to the
marketplace entry, then the commit SHA. With an explicit version set, **installed copies only
update when that version changes**: a content change without a bump never reaches consumers.

Releases are automated by `.github/workflows/release.yml`. For any consumer-facing change
(skills, rules, agents, commands, workflows):

1. Bump the plugin's `version` in `<plugin>/.claude-plugin/plugin.json` **in the same commit**
   as the change. Use semver: patch for fixes/wording, minor for new skills, rules, or workflows, major for
   removals or breaking restructures.
2. Push (or merge) to `main`. CI detects that the bumped version has no matching tag and, after
   re-running validation, does the rest:
   - creates and pushes the annotated tag `<plugin>@<version>` (e.g. `laravel@0.1.1`; plugins
     version independently, so one repo carries a tag series per plugin);
   - builds `<plugin>-<version>.tgz` from the plugin directory and signs its [build
     provenance](https://github.com/actions/attest-build-provenance) as a GitHub artifact
     attestation;
   - creates a GitHub Release on the tag (no title, so the tag name is the title) with notes
     generated from the commits touching that plugin since its previous tag, and the tarball
     attached. The releases page doubles as the per-plugin changelog; the "Latest" badge simply
     marks the most recently published release across all plugins, which is cosmetic in a
     multi-plugin repo.
3. Optionally polish the generated notes: `gh release edit <plugin>@<version> --notes "..."`.

Anyone can verify that a downloaded tarball was built by this repo's CI from the tagged commit:

```sh
gh attestation verify <plugin>-<version>.tgz --repo noppu-labs/ai-toolkit
```

Notes:

- **Don't create `<plugin>@<version>` tags by hand.** An existing tag makes CI treat that
  version as already released and skip it. Bumping both plugins in one push releases both.
- **Individual skills are not versioned.** The plugin is the unit consumers install and update.
  Describe skill-level changes in the tag message or a GitHub Release on the tag; upstream
  provenance per skill already lives in `skills-lock.json`.
- **No marketplace-level version**, and don't set `version` on entries in
  `.claude-plugin/marketplace.json`: `plugin.json` silently takes precedence, so a marketplace
  entry version would only drift.
- **Shared npm packages release the same way.** A change under `packages/opencode-toolkit-core`
  needs a bump of that package's `package.json` version in the same commit. CI tags it
  `opencode-toolkit-core@<version>` and publishes it before any plugin that depends on it. A plugin
  build also packs the loader and fails if it differs from the version already on npm, which is how
  a change without a bump shows up.
- **A new npm name is published by hand the first time.** A maintainer publishes its first version,
  then configures an npm trusted publisher for it (GitHub Actions, repository
  `noppu-labs/ai-toolkit`, workflow `release.yml`, no environment). CI publishes every later
  version.
- **Some packages also publish an unscoped name.** `UNSCOPED_NAMES` in `release.yml` lists them
  (`opencode-toolkit-core`, `opencode-investigate`). CI publishes the same tarball contents under
  that name right after the scoped one, so the unscoped name needs its own trusted publisher too.
  `opencode-review` has no unscoped copy, because npm rejected the name as too close to an
  existing package.
- **A loader fix also bumps its dependents for now.** Until it is confirmed that
  `opencode plugin update` picks up a newer loader under an unchanged plugin version, patch-bump
  each dependent plugin and raise its `@noppu-labs/opencode-toolkit-core` floor in the same change.
- To see what changed in a plugin between releases:
  `git log laravel@0.1.0..laravel@0.1.1 -- laravel/`.
- Docs-only changes to this repo (README, this file) don't touch plugin content and need no
  bump or tag.

## Hosting privately (forks)

Nothing below applies while the repo is public: public marketplaces install and update
anonymously.

If you host this marketplace (or a fork) as a **private** repo, the requirements fall on every
*consuming* machine, not just the maintainer:

- **Installing** (`/plugin marketplace add`, `/plugin install`) uses the machine's existing git
  credentials (ssh-agent, `gh auth`, or a credential helper), which is usually invisible for
  your team.
- **Background auto-updates** run non-interactively and need `GITHUB_TOKEN` (or `GH_TOKEN`) set
  in the environment. Without it, installs still work but plugins silently stay stale until a
  manual reinstall.

The `gh` CLI requirement in the sync section above is separate: it authenticates fetches from
the *upstream skill repos* while maintaining this repo, regardless of this repo's visibility.
