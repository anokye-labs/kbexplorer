# 7. CLI internals

Previous: [6. Search](06-search.md) · [Guide index](../system-guide.md) · Next: [8. Template and rendering](08-template-and-rendering.md)

`@anokye-labs/kbx` 0.2.1 is the operational entry point: onboarding, content
generation, graph checks, search indexing, and the agent-facing servers.
Dependencies: Core, Engine `^0.1.1`, search `^0.1.1`, rich-markdown `^0.1.3`,
`@modelcontextprotocol/sdk`, `yaml`.

![CLI surfaces](diagrams/cli-surfaces.svg)

## Commands

Dispatch is a plain table in
[`cli.ts`](https://github.com/anokye-labs/kbexplorer-cli/blob/639938425d18daf1c9bd3b3a6215ae40decaedd6/src/cli.ts).

| Group | Commands |
|---|---|
| Setup and upkeep | `init`, `update`, `doctor`, `plugin` (`install`/`share`/`resolve`) |
| Content | `generate` (runs a Copilot agent step), `scaffold`, `derive` (`.docx`/prose → `*.jsonld`) |
| Build | `dev`, `build`, `manifest` |
| Graph quality | `links`, `audit`, `validate`, `graph` (`validate`/`assess`/`derive`/`compare`/`enrich`), `affected` |
| Sources | `connect` (persist the cross-source connection layer under `.kbx/connection/`), `sync` (drift and reconcile) |
| Search and explore | `search-index`, `search`, `explore` |
| Agents | `mcp` |

There is no `search-serve` command; run the search package's server directly
([chapter 6](06-search.md#optional-http-server)).

Graphs are built through the Engine (`loadKnowledgeBase` / `buildManifest`).
`kbx build` writes the manifest, runs `vite build` in the template checkout, and
adds a `404.html` copy for static hosting.

## Affordances: one action layer

Interactive surfaces share a registry of **affordances**
([`src/affordances/`](https://github.com/anokye-labs/kbexplorer-cli/tree/639938425d18daf1c9bd3b3a6215ae40decaedd6/src/affordances)):

| Kind | Operations |
|---|---|
| Read | `query_node`, `graph_neighbors`, `trace`, `search`, `llm_context`, `audit`, `affected` |
| Change (jobs) | `derive`, `preview_changes`, `start_generate`, `get_job_status`, `cancel_job`, `apply_changes`, `create_pr` |

**Consent** is required for actions in the write and sample classes (for example
`derive`, `start_generate`, `cancel_job`, `apply_changes`, `create_pr`); a
`readOnlyWhen` predicate can exempt a call that is read-only. The gate fails
closed.

## Delivery adapters

- **Copilot extension** (`src/extension/tools.ts`) exposes the registry as tools.
- **Canvas server** (`src/extension/canvas-server.ts`) listens on
  `127.0.0.1` on an ephemeral port:
  `GET /`, `/manifest`, `/manifest/slice?ids=`, `/events` (SSE);
  `POST /search`, `/chat-intent`, `/affordance/<name>`.
- **MCP server** (`kbx mcp`, `src/mcp/`) is **stdio only**. Consent is obtained
  by MCP elicitation, or pre-granted with `--allow` / `KBX_MCP_CONSENT=allow`.

## Template relationship

The template is not an npm dependency. `kbx init` adds it as a git submodule
(`.kbx`) or a vendored copy (`--vendor`), with `--template` and `--ref` to
choose a fork or a pinned tag. `kbx update` refreshes it.
