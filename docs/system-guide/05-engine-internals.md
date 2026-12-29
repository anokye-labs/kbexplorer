# 5. Engine internals

Previous: [4. Sources and pipeline](04-sources-and-pipeline.md) · [Guide index](../system-guide.md) · Next: [6. Search](06-search.md)

`@anokye-labs/kbexplorer-engine` 0.1.1 (Node ≥ 22.12) assembles the normal
Engine graph. It was extracted from the Template; the Template's
`src/engine/loader.ts` is now a thin re-export.

Dependencies: Core `^0.6.0`, rich-markdown provider `^0.1.3`, `marked`,
`sanitize-html`, `sql.js`, `yaml`.

## Entry points

| Export | Contents |
|---|---|
| `.` | orchestration, graph build, query, providers, plugin loader, parsers, safe Markdown, node types, validation and assessment, catalogue helpers |
| `./sources` | `RepoSource`, `RepoData`, `RepoManifest`, `ManifestSource`, `GitHubApiSource`, `FileSystemSource`, `buildManifest` |
| `./store` | `SQLiteGraphStore`, byte stores, fingerprinting and store-backed orchestration |

These are entry points of one package, built as ESM, CJS and declarations, not
separate packages. Core remains the authority for shared types. The root is
intended for Node and browser-like hosts; filesystem acquisition, plugin loading
and SQLite persistence have additional host requirements.

## Module map

| Area | Files (under `src/`) |
|---|---|
| Pipeline | `loader.ts`, `orchestrator.ts`, `providers.ts`, `plugin-loader.ts`, `transforms.ts`, `graph.ts`, `access.ts` |
| Built-in providers | `providers/*.ts`, `content-model/` |
| Parsing and safety | `parser.ts`, `nodemap.ts`, `structured-node-map.ts`, `structured-content.ts`, `safe-markdown.ts`, `source-edit.ts` |
| Types registry | `node-types/registry.ts` |
| Query and analysis | `query.ts`, `validate-graph.ts`, `assess-graph.ts`, `catalogue/` |
| Caching | `store/` |

Browse at
[the verified revision](https://github.com/anokye-labs/kbexplorer-engine/tree/e4f7fffe71d75d01fe1e9fcdffc714b1defc8534/src).
For the repository's own guide, see
[Engine system internals](https://github.com/anokye-labs/kbexplorer-engine/blob/main/docs/system-internals.md).

## Node-type registry

`resolveType` / `registerType` manage
`NodeTypeDefinition { id, label?, layer?, cluster?, relations?, viewer?,
description?, discover?, map? }`. Built-ins cover the `content`, `work` and
`file` layers. The `viewer` field lets a type choose a UI viewer by key
(see [chapter 8](08-template-and-rendering.md)).
Layer resolution prefers registered `entityType`, then `source.type`, then
`file`. Viewer keys are metadata, not components.

## Loading and identity

The config-first loader returns a graph; the positional overload returns
`{ graph, config }`. Both acquire data before provider execution, and pass the
supplied config through rather than automatically calling
`GitHubApiSource.resolveConfig()`. Source acquisition, optional manifest
snapshotting and assembly are detailed in [chapter 4](04-sources-and-pipeline.md).

Engine providers run sequentially in dependency order, each seeing prior nodes;
the registry does not merge by identity. `assignIdentity` and related helpers
separate canonical identity from local graph ids. The loader applies default
transforms, then cluster extraction and graph construction; the lower-level
`orchestrate` path does not apply the default transforms.

## Query API

`query.ts` works on a built `KBGraph`: `getNode`, `findNodes`, `neighbors`,
`related`, `subgraph`, `shortestPath`. The CLI affordances
([chapter 7](07-cli.md)) are built on it.

## Content model and catalogue

`content-model/` reads schema descriptors and builds typed entities.
`catalogue/` compares authored content with a manifest
(`deriveNeeds`, `compareContent`, `enrichFromManifest`); it backs
`kbx graph derive|compare|enrich`.

## Validation

[`validateGraph`](https://github.com/anokye-labs/kbexplorer-engine/blob/e4f7fffe71d75d01fe1e9fcdffc714b1defc8534/src/validate-graph.ts)
checks authored content and optional manifest fields for broken inline links,
duplicate ids, clusters, nodemap paths, orphans and empty content. `ok` means
zero errors; warnings do not fail it.
[`assessGraph`](https://github.com/anokye-labs/kbexplorer-engine/blob/e4f7fffe71d75d01fe1e9fcdffc714b1defc8534/src/assess-graph.ts)
scores authored-link quality and optionally returns a gate result. Neither runs
automatically during loading: both analyze the narrow authored inline-link
graph, not the final provider graph with inferred edges. Callers decide whether
to enforce results.

## Caching

With the SQLite store enabled, the orchestrator caches, per provider, the
cumulative node list keyed by a chain of content hashes. Note that the cached
lists are written **before** the access gate runs, so restricted content can be
persisted in the cache file. Treat the cache like source content.

Source instances separately memoize acquisition; GitHub fetches can use a
`CacheStore`, whose keys do not uniformly include branch. Scope or invalidate
that cache accordingly. The graph store is off by default, caches provider
prefixes rather than the finished graph and still acquires source data first.
On a hit it clones the result and reruns transforms and graph assembly.
Fingerprints include a derivation version and require Web Crypto; `listFiles`
is not fingerprinted, so custom sources must represent relevant inputs in
serializable data.

SQLite uses sql.js; its default byte store uses IndexedDB. Node hosts must
supply a byte store (such as the process-local memory store) and may need a
WASM `locateFile`. Durable persistence requires a durable host-provided byte
store where IndexedDB is unavailable. See the pinned
[`store` implementation](https://github.com/anokye-labs/kbexplorer-engine/tree/e4f7fffe71d75d01fe1e9fcdffc714b1defc8534/src/store).

## Rendering safety

`renderSafeMarkdown` (marked + sanitize-html) is the sanitized Markdown path.
It returns sanitized HTML rather than rendering a DOM; consumers remain
responsible for their other untrusted data and rendering sinks.
