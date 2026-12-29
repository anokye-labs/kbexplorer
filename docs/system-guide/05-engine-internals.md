# 5. Engine internals

Previous: [4. Sources and pipeline](04-sources-and-pipeline.md) · [Guide index](../system-guide.md) · Next: [6. Search](06-search.md)

`@anokye-labs/kbexplorer-engine` 0.1.1 (Node ≥ 22.12) is the only place the
graph is assembled. It was extracted from the Template; the Template's
`src/engine/loader.ts` is now a thin re-export.

Dependencies: Core `^0.6.0`, rich-markdown provider `^0.1.3`, `marked`,
`sanitize-html`, `sql.js`, `yaml`.

## Entry points

| Export | Contents |
|---|---|
| `.` | orchestration, graph build, query, providers, plugin loader, parsers, safe Markdown, node types, validation and assessment, catalogue helpers |
| `./sources` | `ManifestSource`, `GitHubApiSource`, `FileSystemSource`, `buildManifest` |
| `./store` | `SQLiteGraphStore` and store helpers |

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

## Node-type registry

`resolveType` / `registerType` manage
`NodeTypeDefinition { id, label?, layer?, cluster?, relations?, viewer?,
description?, discover?, map? }`. Built-ins cover the `content`, `work` and
`file` layers. The `viewer` field lets a type choose a UI viewer by key
(see [chapter 8](08-template-and-rendering.md)).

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

`validateGraph` checks structure (duplicate ids, broken parents, cycles);
`assessGraph` scores graph quality. Neither changes the graph.

## Caching

With the SQLite store enabled, the orchestrator caches, per provider, the
cumulative node list keyed by a chain of content hashes. Note that the cached
lists are written **before** the access gate runs, so restricted content can be
persisted in the cache file. Treat the cache like source content.

## Rendering safety

`renderSafeMarkdown` (marked + sanitize-html) is the sanitized Markdown path.
Consumers that render `node.content` as HTML rely on it.
