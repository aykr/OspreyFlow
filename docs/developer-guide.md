# OspreyFlow — Developer Guide

The service is an open-source intelligence mapping platform for crime analysis, anti-money-laundering,
fraud detection, and event monitoring and alerting.

For data engineers: the people who bring data into the service. It covers the Ingest Studio from a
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

**Version 1.64** · 2026-12-22 · For OspreyFlow v0.7.6 · Issued

| Version | Date | What changed |
| --- | --- | --- |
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

![Level 0: the people who use the service, its three tiers joined by four ports, and the identity provider, reporting, data in and the optional outside services beside it](images/architecture/level-0.svg)

The [architecture guide](architecture-guide.md) has the level 1 diagram, with the technology in each
component, and every interface with what crosses it.

Three tiers. What passes between the Conduit and the graph store, the analytics store, graph algorithms and the model engines crosses one of four typed ports, below; the media store, the recognition pass and the search index's feed each have a narrower one beside them. The relational store (the audit table and the export ledger), the working-set store and the search index are not behind a port.

| Tier | What it is |
| --- | --- |
| **The Glass** | The browser pages, with four places: the Glass, the Ingest Studio (shown to anyone holding `edit_pipelines`), Rules and alerts, and Admin |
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
| `edit_pipelines` | Open the Ingest Studio; make and edit pipelines |
| `verify_pipelines`, `publish_pipelines`, `run_pipelines`, `schedule_pipelines` | Verify, publish, run and schedule them |
| `add_ingest_files` | List and upload source files |
| `read_held_rows`, `decide_held_rows` | See, release and reject rows a rule held (the Data Engineer's alone: an Analyst holds neither) |
| `read_data_feeds`, `operate_schedules` | See what feeds a case; Admin → Operations |
| `load_screening_lists`, `deploy_rules`, `read_rule_audit`, `read_alert_queue` | Screening lists and the rules that judge loads |
| `create_case`, `work_cases`, `investigate`, `run_analysis`, `read_reports` | Work in cases alongside analysts |

It also carries `revert_loads`, for reverting a load (section 6.4). It attaches rules to a pipeline (section 3.8a) but does not write them: a rule written as a
sentence needs the analyst's `keep_watches` as well as `deploy_rules`, so an analyst writes it in
Rules and alerts. It does **not** hold `edit_graph`, `confirm_inferred`, `extract_files`, `resolve_entities`,
`export` or `read_report_feed`: those are the Analyst's and Reports Viewer's. An administrator can
grant any single right on its own.

## 3. The Ingest Studio

The Studio is one of the four places (key `I`), named **Load data** on the screen. It works for one **dataset** at a time, shown on
the dataset line ("Dataset ‹name›", with **Change dataset** and **Who can work on it** beside it), and is reached for a case: the
context banner says "You are in the Ingest Studio", and **← Back to case ‹name› in the Glass** returns to it. A menu down the left is
headed **Load data** and has seven numbered sections, each a link to its first page on the same dataset; only the open section lists
its pages. A strip, "Load data, in order:", repeats the seven as links, and a short guide under it says what the open step is for and
links to the next.

| Section | Its pages |
| --- | --- |
| **1 Domain model** (*What a dataset holds*) | **The model**: the POLE core and the packs over it (section 3.3); **Proposals and versions**: the link types analysts proposed, to accept into the draft or decline (section 7.8), and the model's versions |
| **2 Data sources** (*Where data comes from*) | **Sources**; **Connect a source**; **Cloud storage and other services**; **A source and its settings**; **Profile of a source**; **Markings and handling codes** (section 3.4) |
| **3 Data mappings** (*Map, test and set rules*) | **Dataset map**; **Pipeline editor** (guided or expert); **Test before loading**; **Load rules** (one pipeline's rules, chosen first). Dataset-wide load rules come in a later release |
| **4 Lists** (*Reference and screening*) | **Reference lists** and **Screening lists** (section 8) |
| **5 Runs and schedules** (*Load, undo, release*) | **Runs**; **One run, and undoing it**; **Run now and schedules**; **Releases**; **Publish and export** (section 3.9) |
| **6 Data submissions** (*From analysts' cases*) | **Review submitted data** (section 1.1); **Promotions from cases** sent before submitted data began; **Drawn merges** (section 7.8) |
| **7 Provenance reports** (*Where it all came from*) | The dataset's **Provenance report**: its sources, changes and runs |

**Where each step stands.** A status under some section names says where it stands, from what the page read and nothing else:
**Done** for a live domain model, a deployed pipeline or a run; what was read and found none is **Not started**, or, where the demo
seed's load is on record, **Loaded by the demo seed** (below); what could not be read, or was not read because you do not hold its
right, is **Not known**, never *Not started*.

**The demo seed's load.** A dataset the demo seed loaded (`ospreyflow demo add`, the HMP and Ledger packs)
has a load on record, so Load data says so beside its state line to a holder of Edit pipelines: "Loaded by
the demo seed on 9 December 2026: 1,203 items and 2,210 links.", or with more than one "Loaded by the demo
seed 2 times, last on ‹day›: …", the last load's own counts, never a sum. The counts are said only to a
reader who may see every marking the seed wrote; to anyone else the sentence ends at the date. A seed run
that added nothing records no load (spec 09, §1.2).

**A recipe** is what a pipeline is stored as: a declarative YAML description of how one source
becomes part of the dataset's graph. What it loads goes into the dataset. **Releases** move a
dataset's definitions (its domain model, pipelines and reference lists, never data, credentials,
membership or owners) between environments as YAML, with `ospreyflow release export` and
`import --dry-run` (the administration guide, section 8), or Load data › Runs and schedules › *Publish and export*.

### 3.1 Pipelines

![The dataset map in Data mappings: the sources, the pipelines and the domain model on one page, with the Detail panel](images/developer/01-studio-pipelines.png)

*Prototype screen: the released screen replaces it.*

**Name the pipeline** and choose **New pipeline**. Each existing pipeline is listed with its version
and status (draft, published or flagged), and **Open** takes you to it, with its drawer beside it.

### 3.2 The steps of a pipeline

![The Pipeline editor: sources, transformations and targets on one canvas, with the steps beside it](images/developer/02-pipeline-canvas.png)

*Prototype screen: the released screen replaces it.*

A pipeline is a chain of steps, each with one job:

| Step | What it does |
| --- | --- |
| **Domain model** | What the data means: the core model, and the packs it adds. Exactly one, at the root |
| **Source** | The registered source or file, its handling marking and its legal basis |
| **Staging steps** | Optional: shape the rows before they are mapped (section 3.4a) |
| **Profile** | What the source holds, column by column |
| **Map** | How one row becomes entities and links |
| **Extract** | Optional: finds entities in the text of Documents a map made |
| **Enrich** | Optional: geocodes places — the local gazetteer first |
| **Load** | Writes into the dataset. It has no settings |

- **+ Source** adds another whole source → profile → map → load chain. Each source is its own
  load, revertible on its own, and inherits the first source's marking and legal basis.
- **+ Extract** and **+ Enrich** go after the last map. **Remove selected** never removes the
  domain model.
- Every change is saved as you make it. A pipeline with a cycle, a second domain model, a source
  that reaches no load, or an extract not fed by a map is refused, in words, before it is saved.
- **The expert steps**, a **SQL transform** and a **Fuzzy match** (section 3.4b), are offered by
  **+ Step** in expert mode only, and only to a holder of `write_sql_transforms`, a right no
  built-in role holds and an administrator gives on its own. Guided mode shows them read-only
  ("Expert step, read-only here"). **Show YAML** opens the pipeline as YAML.

### 3.3 Domain model

![Load data › Domain model: the live version, the draft and the diagram](images/developer/03-domain-model.png)

*Prototype screen: the released screen replaces it.*

Every dataset has one **domain model**: the **POLE core** (people, objects, locations, events,
organisations) and the packs over it. Load data › Domain model › The model shows it ("Domain model for ‹dataset›").
Its packs:

| Pack | Adds |
| --- | --- |
| Bespoke POLE | The core only |
| Financial fraud and AML (FIBO) | Account; registered at, beneficial owner of (with a percentage and nature), controls, holds account |
| Crime case analysis (NIEM) | Incident (name, category: assault, disorder, find or other; item; when); used as, role in — each with a required role; shared a cell with (cell, dates), co-defendant of (case reference), in conflict with (reason, dates), visited (in person or video, dates) |
| Cyber threat analytics (STIX 2.1) | ThreatActor, Campaign, Malware, Vulnerability, Infrastructure; attributed to, targets, indicates, compromises |

A pack only adds types, or widens which types a link may join; it cannot change the core.

**Draft and live.** A dataset's model has a draft and a live version, changed under
`edit_target_model` (the Data Engineer holds it; the API is in section 9.1): a draft is edited, its
impact read, then **made live**, and a live version can be reverted. A composite's model is never made
live. **The first *Make live* in an environment asks who answers for the dataset**: people, a team, or
both, as Admin → System allows, never a service account. It refuses to go live without them ("who
answers for this dataset?"), makes the dataset's own case, named for it, and makes them its
Authors. *Coming:* a *Make live* screen in the Studio; until then the route is the way.

### 3.4 Sources and connectors

![A source and its settings: where the data comes from, its marking and how often it refreshes](images/developer/04-source.png)

*Prototype screen: the released screen replaces it.*

A source answers three things before anything else can happen:

1. **Where the data is**: a file from the ingest folder, a file from your computer (uploaded into
   the folder for you), one already on the server, or a connection (below).
2. **Its handling marking**: the classification and handling code everything from it will carry. A
   classification left blank is recorded as the scheme's lowest level, and the screen says so.
3. **Its legal basis**: the power or consent the data is held under.

**Connect a source** (Load data › Data sources) opens on **Name**, then asks **What kind of source is it?** The kinds are the
connectors the service offers, in groups, some marked "(not yet available)"; **A file from your computer** is one of them, uploaded
into the ingest folder and then chosen as where the data is. The page then asks where the data is, its handling marking, its legal
basis and the units its rows may name, and **Create draft** keeps them as a pipeline's source.

**Cloud storage and other services** lists, read-only, the services your administrator has declared (name and kind) that your
datasets can reach; it shows no address and no key. A service's access key is never shown, here or anywhere: it is set, replaced or
removed in Admin › Connections by a holder of `administer_system` (administration guide), and every use of it is audited without it.
This page has no form. Where no service is declared it says so.

**Sources** lists the dataset's sources and the files in its folder that no source reads yet, in one table: each registered source
with its file, columns (a link to its profile), marking and refresh; each unregistered file marked "Not registered yet" with a
**Register** button. **A source and its settings**, **Profile of a source** and **Markings and handling codes** each open
straight on the dataset's first source, with its record, its profile table or its governance form at once; **Change source**, the
first link on each, lists the dataset's sources to choose another. Nothing is saved until you press **Save**.

**Register a source** (Load data › Data sources › Sources) offers three kinds of read beside files: a **SQL** table (its
columns), an **API** path (where its records are in the answer) and **JSON** (a file pattern and where
its records are). Each read lands as its source's own file under the ingest folder's `uploaded/`
folder, so a pipeline reads it like any file. A connection is
named by an administrator (`/v1/admin/connections`, with a test), and its secret is given to the
Conduit alone (`OSPREY_CONNECTION_SECRET_<NAME>`), never written into a recipe. A connector reaches no
private host, this machine or the cloud's metadata service unless the operator admits that host or
network in `osprey.yaml`'s `connectors.private_hosts` (administration guide, appendix A). A source's
refresh can be paused and resumed. Registering asks for a marking, a handling code, an originator, an owning unit and a legal basis,
and the form says so before you send it: each of those labels reads "(required)". Admin → Connections names a connection of each kind: *Files*,
*SQL database*, *HTTP API* or *JSON files*, with its read-only login and the name of its secret.

**File connectors.** The catalogue lists every kind of source the service is designed for —
communications records, mobile-device extractions, financial records, vehicle and movement data,
generic files, documents and media — and marks each as available or not. Available among them: generic
CSV, call records (day-first dates), cell sites (WGS 84 co-ordinates) and seizure records. A connector
is a small profile file in `connectors/`; adding one needs the Conduit restarted.

### 3.4a Staging steps

Between a source and its map, a pipeline may shape its rows with **staging steps**, each a step of
the pipeline with a drawer of typed settings (no expressions in guided mode): **lookup**, **join**,
**filter**, **derive** (concatenate, split, substring, parse a date, arithmetic, a case-by-case value,
normalise), **union** and **dedupe**. Each drawer shows a **live sample** over the first ten rows of
each source, refused in the same words a save would be, and the Map maps the last step's table,
profiled. A run records each step's counts; *coming:* drawing them on the run's report.

### 3.4b The expert steps

An expert step is for what the guided steps cannot say. Its drawer says "An expert step: it needs the
right to write SQL transforms, and every run report and Test disclose it." Without
`write_sql_transforms` the step is read-only, and a change to it is refused ("…which needs the right
to write SQL transforms (write_sql_transforms), granted by an administrator. The pipeline's other
steps can be edited without it.").

- **SQL transform** asks for a **Step name**, the **Tables it reads**, one **SELECT**, and **What it
  does, in plain words**; **Check SQL** checks it. It runs in a private, locked DuckDB with no file,
  network or temporary folder, one thread, 512 MB of memory and 30 seconds, and returns at most
  1,000,000 rows or 256 MB. What the sandbox refuses is said in words: a SELECT that "reads a file or
  the network, which is disabled by configuration", that "cannot be read as SQL", that "names a table
  or function that does not exist in the sandbox", or more than one statement.
- **Fuzzy match** compares a **Left table** with a **Right table**, each comparison by *Name
  similarity (Jaro-Winkler)*, *Spelling distance (Levenshtein)* or *Exactly the same*, within a
  **Blocking key** (exact, soundex or year), above a **Threshold** (0.85 unless you choose; part of
  the pipeline's version), with a **Column to bring across**. It is always the last staging step, and
  more than a million pairs without a blocking key is refused. It writes an **inferred** `SAME_AS`
  between two elements of the map, never a merge: a person confirms it.

**Disclosed everywhere.** *Test* lists **Expert steps in this test**, each run's report **Expert
steps in this run**, and 4 Runs **Expert steps in this pipeline**, each by its name, what it reads
and its plain words.

### 3.5 Profile

![The profile of a source: each column's type, gaps, distinct values and what it looks like](images/developer/05-profile.png)

*Prototype screen: the released screen replaces it.*

The profile reads up to 10,000 rows (or the whole source, if smaller) and shows, for each column, its
inferred type and how sure that is, how often it is empty, how many distinct values it has, five
sample values, and which known patterns it matches (a phone number, an IMEI, a date…) and how often.
A share is never rounded up to 100% when it is not.

**What will hurt later** names the problems before they reach the graph: mixed date formats, a
timezone that cannot be told, an encoding other than UTF-8, rows with differing column counts, and
apparent duplicates.

Someone not cleared for the source's marking sees the samples' shape only: letters as `A`, digits
as `#`. Map cannot be opened until the profile has run.

### 3.6 Map

![The Pipeline editor, mapping a source to entities and links on the canvas](images/developer/06-mapping.png)

*Prototype screen: the released screen replaces it.*

One row of the source becomes a small graph. **+ entity** adds an entity — first its POLE class,
then its type; **+ link** joins two. The source's fields are listed on the left with a sample of
each; every field not yet used is shown until it is mapped or marked **ignore**.

For each entity:

- **Match on** — the property that identifies it — and whether a row **references an existing**
  entity with that value or **creates a new** one.
- **Properties**: each takes a field, several fields, a fixed value, or a value map, optionally
  through a transform.
- **When**: an element can depend on a field's value.
- **Content this holds**: a Document's text, an image or a video.

For each link: its type, and its time — not recorded, or taken from a column. A link with a time can
mark text a model may later read. A link type is named by its label ("Held at") in the list of links,
the form that makes one, the link's settings and on the canvas; the ontology's key (`HELD_AT`) is what
the recipe stores, never what the Map shows.

**Transforms are Knowledge Adapters, never expressions.** The service has no expression or scripting
language. A transform is one of a fixed set of tested adapters: `msisdn`, `imei`, `imsi`, `email`,
`datetime`, `person_name`, `address`, `iban`, `card`, `coordinate_lon`, `coordinate_lat`,
`geometry_ref`, `polygon_ref`, `grid_ref` and `postcode`. Some take more than one column
(co-ordinates two, a grid reference three). A structured result is bound one part at a time, such as
`person_name(part=family)`. A transform that does not exist yet is a new adapter, written with
golden test cases — not something typed into a recipe.

**Handling and provenance** default from the source; an element may **tighten** its handling, never
loosen it. Data a recipe loads is *asserted* — it came from a source, not a model.

**Refused at save, in words:** a link of a type the ontology marks as probabilistic, `SAME_AS` or
`NOT_SAME_AS` (resolution writes those, never a recipe), an unknown type, a property the ontology
does not have, and a link's model-readable text with no time.

**Save draft** saves the map; it does not verify it.

### 3.7 Load

![Runs and schedules: each load into the dataset, newest first, with its result](images/developer/07-load.png)

*Prototype screen: the released screen replaces it.*

The load writes into the case's dataset. It is **idempotent** — running the same data again adds
nothing new — and every element it writes carries its load's id, so a load can be reverted as a
whole.

A load the demo seed recorded has no steps: its report says "Loaded by the demo seed, not by a pipeline.",
and it is shown only to the people of the unit that seeded it (section 3, *The demo seed's load*).

### 3.8 Verify

![Test before loading: a test reads the source and runs the pipeline without changing the dataset](images/developer/08-verify.png)

*Prototype screen: the released screen replaces it.*

**Verify** is a dry run: nothing is written. It shows, for every type, how many entities and links
the recipe **would create**, how many it **would reference** (existing ones, looked up within the
case's datasets as you), how many rows were deduplicated or rejected, and the graph itself.

Rejections are grouped by cause, naming the adapter and field — never the value. A value the
ontology refuses (a date of birth that is not a date) rejects its row; nothing is silently
changed. **A recipe is published only after it has verified.**

**Verify reads the file a run will read.** A pipeline's source may name its own file (the source's
settings); Verify reads that file, each source's in turn, as the run does, not only the file chosen at
Connect. It records each file it read with a hash of its contents, which **Run now** is held to
(section 3.9). Verify on a published recipe records the file as it is now.

**Alerts this sample would raise.** Beside the rejections, Verify judges the sample with the
pipeline's checks on load (section 3.8a), each rule as its author, as the load would — and lists, for
each alert, the rule, its severity, the entity it names and what a hit would do here: load with an
alert, or hold the rows. Nothing is raised, held or written: the run that does this has no way to
write. It judges only the rows you may read in full, and names only entities the sample shows you.
Some checks cannot be judged in a dry run, and say why: one that reads money movements or counts
events (a dry run makes neither), and one that reads links already in the graph. Those are judged
when the load runs.

### 3.8a Checks on load

![Load rules: what happens to rows that do not fit, and when two records are the same thing](images/developer/13-checks-on-load.png)

*Prototype screen: the released screen replaces it.*

**Checks on load**, a button at the top of a pipeline, chooses which rules judge this source's loads
and what a hit does here. The list holds the case's rules and the whole deployment's that judge data
as it loads, each with its sentence or typology in words, its severity and when it runs.

- **Apply** attaches a rule to this pipeline. Until anyone chooses, every rule of the case judges the
  pipeline's loads, as it always has; once you save, only the rules you attached do.
- **A hit here** chooses what happens: **loads with an alert**, or **holds the rows for review** (they
  wait under Held rows for a reviewer). Holding is offered only for a rule that runs before the load
  commits.
- **A rule for the whole deployment applies to every pipeline**: it cannot be left off, though you may
  make its hits hold here. A rule an analyst keeps for themselves is their own watch, not a check on
  a load, and is not listed.
- A rule waiting for a second person's approval is listed, and runs once approved.

**Save the checks** records your choice, with your name; it is read at every run, scheduled or not,
and when held rows are released. You attach rules here; you do not write them. Rules are written by
analysts in Rules and alerts, as sentences or from templates.

### 3.9 Publish, versions and running

**Publish** commits the recipe to `recipes/<id>.yaml` in the deployment's recipe repository and marks
it published. To change a published recipe, **Reopen for editing** makes a new draft version; a
published version is never edited in place. If the ontology changes under a published recipe, the
recipe is **flagged**, and its scheduled runs stop until it is looked at again.

A publish is refused if a stage cannot run here: an extract library this deployment does not have,
an unknown geocoder, or a handling override with no reason.

**Run now and schedules** (Load data › Runs and schedules) opens on a pipeline, chosen in its **Pipeline** select. For a deployed
pipeline, **Test, then load** tests it (the page of Test before loading) and then loads it, in that order; a refused test stops the
load and says so. Under it are the pipeline's **schedule** (section 6.3) and a link to *External orchestration and quota*. A draft
shows **Deploy** and **Deploy and run now** instead, and a deployed pipeline's **Reopen for editing** makes a new draft version.
**Runs** lists every run, each named by its pipeline and when it started; **One run, and undoing it** opens on the latest run's
record (its counts, who started it, the load it wrote and how to undo it), with **Choose another run** at the top.
**Publish and export** writes a release of the dataset's definitions as files and reads one back in (section 3, *Releases*). A list of
past releases and **Promote to live** come in a later release; **Releases** says so.

**Running a pipeline** loads the source. Every row is staged in the object store first, then the graph is
written, then events go to the analytics database and places to the map. The run's report gives rows
read, rows deduplicated, entities created and referenced, links created, rejections, rows held, and
what the case's rules said. A run is refused if the source is marked above your clearance.

**Run now runs on exactly the file Verify checked.** Before anything is read into a store, the run
checks that each file it would read is the one Verify read, byte for byte. If the file has changed
since ("reports.csv has changed since Verify checked it"), or the run would read another file ("Verify
checked reports.csv; this run would read reports_corrected.csv"), it loads nothing and asks you to run
Verify again. The Run panel therefore takes no file of its own: to load another file, choose it as the
source and verify it. A recipe that no Verify has recorded a file for — one published before this
check, or by the seed of a demonstration pack — runs on its recorded file as before. Scheduled and watched
runs read each new export by design and are not held to it.

**Known limits:** a re-run adds its events to the analytics database a second time (the graph is
unaffected); and loads write one element at a time, so a large source takes a while.

## 4. Files

The Studio's **Files** tab adds images, videos and text files to the case, each becoming a Document
that can be read and extracted from (PNG, JPEG, GIF, WebP, TIFF, HEIC, MP4, MOV, WebM and plain
text). It takes a marking and a legal basis for the files. PDF and Word documents are not read yet.
**Adding files there needs `extract_files`**, which the Data Engineer role does not hold — an
analyst adds them, or an administrator grants the right.

## 5. The ingest folder

The source files a pipeline reads live in the deployment's **ingest folder**
(`components.storage.ingest`). The service only ever **reads** it, except for its `uploaded/` folder,
where files uploaded through the Studio land, under the case's dataset. The Studio lists files
directly in the folder, in `uploaded/`, and in each of the case's dataset folders — never anything
outside the folder, in deeper folders, or hidden.

An upload is refused, in words, if its name has a folder in it, starts with a dot or is over 200
characters; if it is empty, or over the size limit (512 MiB by default); if its kind is not one
the service takes; or if a file of that name is already there — **nothing is ever overwritten**.

## 6. After the load

### 6.1 Held rows

![Held rows (captured before Rules and alerts)](images/developer/11-held-rows.png)

A case's rules judge every load before it commits. A row a rule could not judge is **held**: it
reaches no store until someone decides it, in Rules and alerts's **Held rows** (shared with the
Studio's Runs and schedules, which links to it from a run that held rows), which shows why each row was held. **Release and load** writes it under a new load (it is judged again, and never
held a second time); **Reject** needs a written reason. Listing held rows needs `read_held_rows` and
**deciding them `decide_held_rows`**, the Data Engineer's alone (an Analyst holds neither), each asked
with the dataset's own gate, not a level on a case.

A rule that holds rows is shown as having fired to those who work in Load data, and in the rule audit
(R192). A rule an analyst keeps just for themselves is never named: no held row names it, and the audit
gives no entry of it to anyone but its owner (the owner's R208).

**Row numbers.** The Glass counts rows from 1: the row under the header is row 1, in held rows,
Verify's rejected rows and a source's `row N`. The API and what is stored count from 0: a `row N`
locator, a rejection's or held row's `row_index`, and an alert's `fired_on` `row`. A tool of your
own that shows one of these to a person adds one. Sample rows (`…/map/sample-rows/{row_index}`)
are indexed from 0 too.

### 6.2 Data feeds

![Data feeds: the pipelines that load into this case, and when each last ran](images/developer/10-data-feeds.png)

Beside the case's **Figures**, under **Data feeds**, anyone holding `read_data_feeds` with Viewer on a case sees the
pipelines that load into it,
how they run (by hand or on a schedule), and when each last ran. A run's counts are shown only to
someone cleared for its source.

### 6.3 Schedules and watched folders

A published pipeline can run on a **schedule** — every hour, every day, every weekday, every week, or
a cron expression — in a named time zone (Europe/London by default), never more often than every 15
minutes, since each run is a whole load. The screen previews the schedule in words with its next five
runs.

It can also run when a **file arrives** in its dataset's own folder, matching a pattern such as
`*.csv`: each file is taken once, a minute after it stops changing, one at a time.

Either way it runs **as the person who last set it**, with every check their own run would get. A
run that is refused — they can no longer sign in, have lost the right, are no longer an Editor, or
are cleared below the source — tells them on their alerts; **three refusals in a row pause it**.
Admin → Operations lists every one, and Load data › Runs and schedules › Runs every one of the dataset's.

**Where people sign in with Entra ID** (a deployment on a shared platform), a schedule or watched
folder runs as the person who set it only while they have used the service within the last 24 hours.
Otherwise each slot is refused, in those words, and runs at its next slot after they sign in; such a
refusal never counts toward the three that pause a schedule (administration guide, §6a.7).

### 6.4 Reverting a load

Every element a load writes carries its load's id, and reverting a load hides all of them from every
read without deleting anything. Load data › Runs and schedules › **One run, and undoing it** shows a holder of `revert_loads` the command
that reverts a run's load, to run on the deployment's host:
`python -m scripts.seed_internal <pack> --revert-load <load id> --reverted-by <your username> --stop-api`.
*Coming:* a revert button on the screen.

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
what it would do, then "Its items are withdrawn and kept in the audit." Both need `investigate`, so a
Reports Viewer does neither. A composite case's layer is never merged, only deleted. Nothing deletes a
layer on its own. Admin → Datasets' screen offers both as a dry run, and after the delete's dry run
an administrator may delete the layer there too (section 9.1); the merge is done only here.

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

## 8. Screening lists

Sanctions, PEP and adverse-media lists are kept beside the graph, not in it, deployment-wide. In the
Studio, **Lists › Screening lists** imports a list once for the deployment through a template for
its publisher's format, each import that changes its rows a new version, refreshed by hand or on a
schedule (`load_screening_lists`); each dataset then **subscribes** to the lists its rules read
(`add_ingest_files`). A list of real people is refused unless this device's real-data exceptions name
it. How a list raises alerts, through a rule on a screening list and when the list changes, is in the user guide, sections 7.4 to 7.6 and 7.10. A list can also be loaded,
whole, from a YAML file on the server:

```
python -m scripts.load_screening_list <file.yaml>
```

The file names the list, whether it is synthetic, and its entries — each with an id, a listing
(`sanction`, `pep` or `adverse_media`), an entity type (Person or Organisation), a name, and
optionally a date of birth and country. **A list of real people is refused** unless the deployment's
local real-data exceptions name its dataset. A match reaches the graph only as a scored, inferred
`SAME_AS`, for a person to confirm.

## 9. Interfaces

### 9.1 The API

Every route is under `/v1`; a case's routes are under `/v1/investigations/{investigation_id}`. Load
data's routes (the ingest folder, pipelines, their runs and schedules, and a dataset's loads) are a
dataset's, under `/v1/datasets/{dataset_id}`, never a case's: they ask no level on a case but the
dataset's own gate, which lets in a dataset of your unit, or the one a case of yours loads into. A
missing right is refused with `403` and the right's name; a case you have no level on, or a dataset
the gate does not let you into, answers as if it did not exist.

**The OpenAPI document** describes every route: `GET /v1/openapi.json` at the deployment's own address,
signed in like every other route. Its `info.version` is the release the deployment runs (for example
`v0.6.0`, or `dev-<commit>` off a release), the same version Admin → System shows.

| Method and path | Needs |
| --- | --- |
| `GET /v1/ingest/connectors`, `/v1/ingest/packs`, `/v1/ingest/transforms` | Signed in |
| `GET`, `POST /v1/datasets/{dataset_id}/ingest/source-files` | `add_ingest_files`, the dataset's own gate |
| `POST /v1/datasets/{dataset_id}/ingest/recipes`; `PATCH`, `GET …/ingest/recipes/{recipe_id}`; `GET …/ingest/recipes` | `edit_pipelines`, the dataset's own gate |
| `PUT /v1/datasets/{dataset_id}/ingest/recipes/{recipe_id}/pipeline` | `edit_pipelines`, the dataset's own gate |
| `GET /v1/datasets/{dataset_id}/ingest/recipes/{recipe_id}/profile` | `edit_pipelines`, the dataset's own gate |
| `PUT …/row-template`; `GET …/map/sample-rows/{row_index}`; `POST …/map/handling-preview` | `edit_pipelines`, the dataset's own gate |
| `POST /v1/datasets/{dataset_id}/ingest/recipes/{recipe_id}/verify` | `verify_pipelines`, the dataset's own gate |
| `POST /v1/datasets/{dataset_id}/ingest/recipes/{recipe_id}/publish`; `POST …/versions` | `publish_pipelines` / `edit_pipelines`, the dataset's own gate |
| `POST /v1/datasets/{dataset_id}/ingest/recipes/{recipe_id}/run`; `POST /v1/datasets/{dataset_id}/loads` | `run_pipelines`, the dataset's own gate |
| `PATCH …/schedule`; `POST …/schedule/pause`, `…/resume`; `POST /v1/ingest/schedule-preview` | `schedule_pipelines` (a pipeline's, the dataset's own gate) |
| `GET /v1/datasets/{dataset_id}/ingest/recipes/{recipe_id}/runs` | `run_pipelines`, the dataset's own gate |
| `GET …/data-feeds` | `read_data_feeds`, Viewer |
| `GET /v1/datasets/{dataset_id}/loads`, `GET …/loads/{load_id}` | `edit_pipelines`, the dataset's own gate: the dataset's loads, each with its steps, or, for a load the demo seed recorded, its `seed` (`name`, `items`, `links`, `withheld`): the counts are null and `withheld` true unless the reader may see every marking the seed wrote |
| `GET /v1/datasets/{dataset_id}/held-rows` | `read_held_rows`, the dataset's own gate |
| `POST …/ingest/recipes/{recipe_id}/held-rows/release`; `POST /v1/datasets/{dataset_id}/held-rows/reject` | `decide_held_rows`, the dataset's own gate (the release also the loader's role) |
| `GET /v1/admin/schedules` and its actions | `operate_schedules` |
| `POST …/connection-strength`; `POST …/rarity` | `investigate`, Viewer: strengths and rarity over the working set, as the reader |
| `GET …/strength-influencers` | `investigate`, Viewer: the legend and the case's override |
| `PUT …/strength-influencers` | `investigate`, Author: the case's override |
| `GET`, `POST /v1/strength-influencers`; `POST /v1/strength-influencers/{version}/approve`, `…/send-back` | `manage_strength_influencers`; never the proposer's approval |
| `GET`, `POST …/views`; `GET …/views/{view_id}`; `POST …/views/{view_id}/share`; `DELETE …/views/{view_id}` | A level on the case to list and open; `investigate` to save, share or delete, and only the view's creator shares or deletes it |
| `GET …/boards` and a board's reads, its matches, pictures and `…/drawn-watches` | `investigate` |
| `POST …/boards`, a board's share and delete, `…/items`, `…/links`, `…/layout`, its matches and pictures | `submit_data` and `investigate`; only the board's creator draws |
| `POST /v1/drawings`; `POST /v1/datasets/drawn` | `create_case` (a drawing also `submit_data` and `investigate`) |
| `GET …/boards/{board_id}/promotions` | as a board's reads |
| `GET /v1/datasets/{dataset_id}/promotions`, `…/promotions/{promotion_id}`; `POST …/promotions/{promotion_id}/decision` | `review_promotions`; deciding, one of the dataset's Authors, never the promotion's sender |
| `GET /v1/datasets/{dataset_id}/removed-cases`; `GET …/layer-merges/{grant_id}` | one of the dataset's Authors (owning needs no right) |
| `POST …/removed-cases/{case_id}/merge-sheet`; `POST`, `DELETE …/layer-merges/{grant_id}` (merge, cancel); `POST …/removed-cases/{case_id}/delete/dry-run`; `DELETE …/removed-cases/{case_id}/layer` | `investigate`, as one of the dataset's Authors |
| `GET …/map/gazetteers` (the gazetteers a case's map searches, by name); `PUT`, `DELETE /v1/datasets/{dataset_id}/gazetteers/{gazetteer_id}` (a gazetteer of the dataset's own unit, its places copied in) | `investigate`; adding and removing, `run_pipelines` |
| `POST /v1/admin/datasets/{dataset_id}/cases/{investigation_id}/delete` | `administer_system`, within the dataset's own unit (another unit's administrator is answered as for no such dataset) |
| `GET …/link-types`; `POST …/link-types/promotable` | `investigate` |
| `POST …/link-types`; `POST …/link-types/{proposal_id}/withdraw` | `propose_types`, Editor |
| `GET /v1/datasets/{dataset_id}/model/proposals`; `POST …/proposals/{proposal_id}/accept`, `…/decline` | `accept_types`, behind the dataset's own gate |
| `GET /v1/datasets/{dataset_id}/model`; `POST`, `PUT`, `DELETE …/model/draft`; `…/impact`; `…/make-live`; `…/revert` | `edit_target_model`, behind the dataset's own gate |
| `GET /v1/alerts/{alert_id}` | `read_alert_queue` and Rules and alerts's own gate (403 `place_required` without it): an alert's own address, answered as a missing alert to anyone who may not open its case |
| `GET …/ownership/{node_id}`; `POST …/ownership/{node_id}/canvas` | `trace_ownership` |
| `GET /v1/admin/people/{user_id}/ownership` | `manage_people` |
| `GET`, `POST /v1/admin/connections`; `POST …/connections/{id}/test`; `GET /v1/ingest/connections` | `administer_system`; the last `add_ingest_files` |
| `/v1/studio/screening-lists` and its refresh, imports and schedule | `load_screening_lists` |
| `…/screening-subscriptions` | `add_ingest_files` |
| `PUT /v1/admin/datasets/{dataset_id}/owners`; `…/promotion-policy`; `GET`, `PUT /v1/admin/settings/dataset-owners` | `administer_system` |
| `/v1/admin/models` and its engines, keys, limits, tests, defaults, usage and history | `manage_models` |
| `/v1/admin/maps` and its providers, keys, default, areas, schedule, prefetch and history | `manage_geospatial` |
| `GET /v1/grading-scheme` | Signed in |
| `GET /v1/me/rights` | Signed in: your own rights |
| `GET /v1/openapi.json` | Signed in: the OpenAPI document |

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
