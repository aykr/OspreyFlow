# OspreyFlow demo reference

What each demonstration holds and how far it is built, the demo accounts, the other scenarios, the
demo datasets, and the commands a presenter runs between rehearsals.

The guides themselves are:

- [Prison Intelligence, the full tour](../../DEMO_GUIDE.md), Part 1 of the demo
  guide;
- [Public money](public-money.md), a council follows one phone number;
- [Operation Ledger](operation-ledger.md), one suspicious report becomes a named owner;
- [Cyber intrusion](cyber-intrusion.md), from one night-time connection to the named actor.

The section numbers below are the ones the demo guide's Part 2 had, so an older reference to "§8c"
or "§6" still finds its place.

---

## 0. System requirements

**Minimum: 16 GB system RAM, with the Docker Desktop VM allocated 10GiB of it** (Docker Desktop,
Settings, Resources, Memory). **32GiB total system RAM is the comfortable floor**, not the minimum:
16 GB leaves the remaining 6GiB to cover macOS and Docker Desktop's own overhead, the Conduit, the
pages service and a browser tab showing them, which is tight rather than comfortable. Both numbers
come from measuring this stack directly, not from a vendor specification: ArcadeDB alone peaked at
7.75GiB in a demo rehearsal, and the 10GiB VM floor covers that with headroom. The Docker Desktop
VM's default allocation on a typical machine, 8GiB, is not enough headroom to run reliably: it was
measured as repeated out-of-memory kills before the VM allocation was raised.

**The containers a demo needs: ArcadeDB, Postgres, Valkey, MinIO.** Plus the Conduit (`uvicorn`, a
host process) and the pages service (`apps/pages`, also a host process). `make dev-up` starts three
more, **Ollama, LiteLLM and speaches, and none of the three is required for either acceptance
scenario** (`08_ACCEPTANCE_SCENARIOS.md`'s own A1 to A15 and B1 to B21, checked directly: neither
calls `ModelPort` anywhere; both fixtures are built entirely through structured recipe or CSV
ingest, never free-text extraction). Stopping all three after `make dev-up` (`docker stop
compose-ollama-1 compose-litellm-1 compose-speaches-1`) does not affect either scenario and
meaningfully reduces the memory a demo needs.

