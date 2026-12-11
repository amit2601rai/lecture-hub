#!/usr/bin/env node
// Builds the Articles section from the private knowledge-vault checkout.
//
// Only notes you opt in are published (everything else stays private by default):
//   - front matter `publish: true` at the top of a note, or
//   - a path / glob in `publish.txt` at the vault root (`!pattern` excludes; `publish: false` in a note always wins).
// For each published note it writes site/notes/<path>.md (front matter stripped), copies the images it uses,
// and rewrites links: links to other published notes open in the reader; links to anything private
// become plain text, so no private file name or path ends up on the site.
//
// Usage:
//   node scripts/build-articles.js [vaultDir]          build into site/ (default vault dir: ./vault or $VAULT_DIR)
//   node scripts/build-articles.js [vaultDir] --list   only print what would be published
const fs = require('fs');
const path = require('path');
const LN = require('../site/notes.js');

const P = path.posix;
const SITE = path.join(__dirname, '..', 'site');
const OUT = path.join(SITE, 'notes');
const IMG = /\.(png|jpe?g|gif|svg|webp|avif)$/i;

// Top-level vault folder -> track. Anything else needs `track:` in its front matter.
const TRACK_OF = {
  '01-computer-science-and-engineering': 'cs',
  '02-mathematics': 'maths',
  '03-physics': 'physics',
  '04-career-and-personal-growth': 'growth',
  '05-ai': 'ai', '05-ai-research': 'ai', 'ai': 'ai', 'ai-research': 'ai', 'space': 'space',
};
const TRACKS = new Set(['physics', 'space', 'maths', 'cs', 'ai', 'growth']);

function walk(dir, rel = '', out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.') || e.name === 'node_modules') continue;   // .git, .github, .scripts, .idea, .assets …
    const r = rel ? rel + '/' + e.name : e.name;
    if (e.isDirectory()) walk(path.join(dir, e.name), r, out);
    else if (e.isFile() && /\.md$/i.test(e.name)) out.push(r);
  }
  return out;
}

