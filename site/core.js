// LectureHub core: topic classifier + YouTube fetch/merge logic.
// Shared by the web page (window.LH) and the GitHub Action build script (require).
(function (root) {
  // 'systems' = distributed systems, databases, batch & stream processing.
  // 'ai' = AI research: foundations, the maths, models and training — not using AI tools.
  const SUBJ = { physics: 'Physics', maths: 'Maths', cs: 'CS', ai: 'AI Research', systems: 'Systems', space: 'Space' };

  // Keyword -> weight. Title match counts x2, description match x1.
  // Ambiguous words (kafka, cassandra, replication, streaming, spark…) get weight 1 so they only
  // count with a channel hint or alongside a second keyword; unambiguous phrases get 3.
  const KW = {
    physics: { physics: 3, quantum: 3, relativity: 3, 'classical mechanics': 3, 'quantum mechanics': 3, 'general relativity': 3, 'special relativity': 3, electromagnetism: 3, electrodynamics: 3, thermodynamics: 3, 'statistical mechanics': 3, 'statistical physics': 3, 'particle physics': 3, 'nuclear physics': 3, 'plasma physics': 3, 'string theory': 3, 'field theory': 3, 'gauge theory': 3, 'standard model': 3, qft: 3, 'condensed matter': 3, schrödinger: 3, schrodinger: 3, kinematics: 3, superconductivity: 3, 'fluid dynamics': 2, gravitation: 2, magnetism: 2, electricity: 2, oscillations: 2, optics: 2, higgs: 2, photon: 2, lagrangian: 2, hamiltonian: 2, feynman: 2, 'wave function': 2, newtonian: 2, mechanics: 2, muon: 2, neutrino: 2, neutrinos: 2, collider: 2, electron: 1, entropy: 1, waves: 1, accelerator: 1, particle: 1 },
    maths: { mathematics: 3, maths: 3, math: 3, calculus: 3, algebra: 3, 'linear algebra': 3, topology: 3, 'number theory': 3, 'real analysis': 3, 'complex analysis': 3, 'differential equations': 3, combinatorics: 3, 'group theory': 3, 'category theory': 3, geometry: 2, probability: 2, statistics: 2, theorem: 2, fourier: 2, riemann: 2, proof: 1, matrix: 1, integral: 1 },
    cs: { 'computer science': 3, algorithm: 3, algorithms: 3, 'data structures': 3, programming: 3, 'operating systems': 3, compiler: 3, compilers: 3, 'distributed systems': 3, cryptography: 3, 'computer architecture': 3, 'theory of computation': 3, cs50: 3, database: 2, databases: 2, python: 2, java: 2, software: 2, networking: 2, cs: 2, complexity: 1 },
    ai: { 'machine learning': 3, 'deep learning': 3, 'neural network': 3, 'neural networks': 3, 'artificial intelligence': 3, transformer: 2, transformers: 3, 'self attention': 3, 'attention mechanism': 3, 'large language model': 3, 'large language models': 3, 'language model': 3, 'language models': 3, 'language modeling': 3, llm: 3, llms: 3, gpt: 2, bert: 2, 'reinforcement learning': 3, 'policy gradient': 3, 'q learning': 3, 'diffusion model': 3, 'diffusion models': 3, denoising: 3, diffusion: 1, 'score based': 2, 'flow matching': 3, 'generative model': 3, 'generative models': 3, 'deep generative models': 3, autoencoder: 3, autoencoders: 3, vae: 3, gan: 2, gans: 3, backpropagation: 3, backprop: 3, 'gradient descent': 3, 'stochastic gradient': 3, sgd: 2, 'learning theory': 3, 'statistical learning': 3, 'representation learning': 3, 'self supervised': 3, 'contrastive learning': 3, 'scaling laws': 3, interpretability: 3, 'mechanistic interpretability': 3, 'sparse autoencoders': 3, rlhf: 3, pretraining: 3, 'fine tuning': 2, tokenization: 2, tokenizer: 2, embeddings: 2, 'computer vision': 3, convolutional: 3, cnn: 2, cnns: 2, nlp: 3, 'natural language processing': 3, 'kernel methods': 3, 'gaussian processes': 3, 'variational inference': 3, 'bayesian deep learning': 3, 'mixture of experts': 3, 'in context learning': 3, alphafold: 3, alphago: 3, alphazero: 3, neurips: 3, icml: 3, iclr: 3, cs229: 3, cs224n: 3, cs231n: 3, cs236: 3, cs336: 3, cs25: 3, nanogpt: 3, micrograd: 3, optimization: 1, bayesian: 1, ai: 1, ml: 1 },
    systems: { 'distributed systems': 3, 'distributed system': 3, 'distributed computing': 3, 'distributed database': 3, 'distributed databases': 3, database: 3, databases: 3, dbms: 3, sql: 2, nosql: 3, postgres: 3, postgresql: 3, mysql: 3, sqlite: 3, innodb: 3, rocksdb: 3, myrocks: 3, vitess: 3, 'lsm tree': 3, 'b tree': 2, 'storage engine': 3, 'query optimization': 3, 'query optimizer': 3, 'query execution': 3, 'query planning': 3, 'concurrency control': 3, mvcc: 3, 'two phase commit': 3, 'two phase locking': 3, transactions: 1, 'acid': 1, 'crash recovery': 3, 'write ahead log': 3, 'buffer pool': 3, 'hash tables': 1, 'join algorithms': 3, raft: 2, paxos: 3, consensus: 1, 'state machine replication': 3, replication: 1, quorum: 2, quorums: 2, linearizability: 3, 'eventual consistency': 3, consistency: 1, 'cap theorem': 3, crdt: 3, crdts: 3, 'vector clocks': 3, 'logical clocks': 3, 'byzantine': 2, 'fault tolerance': 2, sharding: 3, partitioning: 1, spanner: 2, bigtable: 3, dynamodb: 3, 'apache cassandra': 3, cassandra: 1, zookeeper: 3, etcd: 3, foundationdb: 3, cockroachdb: 3, tidb: 3, mongodb: 2, redis: 2, 'apache kafka': 3, 'kafka streams': 3, 'kafka connect': 3, kafka: 1, flink: 3, 'apache flink': 3, 'apache spark': 3, pyspark: 3, spark: 1, hadoop: 3, mapreduce: 3, 'map reduce': 3, hdfs: 3, 'apache beam': 3, 'apache pinot': 3, pinot: 1, druid: 1, clickhouse: 3, duckdb: 3, snowflake: 1, bigquery: 3, redshift: 2, 'stream processing': 3, 'streaming systems': 3, 'event streaming': 3, 'batch processing': 3, 'data processing': 2, 'data pipeline': 2, 'data pipelines': 2, 'data engineering': 3, 'data warehouse': 3, 'data warehouses': 3, 'data lake': 3, lakehouse: 3, 'iceberg': 1, parquet: 3, olap: 3, oltp: 3, 'columnar': 2, 'column store': 3, 'big data': 2, 'event sourcing': 3, 'message queue': 3, 'message queues': 3, 'change data capture': 3, cdc: 1, 'data intensive': 3, 'data systems': 3, 'cloud computing': 2, 'key value': 2, 'storage systems': 3, 'file system': 2, 'file systems': 2, gfs: 2, osdi: 3, nsdi: 3, sosp: 3, vldb: 3, sigmod: 3, streaming: 1 },
    space: { astronomy: 3, astrophysics: 3, cosmology: 3, galaxy: 3, galaxies: 3, 'black hole': 3, 'black holes': 3, telescope: 3, jwst: 3, spacecraft: 3, astronaut: 3, 'solar system': 3, exoplanet: 3, exoplanets: 3, supernova: 3, 'dark matter': 3, 'dark energy': 3, 'big bang': 3, space: 2, nasa: 2, planet: 2, planets: 2, mars: 2, orbit: 2, rocket: 2, artemis: 2, webb: 2, moon: 1, stars: 1, launch: 1 },
  };
  // Sub-topics inside each subject: [key, label, title phrases]. An item can carry several.
  // Matched on the title only (whole words, like KW), so tags stay precise.
  const TOPICS = {
    physics: [
      ['quantum', 'Quantum', ['quantum', 'qubit', 'qubits', 'entanglement', 'superposition', 'schrödinger', 'schrodinger', 'wave function']],
      ['relativity', 'Relativity & Gravity', ['relativity', 'spacetime', 'lorentz', 'einstein', 'gravitation', 'gravity', 'gravitational waves', 'general relativity', 'special relativity']],
      ['mechanics', 'Mechanics & Waves', ['classical mechanics', 'newtonian', 'newton', 'lagrangian', 'hamiltonian', 'kinematics', 'oscillations', 'vibrations', 'waves', 'torque', 'momentum', 'rigid body', 'fluid dynamics', 'fluids']],
      ['em', 'Electromagnetism & Optics', ['electromagnetism', 'electrodynamics', 'electricity', 'magnetism', 'maxwell', 'optics', 'electric', 'magnetic', 'circuits', 'light']],
      ['thermo', 'Thermo & Stat Mech', ['thermodynamics', 'statistical mechanics', 'statistical physics', 'entropy', 'heat', 'temperature', 'kinetic theory']],
      ['particle', 'Particles & Fields', ['particle physics', 'particles', 'higgs', 'neutrino', 'neutrinos', 'muon', 'quark', 'quarks', 'collider', 'lhc', 'standard model', 'field theory', 'qft', 'string theory', 'gauge theory', 'antimatter']],
      ['condensed', 'Condensed Matter', ['condensed matter', 'superconductivity', 'superconductor', 'superconductors', 'solid state', 'phases of matter', 'topological', 'materials', 'crystal', 'crystals']],
    ],
    maths: [
      ['algebra', 'Algebra', ['algebra', 'linear algebra', 'group theory', 'groups', 'rings', 'fields', 'matrix', 'matrices', 'eigenvalues', 'category theory', 'representation theory']],
      ['analysis', 'Calculus & Analysis', ['calculus', 'analysis', 'real analysis', 'complex analysis', 'integral', 'integrals', 'integration', 'derivative', 'derivatives', 'limits', 'series', 'fourier']],
      ['geometry', 'Geometry & Topology', ['geometry', 'topology', 'manifold', 'manifolds', 'knot', 'knots', 'curvature', 'surfaces', 'shapes']],
      ['numbers', 'Number Theory', ['number theory', 'prime', 'primes', 'riemann', 'modular', 'diophantine', 'integers', 'fermat']],
      ['probability', 'Probability & Statistics', ['probability', 'statistics', 'random', 'randomness', 'stochastic', 'bayesian', 'markov']],
      ['de', 'Differential Equations', ['differential equations', 'differential equation', 'ode', 'odes', 'pde', 'pdes', 'dynamical systems', 'chaos']],
      ['discrete', 'Combinatorics & Logic', ['combinatorics', 'graph theory', 'logic', 'set theory', 'proof', 'proofs', 'gödel', 'godel', 'infinity']],
    ],
    cs: [
      ['algorithms', 'Algorithms', ['algorithm', 'algorithms', 'data structures', 'sorting', 'dynamic programming', 'graph algorithms', 'hash', 'hashing']],
      ['theory', 'Theory of Computation', ['theory of computation', 'complexity theory', 'computational complexity', 'automata', 'turing', 'computability', 'p vs np', 'np', 'quantum computing', 'lower bounds']],
      ['programming', 'Programming & Languages', ['programming', 'python', 'java', 'rust', 'cpp', 'javascript', 'haskell', 'compiler', 'compilers', 'programming languages', 'software', 'code', 'coding']],
      ['security', 'Security & Crypto', ['security', 'cryptography', 'encryption', 'crypto', 'privacy', 'attack', 'attacks', 'hacking', 'vulnerability']],
      ['hardware', 'Hardware & OS', ['computer architecture', 'operating systems', 'operating system', 'cpu', 'gpu', 'gpus', 'hardware', 'kernel', 'linux', 'processor', 'transistor', 'transistors', 'breadboard', 'memory']],
      ['networking', 'Networking', ['networking', 'network', 'networks', 'internet', 'tcp', 'http', 'protocol', 'protocols', 'dns', 'routing']],
    ],
    ai: [
      ['llm', 'Transformers & LLMs', ['transformer', 'transformers', 'attention', 'self attention', 'llm', 'llms', 'language model', 'language models', 'language modeling', 'gpt', 'bert', 'tokenization', 'tokenizer', 'pretraining', 'fine tuning', 'rlhf', 'in context learning', 'mixture of experts', 'moe', 'nanogpt', 'cs224n', 'cs336', 'cs25']],
      ['foundations', 'Foundations & Theory', ['learning theory', 'statistical learning', 'generalization', 'vc dimension', 'pac', 'kernel methods', 'kernels', 'bias variance', 'double descent', 'scaling laws', 'theory of deep learning', 'information theory', 'cs229']],
      ['math', 'Math for ML', ['linear algebra', 'matrix', 'matrices', 'probability', 'optimization', 'convex', 'gradient', 'gradients', 'gradient descent', 'sgd', 'adam', 'backpropagation', 'backprop', 'calculus', 'bayesian', 'variational', 'variational inference', 'gaussian processes', 'svd', 'micrograd']],
      ['generative', 'Generative Models', ['diffusion', 'generative', 'gan', 'gans', 'vae', 'vaes', 'autoencoder', 'autoencoders', 'normalizing flows', 'flow matching', 'score based', 'energy based', 'cs236']],
      ['rl', 'Reinforcement Learning', ['reinforcement learning', 'rl', 'policy gradient', 'q learning', 'markov decision', 'mdp', 'mdps', 'bandits', 'alphago', 'alphazero', 'muzero']],
      ['vision', 'Vision & Multimodal', ['computer vision', 'vision', 'image', 'images', 'cnn', 'cnns', 'convolutional', 'multimodal', 'clip', 'vit', 'cs231n']],
      ['interp', 'Interpretability & Alignment', ['interpretability', 'mechanistic interpretability', 'sparse autoencoders', 'alignment', 'safety', 'circuits', 'superposition', 'features']],
      ['scaling', 'Training & Scaling', ['scaling', 'distributed training', 'gpu', 'gpus', 'tpu', 'tpus', 'cuda', 'flash attention', 'quantization', 'parallelism', 'inference', 'kernels', 'triton']],
    ],
    systems: [
      ['distributed', 'Distributed Systems', ['distributed systems', 'distributed system', 'distributed', 'consensus', 'raft', 'paxos', 'replication', 'linearizability', 'consistency', 'crdt', 'crdts', 'spanner', 'zookeeper', 'etcd', 'byzantine', 'quorum', 'quorums', 'fault tolerance', 'clocks', 'two generals']],
      ['databases', 'Databases', ['database', 'databases', 'dbms', 'sql', 'nosql', 'postgres', 'postgresql', 'mysql', 'sqlite', 'query', 'queries', 'transactions', 'index', 'indexes', 'b tree', 'lsm tree', 'storage engine', 'mvcc', 'concurrency control', 'rocksdb', 'innodb', 'vitess', 'olap', 'oltp', 'duckdb', 'clickhouse', 'buffer pool', 'buffer pools', 'join', 'joins', 'recovery', 'logging']],
      ['streaming', 'Stream Processing', ['stream processing', 'streaming', 'streams', 'kafka', 'flink', 'event streaming', 'pulsar', 'real time', 'cdc', 'change data capture', 'event driven']],
      ['batch', 'Batch & Big Data', ['batch', 'batch processing', 'spark', 'pyspark', 'hadoop', 'mapreduce', 'map reduce', 'big data', 'data warehouse', 'lakehouse', 'data lake', 'parquet', 'iceberg', 'delta lake', 'bigquery', 'snowflake', 'data engineering', 'data pipeline', 'data pipelines', 'etl']],
      ['storage', 'Storage & File Systems', ['storage', 'file system', 'file systems', 'gfs', 'hdfs', 'ssd', 'ssds', 'disk', 'object storage', 's3', 'caching', 'cache']],
    ],
    space: [
      ['cosmology', 'Cosmology', ['cosmology', 'big bang', 'dark matter', 'dark energy', 'universe', 'inflation', 'cmb', 'cosmic']],
      ['stars', 'Stars & Black Holes', ['black hole', 'black holes', 'neutron star', 'neutron stars', 'star', 'stars', 'supernova', 'stellar', 'sun', 'solar', 'pulsar', 'nebula']],
      ['planets', 'Planets & Moons', ['planet', 'planets', 'exoplanet', 'exoplanets', 'mars', 'jupiter', 'saturn', 'moon', 'moons', 'solar system', 'venus', 'asteroid', 'asteroids', 'comet', 'earth']],
      ['telescopes', 'Telescopes', ['telescope', 'telescopes', 'webb', 'jwst', 'hubble', 'observatory', 'euclid', 'rubin']],
      ['missions', 'Missions & Spaceflight', ['launch', 'rocket', 'rockets', 'spacecraft', 'astronaut', 'astronauts', 'artemis', 'iss', 'space station', 'mission', 'missions', 'orbit', 'starship', 'falcon', 'landing', 'lander', 'rover']],
    ],
  };

  // ['physics:quantum', 'space:stars', …] for an item already classified into `subjects`.
  function topicsFor(title, subjects) {
    const t = norm(title), out = [];
    for (const s of subjects || []) for (const [k, , words] of TOPICS[s] || []) if (words.some(w => has(t, w))) out.push(s + ':' + k);
    return out;
  }

  const EXCL = ['commencement', 'graduation', 'admissions', 'campus tour', 'alumni', 'football', 'basketball', 'athletics', 'trailer', 'shorts', 'private video', 'deleted video'];
  // Per-subject exclusions: 'ai' is about how AI works, not how to use AI products.
  const SUBJ_EXCL = {
    ai: ['prompt engineering', 'prompting', 'prompts', 'chatgpt tips', 'how to use chatgpt', 'ai tools', 'best ai', 'no code', 'low code', 'make money', 'side hustle', 'productivity', 'for business', 'marketing', 'vibe coding', 'copilot', 'cursor', 'n8n', 'zapier', 'midjourney', 'automate', 'automation', 'agent builder', 'custom gpt', 'gpts', 'news', 'hype', 'stock', 'stocks', 'invest'],
  };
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
      if (SUBJ_EXCL[s] && SUBJ_EXCL[s].some(w => has(t, w))) continue;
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
      courses: uniq([...(a.courses || []), ...(b.courses || [])], 'id').sort((x, y) => (!!y.manual - !!x.manual) || (y.n || 0) - (x.n || 0)),  // hand-picked courses first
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

  const LH = { SUBJ, TOPICS, topicsFor, classify, isLecture, parseChannels, parsePlaylists, toVideo, pool, pages, mergeLibs, subscriptionRefs, buildLibrary };
  if (typeof module === 'object' && module.exports) module.exports = LH; else root.LH = LH;
})(typeof globalThis !== 'undefined' ? globalThis : this);
