'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const crypto = require('crypto');
const { verifyLiveShowcase } = require('./verify-live-showcase.cjs');

test('assemblies preserve the Atlas pin and safely represent unavailable endpoints', () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'kbx-showcase-'));
  const staging = path.join(temp, 'staging');
  const output = path.join(temp, 'published');
  fs.mkdirSync(path.join(staging, 'atlas'), { recursive: true });
  fs.writeFileSync(path.join(staging, 'atlas', 'index.html'), '<!doctype html><html><head></head><body>Atlas</body></html>');
  fs.writeFileSync(path.join(staging, 'atlas', '404.html'), '<!doctype html><html><body>Atlas fallback</body></html>');

  execFileSync(process.execPath, [
    path.resolve('.github/scripts/assemble-showcase.cjs'),
    staging,
    output
  ], { cwd: process.cwd(), stdio: 'pipe' });

  assert.match(fs.readFileSync(path.join(output, 'index.html'), 'utf8'), /href="\/kbexplorer\/atlas\/"/);
  assert.match(fs.readFileSync(path.join(output, 'index.html'), 'utf8'), /href="\/kbexplorer\/brief\/"/);
  assert.match(fs.readFileSync(path.join(output, 'brief', 'index.html'), 'utf8'), /data-kbx-unavailable="true"/);
  assert.match(fs.readFileSync(path.join(output, 'field-guide', 'index.html'), 'utf8'), /data-kbx-unavailable="true"/);

  const fallback = fs.readFileSync(path.join(output, '404.html'), 'utf8');
  assert.match(fallback, /atlas\|brief\|field-guide/);
  assert.match(fallback, /fetch\('/);
  assert.match(fallback, /<base href=/);

  execFileSync(process.execPath, [
    path.resolve('.github/scripts/verify-showcase.cjs'),
    '--root',
    output
  ], { cwd: process.cwd(), stdio: 'pipe' });

  fs.rmSync(temp, { recursive: true, force: true });
});

test('the pin resolver rejects moving branch names', () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'kbx-moving-ref-'));
  fs.writeFileSync(path.join(temp, 'showcase-config.json'), JSON.stringify({
    templateRepository: 'anokye-labs/kbexplorer-template',
    endpoints: [
      { id: 'atlas', slug: 'atlas', name: 'Repository Atlas', templateRef: null },
      { id: 'brief', slug: 'brief', name: 'Execution Briefing', templateRef: null },
      { id: 'field-guide', slug: 'field-guide', name: 'Guided Field Guide', templateRef: null }
    ]
  }));
  const env = {
    ...process.env,
    ATLAS_TEMPLATE_REF_INPUT: 'main',
    BRIEF_TEMPLATE_REF_INPUT: '',
    FIELD_GUIDE_TEMPLATE_REF_INPUT: ''
  };

  assert.throws(() => execFileSync(process.execPath, [
    path.resolve('.github/scripts/resolve-showcase-pins.cjs')
  ], { cwd: temp, env, stdio: 'pipe' }), /moving or not immutable/);
  fs.rmSync(temp, { recursive: true, force: true });
});

