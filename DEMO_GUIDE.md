# OspreyFlow — demo and analyst walkthrough guide

How to get a running OspreyFlow in front of an analyst, and what to show them once it is there.

**This guide documents only what is built and
verified today.** Where a demo case is planned but not built, it says so rather than describing it
as though it works — the failure mode this project has already recorded twice in its own
documentation.

Every command below was checked against the repository rather than transcribed from the
specification. Where a step is known to be missing, it is called out as a gap, not written as an
instruction that will fail.

**Part 1** is the full tour: a walkthrough of the Prison Intelligence demo, step by step, with a picture for each step. **Part 2** is §1's table, which says which guide to follow: three short guides, [Public money](docs/demo/public-money.md), [Operation Ledger](docs/demo/operation-ledger.md) and [Cyber intrusion](docs/demo/cyber-intrusion.md), each a ten-minute script; and [the reference](docs/demo/reference.md), with what each demonstration holds, the demo accounts, the other scenarios and the demo datasets. Each of Part 2's other headings says where its section went. Bringing a demo environment up by hand (minting a token, starting the stores) is in the developer guide.

<!-- walkthrough:begin -->
## Part 1 — Walkthrough: the Prison Intelligence demo

This walkthrough steps through OspreyFlow 0.7.7 with the Prison Intelligence demo. The data is synthetic.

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

<a id="walkthrough-1-1a"></a>

#### 1.1a The install's screens

- **Where:** the terminal
- **Do:** `ospreyflow install`, and answer its five short screens: where it runs, what it is for, names and marking, files and map, then **Install**
- **See:** One bar, "Step N of 5" while you answer and "Step N of 7" while it installs, then "OspreyFlow is ready"
- **If it isn't there:** a step that fails says what happened and what you can do: try again, leave it (a demonstration or the map), or stop here

```text
  Your answers   >   Install   >   [ Ready ]
  ██████████████████████████  All 7 steps done

  OspreyFlow is ready

    Open it       https://lite.localhost:8091/
    Sign in as    osprey-demo-analyst    to work a case
                  osprey-demo-admin      to run the service
    Passwords     in ~/.ospreyflow/deployments/lite/
                  deployment.env         never shown on screen

    Try first     the case "Fenwick Moor throw-overs"
```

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

<a id="walkthrough-1-5"></a>

#### 1.5 Admin › Cases: Private rules

- **Who:** the administrator (`osprey-demo-admin`)
- **Where:** Admin › Cases
- **Do:** Choose **Private rules: see or pause**
- **See:** "A private rule alerts only the person who made it. Pause one if it is causing a problem…". The rule's owner, its case, **Running** or **Paused**, and **Pause**. On a new demo there is none yet: "No private rules in the cases of your unit." Step 8.6 makes one
- **If it isn't there:** you do not hold Administer the system

