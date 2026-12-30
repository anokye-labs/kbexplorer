'use strict';

const fs = require('fs');
const path = require('path');

const root = process.argv.includes('--root')
  ? process.argv[process.argv.indexOf('--root') + 1]
  : null;

if (!root) {
  console.error('Usage: node verify-showcase.cjs --root <artifact-root>');
  process.exit(2);
}

const requiredRoutes = ['atlas', 'brief', 'field-guide'];
const failures = [];

for (const route of requiredRoutes) {
  const index = path.join(root, route, 'index.html');
  const fallback = path.join(root, route, '404.html');

  if (!fs.existsSync(index)) failures.push(`Missing ${route}/index.html`);
  if (!fs.existsSync(fallback)) failures.push(`Missing ${route}/404.html`);
}

const index = path.join(root, 'index.html');
if (!fs.existsSync(index)) failures.push('Missing landing index.html');

const rootFallback = path.join(root, '404.html');
if (!fs.existsSync(rootFallback)) {
  failures.push('Missing root 404.html');
} else {
  const fallbackText = fs.readFileSync(rootFallback, 'utf8');
  if (!fallbackText.includes('atlas|brief|field-guide')) {
    failures.push('Root 404.html does not preserve endpoint routing');
  }
  if (!fallbackText.includes('/kbexplorer/')) {
    failures.push('Root 404.html does not use project-rooted routes');
  }
}

if (failures.length) {
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log(`Verified showcase routes: ${requiredRoutes.join(', ')}`);
