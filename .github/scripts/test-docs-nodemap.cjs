'use strict';

// Every Markdown file under docs/ must be mapped by nodemap.yaml, so a reader
// of the showcase can open it as a page with its text. Ids must not collide:
// an entry's pages are named "<entry id>-<file name>".

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..', '..');

function markdownFiles(dir) {
  return fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap(entry => {
    const rel = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return markdownFiles(rel);
    return entry.name.endsWith('.md') ? [rel] : [];
  });
}

function entries() {
  const text = fs.readFileSync(path.join(root, 'nodemap.yaml'), 'utf8');
  const found = [];
  const pattern = /- id: (\S+)\n(?: {4}.*\n)*? {4}glob: (\S+)\n/g;
  let match;
  while ((match = pattern.exec(text)) !== null) found.push({ id: match[1], glob: match[2] });
  return found;
}

test('every document under docs/ is mapped to exactly one page', () => {
  const byFolder = new Map(entries().map(entry => [entry.glob, entry.id]));
  for (const file of markdownFiles('docs')) {
    const glob = `${path.posix.dirname(file)}/*.md`;
    assert.ok(byFolder.has(glob), `${file}: no nodemap.yaml entry with glob ${glob}`);
  }
});

test('no two documents get the same page id', () => {
  const byFolder = new Map(entries().map(entry => [entry.glob, entry.id]));
  const seen = new Map();
  for (const file of markdownFiles('docs')) {
    const id = `${byFolder.get(`${path.posix.dirname(file)}/*.md`)}-${path.posix.basename(file, '.md')}`;
    assert.ok(!seen.has(id), `${file} and ${seen.get(id)} would both be ${id}`);
    seen.set(id, file);
  }
});
