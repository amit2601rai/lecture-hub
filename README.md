# Learning Hub

Two kinds of material per track, in one app:
- **Videos & Courses**: university lectures and course series from YouTube in five tracks: **Physics · Space · Maths · Computer Science · AI Research**. Each track is split into areas (e.g. CS › Distributed Systems, Databases & Storage, Streaming & Big Data). AI Research means how AI works (models, theory, the maths), not using AI tools.
- **Articles**: your own notes from the private `knowledge-vault` repo, but **only the ones you publish**, rendered with maths (KaTeX), code highlighting, tables of contents and links between notes.

Site: https://amit2601rai.github.io/learning-hub/ (open in Safari → Share → **Add to Home Screen**). The old `/lecture-hub/` address stops working after the rename.

## Articles: publishing notes from knowledge-vault
Nothing in the vault is public unless you opt it in. Either:
- put front matter at the very top of a note:
  ```
  ---
  publish: true
  ---
  ```
- or list paths / globs in `publish.txt` at the vault root:
  ```
  02-mathematics/formal-logic.md
  01-computer-science-and-engineering/ds-and-algo/        # a whole folder
  01-computer-science-and-engineering/system-design/**/*.md
  !01-computer-science-and-engineering/ds-and-algo/trie.md   # exclude
  ```
  `publish: false` in a note always wins over `publish.txt`.

The track comes from the top folder (`01-computer-science-and-engineering` → CS, `02-mathematics` → Maths, `03-physics` → Physics, `04-career-and-personal-growth` → Career & Growth). The area comes from the next folder, and deeper folders become groups. You can override these with `track:` (cs, maths, physics, space, ai, growth), `area:` or `title:` in the front matter.

What the build does with a published note: it strips the front matter, turns links to other published notes into in-app links, turns links to anything private into plain text (so no private file name reaches the site), and copies only the images the note uses. The vault itself is never part of the deployed site.

Check what would be published, locally: `node scripts/build-articles.js ../knowledge-vault --list`

**One-time setup**
1. Create a fine-grained token (GitHub → Settings → Developer settings → Fine-grained tokens): repository access **only knowledge-vault**, permission **Contents: Read-only**.
2. In this repo: Settings → Secrets and variables → Actions → New secret **`VAULT_TOKEN`** = that token.
3. Run the workflow once. New notes then appear on the next build (every 3 hours or on any push here).

Optional, for publish-on-push: add a workflow in knowledge-vault that sends a `vault-updated` [repository_dispatch](https://docs.github.com/en/rest/repos/repos#create-a-repository-dispatch-event) to this repo (needs a token with Contents: write on this repo).

## How it stays up to date
A GitHub Action (`.github/workflows/pages.yml`) runs **every 3 hours**, on every push, and on demand (Actions → *Build library & deploy site* → **Run workflow**). It:
1. reads `site/channels.txt`,
2. reads each channel's **public YouTube feed** (newest ~15 uploads, Shorts excluded), scans its public **Playlists tab for courses**, and reads any course playlists you list — **no API key needed**,
3. keeps only items the classifier in `site/core.js` puts in one of the five tracks (max two per item), and tags its areas,
4. merges with the previously published `library.json` (so older lectures are kept, up to 3,000),
5. deploys `site/` to GitHub Pages.

The page loads that `library.json` on open, so it is fresh even if you haven't opened it in days. The page itself needs no key or sign-in; ↻ Refresh just reloads the latest build.

## One-time setup
1. Repo → Settings → Pages → Source: **GitHub Actions**.
2. Actions → *Build library & deploy site* → **Run workflow**.

That's all. **Optional API key:** adding a `YT_API_KEY` repository secret switches the build to the YouTube Data API, which reads 50 uploads per channel and lists every playlist on a channel (not just the first page of its Playlists tab). Without it, add any course the scan misses by playlist ID in `channels.txt`.

## Customising
- **Channels & courses:** edit `site/channels.txt` — `@handle`, `UC…` channel ID, or `PL…` playlist ID, optionally followed by a track or `track:area` hint (e.g. `cs:databases`, `ai:llm`; the full list is at the top of the file). Commit → the site rebuilds. If the Action log warns that a handle couldn't be resolved, swap it for the channel's `UC…` ID.
- **What counts as each subject:** weights, threshold and exclusions in `site/core.js` (mirror changes in `ios/LectureHub/TopicClassifier.swift`). `node scripts/selftest.js` checks the classifier offline.

## Layout
- `site/` — the web app (`index.html`, `core.js`, `notes.js`, `channels.txt`; `library.json`, `articles.json` and `notes/` are generated)
- `scripts/build-articles.js` — publishes opted-in notes from the vault (`scripts/articles-selftest.js` tests it offline)
- `scripts/build-library.js` — the builder the Action runs (`YT_API_KEY=… node scripts/build-library.js` locally)
- `ios/` — native SwiftUI version (see `ios/README.md`)

## Navigation
Videos (track → area, latest lectures, format filter) · Courses · Articles (track → area → folder, with reading progress) · Continue (articles you're reading, courses in progress, recently watched) · Search (videos, courses and articles). Links like `#browse/cs/databases` open straight into an area. Each build writes a coverage report (items per area, share in "Other") to the Action's summary page.