test('push and schedule incomplete pins preserve the existing deployment', () => {
  for (const eventName of ['push', 'schedule']) {
    const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'kbx-pins-'));
    fs.writeFileSync(path.join(temp, 'showcase-config.json'), JSON.stringify({
      templateRepository: 'anokye-labs/kbexplorer-template',
      endpoints: [
        { id: 'atlas', slug: 'atlas', name: 'Repository Atlas', templateRef: null },
        { id: 'brief', slug: 'brief', name: 'Execution Briefing', templateRef: null },
        { id: 'field-guide', slug: 'field-guide', name: 'Guided Field Guide', templateRef: null }
      ]
    }));
    const outputFile = path.join(temp, 'output.txt');
    const env = {
      ...process.env,
      GITHUB_EVENT_NAME: eventName,
      GITHUB_OUTPUT: outputFile,
      ATLAS_TEMPLATE_REF_INPUT: '',
      BRIEF_TEMPLATE_REF_INPUT: '',
      FIELD_GUIDE_TEMPLATE_REF_INPUT: ''
    };

    const stdout = execFileSync(process.execPath, [
      path.resolve('.github/scripts/resolve-showcase-pins.cjs')
    ], { cwd: temp, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    assert.match(stdout, /"brief": null/);
    assert.match(fs.readFileSync(outputFile, 'utf8'), /deployment-ready=false/);
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

test('workflow_dispatch with incomplete pins is rejected', () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'kbx-dispatch-'));
  fs.writeFileSync(path.join(temp, 'showcase-config.json'), JSON.stringify({
    templateRepository: 'anokye-labs/kbexplorer-template',
    endpoints: [
      { id: 'atlas', slug: 'atlas', name: 'Repository Atlas', templateRef: null },
      { id: 'brief', slug: 'brief', name: 'Execution Briefing', templateRef: null },
      { id: 'field-guide', slug: 'field-guide', name: 'Guided Field Guide', templateRef: null }
    ]
  }));
  const env = {
    ...process.env,
    GITHUB_EVENT_NAME: 'workflow_dispatch',
    ATLAS_TEMPLATE_REF_INPUT: '',
    BRIEF_TEMPLATE_REF_INPUT: '',
    FIELD_GUIDE_TEMPLATE_REF_INPUT: ''
  };

  assert.throws(() => execFileSync(process.execPath, [
    path.resolve('.github/scripts/resolve-showcase-pins.cjs')
  ], { cwd: temp, env, stdio: 'pipe' }), /missing immutable refs/);
  fs.rmSync(temp, { recursive: true, force: true });
});

test('deployment never proceeds after missing endpoint artifacts', () => {
  const workflow = fs.readFileSync('.github/workflows/showcase.yml', 'utf8');
  assert.doesNotMatch(workflow, /continue-on-error\s*:\s*true/);
  assert.match(workflow, /needs\.validate-pins\.outputs\.deployment-ready == 'true'/);
  assert.match(workflow, /test -f "staging\/\$route\/index\.html"/);
  assert.match(workflow, /test -f "staging\/\$route\/404\.html"/);
});

test('PR workflow exposes an exact aggregate showcase-build check', () => {
  const workflow = fs.readFileSync('.github/workflows/showcase-build-check.yml', 'utf8').replace(/\r\n/g, '\n');
  assert.match(workflow, /\n  showcase-build:\n    name: showcase-build\n/);
  assert.match(workflow, /needs: \[showcase-build-matrix, assembly-check\]/);
  assert.match(workflow, /if: always\(\)/);
  assert.match(workflow, /MATRIX_RESULT: \$\{\{ needs\.showcase-build-matrix\.result \}\}/);
  assert.match(workflow, /ASSEMBLY_RESULT: \$\{\{ needs\.assembly-check\.result \}\}/);
  assert.match(workflow, /exit 1/);
});

test('each endpoint maps to its own upstream workspace and dist', () => {
  const config = JSON.parse(fs.readFileSync('showcase-config.json', 'utf8'));
  const expected = {
    atlas: ['@anokye-labs/kbexplorer-template-atlas', 'packages/template-atlas'],
    brief: ['@anokye-labs/kbexplorer-template-brief', 'packages/template-brief'],
    'field-guide': ['@anokye-labs/kbexplorer-template-field-guide', 'packages/template-field-guide']
  };

  for (const endpoint of config.endpoints) {
    assert.deepEqual(
      [endpoint.workspace, endpoint.packageDir],
      expected[endpoint.id]
    );
  }

  for (const file of [
    '.github/workflows/showcase.yml',
    '.github/workflows/showcase-build-check.yml'
  ]) {
    const workflow = fs.readFileSync(file, 'utf8');
    assert.match(workflow, /npm run build --workspace "\$\{\{ matrix\.workspace \}\}" -- --base "\$VITE_BASE_PATH"/);
    assert.match(workflow, /VITE_BASE_PATH: \$\{\{ matrix\.base-path \}\}/);
    assert.match(workflow, /@anokye-labs\/kbexplorer-template-brief/);
    assert.match(workflow, /@anokye-labs\/kbexplorer-template-field-guide/);
  }
});

