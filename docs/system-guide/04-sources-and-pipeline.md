# 4. Sources, manifest and the graph pipeline

Previous: [3. Providers](03-providers.md) · [Guide index](../system-guide.md) · Next: [5. Engine internals](05-engine-internals.md)

![Data flow](diagrams/data-flow.svg)

## `RepoSource` adapters

The Engine reads a repository through `RepoSource.getRepoData()`, which returns
[`RepoData`](https://github.com/anokye-labs/kbexplorer-engine/blob/e4f7fffe71d75d01fe1e9fcdffc714b1defc8534/src/sources/repo-data.ts):
`repo`, `tree`, `authoredContent`, `nodemapRaw`, `nodemapFiles`, `nodemapDirs`,
`listFiles`, `issues`, `pullRequests`, `commits`, `branches`, `repoMetadata`,
`releases`, `structuralFiles`, `structuredNodeMapRaw`, `contentModel`,
`readme`, `themeFileRaw`.

| Adapter | Export | Input | Use |
|---|---|---|---|
| `GitHubApiSource` | `./sources` (default for `loadKnowledgeBase`) | GitHub REST API | remote mode; `GITHUB_TOKEN`/`GH_TOKEN`, `VITE_GH_API_BASE` |
| `FileSystemSource` | `./sources` (Node) | a local checkout | local builds and CLI |
| `ManifestSource` | `./sources` | `repo-manifest.json` | local-mode web builds with no API calls |

The API source degrades some endpoint failures to empty lists, so a rate-limited
or unauthorized load can produce a smaller graph without failing.

## The manifest

`buildManifest`
([`build-manifest.ts`](https://github.com/anokye-labs/kbexplorer-engine/blob/e4f7fffe71d75d01fe1e9fcdffc714b1defc8534/src/sources/build-manifest.ts))
serializes a repository into a `RepoManifest` JSON file. `kbx manifest` and
`kbx build` call it. The Template's local mode imports the generated manifest
and reads it with `ManifestSource`, which is how a static site can be built
with no runtime API access.

## `loadKnowledgeBase`

Two call shapes:

```ts
loadKnowledgeBase(source, config, env?, { importBaseUrl?, graphStore? })
  // → { graph, config }
loadKnowledgeBase(config, { source?, env?, importBaseUrl?, graphStore? })
  // → KBGraph   (defaults to GitHubApiSource)
```

It then:

1. reads `RepoData`;
2. registers built-in providers ([chapter 3](03-providers.md));
3. loads external providers from `config.providers`;
4. resolves providers in dependency order, passing the nodes produced so far;
5. applies node transforms;
6. extracts clusters;
7. calls `buildGraph`.

`VITE_KB_GRAPH_STORE=sqlite` (default `off`) switches to
`orchestrateWithProviderResultStore` backed by `SQLiteGraphStore`.

## Transforms

`orchestrateWithTransforms` runs `DEFAULT_TRANSFORMS`
([`transforms.ts`](https://github.com/anokye-labs/kbexplorer-engine/blob/e4f7fffe71d75d01fe1e9fcdffc714b1defc8534/src/transforms.ts)):

| Transform | Effect |
|---|---|
| `readmeTransform` | synthesizes a `readme` node in cluster `docs`, cross-referencing issues and directories |
| `issueDirectoryLinkTransform` | links issues to directories they mention |
| `issueSplitTransform` | splits an issue with two or more headings into a parent and section nodes |

## `buildGraph`

[`graph.ts`](https://github.com/anokye-labs/kbexplorer-engine/blob/e4f7fffe71d75d01fe1e9fcdffc714b1defc8534/src/graph.ts)
is a pure function over nodes and clusters:

1. **Access gate** — withheld nodes are removed before anything else sees them.
2. **Layer** — each node gets `layer`.
3. **Index** — by id. A cross-provider id collision logs a warning; the last
   node wins.
4. **Edges** — from each `node.connections` entry whose target exists (default
   `type: 'references'`, `source: 'frontmatter'`), plus an inferred `contains`
   edge for every `parent`. Duplicates are removed on
   `(from, to, type, relation)`.
5. **Orphan rescue** — an unconnected node gets an inferred `related` edge to a
   connected sibling in its cluster, else to the highest-degree hub.
6. **Related** — `related[id]` is the top 12 neighbours by weight, then degree.

Helpers: `getHubNodeId` (prefers `home`, `readme`, `overview`, else max
degree) and `trimGraphToLimits` (default 40 nodes / 80 edges) for small
surfaces.
