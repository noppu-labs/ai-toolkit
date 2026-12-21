# ADR-017: One site for every plugin and platform

## Status

Accepted, implemented except the Orca plugin and its platform pages, which a later change adds.
Amends [ADR-013](013-opencode-plugin-pages-from-plugin-manifests.md) (the manifest
format and the `/opencode/<name>` pages) and [ADR-016](016-plugin-pages-with-authored-copy.md)
(the second page schema). Builds on [ADR-012](012-astro-for-the-project-website.md).

## Context

toolkit.noppu.com started as the page for this repo's Claude Code marketplace. It has since
grown in three ways, and the structure has not followed.

- It lists OpenCode plugins that live in other repos, and plugins for more platforms are
  coming. The first is a plugin for Orca. Later, standalone projects that are not plugins will
  need a place too.
- A plugin's URL and page design depend on which repo its code is in. In-repo plugins live at
  `/plugins/<name>`, synced ones at `/opencode/<name>`, and the nav gives OpenCode a tab of its
  own. A new platform would need a new tab and a new path.
- Two formats describe a page. The synced manifest has install commands, an image and a
  summary. The in-repo copy file has none of those and reads its install commands from the
  catalog. Their limits differ, and each has its own schema module and its own documentation.

The page also shows less than a plugin ships. It lists skills only, though plugins also ship
workflows, hooks, agents, commands and rules. The security section is written for this repo
alone, so a plugin from another repo has nowhere to say how its releases are built or what it
does on a user's machine.

## Decision

### One site structure

Every plugin will have a page at `/plugins/<name>`, whatever repo it comes from, and all pages
will share one design. Plugin names share one namespace, and the build will fail on a duplicate.

The nav will be Plugins, Skills, Security and GitHub. A platform is a property of a plugin, not a
nav entry. The site has a fixed, typed list of platforms: `claude-code`, `skills-cli`,
`opencode` and `orca`. A plugin's platforms come from its install hosts and are never stored
separately. Adding a platform adds an entry to that list and, optionally, a platform page.

A platform page will be a guide to getting more from that platform with the toolkit's plugins and
skills. It will live at a top-level path, `/opencode`, `/claude-code` or `/orca`, and exist only
when its copy file exists. A platform slug that matches a top-level page (`plugins`, `skills`,
`security`, `privacy` or `tools`) will fail the build. The old `/opencode/<name>` URLs will
redirect with a 301 to `/plugins/<name>`, as explicit lines in `site/public/_redirects`.

A `/plugins` catalogue will list every plugin with a filter chip for each platform. The chips
will filter in place, because a visitor often wants to narrow the list there and then, and they
will write `?platform=<id>` to the address without changing the canonical link. The platform pages
will sit beside it for people who want guidance, not a list.

Pages for standalone projects (`/tools/<name>`) are not built. They arrive with the first
standalone project that is public.

### One manifest format, version 2

One schema module, `site/src/lib/page-manifest.ts`, replaces the two page schemas. It builds
one schema for each source, a synced manifest from another repo and an in-repo copy file, and
the two differ only in which fields are required, optional or forbidden. An in-repo copy file
cannot set `install`, because the catalog derives it.

Version 2 adds three things to the synced manifest. Each install host names its platform.
`inside` lists what a plugin ships, for plugins whose files the site cannot read. `security`
holds the evidence a plugin declares about itself. In-repo copy files gain `insideNotes`, a
short text for a component that needs explaining, and `security.onYourMachine`. The
`seo.title` limit is 47 characters for both sources at version 2, because the site appends
the suffix "· AI Toolkit" and search results cut a title at roughly 60.

Version 1 manifests stay valid with the same fields and limits. A normaliser reads them as
version 2: each host gets the platform `opencode`, since every version 1 manifest is for an
OpenCode plugin, and `inside` and `security` are absent. The sync and the lock accept both
versions. One guide, [plugin-pages.md](../plugin-pages.md), replaces the two format documents.

### Site-wide security, plus evidence on each plugin

