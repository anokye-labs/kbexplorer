# 8. Template: loading, representations and viewers

Previous: [7. CLI](07-cli.md) · [Guide index](../system-guide.md) · Next: [9. Extensibility and operations](09-extensibility-and-operations.md)

kbexplorer-template (0.4.2) is the web app and canvas UI: React 19, Fluent UI,
vis-network, marked, mermaid and sql.js, with two entry points (`index.html`
and `canvas.html`) and npm workspaces under `packages/`.

## Workspace packages

| Package (`@anokye-labs/…`) | Path | Role | Dependencies |
|---|---|---|---|
| `kbexplorer-view-kit` 0.1.0 | [`packages/view-kit`](https://github.com/anokye-labs/kbexplorer-template/tree/1cc6fa4aaf0af2b1f0eaa9c619a0d63c74d98519/packages/view-kit) | render contract shared by the host and provider-shipped views | core; React 18 or 19 as peer |
| `kbexplorer-template-contracts` 0.1.0, private | [`packages/template-contracts`](https://github.com/anokye-labs/kbexplorer-template/tree/1cc6fa4aaf0af2b1f0eaa9c619a0d63c74d98519/packages/template-contracts) | `TemplateKey`, `TemplateDescriptor`, `PRESENTATION_BOUNDARY_POLICY` | none at runtime |
| `kbexplorer-template-atlas` 0.1.0, private | [`packages/template-atlas`](https://github.com/anokye-labs/kbexplorer-template/tree/1cc6fa4aaf0af2b1f0eaa9c619a0d63c74d98519/packages/template-atlas) | "Repository Atlas" scaffold, route `/atlas` | template-contracts, React |
| `kbexplorer-template-brief` 0.1.0, private | [`packages/template-brief`](https://github.com/anokye-labs/kbexplorer-template/tree/1cc6fa4aaf0af2b1f0eaa9c619a0d63c74d98519/packages/template-brief) | "Execution Briefing" scaffold, route `/brief` | template-contracts, React |
| `kbexplorer-template-field-guide` 0.1.0, private | [`packages/template-field-guide`](https://github.com/anokye-labs/kbexplorer-template/tree/1cc6fa4aaf0af2b1f0eaa9c619a0d63c74d98519/packages/template-field-guide) | "Guided Field Guide" scaffold, route `/field-guide` | template-contracts, React |

The three presentation packages are **scaffolds**: each renders only its
descriptor's title and summary, has its own build and test scripts, and is not
imported by the root app. Their `route` values are declarations that the root
app does not register. A
[boundary test](https://github.com/anokye-labs/kbexplorer-template/blob/1cc6fa4aaf0af2b1f0eaa9c619a0d63c74d98519/tests/workspace-boundary.test.ts)
stops them importing the Engine, the root app's source or each other, and keeps
the shared contracts free of DOM tokens.

The repository also holds `examples/quotes-provider`, an example loadable
provider consumed as a local devDependency.

### view-kit contract

| Export | Shape |
|---|---|
| `ViewerProps` | `{ node: KBNode }` |
| `ViewerComponent`, `LazyViewer` | `(props) => ReactNode`; a loader returning `{ default: ViewerComponent }` |
| `RichMarkdownBlock` | `kind`, `source`, optional `hash`, `range`, `svg`, `title` |
| `BlockRenderer` | `(block, ctx?) => BlockOutput` |
| `BlockOutput` | `mermaid`, `svg`, `viewer` or `unsupported` |
| `ProviderViews` | `{ viewers?, blockRenderers? }` |
| `VIEW_API_VERSION`, `checkViewCompatibility` | view contract `1.0.0`, versioned separately from Core's provider API |
| `EntityHeader`, `Row`, `Pill`, `ScalarList` | optional presentation components |

The template uses the viewer types, block types and presentation components. Its
source does not load a `ProviderViews` entry or call `checkViewCompatibility`,
and its viewer registry accepts a `ViewerComponent`, not a `LazyViewer`.
The package has a publish workflow (tags `view-kit-v*`), but it was not found on
the public npm registry when this guide was checked.

## Loading

| Mode | Loader | Source |
|---|---|---|
| Local | [`local-loader.ts`](https://github.com/anokye-labs/kbexplorer-template/blob/1cc6fa4aaf0af2b1f0eaa9c619a0d63c74d98519/src/engine/local-loader.ts) | generated `repo-manifest.json` → `ManifestSource` |
| Remote | [`remote-loader.ts`](https://github.com/anokye-labs/kbexplorer-template/blob/1cc6fa4aaf0af2b1f0eaa9c619a0d63c74d98519/src/engine/remote-loader.ts) | `GitHubApiSource`, cached in `localStorage` |

Both end in the Engine's `loadKnowledgeBase`.

## Representation targets

A registry
([`representation/registry.ts`](https://github.com/anokye-labs/kbexplorer-template/blob/1cc6fa4aaf0af2b1f0eaa9c619a0d63c74d98519/src/representation/registry.ts))
maps a target name to a representation:

| Target | Output |
|---|---|
| `spa` | the interactive web app |
| `json-ld` | JSON-LD export of the graph |
| `llm-context` | token-budgeted text for models |
| `copilot` | the canvas UI (boot data from `window.__KBX_CANVAS__`) |

Registering an existing name replaces it; resolving an unknown name throws.
Note that Core names the canvas target `canvas` (`CANVAS_TARGET`), while the
Template registers `copilot`. The data targets are kept free of Engine imports
by a test.

## Choosing a renderer for a node

![Rendering and viewer resolution](diagrams/rendering-resolution.svg)

`ReadingView.renderContent`
([source](https://github.com/anokye-labs/kbexplorer-template/blob/1cc6fa4aaf0af2b1f0eaa9c619a0d63c74d98519/src/views/ReadingView.tsx))
switches on `node.display`. **Viewer resolution only happens for
`display: 'entity'`** (the canvas anchor view also uses it). `source.type`
only drives badges and labels.

[`resolveViewer`](https://github.com/anokye-labs/kbexplorer-template/blob/1cc6fa4aaf0af2b1f0eaa9c619a0d63c74d98519/src/views/viewers/registry.ts)
tries, in order: the node type definition's `viewer` key, `entityType`, each
JSON-LD `@type`, then `GenericStructuredView`. Keys are case-insensitive and the
last registration wins.

### Representing a new type

1. Give nodes an `entityType` (and optionally `jsonld` and `data`).
2. Set `display: 'entity'`.
3. Optionally register a viewer for that key. Without one, the generic
   structured view renders the data, so a new type is useful immediately.

## Rich content

`ProseContent` renders sanitized HTML and upgrades fenced blocks: Mermaid runs
client-side in strict mode; rich-markdown blocks go through a block renderer
registry; SVG produced by a provider is displayed as an inert `<img>` data URL,
so it cannot run script.

## Views and graph

Views include Home, Overview and Reading (`/constellation` in the canvas).
The graph uses vis-network with a ForceAtlas2 layout, or a hierarchical layout
for `reports-to` structures.

## Deployment

A local-mode build reads a manifest, so it needs a build step; only remote mode
reads GitHub at runtime. This hub's showcase builds the template at `v0.4.2` in
local mode with base path `/kbexplorer/`; see
[graph build](../graph-build/README.md).

## Newer canvas foundation

The rendering and workspace details above are pinned to Template revision
`1cc6fa4` (0.4.2). Later Template main
[`2f472d0`](https://github.com/anokye-labs/kbexplorer-template/tree/2f472d09aa072ec41262b5873b52539ef5aa558a)
also includes a separate
[KBX Canvas Foundation](https://github.com/anokye-labs/kbexplorer-template/tree/2f472d09aa072ec41262b5873b52539ef5aa558a/.github/extensions/kbx-canvas-foundation):
a generic host-SDK canvas extension, not the CLI canvas or a graph-specific
viewer. It persists per-session artifacts keyed by `artifactId`, uses transient
panel instance IDs for routing, and provides a capability-protected loopback
bridge and SSE state updates. Its DAG variant is described as future work.
