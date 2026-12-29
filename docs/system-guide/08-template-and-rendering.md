# 8. Template: loading, representations and viewers

Previous: [7. CLI](07-cli.md) · [Guide index](../system-guide.md) · Next: [9. Extensibility and operations](09-extensibility-and-operations.md)

kbexplorer-template (0.4.2) is the web app and canvas UI: React 19, Fluent UI,
vis-network, marked, mermaid and sql.js, with two entry points (`index.html`
and `canvas.html`) and a `packages/view-kit` workspace for shared view
contracts.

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
reads GitHub at runtime. This hub's showcase builds the template at `v0.4.1` in
local mode with base path `/kbexplorer/`; see
[graph build](../graph-build/README.md).
