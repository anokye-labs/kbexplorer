# KBX System Architecture and Internals

A multi-chapter guide to the kbexplorer (KBX) system of repositories: what each
package does, how they depend on each other, the types and contracts they
share, and how a system of record becomes a graph that people and agents can
read, search and act on.

Source statements are grounded in the commits listed in
[chapter 9](system-guide/09-extensibility-and-operations.md#verified-revisions).
Where the code and the intended design differ, the guide describes the code and
lists the difference under
[known gaps](system-guide/09-extensibility-and-operations.md#known-gaps).
The Engine and CLI chapters incorporate their repository-local internals guides:
[Engine system internals](https://github.com/anokye-labs/kbexplorer-engine/blob/main/docs/system-internals.md)
and [CLI system internals](https://github.com/anokye-labs/kbexplorer-cli/blob/main/docs/system-internals.md).
The implementation citations below remain pinned to the source revisions
reviewed for this guide.

![KBX package dependency topology](system-guide/diagrams/package-topology.svg)

## Chapters

1. [System overview](system-guide/01-system-overview.md): repositories, packages, dependency direction, layers
2. [Contracts and graph model](system-guide/02-contracts-and-graph-model.md): `KBGraph`, nodes, edges, sources, representations, access
3. [Providers and the registry](system-guide/03-providers.md): built-ins, external modules, compatibility, rich Markdown
4. [Sources, manifest and pipeline](system-guide/04-sources-and-pipeline.md): adapters, `loadKnowledgeBase`, transforms, `buildGraph`
5. [Engine internals](system-guide/05-engine-internals.md): entry points, identity, validation, query and caching
6. [Search](system-guide/06-search.md): lexical vs vector, optional HTTP, each surface's behaviour
7. [CLI internals](system-guide/07-cli.md): commands, composite ingestion, manifests, affordances and adapters
8. [Template and rendering](system-guide/08-template-and-rendering.md): loaders, representation targets, viewer resolution
9. [Extensibility and operations](system-guide/09-extensibility-and-operations.md): extension points, trust boundaries, gaps, revisions

## Diagrams

The diagrams are hand-written SVG files under
[`system-guide/diagrams/`](system-guide/diagrams/), editable as text.

| Diagram | Shows |
|---|---|
| [Package topology](system-guide/diagrams/package-topology.svg) | repository and package dependencies |
| [Core type contracts](system-guide/diagrams/core-type-contracts.svg) | the main types and how they relate |
| [Data flow](system-guide/diagrams/data-flow.svg) | record → providers → `KBGraph` → consumers |
| [Provider lifecycle](system-guide/diagrams/provider-lifecycle.svg) | loading, checking, ordering, resolving |
| [Search branching](system-guide/diagrams/search-branching.svg) | lexical, vector, HTTP and fallback paths |
| [Rendering resolution](system-guide/diagrams/rendering-resolution.svg) | how a node gets a renderer |
| [CLI surfaces](system-guide/diagrams/cli-surfaces.svg) | commands, adapters and the affordance layer |

## Glossary

| Term | Meaning |
|---|---|
| System of record | where the facts live, usually a GitHub repository |
| Source | an adapter that reads the record |
| Provider | a component that turns part of the record into nodes |
| `KBGraph` | the normalized graph every consumer reads |
| Representation | an output of the graph for one audience |
| Affordance | an action a resource or surface allows |
| Cluster | a named grouping of nodes |
| Manifest | a serialized repository snapshot used by local builds |