**What is unavailable without Ollama and LiteLLM:** free-text entity extraction ("ingest a witness
statement, extracted entities appear as `inferred` with correct source spans"), which is built and
demonstrable through the API, and anything built on top of it. Neither of the two acceptance-scenario
demo cases in §1 needs it. `speaches` (speech to text) is not used anywhere in this codebase's own
routes or either scenario; nothing is lost by leaving it stopped.

---

## 1. What each demonstration holds

Every demonstration below has a **distribution class** (`06_DECISIONS.md` ADR-035): `shipped` means
it is allowed inside an artefact given to a customer or tester; `internal` means it must never leave
this project, in any form, at packaging time. Both are enforced mechanically: the fail-closed
registry `scripts/demo_registry.py` names every demonstration and its class, and the packaging gate
refuses an internal demonstration's data in any built artefact. The installable **demo packs** are
listed by `python -m scripts.demo_packs`. Every demo pack but PaySim is seeded from code in this
repository; PaySim is a download, checked by size and SHA-256, that never travels inside an artefact
(`06_DECISIONS.md` ADR-114 Amendment 1).

Which guide to follow is the demo guide's §1 table. This one says what each holds.

| Demonstration | Distribution | State | What it shows |
| --- | --- | --- | --- |
| **Scenario A, steps A1 to A11** (HMP fixture) | `shipped` | **Built and exit-verified** by the automated performance, keyboard and map checks and the acceptance-scenario test suite. Which sub-steps have been driven through a browser, and which have not, is recorded in an internal rehearsal log | Timeline, map, cross-filtering, boundary and site-grid filters, the weekend and time-of-day findings, the site hotspot (§4) |
| **The Ingest Studio**, Connect to Publish (CDR fixture) | `shipped` | **Built and exit-verified** | Onboarding a new source without touching the ontology: profiling, row-template mapping, dry-run verify, publish with versioning |
| Scenario A, A12 (Clique Metric) | `shipped` | **Built and verified through a browser**: computed and ranked after a real keyboard-driven expansion | Ranking the insular subgroup |
| Scenario A, A13 to A15 (assessment, export) | `shipped` | **Built; partly verified through a browser**: the assessment composer opens from the Inspector and the export drawer offers all three kinds, both asserted live. Submitting a judgement end to end, and the S2-marked item's blocked-then-justified path, are not yet walked through a browser | Recording a judgement; an export refused with every reason named |
| Scenario B (comms and identity pivot) | `shipped` | Partly built; the remaining work is split by ADR-022 | |
| **Extraction and entity resolution** | `shipped` | Built, **API only** | Demonstrable to engineers through the API; there are no screens yet |
| **Fixture Corp** (Scenario C: a synthetic corporate-email network, AMLSim-*shaped* generator) | `shipped` | **Built** (`scripts.seed_fixture_corp`): its four ADR-035 §C5 properties are **verified structurally** (`tests/scenarios/test_fixture_corp_shape.py`), and moving the resolution threshold is verified through a browser. Every Person and Organisation carries a searchable identifier (§6). It is the narrower property fixture, not the 150-employee corporation the Scenario C script describes (§6) | Resolution at three thresholds, fraud rings for community detection, the pathfinder (§6) |
| **Operation Ledger** (preventive AML: structuring ring, onboarding screened before commit, ownership through a trust) | `shipped` | **Built and walked live** (`scripts.seed_ledger_fixture`; ADR-109, ADR-113). The case opens on a finished example (a purpose and question, a sketch, a saved connection and a published dossier), walked by `steps/operation-ledger.json`. **The monitoring week** (ADR-108 Amendment 5): the seed also writes the bank's next weekly export out of sight and subscribes a synthetic UK Sanctions List (FCDO format; ADR-133 Amendment 6); three mid-demo commands copy files only and leave the Conduit running (`python -m scripts.seed_internal ledger --release-week-2`, `--release-list-update`, `--reset-week-2`). The week's live walkthrough is not yet recorded | Alerts explained in words, ownership traced, a published dossier; the monitoring week's four alerts. [The guide](operation-ledger.md) |
| **Public money** (a council's counter-fraud demonstration: a tip-off, a ring of applicants, an undeclared interest, invoices split under a signing limit) | `shipped` | **Built** (`scripts.seed_public_money`; the generator is `packages/demo_fixtures/public_money.py`), checked without a stack by `tests/demo_fixtures/test_public_money.py`; two mid-demo commands copy files only (`python -m scripts.seed_internal public-money --release-next-month`, `--reset-next-month`). **Live walkthrough not yet recorded** | One phone number followed to a ring, its owners and an insider; a rule that catches next month's case. [The guide](public-money.md) |
| **Prison Intelligence Dataset (synthetic)** (a fictional prison's records, loaded through the Ingest Studio from source files by twenty-two recipes; every element is OFFICIAL but chapter 12's, which is PUBLIC (R49)) | `shipped` | **Built** (`scripts.seed_pid`; ADR-127 Amendments 23, 30 to 32 and 41): seeded, as the demo data engineer, with `ospreyflow demo add prison-intelligence`, which prints and checks the demo's numbers as it finishes, once `components.post_ingest_resolution: false` is set in the deployment's `osprey.yaml` and applied with `ospreyflow apply` (an install that chooses the demo pack writes it itself; `demo add` refuses while it is on, as do the reset and `--release-batch-2`; ADR-127 Amendment 46). Restored between rehearsals with `python -m scripts.seed_internal prison-intelligence --reset-live --stop-api`. Two mid-demo commands leave the Conduit running: `--release-batch-2`, which lists chapter 9's three files (the second seized-phone batch, the week's visit bookings and the PIN first contacts), and `--publish-reports-fallback`, which publishes chapter 4's reports pipeline from its committed file and loads nothing (*Intelligence reports*, then *Report incidents*, are still run from the Studio). **Chapters 9 to 11, the monitoring chapters** (§8c): chapter 9's three alerts, chapter 10's closes, a weekly alert trend and the monitoring figures; chapter 11's carries the first alert, still open. **Chapter 12** (§8d): throw-overs tied to vehicles and people seen on cameras, loaded last by `--release-chapter-12` and three paused watches. Retire the rehearsal's rule before the next run: the reset cannot | Data feeds with each source's last run, the live reports load, chapter 9's three alerts. [The full tour](../../DEMO_GUIDE.md) |
| **Prison Intelligence Dataset: scale cohort (synthetic)** (3,000 prisoners and 30,000 links across six establishments, written straight from the generator's plan; every element is OFFICIAL) | `shipped` | **Built** (`scripts.seed_pid_scale`; ADR-127 Amendment 40): seeded with `ospreyflow demo add prison-intelligence-scale`, into its own case, which reads only that dataset. The paste list for Add many from a list is `python -m scripts.write_pid_files --out DIR --profile scale`, which writes `scale_cohort_list.txt`. It makes no load record, so the rehearsal reset does not touch it and a second run changes nothing. **Live walkthrough not yet recorded** | Added with all their links, the 3,000 open as a working set of more than 10,000 links, grouped by community |
| **Cyber intrusion (synthetic)** (a fictional threat actor's campaign against a water company, as a STIX 2.1 bundle: its backdoor, two command-and-control servers, indicators and observed traffic; documentation-range addresses only) | `shipped` | **Built** (`scripts.seed_cyber_intrusion`; ADR-138): generated deterministically by `packages/demo_fixtures/cyber_intrusion.py` (the first bundle) and `cyber_intrusion_story.py` (a second bundle part: the phished engineer, the email, the flaw, the named hosts) and seeded with `ospreyflow demo add cyber-intrusion` into its own case, whose domains are STIX whatever starter the install chose; the case opens on a story (a purpose, a question, a saved connection and a published dossier, written by `scripts/seed_cyber_examples.py`). **Live walkthrough not yet recorded** | Threat actor, campaign, malware and infrastructure on the graph; the observed traffic on the timeline. [The guide](cyber-intrusion.md) |
| **PaySim** (6.36 million simulated mobile-money transactions; CC BY-SA 4.0, Lopez-Rojas, Elmir and Axelsson, EMSS 2016) | `shipped`, as a **download** only, never inside an artefact | **Built** (`scripts.seed_paysim`); the demo pack is checked by size and SHA-256 before it is seeded, and carries its licence and attribution | The same views at scale: where to start, and the timeline over every event |
| **VAST Challenge dataset** (generated fixture) | `internal` | Decided (ADR-026); fixture not yet built | See §7 |
| **VAST Challenge dataset** (the published files themselves) | Not admitted, any class | ADR-026: "standing rule 3 is not amended": never in this repository or CI, shaped or verbatim. ADR-138 decision 3 ships only a manifest and a recipe for two challenges (`vast-2012-mc2`, `vast-2008-mc3`), for an administrator's own download into their own deployment (`ospreyflow demo add public`); the data never enters the project | See §7 |

**In short:** Scenario A on the HMP fixture is the demonstration most driven through a browser,
including A12's Clique Metric and the local PMTiles basemap rendering real tiles, both asserted by
automated live specs rather than by eye. An internal rehearsal log has the state of what has, and
has not, been driven through a browser.

### Probable matches (synthetic), with Fixture Corp

Seeded with Fixture Corp (`ospreyflow demo add fixture-corp`, through `scripts.seed_probable_matches`).
Every name, date and address is invented by a seeded generator. Two datasets: **"Probable matches
(synthetic demo)"**, read by its own case and by "Property seizures review (synthetic demo)", and
**"Probable matches, small (synthetic demo)"**, read by one case.

- **The large dataset's own rules** compare family names and given names (Jaro-Winkler), the date of
  birth and the **address**, which its own domain model adds to Person (ADR-021 Amendment 3). Prison
  records and property seizures carry an address; phone subscriber records do not.
- **As seeded, the links are scored with the default weights.** Each band has its examples: probable
  (95% and over, drawn as a dashed link), possible (80% to 95%, found by search alone) and below 80%
  (never shown). "Vance, Ryan" (prison records) and "R Vance" (phone subscribers) score 98.1%;
  "Ryan VANCE" (property seizures, seized at another address) scores 99.97%, the address being the
  one field that lowers him; a namesake born on another day scores 76.6% and is never grouped.
- **Trained figures appear after training** (the prototype shows about 89% and 97%, measured under
  Splink 3.9.9; under Splink 5.0.0 they are a little lower). The large dataset is over the training
  floor (500 records, 10,000 compared pairs). Train the Person weights as one holder of Edit matching
  rules, then publish them as a second (ADR-021 Amendment 2; through the Conduit's routes,
  `POST /v1/datasets/probable-matches/probable-match-rules/Person/training` and `…/{version}/publish`:
  the Domain model page's controls are not built yet). The dataset is scored again in the
  background, and Ryan VANCE moves to **84.6%** (the other address now lowers him by about 3) and R
  Vance to **95.8%**. Each open case reading the dataset says "Probable matches were updated on" that
  day.
- **The small dataset** has 60 records, under the floor: training it is refused with "This dataset
  has 60 of the 500 records needed to train."
- **Two decisions** are in the first case: a pair confirmed the same (added by one analyst, verified
  by a second) and a pair marked not the same, with its reason.

### The walkthrough mode: a complete demo with the reader's own steps left to do

`ospreyflow demo --name <deployment> add prison-intelligence --complete --walkthrough` (or
`--examples-only --walkthrough` on a demo pack already added) plays every worked example **except the
steps Part 1's walkthrough asks a person to do**, so each is there to do: **1.3** the default map is
not made (Make this the default map); **2.2** and **2.4** the domain model's version 4 is not made
(add an entity type and a link type, then Make live); **7.1** the three verified items are not merged
(Dry run, Merge, Reject). Everything the walkthrough only reads is played. The table is
`WALKTHROUGH_LEFT` in `scripts/pid_examples.py`, held to Part 1's headings by a test.

---

## 2. Before you start: minting a token and a JWKS fixture

In the developer guide, §11.0 ([developer-guide.md](../developer-guide.md)), with bringing a demo
environment up by hand. An install made with `ospreyflow install` and a demo pack needs none of it:
Part 1 of the demo guide starts there.

## 3. Bringing up a demo environment

In the developer guide, §11 ([developer-guide.md](../developer-guide.md)): each subsection keeps its
number after the 11 (§3.2 is §11.2, §3.7a is §11.7a), so an older reference still finds its place.

## 4. The Scenario A walkthrough

The analyst-facing narrative, on the HMP fixture. Full step definitions and assertions are in
`08_ACCEPTANCE_SCENARIOS.md`; this is the version to talk through while driving.

**The setting.** A fixed site, a prison, with recorded incidents, movements and associations between
people. The question is whether a pattern exists in where and when things happen, and whether a
particular subgroup is unusually insular.

1. **Seed a working set** from the fixture's person population, and expand into their associations.
   Point out that expansion previews its cardinality before running: the analyst is never surprised
   by ten thousand nodes, and a result that would exceed the working-set cap returns a typed error
   offering ways forward rather than silently truncating.
2. **Open the timeline.** The density strip shows event counts over the period. Brush a range and
   watch the canvas and the map restrict to it. Switch to the cyclical weekday-by-hour view: this is
   where the weekend and time-of-day findings become visible, and it is the most persuasive single
   moment in the demo.
3. **Open the map.** The basemap is OpenStreetMap built locally to PMTiles: no account, no key, no
   network at run time, which is worth saying aloud to anyone who has sat through a demo that died on
   an expired API key. Attribution and licence render with the layer and travel onto exports.
4. **Draw a boundary filter** on the map and watch the timeline and canvas restrict.
   Cross-filtering runs in every direction: canvas, timeline, map and histograms are four views of
   one working set.
5. **Open the site grid.** An uploaded site image, control points, a drawn grid whose cells are real
   `Location` entities. Filter to a cell and find the hotspot.
6. **Inspect a node.** Properties, provenance, the source excerpt, and the handling marking. Make the
   point that provenance is per element and that model-derived values sit at `inferred` until a
   person confirms them: nothing is promoted automatically, and no confidence threshold promotes on
   the analyst's behalf.
7. **Open the reports for the filtered selection** (`08`'s A6). Each report is a `Document` that
   links back to the file and the row it came from, worth showing because "where did this come
   from" is the first question anyone asks of an intelligence product, and the answer is one click
   rather than a spreadsheet lookup.
8. **Open a message document** (`08`'s B6). The message text renders with the extracted entities
   highlighted **in place**, each span drawn as `inferred` rather than asserted. Two things to say
   while it is on screen: the highlight is anchored to a character span in the *source* text, not to
   a copy of it; and a span whose node the viewer may not see is dropped from the response entirely
   rather than shown redacted, because a redacted highlight still says "something was found here".

   **Before this step, submit a document.** Extraction is the only part of the demo that needs the
   model tier, so it is also the only part that will not work in the first minute or two after a
   first install: the models are still being pulled (the developer guide's §11.7 has the check). The
   pinned demo model is a 0.5B one chosen for size and speed, not for extraction quality: it will
   sometimes return nothing from a short document, and running the extraction again is the honest
   thing to do in front of an audience. A 7B to 14B model is what `03_CONDUIT_MIDDLEWARE.md` §5.2
   names as the production default.
9. **Rank the insular subgroup (A12).** Metrics panel, Primary metric, Clique Metric. Expand at least
   one node first: the metric measures how tightly a node's neighbours interconnect, so on an
   unexpanded single node it correctly ranks nothing.
10. **Record a judgement, and export (A13 to A15).** Inspector, Judgements, "Add judgement, gap or
    assumption". Then Export. An export carrying an item the principal may not release is refused
    with every reason named, never silently dropped, and an overridable refusal takes a
    justification and an originator reference before it will resubmit.

**What to avoid promising.** A13 to A15's composer and export drawer open and are proven to;
submitting a judgement end to end and driving the S2 blocked-then-justified path have not been
walked through a browser. Demonstrate resolution on the HMP fixture, on the probable matches (§1) or
through the API.

### 4.1 Marking a node for suppression

**Owner ruling R7, TENTATIVE**, so treat this as a preview rather than a settled feature when
describing it to an audience.

Open the radial menu on any node (`\` from the keyboard, or right-click) and choose **Mark for
suppression**. The node carries a marker afterwards; the menu item flips to **Remove suppression
mark**, and taking it off leaves nothing behind.

What to say while doing it, because it is the point of the design: **marking suppresses nothing.**
The record stays in every view, its revision does not move, and nothing is hidden from anyone. R7
makes retraction two steps precisely so that no record is ever suppressed on the strength of a click:
the suppression itself is meant to arrive as evidence through the Ingest Studio.

**What not to promise:** that second step is **not built**. A suppression today still takes effect
through the existing retract route, not through an ingested retraction record. `06_DECISIONS.md`
ADR-046's addendum records the two decisions it waits on.

---

## 5. Troubleshooting

Every item here has happened.

**ArcadeDB is unhealthy, or the container is killed with exit 137.** Memory contention on the host's
Docker VM, recorded in `deploy/compose/dev.yaml`'s own notes: under concurrent schema DDL, under a
heavy sequential fixture build, alongside Ollama's resting footprint, and under disk exhaustion.
Raising the Docker VM's memory ceiling is a host setting, not an in-repo fix. If you are
demonstrating rather than developing, stopping the `ollama`, `litellm` and `speaches` services frees
the most headroom, and Scenario A needs none of them.

**ArcadeDB will not start and the volume looks full.** Orphaned `conformance_*` databases from an
interrupted conformance run. ArcadeDB opens every database directory it finds at start-up, so dead
test databases cost start-up memory as well as disk. The conformance suite sweeps stale ones at
session start; older orphans may need clearing by hand from the volume, and the real dev database is
named `ospreyflow`: leave it alone.

**The graph has data but the timeline is empty.** Almost always the wrong `--investigation-scope` at
seed time. See the developer guide's §11.4.

**Connections to Postgres behave strangely.** Check nothing else on the host is listening on `5432`.
The container publishes on `5433` precisely because of this.

**Every request is rejected.** An expired token: the test helper's default is five minutes. See §2.

---

## 6. Scenario C: Fixture Corp, the synthetic corporate-email demo

**Built, and narrower than the Scenario C script describes.** The Scenario C script (C1 to C20)
describes "Fixture Corp" as around 150 fabricated employees, a five-level hierarchy and four
departments, with structural statistics modelled on published corporate-email network research. What
`scripts.seed_fixture_corp` builds and `tests/scenarios/test_fixture_corp_shape.py` proves is
`06_DECISIONS.md` ADR-035 §C5's own narrower property fixture:

- **five resolution `Person` pairs** (ten nodes, seventeen `SAME_AS` edges at descending scores, so
  entity resolution at τ 0.99, 0.95 and 0.80 produces visibly different projections);
- **three community-ring fraud rings** (twenty-one nodes, sixty-three edges, for Louvain to find
  structure in);
- **one path-spoke hub with eight spokes** (lengths 1 to 8, exercising the pathfinder's full
  supported range, including a `SECRET`-classified shortcut on the length-3 spoke for the
  access-control-lengthened-path property).

It is **AMLSim-*shaped*, not AMLSim-generated** (neither candidate generator ADR-035 §C5 named is
pip-installable; §C5's addendum has the record). Whether the 150-employee corporation is still to be
built, and whether it replaces or sits beside this property fixture, is undecided: the property
fixture meets ADR-035 §C5's own minimum bar, not Scenario C's full C1 to C20 script. ADR-035 gives
Fixture Corp its own distribution class (`shipped`).

**Every entity carries a searchable identifier** (owner ruling R4). Every `Person` has a synthetic
`nino` and every `Organisation` an `org_ref`, both deterministic from the node id, so the search box
reaches them like any HMP entity. `QQ` is a prefix HMRC never issues, so no value can collide with a
real person's NINO. ADR-035 §C5's five resolution scores are the same with and without the
identifiers; that addendum has the table.

**What to type.** These are stable across reseeds:

| Entity | Search for | What it is |
| --- | --- | --- |
| `corp-res-identical-1` | `QQ118439C` | One half of the pair that merges at every detent |
| `corp-res-identical-2` | `QQ843781D` | The other half: load both to explain the merge |
| `corp-path-hub` | `QQ418550B` | The eight-spoke hub, for the pathfinder |
| `corp-ring0-org` | `FIXTURE-67BD0781` | A fraud ring's shell organisation |

**The pathfinder, by keyboard.** Search one ring member, search another, then from the canvas:
`Ctrl`/`Cmd`+`Shift`+`ArrowRight` to walk to the second node, `Space` to add it to the selection, `\`
to open the menu, and "Find paths to" is there. Two members of one ring are one hop apart.

**`explain` on a merged cluster, by keyboard.** The order matters. Search `QQ118439C`, then
`QQ843781D`, so both halves of the identical pair are in the working set. From the canvas, `\` and
pick **SAME_AS** to pull the resolution edge in: the projection collapses over the working set's own
edges, and a searched node arrives with none. Then move the resolution slider (press `Home` for
Strict; a fresh session already sits at Balanced, so moving *to* Balanced changes nothing and computes
nothing). Now `\` again and "Explain cluster" is there, showing every gamma level, the model version,
and whether the pair meets τ.

**The scores.** Read a resolution edge's `properties.score`, the match probability resolution uses,
not its `weight` (a load-time strength figure every edge carries). All five scores match §C5 exactly.

**The visual query builder loads nothing into the working set.** It selects on entity type, finds
them, and reports "N node(s) matched", but `06_DECISIONS.md` ADR-032 decided that Run returns the set
and its count rather than drawing anything. That is the specified behaviour, not a defect.

**No demo holds real people's data.** The owner's standing rule: "Synthetic data only. Never a real
dataset, never Enron, on any demo."

Fixture Corp gives a demo community structure a real algorithm finds, and the identifier-resolution
and path-length asymmetries that betray it, with no one's real data. It is not the
hierarchy-and-departments shape the Scenario C script's C1 to C20 narrative was written against, and
nobody has walked C1 to C20 against what is built: its analytics-dependent steps (C9 to C16) are not
proven runnable on this fixture.

Built following the discipline `packages/demo_fixtures/cdr.py` set: seeded, deterministic, in-repo,
with its own shape-correctness test (`tests/scenarios/test_fixture_corp_shape.py`) proving ADR-035
§C5's minimum set (τ 0.99, 0.95 and 0.80 resolution, Louvain community structure, the pathfinder's
full hop range, and an access-control-lengthened-path case) against real adapters.

---

## 7. The VAST Challenge datasets: decided, `internal`

`06_DECISIONS.md` ADR-026 settles this: a VAST-2014-MC2-*shaped* fixture, built by a seeded generator
the same way `packages/demo_fixtures/cdr.py` and Fixture Corp (§6) are, never the published dataset's
own files. The licence question (whether VAST's own files could have lived in the repository) was
checked and found unresolved between two distribution channels with different apparent terms; the
decision does not depend on resolving it, since a generated fixture needs no licence at all and
standing rule 3 is not amended to admit a synthetic-but-not-generated third category. The ADR has the
full reasoning and its "revisit if" clause.

The fixture is not yet built: this is a decision, not a delivered capability. `06_DECISIONS.md`
ADR-035 §C4 gives the generated fixture's own build artefacts a distribution class (`internal`) and
confirms that the published VAST files themselves are not admitted into this project in any
distribution class. `internal` never means "the actual dataset, kept private"; it means the
generated, VAST-*shaped* fixture's own intermediate build output.

---

## 8. Provisioning internal demo datasets

Applies to any demonstration whose distribution class (§1's table, `06_DECISIONS.md` ADR-035) is
`internal`: today, real-corpus development and scale-testing data, and any intermediate build output
from the VAST-shaped generator (§7). **This section describes the mechanism only; it contains no
dataset, no download link, and no identifying detail about what an internal dataset contains.** This
guide is Apache-licensed product documentation (`06_DECISIONS.md` ADR-034 §B2) and stays that way
whatever any one internal demonstration happens to be.

**The mechanism.** Set `OSPREYFLOW_INTERNAL_DEMO_DATA_DIR` to a local directory holding whatever
internal datasets you have separately obtained the rights to use, then place each dataset at the path
its own demonstration's manifest names (until ADR-035's registry gives one, whatever path the
demonstration's own README or module docstring names). This directory is never `/demo-data/` inside
the repository by accident: `.gitignore` excludes exactly that path, so a dataset placed there cannot
be committed even by mistake, and the environment variable has no default, so an unset variable means
"nothing provisioned" rather than silently resolving to a path that might exist.

**A dataset must be admitted before it is placed.** No real dataset is admitted without an entry in
the exceptions list, independently of the mechanism above: before placing any real dataset at its
manifest path, admit it with `python -m scripts.real_data_exceptions add` (the local,
never-committed exceptions list). A dataset placed at its manifest path without a matching admitted
entry is treated exactly as an unprovisioned one: "dataset not provisioned", never an error, never a
signal that distinguishes "not admitted" from "not placed".

**What happens if it is not set, or the file it names is absent.** The demonstration is shown as
unavailable, with the reason "dataset not provisioned": never an error, never a stack trace naming a
path that does not exist on the machine an analyst is looking at (a design target; the rendering
itself is not yet built, `06_DECISIONS.md` ADR-035 §C1).

**Obtaining rights to an internal dataset is out of scope for this guide.** Whether a given dataset
may be used at all (under what licence, for what purpose, under what data-protection basis) is a
decision recorded in `06_DECISIONS.md` (ADR-035 for the datasets named above), not something this
guide adjudicates or grants.

---

## 8a. The demo accounts and the reporting walkthrough

A demonstration deployment (`ospreyflow install`, which registers the demo accounts) has four
accounts, each opening exactly its own places (`spec/06_DECISIONS.md` ADR-113 decision 8). Their
passwords are in `deploy/generated/<profile>/deployment.env`, never printed. A deployment that loads
Public money (its guide is [public-money.md](public-money.md)) has a fifth, the senior analyst: the
analyst's rights and the Rule author's, cleared one level higher (OFFICIAL-SENSITIVE), and not Admin. It is
Public money's own: loading Public money makes it (`ospreyflow demo add public-money`, or the install's step
that loads the demonstration), so a deployment without Public money has no such account.

Each account is offered exactly the places its rights open and can use (ADR-145 Amendment 1): Load
data for whoever may read its pipelines (`edit_pipelines`), Admin for whoever holds the right of one
of its sections, and the case pages for whoever holds a right a case's routes need. A place an
account is not offered refuses it. Admin (ADR-145 Amendment 3) is a side list of sections in groups:
*People and access*, *Data*, *What people see* and *Running the service*, each shown only to an
account holding its right. A section not built yet is no link: it carries a *Coming* tag and says
what it will hold.

| Account | Role | What it shows | Password variable |
| --- | --- | --- | --- |
| `osprey-demo-analyst` | Analyst | the case pages: graph, map, alerts, ownership, reports | `OSPREY_DEMO_ANALYST_PASSWORD` |
| `osprey-demo-engineer` | Data Engineer | Load data (pipelines), the case pages (its rules and held rows are Rules and alerts') and Admin's Operations | `OSPREY_DEMO_ENGINEER_PASSWORD` |
| `osprey-demo-report-viewer` | Reports Viewer | the case pages: Reports only, no graph | `OSPREY_DEMO_REPORT_VIEWER_PASSWORD` |
| `osprey-demo-senior-analyst` | Analyst and Rule author, cleared OFFICIAL-SENSITIVE | the case pages as the analyst sees them, and the rule editor; writes Public money's rule and approves the analyst's proposed close | `OSPREY_DEMO_SENIOR_ANALYST_PASSWORD` |
| `osprey-demo-admin` | Administrator (and Analyst, Data Engineer) | every place: the case pages, Load data and Admin | `OSPREY_DEMO_ADMIN_PASSWORD` |

The engineer holds Editor and the report viewer Viewer on the synthetic demo cases; neither is ever
granted on a real dataset (rule 9). The senior analyst is granted on one case only, Public money's,
as its one Author, in the administrator's place there (the rule editor asks the case's Author; the
administrator works that case at Editor, as every analyst of the unit does; the report viewer does not hold the unit, so it cannot open the case). Its one unit is Public
money's own, "Public money (demo)", where Public money's case and records are, so it opens no other demo
case and its higher clearance reaches no other demonstration's records; the analyst, the engineer and
the administrator hold that unit beside the demo unit. On a deployment with one marking (every
`ospreyflow install` today) it holds that marking, as every account does.

**The reporting walkthrough** (all synthetic, on "Operation Ledger (synthetic demo)"): as the analyst,
*Reports* in the case's row of links shows the case's figures, counted for the reader.

OspreyFlow has no dashboards: it is not a BI tool, and reporting outside it through a published API
is planned. Reporting needs `reporting: {sync: true}` in `osprey.yaml` (on by default with
`ospreyflow install`); `reporting.superset` is refused by the installer.

## 8b. Operation Ledger

The scripts and the monitoring week are in [operation-ledger.md](operation-ledger.md).

## 8c. Prison Intelligence: monitoring in chapters 9 to 11 (P1 to P4)

The last three chapters of the Prison Intelligence demo's Act 2 (`spec/06_DECISIONS.md` ADR-127
Amendment 41; the golden tests are `tests/scenarios/test_pid_monitoring_storyline.py`). All synthetic,
in "Prison Intelligence Dataset (synthetic demo)". Chapters 1 to 8 and Act 1 are unchanged by them.

**Before chapter 9:** `python -m scripts.seed_internal prison-intelligence --release-batch-2` lists
its three files; they are loaded in that order. Each loads by its pipeline's **folder watch** (ADR-140
Amendment 3): the seed, and every reset, set *Seized media*, *Visit bookings* and *PIN phone first
contacts* each to watch for its own file, **paused**, so nothing loads until the engineer resumes it
at its step. To load one, as the engineer, in *Load data*, step **5 Runs and schedules**, on **Runs**: choose the pipeline under
*Pipeline to run or schedule*, **Run now or schedule**, **Resume schedule**; the file loads about a
minute later, and **Read the runs again** shows its run (trigger *watch*) in today's cell. Use four
signed-in browser profiles: the analyst, the data engineer, the report viewer and the administrator
(the case's Author).

**Chapter 9** (as the persona named):

1. Analyst, *Rules and alerts*, *Alert rules*, *Hotlists*: hotlist the coordinator's number (*Only me*, the default).
2. Engineer: resume *Seized media*'s watch (above); it loads the second seized-phone batch. **H1**, in
   *Alerts*, *Open alerts*, explained as before (ADR-130).
3. Engineer: resume *Visit bookings*' watch; it loads `pid_visit_bookings.csv`. **H2**, high, in
   *Rules and alerts*, *Alerts*, *Open alerts*: the coordinator has booked a social visit to the third group member for
   Saturday 9 May 2026, booked on the Monday. The booking is a record; no visit is written.
4. Case Author (the administrator account; a rule for the case team is written in the rule editor,
   which needs the Author level, and the demo analyst is an Editor), *Rules and alerts*, *Alert rules*, *All alert rules*, **Write a new rule**, on the
   case's dataset: write "Calls to a number on a seized handset" as a sentence (an Endpoint whose
   endpoint kind is msisdn, within 2 steps of a Device; high; this case; the case team; after each
   load commits), **Show the drawn pattern**, **Preview on the last 90 days**, then **Save as a
   draft** and **Test over the last 30 days**. A second person deploys it: the demo analyst, who did
   not write it, opens the rule's draft and presses **Deploy the rule**, which puts it live at once
   (ADR-146 Amendments 6 and 9; the writer is never the one who deploys it). The older sentence form
   deploys only a rule just for its author and refuses one for the case. Only after step 3: deployed
   before the bookings load, it would also flag the coordinator's number.
5. Engineer: the *Intelligence reports* pipeline's **Load rules** lists the rule, and its **Test**
   says the rule cannot be judged in a dry run (it reads links from the stored graph). *PIN phone
   first contacts* was deployed by the seed with no canvas, so its own Load rules are reached only
   through **Reopen for editing** (a new version); every case rule judges it while nothing is chosen.
6. Engineer: resume *PIN phone first contacts*' watch; it loads `pid_pin_new_contacts.csv`. **S1**,
   high, for the case team, on the number nobody owns, which the third group member's PIN account
   called twice.

**Chapter 10:** close H2 as *Referred* (the owner's alone, so at once); propose S1's close as
*Referred* (high severity, seen by the case team, so it waits for a second person; the proposer can
never approve it). The demo has one analyst account; the demo administrator also holds the Analyst
role and is the case's Author, so it may serve as the second person, which has not been walked. Save
a trend with *What to count* **Alerts**, by week, split **By rule**: counted as the analyst, the week
holds hotlists 2 and the rule 1. The monitoring figures (administration guide §12) are the board's,
where one is registered for the case; a board never counts an *Only me* hotlist, so it holds S1
alone.

**Chapter 11:** leave H1 open, beside the two trends: open, its match inferred.

**Rehearsals:** never close S1 as *True match* (it confirms S1's alert node, and the reset then
refuses the first-contacts load). Retire the rule as the case's Author before the next run (a rule
raises a finding once). A hotlist entry cannot be removed on the pages: keep the first rehearsal's
and do not add the number again. The alert trend counts the week alerts were raised in by the clock,
so rehearsals the same week add to it. The reset reverts the three loads (and with the first
contacts, S1's node, closing S1); it cannot undo the hotlist, its alerts and H2's close, the rule or
the trends. It leaves chapter 9's three files released ("kept …"), so they need not be released
again (ADR-127 Amendment 45); it also sets the three watches again, paused, and writes each kept file
again, so the next rehearsal's watch takes it (ADR-140 Amendment 3).

**Chapter 4's draft** (ADR-127 Amendment 45): the seed, and every reset, leave the *Intelligence
reports* pipeline as a draft holding the whole branch (source, Profile, Map, Load) and the committed
map, not tested and not deployed. Chapter 4 opens it in **3 Data mappings**, on the **Pipeline editor** tab, walks
Profile and the map, runs **Test** (one row rejected: the teaching row's number written with a letter
O), corrects that row, presses **Deploy** then **Deploy and run now**, then runs *Report incidents*
from **5 Runs and schedules**, on **Runs** (choose it under *Pipeline to run or schedule*, **Run now or schedule**,
**Run now**). Deploy commits a version and does not run it; running and scheduling are the Runs
tab's (ADR-140 Amendment 2). The row is corrected by choosing a corrected copy of the file at the
source (the source node's *The draft's own settings*, **Choose file…**, **Save**; a copy with
`07700 900603` for `07700 900 6O3`, made before the demo): a value map refuses every value it does not
list, so it cannot mend one row. Test then reads 350 reports and rejects none, and the run and Test
read the same file (the source node names none of its own). On GOV.UK it takes about 55 seconds of
clicks and waits for the reports (40 of them the run) and 31 for the incidents; `--check` then reads
Ch5 229 and 68. The reset puts the draft back exactly, its name included. The fallback
(`--publish-reports-fallback`) publishes the committed file over whatever was left on the draft, a
renamed draft or a half-added branch included; it does not correct the teaching row, so chapter 5
then reads 228 reports and 67 naming people rather than 229 and 68.

**Chapter 4 in the Studio's drawer and guided mode** (ADR-140 Amendment 8; walked live from scratch,
Amendment 10, though not yet from the seeded draft): the pipeline opens in **guided mode**, every
person's default, as a numbered list of its steps beside a picture of the pipeline; **Expert** (the
header's mode switch, kept for the person in their browser) shows the canvas instead, and either
opens the same **drawer** beside the pipeline. Each click above that opened a screen opens it in the
drawer, with the pipeline still in view: the source step's *The draft's own settings* (then **Choose
file…**, **Save**, and the drawer's **Close**), the profile step's *Open profile*, and the header's
**Test** (**Run the test**) and **Deploy** (**Deploy as vN**, **Deploy and run now**). A step's drawer
also has **Preview**, which shows the rows a source reads, or the graph Map or Load would make, and
**does not count as Test**: Deploy still refuses a draft until Test has run since its last edit.
*Open map editor* collapses the pipeline to a strip across the top (a step on it goes back to the
pipeline). In the map editor a column is bound by dragging it, or by keyboard: **Choose** on the
column, then **Bind ‹column› here** on the binding.

**Building chapter 4's pipeline from scratch** (ADR-140 Amendment 10). The seeded draft above stays
the demo's path: building the map takes about eighty bindings, far too long to show live. This is the
same map made by hand, for a rehearsal or a data engineer's training. It makes the seeded draft's map,
but not its pipeline: a new pipeline has no domain-model step, so its Deploy pins no pack where the
seeded draft pins NIEM v3 (Amendment 10 records the difference). `keyboard/ingest-studio.spec.ts`
walks these steps by keys alone and checks the saved map equals `pid_intel_reports_recipe.yaml`'s;
they have been walked live (Amendment 10 has the figures).

1. On the **2 Sources** tab, **Register a source**, **Next**, choose `pid_intel_reports.csv` under
   **File**, **Next**. Give it its marking (*OFFICIAL*, handling code *P*, originator and owning unit
   `fenwick-moor-security`), the units its rows may name (`fenwick-moor-security,
   regional-intel-unit`) and its legal basis (*Synthetic demonstration data*), then **Register** and
   **Open in a pipeline**. The seed registers no source, so a case seeded fresh needs this step once.
2. On the **Pipeline editor** tab of **3 Data mappings**, type *Intelligence reports* in **Pipeline name**, then **New
   pipeline**. It opens in guided mode. **Source: New source**: choose the file under **Registered
   source**, then **Use this source**: its marking, units and legal basis come with it. **Preview**,
   then **Run preview**, shows its rows.
3. **Settings**, then *The draft's own settings*. Under *Columns that carry the marking*, type each
   part's column, the same name as the part (`classification`, `handling_code`, `action_code`,
   `sanitisation_code`, `originator`, `owning_unit`): registering a source declares none. Under *Skip
   rows this case has already loaded*, type `report_ref` in **Key column name** and press Enter. Then
   **Save** and **Close the drawer**.
4. **Map: Map**, then **Open map editor**. Add each of the map's eleven entities with **+ entity**, in
   the committed file's order: the report (`Document`), three areas (`Location`), three prisoners and
   three outside people (`Person`), and the number (`Endpoint`). Each entity's ref, its match-on and
   the column each property takes are `pid_intel_reports_recipe.yaml`'s `row_template`: for instance
   the report's `message_id` takes `report_ref`, `sent_at` takes `submitted_at` and `document_kind`
   takes `category`, and the number's `value_raw` takes `phone_mentioned`. For each:
   - set **Entity ref**, **POLE class**, **Entity type** and **Match on**, then *reference existing*;
   - add each property under **Add a property** and bind its column (**Choose** the column, then
     **Bind ‹column› here**). The number's `value_normalised` and `e164` take the `msisdn`
     **Transform**, its `endpoint_kind` is a **Literal** `msisdn`, and an outside person's
     `given_names` and `date_of_birth` are **Optional**;
   - for every entity but the report and the first area, tick **Conditional element** and choose the
     column it waits on (*is not null*): the second and third areas on `area_ref_2` and `area_ref_3`,
     each prisoner on `subject_N`, each outside person on `subject_N_nino`, the number on
     `phone_mentioned`;
   - on the report, set **Its own text** to *Document text* from `report_text`;
   - tick **Override handling for this element** and set each of the six parts to *From column
     ‹part›*. The editor says which part is unbound, and the save refuses a map that leaves one.
5. Add the ten `MENTIONED_IN` links under **From entity**, **To entity** and **Link type**, then **Add
   link**: each area, person and the number to the report. Give each the same condition as its first
   end, and bind its six handling parts the same way.
6. Under the unmapped columns, give `subject_1_role`, `subject_2_role`, `subject_3_role` and
   `reviewer_initials` their notes in **Note for ignoring ‹column›**, then **Ignore ‹column›**.
7. **Save draft**. Then **Test** (**Run the test**) and **Deploy** (**Deploy as v1**): from here it is
   chapter 4 as above.

An expert-mode edit of it: **Expert**, then **+ Extract** on the canvas (fed by Map). Open **Extract:
Extract**, choose an **Extraction library**, then **Apply extract settings**. The edit is the
pipeline's, and the map is not saved again. Test runs again before Deploy.

## 8d. Prison Intelligence: chapter 12, throw-overs tied to vehicles and people

The Prison Intelligence demo's last chapter (the owner's rulings R31 to R49;
`THROW_OVER_DEMO_DATA_DESIGN.md` v0.2; the generator is `packages/demo_fixtures/pid_chapter12.py`, its
tests `tests/scenarios/test_pid_chapter12.py` and `tests/ingest/test_pid_chapter12_recipes.py`). All
synthetic. It loads **after chapter 11**, so no figure chapters 1 to 11 quote moves (R38). Every plate
begins `ZZ`, which no real registration does, and is in the form the owner set from the DVLA's rules:
an age identifier, a space, three letters with no I and no Q (R36). Fenwick Moor is invented and drawn
on the real map at the south-east edge of Hungerford (R40, R45); no invented person has an address.

**What it adds:**

- nine cameras, each a place whose *camera kind* says which (R34):
  - five number-plate cameras, on the A338 Salisbury Road (north and south of the prison), Priory
    Road, North Standen Road and the A4 Bath Road;
  - four perimeter cameras on the wall, one on the east wall beside yards 03 to 06;
- 483 vehicles, three of them the story's:
  - a grey van, ZZ22 TXS, kept by Nico Mardleholm;
  - a white pickup, ZZ20 GUA, kept by Jamie Pryce, the man arrested outside the wall (chapter 4's
    report IR 0212);
  - a blue hatchback, ZZ19 GHT, kept by Vic Merrowgate, which comes and goes by the south wall every
    weekday before 07:15 and after 19:00;
- 25,307 number-plate reads, 1 March to 30 April 2026, each a "present at" from the vehicle to the
  camera with its time and position;
- the tie: Nico Mardleholm uses 0116 496 0383, a number a Wing F prisoner's PIN account (Rhys
  Hallamgate, cell F1-24) has called since September 2025.

Chapter 12's data is marked PUBLIC (R49); the rest of the dataset stays OFFICIAL. The pickup, its
keeper link and every one of its reads are the regional unit's, as Pryce is; the rest of chapter 12
is the local unit's.

**Before chapter 12:** `python -m scripts.seed_internal prison-intelligence --release-chapter-12`
lists its three files, and the Conduit stays up. Each loads by its pipeline's **folder watch**, which
the seed and every reset set **paused**, as chapter 9's are. As the engineer, on the Studio's **4
Runs** tab, resume them in this order, each after the one before has run:

1. *Cameras* (`pid_anpr_cameras.csv`);
2. *Vehicles and their keepers* (`pid_vehicles.csv`);
3. *Number-plate reads* (`pid_anpr_reads.csv`), the largest: 25,307 rows.

The reset reverts the three loads, keeps the released files, and sets the watches again, paused.

**Chapter 12**, as the analyst, on the case's map (the four steps of the design's Throw-overs tab):

1. **Where and when.** Open the map on the throw-overs. 262 in two months; 136 land in the four yards
   by the east wall, beside Wing F; they peak on Sundays, 08:00 to 11:00 and 13:00 to 15:00.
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
   - read on the A338 at 08:59, at the east wall at 09:08, and leaving by Priory Road at 09:18, round
     the 09:12 throw-over into yard 03 (a mobile phone);
   - again on the A338 at 11:00, at the east wall at 11:10, and leaving by Priory Road at 11:17, round
     the 11:13 throw-over into yard 04 (drugs).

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

**How far it is walked.** Part 1 of the demo guide, steps 5.2 to 5.4, shows the map's throw-overs and
the grey van's trail. Chapter 12 as a whole is not yet walked.

## 8e. Public money

The scripts are in [public-money.md](public-money.md).

## 8f. Cyber intrusion

The scripts are in [cyber-intrusion.md](cyber-intrusion.md).

## 9. Related documents

| Document | What it covers |
| --- | --- |
| `08_ACCEPTANCE_SCENARIOS.md` | The full step definitions and assertions behind §4 |
| `05_DEPLOYMENT.md` | Deployment profiles, the harness, the operator runbook |
| `09_INGEST_STUDIO.md` | The Ingest Studio's five stages, for demonstrating source onboarding |
| `06_DECISIONS.md` (ADR-035) | Demo distribution classes, the packaging gate, and each named demo's own disposition (§1, §6 to §8 here) |
| [The developer guide](../developer-guide.md) | Minting a token and bringing a demo environment up by hand (§11) |
| [The administration guide](../administration-guide.md) | Installing, the demo accounts' first sign-ins (§11), and the monitoring figures (§12) |
| [The user guide](../user-guide.md) | Every page an analyst uses, in the pages' own words |
