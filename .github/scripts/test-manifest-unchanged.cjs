'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const script = path.resolve(__dirname, 'check-manifest-unchanged.cjs');

function fixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kbx-manifest-'));
  const manifest = path.join(dir, 'repo-manifest.json');
  const record = path.join(dir, 'manifest.sha256');
  fs.writeFileSync(manifest, '{"readme":"# host"}');
  return { manifest, record };
}

function run(...args) {
  return spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
}

test('a build that leaves the host manifest alone passes', () => {
  const { manifest, record } = fixture();
  assert.equal(run('record', manifest, record).status, 0);
  const result = run('verify', manifest, record, 'atlas');
  assert.equal(result.status, 0);
  assert.match(result.stdout, /atlas: host manifest unchanged/);
});

test('a build that replaces the host manifest fails and names the endpoint', () => {
  const { manifest, record } = fixture();
  assert.equal(run('record', manifest, record).status, 0);
  fs.writeFileSync(manifest, '{"readme":"# another repository"}');
  const result = run('verify', manifest, record, 'atlas');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /::error::atlas: the host manifest was replaced during the build/);
});

test('a build that removes the host manifest fails', () => {
  const { manifest, record } = fixture();
  assert.equal(run('record', manifest, record).status, 0);
  fs.rmSync(manifest);
  const result = run('verify', manifest, record, 'brief');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /brief: the host manifest .* was removed/);
});

test('verifying without a record fails', () => {
  const { manifest, record } = fixture();
  assert.equal(run('verify', manifest, record, 'atlas').status, 1);
});

test('both showcase workflows record the manifest before the build and verify it after', () => {
  for (const name of ['showcase.yml', 'showcase-build-check.yml']) {
    const text = fs.readFileSync(path.resolve(__dirname, '..', 'workflows', name), 'utf8');
    const generate = text.indexOf('- name: Generate manifest');
    const recordStep = text.indexOf('check-manifest-unchanged.cjs record');
    const build = text.indexOf('- name: Build');
    const verifyStep = text.indexOf('check-manifest-unchanged.cjs verify');
    assert.ok(generate > 0 && generate < recordStep, `${name}: record follows Generate manifest`);
    assert.ok(recordStep < build, `${name}: record precedes Build`);
    assert.ok(build < verifyStep, `${name}: verify follows Build`);
  }
});
