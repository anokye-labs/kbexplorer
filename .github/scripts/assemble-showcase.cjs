'use strict';

const fs = require('fs');
const path = require('path');

const [stagingDir, outputDir] = process.argv.slice(2);
if (!stagingDir || !outputDir) {
  console.error('Usage: node assemble-showcase.cjs <staging-dir> <output-dir>');
  process.exit(2);
}

const config = JSON.parse(fs.readFileSync(path.resolve('showcase-config.json'), 'utf8'));
fs.rmSync(outputDir, { recursive: true, force: true });
fs.mkdirSync(outputDir, { recursive: true });

for (const endpoint of config.endpoints) {
  const source = path.join(stagingDir, endpoint.id);
  if (!fs.existsSync(source)) {
    throw new Error(`Missing built artifact for ${endpoint.id}`);
  }

  const destination = path.join(outputDir, endpoint.slug);
  fs.cpSync(source, destination, { recursive: true });
  const index = path.join(destination, 'index.html');
  if (!fs.existsSync(index)) {
    throw new Error(`Missing index.html in ${endpoint.id} artifact`);
  }
  fs.copyFileSync(index, path.join(destination, '404.html'));
}

const cards = config.endpoints.map((endpoint) => {
  const manifestPath = path.join(outputDir, endpoint.slug, 'deployment.json');
  let deployment = null;
  if (fs.existsSync(manifestPath)) {
    deployment = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  }
  const detail = deployment
    ? `${deployment.templateRef} @ ${deployment.templateCommit}`
    : 'deployed artifact';

  return `        <li><a href="./${endpoint.slug}/">${endpoint.name}</a><small>${detail}</small></li>`;
}).join('\n');

const landing = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>KBX Showcase</title>
  </head>
  <body>
    <main>
      <h1>KBX Showcase</h1>
      <ul>
${cards}
      </ul>
    </main>
  </body>
</html>
`;

fs.writeFileSync(path.join(outputDir, 'index.html'), landing);
fs.writeFileSync(path.join(outputDir, '404.html'), landing);
console.log(`Assembled ${config.endpoints.length} showcase endpoints`);
