# 7. CLI internals

Previous: [6. Search](06-search.md) · [Guide index](../system-guide.md) · Next: [8. Template and rendering](08-template-and-rendering.md)

`@anokye-labs/kbx` 0.2.1 is the operational entry point: onboarding, content
generation, graph checks, search indexing, and the agent-facing servers.
Dependencies: Core, Engine `^0.1.1`, search `^0.1.1`, rich-markdown `^0.1.3`,
`@modelcontextprotocol/sdk`, `yaml`.

The npm package exposes a `kbx` binary, not a library `exports` map. Its
source-level helpers are integration seams, not a promised package import API.
Sources in this chapter are pinned to CLI revision
[`31d85f5`](https://github.com/anokye-labs/kbexplorer-cli/tree/31d85f5c53b513d74c2f4ab236f6e1d920105617).
For the repository's own guide, see
[CLI system internals](https://github.com/anokye-labs/kbexplorer-cli/blob/main/docs/system-internals.md).

![CLI surfaces](diagrams/cli-surfaces.svg)

## Commands

Dispatch is a plain table in
[`cli.ts`](https://github.com/anokye-labs/kbexplorer-cli/blob/31d85f5c53b513d74c2f4ab236f6e1d920105617/src/cli.ts).
The dispatcher passes remaining arguments to each handler. No command or
top-level `--help` prints usage and exits 0; unknown commands exit 1. Parsing,
options and exit handling vary by command.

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

`graph validate`, `assess`, `derive`, `compare` and `enrich` are distinct
from the top-level `validate` and `derive` commands. Graph validation exits
nonzero on errors; assessment is informational unless `--gate` fails.
`connect --check` and `sync --check` check for drift without writing.

## Graph construction and composite ingestion

[`buildEngineGraph`](https://github.com/anokye-labs/kbexplorer-cli/blob/31d85f5c53b513d74c2f4ab236f6e1d920105617/src/lib/engine-graph-builder.ts)
resolves content from an explicit override, `VITE_KB_PATH`, `.env.kbx`, then
`content`. It reads content `config.yaml`/`config.yml` before root
`config.yaml`, creates a `FileSystemSource` and calls the Engine loader. If
content is absent, it scans the source root as content. The separate CLI
`loadGraph` projection normalizes nodes and builds undirected adjacency;
its navigation is not an alias for Engine graph navigation.

[`loadCompositeKnowledgeBase`](https://github.com/anokye-labs/kbexplorer-cli/blob/31d85f5c53b513d74c2f4ab236f6e1d920105617/src/lib/composite-ingest.ts)
is a different path, not implicit in every Engine load or search index. It
imports and checks Core-style providers, resolves dependency levels with
bounded concurrency, and unions source-qualified fragments including edges.
Defaults are fail-fast and concurrency one; optional budgets and a graph store
can be supplied. The merge retains source-qualified collisions rather than
conflating identities. `connect` separately computes connection, conflation
and precedence artifacts and respects human overrides; composite ingestion
does not automatically invoke it.

## Manifest and terminal explorer

[`kbx manifest`](https://github.com/anokye-labs/kbexplorer-cli/blob/31d85f5c53b513d74c2f4ab236f6e1d920105617/src/commands/manifest.ts)
uses Engine `buildManifest` with a filesystem source, remote GitHub source
(`--repo`) or local source augmented with remote work data (`--augment`).
`--check` compares a fresh snapshot without writing, excluding generated time,
tree and live GitHub fields.

`dev` and `build` first run the installed Template's manifest script and only
fall back to the Engine-backed builder if that script is missing or fails.
Manifest failures are warned about while Vite is still started. `dev` watches
existing host paths unless `--no-watch`; `build` writes `dist/kb` for a host
repository and attempts a `404.html` copy. See
[`dev.ts`](https://github.com/anokye-labs/kbexplorer-cli/blob/31d85f5c53b513d74c2f4ab236f6e1d920105617/src/commands/dev.ts)
and [`build.ts`](https://github.com/anokye-labs/kbexplorer-cli/blob/31d85f5c53b513d74c2f4ab236f6e1d920105617/src/commands/build.ts).

`explore` builds an Engine graph from filesystem, manifest or GitHub and
presents it in a terminal. `view current` and `view subgraph` use radii 1 and
2; its search tries `.search` with OpenAI then falls back to case-insensitive
id/title matching. Its `emit json-ld` is a lightweight projection, not the
canonical derived JSON-LD artifact. See
[`explore.ts`](https://github.com/anokye-labs/kbexplorer-cli/blob/31d85f5c53b513d74c2f4ab236f6e1d920105617/src/commands/explore.ts).

For index/query options and configuration precedence, see
[CLI search configuration](06-search.md#cli-configuration-and-artifacts).

## Affordances: one action layer

Interactive surfaces share a registry of **affordances**
([`src/affordances/`](https://github.com/anokye-labs/kbexplorer-cli/tree/31d85f5c53b513d74c2f4ab236f6e1d920105617/src/affordances)):

| Kind | Operations |
|---|---|
| Read | `query_node`, `graph_neighbors`, `trace`, `search`, `llm_context`, `audit`, `affected` |
| Change (jobs) | `derive`, `preview_changes`, `start_generate`, `get_job_status`, `cancel_job`, `apply_changes`, `create_pr` |

**Consent** is required for actions in the write and sample classes (for example
`derive`, `start_generate`, `cancel_job`, `apply_changes`, `create_pr`); a
`readOnlyWhen` predicate can exempt a call that is read-only. The gate fails
closed.

An affordance declares its input/output descriptors and execute function;
`executeAffordance` validates input, enforces consent and dispatches. Typed
errors include invalid input, missing artifact, not found and consent failures.
The MCP and extension adapters derive their tool surfaces from this registry;
adding an action requires a contract and handler rather than separate
adapter-specific implementations.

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
