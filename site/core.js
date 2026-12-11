// Learning Hub core: topic classifier + YouTube fetch/merge logic.
// Shared by the web page (window.LH) and the GitHub Action build script (require).
(function (root) {
  // Five tracks. Distributed systems, databases and streaming live inside 'cs' as areas.
  // 'ai' = AI research: foundations, the maths, models and training — not using AI tools.
  const SUBJ = { physics: 'Physics', space: 'Space', maths: 'Maths', cs: 'Computer Science', ai: 'AI Research' };
  const LEGACY = { systems: 'cs' };   // old subject names still accepted in channels.txt and cached libraries

  // Keyword -> weight. Title match counts x2, description match x1.
  // Ambiguous words (kafka, cassandra, replication, streaming, spark…) get weight 1 so they only
  // count with a channel hint or alongside a second keyword; unambiguous phrases get 3.
  const KW = {
    physics: { physics: 3, quantum: 3, relativity: 3, 'classical mechanics': 3, 'quantum mechanics': 3, 'general relativity': 3, 'special relativity': 3, electromagnetism: 3, electrodynamics: 3, thermodynamics: 3, 'statistical mechanics': 3, 'statistical physics': 3, 'particle physics': 3, 'nuclear physics': 3, 'plasma physics': 3, 'string theory': 3, 'field theory': 3, 'gauge theory': 3, 'standard model': 3, qft: 3, 'condensed matter': 3, schrödinger: 3, schrodinger: 3, kinematics: 3, superconductivity: 3, 'fluid dynamics': 2, gravitation: 2, magnetism: 2, electricity: 2, oscillations: 2, optics: 2, higgs: 2, photon: 2, lagrangian: 2, hamiltonian: 2, feynman: 2, 'wave function': 2, newtonian: 2, mechanics: 2, muon: 2, neutrino: 2, neutrinos: 2, collider: 2, electron: 1, entropy: 1, waves: 1, accelerator: 1, particle: 1 },
    maths: { mathematics: 3, maths: 3, math: 3, calculus: 3, algebra: 3, 'linear algebra': 3, topology: 3, 'number theory': 3, 'real analysis': 3, 'complex analysis': 3, 'differential equations': 3, combinatorics: 3, 'group theory': 3, 'category theory': 3, geometry: 2, probability: 2, statistics: 2, theorem: 2, fourier: 2, riemann: 2, proof: 1, matrix: 1, integral: 1 },
    cs: { 'computer science': 3, algorithm: 3, algorithms: 3, 'data structures': 3, programming: 3, 'operating systems': 3, compiler: 3, compilers: 3, 'distributed systems': 3, cryptography: 3, 'computer architecture': 3, 'theory of computation': 3, cs50: 3, database: 2, databases: 2, python: 2, java: 2, software: 2, networking: 2, cs: 2, complexity: 1 },
    ai: { 'machine learning': 3, 'deep learning': 3, 'neural network': 3, 'neural networks': 3, 'artificial intelligence': 3, transformer: 2, transformers: 3, 'self attention': 3, 'attention mechanism': 3, 'large language model': 3, 'large language models': 3, 'language model': 3, 'language models': 3, 'language modeling': 3, llm: 3, llms: 3, gpt: 2, bert: 2, 'reinforcement learning': 3, 'policy gradient': 3, 'q learning': 3, 'diffusion model': 3, 'diffusion models': 3, denoising: 3, diffusion: 1, 'score based': 2, 'flow matching': 3, 'generative model': 3, 'generative models': 3, 'deep generative models': 3, autoencoder: 3, autoencoders: 3, vae: 3, gan: 2, gans: 3, backpropagation: 3, backprop: 3, 'gradient descent': 3, 'stochastic gradient': 3, sgd: 2, 'learning theory': 3, 'statistical learning': 3, 'representation learning': 3, 'self supervised': 3, 'contrastive learning': 3, 'scaling laws': 3, interpretability: 3, 'mechanistic interpretability': 3, 'sparse autoencoders': 3, rlhf: 3, pretraining: 3, 'fine tuning': 2, tokenization: 2, tokenizer: 2, embeddings: 2, 'computer vision': 3, convolutional: 3, cnn: 2, cnns: 2, nlp: 3, 'natural language processing': 3, 'kernel methods': 3, 'gaussian processes': 3, 'variational inference': 3, 'bayesian deep learning': 3, 'mixture of experts': 3, 'in context learning': 3, alphafold: 3, alphago: 3, alphazero: 3, neurips: 3, icml: 3, iclr: 3, cs229: 3, cs224n: 3, cs231n: 3, cs236: 3, cs336: 3, cs25: 3, nanogpt: 3, micrograd: 3, optimization: 1, bayesian: 1, ai: 1, ml: 1 },
    _systems: { 'distributed systems': 3, 'distributed system': 3, 'distributed computing': 3, 'distributed database': 3, 'distributed databases': 3, database: 3, databases: 3, dbms: 3, sql: 2, nosql: 3, postgres: 3, postgresql: 3, mysql: 3, sqlite: 3, innodb: 3, rocksdb: 3, myrocks: 3, vitess: 3, 'lsm tree': 3, 'b tree': 2, 'storage engine': 3, 'query optimization': 3, 'query optimizer': 3, 'query execution': 3, 'query planning': 3, 'concurrency control': 3, mvcc: 3, 'two phase commit': 3, 'two phase locking': 3, transactions: 1, 'acid': 1, 'crash recovery': 3, 'write ahead log': 3, 'buffer pool': 3, 'hash tables': 1, 'join algorithms': 3, raft: 2, paxos: 3, consensus: 1, 'state machine replication': 3, replication: 1, quorum: 2, quorums: 2, linearizability: 3, 'eventual consistency': 3, consistency: 1, 'cap theorem': 3, crdt: 3, crdts: 3, 'vector clocks': 3, 'logical clocks': 3, 'byzantine': 2, 'fault tolerance': 2, sharding: 3, partitioning: 1, spanner: 2, bigtable: 3, dynamodb: 3, 'apache cassandra': 3, cassandra: 1, zookeeper: 3, etcd: 3, foundationdb: 3, cockroachdb: 3, tidb: 3, mongodb: 2, redis: 2, 'apache kafka': 3, 'kafka streams': 3, 'kafka connect': 3, kafka: 1, flink: 3, 'apache flink': 3, 'apache spark': 3, pyspark: 3, spark: 1, hadoop: 3, mapreduce: 3, 'map reduce': 3, hdfs: 3, 'apache beam': 3, 'apache pinot': 3, pinot: 1, druid: 1, clickhouse: 3, duckdb: 3, snowflake: 1, bigquery: 3, redshift: 2, 'stream processing': 3, 'streaming systems': 3, 'event streaming': 3, 'batch processing': 3, 'data processing': 2, 'data pipeline': 2, 'data pipelines': 2, 'data engineering': 3, 'data warehouse': 3, 'data warehouses': 3, 'data lake': 3, lakehouse: 3, 'iceberg': 1, parquet: 3, olap: 3, oltp: 3, 'columnar': 2, 'column store': 3, 'big data': 2, 'event sourcing': 3, 'message queue': 3, 'message queues': 3, 'change data capture': 3, cdc: 1, 'data intensive': 3, 'data systems': 3, 'cloud computing': 2, 'key value': 2, 'storage systems': 3, 'file system': 2, 'file systems': 2, gfs: 2, osdi: 3, nsdi: 3, sosp: 3, vldb: 3, sigmod: 3, streaming: 1 },
    space: { astronomy: 3, astrophysics: 3, cosmology: 3, galaxy: 3, galaxies: 3, 'black hole': 3, 'black holes': 3, telescope: 3, jwst: 3, spacecraft: 3, astronaut: 3, 'solar system': 3, exoplanet: 3, exoplanets: 3, supernova: 3, 'dark matter': 3, 'dark energy': 3, 'big bang': 3, space: 2, nasa: 2, planet: 2, planets: 2, mars: 2, orbit: 2, rocket: 2, artemis: 2, webb: 2, moon: 1, stars: 1, launch: 1 },
  };
  for (const w in KW._systems) KW.cs[w] = Math.max(KW.cs[w] || 0, KW._systems[w]);
  delete KW._systems;
  Object.assign(KW.cs, { 'quantum computing': 3, 'quantum algorithms': 3 });
  Object.assign(KW.space, { 'gravitational waves': 3, 'gravitational wave': 3, ligo: 3, 'milky way': 3, quasar: 3, quasars: 3, 'neutron star': 3, 'neutron stars': 3, 'event horizon': 2 });

  // Sub-topics inside each subject: [key, label, title phrases]. An item can carry several.
  // Matched on the title only (whole words, like KW), so tags stay precise.
  const TOPICS = {
    physics: [
      ['mechanics', 'Mechanics & Waves', ['classical mechanics', 'mechanics', 'newtonian', 'newton', 'lagrangian', 'hamiltonian', 'kinematics', 'oscillations', 'oscillator', 'vibrations', 'waves', 'torque', 'momentum', 'rigid body', 'fluid dynamics', 'fluids', 'chaos', 'nonlinear dynamics', 'pendulum']],
      ['em', 'Electromagnetism & Optics', ['electromagnetism', 'electrodynamics', 'electricity', 'magnetism', 'maxwell', 'optics', 'electric', 'magnetic', 'circuits', 'light', 'lasers', 'laser']],
      ['thermo', 'Thermo & Stat Mech', ['thermodynamics', 'statistical mechanics', 'statistical physics', 'entropy', 'heat', 'temperature', 'kinetic theory', 'phase transitions']],
      ['quantum', 'Quantum Mechanics', ['quantum mechanics', 'quantum physics', 'quantum', 'schrödinger', 'schrodinger', 'wave function', 'uncertainty principle', 'spin', 'hydrogen atom', 'path integral', 'path integrals', '8 04', '8 05', '8 06']],
      ['qinfo', 'Quantum Information', ['qubit', 'qubits', 'entanglement', 'quantum computing', 'quantum computer', 'quantum computers', 'quantum information', 'quantum algorithms', 'teleportation', 'decoherence', 'quantum error correction', 'bell']],
      ['relativity', 'Relativity & Gravitation', ['relativity', 'spacetime', 'lorentz', 'einstein', 'gravitation', 'gravity', 'gravitational waves', 'general relativity', 'special relativity', 'curved spacetime']],
      ['particle', 'Particles & Fields', ['atom', 'atoms', 'atomic', 'nucleus', 'nuclei', 'element', 'elements', 'periodic table', 'radioactive', 'radioactivity', 'fission', 'isotopes', 'particle physics', 'particles', 'higgs', 'neutrino', 'neutrinos', 'muon', 'quark', 'quarks', 'collider', 'lhc', 'standard model', 'field theory', 'quantum field theory', 'qft', 'string theory', 'gauge theory', 'antimatter', 'nuclear physics']],
      ['condensed', 'Condensed Matter', ['condensed matter', 'superconductivity', 'superconductor', 'superconductors', 'solid state', 'phases of matter', 'topological', 'materials', 'crystal', 'crystals', 'semiconductors', 'magnets']],
    ],
    space: [
      ['cosmology', 'Cosmology', ['cosmology', 'big bang', 'dark matter', 'dark energy', 'universe', 'inflation', 'cmb', 'cosmic microwave background', 'early universe', 'expansion', 'hubble tension', 'multiverse']],
      ['galaxies', 'Galaxies', ['galaxy', 'galaxies', 'milky way', 'andromeda', 'large scale structure', 'quasar', 'quasars', 'agn', 'cosmic web', 'galaxy clusters']],
      ['stars', 'Stars', ['star', 'stars', 'stellar', 'supernova', 'supernovae', 'neutron star', 'neutron stars', 'pulsar', 'pulsars', 'white dwarf', 'nebula', 'sun', 'solar', 'nucleosynthesis', 'magnetar']],
      ['blackholes', 'Black Holes & Grav. Waves', ['black hole', 'black holes', 'event horizon', 'hawking', 'gravitational waves', 'gravitational wave', 'ligo', 'sagittarius a', 'singularity', 'wormhole', 'wormholes']],
      ['planets', 'Planets & Solar System', ['seti', 'alien', 'aliens', 'astrobiology', 'technosignatures', 'habitable', 'life on', 'planet', 'planets', 'exoplanet', 'exoplanets', 'mars', 'jupiter', 'saturn', 'moon', 'moons', 'solar system', 'venus', 'mercury', 'pluto', 'europa', 'titan', 'asteroid', 'asteroids', 'comet', 'comets', 'earth']],
      ['telescopes', 'Telescopes & Instruments', ['gaia', 'survey', 'data release', 'detector', 'instrument', 'spectrograph', 'telescope', 'telescopes', 'webb', 'jwst', 'hubble', 'observatory', 'euclid', 'rubin', 'alma', 'spectroscopy', 'radio astronomy', 'interferometry']],
      ['missions', 'Missions & Spaceflight', ['launch', 'rocket', 'rockets', 'spacecraft', 'astronaut', 'astronauts', 'artemis', 'iss', 'space station', 'mission', 'missions', 'orbit', 'orbital mechanics', 'starship', 'landing', 'lander', 'rover', 'propulsion', 'spaceflight']],
    ],
    maths: [
      ['logic', 'Logic, Sets & Proof', ['lean', 'theorem proving', 'formal verification', 'paradox', 'paradoxes', 'logic', 'set theory', 'sets', 'proof', 'proofs', 'gödel', 'godel', 'incompleteness', 'axiom', 'axioms', 'foundations of mathematics', 'infinity', 'cardinality', 'induction', 'proof techniques']],
      ['linalg', 'Linear Algebra', ['linear algebra', 'matrix', 'matrices', 'eigenvalues', 'eigenvectors', 'eigenvalue', 'vector space', 'vector spaces', 'determinant', 'determinants', 'svd', 'linear transformation', 'linear transformations', '18 06', '18 065']],
      ['algebra', 'Abstract Algebra', ['polynomial', 'polynomials', 'symmetry', 'symmetries', 'lie group', 'lie groups', 'abstract algebra', 'group theory', 'groups', 'rings', 'fields', 'galois', 'representation theory', 'category theory', 'homomorphism', 'algebraic structures']],
      ['analysis', 'Calculus & Analysis', ['ramanujan', 'function', 'functions', 'sequence', 'sequences', 'convergence', 'pi', 'exponential', 'logarithm', 'trigonometry', 'calculus', 'analysis', 'real analysis', 'complex analysis', 'functional analysis', 'measure theory', 'integral', 'integrals', 'integration', 'derivative', 'derivatives', 'limits', 'series', 'fourier', 'multivariable', '18 01', '18 02']],
      ['geometry', 'Geometry & Topology', ['shape', 'shapes', 'triangle', 'triangles', 'circle', 'circles', 'polyhedra', 'tiling', 'tilings', 'dimension', 'dimensions', 'geometry', 'topology', 'differential geometry', 'algebraic topology', 'homology', 'manifold', 'manifolds', 'knot', 'knots', 'curvature', 'surfaces']],
      ['numbers', 'Number Theory', ['number theory', 'prime', 'primes', 'riemann', 'riemann hypothesis', 'zeta', 'modular', 'diophantine', 'integers', 'fermat', 'elliptic curves']],
      ['probability', 'Probability & Statistics', ['probability', 'statistics', 'random', 'randomness', 'stochastic', 'bayesian', 'markov', 'random variables', 'distributions', 'stat 110']],
      ['de', 'Differential Equations', ['differential equations', 'differential equation', 'ode', 'odes', 'pde', 'pdes', 'dynamical systems', 'chaos', '18 03']],
      ['discrete', 'Combinatorics & Graphs', ['combinatorics', 'graph theory', 'graphs', 'counting', 'ramsey', 'discrete mathematics', 'discrete math', 'generating functions', '6 042']],
    ],
    cs: [
      ['algorithms', 'Algorithms & Data Structures', ['algorithm', 'algorithms', 'data structures', 'data structure', 'sorting', 'dynamic programming', 'graph algorithms', 'hash', 'hashing', 'heaps', 'shortest path', 'greedy', '6 006', '6 046', '6 851']],
      ['theory', 'Theory of Computation', ['complexity', 'hardness', 'proof complexity', 'np hard', 'np complete', 'approximation', 'randomized', 'circuit lower bounds', 'pseudorandomness', 'theory of computation', 'complexity theory', 'computational complexity', 'automata', 'turing', 'computability', 'p vs np', 'np', 'quantum computing', 'lower bounds', 'lambda calculus', '18 404']],
      ['distributed', 'Distributed Systems', ['distributed systems', 'distributed system', 'distributed', 'consensus', 'raft', 'paxos', 'replication', 'linearizability', 'consistency', 'crdt', 'crdts', 'spanner', 'zookeeper', 'etcd', 'byzantine', 'quorum', 'quorums', 'fault tolerance', 'clocks', 'two generals', '6 824', '6 5840']],
      ['databases', 'Databases & Storage', ['database', 'databases', 'dbms', 'sql', 'nosql', 'postgres', 'postgresql', 'mysql', 'sqlite', 'query', 'queries', 'transactions', 'index', 'indexes', 'b tree', 'lsm tree', 'storage engine', 'storage engines', 'mvcc', 'concurrency control', 'rocksdb', 'innodb', 'myrocks', 'vitess', 'olap', 'oltp', 'duckdb', 'clickhouse', 'buffer pool', 'buffer pools', 'join', 'joins', 'recovery', 'logging', 'storage', 'file system', 'file systems', 'ssd', 'ssds', 'disk', 'caching', '15 445', '15 721']],
      ['streaming', 'Streaming & Big Data', ['stream processing', 'streaming', 'streams', 'kafka', 'flink', 'event streaming', 'pulsar', 'real time', 'cdc', 'change data capture', 'event driven', 'batch', 'batch processing', 'spark', 'pyspark', 'hadoop', 'mapreduce', 'map reduce', 'big data', 'data warehouse', 'lakehouse', 'data lake', 'parquet', 'iceberg', 'delta lake', 'bigquery', 'snowflake', 'data engineering', 'data pipeline', 'data pipelines', 'etl', 'pinot', 'druid']],
      ['os', 'OS & Architecture', ['computer architecture', 'operating systems', 'operating system', 'cpu', 'gpu', 'gpus', 'hardware', 'kernel', 'linux', 'processor', 'transistor', 'transistors', 'breadboard', 'memory', 'concurrency', 'threads', 'performance engineering', '6 172', '6 004']],
      ['networking', 'Networking', ['networking', 'network', 'networks', 'internet', 'tcp', 'http', 'protocol', 'protocols', 'dns', 'routing']],
      ['languages', 'Languages & Compilers', ['programming languages', 'programming language', 'compiler', 'compilers', 'type systems', 'type system', 'types', 'haskell', 'rust', 'python', 'java', 'cpp', 'javascript', 'functional programming', 'interpreters', 'interpreter', 'programming']],
      ['security', 'Security & Cryptography', ['hack', 'hacked', 'password', 'passwords', 'malware', 'exploit', 'security', 'cryptography', 'encryption', 'crypto', 'privacy', 'attack', 'attacks', 'hacking', 'vulnerability', 'vulnerabilities', '6 858']],
    ],
    ai: [
      ['llm', 'Transformers & LLMs', ['transformer', 'transformers', 'attention', 'self attention', 'llm', 'llms', 'language model', 'language models', 'language modeling', 'gpt', 'bert', 'tokenization', 'tokenizer', 'pretraining', 'fine tuning', 'rlhf', 'in context learning', 'mixture of experts', 'moe', 'nanogpt', 'cs224n', 'cs336', 'cs25']],
      ['foundations', 'Learning Theory & Classical ML', ['feature learning', 'infinite width', 'neural tangent', 'kernel regime', 'learning dynamics', 'sample complexity', 'learning theory', 'statistical learning', 'generalization', 'vc dimension', 'pac', 'kernel methods', 'svm', 'support vector', 'decision trees', 'random forests', 'boosting', 'bias variance', 'double descent', 'scaling laws', 'theory of deep learning', 'information theory', 'cs229', 'machine learning', 'bayesian']],
      ['math', 'Math for ML', ['linear algebra', 'matrix', 'matrices', 'probability', 'optimization', 'convex', 'gradient', 'gradients', 'gradient descent', 'sgd', 'adam', 'backpropagation', 'backprop', 'calculus', 'variational', 'variational inference', 'gaussian processes', 'svd', 'micrograd', '18 065']],
      ['generative', 'Generative Models', ['diffusion', 'denoising', 'generative', 'gan', 'gans', 'vae', 'vaes', 'autoencoder', 'autoencoders', 'normalizing flows', 'flow matching', 'score based', 'energy based', 'cs236']],
      ['rl', 'Reinforcement Learning', ['reinforcement learning', 'rl', 'policy gradient', 'q learning', 'markov decision', 'mdp', 'mdps', 'bandits', 'alphago', 'alphazero', 'muzero', 'cs234', 'cs285']],
      ['vision', 'Vision & Multimodal', ['computer vision', 'vision', 'image', 'images', 'cnn', 'cnns', 'convolutional', 'multimodal', 'clip', 'vit', 'cs231n']],
      ['interp', 'Interpretability & Alignment', ['interpretability', 'mechanistic interpretability', 'sparse autoencoders', 'alignment', 'safety', 'circuits', 'superposition', 'features']],
      ['scaling', 'Training & Scaling Systems', ['scaling', 'distributed training', 'gpu', 'gpus', 'tpu', 'tpus', 'cuda', 'flash attention', 'quantization', 'parallelism', 'inference', 'kernels', 'triton']],
    ],
  };
  // Areas of the old 'systems' subject, mapped to their new home in 'cs'.
  const LEGACY_AREA = { 'systems:distributed': 'cs:distributed', 'systems:databases': 'cs:databases', 'systems:storage': 'cs:databases', 'systems:streaming': 'cs:streaming', 'systems:batch': 'cs:streaming' };

  // ['physics:quantum', 'space:stars', …] for an item already classified into `subjects`.
  function topicsFor(title, subjects) {
    const t = norm(title), out = [];
    for (const s of subjects || []) for (const [k, , words] of TOPICS[s] || []) if (words.some(w => has(t, w))) out.push(s + ':' + k);
    return out;
  }

  // All area tags for an item: from its title, plus stored hints (channel area hints, course inheritance).
  function tagsFor(x) {
    const out = topicsFor(x.t, x.s);
    for (const h of x.ht || []) if (!out.includes(h) && (x.s || []).includes(h.split(':')[0])) out.push(h);
    return out;
  }

  // When a title names no area, look at the start of the description (course name, abstract).
  // Stored as `ht` so the page doesn't need descriptions. At most 2 areas per track.
  function descTags(title, desc, subjects) {
    if (!desc || topicsFor(title, subjects).length) return [];
    const all = topicsFor(String(desc).slice(0, 400), subjects), out = [];
    for (const s of subjects) out.push(...all.filter(t => t.startsWith(s + ':')).slice(0, 2));
    return out;
  }
  function withDesc(x, desc) {
    if (!x) return x;
    const ht = descTags(x.t, desc, x.s);
    if (ht.length) x.ht = [...new Set([...(x.ht || []), ...ht])];
    return x;
  }

  // Bring items from older libraries onto the current tracks ('systems' -> 'cs'), max 2 tracks.
  function normalize(x) {
    if (!x || !x.s) return x;
    const s = [...new Set(x.s.map(v => LEGACY[v] || v).filter(v => SUBJ[v]))].slice(0, 2);
    const ht = x.ht ? [...new Set(x.ht.map(h => LEGACY_AREA[h] || h))] : undefined;
    if (s.length === x.s.length && s.every((v, i) => v === x.s[i]) && !ht) return x;
    return { ...x, s, ...(ht ? { ht } : {}) };
  }

  // Format: full lecture vs talk/seminar.
  const TALK = ['talk', 'talks', 'seminar', 'colloquium', 'keynote', 'interview', 'panel', 'podcast', 'conference', 'symposium', 'workshop', 'webinar', 'fireside', 'q a', 'ama', 'lecture series'];
  function formatOf(x) {
    const t = norm(x.t);
    if (TALK.some(w => has(t, w)) && !has(t, 'lecture')) return 'talk';
    if (x.lec || LECT.some(w => has(t, w))) return 'lecture';
    return 'other';
  }

  const EXCL = ['commencement', 'graduation', 'admissions', 'campus tour', 'alumni', 'football', 'basketball', 'athletics', 'trailer', 'shorts', 'private video', 'deleted video'];
  // Per-subject exclusions: 'ai' is about how AI works, not how to use AI products.
  const SUBJ_EXCL = {
    space: ['live', 'livestream', 'live stream', 'briefing', 'news conference', 'press conference', 'countdown', 'replay', 'launch coverage', 'broadcast', 'watch live', 'media teleconference', 'teleconference'],
    ai: ['prompt engineering', 'prompting', 'prompts', 'chatgpt tips', 'how to use chatgpt', 'ai tools', 'best ai', 'no code', 'low code', 'make money', 'side hustle', 'productivity', 'for business', 'marketing', 'vibe coding', 'copilot', 'cursor', 'n8n', 'zapier', 'midjourney', 'automate', 'automation', 'agent builder', 'custom gpt', 'gpts', 'news', 'hype', 'stock', 'stocks', 'invest'],
  };
  const LECT = ['lecture', 'lec', 'course', 'class', 'seminar', 'colloquium', 'tutorial', 'part', 'episode', 'module', 'week', 'chapter', 'problem set', 'recitation'];
  const THRESH = 4;
  const MAX_VIDEOS = 3000;

  const norm = s => ' ' + String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + ' ';
  const has = (t, p) => t.includes(' ' + p + ' ');

  // hint: 'cs' or 'cs:databases' (subject, optionally an area). Returns at most 2 tracks, best first.
  function classify(title, desc, hint) {
    const t = norm(title);
    if (EXCL.some(w => has(t, w))) return [];
    const d = norm(String(desc || '').slice(0, 600));
    const hs = hint ? String(hint).split(':')[0] : null;
    const scored = [];
    for (const s in KW) {
      let sc = s === hs ? 2 : 0;
      if (SUBJ_EXCL[s] && SUBJ_EXCL[s].some(w => has(t, w))) continue;
      for (const w in KW[s]) { if (has(t, w)) sc += KW[s][w] * 2; else if (has(d, w)) sc += KW[s][w]; }
      if (sc >= THRESH) scored.push([s, sc + (s === hs ? 0.5 : 0)]);
    }
    return scored.sort((a, b) => b[1] - a[1]).slice(0, 2).map(x => x[0]);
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
      .map(([h, s]) => [h, parseHint(s)]);
  }
  // 'cs', 'cs:databases', legacy 'systems' -> 'cs'. Unknown -> null.
  function parseHint(tok) {
    if (!tok) return null;
    let [sj, ar] = String(tok).toLowerCase().split(':');
    sj = LEGACY[sj] || sj;
    if (!SUBJ[sj]) return null;
    return ar && (TOPICS[sj] || []).some(([k]) => k === ar) ? sj + ':' + ar : sj;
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
      videos: uniq([...(a.videos || []), ...(b.videos || [])].map(normalize), 'id').sort((x, y) => y.at - x.at).slice(0, MAX_VIDEOS),
      courses: uniq([...(a.courses || []), ...(b.courses || [])].map(normalize), 'id').sort((x, y) => (!!y.manual - !!x.manual) || (y.n || 0) - (x.n || 0)),  // hand-picked courses first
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
        if (s.length) { const v = withDesc(toVideo(it, s, r.title, r.id), it.snippet.description); if (v) vids.push(v); }
      }
      const pls = await yt('playlists', { part: 'snippet,contentDetails', channelId: r.id, maxResults: '50' }).then(j => j.items || []).catch(() => []);
      for (const p of pls) {
        const n = p.contentDetails?.itemCount || 0;
        if (n < 3) continue;
        const s = classify(p.snippet.title, p.snippet.description, r.hint);
        if (s.length) crs.push(withDesc({ id: p.id, t: p.snippet.title, ch: r.title, cid: r.id, n, th: p.snippet.thumbnails?.medium?.url || '', s }, p.snippet.description));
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

  const LH = { SUBJ, TOPICS, topicsFor, tagsFor, withDesc, normalize, formatOf, parseHint, classify, isLecture, parseChannels, parsePlaylists, toVideo, pool, pages, mergeLibs, subscriptionRefs, buildLibrary };
  if (typeof module === 'object' && module.exports) module.exports = LH; else root.LH = LH;
})(typeof globalThis !== 'undefined' ? globalThis : this);
