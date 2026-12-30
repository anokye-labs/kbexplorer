'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

test('assemblies preserve the Atlas pin and safely represent unavailable endpoints', () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'kbx-showcase-'));
  const staging = path.join(temp, 'staging');
  const output = path.join(temp, 'published');
  fs.mkdirSync(path.join(staging, 'atlas'), { recursive: true });
  fs.writeFileSync(path.join(staging, 'atlas', 'index.html'), '<!doctype html><html><head></head><body>Atlas</body></html>');
  fs.writeFileSync(path.join(staging, 'atlas', '404.html'), '<!doctype html><html><body>Atlas fallback</body></html>');

  execFileSync(process.execPath, [
    path.resolve('.github/scripts/assemble-showcase.cjs'),
    staging,
    output
  ], { cwd: process.cwd(), stdio: 'pipe' });

  assert.match(fs.readFileSync(path.join(output, 'index.html'), 'utf8'), /href="\/kbexplorer\/atlas\/"/);
  assert.match(fs.readFileSync(path.join(output, 'index.html'), 'utf8'), /href="\/kbexplorer\/brief\/"/);
  assert.match(fs.readFileSync(path.join(output, 'brief', 'index.html'), 'utf8'), /data-kbx-unavailable="true"/);
  assert.match(fs.readFileSync(path.join(output, 'field-guide', 'index.html'), 'utf8'), /data-kbx-unavailable="true"/);

  const fallback = fs.readFileSync(path.join(output, '404.html'), 'utf8');
  assert.match(fallback, /atlas\|brief\|field-guide/);
  assert.match(fallback, /fetch\('/);
  assert.match(fallback, /<base href=/);

  execFileSync(process.execPath, [
    path.resolve('.github/scripts/verify-showcase.cjs'),
    '--root',
    output
  ], { cwd: process.cwd(), stdio: 'pipe' });

  fs.rmSync(temp, { recursive: true, force: true });
});

test('the pin resolver rejects moving branch names', () => {
  const env = {
    ...process.env,
    ATLAS_TEMPLATE_REF_INPUT: '',
    BRIEF_TEMPLATE_REF_INPUT: 'main',
    FIELD_GUIDE_TEMPLATE_REF_INPUT: ''
  };

  assert.throws(() => execFileSync(process.execPath, [
    path.resolve('.github/scripts/resolve-showcase-pins.cjs')
  ], { cwd: process.cwd(), env, stdio: 'pipe' }), /moving or not immutable/);
});
