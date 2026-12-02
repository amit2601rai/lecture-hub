#!/usr/bin/env node
// Builds site/library.json from site/channels.txt.
// Default: key-free public YouTube feeds (latest ~15 uploads per channel) + each channel's
// public Playlists tab (course discovery).
// If the YT_API_KEY secret is set: YouTube Data API (latest 50 uploads + automatic course discovery).
// Course playlists listed in channels.txt are always read from feeds.
// Run by .github/workflows/pages.yml every 3 hours. Locally: node scripts/build-library.js
const fs = require('fs');
const path = require('path');
const LH = require('../site/core.js');
const { buildFromFeeds, manualCourses } = require('./feeds.js');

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
  const txt = fs.readFileSync(path.join(SITE, 'channels.txt'), 'utf8');
  const handles = LH.parseChannels(txt);
  const playlists = LH.parsePlaylists(txt);
  const prev = await previous();
  const log = m => console.log(m);
  console.log(`Mode: ${KEY ? 'YouTube Data API' : 'public feeds (no key)'} · ${handles.length} channels · ${playlists.length} course playlists`);
  console.log(`Previous library: ${(prev.videos || []).length} videos`);

  let lib = KEY
    ? await LH.buildLibrary({ yt, handles, prev, log: m => { if (!m.startsWith('Fetched')) log(m); } })
    : await buildFromFeeds({ handles, prev, log });

  const manual = await manualCourses(playlists, log);
  // Feeds cap at 15 entries; with a key, fetch the real lesson counts (1 quota unit per 50 playlists).
  if (KEY && manual.length) {
    for (let i = 0; i < manual.length; i += 50) {
      const batch = manual.slice(i, i + 50);
      try {
        const j = await yt('playlists', { part: 'contentDetails', id: batch.map(c => c.id).join(','), maxResults: '50' });
        for (const p of j.items || []) {
          const c = batch.find(x => x.id === p.id);
          if (c && p.contentDetails?.itemCount) { c.n = p.contentDetails.itemCount; c.partial = false; }
        }
      } catch (e) { log(`::warning::Could not fetch playlist sizes: ${e.message}`); }
    }
  }
  const manualIds = new Set(manual.map(c => c.id));
  lib.courses = [...manual, ...lib.courses.filter(c => !c.manual && !manualIds.has(c.id))];

  // Don't overwrite a good library with an empty one (e.g. YouTube blocked the runner, bad key).
  const out = (!lib.videos.length && (prev.videos || []).length) ? prev : lib;
  if (out === prev) console.log('::warning::Fetch returned no videos; keeping previous library.');
  fs.writeFileSync(path.join(SITE, 'library.json'), JSON.stringify(out));
  console.log(`Wrote ${out.videos.length} videos, ${out.courses.length} courses from ${out.channels.length} channels.`);
})().catch(e => { console.error(e); process.exit(1); });
