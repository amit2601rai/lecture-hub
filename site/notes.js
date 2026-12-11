// Learning Hub notes helpers, shared by the page (window.LN) and scripts/build-articles.js (require).
(function (root) {
  // Split markdown into [{code:bool, s:string}] so link/math rewriting never touches
  // fenced code blocks or inline `code` spans.
  function splitCode(md) {
    const out = [];
    const push = (code, s) => { if (s) out.push({ code, s }); };
    const lines = md.split('\n');
    let buf = [], fence = null;
    const flushText = () => {
      const text = buf.join('\n'); buf = [];
      // inline code spans: a run of backticks closed by the same run
      const re = /(`+)([\s\S]*?[^`])\1(?!`)/g;
      let last = 0, m;
      while ((m = re.exec(text))) { push(false, text.slice(last, m.index)); push(true, m[0]); last = m.index + m[0].length; }
      push(false, text.slice(last));
    };
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i], nl = i < lines.length - 1 ? '\n' : '';
      if (fence) {
        buf.push(line);
        if (new RegExp('^\\s{0,3}' + fence[0] + '{' + fence.length + ',}\\s*$').test(line)) { push(true, buf.join('\n') + nl); buf = []; fence = null; }
        continue;
      }
      const f = /^\s{0,3}(`{3,}|~{3,})/.exec(line);
      if (f) { if (buf.length) { buf.push(''); flushText(); } fence = f[1]; buf = [line]; if (!nl) push(true, line); continue; }
      buf.push(line);
    }
    if (fence) push(true, buf.join('\n')); else if (buf.length) flushText();
    return out;
  }

  // Minimal YAML front matter: `key: value` lines between leading --- fences.
  function frontMatter(md) {
    const m = /^﻿?---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(md);
    if (!m) return { data: {}, body: md };
    const data = {};
    for (const line of m[1].split(/\r?\n/)) {
      const kv = /^([A-Za-z_][\w-]*)\s*:\s*(.*)$/.exec(line);
      if (!kv) continue;
      let v = kv[2].trim().replace(/^["']|["']$/g, '');
      if (v === 'true') v = true; else if (v === 'false') v = false;
      data[kv[1].toLowerCase()] = v;
    }
    return { data, body: md.slice(m[0].length) };
  }

  // GitHub-style heading anchors, so the notes' own tables of contents keep working.
  function slugger() {
    const seen = {};
    return text => {
      let s = String(text).toLowerCase().trim().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-');
      if (seen[s] != null) { seen[s]++; s = s + '-' + seen[s]; } else seen[s] = 0;
      return s;
    };
  }

  // "ds-and-algo" -> "DS & Algo", "low-level-design" -> "Low Level Design"
  const UPPER = new Set(['ds', 'db', 'lld', 'hld', 'os', 'ai', 'ml', 'cs', 'api', 'io', 'sql', 'cdc']);
  function humanize(seg) {
    return String(seg).replace(/^\d+[-_.\s]+/, '').replace(/\.md$/i, '').split(/[-_\s]+/).filter(Boolean)
      .map(w => w === 'and' ? '&' : UPPER.has(w.toLowerCase()) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1)).join(' ');
  }

  const LN = { splitCode, frontMatter, slugger, humanize };
  if (typeof module === 'object' && module.exports) module.exports = LN; else root.LN = LN;
})(typeof window !== 'undefined' ? window : globalThis);
