# 6. Search: lexical, vector and HTTP

Previous: [5. Engine internals](05-engine-internals.md) · [Guide index](../system-guide.md) · Next: [7. CLI](07-cli.md)

`@anokye-labs/kbexplorer-search` 0.1.1 is a **library with an optional HTTP
server**. Neither embeddings nor HTTP is required to search a graph.

![Search branching](diagrams/search-branching.svg)

## Units

`extractSearchUnits(graph)` produces deterministic `SearchUnit`s from nodes that
have body text (`rawContent`, else stripped `content`), carrying graph context
(connections, hierarchy). Title-only nodes produce no unit. Access exclusion is
applied during extraction with Core's `isExcludedByAccess`.

## Two index types

| | Lexical | Vector |
|---|---|---|
| Algorithm | BM25 | cosine similarity (brute force) |
| Credentials | none | `OPENAI_API_KEY` |
| Build | `writeLexicalArtifacts()` (library API) | `generateEmbeddings()` + `writeArtifacts()`, or `kbx search-index` |
| Files in `.search/` | `index-meta.json` (`providerType: lexical`, 0 dimensions), `units.json`, empty `vectors.json`, `lexical-index.json` | `index-meta.json`, `units.json`, `vectors.json` |
| Query engine | `createLexicalSearchEngine` | `createSearchEngine` |

- The provider registry has `openai` and `lexical`. `LexicalProvider.embed()`
  throws by design; lexical indexes are built by their own functions.
- `index-meta.json` stores a SHA-256 content hash of the graph; `checkDrift`
  compares it to detect stale indexes.
- `createFaissEngine` uses the optional `faiss-node` package. It is library
  only; the HTTP server never uses it.
- `applyGraphRanking` is an opt-in re-rank using graph structure.

## Optional HTTP server

```bash
npx @anokye-labs/kbexplorer-search serve --dir .search
# flags: --port 7700 --host 127.0.0.1 --provider openai|lexical --model --dimensions
```

| Route | Purpose |
|---|---|
| `GET /health`, `GET /stats` | status |
| `POST /search` | `{ query, limit, cluster, entityType, minScore, graphRanking }` |

The server picks BM25 when the provider or index metadata says lexical,
otherwise cosine. It has **no authentication** and sends `Access-Control-Allow-Origin: *`,
so keep it on loopback or put it behind your own gateway.

## Who searches how

| Surface | Behaviour |
|---|---|
| Search HTTP server | lexical or cosine, per index |
| `kbx search-index` | OpenAI is the default (`text-embedding-3-small`); `--check` makes no API calls. **No CLI command builds a lexical index.** |
| `kbx search` | cosine only, so it needs `OPENAI_API_KEY` |
| CLI canvas / affordance | cosine; on missing artifacts or any error, a substring match over authored content only, flagged `degraded: true` (graph ranking and suggestions ignored) |
| Template | its own in-browser text search, plus optional `POST ${VITE_SEARCH_SERVICE_URL}/search` merged with text results; `features.search: false` disables search. See [canvas boundary](#canvas-boundary). |

### CLI configuration and artifacts

At the pinned CLI revision, `search-index` resolves `--dir`, `--provider` and
`--model` over `.kbx.json` `search.artifacts.dir`,
`search.embedding.provider` and `search.embedding.model`, respectively; the
defaults are `.search`, `openai` and `text-embedding-3-small`. `search` resolves
directory and provider the same way, but its model is `--model` or the
artifact metadata model, **not** the configured embedding model. When
`.kbx.json` is absent, `readSourceRecord` accepts legacy `.kbexplorer.json`
with a deprecation warning. Invalid or absent source records yield no config.
See pinned [`search-index.ts`](https://github.com/anokye-labs/kbexplorer-cli/blob/31d85f5c53b513d74c2f4ab236f6e1d920105617/src/commands/search-index.ts),
[`search.ts`](https://github.com/anokye-labs/kbexplorer-cli/blob/31d85f5c53b513d74c2f4ab236f6e1d920105617/src/commands/search.ts)
and [`source.ts`](https://github.com/anokye-labs/kbexplorer-cli/blob/31d85f5c53b513d74c2f4ab236f6e1d920105617/src/lib/source.ts).

Indexing builds an Engine graph, extracts units and generates embeddings,
reusing prior artifacts where available. Metadata records the access projection,
a projected node-id hash and unit-less node kinds. `--check` compares these
alongside Search drift without embedding API calls; `--dry-run` prints a plan.
Onboarding's desired local lexical mode is not proof that its executor built an
index: it can report unsupported or awaiting credentials.

### Canvas boundary

The CLI canvas server
[injects `searchServiceUrl: <origin>/search`](https://github.com/anokye-labs/kbexplorer-cli/blob/31d85f5c53b513d74c2f4ab236f6e1d920105617/src/extension/canvas/registry.ts#L250)
into the boot config and serves `POST /search`. The Template parses the value
and uses its origin to build the `/events` and `/chat-intent` URLs. Its
semantic-search hook does not read the boot value; it reads only
[`VITE_SEARCH_SERVICE_URL`](https://github.com/anokye-labs/kbexplorer-template/blob/1cc6fa4aaf0af2b1f0eaa9c619a0d63c74d98519/src/search/useSemanticSearch.ts#L45-L46).
That hook is used by `SearchPalette`, which only the full-page app (`App.tsx`)
mounts. So the injected URL does not by itself connect any Template search UI to
the canvas server's `/search`. This is from reading source; it was not tested in
a running canvas.

Sources:
[search](https://github.com/anokye-labs/kbexplorer-search/tree/be89ebc17196f58a8e6ba4d87c4df877e7ce0265/src),
[CLI](https://github.com/anokye-labs/kbexplorer-cli/tree/31d85f5c53b513d74c2f4ab236f6e1d920105617/src),
[template](https://github.com/anokye-labs/kbexplorer-template/tree/1cc6fa4aaf0af2b1f0eaa9c619a0d63c74d98519/src/search).
