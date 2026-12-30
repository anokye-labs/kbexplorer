'use strict';

const { readFileSync } = require('fs');

function argValue(name) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : null;
}

async function verifyLiveShowcase(baseUrl, config, fetchImpl = fetch, expectedProvenance = null, expectedHostCommit = null) {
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
    const deepLinkUrl = `${root}${endpoint.slug}/__deployment_deep_link_probe__`;
    const deepLinkResponse = await fetchImpl(deepLinkUrl, { redirect: 'follow' });
    if (!deepLinkResponse.ok) {
      if (deepLinkResponse.status !== 404) {
        throw new Error(`${deepLinkUrl} returned HTTP ${deepLinkResponse.status}`);
      }
      const shell = await deepLinkResponse.text();
      if (!shell.includes(endpoint.slug) ||
          !shell.includes('fetch') ||
          !shell.includes('/kbexplorer/')) {
        throw new Error(`${endpoint.slug} deep link did not return the endpoint-aware 404 shell`);
      }
    }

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
    if (expectedHostCommit &&
        provenance.hostCommit !== expectedHostCommit) {
      throw new Error(`${endpoint.slug} host commit mismatch`);
    }
    if (expectedProvenance) {
      const expected = expectedProvenance.endpoints[endpoint.id];
      if (!expected) {
        throw new Error(`${endpoint.slug} has no expected provenance`);
      }
      if (provenance.templateRef !== expected.templateRef ||
          provenance.templateCommit !== expected.templateCommit ||
          provenance.hostCommit !== expected.hostCommit) {
        throw new Error(`${endpoint.slug} provenance mismatch`);
      }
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
  const expectedPath = argValue('--expected-provenance');
  const expectedProvenance = expectedPath
    ? JSON.parse(readFileSync(expectedPath, 'utf8'))
    : null;
  const expectedHostCommit = argValue('--expected-host-commit');
  (async () => {
    await verifyLiveShowcase(baseUrl, config, fetch, expectedProvenance, expectedHostCommit);
  })().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}

module.exports = { verifyLiveShowcase };