function globRe(pat) {
  let re = '';
  for (let i = 0; i < pat.length; i++) {
    const c = pat[i];
    if (c === '*' && pat[i + 1] === '*') { i++; if (pat[i + 1] === '/') { i++; re += '(?:.*/)?'; } else re += '.*'; }
    else if (c === '*') re += '[^/]*';
    else if (c === '?') re += '[^/]';
    else re += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp('^' + re + '$');
}

// publish.txt -> [{neg, re}] in file order; the last matching rule wins.
function readRules(vault) {
  const f = path.join(vault, 'publish.txt');
  if (!fs.existsSync(f)) return [];
  const rules = [];
  for (let line of fs.readFileSync(f, 'utf8').split(/\r?\n/)) {
    line = line.replace(/\s+#.*$/, '').trim();
    if (!line || line.startsWith('#')) continue;
    const neg = line.startsWith('!');
    let pat = (neg ? line.slice(1) : line).trim().replace(/^\.?\//, '');
    const isDir = pat.endsWith('/') || (!/[*?]/.test(pat) && fs.existsSync(path.join(vault, pat)) && fs.statSync(path.join(vault, pat)).isDirectory());
    if (isDir) pat = pat.replace(/\/+$/, '') + '/**';
    rules.push({ neg, re: globRe(pat) });
  }
  return rules;
}

function select(vault) {
  const rules = readRules(vault), picked = [];
  for (const rel of walk(vault).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))) {
    const { data } = LN.frontMatter(fs.readFileSync(path.join(vault, rel), 'utf8'));
    let on = false;
    for (const r of rules) if (r.re.test(rel)) on = !r.neg;
    if (data.publish === true) on = true;
    if (data.publish === false) on = false;
    if (on) picked.push(rel);
  }
  return picked;
}

// Resolve a relative link inside the vault. Returns a vault-relative posix path, or null if it leaves the vault.
function resolve(fromRel, url) {
  let u = url;
  try { u = decodeURI(url); } catch {}
  const p = u.startsWith('/') ? P.normalize(u.slice(1)) : P.normalize(P.join(P.dirname(fromRel), u));
  return p.startsWith('..') || p === '.' ? null : p;
}
const isExternal = url => /^[a-z][a-z0-9+.-]*:/i.test(url) || url.startsWith('//');
const safeSeg = p => p.split('/').map(s => s.replace(/^\./, '_')).join('/');   // .assets -> _assets
const idOf = rel => rel.replace(/\.md$/i, '');

function rewrite(md, rel, ctx) {
  const target = (url) => {
    const [u, hash] = url.split('#');
    const r = resolve(rel, u);
    if (!r) return null;
    const cands = /\.md$/i.test(r) ? [r] : [r + '.md', P.join(r, 'README.md')];
    for (const c of cands) if (ctx.published.has(c)) return '#read/' + encodeURI(idOf(c)) + (hash ? '@' + hash : '');
    return null;
  };
  const image = (url) => {
    const r = resolve(rel, url.split('#')[0].split('?')[0]);
    if (!r || !IMG.test(r)) return null;
    const src = path.join(ctx.vault, r);
    if (!fs.existsSync(src) || !fs.statSync(src).isFile()) return null;
    const out = safeSeg(r);
    ctx.images.add(r);
    if (!ctx.list) { fs.mkdirSync(path.dirname(path.join(OUT, out)), { recursive: true }); fs.copyFileSync(src, path.join(OUT, out)); }
    return 'notes/' + encodeURI(out);
  };
  const LINK = /(!?)\[((?:[^\[\]\\]|\\.|\[[^\]]*\])*)\]\(\s*(<[^>]*>|[^)\s]+)(\s+(?:"[^"]*"|'[^']*'))?\s*\)/g;
  const REF = /^(\s{0,3}\[[^\]]+\]:\s*)(<[^>]*>|\S+)(.*)$/gm;
  const HTML = /\b(href|src)\s*=\s*(["'])([^"']*)\2/gi;
  return LN.splitCode(md).map(seg => {
    if (seg.code) return seg.s;
    return seg.s
      .replace(LINK, (all, bang, text, url, title) => {
        url = url.replace(/^<|>$/g, '');
        if (isExternal(url) || url.startsWith('#')) return all;
        if (bang) { const s = image(url); return s ? `![${text}](${s}${title || ''})` : (text ? `*${text}*` : ''); }
        const t = target(url);
        if (t) return `[${text}](${t})`;
        ctx.dropped++;
        return text;
      })
      .replace(REF, (all, head, url, tail) => {
        url = url.replace(/^<|>$/g, '');
        if (isExternal(url) || url.startsWith('#')) return all;
        const t = target(url) || (IMG.test(url) && image(url));
        if (!t) ctx.dropped++;
        return head + (t || '#') + tail;
      })
      .replace(HTML, (all, attr, q, url) => {
        if (!url || isExternal(url) || url.startsWith('#')) return all;
        const t = attr.toLowerCase() === 'src' ? image(url) : target(url);
        if (!t) ctx.dropped++;
        return `${attr}=${q}${t || '#'}${q}`;
      });
  }).join('');
}

// First real paragraph, as plain text.
function snippet(body) {
  for (const seg of LN.splitCode(body)) {
    if (seg.code) continue;
    for (const para of seg.s.split(/\n\s*\n/)) {
      const p = para.trim();
      if (!p || /^(#|\||>|-{3,}|\*{3,}|<|!\[|\$\$)/.test(p) || /^[-*+]\s|^\d+\.\s/.test(p) || /table of contents|navigation/i.test(p) || (p.match(/\|/g) || []).length >= 3) continue;
      const t = p.replace(/<[^>]*>/g, '').replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_`>#]/g, '').replace(/\s+/g, ' ').trim();
      if (t.length > 40) return t.length > 220 ? t.slice(0, 217).replace(/\s+\S*$/, '') + '…' : t;
    }
  }
  return '';
}

function build(vault, { list = false } = {}) {
  const picked = select(vault);
  const ctx = { vault, list, published: new Set(picked), images: new Set(), dropped: 0 };
  if (!list) { fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true }); }
  const items = [], skipped = [];
  for (const rel of picked) {
    const raw = fs.readFileSync(path.join(vault, rel), 'utf8');
    const { data, body } = LN.frontMatter(raw);
    const parts = rel.split('/');
    const s = String(data.track || TRACK_OF[parts[0]] || '').toLowerCase();
    if (!TRACKS.has(s)) { skipped.push(`${rel} (no track: add \`track: cs|maths|physics|space|ai|growth\`)`); continue; }
    const inner = parts.slice(1, -1);                       // folders below the track folder
    const a = data.area ? String(data.area).toLowerCase().replace(/[^a-z0-9]+/g, '-') : (inner[0] || 'general');
    const al = data.area ? String(data.area) : inner[0] ? LN.humanize(inner[0]) : 'General';
    const g = inner.slice(1).map(LN.humanize).join(' › ');
    const h1 = /^\s{0,3}#\s+(.+?)\s*#*\s*$/m.exec(body);
    const t = String(data.title || (h1 && h1[1].replace(/[*_`]/g, '')) || LN.humanize(parts[parts.length - 1]));
    const out = rewrite(body, rel, ctx);
    const words = (body.match(/\S+/g) || []).length;
    if (!list) {
      const f = path.join(OUT, safeSeg(rel));
      fs.mkdirSync(path.dirname(f), { recursive: true });
      fs.writeFileSync(f, out);
    }
    items.push({ id: idOf(rel), f: 'notes/' + safeSeg(rel), t, s, a, al, ...(g ? { g } : {}), w: words, x: snippet(body) });
  }
  const lib = { at: Date.now(), articles: items };
  if (!list) fs.writeFileSync(path.join(SITE, 'articles.json'), JSON.stringify(lib));
  return { lib, picked, skipped, images: ctx.images.size, dropped: ctx.dropped };
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const list = args.includes('--list');
  const vault = path.resolve(args.find(a => !a.startsWith('--')) || process.env.VAULT_DIR || 'vault');
  const summary = process.env.GITHUB_STEP_SUMMARY;
  if (!fs.existsSync(vault)) {
    console.log(`No vault at ${vault}: skipping articles (set the VAULT_TOKEN secret to enable them).`);
    if (!list) { fs.rmSync(OUT, { recursive: true, force: true }); fs.writeFileSync(path.join(SITE, 'articles.json'), JSON.stringify({ at: Date.now(), articles: [] })); }
    process.exit(0);
  }
  const r = build(vault, { list });
  const lines = [
    `Articles: ${r.lib.articles.length} published of ${walk(vault).length} notes in the vault; ${r.images} images; ${r.dropped} links to private notes turned into plain text.`,
    ...r.lib.articles.map(a => `  ✓ ${a.id}  [${a.s} › ${a.al}${a.g ? ' › ' + a.g : ''}]`),
    ...r.skipped.map(s => `  ✗ ${s}`),
  ];
  console.log(lines.join('\n'));
  if (summary && !list) fs.appendFileSync(summary, '### Articles\n```\n' + lines.join('\n') + '\n```\n');
}

module.exports = { build, select, rewrite, globRe };
