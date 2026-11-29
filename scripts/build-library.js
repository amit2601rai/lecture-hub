#!/usr/bin/env node
// Builds site/library.json from site/channels.txt using the YouTube Data API.
// Run by .github/workflows/pages.yml every 3 hours. Locally:
//   YT_API_KEY=... node scripts/build-library.js
const fs = require('fs');
const path = require('path');
const LH = require('../site/core.js');

const SITE = path.join(__dirname, '..', 'site');
const KEY = process.env.YT_API_KEY;
const [owner, repo] = (process.env.GITHUB_REPOSITORY || '/').split('/');
const PREV_URL = process.env.PREV_URL || (owner && `https://${owner}.github.io/${repo}/library.json`);

async function yt(p, params) {
  const u = new URL('https://www.googleapis.com/youtube/v3/' + p);
  for (const k in params) u.searchParams.set(k, params[k]);
  u.searchParams.set('key', KEY);
  const r = await fetch(u);
  if (!r.ok) {
    let m = r.status;
    try { m = (await r.json()).error.message; } catch {}
    throw new Error(`YouTube API ${p}: ${m}`);
  }
  return r.json();
}

async function previous() {
  // Start from the library currently live on the site so history accumulates.
  if (!PREV_URL) return {};
  try {
    const r = await fetch(PREV_URL, { cache: 'no-store' });
    if (r.ok) return await r.json();
  } catch {}
  return {};
}

(async () => {
  if (!KEY) {
    console.log('::warning::YT_API_KEY secret not set; deploying the page without library.json.');
    return;
  }
  const handles = LH.parseChannels(fs.readFileSync(path.join(SITE, 'channels.txt'), 'utf8'));
  const prev = await previous();
  console.log(`Previous library: ${(prev.videos || []).length} videos`);

  const lib = await LH.buildLibrary({ yt, handles, prev, log: m => { if (!m.startsWith('Fetched')) console.log(m); } });

  // Quick sanity check: don't overwrite a good library with an empty one (e.g. bad key/quota).
  if (!lib.videos.length && (prev.videos || []).length) {
    console.log('::warning::Fetch returned nothing; keeping previous library.');
    fs.writeFileSync(path.join(SITE, 'library.json'), JSON.stringify(prev));
    return;
  }
  fs.writeFileSync(path.join(SITE, 'library.json'), JSON.stringify(lib));
  console.log(`Wrote ${lib.videos.length} videos, ${lib.courses.length} courses from ${lib.channels.length} channels.`);
})().catch(e => { console.error(e); process.exit(1); });
