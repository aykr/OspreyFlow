# OspreyFlow — demo and analyst walkthrough guide

How to get a running OspreyFlow in front of an analyst, and what to show them once it is there.

**This guide documents only what is built and
verified today.** Where a demo case is planned but not built, it says so rather than describing it
as though it works — the failure mode this project has already recorded twice in its own
documentation.

Every command below was checked against the repository rather than transcribed from the
specification. Where a step is known to be missing, it is called out as a gap, not written as an
instruction that will fail.

**Part 1** is a walkthrough of the Prison Intelligence demo, step by step, with a picture for each step. **Part 2**, from §0, is the reference: what can be demonstrated, the other scenarios, and the demo datasets. Bringing a demo environment up by hand (minting a token, starting the stores) is in the developer guide.

<!-- walkthrough:begin -->
## Part 1 — Walkthrough: the Prison Intelligence demo

This walkthrough steps through OspreyFlow 0.7.6 with the Prison Intelligence demo. The data is synthetic.

Each step says:
- **who** does it;
- **where**;
- what to **do**;
- what you **see**;
- what to do **if it isn't there**.

The numbers in a step match the numbered boxes on its picture. Where the product lets you make something, the step makes one.

The demo accounts are the administrator (`osprey-demo-admin`), the analyst (`osprey-demo-analyst`) and the data engineer (`osprey-demo-engineer`).
The install makes them, with their passwords in the deployment's settings (the administration guide's §11 and its table of first sign-ins).

Ask AI is beside Search on every page, for people who may ask the model.

<a id="walkthrough-part-1"></a>

### 1. Setting up (administrator)

<a id="walkthrough-1-1"></a>

#### 1.1 Install and add the demo pack

- **Where:** command line
- **Do:** `ospreyflow install …`, then `ospreyflow demo --name <d> add prison-intelligence --complete`
- **See:** The seed's lines, and `examples made:` or `examples kept:` lines
- **If it isn't there:** A `STOPPED:` line names the step: fix it, then play the rest with `--examples-only`

<a id="walkthrough-1-2"></a>

#### 1.2 Sign in

- **Who:** the administrator (`osprey-demo-admin`)
- **Where:** Sign-in page
- **Do:** Sign in as `osprey-demo-admin`
- **See:** Home, with the marking strip
- **If it isn't there:** No demo account: `--complete` was not run

![Home after signing in as the administrator. 1: the marking strip. 2: Your account.](docs/images/walkthrough/p1-signin.png)

1. The marking strip
2. Your account and Sign out

<a id="walkthrough-1-3"></a>

#### 1.3 Choose the basemap

- **Who:** the administrator (`osprey-demo-admin`)
- **Where:** Admin › Maps
- **Do:** Open Great Britain (or Berkshire); if it is not the default yet, **Make this the default map** (the demo makes Great Britain the default for you)
- **See:** "This is the default map. People see it first; they can choose another in Maps and sites."
- **If it isn't there:** "Not built": `ospreyflow map build great-britain`

![Admin › Maps, the Great Britain basemap. 1: its health, with Check now. 2: This is the default map.](docs/images/walkthrough/p1-maps-default.png)

1. Its health: ready
2. The default map (or Make this the default map)

<a id="walkthrough-1-4"></a>

#### 1.4 The place names for the map's place search

- **Who:** the administrator (`osprey-demo-admin`)
- **Where:** Admin › Maps, **The local basemap**
- **Do:** Read how it is built: "The local basemap is built on the server, by its own command", `ospreyflow map build <region> --unit <unit>`, which the install has already run for Berkshire and Great Britain
- **See:** each region's file and its state; the build's line says how many places it made (56,541 for Great Britain)
- **If it isn't there:** run the page's command on the server; until the places' points are written, a place is found by its name

![Admin › Maps. 1: the local basemap is built on the server by its own command, which the page names.](docs/images/walkthrough/p1-maps-places.png)

1. Built on the server, by its own command

<a id="walkthrough-part-2"></a>

### 2. Loading the data (data engineer), the seven sections in order

#### 2.0 An empty dataset: Do this step for me

- **Who:** the data engineer (`osprey-demo-engineer`)
- **Where:** Load data, with a new empty dataset chosen (Admin › Datasets makes one; the demo datasets are not empty)
- **Do:** Read the step strip ("Load data, in order": seven numbered sections), then press **Do this step for me** on step 1 (Domain model)
- **See:** the strip says step 1 is not started and offers the button; the button opens the step's one action (the Domain model page, or **Make live** when a draft is open), filled in with the page's own defaults, for you to confirm. It writes nothing by itself. Step 2 (Data sources) offers a link only: nothing chooses a marking or a legal basis for you. On the **Dataset map**, **Build the next pipeline for me** takes one registered source with no pipeline, applies only suggestions at or above 0.6, runs Test and never Load, and lists each as "suggested, applied by you" (ADR-140 Amendment 23a)
- **If it isn't there:** the person holds no right to edit pipelines (the page names the right), or the dataset already has a live model

<a id="walkthrough-2-1"></a>

#### 2.1 The live model and its diagram

- **Who:** the data engineer (`osprey-demo-engineer`)
- **Where:** Load data › Domain model
- **Do:** Read the Live and Draft tags
- **See:** "Live: version 4", "Draft open: version 5"
- **If it isn't there:** `--examples-only`

![Load data › Domain model. 1: the heading. 2: the live version. 3: the draft. 4: the diagram.](docs/images/walkthrough/p2-model.png)

1. Domain model for the dataset
2. The live version
3. The open draft
4. The diagram

<a id="walkthrough-2-2"></a>

#### 2.2 Add an entity type and a link type

- **Who:** the data engineer (`osprey-demo-engineer`)
- **Where:** Domain model › Entity and link types
- **Do:** Add an entity type, then a link type
- **See:** Both in the draft
- **If it isn't there:** You are not an engineer of the dataset

