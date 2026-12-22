# OspreyFlow — Data protection impact assessment (DPIA) template

A template for your organisation to fill in as part of its own data protection impact assessment of
OspreyFlow. It is pre-filled wherever the service itself decides the answer, from the code as built
(each such line says what is **built**, and names what is **not built yet**). Wherever only your
organisation can answer (the lawful basis, who your data protection officer is, how long you choose to
keep something, who owns a risk) it says **[to complete]**.

This template is not a DPIA, and filling it in does not make one. Your organisation's data protection
officer decides whether an assessment is needed and signs it off. The independent accessibility audit,
the penetration test and the DPIA of the service itself are **planned**.

The other guides in this folder are the [administration guide](administration-guide.md) (its section
16a summarises this template), the [user guide](user-guide.md), the
[developer guide](developer-guide.md) and the [architecture guide](architecture-guide.md).

<!-- document-control:begin -->
## Document control

**Version 1.0** · 2026-12-18 · For OspreyFlow unreleased · Draft

| Version | Date | What changed |
| --- | --- | --- |
| 1.0 | 2026-12-18 | First issue (0.7.6): the template for your organisation's DPIA, pre-filled from the code, with the Ask record's fields held to the code by a test. |

<!-- document-control:end -->

## Your organisation's details

| Item | Entry |
| --- | --- |
| Organisation and deployment | [to complete] |
| Who is the controller, and who processes for them | [to complete] |
| The implementation party (who implements and supports this installation, and so may process for the controller) | Recorded for this installation, read-only, in Admin › About this installation; it is set when the service is installed. If it reads "Not recorded": [to complete] |
| Data protection officer | [to complete] |
| The purpose of the processing | [to complete] |
| The lawful basis (and, for special category or law enforcement data, the condition or the schedule that applies) | [to complete] |
| Whether the data is personal data at all in your use (the service is designed for case data, which usually is) | [to complete] |
| Who was consulted (people whose data is in it, or those who speak for them; your security officer) | [to complete] |
| Date, version and sign-off | [to complete] |

## 1. What OspreyFlow processes

### 1.1 The stores

Every store runs inside your deployment, on your own infrastructure or your cloud account. Which of
them hold personal data is your organisation's answer, since it depends on the data you load.

| Store | Holds | Product (as pinned at this release) | Personal data held [to complete] |
| --- | --- | --- | --- |
| Graph | Items and links, with their markings, provenance and the judgements people make | ArcadeDB (a JanusGraph cluster is the alternative) | [to complete] |
| Analytics | Events and counts read by the timeline, trends and reports | ClickHouse, or a DuckDB file | [to complete] |
| Search | The words of documents and items, for search and for Ask over a whole case | OpenSearch (it may be left out of an install) | [to complete] |
| Relational | Cases, people's levels on them, rules, alerts, boards, reports, the stored questions and answers of Ask, the audit log and the exports ledger; also the identity provider's and the model gateway's own databases | PostgreSQL | [to complete] |
| Object store | Uploaded files, ingest staging, map tiles and media | SeaweedFS | [to complete] |

Beside them: Valkey (a cache and queue; it holds no case data of its own beyond what is being worked
on) and Keycloak (Lite's identity provider; on a deployment that signs in through your organisation,
that identity provider is yours).

### 1.2 People's accounts and attributes

The service holds, for each person who signs in:

| What | Where it comes from | Notes |
| --- | --- | --- |
| An identifier | The identity provider (`sub` on Keycloak, `oid` on Entra) | The service's own key for the person |
| Clearance | An attribute of the account | Limits which markings the person can read |
| Unit | An attribute of the account | The organisational unit the person belongs to |
| Handling codes the person may receive | An attribute of the account | Opens restricted handling codes the person may read |
| Roles | An attribute (Keycloak) or the deployment's own store (Entra) | A built-in role or a custom role; each is a set of rights |
| Name, username and email | The account (Keycloak) or the sign-in token (recorded by Admin › People, up to 200 characters each) | Read only by those who hold the right to manage people |
| Which cases they are on, and at what level | Case membership (Viewer, Editor or Author) | |

