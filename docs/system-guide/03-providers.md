# 3. Providers and the registry

Previous: [2. Contracts and graph model](02-contracts-and-graph-model.md) · [Guide index](../system-guide.md) · Next: [4. Sources and pipeline](04-sources-and-pipeline.md)

A **provider** turns some part of the record into nodes. Providers are the main
way to teach KBX about a new kind of thing.

```ts
interface GraphProvider {
  id: string;
  name: string;
  dependencies?: string[];               // run after these provider ids
  requiredAffordances?: Affordance[];
  resolve(context: ProviderContext): Promise<ProviderResult>;
}
interface ProviderContext { config; existingNodes: KBNode[]; sources? }
interface ProviderResult  { nodes: KBNode[]; edges: KBEdge[] }
```

> The Engine has its own `GraphProvider` type whose signature is
> `resolve(config, existingNodes)`. External Core-style providers are wrapped by
> an adapter that passes `{ config, existingNodes }` — **`sources` is not
> supplied**.

## Lifecycle

![Provider lifecycle](diagrams/provider-lifecycle.svg)

### Registry and ordering

The Engine's
[`ProviderRegistry`](https://github.com/anokye-labs/kbexplorer-engine/blob/e4f7fffe71d75d01fe1e9fcdffc714b1defc8534/src/providers.ts)
is a `Map` keyed by provider id (re-registering an id replaces it).
`getExecutionOrder()` walks dependencies depth first. Unknown dependency ids are
ignored, and there is no cycle error.

## Built-in providers

Registered by `registerProviders` in
[`loader.ts`](https://github.com/anokye-labs/kbexplorer-engine/blob/e4f7fffe71d75d01fe1e9fcdffc714b1defc8534/src/loader.ts),
in this order:

| Id | Name | Registered when | Depends on | Produces |
|---|---|---|---|---|
| `files` | File System | the source has a tree | — | file and directory nodes |
| `authored` | Authored Content | authored content or a nodemap exists | — | nodes from `content/` and nodemap entries |
| authored rich-markdown | Authored Rich-Markdown | authored content exists | — | nodes for documents with `display: rich-markdown` |
| `work` | Work Items | always | — | issues, pull requests, commits, branches, releases, repository metadata |
| `person` | People | always | `work`, `content-model` | person entities |
| `structural` | Repo Structure | structural files exist | `work` | workflows, actions, skills, issue templates, CODEOWNERS and other repo config as `entity` nodes |
| `content-model` | Content Model | always | — | schema-driven entities |

Because `person` depends on `content-model`, depth-first ordering runs
`content-model` before `person` even though it was registered later.

## External providers

Configured in the host's config:

```yaml
providers:
  - type: rich-markdown
    name: Design doc
    cluster: docs
    module: '@anokye-labs/kbexplorer-provider-rich-markdown'
    options:
      path: docs/design.md
```

`loadExternalProviders`
([`plugin-loader.ts`](https://github.com/anokye-labs/kbexplorer-engine/blob/e4f7fffe71d75d01fe1e9fcdffc714b1defc8534/src/plugin-loader.ts))
does the following for each entry:

1. **Specifier.** `./` or `../` is resolved against `importBaseUrl`; a bare name
   is an npm package. URL schemes and absolute paths are rejected.
2. **Import.** `await import()` — the module's top-level code runs here, before
   any check.
3. **Factory.** The default export must be a function
   (`ProviderFactory(config)`); `defineProvider` is a typed identity helper.
4. **Compatibility.** `checkProviderCompatibility` against the host contract:
   API `1.1.0`, capabilities **`graph:nodes` and `graph:edges` only**. A module
   without `apiVersion` passes; a malformed version, a different major, a newer
   minor, or any unsupported capability is rejected. A module declaring
   `viewers`, `block-renderers` or `sources` is therefore rejected by the Engine.
5. **Register.** A `module` entry takes precedence over the built-in `type`.
   Without `module`, only `wikipedia` and `orgchart` are built-in types.

Any failure logs a warning and skips that entry; the graph still builds.

## Edges must travel on nodes

The orchestrator appends only `result.nodes`; **`result.edges` are
discarded**. Edges are derived later from `node.connections` and `node.parent`.
A provider that wants an edge must add a `Connection` to a node.

## Example: the rich-markdown provider

[kbexplorer-provider-rich-markdown](https://github.com/anokye-labs/kbexplorer-provider-rich-markdown/tree/e0dc773d09e66699bc47ffa223cba409df100240)
(0.1.3, depends only on Core):

- **Options:** `path` or `content`, `sourcePath`, `cwd`, `scheme`, `authority`,
  `sourceAuthorityKey`, `entityType`, `id`.
- **Errors:** `RICHMD_NO_SOURCE`, `RICHMD_READ_FAILED`.
- **Output:** one node with `rawContent`, `content: ''`,
  `display: frontmatter.display ?? 'prose'`, `data.richMarkdown`
  (`source`, `blocks`, `links`), `jsonld` when an entity type is set, and
  `references` connections for links (plus equivalent edges in the result).
  Because the links are also in `node.connections`, they survive the Engine's
  edge discard.
- **Embedded block languages:** `dot`, `mermaid`, `ics`, `canvas`.

The library half (`ingestRichMarkdown`, `parseRichFrontmatter`,
`extractEmbeddedBlocks`, `extractLinkEdges`, `makeSourceRef`) performs no I/O;
only the provider reads the file.

## `ProviderModule.views`

Core allows a module to declare `views`, a specifier for a separately
importable render entry (`viewers`, `blockRenderers`), so the data entry never
loads React. This is a contract for UI hosts; the module's shape is
`ProviderViews` in
[view-kit](08-template-and-rendering.md#view-kit-contract). The Engine plugin
loader does not load views and rejects modules that *require* viewer
capabilities.
