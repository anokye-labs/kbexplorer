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
  const destination = path.join(outputDir, endpoint.slug);

  if (!fs.existsSync(source)) {
    fs.mkdirSync(destination, { recursive: true });
    const unavailable = `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
  <body data-kbx-unavailable="true">
    <main><h1>${endpoint.name} is not published yet</h1><p>No immutable showcase release is available for this endpoint.</p><p><a href="/kbexplorer/">Return to the KBX showcase</a></p></main>
  </body>
</html>
`;
    fs.writeFileSync(path.join(destination, 'index.html'), unavailable);
    fs.writeFileSync(path.join(destination, '404.html'), unavailable);
    continue;
  }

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

  return `        <li><a href="/kbexplorer/${endpoint.slug}/">${endpoint.name}</a><small>${detail}</small></li>`;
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
const rootFallback = `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
  <body>
    <script>
      (() => {
        const match = window.location.pathname.match(/^\\/kbexplorer\\/(atlas|brief|field-guide)(?:\\/|$)/);
        if (!match) {
          window.location.replace('/kbexplorer/');
          return;
        }
        const endpoint = match[1];
        fetch('/kbexplorer/' + endpoint + '/index.html')
          .then((response) => {
            if (!response.ok) throw new Error('Endpoint unavailable');
            return response.text();
          })
          .then((html) => {
            html = html.replace('<head>', '<head><base href="/kbexplorer/' + endpoint + '/">');
            document.open();
            document.write(html);
            document.close();
          })
          .catch(() => window.location.replace('/kbexplorer/' + endpoint + '/'));
      })();
    </script>
  </body>
</html>
`;
fs.writeFileSync(path.join(outputDir, '404.html'), rootFallback);
console.log(`Assembled ${config.endpoints.length} showcase endpoints`);
