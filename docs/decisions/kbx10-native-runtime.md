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
- **Knowledge:** KBX-10 is one more
  [Representation](../architecture.md#layer-4--representation) of the `KBGraph` that the
  website draws. It opens a finished graph file, or builds the graph with the published
  Engine in a JavaScript runtime inside the app. The Engine stays a library, and there is
  no Node on the device. See [How KBX-10 gets its knowledge](#how-kbx-10-gets-its-knowledge).
- **Packaging and updates:** signed x64 MSIX with an App Installer update source,
  separate from the website release. The app is one executable, so a single-project
  MSIX is enough. Knowledge is updated separately from the app. The Engine and the
  JavaScript runtime are updated with the app, including security fixes. Configure update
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

**KBX-10 supports two ways, and the product owner asked for both on 2026-12-30.** It can
open a finished graph file that was prepared elsewhere, or it can run the published Engine
inside the app and build the graph itself. The Engine stays an unchanged library in both.
In the first the build calls it, and in the second KBX-10 does.

An earlier version of this proposal asked the Engine to own a Node process with a protocol
for the app. That was wrong, and it is withdrawn. The Engine turns a source into a graph.
It has no UI, server or lifecycle, and its callers do the hosting:

| Program | Who runs the Engine | What the program adds |
|---|---|---|
| Website | The page itself, from a baked manifest or from GitHub | Screens, routes, styles |
| `kbx` commands and MCP server | The CLI process | Arguments, output, transport, consent |
| Canvas | The page, and the CLI's Node process again for agent actions | Agent actions and events |
| Search index | `kbx search-index`, ahead of time | The index files |
| **KBX-10, Engine model** | **The app, in a JavaScript runtime inside it** | **Native screens, network access, storage** |
| **KBX-10, file model** | **The build that writes the file** | **Native screens, storage** |

### One seam

```mermaid
flowchart LR
  F["Finished graph file"] --> R
  S["Manifest or GitHub"] --> E["Published Engine<br/>inside the app"] --> R["Reader<br/>one graph, one header"]
  R --> C["Last good copy<br/>on the device"]
  R --> K["Native screens"]
  C --> K
```

**Both models end in the same thing: a finished `KBGraph` with a small header.** The
screens work the same for both. The header says which model made the graph, only so that
the app can show it. The Engine model builds the graph once, hands it to the same reader
that opens files, and then closes the Engine. No Engine runs while someone presents, unless
the operator asks for a refresh.

The seam gives the screens:

- the complete graph, and nothing from the Engine or a file path;
- the set's title, topics and start item, and the source repository and branch, which
  relative links and images need. The Engine picks the start item (`getHubNodeId`) before
  it closes;
- where it came from and which model made it, when its source was read, when the graph was
  made, with which Engine version, whose sign-in was used, and
  which configured providers did not load or returned nothing;
- for each image or video that the graph names, a copy on the device or "not available".
  Screens never fetch one themselves;
- no connections that lead nowhere. Before the last good copy is saved, the reader removes
  connections and parents that point to no item, except web addresses. KBX's own content has
  88 such connections today, for example to files that have since moved;
- progress, cancel, and an error in plain words;
- a complete new graph or none. The old one stays open until the operator accepts the new
  one, so a graph never changes by itself during a session.

Everything after the seam is written once: layout, focus, styles, finding neighbors, text
search, ideas, drafts, recovery and export.

**Finding neighbors stays in the app for both models.** The Engine offers it as
`subgraph()`. With the Engine inside a .NET program that took 19 to 35 ms at p95 on the
large fixture, and 96 to 116 ms in an earlier session on the same desktop when it was busier.
The limit for the whole step is 100 ms, and a mini-PC will be slower. It would also mean
keeping the Engine in memory while someone presents. The app's own lookup took
under 1 ms and gave the same answers. The website also finds neighbors from the edges.
This is the one Engine operation that
the app repeats, and **it is limited to a one-step lookup over `edges`**, which is part of
the published contract, tested against `subgraph()`. Roles, order, states and counts come
from the graph data planned in
[#165](https://github.com/anokye-labs/kbexplorer/issues/165), never from C#. The graph's
`related` list cannot replace the lookup, because it stops at 12 items.

**Proving that both give the same answers.** For the same manifest, configuration
(including the source repository and provider modules), load options such as file tree
depth, and Engine version, the two graphs must be identical:

1. A shared set of test sources covers every provider and kind of content. Each goes
   through both models, and the graphs are compared field by field.
2. The app's neighborhoods are compared with the Engine's `subgraph()`.
3. The same screen tests run once per model.

The first check already works on two sets. The Engine inside a .NET program and the Engine
in Node gave byte-for-byte the same graph for 578 and for 10,000 items, and for 596 with
Wikipedia read live. Graphs may differ when
any of those differ, when Wikipedia or a custom provider is read at another time, or when
one comes from live GitHub. For example, a manifest drops pull request authors and
assignees. Live GitHub needs its own test, with the expected differences written down.

### When each model is used

**The operator picks a knowledge set, not a model.** Whoever sets up the device adds each
set once, as a file, a file address or a repository. That decides the model.

| | Finished file | Engine in the app |
|---|---|---|
| Use it for | Prepared presentations, custom providers, devices with no sign-in | A repository that nobody has prepared, and the newest state of the work |
| Opens | A graph file, on the device or at an address | A `repo-manifest.json` file, or a GitHub repository |
| Needs a network | Only to fetch a new file | For GitHub and Wikipedia. Not for a manifest without network providers |
| The app shows | "Prepared file", the source, and when the source was read | "Built on this device", the source, when it was read, and as whom |

In both models the app opens its last good copy first, so starting never waits for a
network or for the Engine. It shows the age of that copy and whether it is offline. A
refresh that fails says so and changes nothing. The app never switches a set from one
model to the other by itself.

### How the Engine runs in the app

**Recommended: a JavaScript runtime inside the app, not a Node process.** Measured on
2026-12-30 with throwaway .NET programs and [ClearScript](https://github.com/ClearFoundry/ClearScript)
7.5.1.1, on the same fast desktop as the other runs. The build times and the comparison with
Node are from the published Engine 0.2.5, over several runs. The other rows were first
measured with 0.2.2. The programs, how to run them and a recorded run are in
[anokye-labs/kbx-10#2](https://github.com/anokye-labs/kbx-10/pull/2):

| | Runtime inside the app | Node process, as in the spike |
|---|---|---|
| Added to the package, before compression | About 42 MB | 137 MB |
| Second process and protocol | No | Yes |
| Build the graph: 578 items, 10,000 items | 0.4 to 0.5 s, 2.2 to 3.4 s | Large set 2.7 to 4.8 s, in Sandbox |
| Engine stuck | An endless test script, not the Engine, stopped 6 ms after the request | 8.0 to 8.7 s, by restarting it |
| Engine out of memory | A test script, not the Engine, was stopped by a limit set by the app. **Past the runtime's own limit, the whole app ended** | Only the Node process ends |
| Tried in the KBX-10 app | No | Yes |

The Node process is safer in one case: a fatal error in the runtime takes the app with it.
That risk is limited to the seconds while a graph is being built, and the design reduces
it:

- the app sets a memory limit well below the runtime's own, and a time limit on the whole
  build, which includes waiting for the network. After either, it discards that runtime;
- it saves ideas before it starts a build, and does not build during a session unless the
  operator asks;
- after a crash it opens the last good copy and does not repeat the build by itself.

**If the app ever crashes on the mini-PC while building a graph larger than the fixture**,
the same build step moves to a short-lived second process of the app. The seam does not
change. A slower mini-PC will take longer to
build, and that is not measured. Because the app starts from its last good copy, the start
limits depend on reading a graph, not on building one, except the first time.

**Network.** The runtime has no network of its own, so the app supplies `fetch` and a few
other browser functions. With that, the Engine read a small public GitHub repository live
(9 items, 13 requests) and a Wikipedia article. GitHub allows 60 requests an hour without
sign-in, so larger repositories need it. That test used the default configuration. The app
must first ask the Engine's GitHub source for the repository's own configuration, as the
website does, or its title, topics and providers are missing.

**Failed requests.** The Engine hides most of them and returns a smaller graph as if it were
complete ([engine#77](https://github.com/anokye-labs/kbexplorer-engine/issues/77)). The app's own `fetch` can see a refused request, but not a
file list that GitHub cut short or a file over 1 MB that loads as an empty page. It would
also have to know which requests are optional, which is the Engine's business. **So
engine#77 must be fixed, with the Engine reporting what it could not load, before the app
reads GitHub live.** Then a
refused or failed request fails the refresh, and the old copy stays. For a limit that a
retry cannot fix, such as a file list that GitHub always cuts short, the app opens the
graph and says what is missing.

A Wikipedia article or a provider module that does not load is reported, and the refresh
continues. This does
happen. In checks on 2026-12-30, the Engine in Node sometimes returned only 12
or 17 of the 18 articles, without a message. The cause was not found. A provider that
fails while it runs stops the whole load today
([engine#73](https://github.com/anokye-labs/kbexplorer-engine/issues/73)), so the refresh
fails and the old copy stays. A missing picture never fails a refresh.

**Providers.** Built-in providers, org chart and Wikipedia run in the app. A custom
provider worked when its module was beside the Engine on the device, but the app does not
fetch provider code from a repository, and the Engine refuses web addresses for it. A
module that needs Node or an npm package will not load. When a set names a provider that
the app cannot run, the app says which one and what is missing. The finished file is the
way to show that content.

### What KBX-10 needs from the graph file

The format, its owner and its writer belong to the shared KBX work, not to KBX-10. The app
needs:

- the complete `KBGraph`, including the `layer` field that the Engine adds and core does
  not declare;
- its own format version, separate from the Engine and core versions;
- the site's title, topics and start item, and the source repository, branch and commit
  where known;
- two times: when the source was read and when the file was written;
- the Engine version, and which configured providers did not load or returned nothing;
- a published schema and sample files;
- ids and topics that are text ([engine#74](https://github.com/anokye-labs/kbexplorer-engine/issues/74)), and ids that are unique
  ([engine#75](https://github.com/anokye-labs/kbexplorer-engine/issues/75));
- a way to find each image or video that the graph names, offline.

The app ignores fields it does not know, skips a bad item with a visible notice, and
refuses a newer major version while keeping its last good copy. After a rollback, the
older app must still open knowledge offline.

### Order of work

**The Engine model goes first, with KBX's own public content. It can start now, on the
published Engine 0.2.5.** It needs no new release of the Engine or of `kbx`. The file model
waits for the shared format.

1. The seam, the reader and the Engine model for KBX's own public content, in the
   packaged app with one plain screen
   ([#144](https://github.com/anokye-labs/kbexplorer/issues/144)). The screen lists the
   topics and items, opens one to read, and moves to its neighbors by keyboard. It shows
   when and by which Engine version the graph was built. The app then opens again offline
   from its last good copy. This tests the riskiest part first.
2. The screens ([#145](https://github.com/anokye-labs/kbexplorer/issues/145), #146), and
   the Engine model for a small public repository, after engine#77.
3. The Engine model with GitHub sign-in, once the access design is settled.
4. The file model, once the shared format exists. The comparison tests join here.

Until step 4 the app's last good copy is private to the app and is not a file format for
anyone else.

**Why step 1 does not wait for a release.** Checked on 2026-12-30 with the content of
kbexplorer-template at `3186536`:

- Engine 0.2.5 inside a .NET program gave the same graph as in Node, byte for byte: 578
  items from the repository, and 596 with the 18 Wikipedia articles it names.
- The Engine's unreleased `main` (0.2.7) gave the same items and connections. Only blank
  lines differ, in 4 pages.
- The manifest writer in Engine 0.1.1, which the published `kbx` still uses, and the one in
  0.2.5 led to the same graph. So step 1 does not need
  [cli#373](https://github.com/anokye-labs/kbexplorer-cli/issues/373) either.

The app pins 0.2.5 exactly and moves only when it needs something newer. **One known limit:**
0.2.5 can put the full text of a document with a restricted access label into the graph, and
[engine#87](https://github.com/anokye-labs/kbexplorer-engine/pull/87) fixes that. No document
in this content has such a label. A set that has them needs the newer Engine first.

**A manifest needs some help.** It must be read with the website's configuration rules. The
website and `kbx` each have their own code for that, and KBX-10 would be a third. One
Engine function that returns a manifest's configuration would serve all three. It can come
after step 1, and it still needs an issue. A manifest also does not reliably say which
repository or branch it came from. Whoever adds the set enters them, and a title if the
manifest has no configuration. Without them, relative links and images stay unresolved and
the app says so.

**Two open Engine bugs could reach other content.** Neither happens in step 1's content. A
topic named with a number makes the build
fail (engine#74), and the app says so. Two documents can share an id (engine#75), so the
reader keeps both and says which ones. A link opens the first one in the graph's order.

### Access

KBX-10 adds no access rules, and nobody pastes a token. **The KBX access design is being
reworked, so this lists what each model does and what KBX-10 needs answered.**

| | Finished file | Engine in the app |
|---|---|---|
| Who reads the source | Whoever ran the build | Nobody signed in, for public content. Otherwise the person running the session, as themselves, through GitHub sign-in |
| Who may open it | Whoever can get the file | To build it, whoever GitHub lets read the repository. To open the copy, anyone who can use the app on that device, unless it was built with a sign-in |
| Kept on the device | The file, as the last good copy | The finished graph and the pictures it downloaded, as the last good copy. The sign-in goes in Windows' credential storage |

- The app adds the sign-in inside its own `fetch`, only to requests that read the repository
  being opened. The Engine and provider code never see it. Provider code shares that
  `fetch`, so without this limit it could read everything the sign-in can. This is not
  tested yet.
- A manifest is source text. The app builds from it and does not keep its own copy.
- In the Engine model KBX-10 is the host, so it has to apply the site owner's rules. It will
  call the shared check from the access design once that exists, not its own version.
- **Until the access design says otherwise, a graph built with a sign-in is not kept after
  sign-out, and nobody else can open it.** This is a temporary default for step 3, not a new
  rule for KBX.
- What the operator opens, the whole room sees. The app shows whose access is in use.

Questions for the access design: which GitHub app KBX-10 signs in with, whether the
temporary default above is right, what happens to a copy when someone loses access,
whether a graph built with one person's access may be shown to a room, and how a device fetches a file that is not public.

### When an item changes or disappears

Ideas and the saved place keep the item's id, title and, where it has one, identity. When a
new graph is accepted, the app looks for the identity. It uses the id only when
the saved item had no identity, because an id such as `issue-12` can later mean something
else. If the item is not found, the app keeps the idea, shows the item as missing by its title, and returns the place to its topic
or the start. Not every item has a lasting identity today.

### Still open

| Question | Where it is decided |
|---|---|
| Producer, format and version of the graph file | The shared KBX work |
| Sign-in, copies on the device and private files | The access design, with [#148](https://github.com/anokye-labs/kbexplorer/issues/148) |
| The format for exporting a session. KBX has none today | [#147](https://github.com/anokye-labs/kbexplorer/issues/147) |
| Presentation order and presenter notes. KBX has no contract for them, so KBX-10 would first keep them itself | [#146](https://github.com/anokye-labs/kbexplorer/issues/146) |
| Search by meaning. The existing search server is a local program, so it would need a host | A separate decision. Offline search of titles and text does not need it |

### Other ways that do not work

| Option | Why not |
|---|---|
| **Read a manifest without the Engine** | It holds source text, not a graph. KBX-10 would have to rebuild providers, identity and relationships in C#, which copies the Engine. |
| **Use `kbx mcp`** | Made for agents. Every graph call rebuilds the graph, too slow for a 100 ms step. `graph_neighbors` gives no relationship types, no tool lists all items or topics, and the graph leaves out the file tree and GitHub work items. It also needs Node and a checkout on the device. |
| **Use `kbx explore`** | Each call starts Node and rebuilds the graph. As a one-time export it drops most item fields, and it ignores the site's configuration, so its topic names and colors and its added providers are missing. |
| **JSON-LD export** | The website's holds titles and untyped links, with no text or topics. The one in `kbx explore` holds titles and topics, with no text or links. |

### Providers, content and media

Both models end in the same graph, so the table below holds for both, with these
differences. Issues, pull requests and people need GitHub data, from the build or from live
reading. Custom providers mostly need the finished file. Images and video need copies beside a finished file.
In the Engine model the app downloads them during a refresh and keeps them. Read live,
commits appear only with the Engine's `full` setting, and pull requests are not linked to
their branches. The test app only had a
view for authored text.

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
[core#108](https://github.com/anokye-labs/kbexplorer-core/issues/108) and
[#168](https://github.com/anokye-labs/kbexplorer/issues/168).

### Evidence for the reader

The test app made three kinds of request: open, neighborhood and item. The finished graph
answers all three. This was checked on 2026-12-30 with a small throwaway .NET program,
outside the app, on the same fast desktop as the other runs. It used graphs from Engine
0.2.2, and 0.2.5 gives exactly the same two files. The programs are in
[anokye-labs/kbx-10#2](https://github.com/anokye-labs/kbx-10/pull/2).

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

### Effect on the issues

| Issue | What changes |
|---|---|
| [#139](https://github.com/anokye-labs/kbexplorer/issues/139) | Nothing in its goal. The Engine model gives the proof it asks for, and the file model adds a second way in |
| #141 | The accepted decision defines the seam and how the app hosts the Engine |
| [#144](https://github.com/anokye-labs/kbexplorer/issues/144) | Prove the Engine model in the packaged app, and that the app's neighborhoods match the Engine's |
| #146 | The app finds neighbors and searches text itself |
| #148 | Sign-in, retries and storage apply to the Engine model. Both need refresh and a last good copy |
| [#150](https://github.com/anokye-labs/kbexplorer/issues/150) | Test that both models agree, Engine and file format versions, ids that change, and opening knowledge after a rollback |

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
Engine in a Node process beside the app**. The product would run it in a runtime inside the app instead,
so the Engine recovery results and load times below describe the spike, not the product.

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
| Native boundary | Named physical device; no browser-hosted UI; domain operations use published Engine contracts. | Packaged and working in Sandbox with no browser module loaded. The test app ran the published Engine in a Node process, which the product would not use. No physical device was used. |

The Engine model meets the native boundary gate, except that the app finds neighbors
itself, for speed. The product owner should confirm that exception. The file model runs no
Engine on the device, so it does not meet the gate on its own.

## Decisions and work that remain blocked

The brief requires the exact device models and OS build to be named before the final
ADR and device validation, and they are not. A stakeholder
must name and confirm availability/support ownership for the exact mini-PC,
Windows 11 edition/build, display model, wireless keyboard, pointing device,
and alternate remote/air-mouse. A local development machine cannot be assumed
to equal that reference.

The product owner has asked for both the file model and the Engine model. They must still
accept this design, and approve the runtime, package/update
path, minimum Windows build, and the draft-retention/rollback policy. Follow-on
implementation must then run the packaged vertical slice and every gate above
on the named device; simulated tests cannot prove physical-distance legibility
or target-device performance.