![Admin › Cases › Private rules. 1: the page's sentence. 2: the rules, or none yet.](docs/images/walkthrough/p1-private-rules.png)

1. A private rule alerts only the person who made it
2. Whose, which case, Running or Paused

<a id="walkthrough-1-6"></a>

#### 1.6 Admin › Audit: Ask AI's two parts

- **Who:** the administrator (`osprey-demo-admin`)
- **Where:** Admin › Audit
- **Do:** Read **Ask AI: answers marked wrong** and **Ask AI: who watches it**
- **See:** How many answers each model gave and how many people marked wrong, never whose or what was asked. This demonstration has no model, so the part shows only its empty line, "No model has given an answer in the last 30 days."; "N people hold the right to watch Ask AI."
- **If it isn't there:** the deployment has no model: the first part says so, and the second still counts

![Admin › Audit. 1: answers marked wrong. 2: who watches Ask AI.](docs/images/walkthrough/p1-audit-ask.png)

1. Answers marked wrong, by model
2. Who holds the right to watch Ask AI

<a id="walkthrough-1-7"></a>

#### 1.7 Admin › API register

- **Who:** the administrator (`osprey-demo-admin`)
- **Where:** Admin › API register
- **Do:** Read **Routes**, then **For other systems**, **What changed** and **No page uses these**
- **See:** "Every route the service offers in release 0.7.7: what it does, the right it needs and what uses it"; **Download the register (JSON)**
- **If it isn't there:** you do not hold Administer the system

![Admin › API register. 1: its four tabs. 2: the download.](docs/images/walkthrough/p1-api-register.png)

1. Routes, other systems, what changed, unused
2. The register as a file

<a id="walkthrough-1-8"></a>

#### 1.8 Admin › Roles and rights: who holds each

- **Who:** the administrator (`osprey-demo-admin`)
- **Where:** Admin › Roles and rights
- **Do:** Read the table **Built-in roles**
- **See:** Each role, its rights, and **Held by**: "N people"
- **If it isn't there:** you do not hold Manage people

![Admin › Roles and rights. 1: how many people hold each role.](docs/images/walkthrough/p1-roles-held.png)

1. Held by, for each role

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

![Load data › Domain model. 1: the draft, where entity and link types are added.](docs/images/walkthrough/p2-model-add.png)

1. Add an entity type or a link type to the draft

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
- **See:** The pipeline tested and then loaded, one banner naming both; a refused test stops the load. Its schedule is below. Publish and export writes a release as files; **Releases** lists those exported or brought in, and **Promote to live** shows what would change on the live install before it brings one in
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

<a id="walkthrough-3-4"></a>

#### 3.4 Search everything from Home; the person page

- **Who:** the analyst (`osprey-demo-analyst`)
- **Where:** Home
- **Do:** In **Search everything you can open**, search "Ryan Vance" (with other demonstrations loaded, "Vance" alone also finds names spelt like it); open **Vance, Ryan**
- **See:** "Results for "Vance" in every case you can open.", each result with the cases it is in; the person page: "1 record", **What the records say**, **The records**, **In your cases**, **Linked to**
- **If it isn't there:** nothing found: the demonstration is not loaded (`ospreyflow demo --name <deployment> add prison-intelligence`)

![Search results for Ryan Vance in every case. 1: the search's line. 2: Vance, Ryan.](docs/images/walkthrough/p3-search-everything.png)

1. In every case you can open
2. The person page

<a id="walkthrough-3-5"></a>

#### 3.5 Bring a record of another case into this one

- **Who:** the analyst (`osprey-demo-analyst`)
- **Where:** Fenwick Moor's search, across your cases (Fixture Corp loaded: `ospreyflow demo --name <deployment> add fixture-corp`)
- **Do:** Search "Vance" across your cases; open the Vance, Ryan of "Probable matches (synthetic demo)"; **Bring Vance, Ryan into this case**, choose one of your sketches, then **Bring into this case**
- **See:** "A copy goes on your sketch as Added, linked as the same as ‹the record here›. Another analyst verifies it."; then "Vance, Ryan brought into this case: a copy is on your sketch as Added. Another analyst verifies it." and the tag "Brought in, as Added"
- **If it isn't there:** "You have no sketch of your own in this case. Make one, then bring the record onto it." Or Fixture Corp is not loaded: every Vance of this demonstration is already in this case, so nothing is offered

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
- **Do:** Choose an item (**Show Vance, Ryan on the graph** from the case's search); a second is added with Shift and a click on the drawing
- **See:** The bar, with **Ask about these**: Ask AI beside the graph, about the chosen items, for people who may ask the model
- **If it isn't there:** the steps before this one were not played: `ospreyflow demo --name <deployment> add prison-intelligence --examples-only` plays them again

![Ryan Vance chosen on the graph. 1: the chosen item.](docs/images/walkthrough/p4-selection.png)

1. The chosen item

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

![The graph. 1: Tools, where Communities is.](docs/images/walkthrough/p4-communities.png)

1. Tools: Communities colours and sizes each group

<a id="walkthrough-4-6"></a>

#### 4.6 Bubbles by type and by community; Ranking

- **Who:** the analyst (`osprey-demo-analyst`)
- **Where:** Layout; Ranking
- **Do:** Choose each
- **See:** Bubbles; sized by rank
- **If it isn't there:** the steps before this one were not played: `ospreyflow demo --name <deployment> add prison-intelligence --examples-only` plays them again

![The graph. 1: Tools, where Ranking is.](docs/images/walkthrough/p4-layout.png)

1. Tools: Ranking sizes the items, Layout arranges them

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

<a id="walkthrough-4-8"></a>

#### 4.8 Why these records are probably the same person

- **Who:** the analyst (`osprey-demo-analyst`)
- **Where:** Home's search, then the match panel (Fixture Corp's records; the Prison Intelligence demonstration matches none)
- **Do:** Search everything for "Vance"; on "Vance, Ryan", **See why**; read how sure and why, then **Confirm, the same person** or **Not the same** (it asks "Why are they not the same person?", then **Record it**)
- **See:** "Why these records are probably the same person", **How sure** and **Where**; "Nothing is merged either way. Confirming sends a Same as to Submitted data, for another analyst to verify"; then "Sent to Submitted data as Added." or "Recorded."
- **If it isn't there:** Fixture Corp is not loaded (`ospreyflow demo --name <deployment> add fixture-corp`)

![The match panel. 1: how sure, and why. 2: Confirm. 3: Not the same.](docs/images/walkthrough/p4-match.png)

1. How sure, and why
2. Confirm: sent for a second analyst
3. Not the same, with a reason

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

1. This case, or everything you can open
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

![The Wing F phones sketch. 1: suggested from documents.](docs/images/walkthrough/p6-board.png)

1. Suggested from documents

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

<a id="walkthrough-6-5"></a>

#### 6.5 Show what is linked to it; Take off this sketch

- **Who:** the analyst (`osprey-demo-analyst`)
- **Where:** Your sketch, **Wing F phones**
- **Do:** Choose Ryan Vance in **Show what is linked to**, then **Show what is linked to it**; then **Take off this sketch** on his row in **Loaded items on this sketch**
- **See:** "Places its linked items on this sketch. Nothing is added to the dataset."; then "Ryan Vance is taken off this sketch. The dataset and the case keep it."
- **If it isn't there:** the steps before this one were not played: `ospreyflow demo --name <deployment> add prison-intelligence --examples-only` plays them again

![The Wing F phones sketch. 1: Show what is linked to it. 2: Take off this sketch.](docs/images/walkthrough/p6-linked-takeoff.png)

1. Places the linked items, adds nothing
2. Off this sketch only

<a id="walkthrough-6-6"></a>

#### 6.6 Propose a new type of item

- **Who:** the analyst (`osprey-demo-analyst`)
- **Where:** Your sketch, **Add an item**
- **Do:** Under "Not on the list? Type it here.", **Another type**: "Drone"; **Continue**; choose what kind of thing it is, say why a new type is needed, then **Add to sketch**
- **See:** "Drone, new type": added, waits for another analyst to check it, then for a data engineer to add its type
- **If it isn't there:** the type is on the list already: choose it

![Add an item to this sketch. 1: Another type. 2: Continue.](docs/images/walkthrough/p6-new-type.png)

1. A type not on the list is proposed
2. Continue

<a id="walkthrough-6-7"></a>

#### 6.7 An item in use can't be withdrawn

- **Who:** the analyst (`osprey-demo-analyst`)
- **Where:** the graph, then the sketch
- **Do:** Choose the drawn "Tall" on the graph and **Add to a dossier**; back on the sketch, **Withdraw** it, then **Withdraw it**
- **See:** "This item can't be withdrawn. A judgement or a dossier uses it." Nothing is withdrawn; Withdraw stays offered
- **If it isn't there:** the item is in no dossier and no judgement cites it: then it is withdrawn

![Withdraw, refused. 1: the one sentence.](docs/images/walkthrough/p6-in-use.png)

1. A judgement or a dossier uses it

<a id="walkthrough-part-7"></a>

### 7. Data submissions (data engineer)

<a id="walkthrough-7-1"></a>

#### 7.1 Review submitted data: dry run, merge one, reject one

- **Who:** the data engineer (`osprey-demo-engineer`)
- **Where:** Load data › Data submissions › Review submitted data
- **Do:** Dry run; Merge; Reject with a reason
- **See:** 3 merged
- **If it isn't there:** Not an Author of the dataset

![Review submitted data. 1: Dry run. 2: Reject.](docs/images/walkthrough/p7-review.png)

1. A dry run first, then Merge
2. Reject, with a reason

<a id="walkthrough-7-2"></a>

#### 7.2 Decide the proposed type

- **Who:** the data engineer (`osprey-demo-engineer`)
- **Where:** Load data › **Proposals and versions**
- **Do:** Open **New type: Drone**; choose what it sits under ("Alex chose Object. You can change it."), say why, then **Add to the draft model**
- **See:** "Drone added to the draft model"; it is in the case once a version with it is made live (step 2.4)
- **If it isn't there:** nothing waiting: step 6.6 was not played, or a second analyst has not checked the item yet

![Proposals and versions. 1: the proposed type and why. 2: Add to the draft model.](docs/images/walkthrough/p7-proposal.png)

1. New type, and why
2. Into the draft model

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

![The Rules page's kinds. 1: every alert rule of the case. 2: several items. 3: hotlists. 4: screening lists.](docs/images/walkthrough/p8-rules.png)

1. Every rule of the case, by kind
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

![The alert queue. 1: the alerts. 2: each alert's state.](docs/images/walkthrough/p8-queue.png)

1. The queue, with severity
2. Open, claimed or closed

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

<a id="walkthrough-8-6"></a>

#### 8.6 A rule goes live only with a second person

- **Who:** the analyst (`osprey-demo-analyst`), then the administrator (`osprey-demo-admin`)
- **Where:** the case's Rules
- **Do:** As the analyst, write a rule and keep it as a draft; as the administrator, open it and **Deploy**. Then make a second rule with "Just me: its alerts reach me alone": its owner deploys it, and it is in step 1.5's list
- **See:** "You wrote this draft, so another holder of Deploy alert rules deploys it."; "A draft, waiting for a second person's approval to go live"; a private rule: "This rule is private: its alerts reach you alone, so you deploy it yourself."
- **If it isn't there:** you hold Deploy alert rules but wrote the draft: ask another holder

![A draft rule, Vance passing items. 1: a draft, deployed by another holder.](docs/images/walkthrough/p8-second-person.png)

1. A draft: another holder of Deploy alert rules deploys it

<a id="walkthrough-8-7"></a>

#### 8.7 Stop this rule; ask, and take back your own request

- **Who:** the administrator (`osprey-demo-admin`)
- **Where:** a rule's page
- **Do:** **Stop this rule**, then **Stop this rule** again or **Keep it running**. On a rule that covers every case, **Ask to stop this rule**, then **Withdraw the request**
- **See:** "Stop “‹name›”?" with what stopping does; "This rule covers every case. Only an administrator can ask to stop it, and a second one approves."
- **If it isn't there:** no rule covers every case on this demo: the case's own rules are stopped at once

![A rule's page. 1: Stop this rule. 2: Keep it running.](docs/images/walkthrough/p8-stop.png)

1. Stop this rule
2. Keep it running

<a id="walkthrough-part-9"></a>

### 9. Reports and dossiers

<a id="walkthrough-9-1"></a>

#### 9.1 "Throw-over weeks", read; Figures and Trends

- **Who:** the analyst (`osprey-demo-analyst`)
- **Where:** Reports
- **Do:** Open it
- **See:** Four blocks; the withheld-source note
- **If it isn't there:** the steps before this one were not played: `ospreyflow demo --name <deployment> add prison-intelligence --examples-only` plays them again

![The Throw-over weeks report. 1: its title.](docs/images/walkthrough/p9-report.png)

1. A published report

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

<a id="walkthrough-9-5"></a>

#### 9.5 Trends as cards; Cite in a dossier

- **Who:** the analyst (`osprey-demo-analyst`)
- **Where:** Reports › Trends
- **Do:** Read the card **Alerts by week, by rule**; **Cite in a dossier**, choose the dossier and for or against, then **Cite in the dossier**
- **See:** Each saved trend as a card with its chart, "Saved on ‹day›" and **The figures as a table**
- **If it isn't there:** the steps before this one were not played: `ospreyflow demo --name <deployment> add prison-intelligence --examples-only` plays them again

![Trends. 1: a trend's card. 2: Cite in a dossier.](docs/images/walkthrough/p9-trends.png)

1. A saved trend, with its chart
2. Cite it in a dossier

<a id="walkthrough-9-6"></a>

#### 9.6 Export a report's design; bring one in

- **Who:** the analyst (`osprey-demo-analyst`)
- **Where:** Reports
- **Do:** **Download its design of Throw-over weeks**; then **Bring in a report from a file**, choose that file, **See what it would make**, then **Make this report**
- **See:** "A design is the title and the blocks. It holds no data, no figures and no names. Each download is recorded."; then "The report is made from the file. It is a draft, and is not published.", tagged "Brought in from a file"
- **If it isn't there:** the file is not a design this service made: it says what it could not read

![Reports. 1: Bring in a report from a file.](docs/images/walkthrough/p9-design.png)

1. Bring in a design from a file

<a id="walkthrough-9-7"></a>

#### 9.7 Undo a load that a judgement rests on

- **Who:** the data engineer (`osprey-demo-engineer`), then the analyst (`osprey-demo-analyst`)
- **Where:** Load data › Runs, then the case
- **Do:** Load one small file of your own (never the seed's) and, as the analyst, save a judgement citing an item it brought in; as the engineer, open that run and **Undo this run**, saying why
- **See:** The judgement stays: "Flagged for review: An item this rests on has been withdrawn."; a dossier holding it: "An item that was here has been withdrawn." Nothing else is removed
- **If it isn't there:** you do not hold Revert loads

![A judgement after the load it rests on was undone. 1: flagged for review.](docs/images/walkthrough/p9-undo-marked.png)

1. Flagged, kept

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

> **Not in 0.7.7:** Ask AI about this person, and the events behind a trend, come in 0.7.8.
<!-- walkthrough:end -->

---

## Part 2 — Reference

Moved to [docs/demo/reference.md](docs/demo/reference.md), apart from §1's table below, which says which guide to follow.

---

## 0. System requirements

Moved to [docs/demo/reference.md](docs/demo/reference.md), §0.

## 1. What you can demo today

Choose the guide for the people in front of you. Each short guide is a ten-minute script, with a
longer script after it; the full tour is Part 1 of this guide. A demonstration with no guide of its
own is described in [the reference](docs/demo/reference.md), §1, which
also says how far each is built.

Every demonstration has a **distribution class** (`06_DECISIONS.md` ADR-035): `shipped` may go inside
an artefact given to a customer or tester; `internal` must never leave this project. The registry
`scripts/demo_registry.py` names each one and its class, and the packaging gate refuses an internal
demonstration's data in any built artefact.

| Demonstration | Class | Who it is for | Which guide |
| --- | --- | --- | --- |
| **Prison Intelligence Dataset (synthetic)** | `shipped` | Prison and police intelligence analysts, and the data engineers who load their sources: the whole product, from loading the data to a published report | The full tour: Part 1 of this guide |
| **Public money (synthetic)** | `shipped` | Counter-fraud leads and audit committees in councils and other public bodies | [Public money](docs/demo/public-money.md) |
| **Operation Ledger** | `shipped` | Money-laundering reporting officers and financial-crime leads at a bank | [Operation Ledger](docs/demo/operation-ledger.md) |
| **Cyber intrusion (synthetic)** | `shipped` | The head of security or incident lead of a water or other utility, and their board or regulator | [Cyber intrusion](docs/demo/cyber-intrusion.md) |
| **Prison Intelligence Dataset: scale cohort (synthetic)** | `shipped` | Anyone asking how it copes with a large case: 3,000 prisoners and 30,000 links | No guide of its own: [the reference, §1](docs/demo/reference.md) |
| **The Ingest Studio** (CDR fixture) | `shipped` | Data engineers: onboarding a new source without touching the ontology | Part 1 of this guide, §2, loading the data |
| **Scenario A, steps A1 to A15** (HMP fixture) | `shipped` | Analysts: the timeline, map and site grid on a fixed site | No short guide: [the reference, §4](docs/demo/reference.md) |
| **Scenario C — "Fixture Corp"** (a synthetic corporate-email network) | `shipped` | Analysts and engineers: entity resolution, communities and the pathfinder | No short guide: [the reference, §6](docs/demo/reference.md) |
| **Scenario B (comms and identity pivot)** | `shipped` | Partly built | No guide yet |
| **Extraction and entity resolution** | `shipped` | Engineers, through the API: there are no screens yet | No guide |
| **PaySim** (simulated mobile money) | `shipped`, as a download only | Anyone asking about scale: the same views over 6.36 million transactions | No guide: [the reference, §1](docs/demo/reference.md) |
| **VAST Challenge dataset** (generated fixture) | `internal` | Never shown outside the project; not yet built | [The reference, §7](docs/demo/reference.md) |

### New in 0.7.7: three stories, and the accounts each needs

- **Public money** ([its guide](docs/demo/public-money.md)): a council follows one phone number from a tip-off to a supplier ring and an undeclared interest. It needs the analyst, the data engineer, the head of counter-fraud (`osprey-demo-report-viewer`) and the senior analyst, whom Public money's load makes.
- **Operation Ledger** ([its guide](docs/demo/operation-ledger.md)): it opens on a finished example, with the purpose and question, the sketch, a saved connection and a published dossier, then runs the ten-minute script. It needs the analyst; the case's Author is the administrator.
- **Cyber intrusion** ([its guide](docs/demo/cyber-intrusion.md)): from one odd night-time connection to the named actor, its servers and every machine it touched, and the next day's log watched. It needs the analyst.

### Probable matches (synthetic), with Fixture Corp

Moved to [docs/demo/reference.md](docs/demo/reference.md), §1, "Probable matches".

### The walkthrough mode: a complete demo with the reader's own steps left to do

Moved to [docs/demo/reference.md](docs/demo/reference.md), §1, "The walkthrough mode".

---

## 2. Before you start: minting a token and a JWKS fixture

Moved to [docs/demo/reference.md](docs/demo/reference.md), §2.

## 3. Bringing up a demo environment

Moved to [docs/demo/reference.md](docs/demo/reference.md), §3.

## 4. The Scenario A walkthrough

Moved to [docs/demo/reference.md](docs/demo/reference.md), §4.

### 4.1 Marking a node for suppression — new, and worth showing

Moved to [docs/demo/reference.md](docs/demo/reference.md), §4.1.

---

## 5. Troubleshooting

Moved to [docs/demo/reference.md](docs/demo/reference.md), §5.

---

## 6. Scenario C — the synthetic corporate-email demo — `shipped`, R24

Moved to [docs/demo/reference.md](docs/demo/reference.md), §6.

---

## 7. The VAST Challenge datasets — decided, `internal`

Moved to [docs/demo/reference.md](docs/demo/reference.md), §7.

---

## 8. Provisioning internal demo datasets

Moved to [docs/demo/reference.md](docs/demo/reference.md), §8.

---

## 8a. The four personas and the reporting walkthrough — `shipped`, 11 October 2026

Moved to [docs/demo/reference.md](docs/demo/reference.md), §8a.

## 8b. Operation Ledger: the scripts, and the monitoring week (A1 to A4) — `shipped`, 1 November 2026

Moved to [docs/demo/operation-ledger.md](docs/demo/operation-ledger.md).

## 8c. Prison Intelligence: monitoring in chapters 9 to 11 (P1 to P4) — `shipped`, 1 November 2026

Moved to [docs/demo/reference.md](docs/demo/reference.md), §8c.

## 8d. Prison Intelligence: chapter 12, throw-overs tied to vehicles and people — built in 0.7.5, walked at the close

Moved to [docs/demo/reference.md](docs/demo/reference.md), §8d.

## 8e. Public money: a council follows one phone number — built in 0.7.7, not yet walked live

Moved to [docs/demo/public-money.md](docs/demo/public-money.md).

## 8f. Cyber intrusion: the scripts, and the next day's log — `shipped`, built in 0.7.7, walked at the first run

Moved to [docs/demo/cyber-intrusion.md](docs/demo/cyber-intrusion.md).

## 9. Related documents

Moved to [docs/demo/reference.md](docs/demo/reference.md), §9.