The principal the service works with while a person is signed in holds the identifier, clearance, unit,
handling codes, roles, datasets and routes; it carries no name or email. Author names shown beside an
answer or a note are looked up when the page is drawn, and are not stored with the answer.

Who may read the list of people: a holder of the right to manage people (an administrator sees their
own unit; a holder of the right to manage the organisation sees every unit).

### 1.3 Loaded data

What you load is yours: the service stores it as it arrives and as your pipelines shape it, in the
stores above, under the markings you set. The demonstration packs are **synthetic**, and carry no real
person's data. Which categories of personal data you load: [to complete].

### 1.4 The audit log

The audit log is a table in the relational store (`audit_log`). Each row holds the time, the person's
identifier, the action, the case, the person's unit, a record of what was asked (names, ids and counts,
and for a few actions the thing the person set) and how many results. It is written for case reads,
refused access, changes to people, rights and settings, exports, every model call, and sign-in events.
A row that cannot be written stops the action it records (the service answers 503), so nothing reaches
a person without a row. Who may read it: a holder of the right to read the audit log, and the audit
sections for rules and models need their own further right.

**Built, with limits.** The log is append-only in the service's code (nothing in it issues an update or
a delete), but the database does not enforce that by a grant. There is no automatic deletion (section 5).

## 2. The Ask record (the record of AI use)

Ask is the question page: a person asks about a selection, the graph on screen or the whole case, and
a model reads what that person may see and writes an answer with numbered sources. Ask to search turns
a question into a search pattern a person previews. This section lists what is kept each time.

### 2.1 What Ask records

Each question writes the rows below. The lists of fields are held to the code by a test
(`tests/test_dpia_template_matches_the_code.py`): if the code gains or loses a field, the test fails
until this template is changed.

**The model call row** (every call to a model, by whichever route). One row in the audit log, in the
record of what was asked:

<!-- ask-record:model_call -->
| Field | What it holds |
| --- | --- |
| `job` | What the call was for: ask, pattern_ask, extract, email, transcribe, describe or embed |
| `engine` | The engine's name that was chosen for the call (empty for a call refused before any engine was chosen) |
| `model` | The model's name (the same) |
| `outcome` | answered, refused, errored or interrupted |
| `via` | The action of the route's own row |
<!-- /ask-record -->

The person, the case, the unit and the time are the row's own columns. **Names only:** there is no place
in the row for a prompt, an answer, a document's text, a key, a token, an engine's address or an
error's words. **Built.**

**The question row** (asking a question of the case):

<!-- ask-record:ask_question -->
| Field | What it holds |
| --- | --- |
| `question_id` | The stored question's id |
| `read_from` | What it read: the selection, the graph on screen or the whole case |
| `conversation_id` | The conversation it belongs to |
| `carried` | How many earlier turns were carried in |
<!-- /ask-record -->

The number of proposals the model made is the row's count. No question or answer text is in this row.

**The revision row** (a question asked again with a note):

<!-- ask-record:revise_question -->
| Field | What it holds |
| --- | --- |
| `question_id` | The new answer's id |
| `revises` | The answer revised |
| `revision_of` | The first answer of the chain |
| `version` | Which version this is |
| `conversation_id` | The conversation |
| `carried` | Earlier turns carried in |
| `changed` | What the revision changed (names, not words) |
<!-- /ask-record -->

The person's note is their own words and stays with the answer, never in this row.

**The flagged-material row** (a question read a document whose text reads like an instruction to a
model, AS-12). Written for the Ask watch (below), on answer and on refusal:

<!-- ask-record:ask_material_flagged -->
| Field | What it holds |
| --- | --- |
| `question_id` | The question (empty when it was refused) |
| `documents` | The documents' ids |
| `sources` | The source numbers |
| `questions` | Earlier turns' ids that were flagged |
| `signs` | The kinds of sign found, never the words |
<!-- /ask-record -->

