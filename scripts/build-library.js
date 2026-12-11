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
const { buildFromFeeds, manualCourses, playlistEntries } = require('./feeds.js');

const SITE = path.join(__dirname, '..', 'site');
const KEY = process.env.YT_API_KEY;
const [owner, repo] = (process.env.GITHUB_REPOSITORY || '/').split('/');
const PREV_URL = process.env.PREV_URL || (owner && `https://${owner}.github.io/${repo}/library.json`);
// The repo was renamed lecture-hub -> learning-hub; if the new site has no library yet, start from the old one.
const LEGACY_URL = owner && repo !== 'lecture-hub' ? `https://${owner}.github.io/lecture-hub/library.json` : null;
const getJSON = async (...urls) => {
  for (const u of urls.filter(Boolean)) {
    try { const r = await fetch(u, { cache: 'no-store' }); if (r.ok) return await r.json(); } catch {}
  }
  return null;
};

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
  return (await getJSON(PREV_URL, LEGACY_URL)) || {};
}

// Lesson lists for every course -> site/lessons.json ({ playlistId: { n, v: [[videoId, title], ...] } }).
// The phone's YouTube player hides the playlist menu, so the page shows this list itself.
// Reuses the previous run's lists and only refetches courses whose size changed;
// at most MAX_LESSON_FETCHES courses per run so a big first run spreads over a few builds.
const MAX_LESSON_FETCHES = 1000;
async function buildLessons(courses, log) {
  let prevL = {};
  if (PREV_URL) {
    prevL = (await getJSON(PREV_URL.replace(/library\.json$/, 'lessons.json'), LEGACY_URL && LEGACY_URL.replace(/library\.json$/, 'lessons.json'))) || {};
  }
  const out = {}, todo = [];
  for (const c of courses) {
    const o = prevL[c.id];
    if (o && o.n === c.n && o.v && o.v.length) out[c.id] = o; else todo.push(c);
  }
  const batch = todo.slice(0, MAX_LESSON_FETCHES);   // courses are sorted hand-picked first
  let ok = 0;
  await LH.pool(batch, 6, async c => {
    try {
      const raw = KEY
        ? (await LH.pages(yt, 'playlistItems', { part: 'snippet', playlistId: c.id, maxResults: '50' }, 4))
            .map(it => [it.snippet.resourceId && it.snippet.resourceId.videoId, it.snippet.title])
        : (await playlistEntries(c.id)).map(e => [e.id, e.title]);
      const v = raw.filter(([id, t]) => id && t !== 'Private video' && t !== 'Deleted video');
      if (v.length) { out[c.id] = { n: c.n, v }; ok++; }
    } catch (e) { /* keep the old list below */ }
  });
  for (const c of todo) if (!out[c.id] && prevL[c.id]) out[c.id] = prevL[c.id];   // stale beats nothing
  log(`Lessons: ${Object.keys(out).length}/${courses.length} courses have lesson lists (${ok} fetched now, ${Math.max(0, todo.length - batch.length)} queued for next runs)`);
  return out;
}

// Area hints and course inheritance, stored as `ht` (extra area tags) on each item.
//  - a channel hinted `cs:databases` puts its items in that area (when they're in that track);
//  - a course playlist hinted `ai:llm` puts the course there;
//  - an upload that is a lesson of a known course inherits the course's tracks (max 2) and areas.
function enrich(lib, lessons, playlists) {
  const add = (x, tags) => {
    const ok = (tags || []).filter(h => h && h.includes(':') && x.s.includes(h.split(':')[0]));
    if (ok.length) x.ht = [...new Set([...(x.ht || []), ...ok])];
  };
  const chHint = new Map((lib.channels || []).filter(r => r.hint && r.hint.includes(':')).map(r => [r.id, r.hint]));
  const plHint = new Map(playlists.filter(([, h]) => h && h.includes(':')));
  for (const c of lib.courses) add(c, [c.manual ? plHint.get(c.id) : chHint.get(c.cid)]);
  for (const v of lib.videos) add(v, [chHint.get(v.cid)]);

  const courseOf = new Map();
  for (const c of lib.courses) for (const [vid] of (lessons[c.id] && lessons[c.id].v) || []) if (!courseOf.has(vid)) courseOf.set(vid, c);
  let inherited = 0;
  for (const v of lib.videos) {
    const c = courseOf.get(v.id);
    if (!c) continue;
    v.s = [...new Set([...c.s, ...v.s])].slice(0, 2);
    add(v, LH.tagsFor(c));
    v.co = c.id;
    inherited++;
  }
  console.log(`Enriched: ${inherited} uploads matched to a course`);
}

// Coverage report: items per track and area, "Other" (no area), and sample titles.
// Printed to the log and to the run's summary page on GitHub.
function report(lib) {
  const lines = ['## Learning Hub coverage', ''];
  for (const s of Object.keys(LH.SUBJ)) {
    const items = [...lib.videos.map(x => ({ ...x, k: 'v' })), ...lib.courses.map(x => ({ ...x, k: 'c' }))].filter(x => x.s.includes(s));
    const by = {}, other = [];
    for (const x of items) {
      const tags = LH.tagsFor(x).filter(t => t.startsWith(s + ':'));
      if (!tags.length) other.push(x);
      for (const t of tags) (by[t] = by[t] || []).push(x);
    }
    const nv = items.filter(x => x.k === 'v').length, nc = items.length - nv;
    lines.push(`### ${LH.SUBJ[s]}: ${nv} videos, ${nc} courses · Other: ${other.length} (${items.length ? Math.round(100 * other.length / items.length) : 0}%)`, '');
    lines.push('| Area | Items | Examples |', '|---|---:|---|');
    for (const [k, label] of LH.TOPICS[s]) {
      const l = by[s + ':' + k] || [];
      lines.push(`| ${label} | ${l.length} | ${l.slice(0, 3).map(x => x.t.replace(/[|\r\n]+/g, '/').slice(0, 60)).join(' · ')} |`);
    }
    lines.push(`| *Other* | ${other.length} | ${other.slice(0, 3).map(x => x.t.replace(/[|\r\n]+/g, '/').slice(0, 60)).join(' · ')} |`, '');
  }
  const md = lines.join('\n');
  console.log(md);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md + '\n');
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
  const src = (!lib.videos.length && (prev.videos || []).length) ? prev : lib;
  if (src === prev) console.log('::warning::Fetch returned no videos; keeping previous library.');
  const out = LH.mergeLibs(src, {});    // normalise onto the five tracks (old 'systems' items -> cs)
  out.channels = src.channels || [];

  const lessons = await buildLessons(out.courses || [], log);
  enrich(out, lessons, playlists);
  fs.writeFileSync(path.join(SITE, 'library.json'), JSON.stringify(out));
  fs.writeFileSync(path.join(SITE, 'lessons.json'), JSON.stringify(lessons));
  console.log(`Wrote ${out.videos.length} videos, ${out.courses.length} courses from ${out.channels.length} channels.`);
  report(out);
})().catch(e => { console.error(e); process.exit(1); });
