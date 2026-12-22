# OspreyFlow

OspreyFlow is an open source intelligence mapping platform for crime analysis, anti-money-laundering,
fraud detection, and event monitoring and alerting, developed by Solirius Reply and released under the
Apache License 2.0. It is built for **intelligence stitching**: bringing together fragments
of information held in many places and many forms, working out which of them concern the same people,
organisations, accounts, phones, vehicles and places, and showing an analyst the picture they make,
with every link traceable to where it came from.

Network, social-network, pattern, temporal and geospatial analysis are five views of one working set,
not five separate tools.

## Why OspreyFlow is built this way

OspreyFlow is built to five constraints. The
[architecture guide](docs/architecture-guide.md) sets out all five in full, with what holds each today
and what is coming.

- **Software sovereignty:** the source is open, so you can verify what it does with your data and adapt
  it on your own timetable. It runs on infrastructure you choose, under the rules you set. Licensing
  and sovereignty, below, says more.
- **Data sovereignty:** the deployment runs on your own network. Its internal services have no route to
  the outside; only the front entry point is published. Using a hosted model service is off by default
  and can only be turned on by an administrator.
- **Privacy control:** what a person sees is meant to be bounded by handling markings and case
  membership, applied inside the store's own query. Some gaps on the read side are known and are
  listed in the architecture guide.
- **Security management:** case reads, refusals of access to a case and changes are audited, and
  report, assessment and feed exports go in a ledger (some other exports do not yet, and a ledger row
  for every export is coming). Recording every model call, and every sign-in, is coming.
- **Analytical accountability:** a judgement is saved with its evidence and a probability band, and
  what a model suggests stays *inferred* until a person confirms it.

## What intelligence stitching means

Information about one matter rarely sits in one place. A phone number appears in a call record, a
witness statement and a money-transfer form; a name is spelt three ways across three systems; a
vehicle is seen near two addresses a week apart. Each fragment on its own says little. Stitched
together, with care about what is known and what is only suggested, they show a network, a pattern
of movement or a sequence of events.

OspreyFlow does that stitching in five steps:

1. **Bring the material in.** Structured records (spreadsheets, database extracts, feeds) and
   unstructured material (documents, audio, images) are loaded through Pipelines, each recording
   where every item came from and when.
2. **Extract what it mentions.** The people, organisations, places and other things the case's domain
   model names are drawn out of the material, each kept with the passage, file or row it came from.
3. **Find what may be the same.** Records that may describe the same thing are linked as *probable
   matches*, each with a score and the reasons for it. Nothing is merged: the analyst chooses how
   strict the matching is, and confirms or rejects each link.
4. **See it as one picture.** The case's working set is read as a network, a map, a timeline and
   reports at once; a filter in one view applies in all of them, and the network is also available as
   accessible tables.
5. **Record the judgement.** An analyst's judgement is saved with its evidence and a probability band.
   Anything a model suggests stays *inferred* until a person confirms it, and what each person may see
   is bounded by handling markings and case membership.

Every demonstration and test uses synthetic data only; the product ships with no real data.

## Licensing and sovereignty

OspreyFlow is open-source software released under the Apache 2.0 licence. You may read it, change it,
host it yourself and replace the parts that sit behind a defined interface (three supporting
stores do not yet), without a supplier's agreement standing between you and
the software that holds your information.

### How the licensing is controlled

- **The product:** Apache 2.0.
- **Software it depends on:** permissive open-source licences only, such as Apache 2.0, MIT and BSD.
  An automated check runs on every change and fails the build if a dependency falls outside the
  approved list. Software under the GPL or AGPL is never admitted as a dependency of the product's
  code.
- **Everything that is not code:** model weights, map data, fonts and base images are each recorded
  in a licence register, with the version used, the licence and where it was read. Every model the
  product uses is under Apache 2.0 or MIT. A release is refused while any entry is unconfirmed. Two
  entries are open source under copyleft terms that do not reach OspreyFlow's own code: the Java
  runtime image the graph store runs on (GPL 2.0 with the Classpath exception) and the media tool
  ffmpeg (LGPL 2.1). The GOV.UK theme's typeface may be used only on services on GOV.UK domains.