**The Ask watch's alerts** (the relational store, table `ask_watch_alerts`; the watch's settings, its
word list and the record of changes to them are three more small tables). An alert is raised only when a
watch your organisation has turned on passes its threshold:

<!-- ask-record:ask_watch_alerts -->
| Field | What it holds |
| --- | --- |
| `id` | The alert's id |
| `raised_at` | When |
| `watch` | Which watch: volume, breadth, refusals, flagged material, listed word or hosted use |
| `principal_id` | The person's account |
| `figure` | The count that passed the threshold |
| `threshold` | The threshold set |
| `case_ids` | The cases, by id |
| `word` | For a listed word: the word |
| `found_in` | For a listed word: in the question or the answer |
| `question_id` | For a listed word: the question's id |
| `closed_at` | When it was closed |
| `closed_by` | Who closed it (never the person it is about) |
| `close_reason` | Why it was closed |
<!-- /ask-record -->

**Personal limits (AS-14).** A person may ask the model up to a set number of times an hour and a day
(defaults 40 and 200, set when the service starts by the deployment's environment). Past either, the question is
refused in words that say when they may ask again, nothing is sent to the model, and the refusal is recorded
(`ask_personal_limit_reached`, with the safeguard, the window and the limit, never the question's words). The
count is read, then the call made, so two questions at the same instant can both be answered: it is a brake on
volume, not a lock. Whether these defaults suit your organisation: [to complete].

**The stored question and answer** (the relational store, table `case_questions`). This is the one
place where the text of a question and of its answer are kept:

<!-- ask-record:case_questions -->
| Field | What it holds |
| --- | --- |
| `id` | The question's id |
| `investigation_id` | The case |
| `author` | The person's identifier |
| `question` | **The text of the question** |
| `answer` | **The text of the answer** |
| `document_ids` | The documents read |
| `read_ids` | What was read |
| `candidate_ids` | The proposals the model made (held for review, inferred until a person accepts) |
| `unplaced` | A count of sources and proposals the model gave that were not real, dropped (AS-07) |
| `model` | The model that answered |
| `engine` | The engine that answered |
| `created_at` | When |
| `graph_node_ids` | Graph items cited |
| `graph_link_ids` | Graph links cited |
| `graph_citations` | The graph sources, numbered |
| `event_handlings` | The handling of the events read |
| `event_scopes` | The scope of the events read |
| `view_id` | The view it was asked over |
| `read` | The read summary: counts of documents, items, links and events read, and what limited them |
| `search_node_ids` | Items found by the whole-case search |
| `search_citations` | The whole-case sources, numbered |
| `flagged` | Which material was flagged (AS-12): ids and kinds |
| `conversation_id` | The conversation |
| `carried_ids` | Earlier turns carried in |
| `scope` | The scope asked: selection, window |
| `revision_of` | The answer it revises |
| `version` | Its version |
| `revision` | The person's note and what the revision left out |
| `trace` | How the answer was produced (AS-17): the steps the service took, from what the service itself counted, never from what the model returned; no value outside the asker's reach |
| `help_citations` | The guide sections a help answer cites (the guide's name and heading, no file or address) |
| `marked_wrong_at` | When the asker marked the answer "Wrong?"; the administrator sees only a count by model, never the question |
<!-- /ask-record -->

What each answer carries, in plain words: **who** asked (the person's identifier; their name is looked
up when read), **when**, **which case**, **which engine and model**, **the routing** (the engine that
answered and, in what the page shows, those that could not and why), **the safeguards that applied**
(what was read, any flagged material, how many source numbers were dropped, and which sentences carry
no source), **the citations**, and the proposals the model made. Ask to search stores nothing of its
own: its audit row holds the pattern it proposed, whose conditions can contain words taken from the
question.

Reading the stored questions writes no audit row. A conversation is its starter's alone.

### 2.2 What Ask never records or sends

- **Values outside the reader's reach.** The model is sent only the documents and graph facts the
  person asking may see (AS-01). The prompt for a person who may not see an item is, byte for byte, the
  prompt over a case without it. **Built, with tests.**
- **No identifiers.** The model never sees a node or link id, a graph query or a source system's
  identifier; it cites `[G-n]` numbers and the service maps them (AS-04). **Built.**
- **No person or case in the call.** What goes to the model gateway is the prompt text and a tag naming
  the engine and the job. It carries no person's id and no case id. **Built.**
- **Whole or refused.** Material too large for the model is refused by name and size, never cut and
  answered from in part (AS-05). **Built.**
- **The audit rows hold no words** (section 2.1): no question, answer, prompt or document text.
- **Nothing leaves the deployment when the model is local.** The gateway and the local model server run
  inside the deployment. A hosted engine is used only as section 4 says.

**Not known from this repository:** whether the model gateway (LiteLLM) keeps request text in its own
spend logs. The service sets nothing either way. Your administrator should check the gateway's own
settings in your deployment: [to complete].

### 2.3 How long the Ask record is kept

**There is no retention setting.** No setting in `osprey.yaml` or in Admin sets how long a model-call
row, a flagged-material row, or a stored question and answer is kept, so there is no default; the
service deletes none of them by itself. They stay until your organisation removes them. What you choose
to keep, and for how long, and who deletes it: [to complete]. (See section 5.)

### 2.4 Who may read it

- **A stored question and answer:** its asker alone for a conversation; reading also needs the right to
  investigate and Viewer on the case, and a turn over anything the reader may no longer see is not shown.
- **Asking** needs the right to ask the model and Editor on the case.
- **The audit rows** are read by a holder of the right to read the audit log; the models section also
  needs the right to manage models.
- **The Ask watch (AS-15) and its right (AS-16): built; every watch is off until your organisation turns it on.**
  Only a holder of the `watch_ask` right sees the alerts and per-person counts; no built-in role holds it, so
  nobody has it until your organisation grants it, singly or in a custom role. A holder's own use is watched
  like anyone's, and nobody can close an alert about themselves (the store refuses it). Every change to a
  watch, a threshold or the word list is recorded with who, which, from what, to what and when. An alert holds
  the person's account, the figure and its threshold, the cases by id and, for a listed word, the word and
  where it was found; never the words of a question or an answer. The watch fails closed: if it cannot be
  told, no answer is given that it did not see. Who in your organisation holds the right, and how an alert is
  acted on: [to complete].

## 3. Access control

- **Markings.** An item's classification must be at or under the person's clearance; a restricted
  handling code needs the code among the person's handling codes and the same unit as the item's
  owner; and a case's datasets are a third limit. **Built.**
- **The store enforces them.** The check is part of each store's own query (graph, analytics,
  search and relational), so what a person may not see is not fetched and then hidden. Ask reads
  through the same filter. **Built.** Each read route has an access test.
- **Case levels.** Viewer, Editor and Author, set per person per case. Asking needs Editor; reading
  stored questions needs Viewer.
- **Rights.** The built-in roles (analyst, data engineer, administrator, reports viewer, rule author)
  are sets of rights; a custom role is a set you choose. Rights that are held by no built-in role
  include reading the stores' own commands and writing SQL transforms.
- **Administrators' rights are audited.** Inviting, changing roles or access, disabling, enabling and
  removing a person, and making or changing a custom role, each write an audit row. A refusal of access
  is recorded too.
- **Who holds what at your organisation:** [to complete].

## 4. Where data goes

- **Local models by default.** `models.local_only` is true until an administrator changes it. The model
  gateway and the local model server run inside the deployment, and nothing leaves it when every route
  resolves locally.
- **An external model only if an administrator configures one**, and then only when all three hold:
  the engine is enabled and has a key (the key is written once in Admin and never shown again); the
  material's handling code is among the deployment's sendable handling codes (**none by default**;
  material with no handling code is not sendable); and every dataset of the case allows that engine
  (a dataset's egress is **none** by default, or *contracted* for a provider marked as under a privacy
  contract, or *any*). Otherwise the local model answers, and the answer says which engine it was.
- **What an external model would receive:** the same prompt text a local one receives (the question,
  the documents and graph facts the person may see, and the earlier turns), through the gateway, with
  that engine's own key. It would not receive a person's id or a case id. Whether you allow any:
  [to complete].
- **Other places data goes out.** A first install and every start that fetches model files need the
  internet; a Small deployment on an https address may fetch a certificate unless you give yours; map
  tiles and fonts may be fetched at install (section 10a of the administration guide). Your
  organisation's own list of outside services: [to complete].

## 5. Retention and deletion

**The service has no retention settings and no default retention for any store.** Nothing is deleted
automatically, except the plans of removed sites, which are purged after 30 days (a fixed value, not a
setting). Your organisation sets retention by its own means: [to complete for each row].

| Store or record | What the service does | What your organisation chooses |
| --- | --- | --- |
| Audit log | Keeps every row; nothing deletes it | [to complete] |
| Stored questions and answers (Ask) | Keeps them; nothing deletes them | [to complete] |
| Alerts | Keeps them; the alert queue can filter by age, which deletes nothing | [to complete] |
| Ask watch alerts and the record of changes to the watch | Keeps them; nothing deletes an alert, and there is no retention setting | [to complete] |
| Graph | Keeps items and links; a load can be reverted; no retention or compaction | [to complete] |
| Analytics | No expiry on events | [to complete] |
| Search index | No expiry; it is rebuilt from the other stores | [to complete] |
| Relational store, generally | Keeps records; backups have their own retention (see below) | [to complete] |
| Object store | No lifecycle rules in the service | [to complete] |
| Held rows, the exports ledger, sign-in events | Kept; nothing deletes them. The identity provider's own sign-in events expire after 7 days | [to complete] |
| Backups | A backup's retention is set by the platform it is on (for example, 14 days by default on the Small cloud install's backup plan, and 35 days point-in-time on the cloud platform's database). Backups are not encrypted with a key of the deployment's own | [to complete] |

**Removing a case.** Removing a case marks it removed (who and when); the graph and analytics stores
are left as they are. **A restore and a final purge are not built** (an operator can clear the mark in
the database). A restore window followed by a purge is proposed for a later release, and is not part of
what this template can promise today: [to complete: how your organisation deals with a request to erase
a person's data from a case].

## 6. Security measures

- **In transit.** The front door is Caddy. Small, Enterprise and the cloud platform require https; Lite
  may run on plain http for a laptop, or over https with a local certificate authority the install
  makes (its keys are readable by the owner alone and mounted in no container). Small can serve your
  organisation's certificate. **Between the containers inside a Compose install the traffic is not
  encrypted**, and the search store runs with its own security plugin off, relying on the internal
  network. Managed services in the cloud installs are reached with encryption required.
- **At rest.** On a Lite or Small install (Compose) the stores are plain local volumes: **encryption at
  rest is not set by the service**; use your disk or volume encryption: [to complete]. On the cloud
  installs the database, cache, search and object storage are set to encrypt at rest.
- **Secrets.** The deployment's secrets file is written with owner-only permissions, its values are
  generated at install and never printed; model keys are held by the model gateway, not in the
  deployment file, and Admin key fields are write-only (a key can be replaced or removed, never shown),
  audited without the key.
- **The audit log** is written for changes, refusals and model calls and fails closed (section 1.4).
- **Independent assurance.** The independent accessibility audit, the penetration test and the DPIA of
  the service itself are **planned**; nothing in this template says the service has had any of them.
  The service is designed to meet the GDS Service Standard; only a service assessment panel can say it
  does.
- **Your organisation's measures** (network, patching, backups, staff vetting): [to complete].

## 7. Risks and mitigations

Pre-filled from the safeguards of Ask (AS-01 to AS-17). "Built" means the code at this release does
it; "not built" means it is designed but absent, so you cannot rely on it yet. Likelihood, impact and
owner are your organisation's to rate.

| ID | Risk | Safeguard, as built | Status | Likelihood | Impact | Owner |
| --- | --- | --- | --- | --- | --- | --- |
| AS-01 | A person is shown or the model is sent what they may not see | Only what the asker may see is sent; the same prompt as a case without the item | Built | [to complete] | [to complete] | [to complete] |
| AS-02 | The model acts on its own (searches, writes, sends) | It proposes only; a person previews, runs or accepts; proposals stay inferred | Built | [to complete] | [to complete] | [to complete] |
| AS-03 | A search question reaches outside the case's vocabulary | The model gets only the case's types, links and properties; the service checks the result again | Built | [to complete] | [to complete] | [to complete] |
| AS-04 | Identifiers reach the model | The model never sees a node, link, query or source identifier | Built | [to complete] | [to complete] | [to complete] |
| AS-05 | Material is cut and answered from in part | Too much is refused by name and size | Built | [to complete] | [to complete] | [to complete] |
| AS-06 | Case material goes to a hosted model | Local unless the handling code is sendable and every dataset allows the engine | Built | [to complete] | [to complete] | [to complete] |
| AS-07 | The model cites sources it was never given | Invented source numbers are dropped and counted; a proposal must quote the document | Built | [to complete] | [to complete] | [to complete] |
| AS-08 | A model call goes unrecorded | One audit row per call, names only; no answer if the row cannot be written | Built | [to complete] | [to complete] | [to complete] |
| AS-09 | A person without the right asks | The right to ask the model and Editor on the case | Built | [to complete] | [to complete] | [to complete] |
| AS-10 | A link, image or script in an answer runs | An answer is drawn as text only | Built | [to complete] | [to complete] | [to complete] |
| AS-11 | One engine is overused | Each engine has a rate and a token budget at the gateway | Built | [to complete] | [to complete] | [to complete] |
| AS-12 | A document carries instructions aimed at the model | Documents are fenced and marked as data; text written as instructions is flagged, recorded, and the question can be refused by a deployment setting. **The page does not yet show the reader a notice** | Built in the service; notice not drawn | [to complete] | [to complete] | [to complete] |
| AS-13 | The model's own words read as sourced | Sentences with no source number are worked out by the service. **The page does not yet mark them** | Built in the service; mark not drawn | [to complete] | [to complete] | [to complete] |
| AS-14 | One person asks without limit | Personal limits per hour and day | Built: defaults 40 an hour and 200 a day; a refused question reads nothing and calls no model | [to complete] | [to complete] | [to complete] |
| AS-15 | Misuse of Ask goes unnoticed | The Ask watch reads the audit rows and raises alerts | Built, every watch off until your organisation turns it on (so unnoticed misuse stays possible until you do) | [to complete] | [to complete] | [to complete] |
| AS-16 | The watch itself is misused | A separate right held by nobody by default; changes audited | Built: the `watch_ask` right, no built-in role holds it; nobody closes an alert about themselves; every change recorded | [to complete] | [to complete] | [to complete] |
| AS-17 | A reader cannot see how an answer was produced | A trace of what the service did, kept with the answer | Built: the trace kept with each answer (the `trace` field above), for a reader who may see the answer | [to complete] | [to complete] | [to complete] |

**What the safeguards do not do.** They do not make an answer correct: a local model can misread a
document it was given properly, and the reader still checks the source. The check for planted
instructions lowers the risk and does not remove it; the lasting protection is that the model can do
nothing and a person decides. A word list, when there is one, catches listed words, not meaning.
Ask over a case has no measured quality floor.

Further risks your organisation should add (for example, over-retention, a person's data in free-text
questions, an external model's own terms): [to complete].
