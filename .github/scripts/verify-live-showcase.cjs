'use strict';

const { readFileSync } = require('fs');
const crypto = require('crypto');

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
    const indexResponse = await fetchStatus(indexUrl);
    if (indexResponse.url && indexResponse.url !== indexUrl) {
      throw new Error(`${endpoint.slug} index redirected away from ${indexUrl}`);
    }
    const indexText = await indexResponse.text();
    const indexSha256 = crypto.createHash('sha256').update(indexText).digest('hex');
    const deepLinkUrl = `${root}${endpoint.slug}/__deployment_deep_link_probe__`;
    const deepLinkResponse = await fetchImpl(deepLinkUrl, { redirect: 'follow' });
    if (!deepLinkResponse.ok) {
      if (deepLinkResponse.status !== 404) {
        throw new Error(`${deepLinkUrl} returned HTTP ${deepLinkResponse.status}`);
      }
      const shell = await deepLinkResponse.text();
      if (!/endpoint\s*=\s*match\[1\]/.test(shell) ||
          !/fetch\(['"]\/kbexplorer\/['"]\s*\+\s*endpoint\s*\+\s*['"]\/index\.html['"]\)/.test(shell) ||
          !shell.includes('(atlas|brief|field-guide)')) {
        throw new Error(`${endpoint.slug} deep link did not return the endpoint-aware 404 shell`);
      }
    } else {
      if (deepLinkResponse.url && deepLinkResponse.url !== deepLinkUrl) {
        throw new Error(`${endpoint.slug} deep link redirected away from ${deepLinkUrl}`);
      }
      const deepLinkText = await deepLinkResponse.text();
      if (crypto.createHash('sha256').update(deepLinkText).digest('hex') !== indexSha256) {
        throw new Error(`${endpoint.slug} deep link did not load the matching endpoint HTML`);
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
    if (!/^[0-9a-f]{64}$/i.test(provenance.indexSha256 || '')) {
      throw new Error(`${endpoint.slug} deployment.json has no index SHA`);
    }
    if (provenance.indexSha256 !== indexSha256) {
      throw new Error(`${endpoint.slug} live index HTML differs from provenance`);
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
          provenance.hostCommit !== expected.hostCommit ||
          provenance.indexSha256 !== expected.indexSha256) {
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
