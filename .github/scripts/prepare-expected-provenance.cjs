'use strict';

const fs = require('fs');
const path = require('path');

const [stagingDir, hostCommit, outputPath] = process.argv.slice(2);
if (!stagingDir || !hostCommit || !outputPath) {
  console.error('Usage: node prepare-expected-provenance.cjs <staging-dir> <host-commit> <output-path>');
  process.exit(2);
}
if (!/^[0-9a-f]{40}$/i.test(hostCommit)) {
  throw new Error('Host commit is not a 40-character immutable SHA');
}

const config = JSON.parse(fs.readFileSync(path.resolve('showcase-config.json'), 'utf8'));
const expected = { hostCommit: hostCommit.toLowerCase(), endpoints: {} };

for (const endpoint of config.endpoints) {
  const provenancePath = path.join(stagingDir, endpoint.slug, 'deployment.json');
  if (!fs.existsSync(provenancePath)) {
    throw new Error(`Missing deployment provenance for ${endpoint.slug}`);
  }
  const provenance = JSON.parse(fs.readFileSync(provenancePath, 'utf8'));
  if (provenance.endpoint !== endpoint.id) {
    throw new Error(`Wrong endpoint provenance for ${endpoint.slug}`);
  }
  if (!/^[0-9a-f]{40}$/i.test(provenance.templateCommit || '')) {
    throw new Error(`No immutable template commit for ${endpoint.slug}`);
  }
  if (!/^[0-9a-f]{64}$/i.test(provenance.indexSha256 || '')) {
    throw new Error(`No index SHA for ${endpoint.slug}`);
  }
  if (!/^[0-9a-f]{40}$/i.test(provenance.templateRef || '') &&
      !/^v\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(provenance.templateRef || '')) {
    throw new Error(`No immutable template ref for ${endpoint.slug}`);
  }
  if (provenance.hostCommit !== expected.hostCommit) {
    throw new Error(`Host commit mismatch for ${endpoint.slug}`);
  }
  expected.endpoints[endpoint.id] = {
    templateRef: provenance.templateRef,
    templateCommit: provenance.templateCommit.toLowerCase(),
    hostCommit: provenance.hostCommit.toLowerCase(),
    indexSha256: provenance.indexSha256
  };
}

fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, `${JSON.stringify(expected, null, 2)}\n`);