![The Domain model's Add buttons. 1: Add an entity type. 2: Add a link type.](docs/images/walkthrough/p2-model-add.png)

1. Add an entity type
2. Add a link type

<a id="walkthrough-2-3"></a>

#### 2.3 Inspect, Organise, See the impact

- **Who:** the data engineer (`osprey-demo-engineer`)
- **Where:** Domain model diagram
- **Do:** Inspect, Organise, See the impact
- **See:** The changes marked; the impact page
- **If it isn't there:** the steps before this one were not played: `ospreyflow demo --name <deployment> add prison-intelligence --examples-only` plays them again

![The diagram's tools. 1: Inspect. 2: Organise. 3: See the impact.](docs/images/walkthrough/p2-model-impact.png)

1. Inspect the changes
2. Organise the diagram
3. See the impact

<a id="walkthrough-2-4"></a>

#### 2.4 Make live; Versions

- **Who:** the data engineer (`osprey-demo-engineer`)
- **Where:** Impact page, Versions
- **Do:** Make live
- **See:** Version 6 live; Versions lists it
- **If it isn't there:** A pipeline flagged: reopen and publish it

![The impact page. 1: Make live. 2: the version history.](docs/images/walkthrough/p2-model-live.png)

1. Make the draft live
2. Versions

<a id="walkthrough-2-5"></a>

#### 2.5 The sources, and the files not registered yet

- **Who:** the data engineer (`osprey-demo-engineer`)
- **Where:** Load data › Data sources › Sources
- **Do:** Read the table
- **See:** One table: each registered source with its file, columns, marking and refresh, and each file no source reads yet marked "Not registered yet" with a **Register** button. The Register form says before you send it which fields are required: each of those labels reads "(required)"
- **If it isn't there:** `--examples-only`

![Load data › Data sources › Sources. 1: the dataset's sources and the files not registered yet, in one table. 2: Register, on a file not registered yet.](docs/images/walkthrough/p2-sources.png)

*Prototype screen: the released screen replaces it.*

1. The registered sources, and the files not registered yet
2. Register a file that no source reads yet

<a id="walkthrough-2-5a"></a>

#### 2.5a Connect a source: its name, then its kind

- **Who:** the data engineer (`osprey-demo-engineer`)
- **Where:** Load data › Data sources › Connect a source
- **Do:** Read the page; nothing is saved until **Create draft**
- **See:** The heading "Connect a source"; **Name** first; then **What kind of source is it?**, with **A file from your computer** one of the kinds
- **If it isn't there:** the person holds no right to edit pipelines (the page names the right)

![Load data › Data sources › Connect a source. 1: the heading. 2: the name. 3: what kind of source it is.](docs/images/walkthrough/p2-connect.png)

*Prototype screen: the released screen replaces it.*

1. Connect a source
2. Its name first
3. Then its kind; a file from your computer is one of them

<a id="walkthrough-2-5b"></a>

#### 2.5b Cloud storage and other services: read-only

- **Who:** the data engineer (`osprey-demo-engineer`)
- **Where:** Load data › Data sources › Cloud storage and other services
- **Do:** Read the page
- **See:** The services the administrator has declared, by name and kind, and no key: keys are set in Admin › Connections and never shown back. The page has no form
- **If it isn't there:** the services could not be read just now; the page says so

![Load data › Data sources › Cloud storage and other services. 1: the heading. 2: the line that says only declared services can be reached.](docs/images/walkthrough/p2-cloud-storage.png)

*Prototype screen: the released screen replaces it.*

1. Cloud storage and other services
2. Only declared services can be reached; keys are set in Admin › Connections and never shown back

<a id="walkthrough-2-6"></a>

#### 2.6 A source and its settings; its profile (the leaf opens on the first source)

- **Who:** the data engineer (`osprey-demo-engineer`)
- **Where:** Load data › Data sources › A source and its settings
- **Do:** Read the first source's record, then **See its profile**. **Change source** lists the dataset's sources to choose another
- **See:** Marking OFFICIAL, legal basis, the pipelines that read it, then the profile's columns. **Profile of a source** and **Markings and handling codes** open the same way, on the first source; the marking form saves only when you press **Save**
- **If it isn't there:** the steps before this one were not played: `ospreyflow demo --name <deployment> add prison-intelligence --examples-only` plays them again

![Load data › Data sources › A source and its settings, open on the first source. 1: Change source. 2: its settings. 3: See its profile.](docs/images/walkthrough/p2-source-settings.png)

*Prototype screen: the released screen replaces it.*

1. Change source lists the dataset's sources
2. Its settings: kind, marking, legal basis, refresh, the pipelines that read it
3. Its profile

<a id="walkthrough-2-7"></a>

#### 2.7 The dataset map; a pipeline in the editor (Guided, Expert)

*This step's picture is the prototype's: the released screen is still changing, and its picture is taken after the canvas fixes.*

- **Who:** the data engineer (`osprey-demo-engineer`)
- **Where:** Data mappings
- **Do:** Open "Intelligence reports"
- **See:** The pipeline's steps
- **If it isn't there:** the steps before this one were not played: `ospreyflow demo --name <deployment> add prison-intelligence --examples-only` plays them again

![The pipeline editor on Intelligence reports. 1: Guided. 2: Expert.](docs/images/walkthrough/p2-pipeline.png)

*Prototype screen: the released screen replaces it.*

1. Guided
2. Expert

<a id="walkthrough-2-8"></a>

#### 2.8 Test before loading; Deploy

*This step's picture is the prototype's: the released screen is still changing, and its picture is taken after the canvas fixes.*

- **Who:** the data engineer (`osprey-demo-engineer`)
- **Where:** Pipeline editor
- **Do:** Test, then Deploy
- **See:** Rows and the preview graph
- **If it isn't there:** the steps before this one were not played: `ospreyflow demo --name <deployment> add prison-intelligence --examples-only` plays them again

![The pipeline editor after Test. 1: Test. 2: Deploy.](docs/images/walkthrough/p2-pipeline-test.png)

*Prototype screen: the released screen replaces it.*

1. Test before loading
2. Deploy

<a id="walkthrough-2-9"></a>

#### 2.9 The Wings and Watched numbers lists; add a value

- **Who:** the data engineer (`osprey-demo-engineer`)
- **Where:** Load data › Lists
- **Do:** Add a value to Wings
- **See:** Version 2 kept
- **If it isn't there:** the steps before this one were not played: `ospreyflow demo --name <deployment> add prison-intelligence --examples-only` plays them again

![Load data › Lists. 1: Wings. 2: Watched numbers. 3: Add a value.](docs/images/walkthrough/p2-lists.png)

*Prototype screen: the released screen replaces it.*

1. The Wings reference list
2. The Watched numbers screening list
3. Add a value

<a id="walkthrough-2-10"></a>

#### 2.10 Runs and their results

- **Who:** the data engineer (`osprey-demo-engineer`)
- **Where:** Load data › Runs and schedules › Runs
- **Do:** Read the runs, then open **One run, and undoing it**
- **See:** 23 or more runs, succeeded; no rows held. One run opens on the latest run's record, with **Choose another run** at the top; undoing the run is on that page too, for a holder of the Revert loads right, who gives a reason (recorded in the audit and shown to the analysts)
- **If it isn't there:** Undo of a run is on its own page (Load data › Runs and schedules › One run, and undoing it), and the person gives a reason. The operator's command (`python -m scripts.revert_load`, run with the Conduit stopped) still works as a second route.

![Load data › Runs and schedules › Runs. 1: the runs. 2: One run, and undoing it. 3: Run now and schedules.](docs/images/walkthrough/p2-runs.png)

*Prototype screen: the released screen replaces it.*

1. The runs and their results
2. One run, and undoing it
3. Run now and schedules

<a id="walkthrough-2-10a"></a>

#### 2.10a Run now and schedules: test, then load; a schedule

- **Who:** the data engineer (`osprey-demo-engineer`)
- **Where:** Load data › Runs and schedules › Run now and schedules
- **Do:** Choose "Seized handsets' calls" in **Pipeline**, then **Test, then load**; read its schedule
- **See:** The pipeline tested and then loaded, one banner naming both; a refused test stops the load. Its schedule is below. Publish and export writes a release as files; a list of past releases and Promote to live come in a later release
- **If it isn't there:** the person lacks the right to test or to run pipelines (the button says which)

![Load data › Runs and schedules › Run now and schedules. 1: the heading. 2: Test, then load. 3: the schedule.](docs/images/walkthrough/p2-run-now.png)

*Prototype screen: the released screen replaces it.*

1. Run now and schedules
2. Test, then load
3. A schedule

<a id="walkthrough-2-11"></a>

#### 2.11 Data submissions and provenance reports

- **Where:** (parts 7 and 10)
- **If it isn't there:** the steps before this one were not played: `ospreyflow demo --name <deployment> add prison-intelligence --examples-only` plays them again

<a id="walkthrough-part-3"></a>

### 3. Opening the case (analyst)

<a id="walkthrough-3-1"></a>

#### 3.1 Home and Your cases

- **Who:** the analyst (`osprey-demo-analyst`)
- **Where:** Your cases
- **Do:** All, then You're the Author
- **See:** Fenwick Moor; Operation Ledger (yours)
- **If it isn't there:** Hand over not played: `--examples-only`

![Your cases. 1: the second tab. 2: Fenwick Moor throw-overs.](docs/images/walkthrough/p3-cases.png)

1. The cases you are the Author of
2. Open the case

<a id="walkthrough-3-2"></a>

#### 3.2 Open Fenwick Moor throw-overs

- **Who:** the analyst (`osprey-demo-analyst`)
- **Where:** Case › Settings, **What this case is for**
- **Do:** Open it
- **See:** Purpose and the four questions, one answered
- **If it isn't there:** the steps before this one were not played: `ospreyflow demo --name <deployment> add prison-intelligence --examples-only` plays them again

![About this case. 1: the purpose. 2: the four questions.](docs/images/walkthrough/p3-case-about.png)

1. The case's purpose
2. Its questions

<a id="walkthrough-3-3"></a>

#### 3.3 Create a case with a purpose and two questions

- **Who:** the analyst (`osprey-demo-analyst`)
- **Where:** New case
- **Do:** Fill it in, Add another question, Create
- **See:** The new case open
- **If it isn't there:** the steps before this one were not played: `ospreyflow demo --name <deployment> add prison-intelligence --examples-only` plays them again

![New case. 1: the purpose. 2: Add another question. 3: Create case.](docs/images/walkthrough/p3-new-case.png)

1. A purpose
2. Questions
3. Create

<a id="walkthrough-part-4"></a>

### 4. The graph (analyst, Fenwick Moor)

<a id="walkthrough-4-1"></a>

#### 4.1 The graph opens linked

- **Who:** the analyst (`osprey-demo-analyst`)
- **Where:** Graph
- **Do:** Open the Graph tab
- **See:** 28 items, 38 links: people, phones, calls, visits
- **If it isn't there:** The calls not played: `--examples-only`

![Fenwick Moor's graph. 1: people, phones, calls and visits, linked. 2: the legend.](docs/images/walkthrough/p4-graph.png)

1. The case's graph, linked
2. The legend: items and links by type

<a id="walkthrough-4-2"></a>

#### 4.2 Where to start; expand

- **Who:** the analyst (`osprey-demo-analyst`)
- **Where:** the graph of a new, empty case (the one made in 3.3): **Where to start**
- **Do:** Most connected; **Add…** › With its 25 busiest links
- **See:** Items added with their links
- **If it isn't there:** the steps before this one were not played: `ospreyflow demo --name <deployment> add prison-intelligence --examples-only` plays them again

![A new case's empty graph. 1: Where to start. 2: Most connected.](docs/images/walkthrough/p4-start.png)

1. Where to start
2. The most connected items, each with Add…

<a id="walkthrough-4-3"></a>

#### 4.3 The selection bar

- **Who:** the analyst (`osprey-demo-analyst`)
- **Where:** Graph
- **Do:** Choose two items
- **See:** The bar; "Ask about these" arrives in 0.7.6
- **If it isn't there:** the steps before this one were not played: `ospreyflow demo --name <deployment> add prison-intelligence --examples-only` plays them again

![Two items chosen. 1: the selection bar. 2: Ask about these, which arrives in 0.7.6.](docs/images/walkthrough/p4-selection.png)

1. The selection bar
2. Arrives in 0.7.6

<a id="walkthrough-4-4"></a>

#### 4.4 Inspector and Provenance

- **Who:** the analyst (`osprey-demo-analyst`)
- **Where:** Side column › Inspector
- **Do:** Choose Vance, Ryan
- **See:** His facts; how each reached the dataset
- **If it isn't there:** the steps before this one were not played: `ospreyflow demo --name <deployment> add prison-intelligence --examples-only` plays them again

![The Inspector on Ryan Vance. 1: his facts. 2: how each reached the dataset.](docs/images/walkthrough/p4-inspector.png)

1. The Inspector
2. Provenance

<a id="walkthrough-4-5"></a>

#### 4.5 Communities; fold one

- **Who:** the analyst (`osprey-demo-analyst`)
- **Where:** Toolbar › Communities
- **Do:** Press it; fold a group
- **See:** Colours, the key with counts
- **If it isn't there:** the steps before this one were not played: `ospreyflow demo --name <deployment> add prison-intelligence --examples-only` plays them again

![Communities on. 1: the button. 2: the group key.](docs/images/walkthrough/p4-communities.png)

1. Communities
2. Each group's colour and size

<a id="walkthrough-4-6"></a>

#### 4.6 Bubbles by type and by community; Ranking

- **Who:** the analyst (`osprey-demo-analyst`)
- **Where:** Layout; Ranking
- **Do:** Choose each
- **See:** Bubbles; sized by rank
- **If it isn't there:** the steps before this one were not played: `ospreyflow demo --name <deployment> add prison-intelligence --examples-only` plays them again

![Bubbles by type, sized by rank. 1: Layout. 2: Ranking.](docs/images/walkthrough/p4-layout.png)

1. Layout
2. Ranking sizes the items

<a id="walkthrough-4-7"></a>

#### 4.7 The legend's link tick boxes; zoom; full screen; the matrix view

- **Who:** the analyst (`osprey-demo-analyst`)
- **Where:** Legend; Zoom; View
- **Do:** Hide a link type; Full screen
- **See:** The marking stays in full screen
- **If it isn't there:** the steps before this one were not played: `ospreyflow demo --name <deployment> add prison-intelligence --examples-only` plays them again

![The legend and the zoom. 1: the link types. 2: Zoom in. 3: Fit to view.](docs/images/walkthrough/p4-legend.png)

1. Hide or show a link type
2. Zoom
3. Fit to view

<a id="walkthrough-part-5"></a>

### 5. Timeline, map, site plan, trail and search (analyst)

The grey van and the throw-overs tied to vehicles and people are chapter 12 of the Prison Intelligence demo: §8d of this guide walks it at the close.

<a id="walkthrough-5-1"></a>

#### 5.1 The dock and the Timeline page; filter; swimlanes; choose an event

- **Who:** the analyst (`osprey-demo-analyst`)
- **Where:** Timeline
- **Do:** Swimlanes; filter Throw-overs; choose 15 March
- **See:** The two throw-overs
- **If it isn't there:** the steps before this one were not played: `ospreyflow demo --name <deployment> add prison-intelligence --examples-only` plays them again

![The Timeline as swimlanes. 1: the view. 2: the filter rail.](docs/images/walkthrough/p5-timeline.png)

1. Swimlanes: events by kind
2. Filter: window, kinds, item

<a id="walkthrough-5-2"></a>

#### 5.2 The case map's tabs; Throw-overs at Yards 03 and 04; Places

- **Who:** the analyst (`osprey-demo-analyst`)
- **Where:** Map
- **Do:** Throw-overs; Places, filtered
- **See:** Counts by yard
- **If it isn't there:** Throw-overs missing: maps step not played

![The case map's Throw-overs. 1: the tab. 2: the yards and their counts.](docs/images/walkthrough/p5-map.png)

1. The Throw-overs tab
2. Counts by yard

<a id="walkthrough-5-3"></a>

#### 5.3 Add a site by three points; the Site plan layer

- **Who:** the analyst (`osprey-demo-analyst`)
- **Where:** Maps and sites › Sites; Map
- **Do:** Add a site, three points
- **Then:** Open a site plan and choose **Draw the grid** (the grid's cells are drawn over the plan)
- **See:** The plan pinned; the layer on by default
- **If it isn't there:** the steps before this one were not played: `ospreyflow demo --name <deployment> add prison-intelligence --examples-only` plays them again

![The case map with Fenwick Moor's site plan. 1: the Site plan layer.](docs/images/walkthrough/p5-site.png)

1. The Site plan layer, on by default

<a id="walkthrough-5-4"></a>

#### 5.4 The grey van's trail

- **Who:** the analyst (`osprey-demo-analyst`)
- **Where:** Map › Trail
- **Do:** Choose the van, Play
- **See:** Its sightings; "between two sightings the position is not known"
- **If it isn't there:** the steps before this one were not played: `ospreyflow demo --name <deployment> add prison-intelligence --examples-only` plays them again

![The grey van's trail. 1: Trail. 2: Play.](docs/images/walkthrough/p5-trail.png)

1. Trail
2. Play the van's sightings

<a id="walkthrough-5-5"></a>

#### 5.5 Search "Vance" in this case and across your cases; Show; Where from; Add to the graph

- **Who:** the analyst (`osprey-demo-analyst`)
- **Where:** Search
- **Do:** Search, Add to the graph
- **See:** Results grouped by type; two tabs
- **If it isn't there:** the steps before this one were not played: `ospreyflow demo --name <deployment> add prison-intelligence --examples-only` plays them again

![Search for Vance. 1: the two tabs. 2: the people.](docs/images/walkthrough/p5-search.png)

1. This case, or across your cases
2. Results grouped by type

Chapters 9 to 12 of the story are walked in §8c (Prison Intelligence: monitoring in chapters 9 to 11) and §8d (chapter 12, throw-overs tied to vehicles and people), further down this guide.

<a id="walkthrough-part-6"></a>

### 6. The drawing board (analyst, then administrator)

<a id="walkthrough-6-1"></a>

#### 6.1 The case's documents; the Wing F search note's findings

- **Who:** the analyst (`osprey-demo-analyst`)
- **Where:** Documents › Wing F search note.txt
- **Do:** Place one, dismiss one
- **See:** 14 findings: 5 placed, 5 dismissed
- **If it isn't there:** the steps before this one were not played: `ospreyflow demo --name <deployment> add prison-intelligence --examples-only` plays them again

![The Wing F search note's findings. 1: Place on the board. 2: Dismiss.](docs/images/walkthrough/p6-note.png)

1. Place a finding
2. Dismiss one

<a id="walkthrough-6-2"></a>

#### 6.2 The Wing F phones board

- **Who:** the analyst (`osprey-demo-analyst`)
- **Where:** Board
- **Do:** Open it
- **See:** 7 items, 2 links; boxes by state
- **If it isn't there:** the steps before this one were not played: `ospreyflow demo --name <deployment> add prison-intelligence --examples-only` plays them again

![The Wing F phones board. 1: suggestions. 2: the board.](docs/images/walkthrough/p6-board.png)

1. Suggested from documents
2. Your board, boxes by state

<a id="walkthrough-6-3"></a>

#### 6.3 Add an item and a link; drop a file

- **Who:** the analyst (`osprey-demo-analyst`)
- **Where:** Board
- **Do:** Add an item; draw a link
- **See:** Added, in Your board
- **If it isn't there:** the steps before this one were not played: `ospreyflow demo --name <deployment> add prison-intelligence --examples-only` plays them again

![Adding to the board. 1: Add an item. 2: the board's hint: double-click to add, drag from an item to link it.](docs/images/walkthrough/p6-board-add.png)

1. Add an item
2. Double-click to add; drop a file to attach a picture

<a id="walkthrough-6-4"></a>

#### 6.4 Submitted data's tabs; a second person verifies

- **Who:** the administrator (`osprey-demo-admin`)
- **Where:** Submitted data (as `osprey-demo-admin`)
- **Do:** Verify the new item
- **See:** Verified
- **If it isn't there:** You added it: another person verifies

![Submitted data. 1: the tabs. 2: Verify.](docs/images/walkthrough/p6-submitted.png)

1. The tabs by state
2. A second person verifies

<a id="walkthrough-part-7"></a>

### 7. Data submissions (data engineer)

<a id="walkthrough-7-1"></a>

#### 7.1 Review submitted data: dry run, merge one, reject one

- **Who:** the data engineer (`osprey-demo-engineer`)
- **Where:** Load data › Data submissions › Review submitted data
- **Do:** Dry run; Merge; Reject with a reason
- **See:** 3 merged
- **If it isn't there:** Not an Author of the dataset

![Review submitted data. 1: Dry run. 2: Merge. 3: Reject.](docs/images/walkthrough/p7-review.png)

1. A dry run first
2. Merge
3. Reject, with a reason

<a id="walkthrough-part-8"></a>

### 8. Rules and alerts

The monitoring chapters 9 to 11 (P1 to P4) are §8c of this guide: what each rule watches for and how its alerts were seeded.

<a id="walkthrough-8-1"></a>

#### 8.1 Each kind of rule, read

- **Who:** the analyst (`osprey-demo-analyst`)
- **Where:** Rules and alerts › Rules
- **Do:** Open each seeded one
- **See:** Sentence, watched pattern, hotlist, screening list, scheduled
- **If it isn't there:** the steps before this one were not played: `ospreyflow demo --name <deployment> add prison-intelligence --examples-only` plays them again

![The Rules page's kinds. 1: one kind of item. 2: several items. 3: hotlists. 4: screening lists.](docs/images/walkthrough/p8-rules.png)

1. A sentence
2. A watched pattern
3. Hotlists
4. Screening lists

<a id="walkthrough-8-2"></a>

#### 8.2 Create a rule as a sentence; preview, Test, Deploy

- **Who:** the administrator (`osprey-demo-admin`)
- **Where:** Rules and alerts › Alert rules › One kind of item (**Write a new rule**)
- **Do:** Write it as a sentence; **Test over the last 30 days**; **Deploy the rule** (as `osprey-demo-analyst`)
- **See:** "Test said N"; deployed
- **If it isn't there:** Deploy needs another person than the writer

![Write a new rule. 1: the page. 2: the rule as a sentence.](docs/images/walkthrough/p8-rule-new.png)

1. Write the rule
2. The rule, as a sentence

<a id="walkthrough-8-3"></a>

#### 8.2b The alerts already on the demo

Playing the monitoring chapters (`ospreyflow demo --name <deployment> add prison-intelligence --examples-only`) leaves three alerts in the queue, in this order: **H1**, a hotlist match on the coordinator's number when the second seized-phone batch loads; **H2** (high), the same number on a social-visit booking; and **S1** (high), a rule's match on a number nobody owns that the third group member's PIN account called twice. The high ones close only by a proposal and a second person's approval (section 8.5). All are synthetic. The fuller account is §8c.

#### 8.3 The queue; claim; open an alert

- **Who:** the analyst (`osprey-demo-analyst`)
- **Where:** Alerts
- **Do:** Claim; open
- **See:** Why, the rule, what matched; severity
- **If it isn't there:** the steps before this one were not played: `ospreyflow demo --name <deployment> add prison-intelligence --examples-only` plays them again

![The alert queue. 1: the alerts. 2: Claim.](docs/images/walkthrough/p8-queue.png)

1. The queue, with severity
2. Claim an alert

<a id="walkthrough-8-4"></a>

#### 8.4 Show on the graph; the map and timeline; Add to a dossier

- **Who:** the analyst (`osprey-demo-analyst`)
- **Where:** An alert
- **Do:** Show on the graph
- **See:** Its items lit; the context line
- **If it isn't there:** the steps before this one were not played: `ospreyflow demo --name <deployment> add prison-intelligence --examples-only` plays them again

![An alert. 1: Show on the graph. 2: Add to a dossier.](docs/images/walkthrough/p8-alert-graph.png)

1. Show on the graph
2. Add to a dossier

<a id="walkthrough-8-5"></a>

#### 8.5 Close an alert; a high alert waiting for a second person; a withheld item

- **Who:** the analyst (`osprey-demo-analyst`)
- **Where:** Alerts
- **Do:** Close; read the closing one
- **See:** the alert **Closing**, "waiting for a second person to approve it"
- **If it isn't there:** the steps before this one were not played: `ospreyflow demo --name <deployment> add prison-intelligence --examples-only` plays them again

![The queue with every state. 1: the alert waiting for a second person.](docs/images/walkthrough/p8-close.png)

1. A high alert waits for a second person

<a id="walkthrough-part-9"></a>

### 9. Reports and dossiers

<a id="walkthrough-9-1"></a>

#### 9.1 "Throw-over weeks", read; Figures and Trends

- **Who:** the analyst (`osprey-demo-analyst`)
- **Where:** Reports
- **Do:** Open it
- **See:** Four blocks; the withheld-source note
- **If it isn't there:** the steps before this one were not played: `ospreyflow demo --name <deployment> add prison-intelligence --examples-only` plays them again

![The Throw-over weeks report. 1: its title. 2: Edit.](docs/images/walkthrough/p9-report.png)

1. A published report
2. Edit it

<a id="walkthrough-9-2"></a>

#### 9.2 Create a report; add, move and resize blocks; cite a block; publish

- **Who:** the analyst (`osprey-demo-analyst`)
- **Where:** Reports › Create a new report
- **Do:** Add a block; drag; Cite in a dossier; Publish
- **See:** Published
- **If it isn't there:** the steps before this one were not played: `ospreyflow demo --name <deployment> add prison-intelligence --examples-only` plays them again

![A new report. 1: Add a block. 2: Place and size. 3: Cite in a dossier.](docs/images/walkthrough/p9-report-new.png)

1. Add a block
2. Move and resize
3. Cite a block

<a id="walkthrough-9-3"></a>

#### 9.3 The three dossiers; one citing a block, one citing an alert

- **Who:** the analyst (`osprey-demo-analyst`)
- **Where:** Dossiers
- **Do:** Open each
- **See:** Items for and against
- **If it isn't there:** the steps before this one were not played: `ospreyflow demo --name <deployment> add prison-intelligence --examples-only` plays them again

![The case's three dossiers. 1: the handset dossier.](docs/images/walkthrough/p9-dossiers.png)

1. The handset dossier: it cites the journey alert

<a id="walkthrough-9-4"></a>

#### 9.4 Create a dossier; add items for and against; comment; a version; Compare; mark answered

- **Who:** the analyst (`osprey-demo-analyst`)
- **Where:** Dossiers › New
- **Do:** As listed
- **See:** The question answered
- **If it isn't there:** the steps before this one were not played: `ospreyflow demo --name <deployment> add prison-intelligence --examples-only` plays them again

![A new dossier. 1: the hypothesis. 2: its field's label.](docs/images/walkthrough/p9-dossier-new.png)

1. A dossier for a question
2. Every change is a version; Compare shows two

<a id="walkthrough-part-10"></a>

### 10. Provenance and accountability

<a id="walkthrough-10-1"></a>

#### 10.1 The dataset's provenance report

- **Who:** the data engineer (`osprey-demo-engineer`)
- **Where:** Load data › Provenance reports › Provenance report
- **Do:** Open it
- **See:** Sources, runs, markings
- **If it isn't there:** the steps before this one were not played: `ospreyflow demo --name <deployment> add prison-intelligence --examples-only` plays them again

![Load data › Provenance reports › Provenance report. 1: the report.](docs/images/walkthrough/p10-provenance.png)

1. The dataset's provenance report

<a id="walkthrough-10-2"></a>

#### 10.2 An item's provenance

- **Who:** the analyst (`osprey-demo-analyst`)
- **Where:** Graph › Inspector › Provenance
- **Do:** Open it
- **See:** How it reached the dataset
- **If it isn't there:** the steps before this one were not played: `ospreyflow demo --name <deployment> add prison-intelligence --examples-only` plays them again

![An item's provenance. 1: how it reached the dataset.](docs/images/walkthrough/p10-item.png)

1. How the item reached the dataset

<a id="walkthrough-10-3"></a>

#### 10.3 Case settings' history, with names

- **Who:** the administrator (`osprey-demo-admin`)
- **Where:** Case › Settings › History
- **Do:** Read
- **See:** Who did what, by name
- **If it isn't there:** the steps before this one were not played: `ospreyflow demo --name <deployment> add prison-intelligence --examples-only` plays them again

![Case settings › History. 1: the case's history with names.](docs/images/walkthrough/p10-history.png)

1. Who did what, by name

<a id="walkthrough-10-4"></a>

#### 10.4 Your account; Admin › Audit

- **Who:** the administrator (`osprey-demo-admin`)
- **Where:** Admin › Audit
- **Do:** Filter by the analyst
- **See:** Every action
- **If it isn't there:** the steps before this one were not played: `ospreyflow demo --name <deployment> add prison-intelligence --examples-only` plays them again

![Admin › Audit. 1: the audit log.](docs/images/walkthrough/p10-audit.png)

1. Every action, by person

> **Coming in 0.7.6:** Ask AI, and *Ask about these* in the graph's selection bar.
<!-- walkthrough:end -->

---

## Part 2 — Reference

What can be demonstrated today, the other scenarios and the demo datasets.

---

## 0. System requirements

**Minimum: 16 GB system RAM, with the Docker Desktop VM allocated 10GiB of it** (Docker Desktop
→ Settings → Resources → Memory). **32GiB total system RAM is the comfortable floor**, not the
minimum — 16 GB leaves the remaining 6GiB to cover macOS/Docker Desktop's own overhead, the
Conduit, the Glass, and a browser tab actually rendering the Glass, which is tight rather than
comfortable. Both numbers come from measuring this stack directly, not from a vendor
specification: ArcadeDB alone peaked at 7.75GiB in a demo rehearsal, above an earlier measurement's
5.2–6.9GiB range — corrected here rather than left stale, since the 10GiB VM floor above already
covers the higher figure with headroom. The Docker
Desktop VM's default allocation on a typical machine, 8GiB, is not enough headroom above either
figure to run reliably — this was measured as repeated out-of-memory kills before the VM allocation
was raised).

**The containers this demo actually needs: ArcadeDB, Postgres, Valkey, MinIO.** Plus the Conduit
(`uvicorn`, a host process — §3.2 below) and the Glass (the page service, `apps/pages`, also a host process —
§3.2 below). `make dev-up` starts three more — **Ollama, LiteLLM and speaches —
and none of the three is required for either acceptance scenario** (`08_ACCEPTANCE_SCENARIOS.md`'s
own A1–A15/B1–B21, checked directly: neither calls `ModelPort` anywhere; both fixtures are built
entirely through structured recipe/CSV ingest, never free-text extraction). Stopping all three
after `make dev-up` (`docker stop compose-ollama-1 compose-litellm-1 compose-speaches-1`) does not
affect either scenario and meaningfully reduces the memory this demo needs to survive.

**What is unavailable without Ollama/LiteLLM:** free-text entity extraction — "ingest a witness
statement, extracted entities appear as `inferred` with correct source spans" — real and already
built, demonstrable through the API — and anything built on top of it.
Neither of the two acceptance-scenario demo cases in §1 below needs it. `speaches` (speech-to-text)
is not used anywhere in this codebase's own routes or either scenario; nothing is lost by leaving
it stopped.

---

## 1. What you can demo today

Every demo case below has a **distribution class** (`06_DECISIONS.md` ADR-035): `shipped` means it
is allowed inside an artefact given to a customer or tester; `internal` means it must never leave
this project, in any form, at packaging time. Both are enforced mechanically: the fail-closed
registry `scripts/demo_registry.py` names every demo and its class, and the packaging gate refuses
an internal demo's data in any built artefact. The installable **demo packs** are listed by
`python -m scripts.demo_packs` — Operation Ledger, Fixture Corp and HMP are seeded from code in this
repository, and so is the Prison Intelligence Dataset; PaySim is a download, checked by size and
SHA-256, that never travels inside an artefact (`06_DECISIONS.md` ADR-114 Amendment 1).

| Demo case | Distribution | State | What it shows |
| --- | --- | --- | --- |
| **Scenario A, steps A1–A11** (HMP fixture) | `shipped` | **Built and exit-verified** (automated CI — `glass-perf`/`glass-keyboard`/`glass-map-verify` and the acceptance-scenario test suite). **Live-walkthrough verification through a running Glass: recorded in an internal rehearsal log** for exactly which sub-steps have actually been driven through a browser and which have not | Timeline, map, cross-filtering, boundary and site-grid filters, the weekend and time-of-day findings, the site hotspot |
| **The Ingest Studio**, Connect → Publish (CDR fixture) | `shipped` | **Built and exit-verified** | Onboarding a new source without touching the ontology: profiling, row-template mapping, dry-run verify, publish with versioning |
| Scenario A, A12 (Clique Metric) | `shipped` | **Built and verified through the Glass** — computed and ranked after a real keyboard-driven expansion (an internal rehearsal log) | Ranking the insular subgroup |
| Scenario A, A13–A15 (assessment, export) | `shipped` | **Built; partly verified through the Glass** — the assessment composer opens from the Inspector and the export drawer offers all three kinds, both asserted live. **Submitting a judgement end to end, and the S2-marked-item blocked-then-justified path, are still not walked through a browser** (recorded in an internal rehearsal log, §4) | — |
| Scenario B (comms and identity pivot) | `shipped` | Partly built; the remaining work is split across several build stages by ADR-022 | — |
| **Extraction and entity resolution** | `shipped` | Built, **API only** | Demonstrable to engineers through the API; there are no screens yet |
| **Scenario C — "Fixture Corp"** (a synthetic corporate-email network, R24, AMLSim-*shaped* generator) | `shipped` | **Built** (`scripts.seed_fixture_corp`) — its four ADR-035 §C5 properties are **verified structurally** (`tests/scenarios/test_fixture_corp_shape.py`). Moving the resolution threshold live is now verified through the Glass. **`explain`, the pathfinder and path-length comparison are not, and currently cannot be: no Fixture Corp entity can be loaded into the working set** — 0 of its 65 Persons carry any of the identifiers search matches on, against 400 of 400 for HMP (measured directly). See §6 and the internal rehearsal log, §4. Not the ~150-employee Enron-shaped corporation §6 and Scenario C (C1–C20) describe — see §6 | See §6 |
| **Operation Ledger** (preventive AML: structuring ring, onboarding screened before commit, ownership through a trust) | `shipped` | **Built and walked live** (`scripts.seed_ledger_fixture`; ADR-109, ADR-113). **The monitoring week** (ADR-108 Amendment 5, §8b below): the seed also writes the bank's next weekly export out of the Studio's sight and subscribes a synthetic UK Sanctions List (FCDO format; ADR-133 Amendment 6); three mid-demo commands copy files only and leave the Conduit running (`python -m scripts.seed_internal ledger --release-week-2`, `--release-list-update`, `--reset-week-2`). As the week loads, a rapid-movement and a circular-flow rule each raise one alert and a hotlist on a mule's account raises a third; a list update raises a screening alert on an existing customer; the pass-through is closed as *Referred* and goes into the monitoring figures. The reset cannot revert the week's load (it names `scripts.seed_internal ledger --revert-load`, which runs the revert inside the deployment) or retire the rehearsal's rules and hotlist. **Live walkthrough of the week not yet recorded** | Alerts explained in words, ownership traced, trends; the monitoring week's four alerts in Monitoring |
| **Prison Intelligence Dataset (synthetic)** (a fictional jail's records, loaded through the Ingest Studio from source files by twenty-two recipes; every element is OFFICIAL but chapter 12's, which is PUBLIC (R49)) | `shipped` | **Built** (`scripts.seed_pid`; ADR-127 Amendments 23, 30 to 32 and 41): seeded, as the demo data engineer, with `ospreyflow demo add prison-intelligence`, which prints and checks the demo's numbers as it finishes, once `components.post_ingest_resolution: false` is set in the deployment's `osprey.yaml` and applied with `ospreyflow apply` (an install that chooses the demo pack writes it itself; `demo add` refuses while it is on, as do the reset and `--release-batch-2`; ADR-127 Amendment 46); restored between rehearsals with `python -m scripts.seed_internal prison-intelligence --reset-live --stop-api`, and carrying two mid-demo commands that leave the Conduit running (`--release-batch-2`, which lists chapter 9's three files: the second seized-phone batch, the week's visit bookings and the PIN first contacts; `--publish-reports-fallback`, which publishes chapter 4's reports pipeline from its committed file and loads nothing: *Intelligence reports*, then *Report incidents*, are still run from the Studio). **Monitoring in the storyline** (Amendment 41; §8c below): in chapter 9 a hotlist on the coordinator's number fires on the seized-phone batch and again on a visit booking, before the visit, and a rule written as a sentence, saved as a draft and tested by the case's Author and deployed by an analyst who did not write it, flags the PIN first contacts' call to the number on a seized handset; chapter 10 closes two of the three as *Referred* (the visit-booking alert by its owner alone; the rule alert's close proposed, and approved by a second person, which the demo shows from a slide since it has one analyst account), adds a weekly alert trend and reads the monitoring figures (on the case's Figures page, otherwise a slide); chapter 11's pack carries the first alert, still open. **Chapter 12** (§8d, release 0.7.5): throw-overs tied to vehicles and people seen on cameras, loaded last by `--release-chapter-12` and three paused watches. Retire the rehearsal's rule before the next run: the reset cannot. **Live walkthrough not yet recorded** | Data feeds with each source's last run, the live reports load, and chapter 9's three alerts in Monitoring |
| **Prison Intelligence Dataset: scale cohort (synthetic)** (3,000 prisoners and 30,000 links across six establishments, written straight from the generator's plan; every element is OFFICIAL) | `shipped` | **Built** (`scripts.seed_pid_scale`; ADR-127 Amendment 40): seeded with `ospreyflow demo add prison-intelligence-scale`, into its own case, which reads only that dataset. The paste list for Add many from a list is `python -m scripts.write_pid_files --out DIR --profile scale`, which writes `scale_cohort_list.txt`. It makes no load record, so the rehearsal reset does not touch it and a second run changes nothing. **Live walkthrough not yet recorded** | Added with all their links, the 3,000 open as a working set of more than 10,000 links, grouped by community |
| **Cyber intrusion (synthetic)** (a fictional threat actor's campaign against a water company, as a STIX 2.1 bundle: its backdoor, two command-and-control servers, indicators and observed traffic; documentation-range addresses only) | `shipped` | **Built** (`scripts.seed_cyber_intrusion`; ADR-138): generated deterministically by `packages/demo_fixtures/cyber_intrusion.py` and seeded with `ospreyflow demo add cyber-intrusion` into its own case, whose domains are STIX; the `cyber` starter loads it. **Live walkthrough not yet recorded** | Threat actor, campaign, malware and infrastructure on the graph; the observed traffic on the timeline |
| **PaySim** (6.36 million simulated mobile-money transactions; CC BY-SA 4.0, Lopez-Rojas, Elmir and Axelsson, EMSS 2016) | `shipped`, as a **download** only — never inside an artefact | **Built** (`scripts.seed_paysim`); the demo pack is checked by size and SHA-256 before it is seeded, and carries its licence and attribution | The same views at scale: where to start and the timeline over every event |
| **VAST Challenge dataset** (generated fixture) | `internal` | Decided (ADR-026); fixture not yet built | See §7 |
| **VAST Challenge dataset** (the published files themselves) | Not admitted, any class | ADR-026: "standing rule 3 is not amended" — never in this repository or CI, shaped or verbatim. ADR-138 decision 3 ships only a manifest and a recipe for two challenges (`vast-2012-mc2`, `vast-2008-mc3`), for an administrator's own download into their own deployment (`ospreyflow demo add public`); the data never enters the project | See §7 |

The honest summary: **Scenario A on the HMP fixture is the demo actually driven through the
Glass**, and it is a good one — as of 26 September 2026 that now includes A12's Clique Metric and
the local PMTiles basemap rendering real tiles, both asserted by automated live specs rather than
by eye. Fixture Corp is built and structurally proven, and its resolution threshold is
demonstrable, but the rest of it cannot be shown in the Glass at all until it gains a searchable
identifier or the query builder gains a way to load its results. an internal rehearsal log
has the honest state of what has, and has not, actually been driven through a browser.

### Probable matches (synthetic), with Fixture Corp

Seeded with Fixture Corp (`ospreyflow demo add fixture-corp`, through `scripts.seed_probable_matches`;
0.7.6 hand-offs 009 and 011). Every name, date and address is invented by a seeded generator. Two
datasets: **"Probable matches (synthetic demo)"**, read by its own case and by "Property seizures
review (synthetic demo)", and **"Probable matches, small (synthetic demo)"**, read by one case.

- **The large dataset's own rules** compare family names and given names (Jaro-Winkler), the date of
  birth and the **address**, which its own domain model adds to Person (ADR-021 Amendment 3). Prison
  records and property seizures carry an address; phone subscriber records do not.
- **As seeded, the links are scored with the default weights.** Each band has its examples: probable
  (95% and over, drawn as a dashed link), possible (80% to 95%, found by search alone) and below 80%
  (never shown). "Vance, Ryan" (prison records) and "R Vance" (phone subscribers) score 98.1%;
  "Ryan VANCE" (property seizures, seized at another address) scores 99.97%, the address being the one
  field that lowers him; a namesake born on another day scores 76.6% and is never grouped.
- **Trained figures appear after training** (the prototype shows about 89% and 97%, measured under Splink
  3.9.9; under Splink 5.0.0 they are a little lower, 0.7.6 item P.U). The large dataset is over the
  training floor (500 records, 10,000 compared pairs). Train the Person weights as one holder of Edit
  matching rules, then publish them as a second (ADR-021 Amendment 2; today through the Conduit's
  routes, `POST /v1/datasets/probable-matches/probable-match-rules/Person/training` and `…/{version}/publish`:
  the Domain model page's controls are not built yet): the dataset is scored again
  in the background, and Ryan VANCE moves to **84.6%** (the other address now lowers him by about 3)
  and R Vance to **95.8%**. Each open case reading the dataset says "Probable matches were updated on"
  that day.
- **The small dataset** has 60 records, under the floor: training it is refused with "This dataset has
  60 of the 500 records needed to train."
- **Two decisions** are in the first case: a pair confirmed the same (added by one analyst, verified by
  a second) and a pair marked not the same, with its reason.

### The walkthrough mode: a complete demo with the reader's own steps left to do

`ospreyflow demo --name <deployment> add prison-intelligence --complete --walkthrough` (or
`--examples-only --walkthrough` on a demo pack already added) plays every worked example **except the
steps Part 1's walkthrough asks a person to do**, so each is there to do (0.7.6 item 8.40):
**1.3** the default map is not made (Make this the default map); **2.2** and **2.4** the domain
model's version 4 is not made (add an entity type and a link type, then Make live); **7.1** the
three verified items are not merged (Dry run, Merge, Reject). Everything the walkthrough only reads
is played. The table is `WALKTHROUGH_LEFT` in `scripts/pid_examples.py`, held to this guide's
headings by a test.

---

## 2. Before you start: minting a token and a JWKS fixture

Moved to the developer guide, §11.0 (`docs/developer-guide.md`), with bringing a demo environment up by hand. An install made with `ospreyflow install` and a demo pack needs none of it: part 1 of this guide starts there.

## 3. Bringing up a demo environment

Moved to the developer guide, §11 (`docs/developer-guide.md`): each subsection keeps its number after the 11 (§3.2 is §11.2, §3.7a is §11.7a), so an older reference still finds its place.

## 4. The Scenario A walkthrough

The analyst-facing narrative. Full step definitions and assertions are in
`08_ACCEPTANCE_SCENARIOS.md`; this is the version to talk through while driving.

**The setting.** A fixed site — a prison — with recorded incidents, movements and associations
between people. The question is whether a pattern exists in where and when things happen, and
whether a particular subgroup is unusually insular.

1. **Seed a working set** from the fixture's person population, and expand into their associations.
   Point out that expansion previews its cardinality before running: the analyst is never
   surprised by ten thousand nodes, and a result that would exceed the working-set cap returns a
   typed error offering three ways forward rather than silently truncating.
2. **Open the timeline.** The density strip shows event counts over the period. Brush a range and
   watch the canvas and the map restrict to it. Switch to the cyclical weekday-by-hour view — this
   is where the weekend and time-of-day findings become visible, and it is the most persuasive
   single moment in the demo.
3. **Open the map.** The basemap is OpenStreetMap built locally to PMTiles — no account, no key,
   no network at run time, which is worth saying aloud to anyone who has sat through a demo that
   died on an expired API key. Attribution and licence render with the layer and travel onto
   exports.
4. **Draw a boundary filter** on the map and watch the timeline and canvas restrict. Cross-filtering
   runs in every direction: canvas, timeline, map and histograms are four views of one working set.
5. **Open the site grid.** An uploaded site image, control points, a drawn grid whose cells are real
   `Location` entities. Filter to a cell and find the hotspot.
6. **Inspect a node.** Properties, provenance, the source excerpt, and the handling marking. Make
   the point that provenance is per-element and that model-derived values sit at `inferred` until a
   human confirms them — nothing is promoted automatically, and no confidence threshold promotes on
   the analyst's behalf.
7. **Open the reports for the filtered selection** (`08`'s A6). Each report is a `Document` that
   links back to the file and the row it came from — worth showing because "where did this come
   from" is the first question anyone asks of an intelligence product, and the answer is one click
   rather than a spreadsheet lookup.
8. **Open a message document** (`08`'s B6). The message text renders with the extracted entities
   highlighted **in place**, each span drawn as `inferred` rather than asserted. Two things to say
   while it is on screen: the highlight is anchored to a character span in the *source* text, not
   to a copy of it; and a span whose node the viewer may not see is dropped from the response
   entirely rather than shown redacted, because a redacted highlight still says "something was
   found here".

   **Before this step, submit a document.** Extraction is the only part of the demo that needs the
   model tier, so it is also the only part that will not work in the first minute or two after a
   first install — the models are still being pulled (§3.7 has the check). The pinned demo model
   is a 0.5B one chosen for size and speed, not for extraction quality: it will sometimes return
   nothing from a short document, and running the extraction again is the honest thing to do in
   front of an audience rather than pretending otherwise. A 7–14B model is what
   `03_CONDUIT_MIDDLEWARE.md` §5.2 names as the production default.

7. **Rank the insular subgroup (A12).** Metrics panel → Primary metric → Clique Metric. Expand at
   least one node first: the metric measures how tightly a node's neighbours interconnect, so on
   an unexpanded single node it correctly ranks nothing.
8. **Record a judgement, and export (A13–A15).** Inspector → Judgements → "Add judgement, gap or
   assumption". Then Export ⚙. An export carrying an item the principal may not release is
   refused with every reason named — never silently dropped — and an overridable refusal takes a
   justification and an originator reference before it will resubmit.

**Corrected.** This section previously ended with "what to avoid promising: the Clique Metric [...]
is not yet built. The assessment objects, export and handling gate are not yet built either." All
of it is now built, and §1's own table had already said so — §4 was left contradicting it.
Steps 7 and 8 above were walked against a real stack (an internal rehearsal log).

**What to avoid promising.** Entity resolution's threshold control and `explain` work, but
**Fixture Corp cannot be loaded into the working set at all** — see §6. Demonstrate resolution on
the HMP fixture or through the API. A13–A15's composer and export drawer open and are proven to;
submitting a judgement end to end and driving the S2 blocked-then-justified path have not been
walked through a browser.

### 4.1 Marking a node for suppression — new, and worth showing

**Owner ruling R7, 27 September 2026 — TENTATIVE**, so treat this as a preview rather than a
settled feature when describing it to an audience.

Open the radial menu on any node (`\` from the keyboard, or right-click) and choose **Mark for
suppression**. The node carries a marker afterwards; the menu item flips to **Remove suppression
mark**, and taking it off leaves nothing behind.

What to say while doing it, because it is the point of the design: **marking suppresses nothing.**
The record stays in every view, its revision does not move, and nothing is hidden from anyone. R7
makes retraction two steps precisely so that no record is ever suppressed on the strength of a
click — the suppression itself is meant to arrive as evidence through the Ingest Studio.

**What not to promise:** that second step is **not built**. A suppression today still takes effect
through the existing retract route, not through an ingested retraction record.
`06_DECISIONS.md` ADR-046's addendum records the two decisions it waits on.

---

## 5. Troubleshooting

Every item here has actually happened during this build.

**ArcadeDB is unhealthy, or the container is killed with exit 137.** Memory contention on the host's
Docker VM, recorded four times now in `deploy/compose/dev.yaml`'s own notes — under concurrent
schema DDL, under a heavy sequential fixture build, alongside Ollama's resting footprint, and under
disk exhaustion. Raising the Docker VM's memory ceiling is a host setting, not an in-repo fix. If
you are demonstrating rather than developing, stopping the `ollama`, `litellm` and `speaches`
services frees the most headroom and Scenario A does not need any of them.

**ArcadeDB will not start and the volume looks full.** Orphaned `conformance_*` databases from an
interrupted conformance run. ArcadeDB opens every database directory it finds at start-up, so dead
test databases cost start-up memory as well as disk. The conformance suite now sweeps stale ones
automatically at session start; older orphans may need clearing by hand from the volume, and the
real dev database is named `ospreyflow` — leave it alone.

**The graph has data but the timeline is empty.** Almost always the wrong `--investigation-scope`
at seed time. See §3.4.

**Connections to Postgres behave strangely.** Check nothing else on the host is listening on `5432`.
The container publishes on `5433` precisely because of this.

**The Glass loads but every request is rejected.** An expired token — the test helper's default is
five minutes. See §2.

---

## 6. Scenario C — the synthetic corporate-email demo — `shipped`, R24

**Built, and narrower than the Scenario C script's own planning-document description — corrected
here rather than left stale.** The Scenario C script (C1–C20) describes "Fixture
Corp" as around 150 fabricated employees, a five-level hierarchy and four departments, structural
statistics modelled on published corporate-email network research. What `scripts.seed_fixture_corp` actually
builds and `tests/scenarios/test_fixture_corp_shape.py` proves is `06_DECISIONS.md` ADR-035 §C5's
own narrower property fixture, not that corporation: **five resolution `Person` pairs** (ten nodes,
seventeen `SAME_AS` edges at descending scores, so entity resolution at τ 0.99/0.95/0.80 produces
visibly different projections), **three community-ring fraud rings** (twenty-one nodes, sixty-three
edges, for Louvain to actually find structure in), and **one path-spoke hub with eight spokes**
(lengths 1–8, exercising the pathfinder's full supported range, including a `SECRET`-classified
shortcut on the length-3 spoke for the access-control-lengthened-path property) —
**AMLSim-*shaped*, not AMLSim-generated** (neither candidate generator ADR-035 §C5 originally named
turned out to be pip-installable; `06_DECISIONS.md` ADR-035 §C5's own addendum has the full record).
Whether the ~150-employee corporation the Scenario C script describes is still to be
built, and whether it replaces or sits beside this property fixture, is undecided — the property
fixture satisfies ADR-035 §C5's own minimum bar, not Scenario C's full C1–C20 script. `06_DECISIONS.md`
ADR-035 gives Fixture Corp its own distribution class (`shipped`) — it is the demo this platform
can actually put in front of a customer.

**Resolved by owner ruling R4 — Fixture Corp entities now carry a searchable
identifier.** Every `Person` has a synthetic `nino` and every `Organisation` an `org_ref`, both
deterministic from the node id, so the search box reaches them like any HMP entity. `QQ` is a
prefix HMRC never issues, so no value can collide with a real person's NINO. ADR-035 §C5's five
resolution scores were re-measured either side of the change and are bit-for-bit identical; that
addendum has the table.

**What to type.** These are stable across reseeds:

| Entity | Search for | What it is |
| --- | --- | --- |
| `corp-res-identical-1` | `QQ118439C` | One half of the pair that merges at every detent |
| `corp-res-identical-2` | `QQ843781D` | The other half — load both to explain the merge |
| `corp-path-hub` | `QQ418550B` | The eight-spoke hub, for the pathfinder |
| `corp-ring0-org` | `FIXTURE-67BD0781` | A fraud ring's shell organisation |

**The pathfinder, by keyboard.** Search one
ring member, search another, then from the canvas: `Ctrl`/`Cmd`+`Shift`+`ArrowRight` to walk to
the second node, `Space` to add it to the selection, `\` to open the menu, and "Find paths to"
is there. Two members of one ring are one hop apart.

**`explain` on a merged cluster, by keyboard** — demonstrable, and the
order matters. Search `QQ118439C`, then `QQ843781D`, so both halves of the identical pair are in
the working set. From the canvas, `\` and pick **SAME_AS** to pull the resolution edge in — the
projection collapses over the working set's own edges, and a searched node arrives with none.
Then move the resolution slider (press `Home` for Strict; a fresh session already sits at
Balanced, so moving *to* Balanced changes nothing and computes nothing). Now `\` again and
"Explain cluster" is there, showing every gamma level, the model version, and whether the pair
meets τ.

**A claim that this fixture's resolution scores had diverged from ADR-035 §C5 was wrong and is
withdrawn** — it read each edge's `weight` (a load-time strength figure every edge carries)
instead of `properties.score`, which is the match probability resolution actually uses. All five
scores match §C5 exactly.

**The original blocker, kept for the record:** The Glass's working set has exactly one entry point — the search box —
and `services/api/search.py`'s own scope note states what that does: "exact identifier match
against the graph, not full text". `search_nodes` matches only the identifier fields the ontology
declares, which for `Person` are `nino`, `pnc_id` and `prison_number`. **None of Fixture Corp's
65 Person nodes carries any of the three, and none of its 3 Organisations carries an `org_ref`**
— measured directly against a real seeded store, against 400 of 400 for the HMP fixture, which is
precisely why HMP can be demonstrated and this cannot.

The visual query builder is not a second way in. It selects on entity type, finds them, and
reports "N node(s) matched" — but `06_DECISIONS.md` ADR-032 decided deliberately that Run returns
the set and its count rather than drawing anything, so it loads nothing into the working set.
That is the specified behaviour, not a defect in it.

So `explain` on a merged cluster, the pathfinder and path-length comparison — three of the four
interactive checks this disclosure asks for — cannot be performed at all today. Closing
this needs either a searchable identifier on the fixture (an ADR-035 §C5 fixture-shape change,
which would want checking against §C5's empirically measured resolution scores) or a way to load
a pattern result into the working set (which ADR-032 considered and decided against). Both are
design decisions; neither has been taken. Do not promise these three in a demo.

**No demo holds real people's data.** The owner's standing rule (12 December 2026): "Synthetic data only. Never a real dataset, never Enron, on any demo." The Enron pack is gone from the product.

Fixture Corp gives a demo community structure a real algorithm finds, and the identifier-resolution
and path-length asymmetries that betray it, with no one's real data. It is not, today, the
hierarchy/departments shape the Scenario C script's own C1–C20 narrative was written against — the
property fixture and that narrative script are not yet the same thing, per the correction above.

Built following the discipline `packages/demo_fixtures/cdr.py` already set: seeded,
deterministic, in-repo, with its own shape-correctness test
(`tests/scenarios/test_fixture_corp_shape.py`) proving `06_DECISIONS.md` ADR-035 §C5's own minimum
set (τ 0.99/0.95/0.80 resolution, Louvain community structure, the pathfinder's full hop range, and
an access-control-lengthened-path case) against real adapters, not only a docstring claim.
Scenario C's own analytics-dependent steps (C9–C16, in the script's original numbering) are not
proven runnable against this fixture — the script was written for the hierarchy/departments shape,
and nobody has walked C1–C20 against what is actually built.

---

## 7. The VAST Challenge datasets — decided, `internal`

`06_DECISIONS.md` ADR-026 settles this: a VAST-2014-MC2-*shaped* fixture, built by a seeded
generator the same way `packages/demo_fixtures/cdr.py` and Fixture Corp (§6) already are — never
the published dataset's own files. The licence question (whether VAST's own files could have lived
in-repo) was checked, not assumed, and found genuinely unresolved between two distribution
channels with different apparent terms; the decision does not depend on resolving it, since a
generated fixture needs no licence at all and standing rule 3 is not amended to admit a
synthetic-but-not-generated third category. See the ADR for the full reasoning and its "revisit
if" clause.

The fixture itself is not yet built — this is a decision, not a delivered capability, the same
status Fixture Corp (§6) has. `06_DECISIONS.md` ADR-035 §C4 gives the generated fixture's own build
artefacts a distribution class (`internal`) and reconfirms,
against ADR-026's own text rather than assuming it still holds, that the published VAST files
themselves are not admitted into this project in any distribution class — `internal` never means
"the actual dataset, kept private"; it means the generated, VAST-*shaped* fixture's own
intermediate build output.

---

## 8. Provisioning internal demo datasets

Applies to any demo whose distribution class (§1's table, `06_DECISIONS.md` ADR-035) is `internal`
— today, real-corpus development/scale-testing data (§6) and any intermediate build output from the
VAST-shaped generator (§7). **This section describes the mechanism only; it contains no dataset, no
download link, and no identifying detail about what an internal dataset contains** — this guide is
Apache-licensed product documentation (`06_DECISIONS.md` ADR-034 §B2) and stays that way regardless
of what any one internal demo happens to be.

**The mechanism.** Set `OSPREYFLOW_INTERNAL_DEMO_DATA_DIR` to a local directory holding whatever
internal datasets you have separately obtained the rights to use, then place each dataset at the
path its own demo's manifest names (once ADR-035's registry exists — until then, whatever path the
demo's own README/module docstring names). This directory is never `/demo-data/` inside the
repository by accident — `.gitignore` excludes exactly that path so a dataset placed there cannot be
committed even by mistake, but the environment variable has no default, precisely so an unset
variable means "nothing provisioned" rather than silently resolving to a path that might exist.

**A dataset must be admitted before it is placed.** No real dataset is admitted without an entry
in the exceptions list, independently of the mechanism above: before placing any real dataset at
its manifest path, admit it with `python -m scripts.real_data_exceptions add` (the local,
never-committed exceptions list). A dataset placed at its manifest path without a
matching admitted entry is treated exactly as an unprovisioned one — "dataset not provisioned,"
never an error, never a signal that distinguishes "not admitted" from "not placed."

**What happens if it is not set, or the file it names is absent.** The Glass renders that demo as
unavailable, with the reason "dataset not provisioned" — never an error, never a stack trace naming
a path that doesn't exist on the machine an analyst is looking at (design target; the rendering
itself is not yet built, `06_DECISIONS.md` ADR-035 §C1).

**Obtaining rights to an internal dataset is out of scope for this guide entirely.** Whether a given
dataset may be used at all — under what licence, for what purpose, under what data-protection basis
— is a decision recorded in `06_DECISIONS.md` (ADR-035 for the datasets named above), not something
this operator-facing guide adjudicates or grants.

---

## 8a. The four personas and the reporting walkthrough — `shipped`, 11 October 2026

A demonstration deployment (`ospreyflow install`, which registers the demo accounts) has four accounts, one per
seat, each opening exactly its own rail (`spec/06_DECISIONS.md` ADR-113 decision 8). Their passwords
are in `deploy/generated/<profile>/deployment.env`, never printed.

**What moved on 7 November 2026 (ADR-145, three places).** The Ingest Studio and Admin left the
Glass's rail: they are places in the **place switcher** in the top bar (inside the GOV.UK header under
that brand), and Home shows a card for each place the account opens and none for another. *Proposed
types* left the rail too: it is a section of Admin, under *Data*. The Studio has no rail; a line under the top bar says
where you are ("You are in the Glass · Case … · reads …"), and for an account holding both the Glass
and the Studio it carries the way across, *Open … in the Ingest Studio ↗* and *← Back to case … in the
Glass*, which replaces the Studio rail's *Back to the investigation*. In the Glass the same line carries
*Case · Boards · Monitoring*, renamed *Graph · Drawing board* on 13 November 2026 (ADR-145 Amendment
13), with a line under it saying which is open: "Graph: the case's data. Saved views are under Views or
Cases." or "Drawing board: your sketch; it does not change the case's data."; the graph's toolbar had a menu of the case's saved views (ADR-144 Amendment 3, withdrawn by its Amendment 6 on 14
November 2026, when ADR-145 Amendment 17 kept "view" for saved views: the case line's *Saved views (n)* opens them). Since ADR-145 Amendment 2
(the case screen lightened, 7 November 2026) *Monitoring*, with its open-alert count, is reached from
that line; the rail keeps *Cases*, *Explore* and *Ask & Chat*, with *History*,
*Ownership* and *Connection strength* under its ⋯ *Explore Details* (ADR-145 Amendment 12); the view switch keeps *Graph* and *Map*, with *Matrix* and *Reports* under *More* (so named since ADR-145 Amendment 17); and the right-hand column opens with the Inspector only. Each account is offered
exactly the places its rights open and can use (table below; ADR-145 Amendment 1): the Studio for
whoever may read its pipelines (`edit_pipelines`), Admin for whoever holds the right of one of its built sections,
the Glass for whoever holds a right a case's routes need. A place an account is not offered refuses
it. No role lost a right; the Studio's pipeline-run history now needs a pipeline right, so the
analyst and the report viewer, who had no screen for it, are no longer answered there. Admin
(ADR-145 Amendment 3) is a side list of sections in groups: *People and access* (People, Roles,
Dashboard identities), *Data* (Datasets, Connections, Proposed types), *Running* (Operations, System),
*Policies* (Grading scheme, Approval rights, Uploads), *Audit* and *Demo packs*, each shown only to an
account holding its right. A section not built yet is no link: it carries a *Coming* tag and says
what it will hold. Under `?brand=govuk` the list is a GOV.UK side navigation.

| Account | Role | What it shows | Password variable |
| --- | --- | --- | --- |
| `osprey-demo-analyst` | Analyst | the Glass: graph, map, alerts, ownership, reports | `OSPREY_DEMO_ANALYST_PASSWORD` |
| `osprey-demo-engineer` | Data Engineer | the Ingest Studio (pipelines), the Glass (its rules and held rows are Monitoring's) and Admin › Operations | `OSPREY_DEMO_ENGINEER_PASSWORD` |
| `osprey-demo-report-viewer` | Reports Viewer | the Glass: Reports only — no graph | `OSPREY_DEMO_REPORT_VIEWER_PASSWORD` |
| `osprey-demo-admin` | Administrator (and Analyst, Data Engineer) | all three places: the Glass, the Ingest Studio and Admin | `OSPREY_DEMO_ADMIN_PASSWORD` |

The engineer holds Editor and the report viewer Viewer on the synthetic demo cases; neither is ever
granted on a real dataset (rule 9).

**The reporting walkthrough** (all synthetic, on "Operation Ledger — AML review"):

1. **As the analyst** — *Reports* in the top bar's view switch (ADR-145 Amendments 2 and 15): the case's
   figures, counted for the reader.

Dashboards were removed in 0.7.5 (ADR-156): OspreyFlow is not a BI tool, and outside reporting through a published API is planned.

Requires `reporting: {sync: true}` in `osprey.yaml` (on by default since `ospreyflow install`); `reporting.superset` is refused by the installer.

## 8b. Operation Ledger: the monitoring week (A1 to A4) — `shipped`, 1 November 2026

The last act of the Operation Ledger walkthrough, after the structuring ring, the onboarding gate and
the ownership trace, which it leaves as they were (`spec/06_DECISIONS.md` ADR-108 Amendment 5; the
golden tests are `tests/scenarios/test_ledger_monitoring_storyline.py`). All synthetic, in "Operation
Ledger (synthetic demo)". It shows ongoing monitoring: what the next week's data raises, what a list
update raises, and how a closed alert reaches the case's reports.

**Before the act** (once per rehearsal; the seed has written the files and subscribed the list):

- As the admin, *Monitoring → Lists*: "UK Sanctions List (synthetic)" reads *Not yet read*. **Refresh
  now**: version 28/09/2026, five entries (a ship is not screened), every customer re-screened, no
  alert. The list update needs the case's screening rule, *Screen customers against the lists*: the
  seed deploys it from the *Screening on onboarding* template's defaults (its typology, *KYC screening*), after each load commits, as the
  case's Author (`osprey-demo-admin`), and a reseed leaves it as it is. Check it is live under
  *Monitoring → Rules*; if a rehearsal retired it, reseed, or deploy that template again as the Author.

**1. After the SAR** (as the analyst):

- *Monitoring → Watches*: hotlist Jamal Carter's Lloyds account, `GB58 LOYD 3096 1700 7099 43`
  (*Only me*; the account number is matched however its spaces are written).
- *Monitoring → Rules → Templates*, **as the case's Author** (deploying and retiring a case rule needs the Author
  level; on a demonstration deployment that is `osprey-demo-admin`, which also holds the Analyst role, since
  the seed makes `osprey-demo-analyst` an Editor): **Use** *Rapid movement*, keep its 48 hours and 80%, name it
  "Money straight through an account", **Deploy** (after each load commits). Then **Use** *Circular
  flow*, set **Within (days)** from 30 to 7, name it "Money back where it started within a week", and
  **Deploy**. Say why a week: at 30 days the circle would also find September's ring going round
  through Brightpath and Crescent, already an alert of its own. (A template has no *Preview*: that is
  for a rule written as a sentence.)

**2. The next weekly export** (the presenter, then the data engineer):

- `python -m scripts.seed_internal ledger --release-week-2` puts `ledger_transactions_week2.csv` (13
  rows, 5 to 11 October 2026) in the dataset's folder. Nothing else changes; the Conduit stays up.
- As the engineer, build a pipeline over it in the Ingest Studio mapped as
  `packages/demo_fixtures/ledger_transactions_recipe.yaml` (two accounts found by number, a
  *transacted* link with its time, amount and type), as the onboarding chapter builds its own; *Checks
  on load* lists the two new rules and applies every case rule while nothing is chosen (the default);
  *Verify*'s *Alerts this sample would raise* says neither money-flow rule can be judged in a dry run
  (they read money movements, which a dry run does not make); publish and run it.
- As the analyst, *Monitoring*: three new alerts, in this order —
  - **R1**, rapid movement, medium: £18,000 into Sofia Ruiz's Monzo account from Crescent Imports and
    £17,400 out to Tomas Zelinsky's within 6.2 hours, "the account is a pass-through";
  - **C1**, circular flow, medium: Crescent → Ruiz → Zelinsky → Crescent in three movements;
  - **H1**, the hotlist, high, yours alone: a £9,700 cash deposit into Carter's account.
  The week's ordinary trading between the three counterparties raises nothing.

**3. A list update** (the presenter, then the admin):

- `python -m scripts.seed_internal ledger --release-list-update` puts the list's version 2 where the
  subscription reads it.
- *Monitoring → Lists*, **Refresh now**: "Version 06/10/2026: 1 added, 1 changed, 1 removed. … customers
  re-screened against 2 changed entries; 1 alert raised."
- As the analyst: **K1**, a screening alert, high: Sofia Ruiz matches "RUIZ, Sofia" on a sanctions list,
  score 1.00, "a suggestion to confirm, not a finding"; the link to the listed party is inferred.

**4. Close and report** (as the analyst):

- Close R1 as **Referred**: "To the MLRO: a further SAR on the Monzo account, citing the circle through
  Crescent." A medium-severity alert needs no second person.
- Open R1 in the queue again: it now says *closed*, *referred*, and *inferred* (only a True match
  confirms what an alert found). Report packs are gone (R124; ADR-113 Amendment 6): what is published
  is a dossier, read frozen on *Reports → Published*, and the walk does not use one.
- The monitoring figures for the week (the Figures page's monitoring sections):
  raised by rule — hotlists 1, rapid movement 1, circular flow 1, KYC screening 1; closed by outcome —
  referred 1; under a day 1; hotlist matches 1; still open — C1, H1 and K1. A colleague's board holds the
  three case alerts and no hotlist (it is yours alone).

**Between rehearsals:** `python -m scripts.seed_internal ledger --reset-week-2` takes the week's file
out of the dataset's folder and puts the list's version 1 back; refresh the list afterwards (it delists
Ruiz and raises nothing). It cannot undo the week's load. Revert it, from `OspreyFlow_Core`, with
`python -m scripts.seed_internal ledger --revert-load <load id> --reverted-by <you> --stop-api`: it runs
the revert inside the deployment, with the Conduit stopped for it and started again (on the GOV.UK
deployment, prefix `OSPREYFLOW_DEPLOYMENT_DIR=~/.ospreyflow/deployments/govuk`). The load id is on the
Studio's run, at the end of its line in *Runs* ("— load 01…"); the run's own id is taken too. The
revert reports the nodes the recipe loaded apart from those the case's rules wrote: the week loads no
new node (its accounts were there already, so the run says 0 created) and the two rules wrote R1's and
C1's alerts, so it reads "0 node(s) it loaded and 2 its case's rules wrote (their alerts)", and closes
them. `python -m scripts.revert_load` run by itself on the host has no store settings and refuses. The
revert takes back R1's alert, so it is no longer shown to anyone. The reset cannot retire the
rehearsal's two rules (the case's Author retires them) and hotlist (a hotlist entry cannot be removed in
the Glass), nor take back the close.
Close R1 as *Referred*, never *True match*, in a rehearsal: a true match confirms the alert's own node,
and the revert then refuses the load.

## 8c. Prison Intelligence: monitoring in chapters 9 to 11 (P1 to P4) — `shipped`, 1 November 2026

The last three chapters of the Prison Intelligence demo's Act 2 (`spec/06_DECISIONS.md` ADR-127 Amendment
41; the golden tests are `tests/scenarios/test_pid_monitoring_storyline.py`). All synthetic, in "Prison
Intelligence Dataset (synthetic demo)". Chapters 1 to 8 and Act 1 are unchanged.

**Before chapter 9:** `python -m scripts.seed_internal prison-intelligence --release-batch-2` lists its three
files; they are loaded in that order. Each loads by its pipeline's **folder watch** (ADR-140 Amendment 3): the
seed, and every reset, set *Seized media*, *Visit bookings* and *PIN phone first contacts* each to watch for its
own file, **paused**, so nothing loads until the engineer resumes it at its step. To load one, as the engineer,
on the Studio's **4 Runs** tab: choose the pipeline under *Pipeline to run or schedule*, **Run now or schedule**,
**Resume schedule**; the file loads about a minute later, and **Read the runs again** shows its run (trigger
*watch*) in today's cell. Use four signed-in browser profiles: the analyst, the data engineer,
the report viewer and the admin (the case's Author).

**Chapter 9** (as the persona named):
1. Analyst, *Monitoring → Watches*: hotlist the coordinator's number (*Only me*, the default).
2. Engineer: resume *Seized media*'s watch (above); it loads the second seized-phone batch. **H1**, in the
   Watches tab's alert inbox, explained as before (ADR-130).
3. Engineer: resume *Visit bookings*' watch; it loads `pid_visit_bookings.csv`. **H2**, high, in *Monitoring → Queue*: the
   coordinator has booked a social visit to the third group member for Saturday 9 May 2026, booked on the
   Monday. The booking is a record; no visit is written.
4. Case Author (the admin account; a rule for the case team is written in the rule editor, which needs the
   Author level, and the demo analyst is an Editor), *Monitoring → Rules*, on the case's dataset: write
   "Calls to a number on a seized handset" as a sentence (an Endpoint whose endpoint kind is msisdn, within
   2 steps of a Device; high; this case; the case team; after each load commits), **Show the drawn
   pattern**, **Preview on the last 90 days**, then **Save as a draft** and **Test over the last 30 days**.
   A second person deploys it: the demo analyst, who did not write it, opens the rule's draft and presses
   **Deploy the rule**, which puts it live at once (ADR-146 Amendments 6 and 9; the writer is never the one
   who deploys it). The older sentence form deploys only a rule just for its author and refuses one for
   the case. Only after step 3: deployed before the bookings load, it would also flag the coordinator's
   number.
5. Engineer: the *Intelligence reports* pipeline's **Load rules** lists the rule, and its **Test** says
   the rule cannot be judged in a dry run (it reads links from the stored graph). *PIN phone first contacts*
   was deployed by the seed with no canvas, so its own Load rules are reached only through **Reopen for
   editing** (a new version); every case rule judges it while nothing is chosen.
6. Engineer: resume *PIN phone first contacts*' watch; it loads `pid_pin_new_contacts.csv`. **S1**, high, for the case team,
   on the number nobody owns, which the third group member's PIN account called twice.

**Chapter 10:** close H2 as *Referred* (the owner's alone, so at once); propose S1's close as *Referred*
(high severity, seen by the case team, so it waits for a second person; the proposer can never approve
it). The demo has one analyst account; the demo admin also holds the Analyst role and is the case's Author,
so it may serve as the second person, which has not been walked. Save a trend with *What to count*
**Alerts**, by week, split **By rule**: counted as the analyst, the week holds hotlists 2 and the rule 1. The
monitoring figures (administration guide §12) are the board's, where one is registered for the case; a
board never counts an *Only me* hotlist, so it holds S1 alone.

**Chapter 11:** leave H1 open, beside the two trends: open, its match inferred.

**Rehearsals:** never close S1 as *True match* (it confirms S1's alert node, and the reset then refuses the
first-contacts load). Retire the rule as the case's Author before the next run (a rule raises a finding
once). A hotlist entry cannot be removed in the Glass: keep the first rehearsal's and do not add the number
again. The alert trend counts the week alerts were raised in by the clock, so rehearsals the same week add to
it. The reset reverts the three loads (and with the first contacts, S1's node, closing S1); it cannot undo
the hotlist, its alerts and H2's close, the rule or the trends. Since 3 November (ADR-127
Amendment 45) it leaves chapter 9's three files released ("kept …"), so they need not be released again;
since 6 November (ADR-140 Amendment 3) it also sets the three watches again, paused, and writes each kept file
again, so the next rehearsal's watch takes it.

**Chapter 4's draft** (ADR-127 Amendment 45, 3 November): the seed, and every reset, leave the *Intelligence
reports* pipeline as a draft holding the whole branch (source, Profile, Map, Load) and the committed map,
not tested and not deployed. Chapter 4 opens it on the Studio's **3 Pipelines** tab, walks Profile and the
map, runs **Test** (one row rejected: the teaching row's number written with a letter O), corrects that row,
presses **Deploy** then **Deploy and run now**, then runs *Report incidents* from the **4 Runs** tab (choose it
under *Pipeline to run or schedule*, **Run now or schedule**, **Run now**). Since ADR-140 Amendment 2
(6 November 2026) Deploy commits a version and does not run it; running and scheduling are the
Runs tab's. The row is corrected by choosing a corrected copy of the file at the source
(the source node's *The draft's own settings*, **Choose file…**, **Save**; a copy with `07700 900603` for `07700 900 6O3`, made
before the demo): a value map refuses every value it does not list, so it cannot mend one row. Test then
reads 350 reports and rejects none, and the run and Test read the same file (the source node names none
of its own). Walked on GOV.UK on 3 November: about 55 seconds of clicks and waits for the reports (40 of
them the run) and 31 for the incidents; `--check` then reads Ch5 229 and 68. The reset puts the draft back exactly, its name included. The fallback
(`--publish-reports-fallback`) publishes the committed file over whatever was left on the draft, a renamed
draft or a half-added branch included; it does not correct the teaching row, so chapter 5 then reads 228
reports and 67 naming people rather than 229 and 68.

**Chapter 4 in the Studio's drawer and guided mode** (ADR-140 Amendment 8, 7 November 2026; walked live from scratch
on 8 November, Amendment 10, though not yet from the seeded draft): the pipeline opens in **guided mode**, every person's default, as a numbered list of
its steps beside a picture of the pipeline; **Expert** (the header's mode switch, kept for the person
in their browser) shows the canvas instead, and either opens the same **drawer** beside the pipeline.
Each click above that opened a screen now opens it in the drawer, with the pipeline still in view:
the source step's *The draft's own settings* (then **Choose file…**, **Save**, and the drawer's
**Close**), the profile step's *Open profile*, and the header's **Test** (**Run the test**) and
**Deploy** (**Deploy as vN**, **Deploy and run now**). A step's drawer also has **Preview**, which shows
the rows a source reads, or the graph Map or Load would make, and **does not count as Test**: Deploy
still refuses a draft until Test has run since its last edit. *Open map editor* collapses the pipeline
to a strip across the top (a step on it goes back to the pipeline). In the map editor a column is bound
by dragging it, or by keyboard: **Choose** on the column, then **Bind ‹column› here** on the binding.

**Building chapter 4's pipeline from scratch** (ADR-140 Amendment 10, 8 November 2026).
The seeded draft above stays the demo's path: building the map takes about eighty bindings, far too
long to show live. This is the same map made by hand, for a rehearsal or a data engineer's training.
It makes the seeded draft's map, but not its pipeline: a new pipeline has no domain-model step, so its
Deploy pins no pack where the seeded draft pins NIEM v3 (Amendment 10 records the difference). `keyboard/ingest-studio.spec.ts` walks these steps
by keys alone and checks the saved map equals `pid_intel_reports_recipe.yaml`'s; they were walked
live on 8 November (Amendment 10 has the figures).
1. On the **2 Sources** tab, **Register a source**, **Next**, choose `pid_intel_reports.csv` under
   **File**, **Next**. Give it its marking (*OFFICIAL*, handling code *P*, originator and owning unit
   `fenwick-moor-security`), the units its rows may name (`fenwick-moor-security, regional-intel-unit`)
   and its legal basis (*Synthetic demonstration data*), then **Register** and **Open in a pipeline**.
   The seed registers no source, so a case seeded fresh needs this step once.
2. On the **3 Pipelines** tab, type *Intelligence reports* in **Pipeline name**, then **New pipeline**.
   It opens in guided mode. **Source: New source**: choose the file under **Registered source**, then
   **Use this source**: its marking, units and legal basis come with it. **Preview**, then
   **Run preview**, shows its rows.
3. **Settings**, then *The draft's own settings*. Under *Columns that carry the marking*, type each
   part's column, the same name as the part (`classification`, `handling_code`, `action_code`,
   `sanitisation_code`, `originator`, `owning_unit`): registering a source declares none. Under *Skip
   rows this case has already loaded*, type `report_ref` in **Key column name** and press Enter. Then
   **Save** and **Close the drawer**.
4. **Map: Map**, then **Open map editor**. Add each of the map's eleven entities with **+ entity**, in
   the committed file's order: the report (`Document`), three areas (`Location`), three prisoners and
   three outside people (`Person`), and the number (`Endpoint`). Each entity's ref, its match-on and the
   column each property takes are `pid_intel_reports_recipe.yaml`'s `row_template`: for instance the
   report's `message_id` takes `report_ref`, `sent_at` takes `submitted_at` and `document_kind` takes
   `category`, and the number's `value_raw` takes `phone_mentioned`. For each:
   - set **Entity ref**, **POLE class**, **Entity type** and **Match on**, then *reference existing*;
   - add each property under **Add a property** and bind its column (**Choose** the column, then
     **Bind ‹column› here**). The number's `value_normalised` and `e164` take the `msisdn` **Transform**,
     its `endpoint_kind` is a **Literal** `msisdn`, and an outside person's `given_names` and
     `date_of_birth` are **Optional**;
   - for every entity but the report and the first area, tick **Conditional element** and choose the
     column it waits on (*is not null*): the second and third areas on `area_ref_2` and `area_ref_3`,
     each prisoner on `subject_N`, each outside person on `subject_N_nino`, the number on
     `phone_mentioned`;
   - on the report, set **Its own text** to *Document text* from `report_text`;
   - tick **Override handling for this element** and set each of the six parts to *From column ‹part›*.
     The editor says which part is unbound, and the save refuses a map that leaves one.
5. Add the ten `MENTIONED_IN` links under **From entity**, **To entity** and **Link type**, then
   **Add link**: each area, person and the number to the report. Give each the same condition as its
   first end, and bind its six handling parts the same way.
6. Under the unmapped columns, give `subject_1_role`, `subject_2_role`, `subject_3_role` and
   `reviewer_initials` their notes in **Note for ignoring ‹column›**, then **Ignore ‹column›**.
7. **Save draft**. Then **Test** (**Run the test**) and **Deploy** (**Deploy as v1**): from here it is
   chapter 4 as above.

An expert-mode edit of it: **Expert**, then **+ Extract** on the canvas (fed by Map). Open
**Extract: Extract**, choose an **Extraction library**, then **Apply extract settings**. The edit is the
pipeline's, and the map is not saved again. Test runs again before Deploy.

## 8d. Prison Intelligence: chapter 12, throw-overs tied to vehicles and people — built in 0.7.5, walked at the close

The Prison Intelligence demo's last chapter (the owner's rulings R31 to R49 of 3 December 2026;
`THROW_OVER_DEMO_DATA_DESIGN.md` v0.2; the generator is `packages/demo_fixtures/pid_chapter12.py`, its
tests `tests/scenarios/test_pid_chapter12.py` and `tests/ingest/test_pid_chapter12_recipes.py`). All
synthetic. It loads **after chapter 11**, so no figure chapters 1 to 11 quote moves (R38). Every
plate begins `ZZ`, which no real registration does, and is in the form the owner set from the
DVLA's rules: an age identifier, a space, three letters with no I and no Q (R36). Fenwick Moor is invented and drawn on the
real map at the south-east edge of Hungerford (R40, R45); no invented person has an address.

**What it adds:**
- nine cameras, each a place whose *camera kind* says which (R34):
  - five number-plate cameras, on the A338 Salisbury Road (north and south of the prison), Priory
    Road, North Standen Road and the A4 Bath Road;
  - four perimeter cameras on the wall, one on the east wall beside yards 03 to 06;
- 483 vehicles, three of them the story's:
  - a grey van, ZZ22 TXS, kept by Nico Mardleholm;
  - a white pickup, ZZ20 GUA, kept by Jamie Pryce, the man arrested outside the wall (chapter 4's
    report IR 0212);
  - a blue hatchback, ZZ19 GHT, kept by Vic Merrowgate, which comes and goes by the south wall
    every weekday before 07:15 and after 19:00;
- 25,307 number-plate reads, 1 March to 30 April 2026, each a "present at" from the vehicle to the
  camera with its time and position;
- the tie: Nico Mardleholm uses 0116 496 0383, a number a Wing F prisoner's PIN account (Rhys
  Hallamgate, cell F1-24) has called since September 2025.

Chapter 12's data is marked PUBLIC (R49); the rest of the dataset stays OFFICIAL. The pickup, its
keeper link and every one of its reads are the regional unit's, as Pryce is; the rest of chapter 12
is the local unit's.

**Before chapter 12:** `python -m scripts.seed_internal prison-intelligence --release-chapter-12` lists
its three files, and the Conduit stays up. Each loads by its pipeline's **folder watch**, which the
seed and every reset set **paused**, as chapter 9's are. As the engineer, on the Studio's **4 Runs**
tab, resume them in this order, each after the one before has run:
1. *Cameras* (`pid_anpr_cameras.csv`);
2. *Vehicles and their keepers* (`pid_vehicles.csv`);
3. *Number-plate reads* (`pid_anpr_reads.csv`), the largest: 25,307 rows.

The reset reverts the three loads, keeps the released files, and sets the watches again, paused.

**Chapter 12**, as the analyst, on the case's map (the four steps of the design's Throw-overs tab):
1. **Where and when.** Open the map on the throw-overs. 262 in two months; 136 land in the four
   yards by the east wall, beside Wing F; they peak on Sundays, 08:00 to 11:00 and 13:00 to 15:00.
2. **Who was near.** Draw a boundary round the perimeter road. These corners hold the four perimeter
   cameras and no number-plate camera: 51.39773, -1.53087; 51.39919, -1.53795; 51.40142, -1.54209;
   51.40244, -1.54123; 51.40574, -1.53608; 51.40611, -1.52865; 51.40451, -1.52662; 51.39975,
   -1.52690. Ask which vehicles were read inside it within 15 minutes of a throw-over (the default,
   R33), **more than once**:
   - the grey van, 14 throw-overs on 9 days;
   - the white pickup, 6 on 5 days;
   - the blue hatchback, 3 on 3 days.
   Asked "at least once", 20 other vehicles were near one throw-over each. The answer is **inferred**
   (near in time and place), and the page says so.
3. **Play one morning.** Sunday 15 March 2026, the grey van, from about 08:50 to 11:20:
   - read on the A338 at 08:59, at the east wall at 09:08, and leaving by Priory Road at 09:18,
     round the 09:12 throw-over into yard 03 (a mobile phone);
   - again on the A338 at 11:00, at the east wall at 11:10, and leaving by Priory Road at 11:17,
     round the 11:13 throw-over into yard 04 (drugs).
   Between two sightings the position is not known.
4. **Who is behind it.** Open the van in the graph and follow its links: *keeper of* to Nico
   Mardleholm, who *uses* 0116 496 0383, which Rhys Hallamgate's PIN account called at 09:46 that
   morning, between the two throw-overs.

**Ask no path question through a camera.** A camera links every vehicle read at it (OQ1, parked for
the owner). In particular:
- never a path between two vehicles;
- never from Pryce to anyone through his pickup.

Step 4 follows the van's own links, not a path. Chapter 12 changes no path between two people of the
cast (`test_no_path_between_two_cast_members_changes_after_chapter_12`).

**What it waits for:**
- **Steps 2 and 3** need the reworked map, its trail and the "who was near" page (batch 7), and stay
  off until security fix A1 lands (R41, R47).
- **The screenshots** are taken at the close, once batch 7 and the "near" lane have landed.
- **Not yet walked.**

## 9. Related documents

| Document | What it covers |
| --- | --- |
| `08_ACCEPTANCE_SCENARIOS.md` | The full step definitions and assertions behind §4 |
| `05_DEPLOYMENT.md` | Deployment profiles, the harness, the operator runbook |
| `09_INGEST_STUDIO.md` | The Ingest Studio's five stages, for demonstrating source onboarding |
| `06_DECISIONS.md` (ADR-035) | Demo distribution classes, the packaging gate, and each named demo's own disposition (§1, §6–8 here) |
| Developer & Operator Guide | The engineering-facing companion to this document |

> **A caveat on the Developer & Operator Guide.** It was written assuming full completion, and its
> deployment section documents a harness (`docker run ghcr.io/ospreyflow/harness:latest`,
> six setup screens) that does not exist. Do not put it in front of an external audience until that
> caveat is explicit in the document itself.