- **Components avoided by design:** well-known components were left out where their licence limits
  who may host or resell the software, depends on a commercial agreement, or would bind the whole
  platform to the same terms.

### Software sovereignty: you control the software

- **Read and change:** the source is open, so you can verify what it does with your data and adapt it
  on your own timetable.
- **Host:** it runs on infrastructure you choose, under the rules you set.
- **Replace:** the graph store, the analytics store, graph algorithms, the model engines, the media
  store and the recognition service each sit behind a defined interface, so one can be exchanged
  without rebuilding the rest.

### Data sovereignty: you control what leaves

- **Your network:** the deployment runs on your own network. Its internal services have no route to
  the outside; only the front entry point is published.
- **Local models:** the AI models run inside the deployment. Using a hosted model service is off by
  default and can only be turned on by an administrator.
- **Per-dataset control:** if a hosted model is turned on, each dataset has its own setting for
  whether anything may be sent, and every dataset starts at "nothing".
- **Synthetic data only:** the product ships with no real data. Its tests and demonstrations use
  synthetic data.

### Current limits, stated plainly

- A first installation needs internet access to fetch the software and the model files. An offline
  bundle is available for updates.
- A default installation fetches its model files at start-up, and a deployment on a secure web
  address fetches its certificate unless you supply your own.
- Three supporting stores (the relational store, the working-set store and the search index) are open
  source and self-hosted, but are not yet behind a replaceable interface.
- The licence checks cover the product's dependencies and the register's entries. They do not yet
  read the licence of every operating-system package inside each container image.
- An automated test proving that no page requests anything from outside the deployment is planned and
  not yet in place.
- Where the deployment is hosted, and under which jurisdiction, is your decision; the product does not
  fix it.

## What is new in 0.7.6

