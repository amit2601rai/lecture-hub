#!/usr/bin/env node
// Offline checks for build-articles.js: only opted-in notes are published, and nothing private leaks via links.
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const { select, rewrite, globRe } = require('./build-articles.js');
const LN = require('../site/notes.js');

const v = fs.mkdtempSync(path.join(os.tmpdir(), 'vault-'));
const put = (rel, s) => { fs.mkdirSync(path.dirname(path.join(v, rel)), { recursive: true }); fs.writeFileSync(path.join(v, rel), s); };
put('01-computer-science-and-engineering/ds-and-algo/dp.md', '# DP\nSee [trie](trie.md), [tree](./tree.md#intro), [secret](../../04-career-and-personal-growth/salary.md), `[x](secret.md)` and ![d](../../.assets/d.png).\n\n```\n[code](secret.md)\n```\n');
put('01-computer-science-and-engineering/ds-and-algo/tree.md', '# Tree\n');
put('01-computer-science-and-engineering/ds-and-algo/trie.md', '# Trie\n');
put('02-mathematics/formal-logic.md', '---\npublish: true\n---\n# Logic\n');
put('02-mathematics/draft.md', '---\npublish: false\n---\n# Draft\n');
put('04-career-and-personal-growth/salary.md', '# Private\n');
put('.assets/d.png', 'png');
put('.scripts/x.md', '# not a note\n');
put('publish.txt', '# rules\n01-computer-science-and-engineering/ds-and-algo/\n!01-computer-science-and-engineering/ds-and-algo/trie.md\n02-mathematics/**\n');

const picked = select(v);
assert.deepStrictEqual(picked, [
  '01-computer-science-and-engineering/ds-and-algo/dp.md',
  '01-computer-science-and-engineering/ds-and-algo/tree.md',
  '02-mathematics/formal-logic.md',
]);

const ctx = { vault: v, list: true, published: new Set(picked), images: new Set(), dropped: 0 };
const out = rewrite(fs.readFileSync(path.join(v, picked[0]), 'utf8'), picked[0], ctx);
assert(out.includes('[tree](#read/01-computer-science-and-engineering/ds-and-algo/tree@intro)'), out);
assert(out.includes(' trie,') || out.includes('See trie,'), 'unpublished link becomes text: ' + out);
assert(!/salary|trie\.md\)/.test(out.replace('`[x](secret.md)`', '').replace('[code](secret.md)', '')), 'private paths removed: ' + out);
assert(out.includes('`[x](secret.md)`') && out.includes('[code](secret.md)'), 'code left untouched');
assert(out.includes('![d](notes/_assets/d.png)'), 'image rewritten: ' + out);
assert.strictEqual(ctx.dropped, 2);

assert(globRe('a/**/*.md').test('a/b/c/d.md') && globRe('a/**/*.md').test('a/d.md') && !globRe('a/*.md').test('a/b/c.md'));
assert.strictEqual(LN.splitCode('x `y` z\n```\nq\n```\nw').map(s => s.s).join(''), 'x `y` z\n```\nq\n```\nw');
assert.strictEqual(LN.slugger()('Classic 1D / Sequence DP'), 'classic-1d--sequence-dp');

fs.rmSync(v, { recursive: true, force: true });
console.log('articles selftest: ok');
