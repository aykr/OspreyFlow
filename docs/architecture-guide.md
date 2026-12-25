# OspreyFlow — Architecture Guide

The service is an open source intelligence mapping platform for crime analysis, anti-money-laundering,
fraud detection, and event monitoring and alerting, developed by Solirius Reply and released under the
Apache License 2.0.

For architects, security reviewers and anyone deciding whether the service fits their organisation:
how it is built, what crosses each boundary, how access is enforced, how cases and datasets relate,
and what it deliberately does not do. It describes what is built, and says plainly where something is
not yet ("coming").

The other guides in this folder are the [administration guide](administration-guide.md), for whoever
installs and runs the service, the [user guide](user-guide.md), for analysts, and the
[developer guide](developer-guide.md), for data engineers.

## Why the service is built this way

Intelligence mapping sits at the centre of sensitive work, and an organisation is only in charge of that
work if it is in charge of the software that holds it. The service starts from that. A tool for this work
should be one you can read, change, host and replace, and one in which it is plain who did what. Open
source is what makes the first of those possible; it is not enough on its own. So the platform is built
to five constraints. Each is named below, said in plain words, and followed by what holds it today and
what does not yet. Where something is not built, this guide says "coming".

**Software sovereignty.** You can inspect, modify, host and replace the software that holds your
knowledge. Software you can read lets you check for yourself what it does with your data, without asking
anyone else. Software you can change lets you fix or adapt it on your own timetable. Software you can host
runs where your rules say it must, and software you can replace lets you change one part without
rebuilding the rest. Here that means the software dependencies are under open-source licences. The graph
store, the analytics store, graph algorithms, the model engines, the media store and the recognition pass
sit behind ports (section 2), so for each of them replacing the engine is one adapter and one line of
configuration. The relational store (the audit table and the export ledger), the working-set store and the
search index are not behind a port: they are open-source software you can read and host, but there is no
port for them, so replacing one is not an adapter's work. What holds it: a licence gate runs on every change and reads the Python and Node package
metadata of the build, the runtime each image carries and each demonstration dataset's licence (the Python
packages inside an image are checked for two images only); a package under the GPL
or AGPL never passes, and an LGPL one only with a recorded exception (section 9). The statement covers
software dependencies. Model weights, map data, fonts and base images are outside the gate; a register and
a gate for them are coming, and until they land their licences are not all stated in the repository.

**Data sovereignty.** The aim is a deployment that runs on your own network, with nothing leaving it
unless an administrator allows it. What holds it: every container sits on an internal network with no route out,
only the front proxy is published, and a container is given a route out only when what it does needs
one: the model downloads and, on an https address, the proxy's certificate fetch (both on by default), and the
features an administrator configures (section 3 lists them). The models run inside the deployment.
A hosted model engine is an opt-in: it is off while `models.local_only` is true, which is the default,
and when an administrator turns one on, what may be sent is bounded by each dataset's egress setting and
its handling codes. What does not yet hold: a first install needs the internet (the command, the images and
the model files are fetched on the way in), and a default install fetches its model files from outside on
every start; an offline bundle serves updates (administration guide, section 14). A Small deployment on an https
address fetches a certificate by default, unless the administrator gives it one. The model gateway's own
cost-map fetch is switched off, and the speech server runs with its model hub offline, but its download step
still reaches outside; the other stores and servers are kept in by the network, not by a setting of
their own. No test yet proves that no page
requests anything outside the deployment; a browser test that does is coming.

