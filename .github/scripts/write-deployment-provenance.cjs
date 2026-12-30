'use strict';

const fs = require('fs');
const path = require('path');

const [distDir, endpoint, templateRepository, templateRef, templateCommit, hostCommit] = process.argv.slice(2);
if (!distDir || !endpoint || !templateRepository || !templateRef || !templateCommit || !hostCommit) {
  console.error('Usage: node write-deployment-provenance.cjs <dist> <endpoint> <repository> <ref> <commit> <hostCommit>');
  process.exit(2);
}

const provenance = {
  endpoint,
  templateRepository,
  templateRef,
  templateCommit,
  hostCommit
};

fs.writeFileSync(path.join(distDir, 'deployment.json'), `${JSON.stringify(provenance, null, 2)}\n`);
