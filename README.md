# LectureHub

University lectures and course series from YouTube — **Physics · Maths · CS · Space only**.

Site: https://amit2601rai.github.io/lecture-hub/ (open in Safari → Share → **Add to Home Screen**)

## How it stays up to date
A GitHub Action (`.github/workflows/pages.yml`) runs **every 3 hours**, on every push, and on demand (Actions → *Build library & deploy site* → **Run workflow**). It:
1. reads `site/channels.txt`,
2. reads each channel's **public YouTube feed** (newest ~15 uploads, Shorts excluded) and any course playlists you list — **no API key needed**,
3. keeps only items the classifier in `site/core.js` puts in Physics/Maths/CS/Space,
4. merges with the previously published `library.json` (so older lectures are kept, up to 3,000),
5. deploys `site/` to GitHub Pages.

The page loads that `library.json` on open, so it is fresh even if you haven't opened it in days. If you add your own API key in the page's Settings, it can also refresh live and include your YouTube subscriptions.

## One-time setup
1. Repo → Settings → Pages → Source: **GitHub Actions**.
2. Actions → *Build library & deploy site* → **Run workflow**.

That's all. **Optional API key:** adding a `YT_API_KEY` repository secret switches the build to the YouTube Data API, which reads 50 uploads per channel and discovers each channel's course playlists automatically. Without it, add courses by playlist ID in `channels.txt`.

## Customising
- **Channels & courses:** edit `site/channels.txt` — `@handle`, `UC…` channel ID, or `PL…` playlist ID, optionally followed by `physics|maths|cs|space`. Commit → the site rebuilds.
- **What counts as each subject:** weights, threshold and exclusions in `site/core.js`.

## Layout
- `site/` — the web app (`index.html`, `core.js`, `channels.txt`; `library.json` is generated)
- `scripts/build-library.js` — the builder the Action runs (`YT_API_KEY=… node scripts/build-library.js` locally)
- `ios/` — native SwiftUI version (see `ios/README.md`)
