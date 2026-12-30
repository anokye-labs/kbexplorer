# Context-aware graph views

> **Design doc for [Epic anokye-labs/kbexplorer#165](https://github.com/anokye-labs/kbexplorer/issues/165).**
> Status: planned. Nothing here is built yet. The type
> sketch below is a suggestion; once the contract ships in
> [`kbexplorer-core`](https://github.com/anokye-labs/kbexplorer-core), that code
> is the source of truth.

## The outcome

KBX chooses how the graph looks from the page being read. An epic, feature or
task shows its neighborhood, a person shows their manager and reports, and a project shows
its epics. The explorer keeps its layout, theme and controls. Only what fills the
three parts below changes with the page. The graph shows square cards around the active
item, and the reader moves through the work by selecting them.

A new project page shows where a body of work stands. With the seven KBX
repositories as the first project, **KBX can track its own progress**.

## What changes in the explorer

The explorer already has a place for each of these. This design fills them by entity
type and adds one button. It does not add a new screen or a new visual style.

| Part of the explorer | Today | With this design |
|---|---|---|
| **Page body** | The [viewer registry](https://github.com/anokye-labs/kbexplorer-template/blob/main/src/views/viewers/registry.ts) already picks a component from the entity type. Issues carry no entity type, so they never use it. | Epics, features, tasks, bugs and projects get viewers in the same registry |
| **Graph** | A [list of named views](https://github.com/anokye-labs/kbexplorer-template/blob/main/src/representation/views.ts) (All, Code, Docs, Work, External, Org), picked by hand. Org already asks for its own layout. | New views join the list, and the page's entity type picks one |
| **Connections** | One fixed, flat list | The same cards, grouped by meaning |

Everything else stays: the page header, the theme, the docked panel in all four
positions, the full-screen map, search and the card overview.

### What each page shows

| Page | Graph | Page body adds |
|---|---|---|
| Epic, feature, task, bug | **Neighborhood**: blockers on the left, what it blocks on the right, its parent above, its children below | State, the reason for it, and progress. An epic also shows the roster and coupling for its own part |
| Project | **Neighborhood**: the project with its open epics below it | Totals, **Roster** and **Coupling** |
| Person | **Neighborhood**: the manager above, direct reports below, teams beside. The Org view stays in the list | No change |
| Anything else | The view the reader last picked, as today | No change |

- **Roster** has one row per epic or feature and one square per task, coloured by
  state.
- **Coupling** is a grid. Rows block columns, and the diagonal shows how much of
  each group is done.
- **Connections** are grouped by meaning, such as Tasks, Part of, Blocked by,
  Blocks and Pull requests. Every loaded item is listed. Where the blockers' names are
  not loaded, the Blocked by group shows how many there are.
- **Neighborhood** is a hub of square cards, not circles joined by long curves. The
  active item is one large card with its state, the reason for it and its progress.
  Smaller cards around it are grouped by meaning. Links are straight lines with square
  corners. An item with no children also shows the others under the same parent.
- The hub fits the space it has. In the narrow side panel the groups stack under the
  active card. In the full-screen map, blockers are on the left and blocked items on
  the right. The small map in the top and bottom docks shows the same arrangement.
- The other views (All, Code, Docs, Work, External and Org) keep the graph canvas the
  explorer uses today. The Zoom and Detail sliders work for both.

### Selecting an item on the page

On a page that shows many items, such as a project or an epic, selecting a row, a square
or a coupling cell makes that item the **active node**. The page stays where it is:

- the graph moves to the item, in whichever view is showing;
- the connections list shows that item's connections;
- the page marks the selected square and its row.

Selecting a card in the graph does the same, so the page and graph stay in step. **Open
page** on the large card, or a double-click, goes to the item's own page. Ctrl-click or
Cmd-click opens it in a new tab. On any other page, selecting a card opens that item.

### Picking, pinning and turning off

- **The page picks.** When the page's type has its own view, that view appears first
  among the existing view buttons and is selected.
- **The reader can switch.** Any other button works as it does today. On the next page,
  the page picks again.
- **Pin** is the one new button, beside re-center and full screen. It keeps the graph
  that is showing while the reader moves between pages.
- **The bare graph** is the existing All view. Pin it, and special views stay off.

Every item can be opened as its normal page.

## How a view is chosen

```mermaid
flowchart TD
  open["Reader opens a page"] --> pin{"Is a view pinned?"}
  pin -->|Yes| pinned["Keep the graph that is showing"]
  pin -->|No| find{"Does this entity type have a view?"}
  find -->|Yes| work["Engine works out the contents"]
  find -->|No| today["Use the view the reader last picked"]
  work --> hub["The hub draws square cards around the active node"]
  today --> draw["The existing graph canvas draws it"]
  pinned --> panel["Shown in the graph panel"]
  hub --> panel
  draw --> panel
```

The first match wins: a setting on the item, site settings, the provider or
content model, KBX defaults, then today's graph. A site that declares nothing
and has no typed work looks as it did before.

## The contract

A view is data, not code:

```ts
interface GraphViewSpec {
  id: string;              // 'neighborhood', 'org'
  label: string;
  appliesTo: string[];     // entity types: 'epic', 'feature', 'person'
  layout: string;          // graph panel only, open set: 'hub', 'tree', 'force'
  scope: { kind: 'around' | 'members' | 'all'; hops?: number };
  roles: {                 // what the links mean in this view
    hierarchy?: HierarchyMatch[];  // contains, reports-to
    flow?: FlowMatch[];            // blocks
  };
}
interface HierarchyMatch {
  relation: string;
  parentIs: 'source' | 'target';   // which end of the link is the parent
}
interface FlowMatch {
  relation: string;
  firstIs: 'source' | 'target';    // which end comes first, such as the blocker
}

interface PageContext {
  pageId: string;
  activeId?: string;       // the item selected on the page; absent: the page itself
  entityId?: string;
  repositoryId?: string;
}

interface PageContents {
  graph?: NeighborhoodContents | TreeContents;     // absent: today's graph
  body: (RosterContents | CouplingContents)[];
  connections: ConnectionsContents;
  facts: Record<string, ItemFacts>;                // every work item or group named above
}

interface ItemFacts {
  state: ItemState;
  reason: string;
  progress: { done: number; total: number };       // total leaves out Dropped items
  openBlockers: number;                            // known even when names are not loaded
  totalBlockers: number;
}

interface NeighborhoodContents {
  kind: 'neighborhood';
  itemId: string;
  parentIds: string[];
  childIds: string[];
  blockedByIds: string[];                          // the blockers whose names are loaded
  blocksIds: string[];
  beside: { label: string; itemIds: string[] }[];  // others under the same parent, or a person's teams
}

interface TreeContents {
  kind: 'tree';
  topIds: string[];
  childrenById: Record<string, string[]>;
}

interface RosterContents {
  kind: 'roster';
  groups: { id: string; label: string; itemIds: string[] }[];
}

interface CouplingContents {
  kind: 'coupling';
  groupIds: string[];
  blockingLinks: { fromGroupId: string; toGroupId: string; count: number }[];
}

interface ConnectionsContents {
  kind: 'connections';
  groups: { relation: string; itemIds: string[]; total: number }[];
}

type ItemState =
  | 'Done'
  | 'Dropped'
  | 'Blocked'
  | 'In review'
  | 'In progress'
  | 'Ready'
  | 'All work done, still open';
```

**This builds on what the template has.** Its `GraphView` already holds an id, a name,
a layout and a function that picks the nodes. Two things are missing: which entity
types a view is for, and the current page as an input.

**The contents are plain data too.** `PageContext` supplies the current page and,
when it belongs to an entity or repository, their ids. The engine takes the graph,
`PageContext`, and the selected `GraphViewSpec`, then returns one `PageContents` for the
whole page. States, progress and blocker counts sit once in `facts`, so every part of the
page agrees. People have no work state, so an org chart has no facts. Core defines these exact types in
[core#105](https://github.com/anokye-labs/kbexplorer-core/issues/105), before the engine
or template work starts; this sketch keeps incompatible engine/template shapes out
of the design.

| Contents | Holds | Drawn in |
|---|---|---|
| Neighborhood | The item, its parent, its children, what blocks it, what it blocks, and named groups beside it | Graph |
| Tree | The top items and the children of each, for a view that shows more than one level | Graph |
| Roster | One row per group, with its items and their states | Page body |
| Coupling | The groups, and the number of blocking links between each pair | Page body |
| Connections | Named groups of items, each with a total | Connections |

Roster and coupling are not graph layouts. They use the same link roles, and page
viewers draw them.

**Page viewers use work already planned** in the
[structured-file design](structured-file-visualization.md). A viewer is given only its
own node today, so a roster could not read its children. [template#493](https://github.com/anokye-labs/kbexplorer-template/issues/493)
gives viewers the graph. [template#499](https://github.com/anokye-labs/kbexplorer-template/issues/499) adds the issue and pull request
viewers, and this epic adds state and progress to them.

**Link roles keep the layouts general.** `contains` makes a hierarchy for work and
`reports-to` makes one for people, so one tree layout serves both. Direction has
to be stated because the graph currently holds two opposite `contains` links
between an issue and its repository.

For flow, the end that comes first is drawn on the left of a neighborhood and is
the row in the coupling grid. A `blocks` link runs from the blocker to the blocked
item, so its `firstIs` is `source`.

## Where the work goes

```mermaid
flowchart TD
  src["Sources: GitHub issues, content model"] --> eng["engine: facts, states, view choice, contents"]
  eng --> tpl["template: viewers, graph views, grouped connections"]
  tpl --> hub["hub: KBX progress on the showcase site"]
  core["core: view contract, view contents, blocks relation"] -. types .-> eng
  core -. types .-> tpl
```

This follows the [one-way dependency rule](architecture.md#the-one-way-dependency-rule).
Core has no layout or colour. The engine has pure functions and no drawing. The
view contents are plain data, like `CalendarModel` in the
[structured-file design](structured-file-visualization.md), so any template can
draw them.

## Work items as entities

The engine reads four facts it drops today: type, parent, blocking links and
status. It also sets each issue's entity type, which is what lets the viewer
registry pick a component for it. GitHub's ordinary issue list already includes all but the blocking links.
The parent arrives there as `parent_issue_url`, and children are worked out from
the parents, so no sub-issue requests are needed. Each issue in the list also carries `issue_dependencies_summary`, with the number of
open blockers (`blocked_by`) and of all blockers (`total_blocked_by`). So the list
alone says whether an issue is blocked. Finding out **which** issues block it takes
[one more request](https://docs.github.com/en/rest/issues/issue-dependencies), made
only for issues whose total is above zero.

An item's own state is worked out in this order. The first match wins, and the
page says why.

| State | When |
|---|---|
| Done | Closed as completed |
| Dropped | Closed as not planned. Left out of totals |
| Blocked | An open issue blocks it |
| In review | It has an open, non-draft pull request, or its status is "In review" |
| In progress | It has a draft pull request, or its status is "In progress" |
| Ready | Anything else that is open |

An open parent also looks at the work below it, at any depth. **Work** here means
the lowest-level items: those with nothing below them. Dropped items are ignored.
Only a parent that is Ready or In progress by its own facts changes, so a closed,
blocked or in-review parent keeps that state. A parent with no work below it keeps
its own state too. The first match wins:

| Parent state | When |
|---|---|
| All work done, still open | All the work below it is Done |
| In progress | Its own facts say so, or any work below it is not Ready |
| Ready | All the work below it is Ready |

Because every level looks at the same lowest-level items, nested epics agree with
each other and with the totals. A parent with some Ready and some Blocked work is
In progress, and its page says how much is blocked. Progress totals count each
lowest-level item once, as Done out of all that are not Dropped.

If parent links in the data ever form a loop, the parent links inside that loop are
ignored. Its items then count as having no parent, so the totals always finish.

## Several repositories

A project spans repositories, and three things must change for that:

- **Ids.** An issue is `issue-N` and a pull request is `pr-N` today. On 2026-12-29,
  186 issue numbers were in use in more than one KBX repository. The main repository
  keeps its ids, so existing links work. Everything read from another repository
  includes the owner and repository in its id and identity, and links to it use that
  id. This covers issues, pull requests and the repository's own node (`repo-meta`).
- **References.** `#12` means the repository the text came from. `owner/repo#12` and
  full GitHub addresses mean the repository they name. Each becomes a link to that
  item in the graph, or to GitHub when the item is not in the graph.
- **Settings.** A site lists its repositories. One manifest is built from all of
  them.

**Who sees what.** KBX follows GitHub: if you can open a repository there, you can
see it in KBX. This design adds no access rules of its own. Rules that a site owner sets
on top of GitHub's access belong to the separate design for access and sign-in.

- **A public site** is built from what anyone can already see on GitHub. States and
  totals come from the same data.
- **Signed in with GitHub**, a reader also sees the private repositories they have
  access to. The browser loads those with the reader's own GitHub access, and their
  contents are never part of the built site. This part depends on sign-in for KBX sites,
  which is designed separately.

## Projects, and why not GitHub Projects yet

A `project` entity starts as a name and a list of repositories in site settings.
It contains the top-level epics, and groups items with no parent by repository.

GitHub Projects would add iterations, dates, manual order and draft items. They
would also need a separate token, because a workflow's `GITHUB_TOKEN`
[cannot read them](https://docs.github.com/en/issues/planning-and-tracking-with-projects/automating-your-project/automating-projects-using-actions).
Nothing in this design needs them. A GitHub Projects source for the same entity
can follow later.

## Features

| Feature | Issue | Waits for |
|---|---|---|
| Graph view contract and the `blocks` relation | [core#105](https://github.com/anokye-labs/kbexplorer-core/issues/105) | |
| Type, parent, blockers, status and state | [engine#93](https://github.com/anokye-labs/kbexplorer-engine/issues/93) | [core#105](https://github.com/anokye-labs/kbexplorer-core/issues/105), [engine#72](https://github.com/anokye-labs/kbexplorer-engine/issues/72) |
| Several repositories in one graph | [engine#94](https://github.com/anokye-labs/kbexplorer-engine/issues/94) | [core#105](https://github.com/anokye-labs/kbexplorer-core/issues/105) |
| Project entity from site settings | [engine#95](https://github.com/anokye-labs/kbexplorer-engine/issues/95) | [engine#93](https://github.com/anokye-labs/kbexplorer-engine/issues/93), [engine#94](https://github.com/anokye-labs/kbexplorer-engine/issues/94) |
| View choice and contents | [engine#96](https://github.com/anokye-labs/kbexplorer-engine/issues/96) | [core#105](https://github.com/anokye-labs/kbexplorer-core/issues/105), [engine#93](https://github.com/anokye-labs/kbexplorer-engine/issues/93) |
| Graph view follows the page, with a pin | [template#649](https://github.com/anokye-labs/kbexplorer-template/issues/649) | [engine#96](https://github.com/anokye-labs/kbexplorer-engine/issues/96), [template#556](https://github.com/anokye-labs/kbexplorer-template/issues/556) |
| Connections grouped by meaning | [template#650](https://github.com/anokye-labs/kbexplorer-template/issues/650) | [template#499](https://github.com/anokye-labs/kbexplorer-template/issues/499), [engine#93](https://github.com/anokye-labs/kbexplorer-engine/issues/93), [template#556](https://github.com/anokye-labs/kbexplorer-template/issues/556) |
| Project page with roster and coupling | [template#651](https://github.com/anokye-labs/kbexplorer-template/issues/651) | [template#493](https://github.com/anokye-labs/kbexplorer-template/issues/493), [engine#95](https://github.com/anokye-labs/kbexplorer-engine/issues/95), [template#649](https://github.com/anokye-labs/kbexplorer-template/issues/649) |
| Org chart when a person is the page | [template#652](https://github.com/anokye-labs/kbexplorer-template/issues/652) | [template#649](https://github.com/anokye-labs/kbexplorer-template/issues/649) |
| KBX progress on the showcase, and guides | [hub#166](https://github.com/anokye-labs/kbexplorer/issues/166) | [template#651](https://github.com/anokye-labs/kbexplorer-template/issues/651), [template#652](https://github.com/anokye-labs/kbexplorer-template/issues/652), [template#635](https://github.com/anokye-labs/kbexplorer-template/issues/635) |

Template work waits for [template#620](https://github.com/anokye-labs/kbexplorer-template/pull/620), which moves its source files.

## Known limits

- **Coupling will look quiet for KBX at first.** On 2026-12-29 the seven
  repositories had 130 blocking links, but only 3 open issues were blocked by open
  work.
- **Many issues have no type or parent.** On that date 301 of 783 had no type, and
  149 open issues had neither parent nor children. They still appear, as plain
  issues grouped by repository.
- **Sites that read GitHub in the browser show less.** States and totals are the same,
  because they come from the issue list. To save requests, these sites skip the
  lookups of which issues block which. The neighborhood then gives the number of
  blockers without naming them, and coupling says that the links are not loaded.
- **Large projects need testing.** The roster and the grid are measured with 3,000
  tasks.

## Related work

- [template#436](https://github.com/anokye-labs/kbexplorer-template/issues/436) asks for a hierarchy layout. [template#649](https://github.com/anokye-labs/kbexplorer-template/issues/649) covers it. [template#39](https://github.com/anokye-labs/kbexplorer-template/issues/39) keeps its
  other ideas.
- [template#492](https://github.com/anokye-labs/kbexplorer-template/issues/492) and [template#504](https://github.com/anokye-labs/kbexplorer-template/issues/504) let providers and sites supply their own page
  viewers. This design uses the same "most specific wins" rule and does not change them.
- [cli#10](https://github.com/anokye-labs/kbexplorer-cli/issues/10) covers sharing published graphs between sites, which is
  separate.
- KBX-10 ([hub#139](https://github.com/anokye-labs/kbexplorer/issues/139)) can use the same contract. This epic does not
  change that effort.
