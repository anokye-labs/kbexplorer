# Context-aware graph views

> **Design doc for [Epic anokye-labs/kbexplorer#165](https://github.com/anokye-labs/kbexplorer/issues/165).**
> Status: agreed as the plan for the epic. Nothing here is built yet. The type
> sketch below is a suggestion; once the contract ships in
> [`kbexplorer-core`](https://github.com/anokye-labs/kbexplorer-core), that code
> is the source of truth.

## The outcome

KBX chooses how the graph looks from the page being read. An epic, feature or
task shows its neighbourhood, a person shows the org chart, and a project shows
its epics. A reader can pin a view or switch to the bare graph.

A new project page shows where a body of work stands. With the seven KBX
repositories as the first project, **KBX can track its own progress**.

## What the reader sees

| Page | Graph beside it | Main page adds |
|---|---|---|
| Epic, feature, task, bug | **Neighbourhood**: blockers on the left, what it blocks on the right, its parent above, its children below | State, the reason for it, and progress |
| Project | **Tree** of its epics, with progress | **Roster** and **Coupling** views |
| Person | **Org chart** around that person | No change |
| Anything else | Today's graph | No change |

- **Roster** has one row per epic or feature and one square per task, coloured by
  state.
- **Coupling** is a grid. Rows block columns, and the diagonal shows how much of
  each group is done.
- An epic's page shows both for its own part.
- **Connections** are grouped by meaning, such as Tasks, Part of, Blocked by,
  Blocks and Pull requests. Every item is listed.

The graph area has one control with three settings. The page address keeps the
choice, so a shared link opens the same way.

- **Follow page** is the default. The page picks the view.
- **Pin this view** keeps the graph as it is while the reader moves between pages.
- **Bare graph** turns special views off.

Every card, row and square opens that item's normal page.

## How a view is chosen

```mermaid
flowchart TD
  open["Reader opens a page"] --> control{"What is the control set to?"}
  control -->|Pin| pinned["Keep the graph that is showing"]
  control -->|Bare| bare["Show the whole graph"]
  control -->|Follow| find["Find the view for this entity type"]
  find --> work["Engine works out the contents"]
  work --> draw["Template draws them"]
```

The first match wins: a setting on the item, site settings, the provider or
content model, KBX defaults, then today's graph. A site that declares nothing
and has no typed work looks as it did before.

## The contract

A view is data, not code:

```ts
interface GraphViewSpec {
  id: string;              // 'neighbourhood', 'org-chart'
  label: string;
  appliesTo: string[];     // entity types: 'epic', 'feature', 'person'
  layout: string;          // open set: 'layered', 'tree', 'roster', 'matrix', 'force'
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
```

**Link roles keep the layouts general.** `contains` makes a hierarchy for work and
`reports-to` makes one for people, so one tree layout serves both. Direction has
to be stated because the graph currently holds two opposite `contains` links
between an issue and its repository.

For flow, the end that comes first is drawn on the left of a neighbourhood and is
the row in the coupling grid. A `blocks` link runs from the blocker to the blocked
item, so its `firstIs` is `source`.

## Where the work goes

```mermaid
flowchart TD
  src["Sources: GitHub issues, content model"] --> eng["engine: facts, states, view choice, contents"]
  eng --> tpl["template: drawings, view control, project page"]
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
status. GitHub's ordinary issue list already includes all but the blocking links.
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

## Several repositories

A project spans repositories, and three things must change for that:

- **Ids.** An issue is `issue-N` and a pull request is `pr-N` today. On 2026-12-29,
  186 issue numbers were in use in more than one KBX repository. The main repository
  keeps its ids, so existing links work. Every issue and pull request from another
  repository includes the owner and repository in its id and identity.
- **References.** `#12` means the repository the text came from. `owner/repo#12` and
  full GitHub addresses mean the repository they name. Each becomes a link to that
  item in the graph, or to GitHub when the item is not in the graph.
- **Settings.** A site lists its repositories. One manifest is built from all of
  them.

**Who sees what.** KBX follows GitHub: if you can open a repository there, you can
see it in KBX. This design adds no access rules of its own.

- **A public site** is built from what anyone can already see on GitHub. States and
  totals come from the same data.
- **Signed in with GitHub**, a reader also sees the private repositories they have
  access to. The browser loads those with the reader's own GitHub access, and they
  are never part of the built site. This part depends on sign-in for KBX sites,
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
| Graph area with Follow, Pin and Bare | [template#649](https://github.com/anokye-labs/kbexplorer-template/issues/649) | [engine#96](https://github.com/anokye-labs/kbexplorer-engine/issues/96), [template#556](https://github.com/anokye-labs/kbexplorer-template/issues/556) |
| Connections grouped by meaning | [template#650](https://github.com/anokye-labs/kbexplorer-template/issues/650) | [engine#93](https://github.com/anokye-labs/kbexplorer-engine/issues/93), [template#556](https://github.com/anokye-labs/kbexplorer-template/issues/556) |
| Project page with roster and coupling | [template#651](https://github.com/anokye-labs/kbexplorer-template/issues/651) | [engine#95](https://github.com/anokye-labs/kbexplorer-engine/issues/95), [template#649](https://github.com/anokye-labs/kbexplorer-template/issues/649) |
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
  lookups of which issues block which. The neighbourhood then gives the number of
  blockers without naming them, and coupling says that the links are not loaded.
- **Large projects need testing.** The roster and the grid are measured with 3,000
  tasks.

## Related work

- [template#436](https://github.com/anokye-labs/kbexplorer-template/issues/436) asks for a hierarchy layout. [template#649](https://github.com/anokye-labs/kbexplorer-template/issues/649) covers it. [template#39](https://github.com/anokye-labs/kbexplorer-template/issues/39) keeps its
  other ideas.
- [template#492](https://github.com/anokye-labs/kbexplorer-template/issues/492), [template#493](https://github.com/anokye-labs/kbexplorer-template/issues/493) and [template#504](https://github.com/anokye-labs/kbexplorer-template/issues/504) choose how a page's own content is shown.
  This design uses the same "most specific wins" rule and does not change them.
- [cli#10](https://github.com/anokye-labs/kbexplorer-cli/issues/10) covers sharing published graphs between sites, which is
  separate.
- KBX-10 ([hub#139](https://github.com/anokye-labs/kbexplorer/issues/139)) can use the same contract. This epic does not
  change that effort.
