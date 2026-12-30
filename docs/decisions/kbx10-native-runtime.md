# Decision proposal: KBX-10 native runtime and how it reads KBX knowledge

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
- **Knowledge:** KBX-10 reads a finished graph from a file. It is one more
  [Representation](../architecture.md#layer-4--representation) of the same `KBGraph`
  that the website draws. It does not run the Engine or Node. The Engine stays a
  library. This changes the approved boundary gate, so the product owner decides. See [How KBX-10 gets its knowledge](#how-kbx-10-gets-its-knowledge).
- **Packaging and updates:** signed x64 MSIX with an App Installer update source,
  separate from the website release. The app is one executable, so a single-project
  MSIX is enough. Knowledge is updated separately from the app. Configure update
  checks so an unavailable update cannot prevent offline use. Roll back by publishing
  the known-good payload as a new, higher-version package and verify that user drafts
  survive.
- **Native test and agent context:** base automated interaction on Windows UI
  Automation (UIA), not Playwright. Expose stable names, roles, states,
  automation IDs, and a linear accessible route for all primary actions. A
  test-only, access-controlled diagnostic surface may add the selected
  knowledge set, focused item, freshness/offline state, draft/save state,
  app, Engine and graph file versions, and correlated errors. Capture a screenshot
  and logs on failure. Keep the diagnostic surface replaceable.

## How KBX-10 gets its knowledge

**An earlier version of this proposal asked the Engine to own a Node process with a
JSON-RPC protocol for the app. That was wrong, and it is withdrawn.** It would have
given a library a process, a transport and a lifecycle that only one consumer needs.

### Why the Engine stays a library

The Engine turns a source into a graph. It has no UI, no server and no lifecycle, and
its callers choose the source, configuration, storage and policy. That is why the same
code serves very different programs:

| Program | Who runs the Engine | What the program adds |
|---|---|---|
| Website | The page itself, from a baked manifest or from GitHub | Screens, routes, styles |
| `kbx` commands | The CLI, on demand | Arguments, files, output |
| MCP server | The CLI process | Transport, consent |
| Canvas | The page, from the manifest baked into its build, and the CLI's Node process again for agent actions | Agent actions and events |
| Search index | `kbx search-index`, ahead of time | The index files |

Search is the closest precedent. The Engine runs once, ahead of time, and a separate
program reads the result. The
[one-way dependency rule](../architecture.md#the-one-way-dependency-rule) says the same
thing in general: a Representation draws a finished graph and never imports the Engine.

### The decision for the product owner

Two options are workable. The Engine stays an unchanged library in both. In option B the
build calls it. In option E KBX-10 calls it.

| | **B. Read a finished graph file (recommended)** | **E. Run the Engine inside KBX-10** |
|---|---|---|
| What it means | Knowledge is prepared elsewhere. The app opens the finished graph. | The app runs the published Engine on the device and builds the graph from a manifest. |
| Speed | A small reader program opened the large fixture in about 0.7 to 1.1 s. | First view took 4.6 to 6.7 s on a very fast desktop, against limits of 8 s and 10 s. A mini-PC could miss them. That is an inference, not a measurement. |
| What the app carries | Its own neighbor lookup | An Engine runtime, in one of the two forms below |
| How far it is | Not yet tried in the app. Needs the graph file to be defined and written first. | Built and tested in the spike with Node, including crash recovery, but not on the reference device. |
| The approved brief | **Changes it.** See below. | Meets the boundary gate as written. |

**Both options need someone to prepare and deliver content.** Option E could avoid that
only by reading GitHub live from the room PC. That needs a network, sign-in for private
repositories, and custom providers running on that PC.

**Option E has two forms:**

- **A Node process beside the app.** This is what the spike did. It adds 137 MB before
  compression, a private protocol, and handling for a crashed or stuck process.
- **The Engine in a JavaScript runtime inside the app**, with no Node, second process or
  protocol. A throwaway .NET program on 2026-12-30 ran the published Engine 0.2.2 this way
  with [ClearScript](https://github.com/ClearFoundry/ClearScript), whose V8 library is 30 MB. It
  loaded the 578 public items in 0.8 s and the large fixture in 5.6 to 5.9 s, and all 50
  sampled neighborhoods in each matched. The Engine's own neighbor lookup took 96 to
  116 ms at p95 on the large fixture, so the app would still need an index. That runtime
  has no `fetch`, so providers that use the network would need it supplied. A crash in V8
  would take the app down with it. It has not been tried in the KBX-10 app.

**What option B changes.** The brief and epic
[#139](https://github.com/anokye-labs/kbexplorer/issues/139) ask KBX-10 to show that a
native app can use the published Engine, without copying its logic. With option B:

- KBX-10 would show that a native app can work from the graph the Engine produces, not
  that the Engine runs inside one. The spike has already shown part of the second: a
  native app used the published Engine, though not on the reference device.
- The app would find an item's neighbors itself. The Engine also offers that, as
  `subgraph()`. The website already finds neighbors from the edges, and shared test
  files would check the app's answers against the Engine's.

Option B is recommended because nothing in the brief needs graphs built on the device. It
opens faster, and a shared room screen has fewer parts that can fail. The lighter form of
option E is a fair second choice. It is the better one if running the Engine inside a
native app matters more than speed and simplicity.

### Options that do not work

| Option | Why not |
|---|---|
| **A. Read `repo-manifest.json`** | It holds source text, not a graph. KBX-10 would have to rebuild providers, identity and relationships in C#, which copies the Engine. |
| **C. Use `kbx mcp`** | Made for agents. Every graph call rebuilds the graph, too slow for a 100 ms step. `graph_neighbors` gives no relationship types, no tool lists all items or topics, and the graph leaves out the file tree and GitHub work items. It also needs Node and a checkout on the device. |
| **D. Use `kbx explore`** | Each call starts Node and rebuilds the graph. As a one-time export it drops most item fields, and it ignores the site's configuration, so its topic names and colors and its added providers are missing. |
| **JSON-LD export** | The website's holds titles and untyped links, with no text or topics. The one in `kbx explore` holds titles and topics, with no text or links. |

### How option B works

```mermaid
flowchart LR
  S["Any source and provider"] --> E["Engine, still a library<br/>run by the build"]
  E --> F["Graph file<br/>KBGraph and a small header"]
  F --> K["KBX-10<br/>native reader, works offline"]
  E --> W["Website, canvas, search, MCP<br/>unchanged"]
```

**The app owns** layout, focus, styles, which items to draw first, finding neighbors,
text search, ideas, drafts, recovery and export. **The app does not own** ingestion,
identity, relationship meaning or inferred links.

**The file.** The access epic
[#168](https://github.com/anokye-labs/kbexplorer/issues/168) already plans for one build
to write both the website's data and this graph file, with the producer, format and
version defined once. KBX-10 should use that file, not define its own. It needs:

- the `KBGraph`, which is a TypeScript type in core and not yet a file format;
- a header with a format version, the site's title and topics, the source repository and
  branch, the Engine and core versions, and two times: when the source was read and when
  the file was written;
- a published schema and shared sample files, which also cover the `layer` field that
  the Engine adds and core does not declare;
- a check, when it is written, that ids are text and unique
  ([engine#74](https://github.com/anokye-labs/kbexplorer-engine/issues/74)) and that
  every configured provider produced something.

The app ignores fields it does not know, skips a bad item with a visible notice, and
refuses a newer major version while keeping its last good copy. After a rollback, the
older app must still open knowledge offline.

**Matching the website.** The same manifest alone does not give the same graph. The build
must also use the same Engine version, the website's configuration rules and the same
location for custom providers. `kbx` is on an older Engine today
([cli#373](https://github.com/anokye-labs/kbexplorer-cli/issues/373)). Wikipedia is read
when each graph is built, so its items can still differ.

**Choosing and refreshing knowledge.** The operator picks from a list of knowledge sets.
Each one is a file on the device or a file at a configured address. The app shows its
source, its age and whether it is offline. A refresh or import that fails says so and
leaves the current set open. A new file is read completely and offered to the operator,
and never replaces the graph in the middle of a session.

**When an item changes or disappears.** Ideas and the saved place keep the item's id,
title and, where it has one, identity. The app looks for the id, then the identity. If
neither is found it keeps the idea, shows the item as missing by its title, and returns
the place to its topic or the start. Not every item has a lasting identity today.

**Access.** KBX-10 adds no rules.

- A file made for everyone holds only public content. Issues and ongoing work are due to
  leave published pages ([#175](https://github.com/anokye-labs/kbexplorer/issues/175)).
- A file made by the person running the session holds what their own GitHub access can
  read, as #168 plans for the canvas and this app. Whoever can get the file can read it,
  so it belongs where GitHub's own access applies.
- A copy already on a device keeps what it held. If an item is restricted later, or
  someone loses access, the copy changes only at the next refresh or when it is removed.
- **Before a file is published, the Engine needs a bug fix.** A finished graph still
  names withheld items in the connections and parents of the items it keeps
  ([engine#105](https://github.com/anokye-labs/kbexplorer-engine/issues/105)). That is a
  bug for every KBX program, not a new feature for KBX-10.

### Still open

| Question | Where it is decided |
|---|---|
| Producer, format and version of the file. A new `kbx` command, `kbx render`, or a larger `kbx explore emit` could all write it. | #168, with the CLI's owners |
| Where files are published, who makes them and how often. A public file could sit beside the website. A private one needs a place that GitHub's access protects, and a way for the device to sign in. | The product owner, with #168 and [#148](https://github.com/anokye-labs/kbexplorer/issues/148) |
| The format for exporting a session. KBX has none today, with either option. | [#147](https://github.com/anokye-labs/kbexplorer/issues/147) |
| Presentation order and presenter notes. KBX has no contract for them, so KBX-10 would first keep them itself. | [#146](https://github.com/anokye-labs/kbexplorer/issues/146) |
| Search by meaning. The existing search server is a local program, so it would need a host and GitHub's access in front of it. Offline search of titles and text does not need it. | A separate decision |

**This need not wait for all of #168.** The graph file could be its own feature, with the
schema in core and the writer in the build. For a public repository's public content it
needs the engine#105 fix, not the new access rules.

Until the file is defined, a temporary one made by a script in the KBX-10 repository is
enough for tests. It is not a contract and must not ship.

### Providers, content and media

KBX-10 needs no code for a particular provider, but it does need a native view for each
kind of content. The test app only had a view for authored text.

| Content | In the graph | On KBX-10 |
|---|---|---|
| Authored pages | Text as HTML and Markdown | Native text, code and tables |
| Links and HTML inside text | As written, not resolved | Match links to items, and resolve relative ones against the source. The website does not do the second yet ([#159](https://github.com/anokye-labs/kbexplorer/issues/159)) |
| Files and folders | Paths only, and files of seven types. Full text only for files that a site chooses in its nodemap | Tree view, code view where there is text, otherwise a link to the source |
| Repository structure, content model | Typed data | A view for known types, and a general view of the data for the rest |
| Issues, pull requests, releases, branches, people | One item each, if built with GitHub data. Long issues are split into sections | Reading view with number and state. People have typed data |
| Commits | One summary item, up to 30 commits | Reading view |
| Org chart, Wikipedia | Text and links only | Reading view. No org tree, because the reporting link has no type |
| Custom providers | Whatever their items hold. Relationships returned separately are dropped, for every KBX program | Reading view or the general data view. **This is a lesser view:** views shipped by a provider are planned as React code ([template#492](https://github.com/anokye-labs/kbexplorer-template/issues/492)) |
| Diagrams and rich blocks (Mermaid, DOT, calendar, canvas) | Source text, and a picture only if the provider made one | Show the picture, otherwise the source. Making Mermaid pictures ahead of time belongs with [template#658](https://github.com/anokye-labs/kbexplorer-template/issues/658) |
| Images | Addresses only, for repository files and for pictures on other sites | Needs copies of both to work offline. Until then, show the alternative text |
| Video | Not supported in KBX yet ([template#659](https://github.com/anokye-labs/kbexplorer-template/issues/659)) | A native player for local files, once KBX has a video type. For web players, a still and the address |
| Icons, page themes, lenses | Names and web style values | The app ships its own icons and styles, and ignores what it cannot use |

Images and video follow the shared media design in
[core#108](https://github.com/anokye-labs/kbexplorer-core/issues/108) and #168.

### Evidence for option B

The test app made three kinds of request: open, neighborhood and item. The finished graph
answers all three. This was checked on 2026-12-30 with a small throwaway .NET program,
outside the app, on the same fast desktop as the other runs. **That program, the
ClearScript one and their output are not published, so nobody else can repeat them yet.**

| | 10,000 items, 50,000 relationships | kbexplorer's public content, 578 items |
|---|---|---|
| File size, and compressed | 20.0 MB, 1.0 MB | 1.2 MB, 0.2 MB |
| Survives saving and reading as JSON unchanged | Yes | Yes |
| Neighborhoods equal to the Engine's `subgraph()` | 50 of 50 sampled | 578 of 578 |
| Read the file, then index it (three runs) | 0.6 to 0.9 s, then 0.10 to 0.15 s | 20 to 47 ms, then 1 ms |
| Find one neighborhood, p95 | 0.4 to 0.6 ms | 0.1 to 0.2 ms |

The fixture's text is generated, so real content will compress less. Neither graph holds
GitHub work items, people or Wikipedia. The app itself has not been run this way, so its
start time and input response still have to be measured.

Several things the test app reported as Engine gaps are not gaps. Styles belong to each
Representation, both HTML and raw Markdown are in the graph, and all relationships that
the Engine keeps are in `edges`.

### Effect on the issues, if option B is accepted

| Issue | What changes |
|---|---|
| [#139](https://github.com/anokye-labs/kbexplorer/issues/139) | The goal: proof of the graph contract, not of the Engine inside a native app |
| #141 | The accepted decision defines how the app uses the graph file, not an Engine integration contract |
| [#144](https://github.com/anokye-labs/kbexplorer/issues/144) | Prove that the app reads the graph file, matches the Engine's neighborhoods, and handles a missing, damaged or newer file |
| #146 | The app finds neighbors and searches text itself |
| #148 | Refreshing files replaces a live connection to the Engine. Sign-in matters only for private files |
| [#150](https://github.com/anokye-labs/kbexplorer/issues/150) | Test file format versions, ids that change between files, and opening knowledge after a rollback |

## Alternatives considered

| Candidate | Assessment against this brief |
|---|---|
| **WinUI 3 / .NET** | Selected for the Windows-only first target: Microsoft recommends it for new Windows desktop apps; XAML documents directional/gamepad/remote focus behavior, and Windows UIA provides the accessibility and automation surface. The integrated spike confirmed that UI Automation can read the running app; an earlier smoke test also inspected its XAML tree. |
| **Avalonia UI** | Strong cross-platform .NET alternative with Windows accessibility support, but cross-platform delivery is not an approved requirement and its custom-rendered controls and controller-input support add validation work. Revisit if a second OS becomes a launch requirement. |
| **Qt Quick** | Strong custom-rendered, cross-platform option; QML's JavaScript is not Node.js, so it could not host the Engine either. Toolkit/module licensing and another runtime/toolchain are additional decisions without an offsetting need in the approved Windows-first baseline. |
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
[Godot application accessibility](https://docs.godotengine.org/en/latest/tutorials/ui/creating_applications.html).

## Executable spike and evidence

An earlier smoke test checked the toolchain, UI Automation and the Engine import
separately. A throwaway integrated spike now replaces it: one signed x64 MSIX
(147 MB) holding a WinUI 3 app on Windows App SDK 2.7.2, Node 26.3.0, a small
JSON-RPC host around the published Engine v0.2.2, and two knowledge sets: a
generated fixture of exactly 10,000 nodes and 50,000 relationships, and
kbexplorer's own public content (578 nodes, 1,226 relationships). This repository holds no
application code, so the spike, its scripts and the recorded runs are in
[anokye-labs/kbx-10#1](https://github.com/anokye-labs/kbx-10/pull/1). **It ran the
Engine in a Node process beside the app (option E)**, so the Engine recovery results and
load times below apply to the product only if that form of option E is chosen.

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
- **The Engine took 2.7 to 4.8 s to load this fixture in the Sandbox** and cannot
  cancel a load. Reading a finished graph avoids both.

Windows Sandbox works for repeatable local tests of behavior and recovery. It
could not measure frame pacing here, because its remote display ran near 30 Hz.
Running it in CI is untested.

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
| Resume and reconnect | After suspend and resume, the same knowledge set, topic and focus within 3 s. After an input device reconnects, usable focus within 5 s without a restart. | Not tested. |
| Native boundary | Named physical device; no browser-hosted UI; domain operations use published Engine contracts. | Packaged and working in Sandbox with no browser module loaded. The test app used option E's Engine host. No physical device was used. |

**Proposed change, not approved:** if option B is accepted, the native boundary gate would
ask for knowledge from published KBX contracts instead of domain operations from published
Engine contracts. The brief's purpose and web template sections, the proof standard in
#139 and the definition of done in #141 need the same change.

## Decisions and work that remain blocked

The brief requires the exact device models and OS build to be named before the final
ADR and device validation, and they are not. A stakeholder
must name and confirm availability/support ownership for the exact mini-PC,
Windows 11 edition/build, display model, wireless keyboard, pointing device,
and alternate remote/air-mouse. A local development machine cannot be assumed
to equal that reference.

The product owner must choose between options B and E, because B changes the approved
boundary gate. The product owner must approve the runtime, package/update
path, minimum Windows build, and the draft-retention/rollback policy. Follow-on
implementation must then run the packaged vertical slice and every gate above
on the named device; simulated tests cannot prove physical-distance legibility
or target-device performance.