**Privacy control.** What each person sees is meant to be bounded by handling markings and by case membership. This
guide and the screens call it need-to-know, access control, clearance and *withheld*. What holds it:
access is applied inside the store's own query, in the graph traversal and in the analytics query, and
search has a filter of its own (section 6). The aim is that a record a person may not see is absent, and so is any degree,
path length, histogram bucket or figure that would reveal it. Each adapter's conformance suite, and a
test that walks every GET route as a person with no role, hold the store's queries to that. What does not
yet: an independent penetration test is planned, not done; the project's backlog lists known gaps on the
read side (for example, a pulls figure shown to an administrator who may not see those cases, and the
search index's own fine-grained access setting, which is not yet set, so the index is reachable below the
Conduit's filter).

**Security management.** What people do in the platform is recorded and can be traced to them. Here,
*access* means every read and write of case data. The reference reads that carry none, such as the type
list and map tiles, are outside it, and so is deployment metadata. What holds it: case reads, refusals of
access to a case and changes are written to an audit table, with who, when and what, and a failed
write fails the request. The export ledger records who, when, which case, the handling level and whether
anything was withheld, for report, assessment and feed exports. Every model call is recorded too, with who
asked, for which case, which engine and model answered and the outcome (names only, never a prompt or an answer), and a call that
cannot be recorded gets no answer; sign-ins and sign-outs are recorded by the product, with no change to any identity provider's
configuration. What does not yet: some exports (a dataset release, a rule file, a source file)
write an audit row but no ledger row, and a platform backup and an object transfer write neither, so a
ledger row for every export is coming. No test yet checks that each route that changes data writes an audit row. The audit table is append-only in intent, not yet refused by the
database to another role, and carries no hash chain. Section 6 lists what is not audited, by design.

**Analytical accountability.** A judgement carries its evidence and its uncertainty with it. What holds
it: the Inspector's Judgements records a statement, how likely it is on a seven-band probability
yardstick, and the evidence for and against; a judgement cannot be saved without at least one supporting
reference, checked on the screen and again on the server; citations are verified when it is saved and
again at each export; anything a model produces stays *inferred* until a person confirms it (section 5);
and every drawn item carries a grading and a source. What does not yet: the uncertainty a judgement
carries is its probability band and nothing finer, and a judgement has no inferred or confirmed status of
its own.

<!-- document-control:begin -->
## Document control

**Version 1.33** · 2026-12-25 · For OspreyFlow v0.7.7 · Issued

| Version | Date | What changed |
| --- | --- | --- |
| 1.33 | 2026-12-25 | The 0.7.7 release cut: the guide is for OspreyFlow v0.7.7 (it named v0.7.6). |
| 1.32 | 2026-12-24 | §6.1, *Who may do what* (0.7.7, the adviser's 072): the three things that decide (what a person may see; their level in a case; a right for each action), the rights as small parts, what takes two people and what nobody can give, sign-in, an item in use, and what is known and not yet closed; each from the code, the file named. |
| 1.31 | 2026-12-24 | §4 and §4.1 (060): the table of places as the pages name them (Held rows are Load data's; Reports is an area whose pages sit under Analyse networks); why the front end is one service with walls and not separately deployed micro-frontends, what the walls give, when a split would be right and what is not built; §8 the register and the route card; §6 loses a release number; the level 1 picture's proxy ports, a role and ArcadeDB's version corrected. |
| 1.30 | 2026-12-24 | Checked against the integration head (056): §4.1 gains the shell, the areas and their walls (ADR-163: the frame's files, the one door, the import checks RA0 and RA11, the proxy's HSTS on Small and Enterprise); §4 names Load data where it said the Ingest Studio; *Why the service is built this way* and §6 say that every model call and every sign-in is recorded (SE8a, SE8c), which they gave as coming. |
| 1.29 | 2026-12-22 | The old outside-reporting doors removed (0.7.7 item 8.3; D-372, D-380): the report sync, its reporting database and the dashboards' feed are gone from the text, the interfaces table and the level 0 and level 1 diagrams (edited by hand: they have no generator in the repository); the outside scheduler (`POST /v1/runs`, ADR-141) is drawn as the one account that is not a person; the privacy line no longer names the feed's access path. |
| 1.28 | 2026-12-22 | "One door in": a Lite deployment's one published port is 443 (HTTPS at `https://ospreyflow.localhost`), not 80 (0.7.7 item 0.13; checked against the Lite render). |
| 1.27 | 2026-12-22 | The 0.7.6 release cut: the guide is for OspreyFlow v0.7.6 (it named v0.7.5). |
| 1.26 | 2026-12-20 | A dataset's own case, where it said its home case (D-154): the words only. |
| 1.25 | 2026-12-16 | The 0.7.5 release cut: the guide is for OspreyFlow v0.7.5 (it named v0.7.0). |
| 1.24 | 2026-12-15 | The 0.7.5 documentation refresh (hand-off 082): Load data's seven sections in the table of places; the service is for a desktop analyst; the Glass's diagrams are redrawn (see the images). |
| 1.23 | 2026-12-14 | Draft (hand-off 034): §4.1 says the Glass is server-rendered pages only (the React workspace went in 0.7.5), and the Level 1 diagram's Glass tier is redrawn to match. |
| 1.22 | 2026-12-13 | §4.1: the Glass in two trees (ADR-152) and the canvases with their one zoom and full-screen control (ADR-155). Version set at merge. |
| 1.21 | 2026-12-09 | The role table's Data Engineer merges the submitted data analysts have verified (C3), as the role list says. Version set at merge. |
| 1.20 | 2026-12-09 | §3: a release's images are built for `linux/amd64` and `linux/arm64`, and Lite builds on an Apple Silicon Mac, every hashed package of the recogniser naming a wheel for each. §4: Load data's five steps (FE9). §6: a rule kept just for one person is theirs alone in the store, and the audit's read leaves out another's private rule (the owner's R202 and R208). Version set at merge. |
| 1.19 | 2026-12-08 | The ledger's exports are *report, assessment and feed* exports, as report packs are gone (R124; ADR-113 Amendment 6). Version set at merge. |
| 1.18 | 2026-12-07 | *Nothing is cut silently*: a result over the working set's limit is refused with two choices, filter first or run it as a batch job, whose result is kept with the job; there are no saved views in 0.7.5 (the owner's ruling R146). |
| 1.17 | 2026-12-06 | The guide says *the service* where it named the product, outside its title page and code (FC17 part 3; the owner's ruling R102: the service name is used for every name a person sees, guides included; the adviser's answer of 6 December 2026, option (ii)): a deployment names the service, and the guide is built before it is named. Internal names (the `ospreyflow` command, folders, packages, `OspreyFlow.Run`) stay. The sign-in page's words are quoted as they now are. Held by `tests/test_guides_name_no_product.py`. |
| 1.16 | 2026-12-03 | The table of places: the places are named for their tasks, as the one glossary has them on screen (0.7.5 slice H1, `b8ab0a2d0`): *Analyse networks*, *Load data* and *Rules and Monitoring* (were the Glass, the Ingest Studio and Rules and Monitoring). |
| 1.15 | 2026-12-01 | The release: the guide is for OspreyFlow v0.7.0. |
| 1.14 | 2026-11-24 | *Why OspreyFlow is built this way*: the Superset tracking fix is said to be in v0.7.0, the number the coming release will carry (the owner's ruling of 24 November 2026: one release, numbered 0.7.0, no interim release). PDF made again. |
| 1.13 | 2026-11-21 | §2: the first sentence no longer says everything between the Conduit and the Vault crosses one of four ports. It says what crosses the four typed ports (the graph store, the analytics store, graph algorithms and the model engines), that the media store, the recognition pass and the search index's feed each have a narrower one, and that the relational store, the working-set store and the search index are not behind a port (the owner's sentence, DC1c round 7). §6: the person is passed into every read, through the ports for the graph store, the analytics store and graph algorithms and in the query itself for the search index. PDF made again. |
| 1.12 | 2026-11-21 | *Why OspreyFlow is built this way*, held to the truth check a fourth time (DC1c, round 5). Software sovereignty: the line no longer says replaceable software keeps a record from being held hostage, and no longer says each store or engine sits behind a port; it argues for software you can read, change, host and replace on its merits, says which stores and engines are behind a port (the graph store, the analytics store, graph algorithms, the model engines, the media store and the recognition pass) and says the relational store, the working-set store and the search index are not, so replacing one is not an adapter's work. Held by `tests/test_intent_in_the_guides.py`. PDF made again. |
| 1.11 | 2026-11-21 | *Why OspreyFlow is built this way* and §6, held to the truth check a third time (DC1c, the verifier's findings): the audit sentences say case reads, refusals of access to a case and *changes* are audited, not "every change", and §6 adds that no test yet checks that each route that changes data writes a row; the privacy sentence says what each person sees is *meant to be* bounded. Held by `tests/test_intent_in_the_guides.py`. PDF made again. |
| 1.10 | 2026-11-21 | *Why OspreyFlow is built this way* and §9, corrected to the truth check (DC1c, verifier's second findings): §9 says an open-source alternative is used or the component is not bundled, since the register's Grafana row records no alternative. Held by `tests/test_intent_in_the_guides.py`. PDF made again. |
| 1.9 | 2026-11-21 | *Why OspreyFlow is built this way*, corrected to the truth check (DC1c, verifier's findings): a container's route out is described as what the model downloads, the proxy's certificate fetch and the configured features need, not as configured alone; the speech server's download step and the certificate fetch are named among what does not yet hold; the licence gate is described as reading the build's package metadata, with the Python packages inside an image checked for two images only; Superset's tracking image is from "an address outside the deployment"; the privacy sentence is an aim held by the store's queries, with two named read-side gaps. Held by `tests/test_intent_in_the_guides.py`. PDF made again. |
| 1.8 | 2026-11-20 | A passage, *Why OspreyFlow is built this way*, after the opening: the intent and the five constraints (software sovereignty, data sovereignty, privacy control, security management, analytical accountability), each with what holds it today and what is "coming" (DC1c). §6: the audit sentence said to cover case data, with what is not audited by design, the export ledger's contents and the two records still to come, instead of "every read and write". §9: the licence rule and the allowlist in words, naming no product; the table of avoided components moved to the specification's licence register (the owner's ruling of 20 November 2026). Held by `tests/test_intent_in_the_guides.py`. PDF made again. |
| 1.7 | 2026-11-16 | The header names v0.6.1, the patch to v0.6.0 (Ask & Chat a drawer by default, ADR-145 Amendment 20; search on Small and Lite fed by the Conduit, ADR-150 Amendment 4). Held by `tests/test_guides_release_header.py`. Version set at the cut. PDF made by the orchestrator at the cut. |
| 1.6 | 2026-11-15 | The header names v0.6.0, the one release v0.5.2's work ships in (the owner's plan of 15 November). Held by `tests/test_guides_release_header.py`. Version set at merge. PDF made by the orchestrator at merge. |
| 1.5 | 2026-11-15 | The header names v0.5.2, the release this guide describes (step 5's sweep, §2, at the cut). Held by `tests/test_guides_release_header.py`. Version set at merge. PDF made by the orchestrator at merge. |
| 1.4 | 2026-11-14 | Step 5's wording sweep, early part. §2: search as built, OpenSearch or, with `postgres-fulltext`, the graph store's exact search alone (no PostgreSQL full-text exists); the third narrow port, `IndexFeedSource` (ADR-150, access in the index's query, ADR-149). §3: the `cloud-platform` profile beside the three modes. §5: a drawn dataset merged into another, as built, no longer *Coming*. Held by `tests/test_guides_ports_and_search.py`, `test_guides_drawn_merge.py` and `test_guides_v051_gaps.py`. PDF made by the orchestrator at merge. |
| 1.3 | 2026-11-13 | §1: on a shared platform the identity provider is the organisation's Entra ID, in Keycloak's place (docs' v0.5.2 sweep, part one). PDF made by the orchestrator at merge. |
| 1.2 | 2026-11-10 | Describes v0.5.0. §4: releases between environments and the rule editor as built, no longer *coming*. |
| 1.1 | 2026-11-10 | Promotion as built (case lane's L3.4). One door in: Small on your own server publishes 443 alone. |
| 1.0 | 2026-11-09 | First issue: the two architecture levels, the tiers and ports, the four places, cases and datasets (one dataset per case, home cases, the analyst layer, views instead of branches), access control in the store, where the data lives, every interface, the licence register's traps, and the limits. |

<!-- document-control:end -->

---

## 1. Level 0: who uses it, and what it touches

![Level 0: the people who use the service, its three tiers joined by four ports, and the identity provider, an outside scheduler, data in and the optional outside services beside it](images/architecture/level-0.svg)

The service is one deployment for one organisation. The people who use it each hold one or more
**roles** (the user guide's section 4 and the administration guide's section 9.2 say what each lets
a person do):

| Role | What they do in it |
| --- | --- |
| **Analyst** | Investigates cases, works alerts and keeps watches. Reads figures and boards. |
| **Data Engineer** | Builds and runs pipelines, merges the submitted data analysts have verified and decides held rows. |
| **Administrator** | Looks after people, roles, teams, datasets and the deployment. Does not investigate by being one. |
| **Reports Viewer** | Reads a case's figures and published dossiers, and sees the alerts on cases they can read. Never works an alert. |
| **Rule author** | Writes the rules that raise alerts, and works the alerts in the queue. |

Around the three tiers sit the **identity provider** (Keycloak, which says who someone is; it can
hand sign-in to the organisation's own provider; on a shared platform, the organisation's Entra ID
in its place), an **outside scheduler** (the one account that is not a person: it starts a deployed
pipeline it owns, `POST /v1/runs`, ADR-141; no outside tool reads the figures since 0.7.7, and a
reporting API for one is planned), **data in** (files, a watched
ingest folder and connectors to SQL databases, HTTP APIs and screening lists), and the **outside
services** a deployment may switch on: a hosted model provider, mail, online map tiles, the
organisation's sign-in, and the cloud's managed services.

## 2. Three tiers, four ports

| Tier | What it is |
| --- | --- |
| **The Glass** | The server-rendered pages (`apps/pages`) holding the places (section 4) |
| **The Conduit** | The API (FastAPI), stateless and horizontally scaled. Every request is checked against the person making it, and access control is applied inside each query to the stores, never after |
| **The Vault** | The stores: the graph store (ArcadeDB), the analytics database (DuckDB inside the Conduit, or ClickHouse shared by several Conduits), search (OpenSearch; where a deployment has none, `postgres-fulltext`, the graph store's own reads, and the results page says search is limited to exact identifiers), PostgreSQL, the object store, and the models |

What passes between the Conduit and the graph store, the analytics store, graph algorithms and the model engines crosses one of four typed **ports**; the media store, the recognition pass and the search index's feed each have a narrower one beside them. The relational store (the audit table and the export ledger), the working-set store and the search index are not behind a port.

A port is a narrow interface (a Python `Protocol`) that everything above it may call and nothing else may.
Each has a conformance suite, written before any adapter, and an adapter is supported only once it
passes it. Swapping the engine behind a port, say a laptop's in-process DuckDB for a cluster's
ClickHouse, means writing one adapter and changing one line of configuration.

| Port | What passes through it |
| --- | --- |
| **GraphPort** | Typed traversal of the graph, with the person's clearance, handling codes and case datasets injected into it |
| **AnalyticsPort** | Events, trends and histograms, filtered the same way |
| **ComputePort** | Graph algorithms: centrality, communities, ownership chains, over what the reader can see |
| **ModelPort** | Extraction, vision, transcription and embedding, through the LiteLLM gateway |

Three narrower ports sit beside them: the **media store**, for content files (an S3-protocol store, or
Azure Blob); the **recognition port**, for the fast named-entity pass (Stanza by default); and the **search
index feed's source** (`IndexFeedSource`), through which the indexer alone reads each node as stored, unfiltered,
to build its search document (ADR-150). It is kept apart from GraphPort so that no route can reach that read:
every route is given a GraphPort and no other graph read, and who may see a search result is decided in the query to
the index, with the same clearance, handling codes and case datasets (ADR-149).

**Gremlin never leaves the Vault.** The Conduit builds the graph store's queries; the Glass never
sees one and never sends one. That keeps a move to another graph query language an adapter change,
and it is the security boundary: no analyst can write a traversal that steps around the access
filter.

## 3. Level 1: every component

![Level 1: every component by tier with the technology it is built on, the ports between the Conduit and the Vault, identity, the outside scheduler, and what each mode runs on](images/architecture/level-1.svg)

The level 1 diagram names the technology in each component; versions are those the release pins. The Glass tier is drawn as the places a person sees; in the code it is one pages service, a shell (the frame) and five areas behind it (section 4.1).
Small and Enterprise use the cloud's managed services where the diagram's last row says.

**One door in.** A front proxy (Caddy) is the only published port: 443 on Lite (bound to the
machine itself), 80 and 443 with HTTPS on Enterprise and on Small in the cloud, and 443 alone on Small on your own server
(80 too only with `redirect_http`, as a redirect). Behind it, at the deployment's
address, are the Glass and sign-in at `id.`.

**No route out by default.** Every container sits on an internal network with no route to the
internet. A container joins the egress network only when a configured feature needs it: the model
downloads, the proxy's certificate, a client's own model provider, mail, an organisation's own
sign-in, online map tiles, and on Small and Enterprise the cloud's managed services.

**One set of images, three modes.** Lite runs on one computer under Docker; Small runs on one
server, in your cloud or your own network; Enterprise runs on Kubernetes (EKS or AKS). The same images
and the same acceptance suite serve all three. The administration guide's section 1 compares them.
A release's images are built for `linux/amd64` and `linux/arm64`, and Lite builds its own on the computer
it is installed on, an Apple Silicon Mac among them: every package the recogniser installs by hash names
a wheel for each of the two platforms.
A namespace on an organisation's own shared Kubernetes platform is a profile of its own, `cloud-platform`
(the administration guide's section 6a): the platform's managed services, non-root containers, sign-in
through the organisation's Entra ID, and a single-copy shape for a proof of concept. There the Conduit's image is built without Java (so no basemap
is built on the platform), and the second extraction engine, Laurium, has an image of its own.

## 4. The four places

The Glass holds four **places**, named as the pages name them. A person sees only the places their roles open; a place hidden from
them is one whose every route also refuses them, so hiding is never the control.

| Place | For | Holds |
| --- | --- | --- |
| **Analyse networks** | Investigate a case: search, expand, map, read its figures and its boards | Case · Boards · the case's **Reports** pages: Reports, Figures, Trends, Published and Data feeds |
| **Load data** | Bring data in: sources, pipelines, the domain model and held rows | Domain model · Data sources · Data mappings (the Dataset map and the Pipeline editor) · Lists · Runs and schedules (with *Held rows*, a dataset's, released or rejected under its run) · Data submissions · Provenance reports |
| **Rules and alerts** | Work the alerts that rules and watches raise, and write what raises them | Alerts (open and closed) · Alert rules (one kind of item, several items, hotlists, screening lists, all alert rules) · a way to the case's Reports pages |
| **Admin** | Run the deployment: people, roles, teams, datasets, models, maps and operations | Sections, each shown only to the holder of its right |

Reports is an **area** of the code (its own folder, with its own owner, see 4.1) and its pages sit under Analyse networks, because a report
belongs to a case. A switcher in the top bar lists the places (keys G, I, R and A); under the GOV.UK theme the switch sits
inside the GOV.UK header. Releases between environments are made in Load data, and rules are
written in the rule editor under Rules and alerts.

### 4.1 The Glass as server-rendered pages, and its canvases

The Glass is **server-rendered pages** from the `pages` service (`apps/pages`: Node, Express, Nunjucks and esbuild), on every
install (ADR-152). There is no React workspace: 0.7.5 removed it. The pages
are complete without a script; a script, where there is one, adds to a page that already works. Code both trees share is plain
TypeScript in `packages/glass-shared`, which imports no React and no drawing library. A theme (`packages/themes/<name>`; the GOV.UK
theme is the one in use) holds a tree's markup, its stylesheet and its words, and a theme's own colours live only in its folder.
Pages are neutral about the domain packs: a view never names a domain pack's classes.

**The shell, the areas and their walls** (ADR-163, accepted 23 December 2026). The pages service is one frame with areas behind it.
The **shell** (`apps/pages/areas/shell/server/`) is the frame: sign-in and the session (`oidc`, `identity`, `sessionStore`,
`sessionPolicy`, `sessionEvents`, `loginState`, `accessToken`, `csrf`, `providerSessions`), the security headers (`headers`), the
forwarder and stream to the Conduit (`forward`, `stream`, `v1`), the page-state store over the session's own keys (`pageState`),
the session's stores (`expressStore`, `valkey`) and the help index; its **door** (`door.ts`) is the one entry an area reaches the
frame by. Each place's code is an **area** in its own folder beside it (`case-workspace`, `load-data`, `rules-and-alerts`, `reports`,
`admin`); a file there belongs to its area with no line in `areas.json`. The walls are checked in the build, not left to habit: an
import from one area into another, or into the shell, fails unless it is listed with its reason in `reachAcrossAllowed.json`
(`reachAcross.mjs`, the test RA0), and no entry there may name a file inside `shell/server/` other than the door (RA11). The frame's
files moved without a change to what they answer, and the stored shape of the session did not change: nobody was signed out. The
front proxy sends `Strict-Transport-Security` (`max-age=31536000`, no `includeSubDomains`, no `preload`) on Small and Enterprise
over HTTPS, in place of the identity provider's own; on Lite it sends none and takes the identity provider's off (ADR-163 step 4;
`harness/site.py`). The pages service sends none.

**Why one service with walls, and not separately deployed front ends.** The front end is one service with walls inside it. It is not a
set of micro-frontends, each built and deployed by itself. The reasons come from the front-end path the owner agreed on 15 December
2026 (ADR-160, ADR-163). A page must work as HTML first, so the areas are joined on the server by address, never put together in the
browser, which is how most micro-frontend set-ups work. Access control does not move: the Conduit checks every request whichever area
asked. Every image apart is one more thing to build, scan, sign and patch. And the problem the walls solve is who owns what, which a
folder, an owner and a check solve without a second deployment.

What the walls already give:

- **One owner for each area.** The case workspace, Load data, Rules and alerts, Reports and Admin each have a folder and an owner, and the
  shell (the frame, with sign-in, the session and the headers) has its own. Nobody changes a page they do not own.
- **One door.** An area reaches the frame only through the door (`door.ts`); the build fails on an import across an area, or into the
  shell, that is not listed with its reason (RA0, RA11).
- **A library versioned for each area.** Each area's parts of the shared library have their own version and their own change log
  (`CHANGELOG.<area>.md`, from 1.0.0), and parts that several areas use are `shared`. A test holds each part to one area and one log.
- **Each area's help topics are its own data**, read by the shell's help index, which imports no area's code.

**When it would be right to split an area into its own deployment.** Only when a team or a release schedule gains from it: one area needs
to be released on a different rhythm from the rest, or run by a team that should not be able to change the others. Admin or Load data,
the least connected, would go first. What is ready for that: the walls, the one door, the library versions for each area, and the
session kept in the frame, so that an area that ran apart would only be handed who is signed in. **What is deliberately not built:** an
image of its own for any area; a way for the shell to fetch an area's page from another service; and a session split by area (the
stored shape of the session is unchanged). Nothing here promises any of it in a release.

**Canvases.** A canvas is a drawn surface a person works on: the live graph, the case map, the dataset map and the pipeline
canvas in Load data. ADR-155 sets one density for them all, and one control. The control is built once and every canvas uses it:

| Part | Where | What it does |
| --- | --- | --- |
| The macro | `packages/themes/govuk/ui/canvasZoom.njk` | Draws the group: **Zoom out**, the percentage, **Zoom in**, **Fit to view** and **Full screen**, each button with its spoken name. Drawn hidden for a canvas whose script shows it |
| The full-screen module | `modules/canvas-zoom.ts` (`mountCanvasZoom`) | Full screen: keeps the protective marking on screen, hides the side column until **Show side column**, adds **Exit full screen (Esc)**; Esc clears a selection first, then leaves |
| The page's own module | the graph's, `modules/map/case-map.page.ts`, `modules/svg-zoom.ts` | Owns zoom in, zoom out and fit for its canvas. `svg-zoom.ts` serves both server-drawn canvases (it scales the drawing's width and height, so its coordinates do not change) |

The live graph's one-row toolbar (Layout, Strictness, Communities, Ranking, Grid, Labels, Icons, Tools), its compact legend, its
bubbles and community boundaries, **Where to start** and its folded timeline dock are ADR-155's other decisions. Without a
script a canvas is its server-drawn picture and its tables, and its full screen button is not offered.

## 5. Cases and datasets

**A dataset** is a body of loaded data with one **domain model** (from a starter pack such as FIBO,
NIEM or STIX, or bare people, objects, locations and events), its own unit and its own highest
marking. Datasets are of three kinds: *Source* (loaded through the Ingest Studio), *Composite* (read
from several sources, read-only for now) and *Drawn* (made by drawing, below).

**A case** is the only container an analyst works in. Each case reads **one dataset**, and every
search, path, expansion, count and watch stays inside it. Each person holds a level on a case:
Viewer, Editor or Author.

**A case for each dataset.** Every dataset has one case of its own, made when it is first made live and
named for it. It holds the dataset's own reports and its dataset-wide alerts. A dataset's **Authors**
are the Authors of the dataset's case: they answer for the dataset.

**A case's analyst layer.** What analysts write in a case (marking a record by hand, a link drawn by
hand, a drawing board's items) goes into that case's own **analyst layer**, read together with the
dataset and never written into it. No other case sees the layer, and none can infer it from a
degree, a path length or a count. Accepted model proposals and extractions are written to the
dataset as before.

**Drawing boards.** A board belongs to a case. On it an analyst declares a person, an account or a
place and draws the links between them; each drawn item carries a marking, a grading in the
deployment's scheme and a source. A drawing started with no case makes a **drawn dataset** of its
own, with its own case and a board. **Promotion** sends drawn items into the case's dataset as one
load, checked against its highest marking and model, committed at once or reviewed by one of its
Authors first, as the dataset's policy says; a removed case's layer is merged the same way or deleted.
A drawn dataset is **merged into another** the same way, as one load into the target, after its types are
mapped onto the target's model and its likely matches proposed as scored links for a person to confirm (never
merged in storage); its boards then become views of the case.

**Views, never branches.** A **case view** is a saved lens on a case: what was drawn, the filters and
the period. Opening one reads the case through it, read-only. There are no branches and no copies of
a case.

**Records are never merged.** Records that look like the same person are joined by a scored
*same as* link and shown as one at the strictness the case is set to. Change the strictness and they
come apart again.

**What a model says is inferred.** Anything a model produces stays *inferred*, drawn dashed, until a
person confirms it. No confidence threshold promotes it on anyone's behalf.

## 6. Access control in the store

- **Every record carries its handling**: a classification, handling codes, an action code and a
  sanitisation code, set at load and checked again, item by item, at export.
- **The person travels with every read.** The Conduit resolves who is asking from the token and passes
  them into every read, counts included: through the ports for the graph store, the analytics store and graph
  algorithms, and in the query itself for the search index. The adapter puts the filter into the
  traversal or the `WHERE` clause. A record the reader may not see is absent, and so is any degree,
  path length, histogram bucket or figure that would reveal it. Each adapter's conformance suite
  holds it to that.
- **Seeing is not doing.** A case level and a right are checked before a route runs (a missing level
  answers as a missing case); neither widens what the reader may see.
- **A rule kept just for one person is theirs alone, in the store.** Its owner is part of the query
  that reads it, so to anyone else it is absent; a change, test or retirement by anyone else is
  refused in the store, under the rule's lock, and so is a change that would share it. The audit's
  own read leaves out every entry naming another person's private rule, administrators included
  (the owner's R202 and R208).
- **The Glass never sees** a store's query language, a source system's identifier or an unfiltered
  count.
- **Nothing is cut silently.** A result over the working set's limit is refused with a typed
  `limit_exceeded` and two choices (filter first, or run it as a batch job, whose result is kept with
  the job), never truncated. There are no saved views (R146).
- **Reads and writes of case data are audited**, with who, when and what. Case reads, refusals of access
  to a case and changes are recorded; an expansion that crosses a handling boundary needs a
  justification, which is recorded with it. A failed audit write fails the request. Here *access* means
  every read and write of case data. The reference reads that carry none, the type list and map tiles,
  are outside it.
- **Exports are recorded in a ledger.** It holds who, when, which case, the handling level and a
  withheld flag for report, assessment and feed exports.
- **What is not audited, by design:** deployment metadata (the ontology, map providers, ingest
  connectors, packs and transforms, the tile proxy), some reads on a case (link types, promotable
  items, link history and the case brief) and the export ledger's own listing. Refusals other than
  refusals of case access, connector reads and Studio recipes are not audited either.
- **Every model call is recorded**, with who asked, for which case, the engine and model that answered and the outcome
  (answered, refused, errored or interrupted), in one `model_call` row per call; names only, never a prompt, an answer, a key
  or an engine's address. A call whose row cannot be written gets no answer. **Sign-ins are recorded by the product**: a
  `sign_in` and a `sign_out` the pages service reports, and a `sign_in_seen` the first time the Conduit sees a session; never the
  token or any claim's value. Refused sign-in attempts stay in the identity provider's own log.

### 6.1 Who may do what

- **Three things decide, and each must agree.** What a person may *see* comes from their units, their clearance and their
  handling codes, in the store's own query (above). What they may *do* in a case comes from their level in it, Viewer, Editor
  or Author: `work_cases` makes a person an Editor of every case of their unit and `read_cases` a Viewer, and being made a
  case's Author can raise that, never widen what they see; no level, another unit's case and no such case all answer as a
  missing case (`services/api/investigations.py`). And each action needs its **right**, declared on the route and checked
  before the route runs (`require_right`, `services/api/app.py`); a test holds every route to the right the table gives it,
  and refuses a route with none unless its reason is written down (`tests/services/api/test_route_rights.py`).
- **Rights are small parts.** A case's work is nine rights (`work_graph`, `search_records`, `work_boards`, `work_dossiers`,
  `write_case_reports`, `read_documents`, `work_brief`, `watch_in_case`, `work_matches`), which replaced 0.7.6's
  `investigate`; administration is seven (`manage_markings`, `manage_datasets`, `manage_cases`, `manage_connections`,
  `manage_appearance`, `manage_private_rules`, `manage_system`), and `administer_system` is kept as all seven together
  (`packages/schemas/rights.py`). A role is a bundle of rights, and a person may also be given one right alone. Each right
  is described by what it lets a route do, read, create, change or remove; that description is not itself checked:
  read-only work is held by the case level (a Viewer changes nothing of the case: what a Viewer may save is their own, their
  layout, a view they made, their own watch's schedule) and by the right each route asks. What a page offers
  follows the person's rights, and every route still checks for itself.
- **What takes two people.** A shared rule goes live only when someone other than its writers deploys it, and a rule for
  the whole deployment, or stopping one, waits as a pending version for a second administrator
  (`services/api/typology_rules.py`). A high-severity alert someone else may see is closed only when another triager
  approves (`services/api/alert_queue.py`). Submitted data is checked by a second person and merged by a third
  (`services/api/submissions.py`). A new version of the installation's connection-strength influencers waits for another
  holder of its right (`services/api/strength_influencers.py`). **Nobody can give themselves, or anyone,** a right they do
  not hold, a clearance above their own or a handling code they cannot receive, and nobody can disable or remove their own
  account (`services/api/app.py`, `services/api/custom_roles.py`).
- **Sign-in.** A person's token is checked in one place, `get_principal` (`services/api/app.py`, with
  `packages/principal_auth`): its signature, audience, issuer and required claims. The claims it checked travel with the
  person, and the token is not read again; a service account's token has its own check (`services/api/service_identity.py`).
  The pages service keeps the token in its server-side session store and never sends it to the browser. Its session
  cookie is `HttpOnly`, `Secure` and `SameSite=Lax`; every form carries an anti-forgery field (`_csrf`), checked in constant
  time; and its pages carry a content security policy with nonces, `frame-ancestors 'none'`, `Referrer-Policy: same-origin`
  and no caching (`apps/pages/areas/shell/server/`). The front proxy sets HSTS on Small and Enterprise served over HTTPS
  (`harness/site.py`).
- **An item in use.** An item a judgement or a dossier uses cannot be withdrawn from a board: it is locked, checked under
  the same lock a judgement's save takes, whatever the person withdrawing it can read (`services/api/boards.py`,
  `services/api/assessments.py`). An item whose load is taken back is marked, not locked: a dossier entry that cited it says
  only "An item that was here has been withdrawn.", with nothing of the item (`services/api/dossier_service.py`).
- **Known, and not yet closed.** Giving the `osprey-admin` role still asks the giver's role's name, not a right: the one
  role-name check left (`services/api/app.py`). A right's read, create, change and remove are described, not checked (above).
  Refused sign-in attempts are kept in the identity provider's own log, not the product's audit. Lite carries no HSTS. An
  independent accessibility audit, a penetration test and a data protection impact assessment are planned and not yet done.

## 7. Where the data lives during analysis

- **The persistent graph** is in the Vault and may be very large. Nobody queries it interactively.
- **The working set** is what one analyst is investigating: the subgraph they have expanded into and
  its events, bounded at 50,000 nodes and 250,000 links, held server-side in Valkey for the case and
  streamed to the browser as changes.
- **The browser set** is the working set in the browser's memory. The timeline brush, the map view and
  the filters work on it with no network call, which is why the views filter each other at once.
- **Kept out of the graph:** screening lists (their own store), held rows (a quarantine until a person
  releases or rejects them), and KYC status and risk, which are worked out at each read, as the reader,
  and never stored.

## 8. Every interface, and what crosses it

Each interface has one direction, one owner and one guard. The administration guide's *How the service
is built* gives the same table with each interface's transport.

| Interface | From → to | What crosses | Guarded by |
| --- | --- | --- | --- |
| **The front door** | Browser → Caddy → the Glass, the Conduit (`/v1`), sign-in at `id.` | Every request | The only published port |
| **Sign-in and token** | The Glass → identity provider → the Conduit | Credentials, typed only at the identity provider; then who the person is, their clearance, unit, handling codes and roles | Every token's signature checked on every call |
| **Rights** | The Conduit → the Glass (`GET /v1/me/rights`) | What this person may do; the places and menus follow it | Each route checks its own right |
| **The API** | The Glass → the Conduit (`/v1/…`) | Searches, working sets, edits, loads, figures, exports; every route has an entry in the **register** (its right and its reason; Admin › API register shows it), and a new route is first written down on a **route card** (who needs it, on which page, which right) | Access control inside each store query; `limit_exceeded`, never a silent cut |
| **Live updates** | The Conduit → the Glass | Changes to the open case; progress | A one-time ticket, the person's own |
| **Administration** | Admin → the Conduit (`/v1/admin/…`) → the identity provider | People, roles, teams, datasets, models, maps, operations, audit | Each section's own right |
| **GraphPort** | The Conduit → ArcadeDB | Typed traversals; writes; a load's revert | The reader's clearance, handling codes and case dataset inside the traversal |
| **AnalyticsPort** | The Conduit → DuckDB or ClickHouse | Event aggregates, trends and histograms | The same filters inside the query |
| **ComputePort** | The Conduit → rustworkx and NetworkX; the Glass → graphology | Centrality, communities, ownership chains | Computed over what the reader can see |
| **ModelPort** | The Conduit → LiteLLM → the local models, or a provider you configure | Text, images and audio; what returns is *inferred* | Each dataset's egress and the handling codes that may be sent |
| **Media store** | The Conduit and the ingest container → the object store | Content files, staging, site images, the tile cache | Private storage; files reach the Glass only through the Conduit |
| **Ingest** | The Ingest Studio, the ingest folder and connectors → the Conduit → the ingest container | Files and rows, loaded under a deployed pipeline | The pipeline rights; a run is made as the person who set it |
| **The run API** | An outside scheduler → the Conduit (`POST /v1/runs`, `GET /v1/runs/{run_id}`) | A start of a deployed pipeline it owns, and that run's status | Its own client credentials, never a person's (ADR-141); the run acts as the pipeline's owner |
| **Updates** | `ospreyflow update` → the repository's releases | The release list, its lock and its images | The release's signature, checked before anything changes |

## 9. Open source, and the licence traps

The build fails if a dependency's licence is not on the allowlist (Apache-2.0, MIT, the BSD
licences, ISC, MPL-2.0 and a short list of others). GPL and AGPL never pass; an LGPL package passes
only with a recorded exception, for dynamic linking alone.

The same rule decides what is chosen in the first place. Several well-known components were
avoided for their licence, in one of three ways: a licence that limits who may host or resell the
software, a commercial or proprietary licence that makes its use depend on a supplier's agreement, or
a licence that would bind the whole platform to the same terms, so that distributing it would mean
distributing everything built on it.
Where a component's licence was of one of these kinds, the service uses an open-source alternative
instead, or does not bundle the component. The avoided components, their licences and what is used in their place are recorded in the
internal specification's licence register (`spec/00_ARCHITECTURE.md`, section 7), beside the allowlist
itself.

**Data has licences too.** A screening list's licence is recorded before its connector ships. Two are
not confirmed for a customer's screening (the UN list; OpenSanctions, which is non-commercial only),
so their connectors read the service's own synthetic lists until they are. The service ships only
synthetic data: no real data is in the repository, its tests or its demonstrations, except a public
dataset an administrator chooses to download and add on their own deployment.

## 10. What it deliberately does not do

- **No real-time streaming ingestion.** Loads are batches and small batches, on demand, on a schedule
  or from a watched folder.
- **No vector search in the graph store.** Embeddings are kept in search, so the graph store stays
  swappable.
- **No multi-tenancy.** One deployment serves one organisation. Handling markings and datasets
  partition what each person reads within it; neither is a tenancy boundary.
- **No mobile client.** The service is for a desktop analyst; it is usable at 1024 pixels wide for
  review.
- **Not yet assessed.** The service is designed to meet the GDS Service Standard; an independent
  accessibility audit, a penetration test and a DPIA are planned, and only a service assessment panel
  can say a service meets the Standard.
- **Enterprise's in-cluster stores are not backed up by `ospreyflow backup` yet**: take snapshots of
  their volumes with the cloud's own tools (administration guide, section 13).
