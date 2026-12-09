---
title: Installation Guide
description: Load the extension in Chrome or Firefox — guided, manual, or permanent.
tags: [setup, guide]
order: 1
pinned: true
---

# Installation Guide

The fastest path is the guided installer; manual steps follow for people who prefer doing it by hand. Just want to *see* it first? Use [[Running a Trial|the trial]] instead — zero clicks, nothing installed.

## Guided install (recommended)

```bash
npm install
npm run install-ext
```

The installer builds `dist/` if needed, detects your browsers (Chrome, Brave, Edge, Chromium, Firefox on macOS/Linux/Windows), opens the right extensions page, and puts the exact path in your clipboard — you finish with the 2–3 clicks browsers require for unpacked extensions (there is deliberately no deep link that installs one).

Non-interactive variants:

```bash
npm run install-ext -- --list                # show detected browsers
npm run install-ext -- --browser firefox     # skip the prompt
npm run install-ext -- --dry-run             # print the plan, run nothing
```

## Manual: Chrome, Brave, Edge, Chromium

1. Open `chrome://extensions` (or `brave://extensions`, `edge://extensions`)
2. Enable **Developer mode** (top-right toggle)
3. Click **Load unpacked** and select the `dist/` folder

The extension persists across restarts.

## Permanent Firefox and Zen from source

Normal Firefox requires Mozilla to sign a local build, even if you only install
it on your own computer. Signing is unlisted and does not create a public
AMO listing. A signed build needs Firefox 140 or a compatible Zen release.
Keep the existing Gecko ID so signed updates are recognized as the same add-on.

1. Run `npm ci`, then `npm run package:firefox` (requires Git and `zip` on PATH).
2. On [Mozilla's Developer Hub](https://addons.mozilla.org/developers/), submit
   the Firefox ZIP from `artifacts/` for **self-distribution** and attach the
   matching `-source.zip` for review. Download the signed XPI when it is ready.
3. In Firefox or Zen, open `about:addons`, select **Install Add-on From File…**
   in the gear menu, then choose the signed XPI. Don't unzip it.
   In Firefox, `npm run install-ext -- --xpi /path/to/signed.xpi` also guides
   this step.

Once you have signing access to the add-on, the CLI can do step 2. Set
`WEB_EXT_API_KEY` and `WEB_EXT_API_SECRET` in your local shell (don't commit
them), then run:

```sh
npm run sign:firefox -- --version 0.3.0.1
```

This submits an unlisted build to Mozilla and saves the signed XPI under
`artifacts/` when approved. Use a new version for each changed submission
and choose one above the version already installed. Leave off `--version` to
use the repo's manifest version, as for a release. Local version overrides
do not modify the source manifest or Chromium builds. If approval takes
longer than the command waits, get the signed file from Developer Hub rather
than submitting the same version again. New build inputs under `src/` or
`icons/` must be tracked by Git before packaging, so the review archive
can reproduce them.

If replacing a temporary build, export any staged drafts while it is still
loaded and note your Confluence attachments. Removing an add-on can remove
its local storage. Same-ID migration from a temporary build has not been
verified; use a disposable profile to check it first.

## Temporary Firefox and Zen testing

1. Open `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on…**.
3. Select `dist-firefox/manifest.json`.

A temporary add-on is removed when the browser closes.

## After installing

- [ ] Visit any GitHub repository and look for the **Docs** tab next to Code and Issues
- [ ] Optional: add a GitHub token via the toolbar icon → **Options** for private repos and a 5,000 req/h limit
- [ ] Read the [[Frontmatter Reference]] to make your own repo's docs shine

## Upgrade from GitHub Docs Tab

Github++ uses a new Firefox extension ID. Firefox treats it as a separate extension.
Remove the old extension before you use Github++ on the same page.
Enter your settings and token in the new extension’s Options page.
