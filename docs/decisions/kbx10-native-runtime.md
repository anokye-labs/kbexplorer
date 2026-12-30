# Decision proposal: KBX-10 native runtime and Engine boundary

**Status: Proposed selection; issue #141 remains open and incomplete.** Its
definition of done requires an accepted ADR and an executable spike on
representative hardware. An integrated spike now runs in Windows Sandbox on a
development workstation, which is not representative hardware, so neither
condition is met. Final acceptance is gated on stakeholder confirmation of the exact
reference device, OS build, and input devices.
The product brief was approved on 2026-12-29; it did not approve a runtime or toolkit.
This record chooses a first implementation direction without claiming that the
hardware has been procured or that product gates have passed.

## Context

KBX-10 is a separate, facilitator-led, 10-foot knowledge and brainstorming
application. The approved baseline is one x64 Windows 11 mini-PC connected to a
55-inch 1080p/60 Hz display, operated primarily by a directional wireless
keyboard and pointing device; a handheld remote/air-mouse is an alternate to
test. The deterministic fixture is 10,000 graph nodes and 50,000 relationships,
with up to 500 visible items. KBX-10 must remain usable offline for cached
presentation and must not wrap or depend on the web template. MVP has one
active facilitator/operator; room participants contribute through that
operator, not simultaneous clients.