test('Atlas placeholder pin is unavailable and cannot enable deployment', () => {
  const config = JSON.parse(fs.readFileSync('showcase-config.json', 'utf8'));
  const atlas = config.endpoints.find((endpoint) => endpoint.id === 'atlas');
  assert.ok(atlas.blockedTemplateRefs.includes('36d04c8b7919d209e7a0c5304f288b2b9f4896db'));
  if (atlas.templateRef) {
    assert.ok(!atlas.blockedTemplateRefs.includes(atlas.templateRef));
  }

  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'kbx-null-atlas-'));
  fs.writeFileSync(path.join(temp, 'showcase-config.json'), JSON.stringify({
    templateRepository: 'anokye-labs/kbexplorer-template',
    endpoints: [
      { id: 'atlas', slug: 'atlas', name: 'Repository Atlas', templateRef: null, blockedTemplateRefs: atlas.blockedTemplateRefs },
      { id: 'brief', slug: 'brief', name: 'Execution Briefing', templateRef: null },
      { id: 'field-guide', slug: 'field-guide', name: 'Guided Field Guide', templateRef: null }
    ]
  }));

  const env = {
    ...process.env,
    GITHUB_EVENT_NAME: 'push',
    GITHUB_OUTPUT: path.join(temp, 'output.txt'),
    ATLAS_TEMPLATE_REF_INPUT: '',
    BRIEF_TEMPLATE_REF_INPUT: '',
    FIELD_GUIDE_TEMPLATE_REF_INPUT: ''
  };

  const stdout = execFileSync(process.execPath, [
    path.resolve('.github/scripts/resolve-showcase-pins.cjs')
  ], { cwd: temp, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  assert.match(stdout, /"atlas": null/);
  assert.match(fs.readFileSync(env.GITHUB_OUTPUT, 'utf8'), /deployment-ready=false/);
  fs.rmSync(temp, { recursive: true, force: true });
});

test('the resolver rejects the known Atlas placeholder directly', () => {
  const env = {
    ...process.env,
    GITHUB_EVENT_NAME: 'workflow_dispatch',
    ATLAS_TEMPLATE_REF_INPUT: '36d04c8b7919d209e7a0c5304f288b2b9f4896db',
    BRIEF_TEMPLATE_REF_INPUT: '',
    FIELD_GUIDE_TEMPLATE_REF_INPUT: ''
  };

  assert.throws(() => execFileSync(process.execPath, [
    path.resolve('.github/scripts/resolve-showcase-pins.cjs')
  ], { cwd: process.cwd(), env, stdio: 'pipe' }), /known placeholder\/scaffold/);
});

test('deployment provenance script executes from the host workspace', () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'kbx-provenance-'));
  const dist = path.join(temp, 'packages', 'template-brief', 'dist');
  fs.mkdirSync(dist, { recursive: true });
  fs.writeFileSync(path.join(dist, 'index.html'), '<html><body>Brief</body></html>');

  execFileSync(process.execPath, [
    path.resolve('.github/scripts/write-deployment-provenance.cjs'),
    dist,
    'brief',
    'anokye-labs/kbexplorer-template',
    'v9.9.9',
    '0123456789abcdef0123456789abcdef01234567',
    'fedcba9876543210fedcba9876543210fedcba98'
  ], { cwd: process.cwd(), stdio: 'pipe' });

  const provenance = JSON.parse(fs.readFileSync(path.join(dist, 'deployment.json'), 'utf8'));
  assert.equal(provenance.endpoint, 'brief');
  assert.equal(provenance.templateRef, 'v9.9.9');
  assert.equal(provenance.templateCommit, '0123456789abcdef0123456789abcdef01234567');
  assert.equal(provenance.hostCommit, 'fedcba9876543210fedcba9876543210fedcba98');
  assert.match(provenance.indexSha256, /^[0-9a-f]{64}$/);

  fs.rmSync(temp, { recursive: true, force: true });

  const workflow = fs.readFileSync('.github/workflows/showcase.yml', 'utf8').replace(/\r\n/g, '\n');
  assert.match(workflow, /working-directory: host\n        shell: bash/);
  assert.match(workflow, /write-deployment-provenance\.cjs/);
  assert.match(workflow, /PACKAGE_DIR: \$\{\{ matrix\.package-dir \}\}/);
  assert.match(workflow, /"\.kbx\/\$PACKAGE_DIR\/dist"/);

  const prWorkflow = fs.readFileSync('.github/workflows/showcase-build-check.yml', 'utf8').replace(/\r\n/g, '\n');
  assert.match(prWorkflow, /- name: Execute deployment provenance serializer/);
  assert.match(prWorkflow, /node \.github\/scripts\/write-deployment-provenance\.cjs/);
  assert.match(prWorkflow, /Brief fixture/);
});

