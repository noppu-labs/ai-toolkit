# Plugin pages

Each plugin in this repo has a page on toolkit.noppu.com at
`https://toolkit.noppu.com/plugins/<name>`, for example `https://toolkit.noppu.com/plugins/review`.
Each plugin from another repo has one at `https://toolkit.noppu.com/plugins/<repo-name>`. One
format, the page manifest, describes both. The current version is 2.
[ADR-017](adr/017-one-site-for-every-plugin-and-platform.md)
records why there is one format, and [ADR-016](adr/016-plugin-pages-with-authored-copy.md) and
[ADR-013](adr/013-opencode-plugin-pages-from-plugin-manifests.md) explain the pages it replaced.

The schema is `site/src/lib/page-manifest.ts`. It builds one schema for each source:

- A plugin in this repo keeps its manifest as a copy file in `site/src/content/plugins/`. See
  [Plugins in this repo](#plugins-in-this-repo).
- A plugin in another repo keeps its manifest in that repo, and this repo copies it. See
  [Plugins from other repos](#plugins-from-other-repos).

Version 1 manifests from other repos are still accepted. See [Version 1](#version-1).

## What every page shows

Every page under `/plugins/<name>` shows, from top to bottom: a hero (breadcrumb, chips, the
`title` as the page's only `h1`, the tagline, an install box with a tab per host, a GitHub button
and, when the plugin has an npm package, an npm button), What it does, What's inside, How it
works, Requirements, Security & provenance, Questions, and then the "More for <platform>" links
and "All plugins". The section eyebrows are numbered over the sections the page has, so a page
without What's inside or Questions has no gap in its numbers. A plugin from another repo has a
What's inside section only when its manifest has `inside`.

A synced plugin's page has the same address as an in-repo plugin's. The two OpenCode pages that
used to live under `/opencode/` redirect with a 301 from `/opencode/opencode-permission-reviewer`
and `/opencode/opencode-cache-manager`, each with and without a trailing slash, in
`site/public/_redirects`. A new synced plugin never had an `/opencode/` address, so it needs no
redirect line.

"More for <platform>" has a link for each platform the plugin installs on that has a page of
its own. A platform has one when its entry in `site/src/lib/platforms.ts` sets `pagePath`.
Claude Code (`/claude-code`), OpenCode (`/opencode`) and Orca (`/orca`) have one today.

The skills group inside What's inside has the id `skills`. No page links to it now, and every
link to a plugin goes to the top of its page. The id stays so that older links to
`/plugins/<name>#skills` still land on the group.

The `/plugins` catalogue lists every plugin, in-repo and synced, as a card that links to its
page. It has a filter chip for each platform at least one plugin installs on, and the chips
filter in place and write `?platform=<id>` to the address. An id no plugin has shows every card.
`tests/dist/links.test.ts` checks that every internal link in the built site, fragments
included, reaches a built page, a file or a redirect.

Version 2 adds `inside`, `insideNotes` and `security`. For a plugin in this repository, the page
shows What's inside, with the `insideNotes` as notes under their rows. For a synced plugin, it
shows What's inside from the manifest's `inside`. Both show the Security & provenance panel.

## The security panel

The panel is `site/src/components/plugins/SecurityPanel.tsx`. It shows what the plugin's project
publishes, and nothing the site makes up. The links come from `site/src/lib/security.ts`, which
turns a plugin's `security` data into these:

- The repository, and its security policy, `https://github.com/<repo>/security/policy`. Both
  always show.
- OpenSSF Scorecard, when `security.scorecard` is `true`.
- OpenSSF Best Practices and the Baseline level, when `security.bestPractices` is set. The
  number is the project's id on bestpractices.dev.
- "On your machine", a list of what the plugin does there, from `security.onYourMachine`.
- "Verify a release", a box holding the commands in `security.verify.commands` with one Copy
  button for all of them, and `security.verify.note` under it.
- A link to `/security`, the page that states the standard the project is held to.

A synced manifest with no `security` block shows only the repository and the policy link, and
the line "This project has not published provenance details for this page yet." It never shows
a Scorecard, Best Practices or verify command it was not given.

A plugin in this repo declares only `security.onYourMachine`, in its copy file. The site adds
the rest from the defaults in `site/src/lib/security.ts`: this repository, its Scorecard, the
Best Practices project, and a `gh attestation verify` command for the plugin's tarball.

## The security page

`/security` (`site/src/pages/security.astro`) has two parts. The standard is five cards, each
worded as what a project is held to, and a dark sixth card with the generic `gh attestation
verify <file> --repo <owner/repo>` command and a copy button. The table lists one row per repo: the plugins it
holds, its Scorecard and Best Practices links, or "Not published", and a link to each plugin's
panel. `securityRows` in `site/src/lib/security.ts` builds the rows, and the build fails when
two plugins of one repo declare a different Scorecard or Best Practices project.
A skill's page links the plugin's panel as "Security & provenance".

## Plugins in this repo

The copy for a plugin in this repo is `site/src/content/plugins/<name>.yaml`, loaded as the
`plugins` content collection. Start the file with two comment lines: the page's URL, and that
the fields are documented here.

### What comes from the catalog

These are not in the copy file, so they cannot drift from the plugin. A copy file that contains
`install`, `inside`, `verify` or `image` fails the build with the file's name.

- the plugin's description and version, and the lists of its skills, workflows, hooks, agents,
  commands and rules
- the install hosts, each with its platform: Claude Code, the skills CLI and, when the plugin
  has an OpenCode package, OpenCode
- the skills, each with its summary and a link to its page

The sitemap date is not in the copy file either. It is the latest commit to the plugin's
directory or its copy file, which `site/scripts/page-last-modified.ts` reads from git at build
time.

### Fields

Every field is required unless the table says optional. Unknown keys are rejected. Text
fields are trimmed. The limits count characters, and a list's limit counts its items.

| Field | Limit |
| --- | --- |
| `schemaVersion` | The number `2` |
| `title` | 3 to 60 characters. The page's `h1` |
| `seo.title` | 10 to 47 characters. The site appends `· AI Toolkit`, and search results cut a title at roughly 60 characters |
| `seo.description` | 70 to 160 characters |
| `tagline` | 20 to 220 characters |
| `summary` | Optional, 20 to 200 characters. Accepted, not shown yet |
| `chips` | Optional, 1 to 4 items of 1 to 24 characters. Accepted, not shown yet |
| `highlights.heading` | 3 to 80 characters |
| `highlights.items` | 3 to 6 items |
| `highlights.items[].label` | 1 to 16 characters |
| `highlights.items[].title` | 3 to 60 characters |
| `highlights.items[].body` | 10 to 260 characters |
| `howItWorks.heading` | 3 to 80 characters |
| `howItWorks.steps` | 2 to 6 items of 10 to 260 characters |
| `requirements.items` | 1 to 8 items of 3 to 200 characters |
| `insideNotes` | Optional, at most 12 entries. Shown under the matching row of What's inside |
| `insideNotes` key | `<kind>:<name>`, where kind is `skill`, `workflow`, `hook`, `agent`, `command` or `rule`, and name is letters, digits and hyphens |
| `insideNotes` value | 10 to 260 characters |
| `security.onYourMachine` | 1 to 6 items of 3 to 200 characters |
| `faq` | 3 to 8 entries |
| `faq[].q` | 5 to 120 characters |
| `faq[].a` | 10 to 400 characters |
| `links` | Optional, 0 to 8 entries |
| `links[].label` | 1 to 40 characters |
| `links[].href` | A URL that starts with `https://` |

`links` render as buttons at the foot of the Requirements section.

`insideNotes` is for a short text beside a component whose own description does not explain
it. The key names the component, for example `workflow:pr-review-stages`. The page shows each
note under its row, and a key that names a component the plugin does not ship fails the build
with the plugin's name and the key.

`security.onYourMachine` is required for a plugin in this repository. It lists what the plugin
does on a user's machine: hooks it installs, processes it starts, files it writes and network
it uses. A plugin that does little gets one or two items. Take each item from
`docs/SECURITY_ASSESSMENT.md`, `docs/ARCHITECTURE.md` or the plugin's README, state it plainly
and leave out words that reassure. The security panel shows it under "On your machine". It is
the only security field a copy file can set. The repository link, the scorecard, the Best
Practices project and the verify command are the same for every plugin in this repo, so the
site supplies them.

### Titles

`title` follows `<name>: <subject>`, with the plugin's name first and the subject in plain
words, for example `inertia-react: Inertia and React frontend skills`. `seo.title` is the
title in search results and is written separately. It must not name AI Toolkit, because the
site adds that.

### Text in copy files

Text is literal. The only formatting is inline code between backticks, so `pr-review` renders as
code. HTML, Markdown links, emphasis and any other markup show up as typed. An unmatched
backtick shows as a backtick. Backticks render as code in the `tagline`, the section headings,
the highlight titles and bodies, the steps, the requirements, the `insideNotes`, the questions
and answers, and the `security.onYourMachine` items.
`title`, `seo.title`, `seo.description` and the highlight and link labels are plain text, so
leave backticks out of them. Name a skill in backticks, and only name skills the plugin ships.

### Writing the copy

A page that repeats the home page's text risks being crawled and left out of the index, so
each manifest says things the site does not already say.

- Read the plugin's `plugin.json`, its README where it has one, every `SKILL.md`, and its
  agents and rules. Every factual claim must come from one of them: no number, version
  requirement or capability that they do not state.
- Do not repeat a sentence from the plugin's description, the marketplace description or a
  skill summary. Say what problem the plugin solves, how its skills fit together, what a
  session with it looks like, what it needs and where it stops. A test fails on any sentence
  of 40 characters or more that is the same as one of those, ignoring case and the
  punctuation that ends it. A reworded or partly copied sentence passes the test, and the
  rule still applies to it.
- Scope each claim to what the source says it for. Words such as "every" and "all" need a
  source that covers every case. Keep the condition when a source states one.
- Write plain, specific English with British spelling and short sentences. Avoid sales
  language, inflated claims, staged contrasts ("not X, but Y"), lists of three added for
  rhythm, and one-line closers that repeat the sentence before. Use no em or en dashes; a test
  fails on them.
- Requirements are what the sources say must be installed. A tool a skill's prompt tells the
  agent to use is behaviour, not a requirement.
- Leave out what the catalog shows. The install box has the install commands, so the copy may
  say that a route exists and what differs on it, but never spells a command out. The chips
  have the counts, so the copy says "the skills" or "its rules" and never how many. Numbers
  that describe behaviour, such as thresholds, limits and versions, stay.
- Write numbers from one to nine as words in running prose, and use digits for versions,
  thresholds and anything in code.
- FAQ questions are ones a person would type into a search box: what the plugin needs, whether
  it works outside Claude Code, how it differs from the plugin next to it, what it does not do.
- Reread the finished text for stock phrasing, then check again that it still says only what
  the sources support and still fits the limits.
- Start the file with two comment lines: the page's URL, and that the fields are documented
  here.

`site/scripts/plugin-copy.test.ts` checks the sentence overlap, the dashes, `seo.title`, the
install commands and the counts of skills, rules and agents for every plugin.

### Adding a plugin to this repo

Write `site/src/content/plugins/<name>.yaml` and register the plugin on the site as listed in
step 2 of "Adding a new plugin" in [MAINTENANCE.md](MAINTENANCE.md).

A plugin with no copy file, or a copy file with no plugin, fails the build with
`plugins collection and the catalog disagree`, and fails `site/scripts/catalog-coverage.test.ts`.

## Plugins from other repos

Each plugin that lives in its own repo gets a page at
`https://toolkit.noppu.com/plugins/<repo-name>`, for example
`https://toolkit.noppu.com/plugins/opencode-cache-manager`, and is listed on `/plugins`. The first
two such pages were once under `/opencode/`, which still redirects to them. The page comes from one
file in the plugin's own repo, `docs/toolkit-page.yaml`, and the images that file names. This repo
copies both at each release of the plugin, from npm or from GitHub.
[ADR-013](adr/013-opencode-plugin-pages-from-plugin-manifests.md) explains why. A platform page
(`/opencode`, `/claude-code`, `/orca`) also lists the plugin when that page has a `built-for` or
`also-on` block that matches it.

### What gets synced

`npm run sync:plugins -w site` finds the plugin's latest release and fetches the repo at the tag
`v<version>`. A lock entry with a `package` reads the `latest` dist-tag of that npm package. An
entry without one, for a plugin that has no npm package, takes the tag its repo's latest GitHub
release points at: the sync asks `https://github.com/<repo>/releases/latest` without following
the redirect and reads the tag from its `Location`. A repo with no release, or a release whose
tag is not `vX.Y.Z` (an optional pre-release suffix is allowed), fails that plugin and the others still sync. That tag has to exist, and the
`package.json` at the tag has to carry the same version and a license. Its `name` is the npm
package, or the plugin name when the entry has none. The page shows the version and license from
that `package.json`. A manifest's `security.bestPractices` project must belong to the plugin's
repo: the sync reads `https://www.bestpractices.dev/projects/<id>.json` and compares its
`repo_url` with `https://github.com/<repo>` (case, one trailing `/` and one trailing `.git` are
ignored). A project for another repo, or one that cannot be read, fails that plugin. A change to
the manifest appears on the site after the next release of the plugin, and after a maintainer
merges the sync pull request.

### Fields

Every field is required unless the table says optional. Unknown keys are rejected. Text
fields are trimmed, except `requirements.config.code`, which keeps its whitespace. The limits
count characters, and a list's limit counts its items.

| Field | Limit |
| --- | --- |
| `schemaVersion` | The number `2` |
| `title` | 3 to 60 characters |
| `seo.title` | 10 to 47 characters. The site appends `· AI Toolkit` |
| `seo.description` | 70 to 160 characters |
| `tagline` | 20 to 220 characters |
| `summary` | 20 to 200 characters |
| `chips` | 1 to 4 items of 1 to 24 characters |
| `image.src` | Image path, `.png`, `.jpg` or `.jpeg`, at least 1200 × 600 |
| `image.alt` | 10 to 250 characters |
| `install.hosts` | 1 to 3 hosts |
| `install.hosts[].platform` | `claude-code`, `skills-cli`, `opencode` or `orca` |
| `install.hosts[].label` | 1 to 24 characters, different for each host |
| `install.hosts[].commands` | 1 to 3 items of 1 to 200 characters |
| `install.hosts[].note` | Optional, 1 to 200 characters |
| `install.note` | Optional, 1 to 200 characters |
| `inside` | Optional, 1 to 12 items. Shown as What's inside |
| `inside[].label` | 1 to 16 characters |
| `inside[].title` | 3 to 60 characters |
| `inside[].body` | 10 to 260 characters |
| `security.scorecard` | Optional, `true` or `false`. Whether the repo has an OpenSSF Scorecard. `true` shows the Scorecard link |
| `security.bestPractices` | Optional, a positive whole number: the project's OpenSSF Best Practices id. Shows the Best Practices and Baseline links. It must be the project of the plugin's own repo, or the sync fails that plugin |
| `security.verify.commands` | Optional block. 1 to 3 items of 1 to 200 characters. Shown under "Verify a release" |
| `security.verify.note` | Optional, 1 to 200 characters. Shown under the commands |
| `security.onYourMachine` | Optional, 1 to 6 items of 3 to 200 characters. Shown under "On your machine" |
| `highlights.heading` | 3 to 80 characters |
| `highlights.items` | 3 to 6 items |
| `highlights.items[].label` | 1 to 16 characters |
| `highlights.items[].title` | 3 to 60 characters |
| `highlights.items[].body` | 10 to 260 characters |
| `howItWorks.heading` | 3 to 80 characters |
| `howItWorks.steps` | 2 to 6 items of 10 to 260 characters |
| `howItWorks.figure` | Optional |
| `howItWorks.figure.src` | Image path, `.png`, `.jpg`, `.jpeg` or `.svg` |
| `howItWorks.figure.alt` | 10 to 250 characters |
| `howItWorks.figure.caption` | Optional, 1 to 140 characters |
| `requirements.items` | 1 to 8 items of 3 to 200 characters |
| `requirements.config` | Optional |
| `requirements.config.path` | 1 to 120 characters |
| `requirements.config.language` | `json`, `jsonc` or `sh`. Reserved for syntax highlighting, which the page doesn't do |
| `requirements.config.code` | Not empty, at most 40 lines |
| `faq` | Optional, 0 to 8 entries |
| `faq[].q` | 5 to 120 characters |
| `faq[].a` | 10 to 400 characters |
| `links` | Optional, 0 to 8 entries |
| `links[].label` | 1 to 40 characters |
| `links[].href` | A URL that starts with `https://` |

Each host is one tab in the install box and names the platform it installs on. Two hosts can
share a platform, because their labels differ. The platform ids are listed in
`site/src/lib/platforms.ts`.

`inside` describes what a plugin ships, for plugins whose parts the site cannot read from
files. `security` is what the plugin declares about itself. The page shows only what the
manifest declares, with nothing filled in by the site. A manifest with no `security` block gets
the "not published" line described in [The security panel](#the-security-panel).

### Text

Text is literal. The only formatting is inline code between backticks, so `cacheProfiles`
renders as code, and only in these fields:

- `tagline` and `summary`
- `install.note` and `install.hosts[].note`
- `highlights.heading`, `highlights.items[].title` and `highlights.items[].body`
- `howItWorks.heading`, `howItWorks.steps` and `howItWorks.figure.caption`
- `requirements.items`
- `faq[].q` and `faq[].a`
- `inside[].title`, `inside[].body`, `security.onYourMachine` and `security.verify.note`

Every other field shows backticks as typed. HTML, Markdown links, emphasis and any other
markup show up as typed everywhere. An unmatched backtick shows as a backtick.

### Images

Image paths are relative to `docs/`, the folder that holds the manifest, so
`images/social-preview.png` means `docs/images/social-preview.png`. A path can contain `..`
only if it stays inside `docs/`. It can't start with `/`, contain a backslash, or have a
segment that falls outside `A-Z a-z 0-9 . _ -` or starts with a dot or hyphen. Each file is
at most 1 MiB.

`image.src` is the page's hero image and its social preview. It takes `.png`, `.jpg` or
`.jpeg`, and the sync rejects anything under 1200 × 600. Use a 2:1 image, such as
1200 × 600, because the social image is cropped to 1200 × 600 and any other ratio loses
its edges.

`howItWorks.figure.src` also takes `.svg`. The sync rejects an SVG that has any of these:

- a `<script>` element, or an event-handler attribute such as `onload`
- a `javascript:` URL, also with a tab or line break inside it
- a `<foreignObject>` element
- an internal DTD subset or an entity declaration
- UTF-16, bytes that aren't valid UTF-8, or an XML declaration naming another encoding
- a control character other than tab, line feed and carriage return

Element names match with any namespace prefix, such as `<svg:script>`. The first three checks
run after character references are decoded, so `&#106;avascript:` counts as `javascript:`.

### Example

Abridged from the Cache Manager's manifest, as it would read at version 2. The comments mark where a real manifest has more
entries to meet the minimums above.

```yaml
schemaVersion: 2
title: OpenCode Cache Manager
seo:
  title: 'OpenCode Cache Manager: TTL and keepalive'
  description: >-
    An OpenCode plugin for Claude and GPT-5.6+ prompt caching: pick a 5m, 1h or hybrid TTL per
    session, and keep idle caches warm with pings.
tagline: >-
  Take control of your prompt cache. Pick a 5m, 1h or hybrid TTL per session, and keep idle
  caches warm with pings so they don't expire while you're away.
summary: >-
  Pick a 5m, 1h or hybrid prompt-cache TTL per session, and keep idle caches warm with keepalive
  pings. Tuned for Claude and GPT-5.6+.
chips:
  - OpenCode V2
  - keepalive pings
image:
  src: images/social-preview.png
  alt: >-
    Cache Manager, an OpenCode plugin: after 15 minutes away, the default 5m cache has expired.
    With keepalive, pings keep it warm.
install:
  hosts:
    - platform: opencode
      label: OpenCode V2
      commands:
        - opencode plugin add @noppu-labs/opencode-cache-manager
  note: Also published unscoped as `opencode-cache-manager`.
highlights:
  heading: Stop paying to rewrite the cache.
  items:
    - label: ttl
      title: A TTL per session
      body: >-
        Switch any session to `5m`, `1h` or `hybrid` with `/cache-manager`.
    # two to five more items
howItWorks:
  heading: What happens to each request.
  steps:
    - >-
      OpenCode builds the request. On Claude it marks its own cache breakpoints.
    # one to five more steps
  figure:
    src: images/sidebar.svg
    alt: >-
      The Cache section of the OpenCode sidebar: status warm, 92% cached, expires 14:52.
    caption: The sidebar's Cache section during an idle stretch.
requirements:
  items:
    - OpenCode V2 2.0.22 or later
  config:
    path: ~/.config/opencode/opencode.jsonc
    language: jsonc
    code: |
      {
        "plugins": [{ "package": "@noppu-labs/opencode-cache-manager" }]
      }
faq:
  - q: Do keepalive pings cost money?
    a: >-
      Yes. Each ping is a real request that reads the whole context from cache.
links:
  - label: Supported providers
    href: https://github.com/noppu-labs/opencode-cache-manager/blob/main/docs/SUPPORTED_PROVIDERS.md
```

### Adding a plugin from another repo

1. Release the plugin, to npm or as a GitHub release, and tag each release `v<version>` in its
   repo. Name the repo after the plugin: the page's URL and the lock key are the repo name, in
   lowercase letters, digits and single hyphens.
2. Put `docs/toolkit-page.yaml` and its images in the plugin repo, and release them.
3. Add an entry to `site/synced-lock.json` with only the repo and the package (leave out
   `package` for a plugin that is not on npm):

   ```json
   "opencode-example": {
     "repo": "noppu-labs/opencode-example",
     "package": "@noppu-labs/opencode-example"
   }
   ```

   With no `package`, the sync takes the repo's latest GitHub release:

   ```json
   "orca-example": { "repo": "noppu-labs/orca-example" }
   ```

   The `package.json` at that tag must have the plugin's name, the tag's version and a
   `license`.

4. Run `npm run sync:plugins -w site`. It fills in the rest of the entry and copies the
   files. Commit both.
5. Check the copy that names the plugins. The sync doesn't touch it. The platform pages and the
   catalogue list plugins from the model, so a new plugin appears on its platforms' pages with
   no edit. Only authored text can go stale: a `tagline`, `card` or `heading` in
   `site/src/content/platforms/<id>.yaml` that counts or names the plugins, and the
   `description` in `PLUGINS_HEAD` in `site/src/lib/pages.ts`.
6. Revisit the two home strings written by hand. The lede's platform list is derived from the
   plugins, so a new platform appears there on its own; its topic words (code review, PHP
   editing and so on) are in `site/src/lib/home.ts` and name what the plugins do. All of
   `HOME_DESCRIPTION` in `site/src/lib/pages.ts` is hand-written, platform list included.
   Give the plugin an accent too: a `--palette-<name>` in `site/src/css/tokens/primitives.css`,
   its `--color-plugin-<plugin>` in `semantic.css` and both class entries in
   `site/src/lib/plugins.ts`. Without them its chip and tags fall back to the brand pink.

The sync stops with an error that names the plugin and the field when something is wrong,
and it writes nothing for that plugin.

### Removing a plugin

Delete the plugin's entry from `site/synced-lock.json` and its folder under
`site/src/content/synced/`. The sync only writes the plugins the lock lists, so it never
deletes a folder whose entry is gone. Until the folder is deleted, `--check` and the site
build fail. Then check the same copy as in step 5 of adding one.

### Previewing an unreleased manifest

`--ref <name>=<ref>` syncs one plugin from a tag, branch or commit instead of its latest
release:

```sh
npm run sync:plugins -w site -- --ref opencode-cache-manager=docs/toolkit-page
```

The lock entry then records the ref. Run `npm run dev -w site` to see the page. The sync only
checks that the tag matches `package.json` when it follows a release (npm or GitHub), so a
branch can carry any version. CI fails while an entry is pinned to a ref, so put it back with a
plain `npm run sync:plugins -w site` before opening the pull request.

`npm run sync:plugins -w site -- --check` runs offline. It lists every copy that differs
from the lock and every entry that isn't on its release tag.

## Platform pages

A platform that has its own page (`/opencode`, `/orca` and `/claude-code` today) gets it from one file:
`site/src/content/platforms/<id>.yaml`, where `<id>` is a platform id from
`site/src/lib/platforms.ts`. `site/src/pages/[platform].astro` builds a page for each file.
The cards on the page come from the plugin model, so the file holds only the words around
them. The schema is `platformPageSchema` in `site/src/lib/platform-page.ts`.

| Field | Limits | Where it shows |
| --- | --- | --- |
| `title` | 3 to 60 characters; must contain the platform's label | The `h1`; the label is highlighted |
| `seo.title`, `seo.description` | 10 to 47 and 70 to 160 characters | The `<title>` (the site adds " · AI Toolkit") and the meta description |
| `chip` | 3 to 40 characters | The chip above the `h1` |
| `tagline` | 20 to 400 characters | The paragraph under the `h1` |
| `card` | 20 to 160 characters | The line for this platform on the home page's platform card |
| `sections` | 0 to 4 entries of `body` (20 to 600) and an optional `heading` (3 to 80) | Paragraphs between the hero and the blocks |
| `blocks` | 1 to 3 entries, each kind once: `kind`, `heading` (3 to 80), optional `lede` (10 to 220) | The numbered blocks, in the file's order |
| `outro` | `text` (10 to 200) and `linkLabel` (3 to 40) | The band at the bottom, which links `/plugins` |

Text fields follow the copy rule in [Text in copy files](#text-in-copy-files): backticks and
nothing else. Keep counts out of the copy; the cards and lists show them.

A block `kind` picks its entries from the plugin model, and a block with no entries is left
out, with the numbering closing up:

- `built-for`: the plugins whose only platform is this one, as cards with the platform's
  install command and a Copy button. The eyebrow reads `0N / Built for <label>`.
- `also-on`: the plugins that install here and elsewhere, as cards with their platform tags
  and no command. The eyebrow reads `0N / Also on <label>`.
- `skills`: the skills of the in-repo plugins that have a host for the platform, each a link to
  `/skills/<name>`. The eyebrow reads `0N / Skills you can load`. The build fails when a
  platform that does not load skills (`loadsSkills` is false in the registry) has one.

To add a platform page:

1. Give the platform a `pagePath` of `/<id>` in `site/src/lib/platforms.ts`. The footer's
   Platforms column and the plugin pages' "More for <label>" links follow from it. Its `logo`
   is optional.
2. Write `site/src/content/platforms/<id>.yaml`. Do this in the same change as step 1: the
   build fails when one exists without the other.
3. Build. The build fails, naming the id, when the file has no registry `pagePath` or the
   registry has a `pagePath` and no file, when the `pagePath` is not `/<id>`, and when `<id>`
   is a path another page or the Worker owns: `api`, `plugins`, `privacy`, `security`,
   `skills` or `tools` (`RESERVED_PATHS`).

### Logos

Each `logo` keeps its owner's paths and colours; only a `<title>` is added, and Orca's white mark
sits on a `#0a0a0a` tile:

- `site/public/platforms/claude-code.svg` is the Claude mark from `https://claude.ai/favicon.svg`.
- `site/public/platforms/orca.svg` is Orca's mark from `https://orca.dev/logo.svg`. It is white,
  so it sits on a `#0a0a0a` rounded square, the way Orca's app icon shows it. `biome.json` turns
  `noHexColors` off for this file because the mark keeps its hex fill.
- `site/public/platforms/opencode.svg` is OpenCode's mark from `https://opencode.ai/brand`.
  OpenCode is a trademark of Anomaly.

The marks belong to their owners and are shown to name the platform, not to suggest an
endorsement. Take a logo down, and drop the platform's `logo`, if its owner asks.

## Version 1

Version 1 is the format the OpenCode plugin repos use today. The site still accepts it, with
the same fields and limits as before, and reads it as version 2 through a normaliser in
`site/src/lib/page-manifest.ts`.

What version 2 changes:

- Every `install.hosts[]` entry names a `platform`. A version 1 manifest has no platform, so
  the site gives each of its hosts the platform `opencode`.
- `inside` and `security` are new and optional. A version 1 manifest has neither, so its page
  has no What's inside section, and its security panel has only the repository and policy
  links and the "not published" line.
- `seo.title` is 10 to 47 characters, not 10 to 60.

A repo moves to version 2 when its next release carries these three edits: set
`schemaVersion: 2`, add `platform` to each host, and shorten `seo.title` to 47 characters or
fewer. The `inside` and `security` blocks can follow in the same release or a later one.
Nothing forces the move. A plugin on version 1 cannot supply those two blocks.
