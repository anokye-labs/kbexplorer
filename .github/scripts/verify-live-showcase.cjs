'use strict';

const { readFileSync } = require('fs');

function argValue(name) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : null;
}

async function verifyLiveShowcase(baseUrl, config, fetchImpl = fetch) {
  const root = baseUrl.replace(/\/$/, '') + '/';
  async function fetchStatus(url) {
    const response = await fetchImpl(url, { redirect: 'follow' });
    if (!response.ok) {
      throw new Error(`${url} returned HTTP ${response.status}`);
    }
    return response;
  }

  await fetchStatus(root);

  for (const endpoint of config.endpoints) {
    const indexUrl = `${root}${endpoint.slug}/`;
    await fetchStatus(indexUrl);
    await fetchStatus(`${root}${endpoint.slug}/__deployment_deep_link_probe__`);

    const response = await fetchStatus(`${indexUrl}deployment.json`);
    const provenance = await response.json();
    if (!/^[0-9a-f]{40}$/i.test(provenance.templateCommit || '')) {
      throw new Error(`${endpoint.slug} deployment.json has no immutable template commit`);
    }
    if (provenance.templateRepository !== config.templateRepository) {
      throw new Error(`${endpoint.slug} deployment.json has the wrong template repository`);
    }
    if (provenance.endpoint !== endpoint.id) {
      throw new Error(`${endpoint.slug} deployment.json has endpoint ${provenance.endpoint}`);
    }
  }

  console.log(`Verified live KBX showcase endpoints under ${root}`);
}

if (require.main === module) {
  const baseUrl = argValue('--base-url');
  if (!baseUrl) {
    console.error('Usage: node verify-live-showcase.cjs --base-url <https://.../kbexplorer/>');
    process.exit(2);
  }
  const configPath = argValue('--config') || 'showcase-config.json';
  const config = JSON.parse(readFileSync(configPath, 'utf8'));
  (async () => {
    await verifyLiveShowcase(baseUrl, config);
  })().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}

module.exports = { verifyLiveShowcase };