test('expected provenance is prepared from each deployed artifact', () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'kbx-expected-'));
  const staging = path.join(temp, 'staging');
  const hostCommit = 'fedcba9876543210fedcba9876543210fedcba98';
  const templateCommit = '0123456789abcdef0123456789abcdef01234567';

  for (const slug of ['atlas', 'brief', 'field-guide']) {
    const dir = path.join(staging, slug);
    fs.mkdirSync(dir, { recursive: true });
    const indexSha = crypto.createHash('sha256').update(`<html>${slug}</html>`).digest('hex');
    fs.writeFileSync(path.join(dir, 'deployment.json'), JSON.stringify({
      endpoint: slug,
      templateRepository: 'anokye-labs/kbexplorer-template',
      templateRef: templateCommit,
      templateCommit,
      hostCommit,
      indexSha256: indexSha
    }));
  }

  const output = path.join(temp, 'expected.json');
  execFileSync(process.execPath, [
    path.resolve('.github/scripts/prepare-expected-provenance.cjs'),
    staging,
    hostCommit,
    output
  ], { cwd: process.cwd(), stdio: 'pipe' });

  const expected = JSON.parse(fs.readFileSync(output, 'utf8'));
  assert.equal(expected.hostCommit, hostCommit);
  assert.equal(expected.endpoints.atlas.templateCommit, templateCommit);
  assert.equal(expected.endpoints.brief.templateCommit, templateCommit);
  assert.equal(expected.endpoints['field-guide'].templateCommit, templateCommit);
  fs.rmSync(temp, { recursive: true, force: true });
});

test('deployment workflow prepares and verifies expected provenance', () => {
  const workflow = fs.readFileSync('.github/workflows/showcase.yml', 'utf8').replace(/\r\n/g, '\n');
  assert.match(workflow, /prepare-expected-provenance\.cjs staging "\$HOST_COMMIT" \.expected-provenance\.json/);
  assert.match(workflow, /--expected-provenance \.expected-provenance\.json/);
  assert.match(workflow, /--expected-host-commit "\$HOST_COMMIT"/);
});

test('workflows build Field Guide against the template repository', () => {
  for (const file of [
    '.github/workflows/showcase.yml',
    '.github/workflows/showcase-build-check.yml'
  ]) {
    const workflow = fs.readFileSync(file, 'utf8');
    assert.match(workflow, /VITE_KB_HOST_ROOT: \$\{\{ github\.workspace \}\}\/host/);
    assert.match(workflow, /VITE_KB_OWNER: anokye-labs/);
    assert.match(workflow, /VITE_KB_REPO: \$\{\{ matrix\.kb-repo \}\}/);
    assert.match(workflow, /- id: field-guide\n(?: {12}.*\n)*? {12}kb-repo: kbexplorer-template\n/);
    assert.match(workflow, /VITE_KB_BRANCH: main/);
  }
});