This decision uses the approved [KBX-10 product brief](https://github.com/anokye-labs/kbexplorer/issues/140)
(artifact #1; no direct artifact URL was provided), [issue #141](https://github.com/anokye-labs/kbexplorer/issues/141),
the [kbexplorer architecture guide](../architecture.md), and the [system guide](../system-guide.md).
The [issue comment on environment simulation and agent context](https://github.com/anokye-labs/kbexplorer/issues/140#issuecomment-8177748679)
also informed the test-environment section. The brief explicitly leaves exact
hardware models, Windows build, input-device models, procurement, and support
ownership unresolved.

## Proposed selection

- **Application runtime:** C# on the .NET 10 LTS line, using the current serviced
  patch at release. Microsoft lists .NET 10 as active LTS through 2028-11-14.
  The first supported target is x64 Windows 11; the minimum supported Windows
  build must be set after the reference build is named.
- **UI toolkit:** WinUI 3 / XAML through the Windows App SDK. Use native XAML
  controls and explicit XY focus navigation, visible focus, and focus
  restoration. Do not use WebView2, DOM/CSS, browser routing, or the web template
  as the primary UI.
- **Engine runtime:** run a pinned, supported Node.js LTS sidecar containing the
  published `@anokye-labs/kbexplorer-engine` package. The package is published
  as v0.2.2 and declares Node `>=22.12`; the current Node 26 LTS line satisfies
  that declared range. Package the current patched Node runtime and Engine
  dependency tree with the app, and verify that exact combination before
  release.
- **Engine transport:** the WinUI process starts and owns one local Engine
  process. The proposed public host protocol is versioned JSON-RPC 2.0 over
  explicitly framed stdio. Stdout carries protocol messages only; diagnostics
  go to stderr. JSON-RPC does not define stream framing, so framing, version
  negotiation, error mapping, cancellation, event ordering, process
  termination, and restart semantics must be specified by the Engine owner.
- **Packaging and updates:** signed x64 MSIX with an App Installer update
  source, separate from the website release. Include the WinUI app, pinned Node
  runtime, host adapter, and Engine package in one installable release. Because
  single-project MSIX supports only one executable, use a Windows Application
  Packaging Project (or an equivalent multi-executable MSIX path) for the
  Engine child process; verify process activation and package identity in the
  installed package. Configure update checks so an unavailable update cannot
  prevent offline use. Roll back by publishing the known-good payload as a new,
  higher-version package and verify that user drafts survive.
- **Native test and agent context:** base automated interaction on Windows UI
  Automation (UIA), not Playwright. Expose stable names, roles, states,
  automation IDs, and a linear accessible route for all primary actions. A
  test-only, access-controlled diagnostic surface may add the selected
  knowledge set, focused item, freshness/offline state, draft/save state,
  Engine/protocol versions, and correlated errors. Capture a screenshot and
  logs on failure. Keep the diagnostic surface replaceable and do not move
  Engine-owned behavior into it.

### Engine ownership contract

`kbexplorer-engine` remains the only owner of source ingestion, graph derivation,
`kg://` identity, relation meaning, and graph queries. Its existing public Node
entry point documents `loadKnowledgeBase` and graph-query helpers; the canonical
data and Source/Provider/Representation contracts remain in
[`@anokye-labs/kbexplorer-core`](https://github.com/anokye-labs/kbexplorer-core).
The native client consumes graph snapshots and query results produced by that
published boundary. It owns native layout, focus, input mapping, and
presentation state, but it does not reimplement graph behavior or write to a
source directly.

**Decision requested from the Engine owner:** confirm whether non-Node clients
should consume an Engine-owned, supported Node process host. This proposal
recommends JSON-RPC 2.0 with one UTF-8 JSON message per newline (NDJSON) over
stdio; the local smoke test does not make this a published contract. If this
boundary is accepted, publish and version the host adapter and schemas, and
specify protocol-version negotiation, supported operations, error mapping,
cancellation, event ordering, process termination/restart, and compatibility
fixtures. If it is rejected, identify the supported published Engine boundary
for native .NET clients instead. Issue searches found no tracked task dedicated
to this protocol decision. Existing [#144](https://github.com/anokye-labs/kbexplorer/issues/144)
tracks the later clean-room Engine-consumption proof, not this contract decision.

The process adapter and its wire schemas must be published and versioned by the
Engine owner, with schemas generated from or kept conformant to the core
contracts rather than independently redefining them in the UI repo. Brainstorm
draft lifecycle, autosave/recovery, and approved import/export are not
established by the Engine package documentation inspected for this decision;
do not ship UI-owned source mutations or claim Engine support until their
published contract and ownership are agreed.

```mermaid
flowchart LR
  UI["WinUI 3 / .NET 10<br/>native presentation, focus, input"]
  Host["Engine-owned Node host<br/>versioned JSON-RPC over framed stdio"]
  Engine["@anokye-labs/kbexplorer-engine<br/>published npm package"]
  Core["@anokye-labs/kbexplorer-core<br/>canonical contracts"]
  UI <-->|"requests / graph results"| Host
  Host --> Engine
  Engine --> Core
```

## Alternatives considered

| Candidate | Assessment against this brief |
|---|---|
| **WinUI 3 / .NET** | Selected for the Windows-only first target: Microsoft recommends it for new Windows desktop apps; XAML documents directional/gamepad/remote focus behavior, and Windows UIA provides the accessibility and automation surface. The integrated spike confirmed that UI Automation can read the running app; an earlier smoke test also inspected its XAML tree. |
| **Avalonia UI** | Strong cross-platform .NET alternative with Windows accessibility support, but cross-platform delivery is not an approved requirement and its custom-rendered controls and controller-input support add validation work. Revisit if a second OS becomes a launch requirement. |
| **Qt Quick** | Strong custom-rendered, cross-platform option; QML's JavaScript is not Node.js, so it does not remove the Engine process boundary. Toolkit/module licensing and another runtime/toolchain are additional decisions without an offsetting need in the approved Windows-first baseline. |
| **Flutter desktop** | Cross-platform and custom-rendered, but introduces Dart and requires separate proof of Windows automation/accessibility behavior. No cross-platform requirement currently offsets that integration cost. |
| **Godot** | Strong controller navigation and custom graphics, but its game-oriented controls and comparatively immature desktop accessibility are a poor default for a readable, accessible knowledge/presentation app. |
| **WebView / browser shell (including Tauri or Electron UI)** | Rejected: it violates the explicit native non-web constraint, regardless of packaging or whether the web page is local. |

Primary references: [WinUI 3](https://learn.microsoft.com/en-us/windows/apps/winui/winui3/),
[gamepad and remote interactions](https://learn.microsoft.com/en-us/windows/apps/develop/input/gamepad-and-remote-interactions),
[WinApp UI Automation](https://learn.microsoft.com/en-us/windows/apps/dev-tools/winapp-cli/ui-automation),
[single-project MSIX limits](https://learn.microsoft.com/en-us/windows/apps/windows-app-sdk/single-project-msix),
[App Installer update settings](https://learn.microsoft.com/en-us/windows/msix/app-installer/update-settings),
[.NET support policy](https://dotnet.microsoft.com/en-us/platform/support/policy/dotnet-core),
[Node.js release schedule](https://nodejs.org/en/about/previous-releases),
[Avalonia Windows accessibility and focus](https://docs.avaloniaui.net/docs/platform-specific-guides/windows)
and [directional focus](https://docs.avaloniaui.net/docs/input-interaction/focus),
[Qt accessibility](https://doc.qt.io/qt-6/qaccessible.html),
[Qt QML JavaScript host environment](https://doc.qt.io/qt-6.8/qtqml-javascript-hostenvironment.html)
and [licensing](https://doc.qt.io/qt-6/licensing.html),
[Flutter accessibility](https://docs.flutter.dev/ui/accessibility/assistive-technologies),
[Godot application accessibility](https://docs.godotengine.org/en/latest/tutorials/ui/creating_applications.html),
and [JSON-RPC 2.0](https://www.jsonrpc.org/specification).

## Executable spike and evidence

An earlier smoke test checked the toolchain, UI Automation and the Engine import
separately. A throwaway integrated spike now replaces it: one signed x64 MSIX
(147 MB) holding a WinUI 3 app on Windows App SDK 2.7.2, Node 26.3.0, a small
JSON-RPC host around the published Engine v0.2.2, and two knowledge sets: a
generated fixture of exactly 10,000 nodes and 50,000 relationships, and
kbexplorer's own public content (578 nodes, 1,226 relationships). This repository holds no
application code, so the spike, its scripts and the recorded runs are in
[anokye-labs/kbx-10#1](https://github.com/anokye-labs/kbx-10/pull/1). Its host adapter is a test
harness, not a proposed public contract, and a release needs the current patched
Node, not 26.3.0.

A script installs the package in a fresh, offline Windows Sandbox, sends real
key events, reads the app through UI Automation and a test-only state file, takes
screenshots, and removes the Sandbox. The test certificate is trusted only inside
the Sandbox. On 2026-12-29 the current code passed all 31 main checks on the
fixture, in two runs, and all 21 checks on the public content. The checks cover
behavior only. Times are recorded beside them and never decide a pass, so passing
does not mean that any product gate below was met. The host adapter has its own
19 tests, outside those totals: 17 pass, and 2 are expected failures for the two
Engine issues described below. The app:

- installs and runs with no network and no Node on the machine, and loads no
  browser module;
- keyboard only: move, open, follow a relationship, go back to the same place, add
  ideas;
- replaces a crashed Engine in 3.0 to 4.2 s, without interrupting someone who is
  typing;
- replaces a stuck Engine in 8.0 to 8.7 s. The app waits 5 s for a reply before it
  treats the Engine as stuck, and the rest is restart and reload. That 5 s is the
  spike's own setting, not an approved limit on recovery time;
- after a forced stop, leaves no Engine process and restores every idea, the
  half-typed one and the place in 4.0 to 5.4 s. The check waits for an autosave
  first, so up to 4 s of newer typing could still be lost;
- keeps a copy of every unreadable draft, never saves over one that it could not
  copy, and says so on screen.

The ranges above and in the gates table cover all runs so far, including earlier
versions of the spike, unless they say otherwise.

**What this does not show.** The host was a Ryzen 9 5950X with an RTX 5090, far
faster than a mini-PC. The Sandbox used a remote display at 3050x1668, not 1080p.
Physical devices, viewing distance, contrast, a screen reader, pointer or remote
input, suspend and resume, update and rollback, long sessions and participants
were not tested.

**How it compares with the web explorer.** The spike now has a native map with
icons, names, topic colors and typed relationship lines, and a native reading view
with formatted text and links. [Screenshots](https://github.com/anokye-labs/kbx-10/tree/main/spikes/141-native-runtime#what-it-looks-like)
are in the spike. This shows that native controls can draw a readable map and a
formatted page from the same content. It does not show parity, and no user has
compared them. The spike has no search screen, cards, filters, zoom, themes,
pictures or diagrams, and it does not load issues, pull requests, people or
Wikipedia pages. Each web screen has to be rebuilt, not reused.

What the spike taught us:

- **View rebuilds are the main performance risk.** Rebuilding a 500-item view
  first caused a stall over 100 ms on every return, up to 514 ms, on this fast
  machine. Reusing the shapes cut the longest frame while navigating to 55 ms. The
  richer map raised it again, to between 97 and 159 ms over twelve runs.
- **Following a relationship is inside its 100 ms limit only with almost no room.**
  Seven runs took 78 to 187 ms at p95, and three were over. The Engine typically
  used about 23 ms of each step, because `subgraph()` reads the whole graph on
  every call ([engine#97](https://github.com/anokye-labs/kbexplorer-engine/issues/97)).
  With an index built once in the spike's host, five runs took 50 to 72 ms to a
  small topic. Topics with 89 and 500 items took 90 to 99 ms. Two of the slow runs
  are not fully explained, and the host is a shared desktop with other programs
  running.
- **500 items are unlikely to fit a 36 px label each at 1080p.** This is reasoning,
  because nothing ran at 1080p. The spike draws up to 40
  items in full, as the web version does, and the rest as dots. A scrolling list
  carries the words. Map names are 24 px and appear only where they fit, so they
  miss the 36 px gate. The exploration design in
  [#146](https://github.com/anokye-labs/kbexplorer/issues/146) needs to settle this.
- **The Engine takes 2.7 to 4.8 s to load this fixture** and cannot cancel a load.
  The only way to stop one is to end the process, so a separate process is useful
  as well as necessary.
- **The published Engine leaves gaps that a native app has to fill.** The spike
  filled these itself, and a product should not. This list covers only gaps the
  spike filled; it is not every known Engine gap:
  - No function turns a manifest's raw configuration into its config type.
  - Relation names are published, but not their labels, colors or line styles.
  - Safe text is published as HTML, which native controls cannot show. The spike
    parses the raw Markdown instead.
  - `subgraph()` reads the whole graph on every call.
  - `related()` returns the top 12 only, and its result does not say so.
- **The app adds no access rules.** Who can see content follows from who has
  access to the repository. The Engine also has an `access` setting for single
  items, and it misses two ways of writing it
  ([#66](https://github.com/anokye-labs/kbexplorer-engine/issues/66),
  [#70](https://github.com/anokye-labs/kbexplorer-engine/issues/70)). The spike
  reproduced both. Whether that matters for KBX-10 is a decision for its owner.

Windows Sandbox works for repeatable local tests of behavior and recovery. It
could not measure frame pacing here, because its remote display ran near 30 Hz.
Running it in CI is untested.

### Separate local integration smoke

A separate temporary WinUI app targeting `net10.0-windows10.0.26100.0` / x64
started Engine 0.2.5 in a persistent Node child process. The Node host loaded
the local kbexplorer repository into `56` nodes and `57` edges and emitted a
readiness event containing those counts. `winapp ui` invoked the native
`QueryEngine` control through UI Automation; the UI displayed
`Engine query completed: readme | README`. Process inspection confirmed the
Node child was a direct child of the WinUI process. A signed local Debug MSIX
for this temporary app was produced at `65,611,407` bytes.

This separate smoke exercises the native process boundary and UIA on the
development machine only. It does not verify packaged installation, a bundled
Node runtime or Engine dependency tree, update/rollback, target-device
performance, representative layout, keyboard/remote input, accessibility,
offline behavior, or real-device lifecycle. It does not make the ADR accepted;
the Sandbox results and ranges above refer to the other spike.

## Required product gates

Run on the named reference hardware with a packaged build and the approved
fixture. Record device/OS/build, fixture, run count, and percentile method:

| Gate | Approved threshold | Evidence in this spike |
|---|---|---|
| Cold start | p95 <= 8 s over 20 cold launches. | Not tested to this standard: first launches in Sandbox took 4.6 to 6.7 s, one per run; warm relaunches took 3.6 to 5.6 s. Needs 20 cold launches on the device. |
| First usable view | <= 10 s; first interaction must not wait on full-graph layout. | Sandbox: 4.6 to 6.7 s to a focused, usable list, which waits for the Engine load. |
| Input response | p95 <= 100 ms for focus/navigation, detail open/close, and idea addition, with >=100 actions per operation. | **Borderline.** Sandbox, two runs of the current code, 101 to 206 actions each, p95: focus 36 ms, open 55 ms, close 37 ms, idea 33 ms, following a relationship to a small topic 65 and 72 ms. On earlier versions with the same index, following to larger topics took 90 to 99 ms, 100 actions each. **Three of seven runs before the index were over the limit, at up to 187 ms.** On real content, the first long page took 219 ms to its first frame, and the first follow after launch took 296 ms. Timed from the key reaching the app to the next XAML frame, so queued time and the display are excluded. |
| Frame pacing | At 1080p/60 Hz with 500 visible items: p95 <= 16.7 ms and p99 <= 33.3 ms during a scripted five-minute scenario. | Not measurable in Sandbox: its remote display runs near 30 Hz (median 31 ms). |
| Usability | At least 4/5 first-time participants complete both journeys without rescue; zero critical failures; at least five participants across two sessions. | Not run; participants and reference device unavailable. |
| Session reliability | Three 30-minute target-device sessions; include a network interruption and forced termination; restore the last autosaved draft within 10 s. Draft autosave interval <= 5 s. | No 30-minute session run. In Sandbox, a forced stop restored the draft in 4.0 to 5.4 s; autosave runs every 4 s. |
| Legibility/accessibility | At 1080p/10 ft, primary labels >=36 px equivalent, headings >=48 px; contrast >=4.5:1 normal text and >=3:1 large text/essential non-text controls; keyboard-only and screen-reader completion. | List labels are 36 px and the page title is 52 px. **These miss the gate:** map names (24 px), buttons in the reading view (30 to 32 px) and headings inside the text (35 to 46 px). The main journey works by keyboard in Sandbox. Distance, contrast and screen reader not tested. |
| Native boundary | Named physical device; no browser-hosted UI; domain operations use published Engine contracts. | Packaged and working in Sandbox with no browser module loaded and only published Engine exports. The process host is throwaway, and no physical device was used. |

## Possible extension: hosted live sessions

KBX-10 could later join a hosted live session with several people. **This is not
proposed for approval here, and it conflicts with the approved brief**, which has one active operator and no simultaneous clients. Adopting
it needs a change to the brief, plus decisions on identity, permissions, hosting and
data retention.

It would not change the native UI, the local Engine or offline presenting. A hosted
service is compatible with the native-only rule; a web view showing a hosted page is
not. The session would sit beside knowledge reading, not replace it:

```mermaid
flowchart LR
  UI["KBX-10 native UI"] --> K["Knowledge reading<br/>local Engine, works offline"]
  UI -. "only if approved" .-> S["Live session<br/>who is here, current item, ideas"]
  S -.-> H["Hosted session service"]
```

| Candidate | Finding |
|---|---|
| **ASP.NET Core SignalR** | Best fit if people add and vote on separate ideas. It has a [supported .NET client](https://learn.microsoft.com/en-us/aspnet/core/signalr/dotnet-client), but mainly moves messages. It can replay a limited buffer after a brief drop; the order of changes, catching up after a longer one, storage and permissions would be ours to build. |
| **Yjs with YDotNet** | Better fit if people edit the same content or edit offline and merge. [YDotNet](https://github.com/y-crdt/ydotnet) calls itself early, and we found no ready-made .NET network client. |
| **Fluid Framework** | Describes the experience well but is a poor fit. Its [FAQ](https://fluidframework.com/docs/faq) says every client must run the same code, so this app would have to host it in a JavaScript runtime such as Node and bridge it to the UI. [Azure Fluid Relay retires on 2027-06-02](https://learn.microsoft.com/en-us/azure/azure-fluid-relay/overview/overview), so we would also run the service ourselves. |

This is desk research; nothing here was built. Two answers decide it: is a live
session in the first version, and do people add separate ideas or edit the same
content?

## Decisions and work that remain blocked

The architecture direction is actionable, but the issue's accepted-brief
precondition for a final ADR and device validation is not yet met. A stakeholder
must name and confirm availability/support ownership for the exact mini-PC,
Windows 11 edition/build, display model, wireless keyboard, pointing device,
and alternate remote/air-mouse. A local development machine cannot be assumed
to equal that reference.

The Engine owner must publish the process-host/protocol contract and decide
where brainstorm draft/autosave/recovery/export behavior lives. The spike's own
harness does not settle either. The product owner must approve the runtime, package/update
path, minimum Windows build, and the draft-retention/rollback policy. Follow-on
implementation must then run the packaged vertical slice and every gate above
on the named device; simulated tests cannot prove physical-distance legibility
or target-device performance.