- **One marking by default.** A new install has a single marking, OFFICIAL unless you name another at install, shown on the strip at the top of every page; no form asks for a marking or a clearance, and the demo packs load at that one marking.
- **The live graph's Analyse panel** sits beside the graph: *How are these connected?*, Query and Metrics switch in place, and Find the connection lights its route on the graph. **Ask AI** is beside Search on every page, for people who may ask the model.
- **Load data hides what your rights do not allow**, can make a **new dataset**, and shows its Data sources as one table. A release can be promoted to live from the install that exported it, and a report's definition can be exported and imported as one file.
- **The timeline, the case map and Admin follow the new prototype:** lanes drawn to its numbers, a side column and a scale bar on the map, and every table on Admin's pages can be resized.
- **Sign-in with an access-token provider** on Lite and Small, and **initial people** on the deployment's own sign-in. No password or token is passed on a command line any more.
- **Newer components:** probable matches are scored by Splink 5.0.0, and the graph store is ArcadeDB 26.11.1, which fixes CVE-2026-119577.
- **Updating from 0.7.5** is `ospreyflow update`; the notes under *Upgrading from 0.7.5* in `CHANGELOG.md` say what changes (a trained version's probable-match scores may move a little; a registered dashboard needs its cases chosen in Admin › Dashboards).

## What it does

- **Intelligence mapping.** One case, read as a network, a map, a timeline and reports, with a
  filter in one view applying in all of them; the network also as accessible tables (the Matrix
  view). Every element keeps where it came from, and anything a model suggests stays *inferred*
  until a person confirms it.
- **Monitoring and alerting.** One queue for every alert an analyst may see: hotlists with review
  dates, rules written as plain sentences and previewed on the last 90 days before they go live,
  typology and anti-money-laundering templates, and screening lists (connectors for the UK Sanctions
  List, OFAC, the EU, the UN and OpenSanctions, proven on synthetic files) re-screened when a new
  version arrives. Rules run on each load, before or after it commits, or on a schedule; the data
  engineer chooses each pipeline's checks and sees what a sample would raise. Closing an alert
  takes a reason, and a second person approves a whole-deployment rule or a high-severity close.
  Alerts feed alert trends, and their figures are drawn on the case's Figures page.
- **Connection strength.** How strong a link is drawn rests on its own count and recency, on
  influencers that boost a kind of link (direct contact, or a record or dataset that evidences it),
  and on how rare a shared value is. All of it is worked out over what each viewer may see, shown
  in the legend, filtered in Metrics, explained in the Inspector and usable in a rule. An
  installation can reproduce a client's own scoring (client parity); installation-wide changes need
  a second person.
- **Starters.** `ospreyflow install --starter <theme>-<domain>`: the OspreyFlow or GOV.UK theme with
  a crime, anti-money-laundering, fraud, cyber or blank domain and its synthetic demo data. Several
  deployments can run side by side (`--name`, `ospreyflow deployments`, `ospreyflow switch`), and
  `ospreyflow demo add public` loads a public dataset of your choosing (the IEEE VAST Challenge
  datasets are catalogued; you download them yourself).
- **GOV.UK.** The GOV.UK theme (header, footer, crown, GDS Transport, phase banner and the service's
  own name) is a deployment setting, not a fork. OspreyFlow is designed to meet the GDS Service
  Standard; an independent accessibility audit, a penetration test and a DPIA are planned, and only
  a service assessment panel can say a service meets the Standard. A gov.uk service is served over
  HTTPS (Small or Enterprise); Lite answers on its own computer alone.
- **Model engines.** The local model answers by default. An administrator may enable hosted engines
  and give each its key in Admin › Models (or `ospreyflow models key <name>`); material leaves only when both its
  handling code and its dataset allow it, and each engine shows whether a privacy contract covers it.

## Start here

New to OspreyFlow? Begin with the guide for what you will do with it. Each is in `docs/`, as
Markdown and as a PDF with screenshots (`docs/pdf/`):

| If you are… | Read | It covers |
| --- | --- | --- |
| **Installing or running it** | [Installation and Administration Guide](docs/administration-guide.md) ([PDF](docs/pdf/administration-guide.pdf)) | How it is built; choosing Lite, Small or Enterprise; what each needs; installing, running, people and accounts, backups, updates; every setting |
| **An analyst** | [User Guide](docs/user-guide.md) ([PDF](docs/pdf/user-guide.pdf)) | Signing in, cases, the graph, map, timeline and reports, alerts and watches, and how what you see is decided |
| **A data engineer** | [Developer Guide](docs/developer-guide.md) ([PDF](docs/pdf/developer-guide.pdf)) | The Ingest Studio from a first pipeline to a scheduled one, the domain model, held rows, screening lists, the API |

The rest of this page is the short version: how it is built, what you need, and the commands to
install it.

## How it is built

Three tiers, with four typed ports (and three narrower ones beside them) between the Conduit and the
Vault:

- **The Glass** — what a person uses: server-rendered pages in the GOV.UK style (`apps/pages`), with a live graph, timeline, map, dossier and search. There is no separate browser application: the pages are the front end on every install.
- **The Conduit** — stateless middleware: API, working-set service, extraction orchestration,
  entity resolution, model routing, access control.
- **The Vault** — persistence and compute: graph store, columnar analytics engine, graph compute
  engine, model servers, object store.

A port is a narrow interface (a Python `Protocol`) that everything above it is allowed to call and
nothing else. Swapping the engine behind a port — a laptop's in-process DuckDB for ClickHouse shared
by a cluster's Conduits, say — means writing one adapter and changing one line of configuration;
nothing above the port changes, and the adapter is only supported once it passes the same
conformance suite every other adapter behind that port passes. Not every store is behind a port: the
relational database (the audit table and the export ledger), the working-set store and the search index are
not, so replacing one of those is not an adapter's work. The architecture guide's section 2 says which is
which. The guides above describe the architecture each reader needs.

## Before you install

OspreyFlow installs in three profiles: **Lite** (one computer), **Small** (one server, in your cloud or on your own server) and **Enterprise** (a Kubernetes cluster). The pages are the same in each.

| Mode | What you need |
| --- | --- |
| **Lite** — one machine | Docker (Docker Desktop on Windows with the WSL 2 back end, and on macOS; Docker Engine with Compose v2 on Linux), set to start when you sign in; 16 GB of memory for Docker (32 GB is comfortable); 60 GB of free disk plus the demo packs you choose; Git; internet for the first install; on Linux, optionally, an NVIDIA GPU for the local model, with its driver and the NVIDIA Container Toolkit (administration guide, section 5a.4) |
| **Small** — one VM in your cloud | an AWS or Azure account with the permissions the install lists; OpenTofu; that cloud's command line, signed in; a DNS name you control |
| **Small on your own server** — one Linux VM in your network | the server: `amd64`, 32 GB of memory, 60 GB free where Docker keeps its data, Docker Engine with Compose v2 enabled at boot, Git, uv, Python 3.12, a synchronised clock, port 443 free; from your organisation: three names in its DNS and a certificate naming them, with its key; outbound access to the releases; for sign-in through the organisation, OspreyFlow registered as an application with its identity provider and a route from the server to it; optionally, an NVIDIA GPU for the local model, with its driver and the NVIDIA Container Toolkit installed (`server.gpu: nvidia`, section 5a.4) |
| **Enterprise** — Kubernetes | to build the cluster: an AWS or Azure account, OpenTofu, that cloud's command line signed in (and `kubelogin` on Azure), kubectl, Helm, Git and uv, the addresses you work from, and a DNS name you control; or an EKS or AKS cluster `kubectl` already reaches, with the cloud's managed PostgreSQL, Valkey and object store and a storage class several pods can share (EFS on AWS, Azure Files on Azure). The models run on ordinary nodes for now |

`ospreyflow doctor` checks these for the mode you choose and says what to fix.

## Installing and running it

Install the command once, from a checkout of this repository, `https://github.com/aykr/OspreyFlow`
(`install.ps1` on Windows):

```
git clone https://github.com/aykr/OspreyFlow.git
cd OspreyFlow
sh install.sh
```

Then:

```
ospreyflow doctor                      # are the prerequisites in place?
ospreyflow install --mode lite         # asks a few questions in the terminal
ospreyflow open                        # the Glass in your browser
```

Every question `install` asks can be answered in a file instead (`--config install.yaml --yes`), so
a tester or a CI job installs without prompts. `install` shows its progress as it goes (Docker's own
output, and a line as each stage starts and ends with its time); a script or CI job adds `--quiet`
for none of it. The other verbs: `status`, `start` (`--build` to rebuild from this checkout), `stop`, `logs`, `demo list` and `demo add`, `backup`, `restore`,
`repair-sign-in` (when nobody can sign in), `apply` (a changed `osprey.yaml`, keeping every secret),
`models` (the model engines and their keys), `starters`, `deployments`, `switch` and `uninstall`.
Every operator task is an `ospreyflow`
verb; `make` targets are for developers working on OspreyFlow itself.

**The command line alone.** Every install is answered in the terminal, by flags or from an answers file; there is no install page. A GOV.UK install from the command line is headless. The administration guide's sections 1a, 4.1 and 6a say the same.

**Demo packs** load into cases of their own: the synthetic ones generated here, and PaySim
(simulated), which you download. Every demo is synthetic: no pack holds real people's data. The
administration guide's section 11 has the details.

**Small** is built from your own machine: `ospreyflow install --mode small --cloud aws` (or
`azure`) creates the server and the cloud's managed database and storage with OpenTofu, and the
server installs OspreyFlow on its first boot. **Small on your own server** is installed on the
server itself, with every store in a container and your organisation's own certificate:
`ospreyflow doctor --mode small --config install.yaml`, then `ospreyflow install --mode small
--config install.yaml --force`, with a `server:` section naming the address and the certificate's
files (the administration guide, section 5a). It publishes port 443 alone, sizes the stores to the
server's memory (`server.memory_gib: auto`), writes its backups to `server.backups`, and moves to a
new release with `ospreyflow update`. With a `sign_in:` section, people sign in with their
organisation's own account — Microsoft Entra ID, ADFS or any OpenID Connect provider — and have no
role until an administrator grants one (section 5a.1). **Enterprise** is built the same way:
`ospreyflow install --mode enterprise --cloud aws` (or `azure`) makes an EKS or AKS cluster and the
cloud's managed services with OpenTofu (`deploy/opentofu/cluster/`), its API open only to the
addresses you name in `cloud.api_cidrs`, then installs onto it. Onto a cluster your `kubectl` and
`helm` already reach, leave out `--cloud` and name the managed services and the cluster's storage
classes in the answers yourself. It installs the Helm chart in `deploy/helm/ospreyflow`, makes its Secret and the first
administrator (who signs in with a one-time code it prints once), and tells you the address to point
your names at. Running it again changes no password and replaces no account.

The sign-in details of the accounts the install makes are in the deployment's own
`deploy/generated/<profile>/deployment.env`; the command never prints a password.

## Releases and updates

A checkout of a release tag (`vMAJOR.MINOR.PATCH`) installs that release's own images, after
checking they are signed by this repository's release workflow; any other checkout builds from
source (`install --build` builds on a tag too). Each release's notes are its section of
`CHANGELOG.md`.

**Maintainer's manifest.** Each release has, beside its `versions.lock`, `maintainer-manifest.md`
and `maintainer-manifest.csv`: every tracked file at the tag, with its area, language, lines, whether
it is a test or generated, and which release image carries it, each signed as the lock is. Find them
on the release's page under Releases on the repository's page. To make it for any tag or commit yourself:
`python -m scripts.maintainer_manifest --ref <tag> --out <folder>` (administration guide, §14.1).

**Is there a newer release?** Nothing checks on its own: an administrator asks, from the host. Ask:

```
ospreyflow update --check     # asks the repository's releases; Admin → System shows the answer
```

Run it whenever you like, or add it to this computer's scheduler (`0 8 * * 1 ospreyflow update
--check` in cron, each Monday). A private repository needs `GITHUB_TOKEN` set to a token that can
read it.

**Updating** depends on how you installed. v0.7.5 itself is installed fresh: no earlier deployment
(0.6.x or 0.7.0) is moved to it, and what follows is how a v0.7.5 deployment moves to a later release.
A v0.7.5 deployment moves to v0.7.6 in just that way, and the *Upgrading from 0.7.5* notes in `CHANGELOG.md`
say what changes.

| Your install | Update it with |
| --- | --- |
| Lite, from a release tag | `ospreyflow update` (or `--to vX.Y.Z`) |
| Lite, built from this checkout | `git pull`, then `ospreyflow start --build` — `update` refuses a built install |
| Small | not yet by `update`: its backup step refuses a managed database (see the administration guide, section 14) |
| Enterprise | check out the release's tag and run the install again; the chart upgrades in place |

`update` checks every image's signature first and changes nothing if one fails; then it backs up
every store, moves to the release and checks it is running. If anything goes wrong, it puts the
previous release and its data back. For a machine that cannot reach GitHub, make one file on a
machine that can and carry it across; it is checked again there with no network at all:

```
ospreyflow update --make-bundle ospreyflow-v1.2.0.tar --to v1.2.0     # on the connected machine
ospreyflow update --from ospreyflow-v1.2.0.tar                         # on the one to update
```

## Where things are

- **`apps/`** — the Glass, as server-rendered pages (`apps/pages`).
- **`services/`, `packages/`** — the Conduit, the workers, and the shared schemas, ports and
  adapters.
- **`harness/`** — what renders, starts, checks, backs up and restores a deployment; the
  `ospreyflow` command (`cli/`) drives it.
- **`deploy/`** — the Helm chart for Enterprise (`helm/ospreyflow`), the OpenTofu modules that build
  Small's server (`opentofu/small/aws`, `opentofu/small/azure`) and Enterprise's cluster
  (`opentofu/cluster/aws`, `opentofu/cluster/azure`).
- **`scripts/`** — the demo packs (`python -m scripts.demo_packs`) and their seeds.
- **`docs/`** — the three guides, their screenshots, and their PDFs.

The full specification and the build's own record are kept in the developer repository, alongside
the test suites and the release tooling.

## Licence

Apache License 2.0 — see `LICENSE`. Copyright 2026 The OspreyFlow Authors; see `NOTICE`.
