// Key-free YouTube access via public feeds:
//   https://www.youtube.com/feeds/videos.xml?playlist_id=UULF<channel>  (latest ~15 uploads, no Shorts)
//   https://www.youtube.com/feeds/videos.xml?channel_id=UC...          (fallback)
//   https://www.youtube.com/feeds/videos.xml?playlist_id=PL...          (a course playlist)
// Handles (@name) are turned into channel IDs once by reading the channel page, then cached.
// Courses are discovered from each channel's public Playlists tab (https://www.youtube.com/channel/UC…/playlists).
const LH = require('../site/core.js');

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (compatible; LearningHub/1.0; +https://github.com)',
  'Accept-Language': 'en-US,en;q=0.9',
  Cookie: 'CONSENT=YES+1; SOCS=CAI',
};

const decode = s => s
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&amp;/g, '&');

const tag = (xml, name) => {
  const m = xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`));
  return m ? decode(m[1].trim()) : '';
};

function parseFeed(xml) {
  const [head, ...entries] = xml.split('<entry>');
  return {
    title: tag(head, 'title'),
    author: tag(tag(head, 'author'), 'name'),
    entries: entries.map(e => ({
      id: tag(e, 'yt:videoId'),
      title: tag(e, 'title'),
      published: tag(e, 'published'),
      description: tag(e, 'media:description'),
    })).filter(e => e.id),
  };
}

async function fetchText(url) {
  const r = await fetch(url, { headers: HEADERS, redirect: 'follow' });
  if (!r.ok) throw new Error(`HTTP ${r.status} for ${url}`);
  return r.text();
}

const feed = q => fetchText(`https://www.youtube.com/feeds/videos.xml?${q}`).then(parseFeed);

async function resolveHandle(handle) {
  // Try the @handle page, then legacy /user/ and /c/ addresses (e.g. NPTEL is still /user/nptelhrd).
  const name = encodeURIComponent(handle.replace(/^@/, ''));
  let html, lastErr;
  for (const u of [`@${name}`, `user/${name}`, `c/${name}`]) {
    try { html = await fetchText(`https://www.youtube.com/${u}`); break; } catch (e) { lastErr = e; }
  }
  if (!html) throw lastErr;
  const m = html.match(/<link rel="canonical" href="https:\/\/www\.youtube\.com\/channel\/(UC[\w-]{22})"/)
    || html.match(/"externalId":"(UC[\w-]{22})"/)
    || html.match(/"channelId":"(UC[\w-]{22})"/);
  if (!m) throw new Error(`no channel id found on page (YouTube may have shown a consent/bot page)`);
  const t = html.match(/<meta property="og:title" content="([^"]*)"/);
  return { id: m[1], title: t ? decode(t[1]) : handle };
}

