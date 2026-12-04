#!/usr/bin/env node
// Offline checks for the classifier and the Playlists-tab parser. No network.
// Run: node scripts/selftest.js   (the GitHub Action runs it before every build)
const assert = require('assert');
const LH = require('../site/core.js');
const { parsePlaylistsPage } = require('./feeds.js');

const cls = (t, hint = null) => LH.classify(t, '', hint).sort();
const cases = [
  // Computer Science now holds distributed systems, databases, streaming
  ['Lecture 6: Raft (MIT 6.824 Distributed Systems)', ['cs']],
  ['#05 - Buffer Pools (CMU Intro to Database Systems)', ['cs']],
  ['Distributed Systems 6.2: Raft', ['cs']],
  ['Introduction to Stream Processing with Apache Flink', ['cs']],
  ['Apache Kafka internals explained', ['cs']],
  ['Spark vs MapReduce for batch processing', ['cs']],
  ['Query Optimizer Implementation 3', ['cs']],
  ['Lecture 3: Dynamic Programming and Algorithms', ['cs']],
  ['Kafka and the Metamorphosis', []],                       // literature
  ['DNA replication in bacteria', []],
  ['Kafka and the Metamorphosis', ['cs'], 'cs:streaming'],   // an area-hinted channel still gets it (acceptable)
  ['Commencement 2026 keynote on databases', []],            // excluded words win
  // Physics
  ['Lecture 1: Introduction to Superposition', []],          // too vague
  ['8.04 Quantum Physics I, Spring 2013', ['physics']],
  ['Quantum Mechanics Lecture 2', ['physics']],
  ['Fundamentals of Physics: Newtonian Mechanics', ['physics']],
  // Space: lectures yes, live streams and briefings no
  ['Webb spots a supernova in a distant galaxy', ['space']],
  ['NASA Live: Artemis II Launch Coverage', [], 'space'],
  ['Europa Clipper Mission Overview News Conference', [], 'space'],
  // AI Research: models and maths yes, using AI tools no
  ["Let's build GPT: from scratch, in code, spelled out", ['ai'], 'ai'],
  ['Stanford CS229: Machine Learning, Lecture 1', ['ai']],
  ['Attention Is All You Need: the Transformer architecture explained', ['ai']],
  ['Denoising Diffusion Probabilistic Models: the math', ['ai', 'maths']],
  ['Mechanistic Interpretability of Large Language Models', ['ai']],
  ['10 AI tools to boost your productivity', []],
  ['Prompt engineering for large language models', []],
];
for (const [t, want, hint] of cases) assert.deepStrictEqual(cls(t, hint).sort(), [...want].sort(), `classify(${JSON.stringify(t)}, ${hint})`);
assert.ok(cls('Strang 18.065: linear algebra and optimization for machine learning, lecture 3').length <= 2, 'max two tracks');

// Areas
const tp = (t, s) => LH.topicsFor(t, s);
assert.deepStrictEqual(tp('Lecture 6: Raft (MIT 6.824 Distributed Systems)', ['cs']), ['cs:distributed']);
assert.deepStrictEqual(tp('#05 - Buffer Pools (CMU Intro to Database Systems)', ['cs']), ['cs:databases']);
assert.deepStrictEqual(tp('Introduction to Stream Processing with Apache Flink', ['cs']), ['cs:streaming']);
assert.deepStrictEqual(tp('8.04 Quantum Physics I, Spring 2013', ['physics']), ['physics:quantum']);
assert.deepStrictEqual(tp('Quantum computing with superconducting qubits', ['physics']), ['physics:quantum', 'physics:qinfo']);
assert.deepStrictEqual(tp('Webb spots a supernova in a distant galaxy', ['space']), ['space:galaxies', 'space:stars', 'space:telescopes']);
assert.deepStrictEqual(tp('LIGO detects gravitational waves from merging black holes', ['space']), ['space:blackholes']);
assert.deepStrictEqual(tp('Gilbert Strang: Linear Algebra Lecture 1', ['maths']), ['maths:linalg']);
assert.deepStrictEqual(tp('Holiday party', ['physics']), []);
assert.deepStrictEqual(tp('Attention Is All You Need: the Transformer architecture explained', ['ai']), ['ai:llm']);
assert.deepStrictEqual(tp('Denoising Diffusion Probabilistic Models: the math', ['ai']), ['ai:generative']);

