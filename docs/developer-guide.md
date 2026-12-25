# OspreyFlow — Developer Guide

The service is an open-source intelligence mapping platform for crime analysis, anti-money-laundering,
fraud detection, and event monitoring and alerting.

For data engineers: the people who bring data into the service. It covers Load data from a
first pipeline to a scheduled one, the domain model data is mapped into, the rules a load must
pass, and the interfaces a data engineer uses beyond the screens. It describes what is built, and
says plainly where something is not yet.

The other guides in this folder are the [administration guide](administration-guide.md), for
whoever installs and runs the service, and the [user guide](user-guide.md), for analysts.

## Why the service is built this way

You bring data into a platform that people will rely on for judgements, so here is what the service is built
to and what each part means for a pipeline. The [architecture guide](architecture-guide.md) (its section
"Why the service is built this way") gives the fullest account, with what holds each constraint today and
what is "coming".

- **Software sovereignty.** You can inspect, modify, host and replace what you work with. The software
  dependencies are under open-source licences, and a gate checks the build's package list against an
  allowlist on every change; it does not yet reach every package inside the images. The graph store, the
  analytics store, graph algorithms and the model engines sit behind ports, so for them an adapter is the
  unit of replacement. Model weights, map data, fonts and base images are outside the licence gate; a
  register and a gate for them are coming.
- **Data sovereignty.** A hosted model engine is an opt-in that an administrator turns on, and what a
  pipeline may send to one is bounded by each dataset's egress setting and its handling codes.
- **Privacy control.** Every record carries its handling, set at load, and what each person then sees is
  meant to be bounded by those markings and by case membership. Some gaps on the read side are known
  and are listed in the architecture guide.
- **Security management.** A run is made as the person who set it, and changes are audited. Recording
  every model call, and every sign-in, is coming.
- **Analytical accountability.** A record keeps where it came from, and what a model extracts stays
  *inferred* until a person confirms it.

<!-- document-control:begin -->
## Document control

**Version 1.72** · 2026-12-25 · For OspreyFlow v0.7.7 · Issued