// ---- Course discovery without a key: read the channel's public "Playlists" tab. ----
// The page embeds its data as JSON (`ytInitialData`). YouTube has used two shapes for playlist
// tiles (gridPlaylistRenderer, and the newer lockupViewModel); we walk the JSON and accept both.
function initialData(html) {
  const m = html.match(/ytInitialData"?\]?\s*=\s*(\{[\s\S]*?\});\s*<\/script>/);
  if (!m) return null;
  try { return JSON.parse(m[1]); } catch { return null; }
}

const textOf = t => !t ? '' : typeof t === 'string' ? t
  : t.simpleText || t.content || (t.runs || []).map(r => r.text).join('') || '';

function parsePlaylistsPage(html) {
  const data = initialData(html);
  if (!data) return [];
  const out = new Map();
  const add = (id, title, node) => {
    if (!/^PL[\w-]{10,}$/.test(id || '') || !title || out.has(id)) return;
    const s = JSON.stringify(node);
    const cnt = s.match(/"(\d[\d,]*) (?:videos|video|lessons|episodes)"/);
    const th = s.match(/https:\/\/i\.ytimg\.com\/vi\/([\w-]{11})\//);
    out.set(id, { id, t: title, n: cnt ? +cnt[1].replace(/,/g, '') : 0,
      th: th ? `https://i.ytimg.com/vi/${th[1]}/mqdefault.jpg` : '' });
  };
  (function walk(o) {
    if (!o || typeof o !== 'object') return;
    if (Array.isArray(o)) { o.forEach(walk); return; }
    for (const k of ['gridPlaylistRenderer', 'playlistRenderer']) {
      const r = o[k];
      if (r) add(r.playlistId, textOf(r.title), r);
    }
    const l = o.lockupViewModel;
    if (l && /PLAYLIST/.test(l.contentType || '')) {
      add(l.contentId, textOf(l.metadata?.lockupMetadataViewModel?.title), l);
    }
    for (const k in o) walk(o[k]);
  })(data);
  return [...out.values()];
}

const MAX_DISCOVERED = 40;   // per channel

async function discoverCourses(r, log) {
  const html = await fetchText(`https://www.youtube.com/channel/${r.id}/playlists?view=1`);
  const found = parsePlaylistsPage(html);
  const out = [];
  for (const p of found) {
    if (p.n && p.n < 3) continue;
    const s = LH.classify(p.t, '', r.hint);
    if (s.length) out.push({ id: p.id, t: p.t, ch: r.title, cid: r.id, n: p.n, th: p.th, s });
    if (out.length >= MAX_DISCOVERED) break;
  }
  if (!found.length) log(`::notice::${r.title}: no playlists read from the Playlists tab`);
  return out;
}

// Same shape as an API playlistItem, so core.js classify/toVideo can be reused.
const asItem = e => ({ snippet: { title: e.title, description: e.description, publishedAt: e.published, resourceId: { videoId: e.id } } });

async function buildFromFeeds({ handles, prev = {}, log = console.log }) {
  const cache = new Map();
  for (const c of prev.channels || []) {
    if (c.handle) cache.set(c.handle.toLowerCase(), c);
    cache.set(c.id.toLowerCase(), c);
  }

  const refs = [];
  for (const [h, hint] of handles) {
    const hit = cache.get(h.toLowerCase());
    if (hit) { refs.push({ ...hit, hint: hint || null }); continue; }
    try {
      const { id, title } = h.startsWith('UC') ? { id: h, title: '' } : await resolveHandle(h);
      if (refs.some(r => r.id === id)) continue;
      refs.push({ id, handle: h, title, up: 'UU' + id.slice(2), hint: hint || null, src: 'curated' });
      log(`Resolved ${h} -> ${id}`);
    } catch (e) { log(`::warning::Could not resolve ${h}: ${e.message}. Put its UC… channel ID in channels.txt instead.`); }
  }

  const res = await LH.pool(refs, 4, async r => {
    let f;
    try { f = await feed(`playlist_id=UULF${r.id.slice(2)}`); }        // uploads without Shorts
    catch { f = await feed(`channel_id=${r.id}`); }                      // fallback: all uploads
    if (!r.title) r.title = f.author || f.title.replace(/^Uploads from /, '') || r.handle || r.id;
    const vids = [];
    for (const e of f.entries) {
      const s = LH.classify(e.title, e.description, r.hint);
      if (s.length) { const v = LH.withDesc(LH.toVideo(asItem(e), s, r.title, r.id), e.description); if (v) vids.push(v); }
    }
    const skipped = f.entries.filter(e => !vids.some(v => v.id === e.id)).slice(0, 4).map(e => e.title);
    const crs = await discoverCourses(r, log).catch(e => { log(`::notice::${r.title}: playlists tab unreadable (${e.message})`); return []; });
    log(`${r.title}: ${f.entries.length} recent, ${vids.length} matched, ${crs.length} courses${skipped.length ? `; skipped e.g. ${JSON.stringify(skipped)}` : ''}`);
    return [vids, crs];
  });

  const keep = new Set(refs.map(r => r.id));
  const fresh = { videos: res.flatMap(x => x[0]), courses: res.flatMap(x => x[1]), channels: refs, at: Date.now() };
  const old = {
    videos: (prev.videos || []).filter(v => keep.has(v.cid)),
    courses: (prev.courses || []).filter(c => keep.has(c.cid)),   // API-discovered courses stay until their channel is removed
  };
  const out = LH.mergeLibs(fresh, old);
  out.channels = refs;
  return out;
}

// Course playlists listed in channels.txt (PL… IDs). Always key-free.
async function manualCourses(playlists, log = console.log) {
  const out = await LH.pool(playlists, 4, async ([id, hint]) => {
    const f = await feed(`playlist_id=${id}`);
    // The hint's track first, plus a second track if the title clearly has one (e.g. 18.065: AI + Maths).
    let s = hint ? [...new Set([hint.split(':')[0], ...LH.classify(f.title, '', null)])].slice(0, 2) : LH.classify(f.title, '', null);
    if (!s.length) { s = Object.keys(LH.SUBJ); log(`::notice::${f.title}: add a subject after ${id} in channels.txt to file it correctly`); }
    const n = f.entries.length;
    log(`Course: ${f.title} (${n}${n >= 15 ? '+' : ''} videos)`);
    return { id, t: f.title, ch: f.author, cid: null, n, partial: n >= 15,
      th: f.entries[0] ? `https://i.ytimg.com/vi/${f.entries[0].id}/mqdefault.jpg` : '', s, manual: true };
  });
  if (out.length < playlists.length) log(`::warning::${playlists.length - out.length} playlist(s) could not be fetched`);
  return out;
}

const playlistEntries = id => feed(`playlist_id=${id}`).then(f => f.entries);

module.exports = { parseFeed, parsePlaylistsPage, buildFromFeeds, manualCourses, playlistEntries };
