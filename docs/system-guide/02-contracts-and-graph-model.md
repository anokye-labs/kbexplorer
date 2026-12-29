# 2. Contracts and the graph model

Previous: [1. System overview](01-system-overview.md) · [Guide index](../system-guide.md) · Next: [3. Providers](03-providers.md)

`@anokye-labs/kbexplorer-core` is the shared language. This chapter summarizes it;
the source files linked in each section are authoritative.

![Core type contracts](diagrams/core-type-contracts.svg)

## The graph: `KBGraph`

From [`graph.ts`](https://github.com/anokye-labs/kbexplorer-core/blob/d61cdcf434d74339710acac00296c0933c992388/src/graph.ts):

```ts
interface KBGraph {
  nodes: KBNode[];
  edges: KBEdge[];
  clusters: Cluster[];
  related: Record<string, string[]>; // node id → related node ids
}
```

### `KBNode`

| Group | Fields |
|---|---|
| Identity and body | `id`, `title`, `cluster`, `content` (HTML), `rawContent` |
| Origin | `source: NodeSource`, `provider?`, `sourceFile?` |
| Structure | `parent?`, `nodeType?`, `connections: Connection[]`, `linkedRefs?` |
| Presentation hints | `display?: DisplayMode`, `lenses?`, `defaultLens?`, `emoji?`, `image?`, `sprite?`, `pageTheme?` |
| Typed data | `entityType?`, `jsonld?`, `data?` |
| Identity, governance | `identity?`, `identityClaims?`, `access?`, `redaction?`, `derived?`, `derivation?` |
| Actions | `affordances?`, `links?` |
| Provenance | `sourceId?`, `sourceRefs?`, `evidence?` (from `Provenance`) |

Core's `KBNode` has no `layer` field. The Engine adds `layer`
(`content` / `work` / `file`) when it builds the graph.

`NodeSource` is a discriminated union on `type`: authored file, issue,
pull request, commit, file, readme, section (of a parent), derived, external,
branch, workflow, repository, structured (entity type + ref), release and
person.

### Edges

`KBEdge` has `from`, `to`, `type`, `description`, `source` and `weight`, plus
optional `relation`, `relationRaw`, `derivation`, `access`, `redaction` and
provenance.

- `EdgeType`: `contains`, `derived_from`, `imports`, `references`,
  `frontmatter`, `mentions`, `cross_references`, `modifies`, `closes`,
  `related`, or any other string.
- `EdgeSource`: `inline`, `frontmatter` or `inferred`.

A node's `connections` are the *declarations*; the Engine turns them into
edges. That distinction matters for provider authors (see
[chapter 3](03-providers.md#edges-must-travel-on-nodes)).

### Identity and relations

[`identity.ts`](https://github.com/anokye-labs/kbexplorer-core/blob/d61cdcf434d74339710acac00296c0933c992388/src/identity.ts)
builds `kg://` addresses (`buildAddress`, `parseAddress`, `buildId`,
`buildEdgeId` → `kg://edge/<from>~<rel>~<to>`, `slugify`, `normalizeType`).
`node.id` is the graph-local key; `node.identity` is the portable address.

[`relations.ts`](https://github.com/anokye-labs/kbexplorer-core/blob/d61cdcf434d74339710acac00296c0933c992388/src/relations.ts)
maps free-form relation words onto a known vocabulary (for example `leads`,
`staffs`, `reports-to`), falling back to a structural relation. Core also
provides identity-claim types (they describe claims; they do **not** merge
nodes).

## Sources and resources

[`source.ts`](https://github.com/anokye-labs/kbexplorer-core/blob/d61cdcf434d74339710acac00296c0933c992388/src/source.ts)
and
[`source-ref.ts`](https://github.com/anokye-labs/kbexplorer-core/blob/d61cdcf434d74339710acac00296c0933c992388/src/source-ref.ts):

```ts
interface Source {
  id: string;
  name: string;
  possibleAffordances?: Affordance[];
  retrieve(query: ResourceQuery): Promise<Resource[]>;
  get?(href: string): /* a single resource */;
}

interface Resource<T> {
  href: string;
  kind: string;
  affordances: Affordance[];   // 'read' | 'write' | 'stage' | string
  links: ResourceLink[];       // { rel, href, type?, title? }
  body: T;
}
```

`SourceRef` (`kind`, `href`, `resourceKind?`, `contentHash?`, `role?`) and
`Evidence` let a node point back to what it was made from. Writes are meant to
go to a staging area (`staging-area`) rather than straight to the record.

> **Implemented today:** the Engine pipeline uses its own `RepoSource` interface
> ([chapter 4](04-sources-and-pipeline.md)), not the Core `Source` contract.
> The `Source`/affordance model is the contract for sources and adapters that
> need it, not what the default GitHub load path runs through.

## Provider contract

[`provider.ts`](https://github.com/anokye-labs/kbexplorer-core/blob/d61cdcf434d74339710acac00296c0933c992388/src/provider.ts)
defines `GraphProvider`, `ProviderContext`, `ProviderResult`,
`ProviderRegistry`, `ProviderModule`, capabilities and version compatibility.
[Chapter 3](03-providers.md) covers it.

## Representation and graph store

[`representation.ts`](https://github.com/anokye-labs/kbexplorer-core/blob/d61cdcf434d74339710acac00296c0933c992388/src/representation.ts):

```ts
interface Representation<Out = string> {
  target: RepresentationTarget; // 'json-ld' | 'llm-context' | 'spa' | 'canvas' | string
  render(graph: KBGraph, options?: RepresentationOptions): Out;
}
```

[`graph-store.ts`](https://github.com/anokye-labs/kbexplorer-core/blob/d61cdcf434d74339710acac00296c0933c992388/src/graph-store.ts)
defines a cache port (`get`, `put`, `delete`, `invalidate`) keyed by scope,
provider id and content hash (`GRAPH_STORE_API_VERSION = '1.0.0'`).

## Access labels

[`access.ts`](https://github.com/anokye-labs/kbexplorer-core/blob/d61cdcf434d74339710acac00296c0933c992388/src/access.ts):

- `classification`: `public`, `internal`, `confidential`, `restricted`,
  `unknown` or a custom string.
- `visibility`: `public`, `internal`, `private`.
- The default exclusion drops `confidential`, `restricted`, `unknown`, and
  `private` visibility. `isExcludedByAccess` also treats **unrecognized custom
  classification values as excluded**. The Engine's graph gate does not match
  this exactly; see [chapter 9](09-extensibility-and-operations.md#known-gaps).

Redaction types (`label-only`, `redact`, `withhold`) and an access-review
manifest (`.kbx/access-review.json`) live in the redaction module.

## Other Core modules

View models (for example `CalendarModel`), presentation tokens, source
precedence, JSON-LD helpers and `KBConfig` (`source`, `identity`, `precedence`,
`access`, `clusters`, `visuals`, `theme`, `graph`, `features`, `providers[]`,
`people`, `landing`, `bluf`). See the
[export barrel](https://github.com/anokye-labs/kbexplorer-core/blob/d61cdcf434d74339710acac00296c0933c992388/src/index.ts).