// Hints, legacy migration, stored area tags
assert.strictEqual(LH.parseHint('systems'), 'cs');
assert.strictEqual(LH.parseHint('cs:databases'), 'cs:databases');
assert.strictEqual(LH.parseHint('cs:nonsense'), 'cs');
assert.strictEqual(LH.parseHint('poetry'), null);
assert.deepStrictEqual(LH.normalize({ t: 'x', s: ['systems', 'cs'], ht: ['systems:batch'] }), { t: 'x', s: ['cs'], ht: ['cs:streaming'] });
assert.deepStrictEqual(LH.tagsFor({ t: 'Lecture 7', s: ['ai'], ht: ['ai:foundations', 'cs:distributed'] }), ['ai:foundations']);
assert.strictEqual(LH.formatOf({ t: 'Lecture 7: Kernels' }), 'lecture');
assert.strictEqual(LH.formatOf({ t: 'Keynote: the future of databases' }), 'talk');
assert.strictEqual(LH.formatOf({ t: 'Colloquium: Black hole information' }), 'talk');

for (const s in LH.TOPICS) assert.ok(LH.SUBJ[s], `TOPICS.${s} must be a subject`);
for (const s in LH.SUBJ) assert.ok(LH.TOPICS[s], `subject ${s} needs TOPICS`);

const wrap = d => `<html><script>var ytInitialData = ${JSON.stringify(d)};</script></html>`;
const grid = wrap({ contents: [{ gridPlaylistRenderer: {
  playlistId: 'PLrw6a1wE39_tb2fErI4-WkMbsvGQk9_UB', title: { runs: [{ text: 'MIT 6.824 Distributed Systems (Spring 2020)' }] },
  videoCountText: { runs: [{ text: '20' }, { text: ' videos' }] }, videoCountShortText: { simpleText: '20' },
  thumbnail: { thumbnails: [{ url: 'https://i.ytimg.com/vi/cQP8WApzIQQ/hqdefault.jpg' }] } } }] });
const lockup = wrap({ a: { b: [{ lockupViewModel: {
  contentId: 'PLexampleIntroDatabaseF2024', contentType: 'LOCKUP_CONTENT_TYPE_PLAYLIST',
  metadata: { lockupMetadataViewModel: { title: { content: 'F2024 - Intro to Database Systems' } } },
  contentImage: { collectionThumbnailViewModel: { primaryThumbnail: { thumbnailViewModel: {
    image: { sources: [{ url: 'https://i.ytimg.com/vi/7NPIENPr-zk/hqdefault.jpg' }] },
    overlays: [{ thumbnailOverlayBadgeViewModel: { thumbnailBadges: [{ thumbnailBadgeViewModel: { text: '26 videos' } }] } }] } } } } } },
  { lockupViewModel: { contentId: 'dQw4w9WgXcQ', contentType: 'LOCKUP_CONTENT_TYPE_VIDEO' } }] } });

const g = parsePlaylistsPage(grid);
assert.strictEqual(g.length, 1);
assert.strictEqual(g[0].t, 'MIT 6.824 Distributed Systems (Spring 2020)');
assert.strictEqual(g[0].th, 'https://i.ytimg.com/vi/cQP8WApzIQQ/mqdefault.jpg');
const l = parsePlaylistsPage(lockup);
assert.deepStrictEqual(l.map(p => [p.id, p.t, p.n]), [['PLexampleIntroDatabaseF2024', 'F2024 - Intro to Database Systems', 26]]);
assert.deepStrictEqual(parsePlaylistsPage('<html>consent page</html>'), []);

const txt = '@CMUDatabaseGroup cs:databases\n@hnasr systems\nPLeKd45zvjcDFUEv_ohr_HdUFe97RItdiB cs:distributed # Kleppmann\nPLFE3074A4CB751B2B physics';
assert.deepStrictEqual(LH.parseChannels(txt), [['@CMUDatabaseGroup', 'cs:databases'], ['@hnasr', 'cs']]);
assert.deepStrictEqual(LH.parsePlaylists(txt), [['PLeKd45zvjcDFUEv_ohr_HdUFe97RItdiB', 'cs:distributed'], ['PLFE3074A4CB751B2B', 'physics']]);

console.log(`selftest ok (${cases.length} classifier cases, playlist parser, channels.txt parser)`);
