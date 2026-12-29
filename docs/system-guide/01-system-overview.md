# 1. System overview

[Guide index](../system-guide.md) · Next: [2. Contracts and graph model](02-contracts-and-graph-model.md)

KBX turns a **system of record** (a GitHub repository, a local checkout, or a
pre-built manifest) into a typed **knowledge graph**, then renders, searches and
acts on that graph from several surfaces: a web app, a Copilot canvas, a
terminal, and an MCP server.

It is a set of repositories, not a monorepo. Each package has one job, and the
dependency arrows point toward one small contract package.

## Package topology

![KBX package dependency topology](diagrams/package-topology.svg)

| Repository | npm package | Role | Depends on (KBX only) |
|---|---|---|---|
| [kbexplorer-core](https://github.com/anokye-labs/kbexplorer-core) | `@anokye-labs/kbexplorer-core` | Types, interfaces and pure helpers. No runtime dependencies. | — |
| [kbexplorer-engine](https://github.com/anokye-labs/kbexplorer-engine) | `@anokye-labs/kbexplorer-engine` | Sources, built-in providers, orchestration, graph build, access gate, optional SQLite cache | core, rich-markdown |
| [kbexplorer-provider-rich-markdown](https://github.com/anokye-labs/kbexplorer-provider-rich-markdown) | `@anokye-labs/kbexplorer-provider-rich-markdown` | Loadable provider for rich Markdown documents | core |
| [kbexplorer-search](https://github.com/anokye-labs/kbexplorer-search) | `@anokye-labs/kbexplorer-search` | Unit extraction, BM25 and vector indexes, optional HTTP server | core |
| [kbexplorer-cli](https://github.com/anokye-labs/kbexplorer-cli) | `@anokye-labs/kbx` | `kbx` commands, affordance registry, canvas server, MCP server | core, engine, search, rich-markdown |
| [kbexplorer-template](https://github.com/anokye-labs/kbexplorer-template) | (app, not a library) | React web app and canvas UI, viewers, representation targets | core, engine, rich-markdown, view-kit; devDependency on kbx |
| [view-kit](https://github.com/anokye-labs/kbexplorer-template/tree/1cc6fa4aaf0af2b1f0eaa9c619a0d63c74d98519/packages/view-kit) (workspace in the template repo) | `@anokye-labs/kbexplorer-view-kit` | React render contract for viewers and block renderers | core |
| [kbexplorer](https://github.com/anokye-labs/kbexplorer) | — | This hub: system documentation and the showcase deployment | checks out template in CI |

The template repository has further private workspaces (`template-contracts`
and three presentation scaffolds) that the diagram omits; see
[template workspaces](08-template-and-rendering.md#workspace-packages).

The template and CLI reference each other: the template's devDependency on
`@anokye-labs/kbx` supplies commands such as `kbx manifest`, run by its
`prebuild` script.

Two relationships are **not** npm dependencies:

- The CLI installs the template into a host repository as a git submodule
  (`.kbx`) or a vendored copy. `kbx dev` and `kbx build` run Vite in that
  checkout.
- The hub's showcase workflows check out the template at a pinned tag
  (`v0.4.2` at the time of writing) and build it against this repository.

## Dependency direction rules

1. **Core imports no KBX package.** Everything else may import Core.
2. **Engine never imports Representation code.** It returns a `KBGraph`; the UI
   decides what to draw.
3. **Search depends only on Core.** It takes a `KBGraph` as input; whoever
   calls it (the CLI) builds that graph with the Engine.
4. **Template and CLI are the composition roots** that combine Engine with UI,
   search and agent surfaces.

## The four conceptual layers

The [architecture overview](../architecture.md) describes the system as
**Sources → Providers → Engine → Representation**. The packages map onto it:

| Layer | Question it answers | Code lives in |
|---|---|---|
| Source | Where does the record come from, and what can be done with it? | Core `Source`/`Resource` contract; Engine `RepoSource` adapters |
| Provider | Which nodes does this record produce? | Core `GraphProvider` contract; Engine built-ins; external modules |
| Engine | How are provider outputs combined into one graph? | kbexplorer-engine |
| Representation | Who consumes the graph? | Template targets; Search; CLI affordances |

![Data and type flow](diagrams/data-flow.svg)

## Reading order

Chapter 2 defines the shared vocabulary. Chapters 3–5 follow data into the
graph. Chapters 6–8 follow the graph out to search, the CLI and the UI.
Chapter 9 covers extension points, trust boundaries and known gaps.
