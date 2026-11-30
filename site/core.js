// LectureHub core: topic classifier + YouTube fetch/merge logic.
// Shared by the web page (window.LH) and the GitHub Action build script (require).
(function (root) {
  const SUBJ = { physics: 'Physics', maths: 'Maths', cs: 'CS', space: 'Space' };

  // Keyword -> weight. Title match counts x2, description match x1.
  const KW = {
    physics: { physics: 3, quantum: 3, relativity: 3, 'classical mechanics': 3, electromagnetism: 3, thermodynamics: 3, 'statistical mechanics': 3, 'particle physics': 3, 'string theory': 3, 'field theory': 3, qft: 3, 'condensed matter': 3, optics: 2, higgs: 2, photon: 2, lagrangian: 2, hamiltonian: 2, feynman: 2, 'wave function': 2, electron: 1, entropy: 1, muon: 2, neutrino: 2, neutrinos: 2, collider: 2, accelerator: 1, particle: 1 },
    maths: { mathematics: 3, maths: 3, math: 3, calculus: 3, algebra: 3, 'linear algebra': 3, topology: 3, 'number theory': 3, 'real analysis': 3, 'complex analysis': 3, 'differential equations': 3, combinatorics: 3, 'group theory': 3, 'category theory': 3, geometry: 2, probability: 2, statistics: 2, theorem: 2, fourier: 2, riemann: 2, proof: 1, matrix: 1, integral: 1 },
    cs: { 'computer science': 3, algorithm: 3, algorithms: 3, 'data structures': 3, programming: 3, 'machine learning': 3, 'deep learning': 3, 'artificial intelligence': 3, 'operating systems': 3, compiler: 3, compilers: 3, 'distributed systems': 3, cryptography: 3, 'computer architecture': 3, 'neural network': 3, 'neural networks': 3, 'theory of computation': 3, 'computer vision': 3, 'large language models': 3, cs50: 3, database: 2, databases: 2, python: 2, java: 2, software: 2, networking: 2, nlp: 2, llm: 2, cs: 2, complexity: 1 },
    space: { astronomy: 3, astrophysics: 3, cosmology: 3, galaxy: 3, galaxies: 3, 'black hole': 3, 'black holes': 3, telescope: 3, jwst: 3, spacecraft: 3, astronaut: 3, 'solar system': 3, exoplanet: 3, exoplanets: 3, supernova: 3, 'dark matter': 3, 'dark energy': 3, 'big bang': 3, space: 2, nasa: 2, planet: 2, planets: 2, mars: 2, orbit: 2, rocket: 2, artemis: 2, webb: 2, moon: 1, stars: 1, launch: 1 },
  };
  const EXCL = ['commencement', 'graduation', 'admissions', 'campus tour', 'alumni', 'football', 'basketball', 'athletics', 'trailer', 'shorts', 'private video', 'deleted video'];
  const LECT = ['lecture', 'lec', 'course', 'class', 'seminar', 'colloquium', 'tutorial', 'part', 'episode', 'module', 'week', 'chapter', 'problem set', 'recitation'];
  const THRESH = 4;
  const MAX_VIDEOS = 3000;

  const norm = s => ' ' + String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + ' ';
  const has = (t, p) => t.includes(' ' + p + ' ');

  function classify(title, desc, hint) {
    const t = norm(title);
    if (EXCL.some(w => has(t, w))) return [];
    const d = norm(String(desc || '').slice(0, 600));
    const out = [];
    for (const s in KW) {
      let sc = s === hint ? 2 : 0;
      for (const w in KW[s]) { if (has(t, w)) sc += KW[s][w] * 2; else if (has(d, w)) sc += KW[s][w]; }
      if (sc >= THRESH) out.push(s);
    }
    return out;
  }
  const isLecture = title => { const t = norm(title); return LECT.some(w => has(t, w)); };

  // channels.txt: one entry per line, '#' comments allowed.
  //   @handle [subject]      a channel by handle
  //   UCxxxxxxxx [subject]   a channel by ID
  //   PLxxxxxxxx [subject]   a course playlist
  function parseLines(text) {
    return String(text || '').split('\n')
      .map(l => l.replace(/#.*/, '').trim().split(/\s+/))
      .filter(p => p[0])
      .map(([h, s]) => [h, SUBJ[s] ? s : null]);
  }
  const uniqBy = arr => { const seen = new Set(); return arr.filter(([h]) => !seen.has(h.toLowerCase()) && seen.add(h.toLowerCase())); };
  const parseChannels = text => uniqBy(parseLines(text).filter(([h]) => h.startsWith('@') || /^UC[\w-]{22}$/.test(h)));
  const parsePlaylists = text => uniqBy(parseLines(text).filter(([h]) => /^(PL|OL)[\w-]{10,}$/.test(h)));

  function toVideo(it, subj, ch, cid) {
    const s = it.snippet, id = s.resourceId && s.resourceId.videoId;
    if (!id || s.title === 'Private video' || s.title === 'Deleted video') return null;
    return { id, t: s.title, ch, cid, at: Date.parse(s.publishedAt) || 0, s: subj, lec: isLecture(s.title) };
  }

  async function pool(items, n, fn) {
    const out = []; let i = 0;
    await Promise.all(Array.from({ length: n }, async () => {
      while (i < items.length) { const it = items[i++]; try { out.push(await fn(it)); } catch (e) { /* skip */ } }
    }));
    return out;
  }

  async function pages(yt, path, params, max) {
    let out = [], tok, n = 0;
    do {
      const j = await yt(path, tok ? { ...params, pageToken: tok } : params);
      out = out.concat(j.items || []); tok = j.nextPageToken; n++;
    } while (tok && n < max);
    return out;
  }

  // Union of two libraries; entries from `a` win on duplicate ids (pass the newer one first).
  function mergeLibs(a, b) {
    const uniq = (arr, k) => { const m = new Map(); for (const x of arr) if (x && !m.has(x[k])) m.set(x[k], x); return [...m.values()]; };
    return {
      videos: uniq([...(a.videos || []), ...(b.videos || [])], 'id').sort((x, y) => y.at - x.at).slice(0, MAX_VIDEOS),
      courses: uniq([...(a.courses || []), ...(b.courses || [])], 'id').sort((x, y) => y.n - x.n),
      channels: uniq([...(a.channels || []), ...(b.channels || [])], 'id'),
      at: Math.max(a.at || 0, b.at || 0),
    };
  }

  const refFromChannel = (c, handle, hint, src) => ({
    id: c.id, handle, title: c.snippet.title, up: c.contentDetails.relatedPlaylists.uploads, hint: hint || null, src,
  });

  // Signed-in user's subscriptions -> channel refs (needs an OAuth bearer yt()).
  async function subscriptionRefs(yt) {
    const subs = await pages(yt, 'subscriptions', { part: 'snippet', mine: 'true', maxResults: '50' }, 20);
    const ids = [...new Set(subs.map(s => s.snippet.resourceId.channelId).filter(Boolean))];
    const out = [];
    for (let i = 0; i < ids.length; i += 50) {
      const j = await yt('channels', { part: 'snippet,contentDetails', id: ids.slice(i, i + 50).join(','), maxResults: '50' });
      for (const c of j.items || []) if (c.contentDetails?.relatedPlaylists?.uploads) out.push(refFromChannel(c, null, null, 'sub'));
    }
    return out;
  }

  // Fetch latest uploads + playlists for every channel, classify, merge with `prev`.
  // Cost: ~2 quota units per channel (+1 per handle the first time it is resolved).
  async function buildLibrary({ yt, handles, extraRefs = [], prev = {}, log = () => {} }) {
    const cache = new Map((prev.channels || []).filter(c => c.handle).map(c => [c.handle.toLowerCase(), c]));
    const refs = [];
    for (const [i, [h, hint]] of handles.entries()) {
      const hit = cache.get(h.toLowerCase());
      if (hit) { refs.push({ ...hit, hint: hint || null }); continue; }
      log(`Resolving ${h} (${i + 1}/${handles.length})…`);
      try {
        const q = h.startsWith('UC') ? { id: h } : { forHandle: h };
        const c = (await yt('channels', { part: 'snippet,contentDetails', ...q })).items?.[0];
        if (c && c.contentDetails?.relatedPlaylists?.uploads) refs.push(refFromChannel(c, h, hint, 'curated'));
        else log(`Channel not found: ${h}`);
      } catch (e) { log(`${h}: ${e.message}`); }
    }
    const ids = new Set(refs.map(r => r.id));
    for (const r of extraRefs) if (!ids.has(r.id)) { refs.push(r); ids.add(r.id); }

    let done = 0;
    const res = await pool(refs, 6, async r => {
      const vids = [], crs = [];
      const items = await yt('playlistItems', { part: 'snippet', playlistId: r.up, maxResults: '50' }).then(j => j.items || []).catch(() => []);
      for (const it of items) {
        const s = classify(it.snippet.title, it.snippet.description, r.hint);
        if (s.length) { const v = toVideo(it, s, r.title, r.id); if (v) vids.push(v); }
      }
      const pls = await yt('playlists', { part: 'snippet,contentDetails', channelId: r.id, maxResults: '50' }).then(j => j.items || []).catch(() => []);
      for (const p of pls) {
        const n = p.contentDetails?.itemCount || 0;
        if (n < 3) continue;
        const s = classify(p.snippet.title, p.snippet.description, r.hint);
        if (s.length) crs.push({ id: p.id, t: p.snippet.title, ch: r.title, cid: r.id, n, th: p.snippet.thumbnails?.medium?.url || '', s });
      }
      log(`Fetched ${++done}/${refs.length} channels…`);
      return [vids, crs];
    });

    const keep = new Set(refs.map(r => r.id));
    const fresh = { videos: res.flatMap(x => x[0]), courses: res.flatMap(x => x[1]), channels: refs, at: Date.now() };
    const old = {
      videos: (prev.videos || []).filter(v => keep.has(v.cid)),
      courses: (prev.courses || []).filter(c => c.manual || keep.has(c.cid)),
    };
    const out = mergeLibs(fresh, old);
    out.channels = refs;
    return out;
  }

  const LH = { SUBJ, classify, isLecture, parseChannels, parsePlaylists, toVideo, pool, pages, mergeLibs, subscriptionRefs, buildLibrary };
  if (typeof module === 'object' && module.exports) module.exports = LH; else root.LH = LH;
})(typeof globalThis !== 'undefined' ? globalThis : this);
