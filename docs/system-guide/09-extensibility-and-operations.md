# 9. Extensibility, operations and known gaps

Previous: [8. Template and rendering](08-template-and-rendering.md) · [Guide index](../system-guide.md)

## Extension points

| You want to… | Extend | Notes |
|---|---|---|
| Ingest a new kind of record | a provider module (`config.providers[].module`) | emit nodes; put edges on `node.connections` |
| Read repositories from elsewhere | a `RepoSource` | pass it to `loadKnowledgeBase` |
| Define a node type | `registerType` | layer, cluster, viewer key |
| Show a type in the UI | Template viewer registry | `display: 'entity'` plus `entityType` |
| Add an output format | a representation target | register in the Template |
| Add an agent action | a CLI affordance | declare its action class so consent applies |
| Change search ranking or storage | search `registerProvider`, `createFaissEngine`, `applyGraphRanking` | the HTTP server only selects lexical or cosine |
| Cache provider results | a Core `GraphStore` | versioned `1.0.0` |

## Trust boundaries

- **Provider modules are code.** They are imported (and their top-level code
  runs) before compatibility checks. Only configure modules you trust.
- **Access labels filter graph output, not inputs.** The manifest and SQLite
  cache can contain content that the built graph omits. Do not publish a
  manifest built from restricted sources.
- **Static builds publish the manifest.** A local-mode web build bundles the
  manifest data into the site.
- **Local servers.** The search server has no auth and permissive CORS; the
  canvas server binds loopback; MCP is stdio only and requires consent for
  write and sample actions.
- **Secrets.** `GITHUB_TOKEN`/`GH_TOKEN` and `OPENAI_API_KEY` are read from the
  environment. Do not put them in config files or `VITE_*` variables that ship
  in a client bundle.

## Known gaps

These are verified against the revisions below. They describe current behaviour,
not intent.

| Area | Behaviour |
|---|---|
| Provider edges | `ProviderResult.edges` are discarded by the Engine orchestrator. |
| Access classification | Core treats unrecognized classification strings as excluded; the Engine's graph gate withholds only `restricted`, `confidential`, `unknown` and `private`. A custom value such as `secret` stays in the graph, though search excludes it. |
| Access config | The Engine graph gate is fixed; it does not read `config.access` (redaction boundary, stubs). |
| Cache | Cached provider results are stored before the access gate. |
| Core `Source` | The default load path uses `RepoSource`; external providers do not receive `sources`. |
| Provider views | Core declares the specifier and view-kit defines `ProviderViews`, but neither the Engine plugin loader nor the Template loads them. |
| Target names | Core `canvas` vs Template `copilot`. |
| Lexical search | No `kbx` command builds a lexical index; `kbx search` needs an OpenAI key. |
| Canvas semantic search | The CLI injects `searchServiceUrl`, but the Template's search hook reads only `VITE_SEARCH_SERVICE_URL`; see [canvas boundary](06-search.md#canvas-boundary). |
| Registry | No cycle detection; unknown dependency ids are ignored. |

## Verified revisions

The main guide was checked against these source snapshots, not necessarily
the current default-branch tips.

| Repository | Version | Commit |
|---|---|---|
| kbexplorer-core | 0.6.0 | [`d61cdcf`](https://github.com/anokye-labs/kbexplorer-core/commit/d61cdcf434d74339710acac00296c0933c992388) |
| kbexplorer-engine | 0.1.1 | [`e4f7fff`](https://github.com/anokye-labs/kbexplorer-engine/commit/e4f7fffe71d75d01fe1e9fcdffc714b1defc8534) |
| kbexplorer-cli | 0.2.1 | [`31d85f5`](https://github.com/anokye-labs/kbexplorer-cli/commit/31d85f5c53b513d74c2f4ab236f6e1d920105617) |
| kbexplorer-template | 0.4.2 | [`1cc6fa4`](https://github.com/anokye-labs/kbexplorer-template/commit/1cc6fa4aaf0af2b1f0eaa9c619a0d63c74d98519) |
| kbexplorer-search | 0.1.1 | [`be89ebc`](https://github.com/anokye-labs/kbexplorer-search/commit/be89ebc17196f58a8e6ba4d87c4df877e7ce0265) |
| kbexplorer-provider-rich-markdown | 0.1.3 | [`e0dc773`](https://github.com/anokye-labs/kbexplorer-provider-rich-markdown/commit/e0dc773d09e66699bc47ffa223cba409df100240) |

The commit links are a snapshot. Check each repository's current default branch
before relying on a detail. At the latest check, Template main had advanced to
[`2f472d0`](https://github.com/anokye-labs/kbexplorer-template/commit/2f472d09aa072ec41262b5873b52539ef5aa558a)
(0.4.3, including the separate [canvas foundation](08-template-and-rendering.md#newer-canvas-foundation));
Search main had advanced to
[`413b244`](https://github.com/anokye-labs/kbexplorer-search/commit/413b2444330497e94a33eddc2f95729180adf1a5)
with a development type dependency update. The showcase itself is pinned to
Template `v0.4.2`.

## Related hub documents

- [Architecture overview](../architecture.md)
- [How the showcase graph is built](../graph-build/README.md)
- [Surfaces](../surfaces.md)
- [History](../history.md)
- [Decision records](../decisions/)
