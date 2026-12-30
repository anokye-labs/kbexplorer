'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const configPath = path.resolve('showcase-config.json');
const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
const inputs = {
  atlas: process.env.ATLAS_TEMPLATE_REF_INPUT || '',
  brief: process.env.BRIEF_TEMPLATE_REF_INPUT || '',
  'field-guide': process.env.FIELD_GUIDE_TEMPLATE_REF_INPUT || ''
};

function ghApiJson(args) {
  try {
    const output = execFileSync('gh', ['api', ...args], {
      encoding: 'utf8',
      env: process.env,
      stdio: ['ignore', 'pipe', 'pipe']
    });
    return JSON.parse(output);
  } catch (error) {
    throw new Error(`GitHub API validation failed: ${error.stderr || error.message}`);
  }
}

function resolveCommit(ref, repository) {
  if (/^[0-9a-f]{40}$/i.test(ref)) {
    const commit = ghApiJson([`repos/${repository}/commits/${ref}`]);
    if (!commit.sha) throw new Error(`Commit ${ref} was not found in ${repository}`);
    return commit.sha.toLowerCase();
  }

  if (/^v\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(ref)) {
    const release = ghApiJson([`repos/${repository}/releases/tags/${encodeURIComponent(ref)}`]);
    if (release.tag_name !== ref) throw new Error(`Release tag ${ref} is not published`);

    const remote = `https://github.com/${repository}.git`;
    const output = execFileSync(
      'git',
      ['ls-remote', remote, `refs/tags/${ref}`, `refs/tags/${ref}^{}`],
      { encoding: 'utf8', env: process.env }
    );
    const lines = output.trim().split(/\r?\n/).filter(Boolean);
    const peeled = lines.find((line) => line.endsWith(`refs/tags/${ref}^{} `) || line.includes(`refs/tags/${ref}^{}`));
    const resolved = (peeled || lines[0] || '').split(/\s+/)[0];
    if (!/^[0-9a-f]{40}$/i.test(resolved)) {
      throw new Error(`Tag ${ref} did not resolve to an immutable commit`);
    }
    return resolved.toLowerCase();
  }

  throw new Error(`Ref "${ref}" is moving or not immutable; use a published release tag or 40-character commit SHA`);
}

const resolved = {};
for (const endpoint of config.endpoints) {
  const override = inputs[endpoint.id];
  const selected = override || endpoint.templateRef;
  if (!selected) {
    resolved[endpoint.id] = null;
    continue;
  }
  const blocked = new Set(endpoint.blockedTemplateRefs || []);
  if (blocked.has(selected)) {
    throw new Error(`Deployment blocked: ${endpoint.id} ref ${selected} is a known placeholder/scaffold`);
  }
  const commit = resolveCommit(selected, config.templateRepository);
  if (blocked.has(commit)) {
    throw new Error(`Deployment blocked: ${endpoint.id} resolved to blocked placeholder commit ${commit}`);
  }
  resolved[endpoint.id] = commit;
}

const missing = config.endpoints
  .filter((endpoint) => !resolved[endpoint.id])
  .map((endpoint) => endpoint.slug);
const deploymentReady = missing.length === 0;

if (process.env.GITHUB_EVENT_NAME === 'workflow_dispatch' && !deploymentReady) {
  throw new Error(`Deployment blocked: missing immutable refs for ${missing.join(', ')}`);
}

const githubOutput = process.env.GITHUB_OUTPUT;
if (githubOutput) {
  const lines = [];
  for (const endpoint of config.endpoints) {
    const key = `${endpoint.id}-ref`;
    lines.push(`${key}=${resolved[endpoint.id] || ''}`);
  }
  lines.push(`deployment-ready=${deploymentReady ? 'true' : 'false'}`);
  fs.appendFileSync(githubOutput, `${lines.join('\n')}\n`);
}

process.stdout.write(JSON.stringify(resolved, null, 2));
