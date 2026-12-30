# Decision proposal: KBX-10 native runtime and Engine boundary

**Status: Proposed selection; issue #141 remains open and incomplete.** Its
definition of done requires an accepted ADR and an executable spike on
representative hardware. This proposal and local smoke tests satisfy neither
condition. Final acceptance is gated on stakeholder confirmation of the exact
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
  as v0.2.1 and declares Node `>=22.12`; the current Node 26 LTS line satisfies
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
| **WinUI 3 / .NET** | Selected for the Windows-only first target: Microsoft recommends it for new Windows desktop apps; XAML documents directional/gamepad/remote focus behavior, and Windows UIA provides the accessibility and automation surface. The local spike confirmed that WinUI UIA and XAML diagnostics can inspect a running app. |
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

The repository is documentation/showcase-only, so the spike was generated and
built under the system temporary directory rather than adding application code
here. Using WinApp CLI 0.9.0, a stock WinUI NavigationView app targeting
`net10.0-windows10.0.26100.0` / x64 was built with .NET SDK 10.0.401, launched
with package identity, and packaged as a signed 31.2 MB test MSIX. `winapp ui
inspect` exposed native UIA roles/names and `winapp ui invoke About` navigated
the app. `winapp devtools inspect` exposed the XAML tree and source locations.
Separately, Node 26.3 imported the published Engine package v0.2.1; a
PowerShell/.NET parent sent a newline-framed JSON-RPC request to a Node child
process, and the child's `getNode` query returned the fixture node over stdout.

As a later local integration smoke, a temporary WinUI app targeting
`net10.0-windows10.0.26100.0` / x64 started Engine 0.2.5 in a persistent Node
child process. The Node host loaded the local kbexplorer repository into
`56` nodes and `57` edges and emitted a readiness event containing those counts.
`winapp ui` invoked the native `QueryEngine` control through UI Automation;
the UI displayed `Engine query completed: readme | README`. Process inspection
confirmed the Node child was a direct child of the WinUI process. A signed
local Debug MSIX for this temporary app was produced at `65,611,407` bytes.

This integration exercises the native process boundary and UIA on the current
development machine only. It does not verify packaged installation, a bundled
Node runtime or Engine dependency tree, update/rollback, target-device
performance, representative layout, keyboard/remote input, accessibility,
offline behavior, or real-device lifecycle. It does not make the ADR accepted.

This is a toolchain/UIA/package smoke test, **not** the integrated KBX-10
vertical slice: the stock app has no 10,000-node fixture and does not launch the
Engine child. The stdio harness is throwaway code, not an Engine-owned host
adapter or public protocol implementation. The MSIX contains the sample UI
executable, not the Node sidecar. The stock template exposed no focused element
at initial inspection; attempts to send keyboard input were refused because the
window could not be brought to the foreground, so real keyboard focus behavior
remains unverified. The local host reported x64 Windows build 26340; its model,
display, physical viewing distance, keyboard, pointing device, and Windows
release support status were not established. No target-device, participant,
accessibility, update/rollback, or product performance gate is claimed as
passed.

WinApp CLI UIA/XAML inspection is a promising development driver, not a
production dependency; the CLI is in public preview. The `wsb` Windows Sandbox
CLI is present, but no sandbox was started. Isolation, deterministic fixture
reset, UIA operation inside the sandbox, and CI suitability therefore remain
unverified. Do not treat Sandbox or Copilot computer use as selected by this
ADR.

## Required product gates

Run on the named reference hardware with a packaged build and the approved
fixture. Record device/OS/build, fixture, run count, and percentile method:

| Gate | Approved threshold | Evidence in this spike |
|---|---|---|
| Cold start | p95 <= 8 s over 20 cold launches. | Not measured. |
| First usable view | <= 10 s; first interaction must not wait on full-graph layout. | Not measured; stock shell only. |
| Input response | p95 <= 100 ms for focus/navigation, detail open/close, and idea addition, with >=100 actions per operation. | UIA invocation worked; no latency timings or physical input test. |
| Frame pacing | At 1080p/60 Hz with 500 visible items: p95 <= 16.7 ms and p99 <= 33.3 ms during a scripted five-minute scenario. | Not measured; no graph fixture. |
| Usability | At least 4/5 first-time participants complete both journeys without rescue; zero critical failures; at least five participants across two sessions. | Not run; participants and reference device unavailable. |
| Session reliability | Three 30-minute target-device sessions; include a network interruption and forced termination; restore the last autosaved draft within 10 s. Draft autosave interval <= 5 s. | Not run; no brainstorming contract or integrated app. |
| Legibility/accessibility | At 1080p/10 ft, primary labels >=36 px equivalent, headings >=48 px; contrast >=4.5:1 normal text and >=3:1 large text/essential non-text controls; keyboard-only and screen-reader completion. | UIA tree inspection only; no physical-distance, contrast, keyboard, or screen-reader validation. |
| Native boundary | Named physical device; no browser-hosted UI; domain operations use published Engine contracts. | WinUI shell and Engine npm import were tested separately; packaged process boundary not implemented. |

## Decisions and work that remain blocked

The architecture direction is actionable, but the issue's accepted-brief
precondition for a final ADR and device validation is not yet met. A stakeholder
must name and confirm availability/support ownership for the exact mini-PC,
Windows 11 edition/build, display model, wireless keyboard, pointing device,
and alternate remote/air-mouse. A local development machine cannot be assumed
to equal that reference.

The Engine owner must publish the process-host/protocol contract and decide
where brainstorm draft/autosave/recovery/export behavior lives before the
integrated spike. The product owner must approve the runtime, package/update
path, minimum Windows build, and the draft-retention/rollback policy. Follow-on
implementation must then run the packaged vertical slice and every gate above
on the named device; simulated tests cannot prove physical-distance legibility
or target-device performance.