`/security` will state the standard every listed project is held to: releases built in CI from a
tagged commit with build provenance, OpenSSF Scorecard and Best Practices, pinned
dependencies, and how to report a vulnerability. Each plugin page will then have a Security and
provenance panel that will show only what the plugin's data declares: its repo and `SECURITY.md`,
a Scorecard link, Best Practices links, the commands that verify a release, and what the plugin
does on a user's machine. A plugin that declares nothing will show its repo links and a line
saying the project has not published details for this page. The panel never claims more than
the data holds.

### What a plugin page shows

The page's What's inside section lists everything a plugin ships. For in-repo plugins the
catalog reads skills, workflows, hooks, agents, commands and rules from the plugin's files. It
reads a workflow's `meta` as a literal and never imports or runs plugin code. Synced plugins
describe theirs in `inside`. A kind with no entries shows no group.

### Delivery

The work ships in three plans. The first, the foundation, adds the shared manifest, the
platform list, the catalog's reading of every component kind and the What's inside section on
the existing plugin pages. The second moves every plugin to one page template and adds the
catalogue, the skills page, the security page, the platform pages and the new home. The third
adds the Orca plugin. A plan is written after the one before it merges.

The platform pages are built: `/opencode` is made from
`site/src/content/platforms/opencode.yaml` and the plugin model, the footer's Platforms column
links each platform that has a page (the navigation no longer has an OpenCode entry), and the
build fails, naming the id, when a platform page's id is a reserved top-level path or disagrees
with the platform registry. The `/security` page is built: it states the standard a project is
held to and lists, per repo, the Scorecard and Best Practices evidence its plugins declare. The
navigation's Security entry points at it. The `/skills` catalogue is built: it moved off the
home page, and a small script on the home page sends an old `/?skill=`, `/?plugin=` or `/?q=`
link to `/skills` with the same parameters. The `/plugins` catalogue with its platform chips and
filter is built, and so is every plugin at `/plugins/<name>`, with the 301 lines in
`site/public/_redirects` for the two old `/opencode/` addresses and the build failure on a
duplicate plugin name. The new home page is built: it introduces the toolkit across platforms
and links to the catalogue, the skills page, the platform pages and the security page, and the
navigation reads Plugins, Skills, Security and GitHub.

## Rejected

- One plan and one stack for everything. It would be written against code that does not exist
  yet, and a stack that long is hard to keep restacked during review.
- A nav entry for each platform. Every new platform would add a tab, and a plugin that works on
  three platforms would sit under three of them.
- A page for each platform that also lists every plugin, with filter chips as links to those
  pages. A visitor who wants to filter the list would leave the list. The chips filter in
  place, and the platform pages carry guidance.
- Keeping two manifest formats, one for each source. They would drift further, and the sync
  and the build would keep two sets of limits.
- Requiring every synced repo to move to version 2 at once. The two OpenCode repos release on
  their own schedule, and a hard requirement would break their pages on the next sync.

## Consequences

### Positive

- A plugin gets the same page, the same URL pattern and the same install box whatever repo it
  lives in. A new platform is data, not a new section of the site.
- A visitor sees what a plugin ships and what it does on their machine, with the evidence the
  plugin declares and nothing it does not.
- One schema module and one guide replace two of each, so a limit changes in one place.

### Negative

- The site keeps a normaliser for version 1 manifests for as long as any repo publishes one.
  The two versions also differ in `seo.title` length, so a manifest can be valid at version 1
  and invalid after a move to version 2 until its title is shortened.
- The `/opencode/<name>` redirects have to stay for at least a year, and the test that checks
  each synced plugin has its line has to stay with them.
- A repo that stays on version 1 cannot show security details or an inside list on its page.
  Showing them needs a release of that repo.
- Plugin pages have more to keep current. Every in-repo plugin needs `onYourMachine` copy, and
  copy that says a plugin does nothing locally goes stale when the plugin changes. The tests
  check its form, not its truth.
- The typed platform list is code. Adding a platform needs a site change and a deploy, not
  only a manifest.
- Until the later plans merge, the site shows the new data on the old pages. The nav, home page
  and `/opencode` still describe the old structure.