| Version | Date | What changed |
| --- | --- | --- |
| 1.72 | 2026-12-25 | The 0.7.7 release cut: the guide is for OspreyFlow v0.7.7 (it named v0.7.6). |
| 1.71 | 2026-12-24 | Appendix A no longer names the build folder's path (Core's own check says Core names no Build folder; INT, from the whole run). |
| 1.70 | 2026-12-24 | §3 to §6 and §8 written again to Load data's pages as built (adviser 048): the seven sections in the menu's order; the Pipeline editor (sources, transformations and the domain model's items and links on a canvas, the suggested mapping, Fold every box), Test before loading and Deploy in place of the old chain, Verify and Publish; Make live, versions and proposed entity and link types; load rules for the dataset and per pipeline; test-then-load; undo from the run's page; Releases and Promote to live; held rows in Load data; merging submitted data; the reference and screening lists' home; the SQL step's memory limit. "Pipeline" on the page and in the text; "recipe" only for the file and the API. The Ingest Studio's banner, back link and key are gone. Words only: the pictures are seat 4's. |
| 1.69 | 2026-12-24 | Pictures (hand-off 050): the dataset map, the Pipeline editor, the Domain model, a source, Runs, Test before loading, Load rules and Data feeds retaken from the pages as built on 24 December 2026 (seat 2's picture run), cropped to what each section speaks of, with captions saying what to look at; the profile, the mapping and held rows, with no fitting new shot, are captioned as older screens, to be retaken. Version set at merge. |
| 1.68 | 2026-12-24 | §9.1 and Appendix A (060): the table of what each route needs is written from the route register, not by hand, and a test holds it to the register (the rights split's `work_graph`, `manage_datasets` and `manage_connections` where `investigate` and the whole of `administer_system` stood); a page on why 602 routes became 542 and the ten principles of a new route; Appendix A for a script that called 0.7.6, written from the owner's final list. §2 and §7.8 no longer name the retired `investigate`. |
| 1.67 | 2026-12-24 | Checked against the integration head (056): §10 says where front-end code goes (the shell, the areas and their walls, ADR-163), how a route is added (the owner's rule, the route card and the API register, with the register's 542 routes), and which workflows run when (the CI on every change; `demos`, `exit-tests` and `slice-line` on request); §1's tier table names the four places as they are on screen and the level 0 picture's text no longer names reporting. |
| 1.66 | 2026-12-23 | The seven routes API-3f retired (save a view, a case's tab, seed, a case's conversations, cross-filter, a rule's change, a sentence's read) are no longer named; a script that put items on a case with `seed` uses `POST …/working-set/add-by-ids` (0.7.7 API-3f). Row added by INT (the merge came without one). |
| 1.65 | 2026-12-23 | §9.1: the API's OpenAPI document is read at `GET /v1/admin/api-reference` by holders of `manage_system` alone; `GET /v1/openapi.json` is retired (API-DOC, the owner's answer of 23 December 2026). |
| 1.64 | 2026-12-22 | The 0.7.6 release cut: the guide is for OspreyFlow v0.7.6 (it named v0.7.5). |
| 1.63 | 2026-12-20 | A dataset's own case, where it said its home case (D-154): the words only. |
| 1.62 | 2026-12-16 | The 0.7.5 release cut: the guide is for OspreyFlow v0.7.5 (it named v0.7.0). |
| 1.61 | 2026-12-15 | The 0.7.5 documentation refresh (hand-off 082): §11's hand-run stack starts the page service on port 8090; the live browser specs of the React era and `make glass-live` are gone from §11.7; Rules and alerts is named as the service names it. |
| 1.60 | 2026-12-15 | §3 follows the new Load data screens (hand-off 072): the seven numbered sections and their pages; Connect a source (Name, then the kind, the upload one of the kinds); Cloud storage and other services (read-only; keys in Admin › Connections); the source pages that open on the first source with Change source; Register's "(required)" labels; Run now and schedules, One run and Publish and export; section names in §1.1, §6, §7.8 and §8. Not walked against the pages: the Pipeline editor's sections (3.1, 3.2, 3.5 to 3.8), which are still changing. Version set at merge. |
| 1.59 | 2026-12-13 | New §11, bringing up a demo environment by hand: the demo guide's §2 (minting a token and a JWKS fixture) and §3 (the stores, the Conduit and the pages from a checkout), moved here when the demo guide's part 1 became the Prison Intelligence walkthrough (the owner's documentation order, D1). Each subsection keeps its number after the 11 (the demo guide points here). |
| 1.58 | 2026-12-13 | §10: working on the product: the seed player's `--complete` and `--examples-only`, the two trees' checks, and the Mac runner and `sweep`. Version set at merge. |
| 1.57 | 2026-12-09 | §1.1 names the roles as the role list does ("Reports Viewer", "Data Engineer"). Version set at merge. |
| 1.56 | 2026-12-09 | §6.1: a rule that holds rows is shown as having fired to those who work in Load data, and in the rule audit (R192); a rule an analyst keeps just for themselves is never named in held rows or given to anyone but its owner in the audit (the owner's R208). Version set at merge. |
| 1.55 | 2026-12-09 | §3: Load data's five steps, as the strip "Load data, in order:" draws them (they replaced the four tabs, FE9), each of steps 1 to 3 with its status: **Done**, **Not started**, **Not known** or **Loaded by the demo seed** (the owner's R208 item 4; the visual sweep's F09); the demo seed's load said beside the state line, the last load's own counts and never a sum, the counts said only to a reader who may see every marking the seed wrote (R208 B5 (a)). §3.7: a seed's load report. §9.1: the dataset's loads routes, with `seed`. §9.3: HMP and Ledger record their load. Version set at merge. |
| 1.54 | 2026-12-09 | §1.1, **How data reaches a dataset**, the data engineers' explainer of the service's page *How this works* (the owner's R91; FE13): who sees what you load; markings; your datasets; what analysts submit to you, verified by another analyst and merged by you from Load data's step 4, Review submitted data (C3); provenance. Version set at merge. |
| 1.53 | 2026-12-08 | §7.8 and the rights by route: a board's writes and a new drawing ask `submit_data` and `investigate`; the board's *Promote…* sheet and its post are gone, with `promote_to_dataset` (FC8; the owner's R94 and R127 Q3). Numbered at C3's merge. |
| 1.52 | 2026-12-08 | § on demonstration seeds: a plain wording change, so that no sentence reads as if report packs were live (R124; ADR-113 Amendment 6). Version set at merge. |
| 1.51 | 2026-12-07 | The local models are IBM's Granite (the owner's R129; ADR-095 Amendments 3 and 4): the extraction model is the model catalogue's default, `granite4:tiny-h`, with a GPU and without, and Ask has its own, `granite4:micro` (ADR-135 Amendment 16); an `osprey.yaml` naming a retired Qwen model reads as not naming it, and says so, rather than keeping it. |
| 1.50 | 2026-12-06 | Held rows are the Data Engineer's alone (ADR-112 Amendment 13; the owner's ruling R128): §2's table says an Analyst holds neither right; §6 and §9.1's route table give each held-rows route its right and the dataset's own gate in place of Editor and Author on a case. |
| 1.49 | 2026-12-06 | §9.1: Load data's routes (the ingest folder, pipelines, their runs and schedules, a dataset's loads) are under `/v1/datasets/{dataset_id}`, behind the dataset's own gate in place of a case level (ADR-140 Amendment 25, the owner's ruling of 5 December 2026). Version set at merge. |
| 1.48 | 2026-12-06 | The guide says *the service* where it named the product, outside its title page and code (FC17 part 3; the owner's ruling R102: the service name is used for every name a person sees, guides included; the adviser's answer of 6 December 2026, option (ii)): a deployment names the service, and the guide is built before it is named. Internal names (the `ospreyflow` command, folders, packages, `OspreyFlow.Run`) stay. The sign-in page's words are quoted as they now are. Held by `tests/test_guides_name_no_product.py`. |
| 1.47 | 2026-12-05 | The rights a developer holds: `work_cases` in place of `share_case` (the owner's ruling R90). |
| 1.46 | 2026-12-02 | §9: an `osprey.yaml` saved whole is one the guided page of a release before 0.7.5 wrote; 0.7.5 has no guided page (R12, the owner's ruling of 2 December 2026). Version set at merge. |
| 1.45 | 2026-12-01 | The release: the guide is for OspreyFlow v0.7.0. |
| 1.44 | 2026-11-21 | §1: the lead-in to the tiers and ports no longer says everything between the tiers crosses one of four ports. It says what crosses the four ports, that three narrower ports sit beside them, and that the relational store, the working-set store and the search index are not behind a port (DC1c round 7). PDF made again. |
| 1.43 | 2026-11-21 | *Why OspreyFlow is built this way*: the licence line says the gate checks the build's package list against an allowlist on every change and does not yet reach every package inside the images, in place of saying every software dependency is under an open-source licence; the line names which stores and engines sit behind ports and says an adapter is the unit of replacement for those (DC1c, round 5). PDF made again. |
| 1.42 | 2026-11-21 | *Why OspreyFlow is built this way*: the privacy line is an aim with known read-side gaps, listed in the architecture guide, not a plain statement of fact (DC1c, verifier's finding). Held by `tests/test_intent_in_the_guides.py`. PDF made again. |
| 1.41 | 2026-11-20 | A passage, *Why OspreyFlow is built this way*, after the opening, fitted to a data engineer: the five constraints and what each means for a pipeline (DC1c). Held by `tests/test_intent_in_the_guides.py`. PDF made again. |
| 1.40 | 2026-11-16 | The header names v0.6.1, the patch to v0.6.0 (Ask & Chat a drawer by default, ADR-145 Amendment 20; search on Small and Lite fed by the Conduit, ADR-150 Amendment 4). Held by `tests/test_guides_release_header.py`. Version set at the cut. PDF made by the orchestrator at the cut. |
| 1.39 | 2026-11-15 | The header names v0.6.0 (the owner's plan of 15 November); §9's example release tag is `v0.6.0`. Held by `tests/test_guides_release_header.py`. Version set at merge. PDF made by the orchestrator at merge. |
| 1.38 | 2026-11-15 | The header names v0.5.2 (step 5's sweep, §2, at the cut); §9's example release tag is `v0.5.2`. Held by `tests/test_guides_release_header.py`. Version set at merge. PDF made by the orchestrator at merge. |
| 1.37 | 2026-11-14 | §7.6: an influencer's `note` example is "set from the 2026 calibration", never a setting still to be confirmed, and the `client_parity` composition is called *Rarity plus adds*, as the Glass labels it (studio's V3, the owner's exception). Held by `tests/test_guides_no_client_words.py`. Version set at merge. PDF made by the orchestrator at merge. |
| 1.36 | 2026-11-14 | Step 5's wording sweep, early part. §1: the third narrow port, `IndexFeedSource`, apart from GraphPort so that no route reaches its unfiltered read (ADR-150). §7.5: the ten writers that read in full, from the code. §7.8 adds who may merge: through the drawing's home case, into a dataset of its unit. §7.8: a drawn dataset merged into another, as built (its four steps, who may merge, what follows), no longer *Coming*. §8: list alerts pointed at the user guide. §9: Ask & Chat for Ask the case. Held by `tests/test_guides_ports_and_search.py`, `test_guides_drawn_merge.py` and `test_guide_navigation_words.py`. PDF made by the orchestrator at merge. |
| 1.35 | 2026-11-14 | §6.3: where people sign in with Entra ID, a schedule or watched folder runs as the person who set it while they have signed in within the last 24 hours (administration guide §6a.7; ADR-148 Amendment 16). PDF made by the orchestrator at merge. |
| 1.34 | 2026-11-13 | §6.3: where people sign in with Entra ID (a shared platform), neither a schedule nor a watched folder runs: loads are started by hand (administration guide §6a.7; docs' v0.5.2 sweep, part one). PDF made by the orchestrator at merge. |
| 1.33 | 2026-11-10 | Describes v0.5.0. §3: Releases as built (studio's L1.7), no longer *coming*. |
| 1.32 | 2026-11-10 | Admin's L2.5c as built. §7.8: after the delete's dry run, an administrator may delete a removed case's layer on Admin → Datasets' screen; the merge is still the Ingest Studio's only. |
| 1.31 | 2026-11-10 | Studio's L1.5 and platform's P5 as built. §3.2: the expert steps offered by + Step in expert mode, with `write_sql_transforms`; new §3.4b: the SQL transform and the fuzzy match, their sandbox and limits, disclosed in Test, runs and 4 Runs; Admin → Connections' four kinds. §7.8: proposed link types only on 1 Model (Admin's Proposed types removed), its count and *Needs you*. §9.1: a dataset's gazetteers. |
| 1.30 | 2026-11-10 | §3: 4 Runs lists Analyst promotions and Removed cases' layers. §9.1: the routes of promotion, its review and a removed case's layer, and Admin's delete of one. §7.8: Admin's screen offers dry runs, though its delete route exists. |
| 1.29 | 2026-11-10 | Promotion as built (case lane's L3.4). §7.8: promotion as one load, the Studio's *Analyst promotions* in 4 Runs with its review, the revert command, and a removed case's layer merged or deleted. §9.1: an alert's address also asks Rules and Monitoring's gate. |
| 1.28 | 2026-11-09 | Brought up to the product as built (docs lane, D2a). §1: the four places; the architecture has its own guide. §3: the Studio's four steps (1 Model, 2 Sources, 3 Pipelines, 4 Runs), the readiness strip, guided and expert mode; *Make live* and its owner step; SQL, API and JSON sources and screening lists in 2 Sources; staging steps with a live sample; expert steps coming. §6: held rows in Rules and Monitoring and 4 Runs; Admin → Operations. New §7.8: a case's analyst layer, drawn datasets, link types proposed by analysts, and promotion (coming). §9.1: the routes of views, boards, drawings, link types, an alert's address, dataset models, ownership, model and map administration and the grading scheme. §9.3: the commands. Coming, and said so: releases between environments. |
| 1.27 | 2026-11-05 | Describes v0.4.12 (v0.4.11 was not released). No change to its content. |
| 1.26 | 2026-11-05 | Describes v0.4.11. No change to its content. |
| 1.25 | 2026-11-04 | The owner's rulings (build order step 30; spec 09 §5; ADR-127 Amendment 47): §3.8, Verify reads the files a run reads (a source node's own file included) and records each with a hash of its contents; §3.9, **Run now** runs on exactly the file Verify checked, and refuses in words, loading nothing, when that file has changed since or another file is named — the Run panel no longer takes a file; the run's answer no longer carries the server's path to the file. §3.6, the Map names each link type by its label ("Held at"), never its key. |
| 1.24 | 2026-11-04 | As found on the first server (ADR-114 Amendment 35 point 7): §9.5, Valkey's data in its container is moved too (through a committed image); the move checks each store apart and never replaces a container or writes a file of the deployment's; a refused move has the caller put back every file it wrote (`FilesHeld`); and the tests that fail if any of it breaks. |
| 1.23 | 2026-11-04 | New §9.5, where the stores keep their data in a Lite or Small `compose.yaml` (ADR-114 Amendment 35): each store's named volume, what stays on its image's unnamed volumes, the one-time move (`harness/store_volumes.py`) and the tests that fail if a store loses its volume. |
| 1.22 | 2026-11-04 | Describes v0.4.10. No change to its content. |
| 1.21 | 2026-11-04 | §9.4: the `ollama` service keeps the model loaded on a GPU (`OLLAMA_KEEP_ALIVE=-1`). |
| 1.20 | 2026-11-04 | Describes v0.4.9. No change to its content. |
| 1.19 | 2026-11-04 | §9.4, as measured on the first server (ADR-135 Amendment 1): the `ollama` service's flash attention and q8_0 KV cache on a GPU, with the measured times, and the doctor's 14 GiB for the 14b (was 12). |
| 1.18 | 2026-11-04 | Describes v0.4.8. No change to its content. |
| 1.17 | 2026-11-04 | Describes v0.4.7. No change to its content. |
| 1.16 | 2026-11-04 | New §9.4, the local engine on an NVIDIA GPU (ADR-135 Amendment 1): `resources.gpu`, how the render gives Ollama the GPU, `OspreyConfig.extraction_model` and the 14b default, the doctor's GPU checks and their tests, and a saved `osprey.yaml` keeping the 7b. |
| 1.15 | 2026-11-04 | Describes v0.4.6. No change to its content. |
| 1.14 | 2026-11-04 | Describes v0.4.5. No change to its content. |
| 1.13 | 2026-11-03 | §1: a level 0 diagram, who uses OspreyFlow and what it talks to. The administration guide has the level 1 diagram and every interface. |
| 1.12 | 2026-11-02 | Checked against the code end to end (build order step 10). §7.6 and §7.7: the tests named are in the developer repository, beside the test suites, not in this one. |
| 1.11 | 2026-11-02 | §7.6: the client's rarity measure (the default) and the IDF measure, the two compositions, dataset triggers and shared-value influencers, and the port's new parameters. New §7.7, The client's code and OspreyFlow's equivalent: their R function beside OspreyFlow's arithmetic, line by line, a worked synthetic example whose numbers match, the golden parity test, and the row shapes that do not map exactly. |
| 1.10 | 2026-11-02 | New §7.6, Connection strength: the stored weight's formula, the influencer schema and its resolution order, influencers applied at read time under the reader's access, the rarity query, and shipping influencers in the weights file. §9.1: the strength and rarity routes and the influencers' routes. |
| 1.9 | 2026-11-01 | §9.1: the API's OpenAPI document, `GET /v1/openapi.json`, signed in, its version the release. |
| 1.8 | 2026-11-01 | §3.8a: the Checks on load step — attaching the case's and the deployment's rules to a pipeline and choosing what a hit does there. §3.8: Verify shows the alerts its sample would raise, beside the rejections, and writes nothing. §2: a data engineer attaches rules but does not write them. |
| 1.7 | 2026-11-01 | The opening says what OspreyFlow is for: intelligence mapping, for crime analysis, anti-money-laundering, fraud detection, and event monitoring and alerting. |
| 1.6 | 2026-10-29 | Describes v0.4.1. No change to its content. |
| 1.5 | 2026-10-28 | §6.1: row numbers, counted from 1 in the Glass and from 0 in the API. |
| 1.4 | 2026-10-27 | §7.5: the tests behind it described, not named by path (the build's folder is not part of the product). |
| 1.3 | 2026-10-27 | §7.5: sources withheld for a reader whose case does not read all of an element's datasets, and what a contributor's writer must do about it. |
| 1.2 | 2026-10-18 | §3.3: the NIEM pack's incidents and custody links. |
| 1.1 | 2026-10-15 | A cover page, contents, a list of figures, and this version history. |
| 1.0 | 2026-10-14 | First issue, with screenshots. |

<!-- document-control:end -->

---

## 1. How the service is built, for a data engineer

![Level 0: the people who use the service, its three tiers joined by four ports, and the identity provider, an outside scheduler, data in and the optional outside services beside it](images/architecture/level-0.svg)

The [architecture guide](architecture-guide.md) has the level 1 diagram, with the technology in each
component, and every interface with what crosses it.

Three tiers. What passes between the Conduit and the graph store, the analytics store, graph algorithms and the model engines crosses one of four typed ports, below; the media store, the recognition pass and the search index's feed each have a narrower one beside them. The relational store (the audit table and the export ledger), the working-set store and the search index are not behind a port.

| Tier | What it is |
| --- | --- |
| **The Glass** | The browser pages, with four places: Analyse networks, Load data (once called the Ingest Studio; shown to anyone holding `edit_pipelines`), Rules and alerts, and Admin |
| **The Conduit** | The API. It holds the rights, the case levels and the audit, runs the loads, and judges each load with the case's rules |
| **The Vault** | The stores: the graph store (ArcadeDB), the analytics database (DuckDB, or ClickHouse), graph compute, the models, Valkey, the object store, OpenSearch, and PostgreSQL for the Conduit's own records |

| Port | What passes through it |
| --- | --- |
| GraphPort | Writing and finding nodes and links, reverting a load's elements, typed traversal |
| AnalyticsPort | Event aggregates — never raw SQL |
| ComputePort | Centrality, communities, ownership chains |
| ModelPort | Extraction, transcription, image description, embedding |

Three narrower ports sit beside them: the media store, for content files; the recognition port; and the search
index feed's source (`IndexFeedSource`), through which the indexer alone reads each node as stored, to build its
search document (ADR-150). It is a port of its own so that no route, which is given a GraphPort, can reach that
unfiltered read; who may see a search result is decided when the index is queried.

**Access control lives in the stores' queries.** Every read is made as a person: their clearance,
handling codes and the case's datasets are part of the query itself, never applied afterwards. The
Glass never sees a store's own query language or a source system's identifiers.

**Three separate questions decide what someone can do with data:** their **clearance and handling
codes** (what they may see), their **level on a case** — Viewer, Editor or Author (where they may
act), and their **rights** (what they may do). A right never widens what a person may see.

### 1.1 How data reaches a dataset

A dataset changes only through Load data: your own pipelines, and what you merge of what analysts submit
from their cases.

#### Who sees what you load

- Your units. Every dataset belongs to one unit and a person belongs to one or more. You see only your
  units' datasets and the cases on them. Anything else is not there for you.
- Your role. It decides what you can do with them: an Analyst works cases, a Reports Viewer reads
  reports, a Data Engineer loads the data.
- Your clearance and codes. They decide, item by item, what you see. An item marked above your clearance,
  or carrying a handling code you do not hold, is left out and never hinted at.

#### What the markings do

The marking and handling codes you give each source decide, item by item, who sees it. Check them before
a source's first load.

#### Your datasets

- A dataset belongs to one unit. Only someone who holds Manage the organisation can give it to another
  unit.
- Every Analyst in the unit can start cases on it, and every Reports Viewer can read the reports made
  from them.
- New datasets are made only here, in Load data. Analysts cannot make one.

#### What analysts submit to you

Analysts draw new items and links on a case's board. Each is submitted data: another analyst verifies it,
with a comment, and then it waits for you.

- Review it in Load data, section 6, Data submissions, on Review submitted data. You need the right Merge submitted data.
- Choose verified items of one case, do a dry run, then merge them into the dataset. Or reject one with a
  reason, which goes back to the analyst who added it.
- Nobody merges an item they added or verified. Records are never merged with each other.
- A promotion sent before submitted data began is still reviewed from Runs, under Analyst promotions.
  Each one approved is one load; an operator reverts one with a command, with the Conduit stopped.
- A whole drawing is merged in Load data under Drawn merges: map its types, tick the matches you are sure
  of, do a dry run, then merge.

#### Where an item came from

The provenance report in Load data shows each dataset's sources, changes and runs. Each item also has its
own Provenance page.
The same words are the service's own page **How this works** (*How data reaches a dataset*), linked from **About**.

## 2. The Data Engineer role

| The role holds | What it lets you do |
| --- | --- |
| `edit_pipelines` | Open Load data; make and edit pipelines |
| `verify_pipelines`, `publish_pipelines`, `run_pipelines`, `schedule_pipelines` | Test, deploy, run and schedule them |
| `add_ingest_files` | List and upload source files |
| `read_held_rows`, `decide_held_rows` | See, release and reject rows a rule held (the Data Engineer's alone: an Analyst holds neither) |
| `read_data_feeds`, `operate_schedules` | See what feeds a case; Admin → Operations |
| `load_screening_lists`, `deploy_rules`, `read_rule_audit`, `read_alert_queue` | Screening lists and the rules that judge loads |
| `create_case`, `work_cases`, `work_graph`, `work_boards`, `work_dossiers`, `work_matches`, `work_brief`, `watch_in_case`, `search_records`, `read_documents`, `write_case_reports`, `run_analysis`, `read_reports`, `ask_model`, `add_site_plans` | Work in cases alongside analysts: the graph, boards, dossiers, matches, the brief, watches and the case's reports |
| `accept_types`, `edit_target_model`, `merge_datasets`, `merge_submitted`, `review_promotions` | A dataset's model, and what is merged into it |

It also carries `revert_loads`, for reverting a load (section 6.4). It attaches rules to a pipeline (section 3.8a) but does not write them: a rule written as a
sentence needs the analyst's `keep_watches` as well as `deploy_rules`, so an analyst writes it in
Rules and alerts. It does **not** hold `edit_graph`, `confirm_inferred`, `extract_files`, `resolve_entities`,
`export` or `read_report_feed`: those are the Analyst's and Reports Viewer's. An administrator can
grant any single right on its own.

## 3. Load data

**Load data** is where a dataset's data comes in: its domain model, its sources, the pipelines that map them, the lists they read,
and their runs. It works on one **dataset** at a time, never on a case: the dataset line at the top says "Dataset ‹name›", with
**Change dataset** and **Who can work on it** beside it.

**This chapter is for two readers.** Most of it is for someone building a pipeline on the page. Someone who works with a pipeline's
file instead (the definition kept in the recipe repository, the API, or a release moved with `ospreyflow release`) will find that
side at the end of each section, marked **In the file**. On the page and in this guide it is always a **pipeline**. The file and the
API call it a **recipe** (`recipes/<id>.yaml`, `/v1/datasets/{dataset_id}/ingest/recipes/…`, `recipe_id`): the same thing, stored.

**The menu.** A menu down the left, headed **Load data**, has seven numbered sections; only the open one lists its pages. A strip,
"Load data, in order:", repeats them as links, each with what it is for:

| Section | Its pages |
| --- | --- |
| **1 Domain model** (*What a dataset holds*) | **The model**; **Proposals and versions**; **Probable-match rules** (section 3.1) |
| **2 Data sources** (*Where data comes from*) | **Sources**; **Connect a source**; **Cloud storage and other services**; **A source and its settings**; **Profile of a source**; **Markings and handling codes** (section 3.2) |
| **3 Data mappings** (*Map, test and set rules*) | **Dataset map**; **Pipeline editor**; **Test before loading**; **Load rules** (sections 3.3 to 3.6) |
| **4 Lists** (*Reference and screening*) | **Reference lists**; **Screening lists** (section 8) |
| **5 Runs and schedules** (*Load, undo, release*) | **Runs**; **One run, and undoing it**; **Run now and schedules**; **Releases**; **Promote to live**; **Publish and export** (sections 3.7 and 3.8; held rows, section 6.1) |
| **6 Data submissions** (*From analysts' cases*) | **Review submitted data**; **Promotions from cases**; **Drawn merges** (section 3.9) |
| **7 Provenance reports** (*Where it all came from*) | **Provenance report** (section 3.9) |

**Where each step stands.** The strip says where each section stands, from what the page read and nothing else: **Done** for a
live domain model, a deployed pipeline or a run; **Not started** where it read and found none, or **Loaded by the demo seed** where
the demo seed's load is on record; **Not known** where it could not read, or you do not hold the right to read: never *Not started*.

**Guide to this step.** On the first page of sections 1 to 3, a short guide says what the step is for and links to the next. On step
1 it offers **Do this step for me**, which makes the model live ("Model version ‹n› is live."). Step 2 offers only a link, **Register
a source**: nothing chooses a marking for you. Step 3 offers **Build the next pipeline for me** to a holder of Edit pipelines and
Test pipelines. Each fills in the page's own defaults and writes nothing until you confirm.

**The demo seed's load.** A dataset the demo seed loaded (`ospreyflow demo add`) has a load on record, so Load data says so to a
holder of Edit pipelines: "Loaded by the demo seed on 9 December 2026: 1,203 items and 2,210 links.", or with more than one "Loaded
by the demo seed 2 times, last on ‹day›: …", the last load's own counts, never a sum. The counts are said only to a reader who may see
every marking the seed wrote; to anyone else the sentence ends at the date. A seed run that added nothing records no load (spec 09,
§1.2). Its run's report says "Loaded by the demo seed, not by a pipeline.", and it is shown only to the people of the unit that
seeded it.

### 3.1 Domain model

![Load data › Domain model: the live version and the open draft, Make live, the packs it is built on, and its entity types, link types and reference lists](images/developer/03-domain-model.png)

*The screen as built, 24 December 2026.*

Every dataset has one **domain model**: the **POLE core** (people, objects, locations, events, organisations) and the packs over it.
**The model** ("Domain model for ‹dataset›") shows it, with its tags: "Live: version ‹n›" or "No live version yet", and "Draft open:
version ‹n›" or "No draft open". Its packs:

| Pack | Adds |
| --- | --- |
| Bespoke POLE | The core only |
| Financial fraud and AML (FIBO) | Account; registered at, beneficial owner of (with a percentage and nature), controls, holds account |
| Crime case analysis (NIEM) | Incident (name, category: assault, disorder, find or other; item; when); used as, role in — each with a required role; shared a cell with (cell, dates), co-defendant of (case reference), in conflict with (reason, dates), visited (in person or video, dates) |
| Cyber threat analytics (STIX 2.1) | ThreatActor, Campaign, Malware, Vulnerability, Infrastructure; attributed to, targets, indicates, compromises |

A pack only adds types, or widens which types a link may join; it cannot change the core.

**Change it in a draft, then make it live.** Changes need `edit_target_model` (the Data Engineer holds it).

1. Edit the draft: add an entity type or a link type, or change one.
2. **See the impact**: what changes, the pipelines that will need attention, the cases that read this dataset and the composites that
   include it.
3. **Make live** ("Make version ‹n› live"). Loaded data is never rewritten. A pipeline the change affects is **flagged**, and its
   scheduled runs stop until it is deployed again.
4. **Discard draft** throws the draft away.

**The first *Make live*** asks **Who answers for this dataset**: "This is the dataset's first Make live. Name who answers for it:
they become the Authors of the dataset's case." Tick yourself, give a team by its name, or both (as Admin › System allows; never a
service account). Without them it is refused: "Name who answers for this dataset: tick yourself, or give a team." It makes the
dataset's own case, named for it.

**Versions.** **Version history** lists the live version and each previous one. **Open a draft from version ‹n›** starts a draft
from an earlier version: "A draft was opened from version ‹n›. It goes live as version ‹m› when made live." That is how a model goes
back. A composite's model is never made live.

**Proposals and versions.** Analysts propose new **entity types** and **link types** from their cases' sketches (the user guide).
This page lists them: "Analysts proposed these in cases reading ‹dataset›", "‹n› to decide" or "Nothing to decide", each with who
proposed it and the impact if made live. A proposal above your clearance is withheld.

- **An entity type** shows "New type: ‹name›", "Why: “…”" and what it sits under (Person, Object, Location, Event or Organisation).
  You may change that class ("‹name› chose Object. You can change it.").
- **A link type** shows "What it means: “…”" and its ends ("‹A› to ‹B›, one way"). Accepting it also asks **What stands behind its
  links?**: Direct or Probabilistic.
- **Add to the draft model** (or **Add to the draft and go on to Make live**), or **Decline**; each asks **Why? (required)**. The
  proposal then reads "In the draft model", "In the live model" or "Declined" in the case it came from.

**Probable-match rules** set how the dataset's records are compared to say two are probably the same person (the user guide).

**In the file.** **Show YAML** on The model shows the model as YAML. The API is in section 9.1; a model moves between installs in a
release (section 3.8).

### 3.2 Data sources

![A source and its settings: what kind it is, its highest marking, how often it refreshes, and the pipelines that read it](images/developer/04-source.png)

*The screen as built, 24 December 2026.*

A source answers three things before anything else can happen:

1. **Where the data is**: a file in the ingest folder, a file from your computer (uploaded into the folder for you), or a connection
   (below).
2. **Its handling marking**: the classification and handling code everything from it will carry. A classification left blank is
   recorded as the scheme's lowest level, and the page says so.
3. **Its legal basis**: the power or consent the data is held under.

**Sources** lists the dataset's sources and the files in its folder that no source reads yet, in one table: each registered source
with its file, columns (a link to its profile), marking and refresh; each unregistered file marked "Not registered yet", with
**Register**. A source's refresh can be paused (**Pause the refresh**) and resumed.

**Connect a source** asks for a **Name**, then **What kind of source is it?**: the connectors the service offers, in groups ("Greyed
formats have no connector built yet."), with **Upload a file** among them. Then **Where is the data?** and **Highest marking it may
hold**, and **Connect and profile it** keeps it as a source and profiles it.

**Register a source** takes five steps (Connection, File, What to read, Governance and refresh, Check and register) and reads one of:
a **SQL database** table, an **API** path (where its records are in the answer), **JSON files** (a file pattern and where its records
are), an **S3 bucket** (CSV or Parquet), or **Athena** (a table, whole, or a named query saved in Athena). Each read lands as its
source's own file under the ingest folder's `uploaded/` folder, so a pipeline reads it like any file. The governance step asks for a
marking, a handling code, an originator, an owning unit and a legal basis; each of those labels reads "(required)".

**Cloud storage and other services** lists, read-only, the services your administrator has declared that your datasets can reach,
by name and kind; it shows no address and no key. Keys "are set, replaced and removed by an administrator in Admin › Connections. A
key is never shown back." Every use of one is audited without it. The page has no form.

**A source and its settings**, **Profile of a source** and **Markings and handling codes** each open on the dataset's first source:
"Showing ‹name›. To see another source, choose Change source." Nothing on the markings form is saved until you press **Save**.

![The profile of a source: each column's type, gaps, distinct values and what it looks like (an older screen, taken before 15 December 2026 and to be retaken)](images/developer/05-profile.png)

*The screen as built, 24 December 2026.*

**The profile** reads up to 10,000 rows (or the whole source, if smaller) and shows, for each column, its inferred type and how sure
that is, how often it is empty, how many distinct values it has, five sample values, and which known patterns it matches (a phone
number, an IMEI, a date…) and how often. A share is never rounded up to 100% when it is not. **What will hurt later** names the
problems before they reach the graph: mixed date formats, a timezone that cannot be told, an encoding other than UTF-8, rows with
differing column counts, and apparent duplicates. Someone not cleared for the source's marking sees the samples' shape only: letters
as `A`, digits as `#`. A source is mapped only once its profile has run.

**Connections and private hosts.** A connection is named by an administrator in Admin › Connections (*Files*, *SQL database*, *HTTP
API* or *JSON files*, each with its read-only login and the name of its secret, tested there), and its secret is given to the
Conduit alone (`OSPREY_CONNECTION_SECRET_<NAME>`), never written into a pipeline. A connector reaches no private host, this machine
or the cloud's metadata service unless the operator admits that host or network in `osprey.yaml`'s `connectors.private_hosts`
(administration guide, appendix A).

**File connectors.** The list of kinds names every kind of source the service is designed for (communications records,
mobile-device extractions, financial records, vehicle and movement data, generic files, documents and media) and greys those with
no connector yet. Available among them: generic CSV, call records (day-first dates), cell sites (WGS 84 co-ordinates) and seizure
records. A connector is a small profile file in `connectors/`; adding one needs the Conduit restarted.

### 3.3 The dataset map

![The dataset map in Data mappings: the sources on the left, the pipelines in the order they run in the middle, and the domain model on the right](images/developer/01-studio-pipelines.png)

*The screen as built, 24 December 2026.*

**Dataset map** is the dataset on one page: "Sources on the left, the domain model on the right; pipelines join them. Select
anything to see it here." The **Detail** panel says what you chose and offers **Open in the pipeline editor**; a source or a type
nothing maps is counted ("‹n› not mapped"). **The map in tables** gives the same as tables.

### 3.4 The Pipeline editor

![The Pipeline editor: what to add (sources, transformations, the domain model's items) beside the canvas, and How to build a pipeline with its keys](images/developer/02-pipeline-canvas.png)

*The screen as built, 24 December 2026.*

A pipeline takes one or more sources, shapes their rows, and maps each row to the domain model's items and links. In the **Pipeline
editor** you build it on a canvas from the palette **Add to the pipeline**, in four groups: **Sources**, **Transformations**,
**Domain model: items** and **Domain model: links**.

1. **Add a source** from the dataset's sources.
2. **Add transformations** between the source and the targets, if the rows need shaping (section 3.4a).
3. **Add the targets**: an item of the domain model (a Person, a Phone…) or a link between two items.
   - **An item** asks for its **Entity type**, what to **Match on** (the property that identifies it) and, **When a record
     matches**: **Use it, or create**, **Use it only**, or **Create**.
   - **A link** asks for its **From item**, its **To item** and its **Link type for this link**, named by its label ("Held at"),
     never the key the file stores (`HELD_AT`). A link may take its time from a column (**When it occurred**); a link with a time
     can mark text a model may later read.
4. **Map its fields**: **Bind ‹field›** to a **Column**, through an **Adapter** where the value needs one, and a **Part** where the
   adapter gives several (below).
5. **Use the suggested mapping** proposes the whole map from the source's profile and shows it before and after: **Accept** or
   **Not now**.

![The Pipeline editor, mapping a source to entities and links on the canvas (an older screen, taken before 15 December 2026 and to be retaken)](images/developer/06-mapping.png)

*The screen as built, 24 December 2026.*

**Guided** and **Expert** change only how the canvas is laid out. **Fold every box** (and **Unfold every box**) folds the boxes to
their titles. Every change is saved as you make it.

**Transforms are Knowledge Adapters, never expressions.** The service has no expression or scripting language. An adapter is one of
a fixed set, each tested: `msisdn`, `imei`, `imsi`, `email`, `datetime`, `person_name`, `address`, `iban`, `card`,
`coordinate_lon`, `coordinate_lat`, `geometry_ref`, `polygon_ref`, `grid_ref` and `postcode`. Some take more than one column
(co-ordinates two, a grid reference three). A structured result is bound one part at a time, such as `person_name(part=family)`. A
transform that does not exist yet is a new adapter, written with golden test cases, not something typed into a pipeline.

**Handling and provenance** come from the source; an item may **tighten** its handling, never loosen it. What a pipeline loads is
*asserted*: it came from a source, not a model.

**Refused when saving, in words**, with "The pipeline was not saved.":

- a pipeline that writes nothing ("This pipeline writes nothing yet. A pipeline must finish in at least one item or link");
- an item with no choice for **When a record matches**;
- a source not ready to map ("This pipeline's source is not ready to map yet");
- a copy someone else changed since you opened it ("Someone changed this pipeline");
- a cycle, a second domain model, a source that reaches no load, or an extract not fed by a map;
- a link of a type the domain model marks as probabilistic, `SAME_AS` or `NOT_SAME_AS` (resolution writes those, never a pipeline),
  an unknown type, a property the domain model does not have, and a link's model-readable text with no time.

**In the file.** **Open the pipeline's definition** shows what the editor stores, read-only: the recipe, as YAML, which deploying
commits to `recipes/<id>.yaml` in the deployment's recipe repository.

### 3.4a Transformations

Between a source and its targets, a pipeline may shape its rows with **transformations**, each a box with typed settings (no
expressions): **Lookup**, **Join**, **Filter**, **Derive** (concatenate, split, substring, parse a date, arithmetic, a case-by-case
value, normalise), **Union** and **Dedupe**. Each shows a **live sample** over the first ten rows of each source, refused in the same
words a save would be, and the targets map the last transformation's table, profiled. A run records each one's counts.

### 3.4b The expert steps

An expert step is for what the transformations cannot say: a **SQL transform** or a **Fuzzy match**. Both are offered only to a
holder of `write_sql_transforms`, a right no built-in role holds and an administrator gives on its own; to anyone else an expert step
already in a pipeline is read-only, and a change to it is refused ("…which needs the right to write SQL transforms
(write_sql_transforms), granted by an administrator. The pipeline's other steps can be edited without it."). Its box says "An expert
step: it needs the right to write SQL transforms, and every run report and Test disclose it."

- **SQL transform** asks for a **Step name**, the **Tables it reads**, one **SELECT** (at most 20,000 characters) and **What it
  does, in plain words**; **Check SQL** checks it. It runs in a private, locked DuckDB with no file, network or temporary folder:
  one thread, 512 MB of memory for DuckDB inside a process capped at 1,024 MB plus eight times its inputs, 30 seconds, and at most two
  at once. It returns at most 1,000,000 rows or 256 MB. What the sandbox refuses is said in words: a SELECT that "reads a file or the
  network, which is disabled by configuration", that "cannot be read as SQL", that "names a table or function that does not exist in
  the sandbox", or more than one statement.
- **Fuzzy match** compares a **Left table** with a **Right table**, each comparison by *Name similarity (Jaro-Winkler)*, *Spelling
  distance (Levenshtein)* or *Exactly the same*, within a **Blocking key** (exact, soundex or year), above a **Threshold** (0.85
  unless you choose; part of the pipeline's version), with a **Column to bring across**. It is always the last transformation, and
  more than a million pairs without a blocking key is refused. It writes an **inferred** `SAME_AS` between two items of the map,
  never a merge: a person confirms it.

**Disclosed everywhere.** A test lists **Expert steps in this test**, each run's report **Expert steps in this run**, and Runs
**Expert steps in this pipeline**, each by its name, what it reads and its plain words.

### 3.5 Test before loading

![Test before loading: choose a pipeline and Test it; the test reads the source and runs the pipeline without changing the dataset](images/developer/08-verify.png)

*The screen as built, 24 December 2026.*

"A test reads the source and runs the pipeline without changing the dataset. Nothing loads until the test passes and you confirm."
**Test it** shows, for every type, how many items and links the pipeline **would create** and how many it **would reference**
(existing ones, looked up within the dataset as you), the **Rejected rows, by cause**, and **The graph this sample would make**.
Nothing is written.

- **Rejections** are grouped by cause, naming the adapter and field, never the value. A value the domain model refuses (a date of
  birth that is not a date) rejects its row; nothing is silently changed.
- **Each source's own file.** A test reads the file a run will read, each source's in turn, not only the file chosen at Connect, and
  records each with a hash of its contents, which the run is held to (section 3.7).
- **Alerts this sample would raise.** The test judges the sample with the pipeline's load rules (section 3.6), each rule as its
  author, as the load would, and lists for each alert the rule, its severity, the item it names and what a hit would do: load with an
  alert, or hold the rows. Nothing is raised, held or written. It judges only the rows you may read in full, and names only items the
  sample shows you. **Checks a dry run cannot judge** says which rules wait for the load, and why: one that reads money movements or
  counts events (a test makes neither), and one that reads links already in the graph.

A pipeline is deployed only after it has passed a test since its last edit: "This draft hasn't passed Test since its last edit — run
Test again before deploying."

### 3.6 Load rules

![Load rules: rows that do not fit, the same thing in two records, a row that disappears, the most rows a run may change, and the rules that judge a pipeline's loads](images/developer/13-checks-on-load.png)

*The screen as built, 24 December 2026.*

**Load rules** decide what happens as data loads, for the whole dataset and for each pipeline.

**For the dataset:**

- **Rows that don't fit**: refuse them, or hold them for review.
- **Same thing in two records**: how close two records must be to be the same thing (Strict, Balanced or Broad).
- **A row that disappears from the source**: keep it and mark it, or withdraw it.
- **Most rows a run may change**: a number (1 to 10,000,000), or no limit.

**For a pipeline** (chosen first): which rules judge its loads, and what a hit does here. The list holds the case's rules and the
whole deployment's that judge data as it loads, each with its sentence or typology in words, its severity and when it runs.

- **Apply** attaches a rule to this pipeline. Until anyone chooses, every rule of the case judges the pipeline's loads; once you save,
  only the rules you attached do.
- **A hit here**: the load **loads with an alert**, or **holds the rows for review** (they wait under Held rows, section 6.1).
  Holding is offered only for a rule that runs before the load commits.
- A rule for the **Whole deployment · applies to every pipeline**: it cannot be left off, though you may make its hits hold here. A
  rule an analyst keeps for themselves is their own watch, not a load rule, and is not listed. A rule waiting for a second person's
  approval is listed, and runs once approved.

**Save the load rules** records your choice, with your name; it is read at every run, scheduled or not, and when held rows are
released. You attach rules here; you do not write them: analysts write rules in Rules and alerts, as sentences or from templates.

### 3.7 Deploying and running a pipeline

![Runs: every load into the dataset, newest first, with what it added, changed and removed, who or what started it, and its result](images/developer/07-load.png)

*The screen as built, 24 December 2026.*

1. **Test and deploy.** In the Pipeline editor, **Test**, then **Deploy as v‹n›**: "Deploy commits this version and neither runs nor
   schedules it". **Deploy and run now** does both. A deploy is refused if a step cannot run here: an extract library this
   deployment does not have, an unknown geocoder, or a handling override with no reason.
2. **Run it.** Load data › Runs and schedules › **Run now and schedules** opens on a pipeline, chosen in its **Pipeline** select. For a
   deployed pipeline, **Test, then load** tests it and then loads it: "Tested, then loaded.", or "The Test did not pass, so nothing
   was loaded." **Run now** loads without testing again. Its **schedule** is below (section 6.3).
3. **Change it.** A deployed version is never edited in place: **Reopen for editing** makes a new draft version. If the domain model
   changes under a deployed pipeline, the pipeline is **flagged** and its scheduled runs stop until it is deployed again.

**A run loads exactly the file Test checked.** "Runs on the file Test checked. If that file has changed since, or the source is
another file, Run says so and loads nothing: run Test again first." ("reports.csv has changed since Test checked it.") To load another
file, choose it as the source and test it. A pipeline no test has recorded a file for (one deployed before this check, or by a demo
seed) runs on its recorded file. Scheduled and watched runs read each new export by design and are not held to it.

**What a run does.** Every row is staged in the object store first, then the graph is written, then events go to the analytics
database and places to the map. The load is **idempotent** (the same data again adds nothing new) and every element it writes
carries its load's id, so a load can be undone as a whole (section 6.4). A run is refused if the source is marked above your
clearance.

**Runs** lists every load into the dataset, newest first ("Run, Pipeline, When, Added, Changed, Removed, Started by, Result"), with a
**By day** view. **One run, and undoing it** opens on the latest run: its counts, who started it, the load it wrote, **Rows this run
held**, and **How to undo this run** (section 6.4); **Choose another run** picks another.

**Known limits.** A pipeline without **Dedupe**, run again on the same rows, adds their events to the analytics database a second
time (the graph is unaffected). Items are written one at a time (links in batches), so a large source takes a while.

### 3.8 Releases: moving a dataset's definitions

A **release** moves a dataset's definitions (its domain model, pipelines and reference lists; never data, credentials, membership or
owners) between installs, as files.

- **Publish and export**: "Export writes a release as files, to move it to another environment." **Export it** needs Edit domain
  model and Publish pipelines. **Import a release from another environment** brings one in: "Everything imported is a draft." It
  needs Edit domain model and Edit pipelines.
- **Releases** lists the releases exported from or brought into this dataset, newest first: each one's name, when it was made, its
  domain model and pipelines, and where it came from.
- **Promote to live**: "A release moves between installs as a file: export it on this install, then, on the live install, Promote to
  live shows what would change and brings it in." It shows **What would change on live:** before it does anything.

**In the file.** The same from the command line (the administration guide, section 8):
`ospreyflow release export <dataset> --name <name> --release-version <version> --out <folder>`, and
`ospreyflow release import <folder> --dataset <id> --dry-run` to see what it would change, then without `--dry-run`
(`--replace-own-draft <version>` replaces a draft of your own). A release's pipelines are recipes, one YAML file each.

### 3.9 Data submissions and the provenance report

Analysts' cases send data back to the dataset as **submitted data**: items they drew, verified by a second analyst (section 1.1).

- **Review submitted data**: "Verified data from the unit's cases, waiting to be merged into this dataset." Choose items, **Dry run
  the chosen items**, then **Merge ‹n› into the dataset** (at most 500 at a time), or reject them, saying **Why it can't be merged**
  ("Give a reason: the analysts see it"). "You can't merge anything you added or verified." It needs `merge_submitted`, which the Data
  Engineer holds.
- **Promotions from cases** lists promotions sent before submitted data began: **Approve and commit**, or **Reject with a reason**
  (Review promotions).
- **Drawn merges** merges a case's drawn layer into a dataset, by an Author of another dataset who may merge datasets (section 7.8).

**Provenance report**: "Where a dataset's items came from, what changed them, and who. For data engineers and administrators." For
the last 30 days, the last 7 or since the dataset was made: **Where the items come from**, **What changed through submitted data**
and **Pipeline runs**, with **One item** to look one up, and **Download the report (CSV)**.

**Markings and legal basis, dates and types** carry through all of this as set on the source (section 3.2) and in the domain model
(section 7).

## 4. Files

Images, videos and text files for a case's **documents** are not added in Load data: an analyst adds them on the case's
**Documents** page, with **Add a file**, each becoming a Document that can be read and extracted from (PNG, JPEG, GIF, WebP, TIFF,
HEIC, MP4, MOV, WebM and plain text). It takes a marking and a legal basis for the files. PDF and Word documents are not read yet.
**Adding files needs `extract_files`** with Editor on the case, which the Data Engineer role does not hold: an analyst adds them,
or an administrator grants the right.

The files a **pipeline** reads are the ingest folder's (section 5). A file from your computer is put there through Load data ›
Data sources › **Connect a source**, **Upload a file**.

## 5. The ingest folder

The source files a pipeline reads live in the deployment's **ingest folder** (`components.storage.ingest`). The service only ever
**reads** it, except for its `uploaded/` folder, where files uploaded through Load data land, under the dataset's own folder
(`uploaded/<dataset>`). Load data lists files directly in the folder, in `uploaded/`, and in each of the dataset's folders, never
anything outside the folder, in deeper folders, or hidden.

An upload is refused, in words, if its name has a folder in it, starts with a dot or is over 200 characters; if it is empty, or
over the size limit (512 MiB by default, `OSPREY_INGEST_MAX_UPLOAD_BYTES`); if its kind is not one the service takes; or if a file
of that name is already there: **nothing is ever overwritten**.

## 6. After the load

### 6.1 Held rows

![Held rows (an older screen, taken before 15 December 2026 and to be retaken)](images/developer/11-held-rows.png)

*The screen as built, 24 December 2026.*

A row a load rule could not judge, or one a rule says to hold (section 3.6, *Load rules*), is **held**: it reaches no store until
someone decides it. **Held rows** is in Load data › Runs and schedules, reached from a run that held rows (**Review its held
rows**); the run's own page lists **Rows this run held**. The page shows why each row was held.

- **Release and load** writes the rows under a new load: "They are loaded now into this dataset, as they would have been; the load
  rules judge them again." It needs `decide_held_rows` and `run_pipelines`: "Only someone who may decide held rows and load data can
  release held rows."
- **Reject** needs a written reason ("Reason (required to reject)").
- Listing held rows needs `read_held_rows`; deciding them, `decide_held_rows`. The Data Engineer holds both; an Analyst holds
  neither. Each is asked with the dataset's own gate, not a level on a case.

A rule that holds rows is shown as having fired to those who work in Load data, and in the rule audit (R192). A rule an analyst
keeps just for themselves is never named: no held row names it, and the audit gives no entry of it to anyone but its owner (the
owner's R208).

**Row numbers.** The pages count rows from 1: the row under the header is row 1, in held rows, a test's rejected rows and a
source's `row N`. The API and what is stored count from 0: a `row N` locator, a rejection's or held row's `row_index`, and an
alert's `fired_on` `row`. A tool of your own that shows one of these to a person adds one. Sample rows
(`…/map/sample-rows/{row_index}`) are indexed from 0 too.

### 6.2 Data feeds

![Data feeds: the pipelines that load into this case's dataset, how each runs, when it last ran and what it added or changed](images/developer/10-data-feeds.png)

*The screen as built, 24 December 2026.*

**Data feeds** (Reports › Data feeds, for a holder of `read_data_feeds` with Viewer on the case) lists the pipelines that load into a
case, how they run (by hand or on a schedule), and when each last ran. A run's counts are shown only to someone cleared for its
source.

### 6.3 Schedules and watched folders

A deployed pipeline can run on a **schedule**, set in Load data › Runs and schedules › **Run now and schedules**: "Every hour",
"Every day", "Every weekday", "Every week", or "Advanced (cron expression)", in a **Time zone** (Europe/London by default), never
more often than every 15 minutes, since each run is a whole load. The page shows the **Next five runs**; **Pause schedule** stops it
until you resume it. "Not scheduled — run by hand" is the default.

It can also **run when a file arrives** in its dataset's own folder, matching a filename pattern such as `*.csv`: each file is taken
once, a minute after it stops changing, one at a time.

Either way it runs **as the person who last set it**, with every check their own run would get. A run that is refused (they can no
longer sign in, have lost the right, are no longer an Editor, or are cleared below the source) tells them on their alerts; **three
refusals in a row pause it**. Admin › Operations lists every one, and Load data › Runs and schedules › Runs every one of the
dataset's. **External orchestration and quota**, linked from the same page, is for runs started by a scheduler of your own.

**Where people sign in with Entra ID** (a deployment on a shared platform), a schedule or watched folder runs as the person who set
it only while they have used the service within the last 24 hours. Otherwise each slot is refused, in those words, and runs at its
next slot after they sign in; such a refusal never counts toward the three that pause a schedule (administration guide, §6a.7).

### 6.4 Undoing a load

Every element a load writes carries its load's id, and undoing a load hides all of them from every read without deleting anything.

1. Open Load data › Runs and schedules › **One run, and undoing it** (it opens on the latest run; **Choose another run** picks
   another). **How to undo this run** says what it will do: "This takes the run's ‹items› and ‹links› out of the dataset. Cases that
   use them will show them as removed. The run stays in this list as Undone, and the analysts' submitted data shows it as reverted.
   It can't itself be undone: load again instead."
2. Say **Why are you undoing it?** ("Recorded in the audit and shown to the analysts."), in 500 characters or fewer.
3. Press **Undo this run**. "The run was undone: what it loaded was taken out of the dataset, its held rows were discarded, and
   every open case was told."

It needs `revert_loads`: "Only a person with the Revert loads right can undo a run." A judgement or a dossier that rests on an
item the undo takes back is kept, and marked: "Flagged for review: An item this rests on has been withdrawn." (ADR-046
Amendment 1). The operator's command does the same from the deployment's host, with the Conduit stopped:
`python -m scripts.seed_internal <pack> --revert-load <load id> --reverted-by <your username> --stop-api`.

## 7. The domain model

### 7.1 Types

The ontology (`packages/ontology/default.yaml`) defines the entity types — **Person, Endpoint,
Device, Location, Organisation, Event, Document, Vehicle, Asset** — and the link types:
communicated with, uses, present at, mentioned in, verified by, holds, depicts, associate of, family
of, member of, transacted, paired with. A deployment may add types; it cannot add POLE classes. An
Endpoint's value is always held normalised, with its kind beside it.

The graph holds **one summarised link per pair per type**, with its first and last time, how often
it occurred and its weight; the individual events are in the analytics database.

### 7.2 What every record carries

| Part | What it holds |
| --- | --- |
| **Provenance** | Asserted, inferred or unresolved; its sources (withheld from a reader whose case does not read all of the element's datasets, section 7.5); what extracted it and how sure; when first seen, last confirmed, and by whom |
| **Handling** | Classification, handling code, action code, sanitisation code, originator, owning unit, review date, legal basis |
| **Datasets** | Which datasets it belongs to; a later load adds, never removes |
| **Audit** | The load, recipe and recipe version that wrote it; its revision; whether it was reverted |

**Handling never goes down.** Writing an element again never lowers its marking. A clearance the
deployment does not recognise sees nothing.

### 7.3 Inferred and confirmed

Anything a model produces is **inferred** until a person confirms it; confirming records who and
when. Nothing is promoted automatically, and no confidence score does it on anyone's behalf.

### 7.4 Resolution: never merged

Loads write each source's own records, and **nothing is ever merged in storage**. Resolution links
records it thinks are one with a scored `SAME_AS`, and the Conduit shows each linked group as one at
the moment it is read, at the case's chosen strictness: Strict (0.99), Balanced (0.95) or Broad
(0.80). An analyst can link two records by hand, or keep two apart — which is always honoured. A
recipe may not write either.

### 7.5 Sources withheld for a scoped reader

An element can belong to more than one dataset, and a case reads only the datasets it names. A reader
may see an element through any one of its datasets, but its **sources** (the files and rows it came
from) name no dataset. So the sources are sent to a reader only when every dataset the element belongs
to is one the reader's case reads. Otherwise the reader gets the node or link with its sources
emptied and a flag set: what it came from is held back, not the fact that it exists.

**Where it is applied.** In the Vault, where an element is read for a principal, so that nothing stored
or forwarded carries the sources past it:

- The graph adapter's element mapping, `node_from_element_map` and `edge_from_element_map` in
  `packages/adapters/graph_arcadedb/serialization.py`, which every read path goes through, given the
  reading principal.
- The working set's projection, `_project` and `project_delta` in
  `services/api/working_set/service.py`, which serve the replay, the live stream and a restore.
- A principal whose `datasets` is `None` is the Conduit's own unlimited work, and reads every dataset
  (`services/api/dataset_scope.py`). Nothing a request handler is given is that principal.

**The shape.** `Provenance.sources_withheld` (`packages/schemas/domain.py`) is `False` by default. When
it is `True`, `sources` is empty; when it is `False`, `sources` is never empty. The generated
TypeScript types follow. The predicate is one function, `sources_within_case`, in
`packages/ontology/handling.py`: every dataset of the element is in the principal's `datasets`; an
element that names no dataset, read by a scoped principal, is withheld. `withhold_sources` applies it
and returns a copy; it changes nothing stored.

**The rule for a writer that reads and writes back.** A writer that reads an element and writes its
provenance back (a link change, a picture, an extraction's replacement, a resolution, a pipeline run's mention, confirming an alert's cited links, and the others listed below) would rebuild the element from a withheld, empty list. That would
silently drop the stored sources, or be refused by the write guard below. So **a read whose result is
written back runs inside `ontology.handling.sources_in_full()`**:

```python
from ontology.handling import sources_in_full

with sources_in_full():
    found = await graph.get_edges([edge_id], principal)
# change what you mean to change in found[0], then write it back
```

The read is still made with the request's principal, so the access filter is applied in the adapter as
before; only the sources are left in. The scope is a context variable, so it holds for the calling task
alone, and the adapter and its test double honour it. The writers that do this today are `services/api/alert_queue.py`, `services/api/case_gazetteers.py`,
`services/api/drawn_merge.py`, `services/api/entity_pictures.py`, `services/api/grading.py`,
`services/api/link_changes.py`, `services/api/pipeline_run.py`, `services/extract/writer.py`,
`services/resolve/trigger.py` and, outside the Conduit, `scripts/build_local_basemap.py` (a gazetteer's load). The
working set's own writes are covered the same way.
Never wrap a read whose result goes to the Glass.

**What such a writer sends back.** Whatever a writer returns or streams to the Glass (a delta's
`to_sent()`, a route's response) passes through `withhold_sources` for the reader first. A writer
that read in full has the sources in its hands, and a response built from them would send the sources
the reader may not have. `services/api/link_changes.py` does this for the edge it returns, and
`services/api/working_set/models.py` for the deltas it sends.

**A withheld provenance is never written.** The write guard, `_refuse_withheld` in
`packages/adapters/graph_arcadedb/serialization.py`, raises if a `NodeWrite` or `EdgeWrite` carries a
`Provenance` with `sources_withheld` set, since writing it would replace the stored sources with none.
A refusal there means a read that was written back was not inside `sources_in_full()`.

**For a new writer.** Ask two questions. Does it read an element and write its provenance back? Then
wrap the read. Does it send the element, or anything built from it, to a reader? Then pass it through
`withhold_sources` first. The build's tests hold every writer to this: each reads as a scoped
principal, changes an element in two datasets, and checks that every stored source is kept and that
what is sent back carries none.

### 7.6 Connection strength: weights, influencers and rarity

A link's **connection strength** is its stored weight with the influencers that apply to it, worked
out when it is read. **Shared-attribute rarity** is a separate measure beside it. Both are computed in
the graph adapter, as the reader, and neither is ever stored (ADR-139; spec 01 §6.1a).

**The stored weight** (weights version 3, `packages/ontology/weights/default.yaml`):

```
weight = normalise( α·log1p(occurrences)/log1p(heavy(type)) + β·recency(last seen) )
normalise(x) = 1 / (1 + e^(−(x − midpoint)/scale)),   recency(t) = 0.5^(age/90 days)
```

with α = 0.5, β = 0.2, `scale` = α/3 and `midpoint` = β + α/3, or a structural type's fixed weight.
It comes from the link alone (ADR-123): no other link's count reaches it.

**Influencers** (`packages/schemas/strength.py`, `StrengthInfluencer`):

| Field | Meaning |
| --- | --- |
| `id`, `label` | Its key (lower case, `-` and `_`) and what the legend says |
| `trigger` | `{entity_type, property, values}` (`kind: record`, the default): a record of that type whose property holds one of the values, at one end of the link or linked to both ends. `{kind: dataset, datasets}`: every link that belongs to one of those datasets, applied only where the reader may read it (ADR-139 Amendment 2). Omitted: a **direct-links** influencer, applying to its link types always |
| `link_types` | The link types it changes. `SHARED_VALUE` (reserved; no ontology declares it) is a pair linked through a shared value, the client's `dup_*` rows; it takes an `add` triggered by a dataset or by nothing |
| `change`, `size` | `add` (a boost to the pre-logistic score, above 0 and at most 2), `multiply` (0.1 to 5), `floor` (a strength, above 0 and at most 1) or `exclude` (size 0: no stronger than the stored weight) |
| `enabled` | `false` in a later layer switches off the influencer of the same id beneath it |
| `note` | Shown beside it, such as "set from the 2026 calibration" |

Applied to a link of stored weight `w` (`ontology/influencers.py`, `connection_strength`):

```
raw      = midpoint + scale · ln(w / (1 − w))       # the logistic's inverse
strength = normalise( (raw + Σ add) · Π multiply )
strength = max(strength, every floor)
strength = min(strength, w)   if any exclude
```

With nothing applying, the strength is `w`. Each step rises with `w`, so adding occurrences never
lowers a strength, whatever influencers apply (the developer repository's
`tests/ontology/test_influencers.py` proves it over a grid of every combination).

**Resolution order:** a case override, then the installation set, then the weights file. Influencers
are matched by `id`; a later layer's replaces an earlier one's, and a case may switch any off by id.
The installation set is maker–checker (the right `manage_strength_influencers`; a second holder
approves, never the proposer; every version kept in `strength_influencer_versions`). A case override
is its Author's (`case_strength_influencers`, every version kept). Both are audited.

**Read time, under access.** `GraphPort.connection_strengths(edge_ids, principal, influencers=…)`
reads the links as `get_edges` does (the link and both ends visible), then, for each triggered
influencer, finds the evidencing records with the access step on every vertex and every link it
steps over. A record the reader may not see, or one reached only over a link they may not see, is not
found, so it changes nothing: the strength is the strength in a world without it. The conformance
suite's `test_unauthorised_connection_strength_matches_a_world_without_the_hidden_evidence` holds
every adapter to it.

**The rarity query.** `GraphPort.shared_attribute_rarity(node_ids, principal, scope=…, measure=…)`,
for two visible entities of one type. An attribute (a **shared value**) is a visible node (of no type in
the file's `rarity.exclude_types`) linked to each of the two by a visible link. Two measures, chosen by
the weights file's `rarity.measure` or an installation version (ADR-139 Amendment 2):

```
share (the client's, the default):
  rarity(a)    = 1 − C(k(a), 2) / Σ_b C(k(b), 2)      # b: every visible value of a's type in scope
  rarity(u, v) = max over shared values a of rarity(a)
idf:
  rarity(u, v) = Σ over shared attributes a of ln( N_visible / df_visible(a) )
```

`k(a)` and `df_visible(a)` both count the visible entities of the pair's type linked to `a` by a
visible link; `N_visible` counts the visible entities of the pair's type in scope. Under `share`, the
sum over the kind is read too: every visible value of the kind with its visible holders, counted first
and held to the cap (`render_kind_holders`), so a hidden holder is in no `k` and no sum
(`test_unauthorised_share_rarity_matches_a_world_without_the_hidden_holders`). **Per dataset** (the default) it is
worked out in each dataset the two and the attribute all belong to, the highest kept and named; **across
the case**, over every dataset the reader may read. In ArcadeDB it is three reads: the entities and
their attribute ids, each attribute's visible neighbours with their types and datasets, and the
visible count per type and dataset (and, under `share`, the kind's values and holders). More pairs to
score, or holders to read, than the cap (2,000,000) is refused as `limit_exceeded`, never scored in
part. The Glass is sent the score and the visible shared attributes, never `N`, `df`, `k` or a sum.

**Two compositions** (ADR-139 Amendment 2). The weights file's `composition:` (`standard`), an
installation version's `composition`, or a case override's `composition` (resolved case, installation,
file: `ontology/influencers.py`'s `resolve_settings`) chooses how strength is made:

```
standard:       strength = the influencers applied to the stored weight (above)
client_parity:  raw_sum  = rarity term + Σ add   (no count, no recency; no multiply, floor or exclude)
                strength = 1 / (1 + e^(−(raw_sum − 1) / 0.1))      # parity_drawn, order preserving
  a stored link's rarity term   = 1 − 1/n   (n: the visible links of its type in the dataset)
  a shared-value pair's term    = the share rarity of the value linking them
```

`connection_strengths(…, composition="client_parity")` returns each link's `rarity_term`, `raw_sum`
and the `dataset` it was worked out in (the highest-scoring of those it belongs to and the reader may
read); `shared_attribute_rarity(…, influencers=…, composition="client_parity")` returns each pair's
`parity_raw`, `parity_strength` and `parity_applied`. Rarity plus adds (`client_parity`) always reads the `share` measure.
The routes pass the case's resolved composition and measure; the legend carries them
(`composition`, `composition_layer`, `rarity_measure`) and names a dataset trigger only by the
datasets the reader may read.

**Shipping influencers in the weights file.** The developer defaults sit beside the weight versions,
under `influencers:`; they are not a weight version and change no stored weight:

```yaml
influencers:
  - id: direct
    label: Direct link
    link_types: [COMMUNICATED_WITH, TRANSACTED, VISITED, SHARED_CELL_WITH]
    change: add
    size: 0.1348
        note: set from the 2026 calibration
rarity:
  exclude_types: [Alert]
  measure: share          # or idf
composition: standard     # or client_parity
```

A shipped boost's size is calibrated, not tuned: how far doubling an ordinary link's count (from the
default rule's heavy count, 10, to 20) moves its pre-logistic score, α·(ln 21 − ln 11)/ln 11 = 0.1348.
`test_influencers.py` holds the shipped sizes to it, and the loader refuses a malformed influencer by
its position and id.

### 7.7 The client's code and the service's equivalent

The client supplied the R function their pipeline uses (ADR-139 Amendment 2). It is called once per
dataset's link table; `the_col` holds the shared value itself. Line by line, with what the service does
in its place:

| The client's R | What it does | The service's equivalent |
| --- | --- | --- |
| `shared_values_table_1 <- edges_dt[, .(shared_values=get(the_col))][, .N, by = shared_values]` | `N`: how many rows of the table carry each value | A value is an attribute node; the `dup_*` rows through it are its pairs of visible holders, `C(k, 2)` (`pair_links`), `k` counted by the adapter under access |
| `shared_values_table_1[, edge_strength_1 := (1 - (N / sum(N)))]` | `1 − N/ΣN`, `ΣN` being every row of the table | `share_rarity(C(k,2), Σ_b C(k_b,2))`, the sum over the visible values of the same kind in the dataset (`ShareTotals`) |
| `setnames(…)` | Renames the columns back | — (no arithmetic) |
| `edges_dt <- merge(edges_dt, shared_values_table_1, by = the_col, all.x = T)` | Each row takes its value's term | A shared-value pair takes the term of the value linking it (the highest, if several: Amendment 3); a stored link takes `1 − 1/n`, itself a value held by its two ends among the `n` visible links of its type |
| `edges_dt[, edge_strength := edge_strength_1 + abs_add]` | `abs_add` on every row of the table | A **dataset-triggered** influencer, `add` of `abs_add`, on the dataset's link types and `SHARED_VALUE` |
| `edges_dt[, edge_strength_1 := NULL]` | Drops the column | — |
| `edges_dt[!(type %like% "dup_"), edge_strength := edge_strength + non_dup_add]` | `non_dup_add` on every row not of a `dup_*` type | The **direct-links** influencer (no trigger), `add` of `non_dup_add`, on the stored link types; never on `SHARED_VALUE` |

`raw_sum` is the client's `edge_strength`; the Glass draws `parity_drawn(raw_sum)` and the Inspector
shows `raw_sum` to four places.

**A worked example** (synthetic; the developer repository's `tests/ontology/client_r_function.py`). Three tables, each called with
its own `abs_add` and a `non_dup_add` of 0.2:

| Dataset | Rows | `abs_add` | The client's figures | The service's figures |
| --- | --- | --- | --- | --- |
| phones | `dup_phone`: P1–P2 (ph1); P3–P4, P3–P5, P4–P5 (ph2); P1–P6 (ph3); P2–P6 (ph4) | 0.05 | ΣN = 6; ph1, ph3, ph4: 1 − 1/6 + 0.05 = **0.8833**; ph2: 1 − 3/6 + 0.05 = **0.5500** | holders 2, 3, 2, 2: Σ C(k,2) = 1 + 3 + 1 + 1 = 6; the same two figures, as `parity_raw` |
| calls | `call`: X1–X2, X2–X3, X3–X4, X4–X5, each its own value | 0.1 | ΣN = 4; 1 − 1/4 + 0.1 + 0.2 = **1.0500** | four visible `COMMUNICATED_WITH` links: 1 − 1/4, plus the dataset and direct adds: **1.0500** as `raw_sum` |
| transfers | `money`: T1–T2, T2–T3 | 0.15 | ΣN = 2; 1 − 1/2 + 0.15 + 0.2 = **0.8500** | two visible `TRANSACTED` links: **0.8500** |

The golden parity test (`test_client_parity_scores_equal_a_transcription_of_the_clients_r_function`,
in the `GraphPort` conformance suite) runs that table through a line-by-line transcription of the R
function, loads the same data into the store, reads it back under `client_parity`, and asserts every
row's score is identical; planting a slip (counting holders instead of pairs, or leaving the dataset's
add off the shared values) turns it red.

**How a direct row's term arises in their code, and where the mapping stops.** The R function adds
`edge_strength_1` to every row, a direct row included: its `the_col` holds that row's own value, so its
term is `1 − N(v)/ΣN`, with `ΣN` every row of the table of every type. The service reads a stored link as
a value of its own among the links of its type in the dataset. The two agree exactly when one call of
the function holds **one kind**: `dup_*` rows through values of one kind, or direct rows of one type,
each carrying its own value. They do **not** agree when one call mixes kinds (`dup_*` and direct rows
together, two shared-value kinds, or two direct types: the client's `ΣN` then counts every row,
the service's one kind; `test_a_table_mixing_kinds_is_the_shape_that_does_not_map_exactly` shows it as
a figure), nor when several direct rows carry one value (the service stores one link per pair and type).
Both are open questions for the client (ADR-139 Amendment 3).

### 7.8 A case's analyst layer, drawn datasets and promotion

**Each case has its own analyst layer**, made with the case, read together with its dataset and never
written into it. These go into the layer: an entity marked by hand, a `SAME_AS` or `NOT_SAME_AS` made by
hand, a drawing board's items and links, and an alert resting on any of them. Accepted model proposals,
accepted extractions and loads go into the dataset, as before. No other case reads a layer, and none
can infer it from a degree, a path length or a count.

**A drawn dataset** is made by a drawing begun with no case (`POST /v1/drawings`, or
`POST /v1/datasets/drawn`): the dataset, its case, its board and a live model at version 1.
No pipeline loads into it and no rule runs on it.

**Link types proposed by analysts.** An analyst who finds no link type that fits proposes one in the
case; it is usable there at once, marked proposed. A holder of `accept_types` who may work on the
dataset decides it in Domain model › Proposals and versions: **accept** writes it into the draft domain model (never by its proposer),
and it goes live with the next *Make live*; **decline** ends it, with a reason. The top bar's **Needs you** lists them, and Load data's own page says how many wait (user guide,
section 3).

**Promotion.** A board's **Promote…** sheet is gone (FC8; the owner's R94 and R127 Q3): each item drawn
on a board is submitted data, checked by another person and merged from Load data. A promotion already
in flight when submitted data began is still one load, all or nothing, into the dataset the case reads,
each item checked against the dataset's highest marking and its live model, its grading and, for a
link, both its ends going too. Each promoted item stays marked as drawn. Under the dataset's promotion policy (Admin →
Datasets) the load is committed at once (*Author promotes*) or waits (*Second person reviews*), and
nothing of it is in the dataset until it is approved.

**Analyst promotions**, in Data submissions › **Promotions from cases**, lists every promotion into the dataset: its load,
what it adds, who sent it, the case and its status. It needs `review_promotions` ("You need Review
promotions to see the analyst promotions into this dataset…"). **Review** opens one: one of the
dataset's Authors holding `review_promotions`, never its sender, chooses **Approve and commit** or
**Reject with a reason** (the reason is shown on the analyst's board); a reviewer who cannot see every
item is told "Some of its items are not shown to you, so you may not approve it." A committed
promotion is reverted by the operator command it shows, with the Conduit stopped:
`python -m scripts.revert_promotion <load id> --reverted-by <your username>` (`--dry-run` first). There
is no revert on screen.

**A removed case's layer.** **Removed cases' layers**, also in Data submissions and shown to the dataset's
Authors, lists each removed case that read the dataset. **Merge into the dataset** opens a sheet that
lets you read that one layer for that one merge (recorded in the audit, and ended when the merge is
sent or cancelled); the merge is a promotion like any other, under the same policy. **Delete…** shows
what it would do, then "Its items are withdrawn and kept in the audit." Both need `work_graph` and the dataset's Author level, so a
Reports Viewer does neither. A composite case's layer is never merged, only deleted. Nothing deletes a
layer on its own. Admin → Datasets' screen offers both as a dry run, and after the delete's dry run
an administrator holding `manage_datasets` may delete the layer there too (section 9.1); the merge is done only here.

**Merging a drawn dataset into another.** In Data submissions › **Drawn merges**, *Merge into a dataset…* is offered for a drawn dataset
to someone who may merge it: an Author of the target dataset holding `merge_datasets`, who reads the drawing
through its own case (its Author shares the case with them). It is merged only into a dataset of the
drawing's unit. It takes four steps.
**1. Map the models**: each drawn type onto a type of the target's live model, or left out, saying why, and a
retyped type's properties each placed in one of its new type's, or not carried. **2. Match**: the *Looks like a
loaded item* pairs, read within the target alone, each chosen one written as a proposed match (inferred and scored)
that a person confirms later; nothing is merged in storage. **3. Dry run**: what would be added and matched, with
nothing written. **4. Merge**, or **4. Send for review** where the target's policy asks for a second person: one
load into the target, all or nothing, under its highest marking, listed with its promotions and reverted as a
promotion is. Afterwards the drawing's own case reads the target, and the drawn dataset read-only; each of its
boards becomes a view, and what did not become data is shown on the view as annotations, each reader seeing only
what their own handling allows.

A waiting promotion grows overdue after the days
set in Admin → Operations (administration guide, section 9.11).

## 8. Reference and screening lists

Load data › **Lists** holds both kinds of list a dataset's pipelines and rules read.

**Reference lists** ("The lists this dataset's pipelines look values up in.") are the dataset's own. **Add a reference list** asks
for a **Name** and a **Key column (the column that identifies a row)**; a list is added without making the domain model live, and
**Give ‹list› its rows** takes them from one of the dataset's own files in the ingest folder. A list's rows change only from a file:
there is no adding one value by hand. Giving it rows that differ from the version kept makes a new version; the same rows make none.
Adding a list needs `edit_target_model`; giving it rows, `add_ingest_files` ("Giving a list its rows needs the right to add ingest
files, which you do not hold.").

**Screening lists** (sanctions, PEP and adverse-media lists) are kept beside the graph, not in it, deployment-wide: "Each list is
imported once for the deployment. This dataset's rules and lookups read only the lists it subscribes to."

- **Add a screening list**, then **Import a list** (or **Add and import**), through a template for its publisher's format; each
  import that changes its rows is a new version.
- **Refresh now**, or a **Schedule** ("every day" or "every week", **At (UK time)**), or "Refresh by hand only". Importing,
  refreshing and scheduling need `load_screening_lists`.
- Each dataset **subscribes** to the lists its rules read (**Subscribe this dataset**; **Stop reading this list**), which needs
  `add_ingest_files` and Edit pipelines. A composite dataset subscribes to none.
- **A list of real people is refused** unless this device's `real_data_exceptions.yaml` names it: "‹dataset› is real data and is not
  in this device's real_data_exceptions.yaml for ‹use›; nothing was kept (rule 9)". The UN and OpenSanctions templates are synthetic
  only until licensed.

How a list raises alerts, through a rule on a screening list and when the list changes, is in the user guide, sections 7.4 to 7.6
and 7.10. A match reaches the graph only as a scored, inferred `SAME_AS`, for a person to confirm.

**From the server.** `python -m scripts.refresh_screening_list "<list name>"` is the operator's form of *Refresh now*; it also lists
the lists (`--list`), subscribes a dataset (`--subscribe … --as <person>`), schedules (`--schedule daily|weekly --hour H [--weekday
D] --as <person>`) and stops a schedule (`--stop-schedule`). A list can also be loaded whole from a YAML file:

```
python -m scripts.load_screening_list <file.yaml>
```

The file names the list, whether it is synthetic, and its entries, each with an id, a listing (`sanction`, `pep` or
`adverse_media`), an entity type (Person or Organisation), a name, and optionally a date of birth and country.

## 9. Interfaces

### 9.1 The API

Every route is under `/v1`; a case's routes are under `/v1/investigations/{investigation_id}`. Load
data's routes (the ingest folder, pipelines, their runs and schedules, and a dataset's loads) are a
dataset's, under `/v1/datasets/{dataset_id}`, never a case's: they ask no level on a case but the
dataset's own gate, which lets in a dataset of your unit, or the one a case of yours loads into. A
missing right is refused with `403` and the right's name; a case you have no level on, or a dataset
the gate does not let you into, answers as if it did not exist.

**The OpenAPI document** describes every route: `GET /v1/admin/api-reference` at the deployment's own address, read by
holders of `manage_system` (an Administrator holds it), each operation with the right it needs (`x-osprey-right`) and
the register's words. Admin › API register draws it. Its `info.version` is the release the deployment runs (for example
`v0.6.0`, or `dev-<commit>` off a release), the same version Admin › System shows. `GET /v1/openapi.json`, which any
signed-in person could read, is retired in 0.7.7 (API-DOC): a script or tool that read it reads this route as an
administrator instead.

#### How the routes were consolidated in 0.7.7

0.7.6 had 602 routes; 0.7.7 has 542. They were not trimmed one by one. The rule that decided each one is
that **one thing has one route**:

- **One resource, one route.** Two kinds of person doing the same thing share a route, and the rights they
  hold decide what each reaches and sees, in the store, never in the page. A case's removal, a case's
  Author, a pipeline's schedule and its runs each had one route for the person who works on it and
  another for the administrator; now each has one.
- **The page asks for what it needs.** There is no second route for a second page. A page that wants less
  or more of a thing asks for it with a field or a filter on the same route.
- **A route that takes either of two rights says which it wants.** The caller never leaves it to the
  service to guess from the rights a person holds, because the answer decides whose name goes in the
  audit and how far the request reaches. A request says it with `as` (a case's Author hands a case over, or an
  administrator names an Author), with `via` (a rejection that comes from a case or from a submission) or
  with `view` (a connection read for the register wizard, or for Admin).
- **No route without a caller.** Every route has a page, a service or a command that calls it, and a check at
  each release finds a route that has lost its caller. 48 of 0.7.6's routes had none; they went, with
  the old outside reporting's.
- **A route is never replaced beside its old one.** The new one is built, every caller moved, nothing
  shown to call the old one, and the old one removed in the same release. Appendix A lists each route
  that left, and what a script that called it uses now.

A new route is the last resort. The principles every route is held to, in plain words:

1. Start from a person's task: who needs it, on which page, to do what.
2. Reuse, then extend, then add. Look for the same thing and the same action first.
3. One action, one route.
4. Name the thing, then the action: `/v1/investigations/{case}/boards/{board}/share`. The case or dataset is in the
   path, never the body.
5. Access is part of the design: which right, which records, which fields, decided before any code, and
   filtered by the store. A person who may not see a thing is answered as if it did not exist.
6. A read changes nothing. Sending the same change twice does no harm, or is refused. Two people editing
   one thing: the second is told.
7. Predictable answers: the usual status codes, a fixed code and a plain sentence on every refusal, dates in
   ISO 8601, and a limit on anything that can grow, with a note when it stopped early.
8. Written down once: one line of summary, one area, its right, its request and answer in the register; the
   OpenAPI document is made from it.
9. Change without breaking: add fields; do not rename or remove one or change its meaning.
10. Outside doors are different: a route for another system needs its own decision, its own kind of account,
    limits, a version and a notice period, and is never opened by letting an outsider use an inside route.

Every route that is added comes with its card (the task, the route, the three nearest routes and why none
will do, the right and what it reaches, the request, the answer, each refusal, the audit word, its caller and
what it replaces), and its page and tests in the same merge.

#### What each route needs

The table is written from the route register (`services/api/route_registry.py`), one row for each area and
each set of rights, with its two shortest addresses and how many more it covers; Admin › API register
shows every route. A test fails when this table and the register differ, so it cannot drift. A route that
needs two rights needs both ("`a` and `b`"); one that takes either says so ("or"). The right is the first
gate; these hold after it:

- A case's routes (`/v1/investigations/{investigation_id}/…`) also need a level on the case: Viewer to read, Editor
  or Author to change, as each page says. A case you have no level on answers as if it did not exist.
- A dataset's routes (`/v1/datasets/{dataset_id}/…`, Load data's among them) ask the dataset's own gate: your
  unit's dataset, or the one a case of yours loads into.
- Only a board's creator draws on it, and only a view's creator deletes it. A promotion is decided by one of
  the dataset's Authors, never by the person who sent it. A removed case's layer is merged or deleted by
  one of the dataset's Authors. A person who is not the owner is refused with `403` and the right's name,
  or answered as for no such record.
- An alert's own address is answered as a missing alert to anyone who may not open its case.

<!-- api-table:begin -->
| Where in the register | Needs | Routes (the two shortest addresses, and how many more) |
| --- | --- | --- |
| Admin: API register | `manage_system` | `GET /v1/admin/api-reference` |
| Admin: Ask safeguards | `manage_system` | `GET /v1/admin/system/ask-watch` |
| Admin: Ask safeguards | `watch_ask` | `GET /v1/admin/ask-watch/words`, `GET /v1/admin/ask-watch/alerts` and 7 more |
| Admin: Audit | `read_audit` | `GET /v1/admin/audit` |
| Admin: Audit | `read_audit` and `manage_models` | `GET /v1/admin/audit/models` |
| Admin: Audit | `read_audit` and `read_rule_audit` | `GET /v1/admin/audit/rules` |
| Admin: Cases | `manage_cases` | `GET /v1/admin/cases`, `GET /v1/admin/cases/removed` and 1 more |
| Admin: Connections | `manage_connections` | `POST /v1/admin/connections`, `POST /v1/admin/connections/{connection_id}/test` |
| Admin: Datasets | `manage_datasets` | `GET /v1/admin/datasets/{dataset_id}/cases`, `PUT /v1/admin/datasets/{dataset_id}/egress` and 5 more |
| Admin: Datasets | `manage_datasets`, or `manage_connections` | `GET /v1/admin/datasets` |
| Admin: Datasets | `manage_organisation` | `GET /v1/admin/datasets/{dataset_id}/move`, `POST /v1/admin/datasets/{dataset_id}/move` |
| Admin: Datasets | `manage_organisation` and `manage_people` | `GET /v1/admin/datasets/{dataset_id}/move/units` |
| Admin: Demo packs | `manage_system` | `GET /v1/admin/demo-packs` |
| Admin: Maps | `manage_geospatial` | `GET /v1/admin/maps`, `PUT /v1/admin/maps/areas` and 13 more |
| Admin: Markings | Signed in | `GET /v1/markings`, `GET /v1/grading-scheme` and 1 more |
| Admin: Markings | `manage_markings` | `GET /v1/admin/markings`, `POST /v1/admin/markings` and 8 more |
| Admin: Menu | `manage_appearance` | `PUT /v1/admin/menu/order` |
| Admin: Menu | `manage_people` | `GET /v1/admin/menu`, `PUT /v1/admin/menu` |
| Admin: Models | `manage_models` | `GET /v1/admin/models`, `PUT /v1/admin/models/ask` and 13 more |
| Admin: Operations | `manage_appearance` and `operate_schedules` | `PUT /v1/admin/operations/quotas/{scope}/{key}` |
| Admin: Operations | `manage_private_rules` | `GET /v1/admin/private-rules`, `POST /v1/admin/private-rules/{rule_id}/pause` and 1 more |
| Admin: Operations | `operate_schedules` | `GET /v1/admin/schedules`, `GET /v1/admin/operations/runs` and 1 more |
| Admin: Organisation | `manage_organisation` and `manage_people` | `POST /v1/admin/units`, `DELETE /v1/admin/units/{name}` and 1 more |
| Admin: Organisation | `manage_people` | `GET /v1/admin/units` |
| Admin: People | `manage_organisation` | `GET /v1/admin/people/{user_id}/move` |
| Admin: People | `manage_people` | `GET /v1/admin/people`, `POST /v1/admin/people` and 16 more |
| Admin: Roles | `manage_people` | `GET /v1/admin/roles`, `POST /v1/admin/roles` and 5 more |
| Admin: Settings | `manage_people` | `GET /v1/admin/sign-in`, `GET /v1/admin/sign-in/guests` and 1 more |
| Admin: Settings | `manage_system` | `GET /v1/admin/settings/dataset-owners`, `PUT /v1/admin/settings/dataset-owners` |
| Admin: Settings | `operate_schedules` | `PUT /v1/admin/settings/promotion-alert-days` |
| Admin: System | `manage_system` | `GET /v1/admin/system`, `GET /v1/admin/system-map` and 1 more |
| Admin: Themes | Signed in | `GET /v1/appearance`, `GET /v1/appearance/logo` |
| Admin: Themes | `manage_appearance` | `PUT /v1/appearance`, `PUT /v1/appearance/logo` and 1 more |
| Cases: Ask | Signed in | `GET /v1/investigations/{investigation_id}/models/engines` |
| Cases: Ask | `ask_model` and `work_brief` | `POST /v1/investigations/{investigation_id}/questions`, `POST /v1/investigations/{investigation_id}/questions/will-read` and 2 more |
| Cases: Ask | `extract_files` and `work_brief` | `POST /v1/investigations/{investigation_id}/questions/candidates/{candidate_id}/accept`, `POST /v1/investigations/{investigation_id}/questions/candidates/{candidate_id}/reject` |
| Cases: Ask | `record_assessment` and `work_graph` | `POST /v1/investigations/{investigation_id}/results` |
| Cases: Ask | `work_brief` | `GET /v1/investigations/{investigation_id}/questions` |
| Cases: Ask | `work_graph` | `GET /v1/investigations/{investigation_id}/results`, `GET /v1/investigations/{investigation_id}/results/{result_id}` |
| Cases: Boards | `create_case` and `work_boards`, `submit_data` | `POST /v1/drawings` |
| Cases: Boards | `submit_data` and `work_boards` | `POST /v1/investigations/{investigation_id}/boards`, `DELETE /v1/investigations/{investigation_id}/boards/{board_id}` and 14 more |
| Cases: Boards | `submit_data` and `work_boards`, or `propose_types` | `POST /v1/investigations/{investigation_id}/boards/{board_id}/items` |
| Cases: Boards | `watch_in_case` | `GET /v1/investigations/{investigation_id}/drawn-watches` |
| Cases: Boards | `work_boards` | `GET /v1/investigations/{investigation_id}/boards`, `GET /v1/investigations/{investigation_id}/boards/{board_id}` and 4 more |
| Cases: Case brief | Signed in | `GET /v1/yardstick` |
| Cases: Case brief | `record_assessment` and `work_brief` | `POST /v1/investigations/{investigation_id}/gaps`, `POST /v1/investigations/{investigation_id}/judgements` and 1 more |
| Cases: Case brief | `work_brief` | `GET /v1/investigations/{investigation_id}/gaps`, `GET /v1/investigations/{investigation_id}/brief` and 3 more |
| Cases: Case brief | `work_cases` and `work_brief` | `PUT /v1/investigations/{investigation_id}/purpose`, `PUT /v1/investigations/{investigation_id}/brief/priority` and 10 more |
| Cases: Case reports | `read_reports` | `GET /v1/investigations/{investigation_id}/reports`, `GET /v1/investigations/{investigation_id}/published/reports` and 1 more |
| Cases: Case reports | `record_assessment` and `write_case_reports` | `POST /v1/investigations/{investigation_id}/canvas-reports`, `POST /v1/investigations/{investigation_id}/canvas-reports/import` and 11 more |
| Cases: Case reports | `write_case_reports` | `GET /v1/investigations/{investigation_id}/canvas-reports`, `GET /v1/investigations/{investigation_id}/canvas-reports/{report_id}` |
| Cases | Signed in | `GET /v1/investigations`, `GET /v1/investigations/{investigation_id}` and 4 more |
| Cases | `create_case` | `POST /v1/investigations` |
| Cases | `read_data_feeds` | `GET /v1/investigations/{investigation_id}/data-feeds` |
| Cases | `remove_case` | `DELETE /v1/investigations/{investigation_id}` |
| Cases | `work_cases` | `PATCH /v1/investigations/{investigation_id}`, `PUT /v1/investigations/{investigation_id}/datasets` |
| Cases | `work_graph` | `GET /v1/investigations/{investigation_id}/history`, `GET /v1/investigations/{investigation_id}/case-history` and 2 more |
| Cases: Documents | `extract_files` and `read_documents` | `POST /v1/investigations/{investigation_id}/documents`, `POST /v1/investigations/{investigation_id}/documents/{document_id}/extract` and 2 more |
| Cases: Documents | `extract_files` and `work_graph` | `GET /v1/investigations/{investigation_id}/ingest/candidates` |
| Cases: Documents | `read_documents` | `GET /v1/investigations/{investigation_id}/documents`, `GET /v1/investigations/{investigation_id}/documents/{document_id}/file` and 1 more |
| Cases: Documents | `submit_data` and `read_documents` | `POST /v1/investigations/{investigation_id}/documents/{document_id}/candidates/{candidate_id}/place` |
| Cases: Dossiers | `read_reports` | `GET /v1/investigations/{investigation_id}/published/dossiers`, `GET /v1/investigations/{investigation_id}/published/dossiers/{dossier_id}` |
| Cases: Dossiers | `record_assessment` and `work_dossiers` | `POST /v1/investigations/{investigation_id}/dossiers`, `POST /v1/investigations/{investigation_id}/dossiers/{dossier_id}/gaps` and 15 more |
| Cases: Dossiers | `work_dossiers` | `GET /v1/investigations/{investigation_id}/dossiers`, `GET /v1/investigations/{investigation_id}/dossiers/{dossier_id}` and 2 more |
| Cases: Graph | Signed in | `GET /v1/ontology` |
| Cases: Graph | `confirm_inferred` and `work_graph` | `POST /v1/investigations/{investigation_id}/nodes/{node_id}/confirm` |
| Cases: Graph | `edit_graph` and `work_graph` | `POST /v1/investigations/{investigation_id}/links/{edge_id}/notes`, `POST /v1/investigations/{investigation_id}/links/{edge_id}/change` and 6 more |
| Cases: Graph | `manage_strength_influencers` | `GET /v1/strength-influencers`, `POST /v1/strength-influencers` and 2 more |
| Cases: Graph | `run_analysis` and `work_graph` | `POST /v1/investigations/{investigation_id}/compute/{metric}` |
| Cases: Graph | `trace_ownership` and `work_graph` | `GET /v1/investigations/{investigation_id}/kyc/{node_id}`, `GET /v1/investigations/{investigation_id}/risk/{node_id}` and 1 more |
| Cases: Graph | `watch_in_case` | `GET /v1/investigations/{investigation_id}/suppression-marks` |
| Cases: Graph | `work_graph` | `POST /v1/analytics/events`, `POST /v1/analytics/geobins` and 48 more |
| Cases: Graph | `work_matches` | `GET /v1/investigations/{investigation_id}/link-types`, `GET /v1/investigations/{investigation_id}/strength-influencers` and 1 more |
| Cases: Matches | `ask_model` and `work_matches` | `POST /v1/investigations/{investigation_id}/clusters/{cluster_id}/explained/ai` |
| Cases: Matches | `read_reports` | `GET /v1/resolution/jobs/{job_id}` |
| Cases: Matches | `resolve_entities` | `POST /v1/resolution/{entity_type}/run` |
| Cases: Matches | `resolve_entities` and `work_matches` | `POST /v1/investigations/{investigation_id}/matches/not-the-same` |
| Cases: Matches | `work_matches` | `GET /v1/investigations/{investigation_id}/matches/decisions`, `GET /v1/investigations/{investigation_id}/resolution/threshold` and 2 more |
| Cases: Matches | `work_matches`, or `submit_data`, `resolve_entities` | `POST /v1/investigations/{investigation_id}/matches/confirm` |
| Cases: Monitoring | `ask_model` and `watch_in_case` | `POST /v1/investigations/{investigation_id}/patterns/ask` |
| Cases: Monitoring | `author_rules` | `POST /v1/investigations/{investigation_id}/rules/drafts`, `GET /v1/investigations/{investigation_id}/rules/datasets` and 4 more |
| Cases: Monitoring | `deploy_rules` | `POST /v1/investigations/{investigation_id}/rules`, `POST /v1/investigations/{investigation_id}/rules/{rule_id}/reject` and 4 more |
| Cases: Monitoring | `keep_watches` | `GET /v1/investigations/{investigation_id}/hotlists`, `GET /v1/investigations/{investigation_id}/monitors` and 4 more |
| Cases: Monitoring | `keep_watches` and `watch_in_case` | `POST /v1/investigations/{investigation_id}/hotlists/check` |
| Cases: Monitoring | `read_alert_queue` | `GET /v1/investigations/{investigation_id}/rules`, `GET /v1/investigations/{investigation_id}/alert-queue` and 9 more |
| Cases: Monitoring | `read_rule_audit` | `GET /v1/investigations/{investigation_id}/rules/audit` |
| Cases: Monitoring | `run_analysis` | `GET /v1/investigations/{investigation_id}/trends`, `POST /v1/investigations/{investigation_id}/trends` and 2 more |
| Cases: Monitoring | `run_analysis` and `watch_in_case` | `POST /v1/investigations/{investigation_id}/trends/preview`, `GET /v1/investigations/{investigation_id}/trends/{trend_id}/figures` |
| Cases: Monitoring | `triage_alerts` | `GET /v1/investigations/{investigation_id}/alert-assignees`, `POST /v1/investigations/{investigation_id}/alert-queue/{alert_id}/claim` and 6 more |
| Cases: Monitoring | `triage_alerts` and `work_graph` | `POST /v1/investigations/{investigation_id}/alert-queue/{alert_id}/canvas` |
| Cases: Monitoring | `watch_in_case` | `GET /v1/investigations/{investigation_id}/patterns`, `POST /v1/investigations/{investigation_id}/patterns/run` and 5 more |
| Cases: Search | `search_records` | `POST /v1/search`, `POST /v1/investigations/{investigation_id}/search` and 1 more |
| Cases: Search | `submit_data` and `work_graph` | `POST /v1/investigations/{investigation_id}/people/{node_id}/bring` |
| Cases: Search | `work_graph` | `GET /v1/investigations/{investigation_id}/people/{node_id}` |
| Cases: Submitted data | `merge_submitted` | `GET /v1/submissions/queue`, `POST /v1/submissions/merge` |
| Cases: Submitted data | `verify_submitted` and `work_graph` | `POST /v1/investigations/{investigation_id}/submissions/{item_id}/verify` |
| Cases: Submitted data | `verify_submitted` and `work_graph`, or `merge_submitted` | `POST /v1/investigations/{investigation_id}/submissions/{item_id}/reject` |
| Cases: Submitted data | `work_graph` | `GET /v1/investigations/{investigation_id}/submissions` |
| Everything else: Account | Signed in | `GET /v1/me`, `GET /v1/me/rights` and 2 more |
| Everything else: Exports | `export` and `write_case_reports` | `POST /v1/investigations/{investigation_id}/export` |
| Everything else: Exports | `read_export_ledger` | `GET /v1/exports` |
| Everything else: Help and guides | Signed in | `GET /v1/guides/{guide}` |
| Everything else: Help and guides | `ask_model` | `POST /v1/help/questions` |
| Everything else: Home | Signed in | `GET /v1/units/display-names` |
| Everything else: Maps and sites | Signed in | `GET /v1/map/providers`, `GET /v1/map/local-source/{provider_id}` and 1 more |
| Everything else: Maps and sites | `add_site_plans` | `POST /v1/investigations/{investigation_id}/sites` |
| Everything else: Maps and sites | `add_site_plans` and `work_graph` | `PATCH /v1/investigations/{investigation_id}/sites/{site_id}/page`, `PATCH /v1/investigations/{investigation_id}/sites/{site_id}/control-points` |
| Everything else: Maps and sites | `edit_graph` and `work_graph` | `POST /v1/investigations/{investigation_id}/sites/{site_id}/grid` |
| Everything else: Maps and sites | `work_graph` | `GET /v1/investigations/{investigation_id}/sites`, `GET /v1/investigations/{investigation_id}/sites/{site_id}` and 1 more |
| Everything else: Rules and alerts | `read_alert_queue` | `GET /v1/alerts/{alert_id}` |
| Everything else: Service (liveness, version, OpenAPI document) | Signed in | `GET /healthz`, `GET /v1/readiness` |
| Everything else: Sign-in | Signed in | `POST /v1/ws-ticket`, `POST /v1/session-events` |
| Load data: Datasets | Signed in | `GET /v1/datasets`, `GET /v1/datasets/{dataset_id}/removed-cases` and 1 more |
| Load data: Datasets | `accept_types` | `GET /v1/datasets/{dataset_id}/model/proposals`, `GET /v1/datasets/{dataset_id}/model/proposals/{proposal_id}/impact` and 2 more |
| Load data: Datasets | `create_case` | `POST /v1/datasets/drawn` |
| Load data: Datasets | `edit_matching_rules` | `PUT /v1/datasets/{dataset_id}/probable-match-rules/{entity_type}`, `POST /v1/datasets/{dataset_id}/probable-match-rules/{entity_type}/training` and 2 more |
| Load data: Datasets | `edit_pipelines` | `POST /v1/datasets`, `POST /v1/datasets/composites` and 4 more |
| Load data: Datasets | `edit_target_model` | `GET /v1/datasets/{dataset_id}/model`, `PUT /v1/datasets/{dataset_id}/model/draft` and 8 more |
| Load data: Datasets | `merge_datasets` | `POST /v1/datasets/{dataset_id}/merges`, `GET /v1/datasets/{dataset_id}/merge-sheet` and 2 more |
| Load data: Datasets | `work_graph` | `POST /v1/datasets/{dataset_id}/layer-merges/{grant_id}`, `DELETE /v1/datasets/{dataset_id}/layer-merges/{grant_id}` and 3 more |
| Load data | Signed in | `GET /v1/ingest/connections` |
| Load data | `add_ingest_files` | `GET /v1/datasets/{dataset_id}/sources`, `POST /v1/datasets/{dataset_id}/sources` and 6 more |
| Load data | `edit_pipelines` | `GET /v1/datasets/{dataset_id}/provenance`, `GET /v1/datasets/{dataset_id}/reference-lists/offered` and 2 more |
| Load data | `edit_pipelines` and `add_ingest_files` | `PATCH /v1/datasets/{dataset_id}/sources/{source_id}/governance` |
| Load data | `edit_target_model` | `GET /v1/datasets/{dataset_id}/releases`, `GET /v1/datasets/{dataset_id}/reference-lists` and 1 more |
| Load data | `edit_target_model` and `edit_pipelines` | `POST /v1/datasets/{dataset_id}/release/import`, `POST /v1/datasets/{dataset_id}/release/preview` |
| Load data | `edit_target_model` and `publish_pipelines` | `GET /v1/datasets/{dataset_id}/release` |
| Load data | `publish_pipelines` and `add_ingest_files` | `PUT /v1/datasets/{dataset_id}/sources/{source_id}/default-marking` |
| Load data | `review_promotions` | `GET /v1/datasets/{dataset_id}/promotions`, `GET /v1/datasets/{dataset_id}/promotions/{promotion_id}` and 1 more |
| Load data | `run_pipelines` | `PUT /v1/datasets/{dataset_id}/gazetteers/{gazetteer_id}`, `DELETE /v1/datasets/{dataset_id}/gazetteers/{gazetteer_id}` |
| Load data | `schedule_pipelines` | `POST /v1/datasets/{dataset_id}/sources/{source_id}/refresh/pause`, `POST /v1/datasets/{dataset_id}/sources/{source_id}/refresh/resume` |
| Load data: Pipelines | Signed in | `POST /v1/runs`, `GET /v1/runs/{run_id}` and 2 more |
| Load data: Pipelines | `add_ingest_files` | `GET /v1/datasets/{dataset_id}/ingest/source-files`, `POST /v1/datasets/{dataset_id}/ingest/source-files` |
| Load data: Pipelines | `decide_held_rows` | `POST /v1/datasets/{dataset_id}/held-rows/reject`, `POST /v1/datasets/{dataset_id}/ingest/recipes/{recipe_id}/held-rows/release` |
| Load data: Pipelines | `edit_pipelines` | `GET /v1/datasets/{dataset_id}/loads`, `GET /v1/datasets/{dataset_id}/run-order` and 21 more |
| Load data: Pipelines | `publish_pipelines` | `POST /v1/datasets/{dataset_id}/ingest/recipes/{recipe_id}/publish` |
| Load data: Pipelines | `read_held_rows` | `GET /v1/datasets/{dataset_id}/held-rows`, `GET /v1/datasets/{dataset_id}/runs/{run_id}/held-rows` |
| Load data: Pipelines | `read_store_commands` and `edit_pipelines` | `GET /v1/datasets/{dataset_id}/pipelines/{pipeline_id}/store-commands` |
| Load data: Pipelines | `revert_loads` | `POST /v1/datasets/{dataset_id}/runs/{run_id}/undo` |
| Load data: Pipelines | `run_pipelines` | `POST /v1/datasets/{dataset_id}/loads`, `POST /v1/datasets/{dataset_id}/runs/{run_id}/allow-size` and 1 more |
| Load data: Pipelines | `run_pipelines`, or `operate_schedules` | `GET /v1/datasets/{dataset_id}/ingest/recipes/{recipe_id}/runs`, `POST /v1/datasets/{dataset_id}/ingest/recipes/{recipe_id}/run` |
| Load data: Pipelines | `schedule_pipelines` | `POST /v1/ingest/schedule-preview`, `GET /v1/datasets/{dataset_id}/ingest/recipes/{recipe_id}/owned-externally` and 2 more |
| Load data: Pipelines | `schedule_pipelines`, or `publish_pipelines`, `operate_schedules` | `PATCH /v1/datasets/{dataset_id}/ingest/recipes/{recipe_id}/schedule`, `POST /v1/datasets/{dataset_id}/ingest/recipes/{recipe_id}/schedule/pause` and 1 more |
| Load data: Pipelines | `verify_pipelines` | `POST /v1/datasets/{dataset_id}/ingest/recipes/{recipe_id}/verify`, `POST /v1/datasets/{dataset_id}/ingest/recipes/{recipe_id}/preview-graph` |
| Load data: Pipelines | `write_sql_transforms` | `POST /v1/datasets/{dataset_id}/ingest/recipes/{recipe_id}/sql-check` |
| Load data: Screening lists | Signed in | `GET /v1/screening-lists` |
| Load data: Screening lists | `add_ingest_files` | `GET /v1/datasets/{dataset_id}/screening-subscriptions`, `PUT /v1/datasets/{dataset_id}/screening-subscriptions/{list_id}` and 1 more |
| Load data: Screening lists | `load_screening_lists` | `POST /v1/screening-lists`, `POST /v1/screening-lists/{list_id}/refresh` and 1 more |
<!-- api-table:end -->

### 9.2 Files on the server

| Where | What |
| --- | --- |
| The ingest folder (`components.storage.ingest`) | Source files, read-only to the service; `uploaded/` beneath it is where uploads land |
| `recipes/<id>.yaml` | Each published recipe |
| `connectors/<id>.yaml` | Each available connector's profile |
| `packages/ontology/default.yaml`, `packs/` | The ontology and its domain packs |

### 9.3 Commands

| Command | What it does |
| --- | --- |
| `ospreyflow demo list`, `ospreyflow demo add <id>` | The synthetic demo packs, each loaded into its own case. HMP and Ledger record their load for Load data ("Recorded the load for Load data: N items and M links."); one run again that adds nothing records none ("Nothing was added, so no load is recorded for Load data.") |
| `python -m scripts.seed_ingest_folder` | Writes the demo packs' synthetic source files into the ingest folder |
| `python -m scripts.load_screening_list <file.yaml>` | Loads or replaces a screening list (section 8) |
| `python -m scripts.make_home_cases` | Gives every existing dataset its case, dry run first |
| `ospreyflow grading change` | Changes the deployment's grading scheme, regrading every drawn item, with its dry run (administration guide, section 8) |
| `ospreyflow models`, `ospreyflow map` | Model engines and map providers from the command line, beside Admin → Models and Maps |

### 9.4 The local engine on an NVIDIA GPU

For whoever works on the service itself. The decision is ADR-135 Amendment 1; the administration
guide's §5a.4 says how an administrator turns it on.

**The setting.** `resources.gpu` in `osprey.yaml` is `none` (the default) or `nvidia`. The answers
file's `server.gpu` writes it for Small on a server of your own; Lite on a Linux computer may set it
in `osprey.yaml`. The schema refuses `nvidia` for Enterprise and for a Small with `external:`
(`OspreyConfig._a_gpu_is_not_a_clouds`, in `packages/schemas/deployment.py`).

**How the render gives Ollama the GPU.** With `nvidia`, `harness.render` gives the `ollama` service
alone a device reservation in `compose.yaml`:

```yaml
deploy:
  resources:
    reservations:
      devices:
        - {driver: nvidia, count: all, capabilities: [gpu]}
```

It also gives the `ollama` service `OLLAMA_FLASH_ATTENTION=1` and `OLLAMA_KV_CACHE_TYPE=q8_0`, beside
its `OLLAMA_NOPRUNE=1`: the KV cache held at q8_0, which needs flash attention, is what fits the 14b
at its 32k context on a 16 GB card. It also keeps the model loaded (`OLLAMA_KEEP_ALIVE=-1`; tested by `test_on_a_gpu_the_model_stays_loaded`). As measured, 4 November 2026, on the first server (RTX 5060 Ti,
16 GB): without them Ollama reported `18 GB, 15%/85% CPU/GPU` and an answer of about 120 tokens took
9–11 s; with them `14 GB, 100% GPU` (12.0 GiB per `nvidia-smi`) and 3.3–3.6 s. The 7b on the CPU
took 17.3 s. Nothing else changes: the same pinned Ollama image (it carries CUDA), the same pinned
weights and the same gateway. `ollama-models` only downloads the weights, so it reserves nothing and
gets neither setting. Image
description and embeddings run in the same Ollama, so they use the GPU too; transcription does not.
With `none`, the render is byte for byte what it was with no setting.

**The extraction model.** `OspreyConfig.extraction_model` decides it. If `models.extraction` is in
`osprey.yaml`, that model, always (the key being there counts, not its value: `model_fields_set`).
Otherwise the model catalogue's GPU default with `resources.gpu: nvidia`, and its default without
(`packages/schemas/model_catalogue.yaml`; R129 makes both `granite4:tiny-h`). Ask & Chat and Ask to
search have their own, `OspreyConfig.ask_model` (ADR-135 Amendment 16): `models.ask` where named; else a
named extraction model; else the catalogue's Ask default, `granite4:micro`. The render's
model pull, the gateway's routing table, the Conduit's `OSPREY_EXTRACTION_MODEL`, and the update
`start --build` makes to them (`scripts/refresh.py`) all read this one property, so they cannot
disagree.

**The doctor's checks** (`cli/ospreyflow/doctor.py`, `gpu_checks`). Each refuses in words, with
nothing changed; `doctor` runs them, `install` runs them before anything is written, and `apply`
before the harness runs:

| Check | What it reads | Refused or warned when |
| --- | --- | --- |
| `gpu-host` | The operating system | It is not Linux: Docker Desktop on macOS and Windows gives a container no NVIDIA GPU |
| `gpu` | `nvidia-smi`: each GPU's name, memory and driver | `nvidia-smi` is not installed, does not answer, or lists no GPU |
| `gpu-docker` | `docker info`: `Runtimes` and `DiscoveredDevices` | Neither the `nvidia` runtime nor a CDI device whose id begins `nvidia.com/gpu` is listed |
| `gpu-memory` | The total memory of every GPU listed | Under 14 GiB with the 14b (the measured need at 32k with q8_0): a warning naming the 7b, which does not stop an install |

The service installs neither the NVIDIA driver nor the Container Toolkit.

**Its tests** are in the developer repository: `tests/harness/test_gpu_render.py` (the refusals,
the reservation on `ollama` alone, the two KV-cache settings on `ollama` with a GPU and on nothing
without one, the 14b default and a named model winning, the pull, the route and the Conduit
agreeing, `start --build`, and `gpu: none` rendering as no setting);
`tests/cli/test_gpu.py` (each check against stand-ins that refuse as `nvidia-smi` and `docker info`
do, an install and an `apply` refused with nothing changed, and the real probe against stand-in
programs on `PATH`); and `tests/cli/test_answers.py`'s `test_server_gpu_*`.

**A saved `osprey.yaml` names a retired model.** An `osprey.yaml` saved by the setup harness or by
the guided page of a release before 0.7.5 is the whole schema written out with its defaults, so it
names `models.extraction: qwen2.5:7b-instruct`. The catalogue's `retired:` map names each Qwen model's
successor, and `ModelsConfig` reads a retired name as not named (ADR-095 Amendment 4): the job takes
the catalogue's default, the file is never rewritten, and `ModelsConfig.retired_notices` gives the one
line `apply`, `update`, `start --build` and `doctor` print until the line is removed.

### 9.5 Where the stores keep their data

For whoever works on the service itself. The decision is ADR-114 Amendment 35; the administration
guide's §13 and §14 say what an administrator sees.

**The volumes.** `harness.render` gives each store of a Lite or Small `compose.yaml` a named volume,
declared under the file's top-level `volumes:` (so Docker names it `<project>_<volume>`), from
`harness.render.STORE_VOLUMES`:

| Service | Volume | Mounted at |
| --- | --- | --- |
| `postgres` | `postgres-data` | `/var/lib/postgresql/data` |
| `arcadedb` | `arcadedb-databases` | `/home/arcadedb/databases` |
| `arcadedb` | `arcadedb-config` | `/home/arcadedb/config` |
| `valkey` | `valkey-data` | `/data` |
| `opensearch` | `opensearch-data` | `/usr/share/opensearch/data` |

beside `osprey-data` and `osprey-staging` (the Conduit), `objectstore-data`, `ollama-models`,
`whisper-models`, and `clickhouse-data` or `proxy-data` where rendered. ArcadeDB's `backups/`, `log/`
and `replication/`, the `keycloak-db` step's PostgreSQL path, and Caddy's `/config` and `/data` with
the organisation's certificate stay on their images' unnamed volumes: nothing in them is needed after
a restart. The volumes are added to the compose document alone (`name_the_stores`), so the cluster's
translation of the same services keeps its own claims (`harness/cluster.py`'s `CLAIMS`). A store a
deployment does not run gets no volume.

**The one-time move.** A deployment rendered before kept PostgreSQL and ArcadeDB on unnamed volumes,
and Valkey and OpenSearch inside their containers. `scripts.refresh`'s `_stores_named` adds the volumes to its
`compose.yaml` (`update` and `start --build` take their files from it), and `harness.store_volumes`
moves the data before the next `up` — wherever `harness.ingest_uploads` runs: `harness.apply`,
`scripts.refresh`, the `ospreyflow` command's `start` and `switch`, and `harness.update` after its
backup and pull. It copies with the store's own image by ID (Valkey's data, in its container's
layer, from the stopped container committed to a temporary image), checks both sides entry by entry
(owner, group, mode, kind, SHA-256), and compares each store's databases (or Valkey's keys that do
not expire) before and after, the after in a container of its own (`compose run --no-deps`); it
never removes the old volume, never replaces a container of the deployment's and never writes one
of its files. A caller that wrote the deployment's files before it (`harness.apply`,
`scripts.refresh`) holds them first (`store_volumes.FilesHeld`) and puts them back when the move is
refused, so the compose file names the stores' volumes only once their data is in them. In the test
suite it is off (`tests/conftest.py`); its own tests turn it on against a Docker stand-in.

**The tests that fail if this breaks.** `tests/harness/test_store_volumes.py`:
`test_every_store_has_its_named_volume_on_lite_and_small` (a store left on an unnamed volume),
`test_the_move_keeps_every_stores_data_with_owners_and_modes`, `test_a_second_move_does_nothing`,
`test_a_failed_copy_leaves_the_old_volume_and_removes_the_new_one`,
`test_a_refused_move_leaves_the_files_as_they_were_and_start_runs_on_the_old_data` (through the
real `start --build`, then `start`), and the stand-in's own
`test_the_stand_in_keeps_anonymous_volumes_on_recreate_and_not_for_a_new_container`,
`test_the_stand_in_postgres_refuses_a_data_directory_with_the_wrong_owner_or_mode`,
`test_the_stand_in_valkey_keeps_its_data_in_its_container` and
`test_the_stand_in_compose_gives_a_named_volume_that_is_not_there_empty`. A restore starts Keycloak
again after PostgreSQL: `tests/harness/test_restore_identity_provider.py`.

## 10. Working on the product

**The seed player.** `ospreyflow demo add prison-intelligence` adds the Prison Intelligence demo pack to its own case. Two flags
play its worked examples, made through the product's routes as the demo accounts (never straight into a store):

- `--complete` adds the demo pack **with** its worked examples: the domain model's versions, sources, reference lists, a board, a search
  note, rules, alerts and reports.
- `--examples-only` plays the examples again on a demo pack already added, through the running service. Each example is found first, so
  nothing is made twice.

Both are built for the prison-intelligence pack alone; any other pack refuses them before anything starts. They run
`scripts.seed_internal`, and the examples are synthetic.

**The two trees' checks.** The pages service's tests are in `apps/pages/test`: Vitest for the rendered pages and Playwright for
the built ones (`npx playwright test --config test/govuk/playwright.config.ts <name>`), each canvas action with a keyboard case and a
scripts-off case (`CLAUDE.md` rule 13). The gates run from the build tools' folder (`make ci`): the design check, the words check, the
test-file coverage check and the product-tree link check.

**Where front-end code goes: the shell, the areas and their walls** (ADR-163, ADR-160). The pages service is one frame with the places' areas behind it.
The frame, the **shell** (`apps/pages/areas/shell/server/`), holds sign-in and the session, the security headers, the forwarder to the Conduit and
the help index; a page reaches it through one entry, the **door** (`door.ts`): whether the person is signed in, a Conduit client that holds
their token (a page never holds the token or the session record), the anti-forgery field and the page-state store. Each place's code
is an **area** in its own folder (`case-workspace`, `load-data`, `rules-and-alerts`, `reports`, `admin`); new code goes in its area's folder
from the start, and existing code is not moved for its own sake. The walls are checks, run with the pages tests: an import from one
area into another, or into the shell, fails unless `reachAcrossAllowed.json` lists it with its reason (`reachAcross.mjs`, RA0), and no
entry may name a file inside `shell/server/` other than the door (RA11). `apps/pages/areas/README.md` has the folder layout.

**Adding a route** is the last resort, and nothing merges without a caller: the route, its page and its tests land together. The owner's rule of
22 December 2026 and the **route card** that is filled in before any code (who needs it, on which page, which right and which records,
the request, the answer, each refusal, the audit word, the caller) are in the Conduit specification, section 3.0b. Every route has
an entry in **the API register**, `services/api/route_registry.py` (542 routes at this writing, one entry for each): the right it needs and the
capability that right gives on it, and the register's words for it (its group, area, one-line summary, audience, what uses it and the
decision it was made by). `tests/services/api/test_route_registry.py` fails for a route with no entry, an entry for a route that is gone or a
right that differs from the route's own, and `test_route_words.py` for a route without its words; Admin › API register draws the same
entries from `GET /v1/admin/api-reference` (section 9.1).

**One CI, and the workflows that run beside it.** The CI of every change is the `ci` workflow (`ci.yml`): the gates (lint, the types, the licence,
words and design checks, the route and test-file coverage checks, the schemas, the scans), the conformance suites and the Python and pages tests. Three
others run only when asked for: `demos` (the demonstrations, whole, and their walkthroughs on a fresh deployment), `exit-tests` (the
whole-deployment exit tests, which need a 16 GiB container runtime) and `slice-line` (the build line's own scripts, when they change). `make ci`, from the
build tools' folder, runs the gates on a developer's machine.

**The Mac runner and `sweep`.** `sweep` is the owner's Lite deployment on the Mac, used to look at the built pages and to rehearse a
demonstration. One session holds it at a time: the Mac runner takes a lease for a rebuild or a capture and releases it afterwards, and
nothing else rebuilds it. A builder never starts, stops or rebuilds `sweep`, and never runs a browser, a Vitest run or an image build
while a demo pack or pipeline loads on it. A builder works in its own worktree and runs the pages server against a fixture Conduit
or the checked-in test servers.

*Setup steps for a developer machine (minting a token, starting the stores by hand) are §11.*

## 11. Bringing up a demo environment by hand

For a developer who runs the stores, the Conduit and the pages from a checkout, without `ospreyflow install`. An install with a demo pack needs none of this: the demo guide's part 1 starts there. This section was the demo guide's §2 and §3 until 13 December 2026; each subsection keeps its number after the 11.

### 11.0 Before you start: minting a token and a JWKS fixture

The Conduit validates JWTs against a JWKS URL (`OIDC_JWKS_URL`, read with no default in
`services/api/config.py` — the service will not start without it, and only accepts an `http`/
`https` URL, never a bare file path). The page service sends the person's bearer token on each call.
`scripts/mint_dev_token.py` wraps `tests/conftest.py`'s own signing logic (`sign_token`,
`default_claims`) the same way `scripts/seed_hmp_fixture.py` already wraps a test fixture — the
correction already made three times for `revert_load`, the local-basemap build and the HMP seed.

**Use the project venv's own interpreter, not a bare `python`** — the 23 September 2026 demo
rehearsal (an internal record) found a bare `python -m tools.mint_dev_token` picks
up whatever interpreter is first on `PATH`, which on a machine with more than one Python install is
not necessarily the one with this project's own dependencies (`pyjwt`, `cryptography`) installed:

```
PYTHONPATH=.:packages .venv/bin/python3 -m tools.mint_dev_token --jwks-path /tmp/dev-jwks/jwks.json
```

Prints a signed token to stdout and writes the public JWKS to the given path. Re-running it at the
same `--jwks-path` reuses the same keypair, so minting a second token — a different `--clearance`,
say — never invalidates one already in use by a running session. `--ttl-hours` defaults to 8: the
test helper's own 5-minute `default_claims` default is right for an assertion that runs in
milliseconds and useless for a person working a session.

**DEV-ONLY — read the script's own module docstring before using it against anything but a local,
throwaway setup.** It mints a token for any clearance and org-unit asked for; the docstring states
why this is safe in practice (never present in any deployment image; meaningless against a real
IdP unless someone deliberately repoints `OIDC_JWKS_URL` at it) and prints the same warning as a
banner on every run.

Serve the JWKS directory it wrote — the script prints the exact command:

```
python3 -m http.server 8888 --directory /tmp/dev-jwks
```

---

### 11.0a The hand-run stack

Run from the repository root. Roughly fifteen minutes on a cold machine, most of it image pulls.
**This sequence is scripted — an internal `demo_up.sh --reset` script runs every step below in
the order that actually works, and is the recommended path.** The manual sequence below is the
reference the script encodes, kept for anyone who wants to run a step by hand or understand what
the script is doing; both were proven against a real stack on 23–24 September 2026
(an internal rehearsal log).

**The order below differs from an earlier version of this guide in two ways, both found by that
rehearsal.** Creating the investigation needs the Conduit briefly running (it is an HTTP call);
seeding needs the Conduit stopped (DuckDB takes an exclusive lock the Conduit's own `AnalyticsPort`
also holds a handle to) — so the Conduit starts twice, not once, with seeding in between. And the
Conduit is bound to `127.0.0.1` explicitly, with the Glass opened at `localhost:8090`, never
`127.0.0.1:8090` — the rehearsal found a development server on this machine resolved `localhost` to
`::1` (IPv6) only, so the `127.0.0.1` address did not connect at all.

### 11.1 Start the backing stores

```
make dev-up
docker stop compose-ollama-1 compose-litellm-1 compose-speaches-1
```

`make dev-up` brings up ArcadeDB, MinIO, Valkey, Postgres, Ollama, LiteLLM and speaches, and blocks
until every health check passes. Published ports: ArcadeDB `2480`, MinIO `9000` and `9001`, Valkey
`6379`, Postgres `5433` (mapped from the container's `5432`), Ollama `11434`, LiteLLM `4000`,
speaches `8001`. The second command stops the three model containers this demo does not need —
The demo guide's §0 has the full reasoning; skip it if you also want the extraction/resolution API demo.

> **Postgres is on 5433 deliberately.** A native macOS Postgres on the host's `5432` once
> intercepted connections meant for the container and cost a session to diagnose. Do not remap it
> back.

**Resetting to a clean database.** Between demos, or the first time on a machine, drop and
recreate the ArcadeDB database rather than trust whatever an earlier run left in it:

```
curl -u root:playwithdata123 -X POST http://localhost:2480/api/v1/server -d '{"command":"drop database ospreyflow"}'
curl -u root:playwithdata123 -X POST http://localhost:2480/api/v1/server -d '{"command":"create database ospreyflow"}'
```

### 11.2 Start the Conduit, briefly, to create an investigation

`services/api` is **not** in the dev compose file, so it runs by hand — bound to `127.0.0.1`
explicitly, not a bare `--port` (see this section's own opening note):

```
PYTHONPATH=.:packages OIDC_JWKS_URL=http://localhost:8888/jwks.json \
  CORS_ALLOWED_ORIGINS=http://localhost:8090 \
  .venv/bin/uvicorn services.api.app:app --host 127.0.0.1 --port 8000
```

(the JWKS URL is whatever §11.0's `mint_dev_token`/`http.server` pair actually served — this is the
common local case, not a fixed value)

**`CORS_ALLOWED_ORIGINS` is required now.** The Conduit used to default to `http://localhost:5173`,
which meant a *rendered deployment* that set nothing inherited a development origin — found
running a rendered deployment for real, and fixed by making the default empty and the render
explicit. A Conduit that a browser page calls directly must therefore be told the
page's origin; without it every request fails at the browser's preflight with nothing in the
Conduit's log naming CORS. The page service forwards `/v1` itself, so a Glass it serves needs none.

`PYTHONPATH` must include both the repository root and `packages/` — neither a bare `python -m`
nor `uvicorn` puts them on `sys.path`, which is why `services/api/Dockerfile` sets it explicitly.

Other settings default sensibly for local use and are all read from the environment
(`services/api/config.py`): `VALKEY_HOST`/`VALKEY_PORT`, `POSTGRES_HOST`/`POSTGRES_PORT`/
`POSTGRES_USER`/`POSTGRES_DB`, `ANALYTICS_DB_PATH` (default `../OspreyFlow_Data/_local-runtime/analytics.duckdb`, the Data folder beside the product folder),
`OSPREY_CONFIG_PATH` (default `osprey.yaml`).

### 11.3 Create an investigation and note its id, then stop the Conduit

```
curl -X POST http://127.0.0.1:8000/v1/investigations -H "Authorization: Bearer <token>"
```

with your bearer token from §11.0. **Keep the id it returns** — the seeding step needs it, and the
Glass reads it from a `?investigation=<id>` URL parameter (§11.6 below). Then stop this Conduit
process (`Ctrl-C`, or `kill` its job) — §11.4's seed step needs the DuckDB file free.

### 11.4 Seed the fixtures, with the Conduit stopped

```
PYTHONPATH=.:packages .venv/bin/python3 -m scripts.seed_hmp_fixture \
  --investigation-scope <the id from 3.3>
PYTHONPATH=.:packages .venv/bin/python3 -m scripts.seed_fixture_corp \
  --investigation-scope <the id from 3.3>
```

`--investigation-scope` is required and deliberately not defaulted on both scripts. Every automated
HMP/Fixture Corp test seeds under its own constant scope, which is fine inside a test process; a
live demo needs the events and graph tagged with the investigation id the running Glass session is
actually using, because `EventFilter.investigation_scope` is what every `/v1/analytics/*` route
filters on. **Pass the wrong scope and you will seed data that no query in your session can see**
— the graph will look populated and the timeline will be empty.

Optional arguments to `seed_hmp_fixture`, all with environment fallbacks: `--analytics-db-path`
(default `../OspreyFlow_Data/_local-runtime/analytics.duckdb`, the Data folder beside the product folder), `--principal-id` (default `hmp-seed-worker`), `--clearance`
(default `OFFICIAL`), `--org-unit` (default `unit-1`). The demo guide's §6 has `seed_fixture_corp`'s own shape.

Both scripts write to the same stores a real Conduit reads from — `build_hmp_graph`/the Fixture
Corp graph builder against the same ArcadeDB, and `AnalyticsPort.load_events` against the same
DuckDB file. Neither is a bypass of either store.

### 11.5 Restart the Conduit

Same command as §11.2 — the Conduit has no persistent state of its own beyond the stores it reads,
so restarting it after seeding needs nothing special:

```
PYTHONPATH=.:packages OIDC_JWKS_URL=http://localhost:8888/jwks.json \
  CORS_ALLOWED_ORIGINS=http://localhost:8090 \
  .venv/bin/uvicorn services.api.app:app --host 127.0.0.1 --port 8000
```

### 11.6 Start the Glass

```
npm run build --workspace apps/pages
OSPREY_PAGES_CONDUIT_URL=http://127.0.0.1:8000 npm run start --workspace apps/pages
```

The Glass is the page service, `apps/pages`. A deployment started with `ospreyflow start` runs it for you; the
two lines above are a developer's own start, and need the page service's other settings (`apps/pages/README.md`).

Then open `http://localhost:8090/` — **`localhost`, never `127.0.0.1`** (this section's own opening note) — and sign in.

**The Map view will show "Basemap not built" rather than a blank canvas** unless a local PMTiles
build already exists at `osprey.yaml`'s configured path. Every other view (Timeline, Graph, the
hotspot panel) works without it — `02_GLASS_FRONTEND.md` §3.5's own proposal has the full
reasoning for why this now fails loudly instead of silently.

**Building one, proven end to end on 26 September 2026** (an internal rehearsal log has
the timings and the full transcript). It needs a JDK and a planetiler jar, neither of which this
repository ships:

```
brew install openjdk            # openjdk 27 on the machine this was proven on
export PATH=/opt/homebrew/opt/openjdk/bin:$PATH
curl -L -o planetiler.jar \
  https://github.com/onthegomap/planetiler/releases/latest/download/planetiler.jar

PYTHONPATH=.:packages .venv/bin/python3 -m scripts.build_local_basemap \
  --region berkshire --output-dir <a directory outside this checkout> \
  --planetiler-jar ./planetiler.jar --osprey-config <your osprey.yaml> \
  --unit unit-1   # the unit that holds the demo case (required; refused if it holds nothing)
PYTHONPATH=.:packages .venv/bin/python3 -m scripts.verify_map <your osprey.yaml>
```

**Use `--region berkshire`, not a smaller one, and not `great-britain`.** The extract has to
cover the fixture you are going to look at: the HMP fixture's ten yards sit at roughly 51.5°N,
-0.6°E, which is Berkshire. A Rutland build (England's smallest county, and the quickest way to
prove the pipeline itself works) is a perfectly valid PMTiles file that the Glass opens, reads
and draws nothing from, because the viewport is over an area it does not contain — and it fails
*silently*, with no "Basemap not built" message, because the file is there and readable. This is
the single easiest way to conclude the basemap is broken when it is not; `scripts/
build_local_basemap.py`'s own `GEOFABRIK_REGIONS` note has the reasoning in full.
`great-britain` works too and is ~1.9GB of download and a much longer planetiler run.

Timings measured on an Apple Silicon laptop: Rutland (1.9MB extract) 6m13s end to end including
planetiler's own first-run download of its three auxiliary sources; Berkshire (22MB extract)
longer in proportion. The auxiliary sources are fetched once into `<output-dir>/sources` and
reused.

**Do not point `--osprey-config` at this repository's own committed `osprey.yaml` unless you mean
to rewrite it.** `register_local_provider` round-trips the file through `yaml.safe_dump`, which
preserves neither comments nor key order — the committed file's explanatory comments would be
lost. Copy it somewhere first and point `OSPREY_CONFIG_PATH` at the copy when starting the
Conduit (§11.2/§11.5), which is what the 26 September run did.

Once built and registered, the Map view renders tiles from it and shows the provider's own
credit, "© OpenMapTiles © OpenStreetMap contributors", in the bottom right. That is the
map page's own check on a seeded stack.

### 11.7 Checking the bring-up actually worked, without clicking through it

Everything above is a sequence of commands whose success is judged by eye. For a deployment that
`ospreyflow start` brought up, `ospreyflow status` says each service's state and `ospreyflow open`
opens the Glass. For the hand-run stack, the page service's own checks (`apps/pages/test`, the
Playwright specs in `test/govuk/keyboard` and `test/govuk/scripts-off`) run against a fake Conduit and
need no stack; the dev stack itself is held by one lane at a time (`process/CLAUDE.md`, rule 14).

### 11.7a The ingest folder, and showing the Studio with a real file

**Owner ruling R6, 27 September 2026.** The Ingest Studio's Connect stage lists whatever is in the
deployment's ingest folder, so a demonstration that includes ingest needs a file in it *before*
the Studio is opened — an empty folder is a correct and very dull screen.

For a **rendered deployment** the folder is `components.storage.ingest` (default
`/var/lib/osprey/ingest`), mounted read-only into the Conduit:

```
sudo mkdir -p /var/lib/osprey/ingest
PYTHONPATH=.:packages .venv/bin/python -m scripts.seed_ingest_folder \
  --ingest-root /var/lib/osprey/ingest
```

**Corrected.** This block used to say
`sudo cp tests/scenarios/fixtures/files/*.csv …`. **That directory has never existed** — the CDR
fixture is generated (`packages/demo_fixtures/cdr.py`), not stored — so the documented step
copied nothing and left Connect listing an empty folder. Found installing from a fresh clone and
following this guide as written rather than from memory; `tests/test_seed_ingest_folder.py` is
what fails if the procedure stops working, and one of its cases asserts that directory stays
absent so the guide cannot quietly become correct by accident.

For a deployment whose ingest root is somewhere else, point the script at the rendered config and
it will read the root itself:

```
PYTHONPATH=.:packages .venv/bin/python -m scripts.seed_ingest_folder \
  --osprey-config deploy/generated/local-lite/osprey.yaml
```

For the **hand-run stack** in §11.2, the Conduit reads its own host filesystem, so point it
somewhere writable and tell it where:

```
mkdir -p /tmp/osprey-ingest && cp <your source files> /tmp/osprey-ingest/
# then add to the uvicorn command in §11.2:
OSPREY_INGEST_ROOT=/tmp/osprey-ingest
```

**Your dev token needs the Studio roles, and by default it has none of them.** Listing the folder
needs `source_author`, publishing needs `source_approver`, and running a recipe needs `loader`
(`09_INGEST_STUDIO.md` §8). `mint_dev_token` defaults to a plain analyst, which is right for every
other part of this guide and wrong for this one — the folder simply 403s, with
`principal lacks required studio role: source_author`. Mint one that can:

```
PYTHONPATH=.:packages .venv/bin/python3 -m tools.mint_dev_token \
  --jwks-path /tmp/dev-jwks/jwks.json \
  --roles analyst,source_author,source_approver,loader
```

A rendered deployment's demo analyst, `osprey-demo-analyst`, holds the Analyst role alone
(`harness/realm.py`; ADR-113 decision 8 took its Data Engineer role away), so it is not offered the
Studio (ADR-145): on a rendered deployment sign in as `osprey-demo-engineer` for this, and on the
hand-run stack mint the token above.

Then, from the Glass: **Ingest Studio** in the place switcher (in the top bar, after the mark; inside
the GOV.UK header under that brand — since 7 November 2026 it is no longer on the rail, ADR-145)
**→ Connect → "Choose file…"** and pick a file from your own
computer (it is uploaded to the deployment's `uploaded` folder and selected), or choose one already
on the server from the list beneath it. Answer the gate questions (handling — the classification may
be left blank and is then recorded as PUBLIC — legal basis, connector), and continue to Profile →
Map. The analyst never types a path (ADR-067); it is still available behind "Or type a path or
address" for an `s3://` address.

**Which connector to pick, and why it matters on screen.** The connector list is derived from the
`connectors/` directory — one validated YAML file per carrier layout, the same pattern map
providers follow (`09_INGEST_STUDIO.md` §2, ADR-016). For a CDR export pick **`cdr-generic-csv`**,
not `generic-csv`: it declares `date_order: dmy`, so `12/01/2026` is read as the twelfth of
January rather than the first of December. Both profiles will happily read the file; only one
reads the dates the way a UK carrier wrote them, and the difference does not announce itself —
the graph looks perfectly reasonable either way. That is the demonstrable point: **adding a new
carrier layout is a file, not a release.**

**Then the alert, which is the moment the demo turns from "we loaded data" into "the system told
me something".** Put the SIM's IMSI on a hotlist (`234150123456782` — the SIM still in the handset
at seizure), then ingest `seizure-record.csv` from the same ingest folder with the
`seizure-record-csv` connector. The load fires an alert naming the rule and the entity, and
**Open into investigation** branches a new working set pre-populated with the alert's entities and
linked back to where it fired.

Order matters and is worth saying out loud: create the hotlist *before* the ingest. A hotlist
watches incoming data; it does not retro-fire against what is already in the graph. Doing it the
other way round produces no alert and looks like a defect.

**After the run, search the number — this is the step that makes it a demonstration rather than a
report.** Put `+441621926368` into the search box and the `Endpoint` the load just created comes
back; add it to the working set and expand, and the calls are there. Saying out loud that the
analyst typed the *canonical* form, while the file contained four different renderings of it
(`01621926368`, `+44(0)1621926368`, `441621926368`, `#31#01621926368`), is the point of
`01_DOMAIN_MODEL.md` §7 made visible in one action.

Worth knowing if you are asked: that search once returned nothing. Search matched each entity
type's declared `identifiers` as property names — right for `Person.nino`, wrong for `Endpoint`,
whose identifier value lives in `value_normalised`. An analyst could ingest a number and then not
find it; `01_DOMAIN_MODEL.md` §7 now states which reading is authoritative.

**The whole chain runs, Connect → Profile → Map → Verify → Publish → Run.** Verify is the one to
linger on: it is a dry run that shows the graph it *would* make, plus a rejection report grouped
by cause. The fixture deliberately contains a row whose timestamp cannot be parsed, and it is
listed there by name — a demonstration that the system refuses what it cannot read rather than
guessing is worth more than one where everything is clean.

**What it does not do**: upload from the presenter's laptop through the browser. That is
deliberately post-milestone (R6). If you need a file on the deployment host, put it there the way
the block above does.

### 11.8 Shut down

```
make dev-down
```

Removes the containers **and their volumes** (`down -v`), so the next `make dev-up` starts from
empty and the fixtures need reseeding. That is usually what you want between demos.

---

## Appendix A. Routes that left in 0.7.7, for a script that called 0.7.6

Each route below is gone from 0.7.7. A script that called it uses the route in the second column; where
the second column says "Gone", nothing replaces it. The list is the owner's final list of routes that
left, written here from the copy of it kept with the specification, and a test fails if the two differ.
(The 0.7.6 to 0.7.7 count of 602 to 542 also includes routes that were merged earlier in the build and
are not in this list.)

<!-- api-leaving:begin -->
| Called in 0.7.6 | In 0.7.7 | Why |
| --- | --- | --- |
| `DELETE /v1/admin/cases/{case_id}` | Use `DELETE /v1/investigations/{investigation_id}` | Merged into another route |
| `GET /v1/admin/cases/{case_id}/author-candidates` | Use `GET /v1/investigations/{investigation_id}/author-candidates` | Merged into another route |
| `PUT /v1/admin/cases/{case_id}/authors/{account_id}` | Use `PUT /v1/investigations/{investigation_id}/author/{account_id}` | Merged into another route |
| `GET /v1/admin/connections` | Use `GET /v1/ingest/connections` | Merged into another route |
| `GET /v1/admin/dashboards` | Gone | The old outside reporting went |
| `POST /v1/admin/dashboards` | Gone | The old outside reporting went |
| `GET /v1/admin/dashboards/sign-in` | Gone | The old outside reporting went |
| `DELETE /v1/admin/dashboards/{client_id}` | Gone | The old outside reporting went |
| `GET /v1/admin/dashboards/{client_id}` | Gone | The old outside reporting went |
| `GET /v1/admin/dashboards/{client_id}/cases` | Gone | The old outside reporting went |
| `PUT /v1/admin/dashboards/{client_id}/cases` | Gone | The old outside reporting went |
| `POST /v1/admin/geospatial/build-basemap` | Gone | Nothing called it, so it went |
| `GET /v1/admin/link-types` | Gone | Nothing called it, so it went |
| `POST /v1/admin/link-types/retire` | Gone | Nothing called it, so it went |
| `POST /v1/admin/link-types/{proposal_id}/promote` | Gone | Nothing called it, so it went |
| `POST /v1/admin/link-types/{proposal_id}/reject` | Gone | Nothing called it, so it went |
| `PUT /v1/admin/schedules/{recipe_id}` | Use `PATCH /v1/datasets/{dataset_id}/ingest/recipes/{recipe_id}/schedule` | Merged into another route |
| `POST /v1/admin/schedules/{recipe_id}/pause` | Use `POST /v1/datasets/{dataset_id}/ingest/recipes/{recipe_id}/schedule/pause` | Merged into another route |
| `POST /v1/admin/schedules/{recipe_id}/resume` | Use `POST /v1/datasets/{dataset_id}/ingest/recipes/{recipe_id}/schedule/resume` | Merged into another route |
| `POST /v1/admin/schedules/{recipe_id}/run` | Use `POST /v1/datasets/{dataset_id}/ingest/recipes/{recipe_id}/run` | Merged into another route |
| `GET /v1/admin/schedules/{recipe_id}/runs` | Use `GET /v1/datasets/{dataset_id}/ingest/recipes/{recipe_id}/runs` | Merged into another route |
| `GET /v1/admin/screening-lists` | Use `GET /v1/screening-lists` | Merged into another route |
| `POST /v1/admin/screening-lists` | Use `POST /v1/screening-lists` | Merged into another route |
| `POST /v1/admin/screening-lists/{list_name}/refresh` | Use `POST /v1/screening-lists/{list_id}/refresh` | Merged into another route |
| `PUT /v1/admin/screening-lists/{list_name}/schedule` | Use `PUT /v1/screening-lists/{list_id}/schedule` | Merged into another route |
| `GET /v1/datasets/{dataset_id}/release/file` | Gone | Nothing called it, so it went |
| `GET /v1/ingest/packs` | Gone | Nothing called it, so it went |
| `GET /v1/investigations/{investigation_id}/dossier/documents/{document_id}` | Gone | Nothing called it, so it went |
| `POST /v1/investigations/{investigation_id}/ingest/candidates/{candidate_id}/reject` | Gone | Nothing called it, so it went |
| `POST /v1/investigations/{investigation_id}/ingest/extract` | Gone | Nothing called it, so it went |
| `POST /v1/investigations/{investigation_id}/link-types/promotable` | Gone | Nothing called it, so it went |
| `POST /v1/investigations/{investigation_id}/links/{edge_id}/events/documents` | Gone | Nothing called it, so it went |
| `POST /v1/investigations/{investigation_id}/links/{edge_id}/events/{event_id}/candidates/{candidate_id}/accept` | Gone | Nothing called it, so it went |
| `POST /v1/investigations/{investigation_id}/links/{edge_id}/events/{event_id}/candidates/{candidate_id}/reject` | Gone | Nothing called it, so it went |
| `POST /v1/investigations/{investigation_id}/links/{edge_id}/events/{event_id}/extract` | Gone | Nothing called it, so it went |
| `POST /v1/investigations/{investigation_id}/nodes/{node_id}/retract` | Gone | Nothing called it, so it went |
| `POST /v1/investigations/{investigation_id}/ownership/{node_id}/canvas` | Gone | Nothing called it, so it went |
| `GET /v1/investigations/{investigation_id}/probable-matches/updated` | Gone | Nothing called it, so it went |
| `GET /v1/investigations/{investigation_id}/reports/feed` | Gone | The old outside reporting went |
| `GET /v1/investigations/{investigation_id}/resolution/explain/{cluster_id}` | Use `GET /v1/investigations/{investigation_id}/clusters/{cluster_id}/explained` | Merged into another route |
| `POST /v1/investigations/{investigation_id}/resolution/link` | Use `POST /v1/investigations/{investigation_id}/matches/confirm` | Merged into another route |
| `POST /v1/investigations/{investigation_id}/resolution/split` | Use `POST /v1/investigations/{investigation_id}/matches/not-the-same` | Merged into another route |
| `POST /v1/investigations/{investigation_id}/rules/import` | Gone | Nothing called it, so it went |
| `POST /v1/investigations/{investigation_id}/rules/sentence` | Gone | Nothing called it, so it went |
| `POST /v1/investigations/{investigation_id}/views/{view_id}/share` | Gone | Nothing called it, so it went |
| `GET /v1/me/exports` | Gone | Nothing called it, so it went |
| `GET /v1/me/exports/{export_id}` | Gone | Nothing called it, so it went |
| `GET /v1/me/welcome` | Gone | Nothing called it, so it went |
| `GET /v1/models/engines` | Use `GET /v1/investigations/{investigation_id}/models/engines` | Merged into another route |
| `GET /v1/openapi.json` | Use `GET /v1/admin/api-reference` (administrators only) | Merged into another route |
| `GET /v1/studio/screening-lists` | Use `GET /v1/screening-lists` | Merged into another route |
| `POST /v1/studio/screening-lists` | Use `POST /v1/screening-lists` | Merged into another route |
| `GET /v1/studio/screening-lists/{list_id}/imports` | Use the `GET /v1/screening-lists` list; a list's imports have no route of their own | Merged into another route |
| `POST /v1/studio/screening-lists/{list_id}/refresh` | Use `POST /v1/screening-lists/{list_id}/refresh` | Merged into another route |
| `PUT /v1/studio/screening-lists/{list_id}/schedule` | Use `PUT /v1/screening-lists/{list_id}/schedule` | Merged into another route |
| `POST /v1/submissions/{item_id}/reject` | Use `POST /v1/investigations/{investigation_id}/submissions/{item_id}/reject` | Merged into another route |
<!-- api-leaving:end -->
