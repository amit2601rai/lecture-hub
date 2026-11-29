# LectureHub

University lectures and course series from YouTube — **Physics · Maths · CS · Space only**.

Site: https://amit2601rai.github.io/lecture-hub/ (open in Safari → Share → **Add to Home Screen**)

## How it stays up to date
A GitHub Action (`.github/workflows/pages.yml`) runs **every 3 hours**, on every push, and on demand (Actions → *Build library & deploy site* → **Run workflow**). It:
1. reads `site/channels.txt`,
2. fetches each channel's 50 newest uploads + its playlists (≈2 API units per channel, no `search.list`),
3. keeps only items the classifier in `site/core.js` puts in Physics/Maths/CS/Space,
4. merges with the previously published `library.json` (so older lectures are kept, up to 3,000),
5. deploys `site/` to GitHub Pages.

The page loads that `library.json` on open, so it is fresh even if you haven't opened it in days. If you add your own API key in the page's Settings, it can also refresh live and include your YouTube subscriptions.

## One-time setup
1. **API key for the Action:** Google Cloud → enable *YouTube Data API v3* → Credentials → *Create API key*. Restrict it to *YouTube Data API v3* only (no website restriction: it's called from GitHub's servers).
2. Repo → Settings → Secrets and variables → Actions → **New repository secret**: name `YT_API_KEY`, value = that key.
3. Repo → Settings → Pages → Source: **GitHub Actions** (if not already set).
4. Actions → *Build library & deploy site* → **Run workflow**.

Optional, for the page's live refresh: a *second* API key restricted to the website `https://amit2601rai.github.io/*`, pasted into the page's Settings (stored only in your browser).

## Customising
- **Channels:** edit `site/channels.txt` (`@handle [physics|maths|cs|space]`). Commit → the site rebuilds.
- **What counts as each subject:** weights, threshold and exclusions in `site/core.js`.

## Layout
- `site/` — the web app (`index.html`, `core.js`, `channels.txt`; `library.json` is generated)
- `scripts/build-library.js` — the builder the Action runs (`YT_API_KEY=… node scripts/build-library.js` locally)
- `ios/` — native SwiftUI version (see `ios/README.md`)