test('workflows label Atlas items with this repository, not the template', () => {
  for (const file of [
    '.github/workflows/showcase.yml',
    '.github/workflows/showcase-build-check.yml'
  ]) {
    const workflow = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
    assert.match(workflow, /- id: atlas\n(?: {12}.*\n)*? {12}kb-repo: kbexplorer\n/, `${file}: Atlas builds with kb-repo kbexplorer`);
    assert.doesNotMatch(workflow, /VITE_KB_REPO: kbexplorer-template/, `${file}: no endpoint-wide template repository`);
  }
});

test('changing one endpoint pin leaves the other resolved pins unchanged', () => {
  const atlas = '318653688935b2701d6e24c7482c80abfb0d0536';
  const brief = 'c6e748635343efcd949a2884ec994a3ed0d380a5';
  const fieldGuide = 'c1407814488767b0ee87c4b84c20fdd7ce7a30d9';

  function resolveConfig(briefOverride) {
    const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'kbx-rollback-'));
    fs.writeFileSync(path.join(temp, 'showcase-config.json'), JSON.stringify({
      templateRepository: 'anokye-labs/kbexplorer-template',
      endpoints: [
        { id: 'atlas', slug: 'atlas', name: 'Repository Atlas', templateRef: atlas },
        { id: 'brief', slug: 'brief', name: 'Execution Briefing', templateRef: brief },
        { id: 'field-guide', slug: 'field-guide', name: 'Guided Field Guide', templateRef: fieldGuide }
      ]
    }));
    const outputFile = path.join(temp, 'output.txt');
    const env = {
      ...process.env,
      GH_TOKEN: process.env.GH_TOKEN || execFileSync('gh', ['auth', 'token'], { encoding: 'utf8' }).trim(),
      GITHUB_EVENT_NAME: 'workflow_dispatch',
      GITHUB_OUTPUT: outputFile,
      ATLAS_TEMPLATE_REF_INPUT: '',
      BRIEF_TEMPLATE_REF_INPUT: briefOverride,
      FIELD_GUIDE_TEMPLATE_REF_INPUT: ''
    };
    execFileSync(process.execPath, [
      path.resolve('.github/scripts/resolve-showcase-pins.cjs')
    ], { cwd: temp, env, stdio: 'pipe' });
    const values = Object.fromEntries(fs.readFileSync(outputFile, 'utf8').trim().split('\n').map(line => line.split('=', 2)));
    fs.rmSync(temp, { recursive: true, force: true });
    return values;
  }

  const before = resolveConfig('');
  const after = resolveConfig(fieldGuide);
  assert.equal(before['atlas-ref'], atlas);
  assert.equal(after['atlas-ref'], atlas);
  assert.equal(before['field-guide-ref'], fieldGuide);
  assert.equal(after['field-guide-ref'], fieldGuide);
  assert.equal(before['brief-ref'], brief);
  assert.equal(after['brief-ref'], fieldGuide);
});
test('live verifier checks roots, deep links, and deployment provenance', async () => {
  const config = JSON.parse(fs.readFileSync('showcase-config.json', 'utf8'));
  const requested = [];
  const mockFetch = async (url) => {
    requested.push(url);
    if (url.includes('__deployment_deep_link_probe__')) {
      const slug = url.includes('/atlas/') ? 'atlas' : url.includes('/brief/') ? 'brief' : 'field-guide';
      return {
        ok: false,
        status: 404,
        text: async () => `<script>const match=window.location.pathname.match(/^\\/kbexplorer\\/(atlas|brief|field-guide)(?:\\/|$)/);const endpoint=match[1];fetch('/kbexplorer/' + endpoint + '/index.html')</script>`
      };
    }
    if (url.endsWith('/deployment.json')) {
      const slug = url.includes('/atlas/') ? 'atlas' : url.includes('/brief/') ? 'brief' : 'field-guide';
      return {
        ok: true,
        status: 200,
        json: async () => ({
          endpoint: slug,
          templateRepository: 'anokye-labs/kbexplorer-template',
          templateRef: 'v9.9.9',
          templateCommit: '0123456789abcdef0123456789abcdef01234567',
          hostCommit: 'fedcba9876543210fedcba9876543210fedcba98',
          indexSha256: crypto.createHash('sha256').update(`<html>${slug}</html>`).digest('hex')
        })
      };
    }
    const slug = url.includes('/atlas/') ? 'atlas' : url.includes('/brief/') ? 'brief' : 'field-guide';
    return { ok: true, status: 200, url, text: async () => `<html>${slug}</html>` };
  };

  await verifyLiveShowcase('https://example.test/kbexplorer/', config, mockFetch);
  assert.ok(requested.includes('https://example.test/kbexplorer/'));
  for (const endpoint of config.endpoints) {
    assert.ok(requested.includes(`https://example.test/kbexplorer/${endpoint.slug}/`));
    assert.ok(requested.includes(`https://example.test/kbexplorer/${endpoint.slug}/__deployment_deep_link_probe__`));
  }
});
test('live verifier rejects wrong deep-link shells and provenance', async () => {
  const config = JSON.parse(fs.readFileSync('showcase-config.json', 'utf8'));
  const wrongShellFetch = async (url) => {
    if (url.includes('__deployment_deep_link_probe__')) {
      return { ok: false, status: 404, text: async () => '<html><body>wrong shell</body></html>' };
    }
    if (url.endsWith('/deployment.json')) {
      const slug = url.includes('/atlas/') ? 'atlas' : url.includes('/brief/') ? 'brief' : 'field-guide';
      const indexText = `<html>${slug}</html>`;
      return {
        ok: true,
        status: 200,
        json: async () => ({
          endpoint: slug,
          templateRepository: 'anokye-labs/kbexplorer-template',
          templateRef: '0123456789abcdef0123456789abcdef01234567',
          templateCommit: '0123456789abcdef0123456789abcdef01234567',
          hostCommit: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
          indexSha256: crypto.createHash('sha256').update(indexText).digest('hex')
        })
      };
    }
    const slug = url.includes('/atlas/') ? 'atlas' : url.includes('/brief/') ? 'brief' : 'field-guide';
    return { ok: true, status: 200, url, text: async () => `<html>${slug}</html>` };
  };

  await assert.rejects(
    verifyLiveShowcase(
      'https://example.test/kbexplorer/',
      { ...config, endpoints: [config.endpoints[0]] },
      wrongShellFetch
    ),
    /endpoint-aware 404 shell/
  );

  const provenanceFetch = async (url) => {
    if (url.includes('__deployment_deep_link_probe__')) {
      return { ok: false, status: 404, text: async () => '<script>const match=window.location.pathname.match(/^\\/kbexplorer\\/(atlas|brief|field-guide)(?:\\/|$)/);const endpoint=match[1];fetch(\'/kbexplorer/\' + endpoint + \'/index.html\')</script>' };
    }
    if (url.endsWith('/deployment.json')) {
      const indexText = '<html>atlas</html>';
      return {
        ok: true,
        status: 200,
        json: async () => ({
          endpoint: 'atlas',
          templateRepository: 'anokye-labs/kbexplorer-template',
          templateRef: '0123456789abcdef0123456789abcdef01234567',
          templateCommit: '0123456789abcdef0123456789abcdef01234567',
          hostCommit: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
          indexSha256: crypto.createHash('sha256').update(indexText).digest('hex')
        })
      };
    }
    return { ok: true, status: 200, url, text: async () => '<html>atlas</html>' };
  };
  const mismatchIndexSha = crypto.createHash('sha256').update('<html>atlas</html>').digest('hex');
  const expected = {
    hostCommit: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
    endpoints: {
      atlas: {
        templateRef: '0123456789abcdef0123456789abcdef01234567',
        templateCommit: '0123456789abcdef0123456789abcdef01234567',
        hostCommit: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
        indexSha256: mismatchIndexSha
      }
    }
  };

  await assert.rejects(
    verifyLiveShowcase(
      'https://example.test/kbexplorer/',
      { ...config, endpoints: [config.endpoints[0]] },
      provenanceFetch,
      expected,
      'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb'
    ),
    /host commit mismatch|provenance mismatch/
  );
});
