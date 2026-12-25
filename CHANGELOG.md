# Changelog

Each release of OspreyFlow has a section here, newest first: `## vMAJOR.MINOR.PATCH — YYYY-MM-DD`.
A release's section is its release notes, and what `ospreyflow update --check` shows before you
update. Work not yet in a release is listed under *Unreleased*.

## v0.7.7 — 2026-12-25

**Read this first: what changes for an existing deployment, or for who may do what.** Each line is said in full below.

- **Who may do what.**
  - *Investigate* and *Administer system* are split into their parts. Nobody gains or loses anything at the upgrade, but
    don't change a custom role if you may go back to 0.7.6 (*Upgrading from 0.7.6*).
  - **With Keycloak sign-in (Lite, Small and Enterprise), a person in more than one unit now reaches every one of them,
    so some people will see more after the upgrade.** In 0.7.6 the sign-in carried a person's first unit only, so someone
    given *Also in these units* reached the cases, datasets and records of their first unit alone. They reach all their
    units from their next sign-in after the sign-in is registered again (`ospreyflow repair-sign-in`, a restore, or a new
    install). Entra ID is unchanged: it already read every unit. **Before upgrading, check who is in more than one unit:**
    in 0.7.6's *Admin › People*, choose each unit under **Unit** and press **Filter**. The list shows everyone who holds
    that unit, and anyone whose **Units** column names another unit holds it as an extra one. A person's own page ticks
    their extra units under **Also in these units**. **To take a unit away,** untick it there, choose **Save access**,
    then **Move them**. This needs *Manage the organisation*, which the first administrator holds. Administration guide,
    section 14.2.
  - Stopping a live case rule now needs a case Editor holding *Deploy alert rules*, the same as deploying it. Until now
    it needed the case's Author.
  - Nobody who wrote any part of a rule's draft deploys it. For drafts open at the upgrade, ask a third person.
  - A rule that names a pattern its owner cannot read is refused.
  - *See and manage Ask AI's safeguards* (`watch_ask`) can be given on its own, never to yourself.
  - Readers of Admin › Roles and rights now see how many people hold each built-in role.
  - Signed-in people without *Manage system* can no longer read the API's document (`GET /v1/openapi.json` is gone).
  - No account that is not a person reads the figures any more: dashboard accounts are removed, and *Manage ontology*
    is retired.
- **The Public money demonstration changes the demo accounts where it is loaded.**
  - The demo analyst, engineer and administrator are given a second unit, Public money's.
  - A new account, `osprey-demo-senior-analyst`, is made. It is cleared OFFICIAL-SENSITIVE, one marking above the other
    demo accounts, and holds Public money's unit alone.
  - When the sign-in is registered again and no Public money case is left, that account is taken away: disabled if it
    was ever used (its work stays), removed if it never was, and its password is taken out of `deployment.env`.
  - The report viewer is not given the unit.
- **Registering the sign-in now changes an existing sign-in client.** `ospreyflow repair-sign-in` and a restore bring
  each of OspreyFlow's protocol mappers on its clients up to date where it differs from the one OspreyFlow renders.
  This includes the unit's mapper, which now sends a list. A mapper you added yourself is kept.
- **The deployment.**
  - Small and Enterprise tell browsers to use HTTPS alone for a year: renew the certificate before it lapses.
  - Small on Azure needs `cloud.operator_cidrs`.
  - Lite's graph-store heap changes only when you run `ospreyflow apply`.
  - Stop every 0.7.6 Conduit before the first 0.7.7 one starts.
  - Waiting link types that name no dataset are closed at the first start.
  - The screening-list routes, the report sync and seven unused routes are gone.
  - The `reporting:` block in `osprey.yaml` is no longer read.

**What is new and changed.**

- **Two broad rights are split into their parts (0.7.7 S1; ADR-112 Amendment 19, ADR-145 Amendment 31).** *Investigate*
  becomes nine rights, one area of a case each: *Work graph*, *Search records*, *Work boards*, *Work dossiers*, *Write case
  reports*, *Read documents*, *Work brief*, *Watch in case* and *Work matches*; *Investigate* itself is given to no one any
  more. *Administer system* becomes seven, one Admin section each: *Manage markings*, *Manage datasets*, *Manage cases*,
  *Manage connections*, *Manage appearance*, *Manage private rules* and *Manage system*; it stays, as the bundle of all
  seven. **Nobody gains or loses anything at the upgrade:** whoever held either right holds every part. Admin › Roles and
  rights shows the parts, so a narrower custom role can now be made. Administration guide, section 14.3.
- **The cloud-platform shape renders the page service, signed in with Entra ID (0.7.7 PL7e; ADR-163 step 7).** Until now
  the render refused the shape, because the page service had no way to sign anyone in there. It now signs people in
  through the Glass's one Web registration (ADR-148 Amendment 25), the ordinary way: the API's scope and `offline_access`,
  so the session renews, with the idle hour and the eight-hour limit, as on every other install. The page service reaches
  `login.microsoftonline.com` and nothing else outside the namespace, and holds the registration's client secret from the
  namespace's Secret. Entra tells the service nothing when someone signs out of Entra, so a session ends at its next
  refused renewal. **Not tried against a real Entra tenant.** Lite, Small and Cluster sign in exactly as before.
  Administration guide, section 6a.7.
- **The shared library released per area (0.7.7 item 2; ADR-160 decision 8, amended).** Each area's part of `packages/ux_foundations` has its own version and change log (`CHANGELOG.<area>.md`, from 1.0.0 at library 3.8.2); `parts.json` places each of the 62 components and patterns in one area or in `shared` (51 shared, 7 Case workspace, 2 Load data, 1 Admin, 1 Shell, none yet for Rules and alerts or Reports), and the library tests LV4 to LV6 fail on a part in no area, one logged in another area's file, a stale entry or a version that falls. Data only: no part, page or look changes; `CHANGELOG.md` keeps the library's own version.
- **Layout fixes from the owner's notes (0.7.7 item 0.11).** The live graph's side panel headings (Inspector, Analyse) are 17px as the prototype draws them; the Domain model page's boxes and the Pipeline editor's block, canvas and palette are white in place of the pale blue (sources in the grey band, a 1px ink edge on the palette's boxes); Back to the dataset map in the Pipeline editor is a button; Screening lists' note sits 20px under its heading.
- **Walls between the five areas of the pages service (0.7.7 step 1b; ADR-160 decision 7).** The import check that only reported one area reaching into another now fails: a new reach-across, an allowed one that is gone, or a file no area owns stops the build. 107 imports fell to 25, each left one recorded with its reason; no page, route or behaviour changes.
- **Anyone who can deploy a rule in a case can also stop it, from the rule's page (0.7.7 W14, ADR-146 Amendment 14).** Stopping a live case rule used to need the case's Author; it now needs the case's Editor holding *Deploy alert rules*, the same as deploying it (and in a case whose dataset is drawn, an Editor is refused as at Deploy; an Author is not). A rule for every case is still asked to stop by an administrator and approved by a second one, and a private rule is still stopped by its owner alone. The rule's page shows *Stop this rule*, and the other steps, only to someone the route would let through, and says **Stopped** where it said retired. A stopped rule's open alerts stay open. No action is needed at the upgrade.
- **Everyone who wrote any part of a rule's draft is a writer of it, and no writer deploys it (0.7.7 item 0.20, ADR-146 Amendment 12).** Until now only the last person to save a draft counted as its writer, so after a second Author saved it again, even unchanged, its first writer could deploy a rule they wrote. Now each draft keeps everyone who saved a change to it; none of them deploys it, or approves a waiting change they wrote part of, and another holder of Deploy alert rules does. A private rule's owner still deploys it alone. A save that changes nothing changes no writer and keeps the draft's test. The draft's page offers **Deploy the rule** only to someone whose Deploy will be accepted, and otherwise says why in its usual words ("You wrote this draft, so another holder of Deploy alert rules deploys it.", "It can be deployed once it is tested.", or that the rule's owner can't read its pattern); the draft's read says a yes or no (`may_deploy`, with `deploy_refusal`), never who wrote it.

- **A rule must not name a pattern its owner cannot read (0.7.7 item 0.19).** A rule runs as its owner and reads its pattern as them, and a saved pattern is readable by its saver alone, so a co-Author's draft naming their own pattern went live and then failed every run. Such a draft is now refused when it is saved (the pattern draft's save, and a sentence's, whose drawn pattern is saved as its saver's) and again at Deploy and at an approval, with 409 `rule_owner_cannot_read_pattern` naming the owner. On a case with several Authors, only the rule's owner saves its draft as a sentence or over a pattern. A rule already live in that state is not changed; a scheduled one's page says "This rule can't run: its owner can't read the pattern it uses" after a run fails for it.

- **See and manage Ask AI's safeguards can be given on its own (0.7.7).** `watch_ask` is offered on *Make a new role* and as a single grant; you can never give it to yourself, and each gift and each taking is audited by name. It changes who may do what.
- **Show what is linked to it, on a sketch; Submit a direct link, from an analysis (0.7.7 W7).** In Field intelligence, the sketch's panel has **Show what is linked to it**, which places an item's linked items on your sketch (at most 50 at a time; more places nothing and says how many are linked), and on the graph, under a path found by **How are these connected?**, **Submit a direct link…** puts a link you believe in on one of your sketches as submitted data, with the analysis as its source. Both use routes that already existed; no route is added and nobody gains a right: each is shown only to a person its route would answer (the rights to submit data and to work on sketches, the Editor level, and a sketch of your own), and every refusal is said in words. Both work by keyboard, and the sketch's control without scripts.

- **Take off this sketch (0.7.7 W7; D-379).** An item from the dataset placed on your sketch can be taken off it again: from the sketch's panel when the item is chosen, or from *Loaded items on this sketch*. It comes off this sketch only; the dataset, the case and your other sketches are untouched. Links you drew to it on this sketch go with it (withdrawn, never deleted), and the sketch says how many and asks once before. After **Show what is linked to it**, the banner offers **Take these off again** while the sketch is unchanged since. One new route, `POST …/boards/{board}/references/take-off`, for the sketch's creator alone with the rights its other writes ask; nobody gains a right. Drawn items keep *Withdraw*.

- **Admin › API register replaces API reference (0.7.7 API-6; D-378, D-381).** Same address, same right (Administer the system), read only. It opens on a map with one square for each route, grouped by area, with its details beside it, and the same routes as a list below it (the list works with scripts off). It adds what uses each route (Used by), a page for each route, the ways in for other systems, what changed, and the routes no page uses with the reason. No route is added: it reads the registry route that served API reference, and shows each new field (area, audience, used by, reason, decision) where the registry carries it. Nobody gains a right.
- **Admin › Roles and rights shows how many people hold each built-in role (p78, the owner's layout notes).** A **Held by** column beside each built-in role and the Super user preset, as each custom role already had, counted the same way: a person once for each role they hold, the preset by the people holding all three of its roles. `GET /v1/admin/roles` sends it as `holders` on each built-in role; no route is added, no other read is made and nothing more is audited. Who sees a number they did not see before: a reader of the Roles page (Manage people) now also sees how many hold each built-in role; the same people could already see how many hold a custom role, and every person and their roles in Admin › People. Administration guide, section 9.2.
- **Lite's graph store fits a 16 GB machine (0.7.7 item 0.2).** Its heap now follows Docker's memory: a quarter, in whole GiB, from 4 to 8 (4 GiB at 16 GB, 6 at 24, 8 at 32 and more, as before). On a 16 GB Docker the 8 GiB heap left too little for a demo pack's load, and the graph store was stopped for memory part-way through it. `OSPREY_ARCADEDB_HEAP` in `deployment.env` stays yours, and `apply` keeps it. `ospreyflow doctor` and `ospreyflow demo add` now warn when Docker has less memory than a pack's load needs at the heap (the heap and about 10 GiB more, measured), and a load that loses the graph store says so in words and points to the doctor, rather than ending on a connection error. Administration guide, sections 2.1, 2.4 and 11.

- **Public money, a demonstration for council counter-fraud (0.7.7 DEMO-P; D-391, 046).** `ospreyflow demo add
  public-money` loads a synthetic council, about 650 rows from a fixed seed: one phone number followed to a ring of
  companies, its owners and an insider. The case and its records are in Public money's own unit, "Public money (demo)".
  Where it is loaded, the demo analyst, engineer and administrator are given that unit beside their own, and a senior
  analyst's account is made, cleared OFFICIAL-SENSITIVE, in that unit alone (see the first part of this section). On a
  server with no demo accounts, the first administrator is the case's Author, and the load says how they give themselves
  the unit in Admin › People: nobody is given it by the load. The guide is `docs/demo/public-money.md`.
- **The install screens (0.7.7 INS-1 and INS-2).** Every install goes forward one step at a time, says each step in
  words, and keeps its log in `install.log` with no password, access key or one-time code in it. A server, a cloud server
  and a cluster are asked and installed on screens of their own. A cloud server's or cluster's OpenTofu plan is counted on
  a screen of its own, and only *Make it* makes anything. Each install ends on a Ready screen. A failed step says what still
  works and offers to try that step again. Administration guide, sections 4, 5, 5a and 6.
- **The first administrator's one-time code (0.7.7 INS-2).** The code reaches the install over a channel of its own,
  never as a step's output or in a log. The server's Ready screen shows it masked until you press S, once, and forgets it
  when you leave. A code never shown there is said once on the terminal however the install ends. A killed install or a
  lost terminal can lose it: what to do then is in the administration guide, section 5a.7. A command to reset it is planned
  for 0.7.8.
- **Search everything you can open (0.7.7 W15; D-493).** Search results' second tab, **Everything you can open**, and
  Home's search box find people, phones, vehicles, places and cases in every case you can open. Each result says why it
  matched and which cases it is in. Nothing from a case you cannot open is found, named or counted. Home's box searches
  everything for those who may search records, and case names for everyone else. No route is added and nobody gains a
  right. User guide, section 5.5.

**Security.**

- **orjson is gone from the model gateway and Laurium's images.** It has faults its author has not fixed. Both now use meteorjson, a patched copy of it, from its maintainers' release of 3.13.0. Nothing changes in how either works.
- **transformers is at 5.25.0.** The version before had a fault in a command OspreyFlow never runs; the recogniser that uses
  the library finds the same names as before.
- **The Small Azure template is stricter.** Its media storage account and its key vault are reachable from the server's network and the operator's own address ranges alone, which the operator now gives in `cloud.operator_cidrs`.

**Removed.**

- **The API's published OpenAPI document, `GET /v1/openapi.json`, is retired** (API-DOC, the owner's answer of 23 December 2026). The API has one document, `GET /v1/admin/api-reference`, read by holders of Manage system (an Administrator holds it), with each route's right and the register's words; Admin › API register draws it. **Who loses it:** a signed-in person without Manage system, who could read the published document before. A script or tool that read `/v1/openapi.json` reads `/v1/admin/api-reference` as an administrator instead.
- **The old ways for an outside tool to read OspreyFlow's figures are taken out** (the owner's ruling, D-372 and D-380), so that
  no account that is not a person reads them: the report sync and its image, its reporting tables and their read-only database
  login, dashboard accounts with Admin › Dashboards and the right Manage dashboards, the report feed for machines
  (`GET /v1/investigations/{id}/reports/feed`) and the installer's "Turn on the report sync?" question. Your reports in OspreyFlow
  are unchanged (Figures, Trends, Published, Data feeds, the report canvas, report definitions), and **Download the figures (CSV)**
  stays, as the figures route's CSV form, with the same right, ledger entry and audit entry. The one account that is not a person
  left is an outside scheduler's, which starts a load (`POST /v1/runs`, ADR-141); a test now fails for any other added without a
  decision record. Administration guide, sections 12 and 14.2.

**Upgrading from 0.7.6.**

- **The rights split: before going back to 0.7.6, change no custom role** (0.7.7 S1). A custom role saved after the
  upgrade names the new parts, which 0.7.6 does not know: back on 0.7.6 it loses everything it held through
  *Investigate* or *Administer system*. If you may need to go back, change no custom role until you are sure, or note
  each role's rights first. A few things still need the whole of *Administer system*, so a role holding only some of
  its parts reaches less than their names suggest; each part's words in Admin › Roles and rights say which.
  Administration guide, section 14.3.
- **A new cloud server makes no `bi.` record.** The dashboards' `bi.` name went with Superset in 0.7.6 (ADR-156), and Small's cloud templates no longer make its DNS record or ask for it. A server built earlier keeps its `bi.` record, which is a name nothing answers: it does no harm, and you may delete it from the zone.
- **Lite's graph-store heap is not changed by the upgrade itself.** `ospreyflow update` and `ospreyflow start --build` never change a `deployment.env` value, so a deployment keeps the 8 GiB heap it was installed with. Run `ospreyflow apply` to size it to Docker's memory (4 GiB at 16 GB, 6 at 24; unchanged at 32 GB and more). A heap you set yourself in `OSPREY_ARCADEDB_HEAP` is kept, unless it is exactly the old default, `-Xms1G -Xmx8G -XX:+ExitOnOutOfMemoryError`, which cannot be told from it. `apply` restarts the services when it changes the heap.
- **Small on Azure needs `cloud.operator_cidrs` in the answers.** The template's `operator_cidrs` variable is required and has no default: give the public IPv4 ranges you run the install from (such as `[203.0.113.7/32]`) before running `ospreyflow install --mode small --cloud azure` again, or it stops before OpenTofu runs. Run it from outside Azure, or from another region than the deployment's: Azure does not match a request from its own region against address rules. Administration guide, section 5.1.
- **A link type proposed before datasets, still waiting, is closed at the upgrade.** A link type now belongs to a
  dataset, and a data engineer of that dataset decides it in Load data's Model. Admin no longer lists, promotes, rejects
  or retires a link type that names no dataset, so one still waiting could never be decided. At its first start, 0.7.7
  turns down each waiting link type that names no dataset, with the reason "Closed at the upgrade to 0.7.7: a link type
  now belongs to a dataset", recorded in the audit as made by the system. Links drawn with it stay in their case and read
  as its name, as any declined type's do. The same happens at the next start after a 0.7.6 backup is restored. Link types
  that name a dataset, and any already decided, are not touched. A link type live for the whole deployment stays live,
  and can no longer be retired from Admin. Nothing to do.
- **Rules screening lists: the HTTP routes to subscribe, refresh and schedule them are gone; one command does each job.**
  The Rules lists keep their read (`GET /v1/screening-lists`). Subscribing, refreshing, scheduling and stopping a schedule are
  done with `python -m scripts.refresh_screening_list "<list name>"` (with `--subscribe --source … --location … --as <person>`,
  `--schedule daily|weekly --hour H --as <person>`, `--stop-schedule --as <person>`, and no option to refresh now;
  `--list` prints the subscriptions). A schedule set with `--schedule` is still kept by the Conduit itself: its own
  scheduler runs each stored Rules-list schedule at its slot as the person named by `--as`, and records a refused refresh
  in words (that person can no longer sign in, no longer holds `load_screening_lists` or is no longer cleared for the
  list), leaving the list as it was; nothing on the host needs to run it. The old
  `GET …/screening-lists/{id}/imports` (a list's import history) is gone too: each refresh prints what happened in words and
  records it in the audit as before. Scripts that called the old Admin or Studio routes (`/v1/admin/screening-lists…`,
  `/v1/studio/screening-lists…`), the old Admin schedule routes (`/v1/admin/schedules…`), `POST /v1/submissions/{id}/reject`,
  `POST …/resolution/link` and `…/resolution/split` must move to the kept routes or the command above.
- **Seven routes nothing used are gone.** `POST /v1/investigations/{id}/views` (save a view), `PUT …/tab` (open or close a case's tab),
  `GET …/conversations` (the list of a person's Ask conversations), `POST /v1/analytics/cross-filter` (`POST /v1/analytics/histogram`
  answers one dimension of it), `POST …/rules/{rule_id}/change` and `POST …/rules/sentence/read` and `POST …/seed` (put items on the working set; `POST …/working-set/add-by-ids` does it by id). Nothing stored is deleted: saved views
  are still listed and opened (`GET …/views`, `GET …/views/{view_id}`), conversations are still opened through `GET …/questions`,
  a tab hidden before the upgrade stays hidden in the case list, and every rule and its versions are kept; a rule is changed in the
  rule editor (draft, test, make live). Nothing to do, unless a script of your own called one of them.
- **An outside tool that read OspreyFlow's figures (Power BI, for example) stops working.** A new reporting API is planned for a
  later release.
- **The `reporting:` block in `osprey.yaml` is no longer read.** It is not refused and not rewritten: every start says so until you
  remove it. The report sync is stopped and removed, and the reporting tables and their login are dropped.
- **Dashboard accounts are removed at the identity provider**, with every case access they held. With Keycloak the upgrade removes
  each dashboard client. On Entra ID the app registration is your organisation's to remove: the first start names each one in the
  Conduit's log, and a token that still holds `Dashboard.Read` is refused.
- **After a restore from an older backup**, the same removals run again. Nothing to do.
- **The right `manage_ontology` (*Manage ontology*) is retired.** It guarded nothing: the routes it guarded left in 0.7.7.
  A custom role that named it keeps working and now holds nothing in its place; saving a role that names it is refused ("the
  right Manage ontology is retired and guards nothing"). Nobody gains or loses access. **One thing to do:** if a person's account at
  the identity provider still carries a single grant `right:manage_ontology`, remove that grant there: Admin › People refuses to save
  that person's roles while it is present (the same as for the retired `manage_dashboards`); it gives them no access. A custom role
  whose only right was `manage_ontology` now holds no rights, and saving it is refused (`no_rights`) until it names one.
- **Alert rules: ask a third person to deploy the drafts open at the upgrade.** From 0.7.7, nobody who wrote any part of a
  rule's draft deploys it (0.7.7 item 0.20). But for a draft already open at the upgrade, only the last person to save it is
  known: earlier writers were never recorded. So such a draft's earlier writer could still deploy it. Ask a third person, who
  wrote none of it, to deploy the drafts that were open then. Drafts saved after the upgrade need nothing. Administration guide,
  section 14.2.
- **Small and Enterprise: the front proxy tells a browser to use HTTPS alone** (ADR-163 step 4). Every name served
  over HTTPS answers with `Strict-Transport-Security: max-age=31536000` (no `includeSubDomains`, no `preload`), in
  place of Keycloak's own on the sign-in page. A browser that has visited refuses an untrusted or lapsed certificate
  with no way past for a year: renew the certificate before it lapses. Never on Lite, never on plain HTTP.
  Administration guide, section 14.2.
- **Lite: the sign-in page no longer pins a browser to its name** (0.7.7 item 0.21). Since Lite answered over
  HTTPS (0.7.7 item 0.13), its sign-in page passed on Keycloak's `Strict-Transport-Security`, so a browser that signed
  in once kept it for the sign-in name for a year. Lite's front proxy now takes the header off the sign-in name's
  answers (for Small and Enterprise, see the next item). **Only someone who signed in to a Lite on 0.7.7 and whose Lite was then
  made again** (restored without its key, or installed afresh on the same computer) needs to act: the browser refuses
  the sign-in page, with no way past, until its entry for the sign-in name is cleared. The sign-in name is
  `id.ospreyflow.localhost`, or `id.` before your Lite's own name if it has one. Administration guide, section 14.2.
  - **Chrome or Edge:** open `chrome://net-internals/#hsts`, and under "Delete domain security policies" enter
    the sign-in name and choose Delete.
  - **Firefox:** in History, right-click the site and choose "Forget About This Site"; or, with Firefox closed,
    remove the name's line from the `SiteSecurityServiceState` file in your Firefox profile folder.
  - **Safari:** clear the website data for it (Settings, Privacy, Manage Website Data).

- **A record is brought into a case once: stop every 0.7.6 Conduit before the first 0.7.7 one starts** (0.7.7 W2-B).
  *Bring into this case* now keeps a claim for each record and case. On its first start 0.7.7 makes the claims for the
  copies already brought, from the audit log, once. A 0.7.6 Conduit still serving during a rolling update makes copies
  without claims, which could then be brought again. On a very large audit log that read may pass its two minutes:
  nothing is written, and the next start tries again. Administration guide, section 14.4.

**Known issues.**

- **A Bring stopped at the wrong moment keeps its record brought into that case for good** (0.7.7 W2-B). If the
  Conduit stops between taking a Bring's claim and drawing its copy, or after drawing it and before registering it,
  the record cannot be brought into that case again, and nobody sees a copy to withdraw. A person who tries is told
  "This record has already been brought into this case." It is rare, and no one sees anything they should not.
  A fix that finds whether the copy exists is planned for 0.7.8.
- **A person who manages people could give the Ask safeguards right to a second account they control** (0.7.7;
  `watch_ask`). The right cannot be given to oneself, by any road, and every gift and taking is audited by name. But
  the check is on the account: someone who manages people can invite or link a second account and give it the right,
  and the audit names that account, not the person behind it. Looked at again in 0.7.8. Administration guide, section 9.2.
- **A take-off stopped part way says "Nothing was taken off" when some links were withdrawn** (0.7.7 W7 and item 0.28).
  Taking an item off a sketch withdraws the links you drew to it, and a link a judgement or a dossier uses is locked. If a
  judgement or a dossier starts to use one of those links at the same moment, the links before it are withdrawn, the item
  stays on the sketch, and the sketch still says "Nothing was taken off". The audit records the take-off. Nothing is
  deleted, and nobody sees anything they should not. Look at the sketch again to see which links are left. A fix is planned
  for 0.7.8. User guide, section 5.14.
- **A background job is not taken up again if its worker stops part way** (also in 0.7.6). This hits large metric and
  pattern runs, the matching of likely duplicates after a load, replacing a large item, and expanding many items at once.
  If the worker is killed while a job runs, no worker takes the job up again, even after a restart. Its record says
  running for up to 24 hours, then is gone. Expanding many items at once is said as failed after about eleven minutes.
  Do the action again: a new job runs as usual. The first item of 0.8.0. Administration guide, section 14.2.
- **A run cut off by a crash goes on showing as running, and undoing any run of that dataset is refused** (also in
  0.7.6). If the Conduit stops while a pipeline's run is loading, the run is never closed: the Runs page shows it as
  running, and every undo in that dataset is refused with "A run of this dataset is running, or another undo of it is
  under way." Restarting does not clear it, and no control in the service does. The first item of 0.8.0. Administration
  guide, section 14.2.
- **After the service has been down, a scheduled alert rule runs for its latest period only** (also in 0.7.6). The
  periods missed are listed on the rule's page under *Schedule and runs* ("Missed: the deployment was not running
  then; after downtime only the latest slot runs."), and nobody is told. A "first time" rule never raises what happened
  in the missed periods. A count or amount rule ("within N days") catches only what falls within N days of the latest
  period. After downtime, open *Schedule and runs* on each scheduled rule. Where periods were missed, the rule editor's
  **Preview on the last 90 days** shows what the rule would have raised over the last 90 days, the missed periods
  included, as a count with examples. It raises no alert, and it counts the whole 90 days, not only the missed periods.
  The first item of 0.8.0. Administration guide, section 14.2.
- **A scheduled alert rule that fails is not tried again for that period** (also in 0.7.6). The rule's page lists the
  run as failed, and nobody is told. The next period reads only its own time. Make the same check as after downtime:
  *Schedule and runs*, then the preview. The first item of 0.8.0. Administration guide, section 14.2.
- **Giving the `osprey-admin` role is still a check on the role's name** (0.7.7). Only someone who holds the role can
  give it, as in 0.7.6; it does not become a right of its own in this release. Looked at again in 0.7.8.
- **Releases shows who made a release as a raw person id** (0.7.7). The *Made by* column of a dataset's Releases page names the person by their sign-in identifier (a long code) instead of their name. Nothing is hidden or wrong: it is only hard to read. Fixed in 0.8.0.
- **An organisation's own root certificate with no Key Usage stops the install late** (0.7.7). The first check of the install passes it, and the install then stops at "Build the service" with "CA cert does not include key usage extension", without naming the certificate. Give a root certificate that has the Key Usage extension (`keyCertSign`), then run the install again. The first check will refuse it in words in 0.8.0.
- **The first administrator's first sign-in has two steps after the one-time code** (0.7.7). The administrator chooses a new password, and is then asked for a first and last name. Nothing is wrong: give the names and carry on. 0.8.0 will give the first administrator a name.
- **Uninstalling a named install leaves its folder behind** (0.7.7). `ospreyflow uninstall` does not recognise one of the install's own files, `arcadedb-mcp-off.jar`, so it keeps the folder `~/.ospreyflow/deployments/<name>`. Once the uninstall has finished, the folder can be deleted by hand. Fixed in 0.8.0.
- **Ask AI outside a case can answer a question about a person with names from an example in the guides** (0.7.7). Outside a case it reads only the help guides, never case data. Such an answer is marked *No source*. Ask about people from inside a case. Under these answers, "Editor on this case" and "Kept with this answer" are also wrong: there is no case, and the answer is not kept. Fixed in 0.8.0.
- **Words typed in the Search box are not carried to Ask AI** (also in 0.7.6). Pressing *Ask AI* beside the box opens the Ask page with an empty question. Type the question there. Changed in 0.8.0.
- **The graph's "Where to start" card opens full pages** (also in 0.7.6). *What this case holds* and *Add many from a list* leave the graph instead of opening in the card. Both pages work. Changed in 0.8.0.

## v0.7.6 — 2026-12-22

- **A one-marking install can load data.** With markings off, the install now renders the one label as its highest marking (it rendered the profile's top, SECRET, which the one-marking scheme does not list), and the Conduit takes the one label as the ceiling whatever an older install rendered. Every recipe load failed before this, so the demo's alerts and hotlists could not play.
- **Every table on Admin's pages can be resized.** Admin › Ask safeguards, Audit, Cases, Connections, Dashboards, Datasets, Grading scheme, Maps, Markings, the Admin menu, Models, Operations, People, Roles, System map, System, Units and API reference now draw their tables in the list frame, so each column has the resize handle and a Reset, as the other lists have (the owner's D-239).
- **Load data can make a new dataset.** "New dataset" appears under the dataset bar for anyone who holds Edit pipelines. Its
  short form asks for the name and, for someone in more than one unit, which unit the dataset is for. It then opens the new
  dataset. A refusal, such as an undeclared unit, is said in the service's own words.
- **The timeline's lanes are drawn to v9's numbers (030).** Each event is a 16px square, not a circle; a kind's name stands alone in a 130px label column (15px bold; its total is in the row's title); the panel is a frame round the rows, with the window's span as a pale box with a 2px blue edge each side, and the date words have no tick marks. The chart is laid out to its box's width when the timeline module draws it, so its words and squares are the size drawn at 1024 too, not scaled down; the shared zoom row is kept. Speed, Play and Save as a trend sit on one row under the views, as v9 puts them, at 1024 as at 1440. No read, route or right changes.
- **With markings off, the one label is the ceiling (065).** A deployment that runs with markings off and a custom label (say PROTECT) no longer treats that label as above its highest marking: the seed's writes and every load at the label pass, where they were refused when `OSPREY_HIGHEST_MARKING` was below the scheme's top. With markings on nothing changes.
- **Load data's Data sources is the prototype's table.** It has five columns: Source, with the file under its name;
  Columns; Marking; Refresh; and State, which holds Register, or a green Registered tag. The separate File column is gone, so
  the table fits at 1024. The page is headed "Data sources" and opens with "A source is declared once and can feed any number
  of pipelines."
- **Promote to live, and evidence on Review submitted data (the owner's review of run 9).**
  - Releases offers "Promote <release> to live" on the newest release this install exported. It opens the existing export.
  - A new Promote to live page brings a release in on the live install. It shows "What would change on live" from the existing
    check, then promotes. A release moves between installs as a file. Both need the same rights as export and import already do.
  - Review submitted data has the prototype's Evidence column: each item's files, or "None".
- **A source that is not ready says what is missing (the pen test's U-03).** When Profile, Map or Test is refused because Connect's answers are not all given (409 `recipe_not_ready_for_profile`), the answer now also lists `missing`: where the source is, the handling marking, and the legal basis, whichever are still to give. The code is unchanged.
- **The graph's labels as they were in 0.6.0 (UX08).**
  - Item labels are 12 px in the page's ink on a backing of the canvas's ground, and a name over 28 characters is cut in the middle (its
    first 19 and last 4), so no line runs through the words.
  - Link labels are 11 px, over the line on the same backing, and shown only zoomed in close, beside a chosen item or beside the item under the pointer.
  - Crowded graphs keep the existing thinning (the chosen, the route's, their neighbours and the most linked).
- **Case settings, Screening lists and Rules and alerts, closer to the prototype (the owner's review of run 9).**
  - Case settings: History's Kind and each question's status are coloured tags, as the prototype draws them, and "Restore" is bold
    in History's opening sentence.
  - Screening lists: with none set up, the page shows the prototype's words and a green "Add a screening list" button.
  - Rules and alerts: the menu has its Reports group again (Figures, Trends, Published and Data feeds), each shown only to
    people who can open it.
- **The query builder's results can be shown on the graph, and Metrics names the links between groups.** After running a pattern,
  Show on the graph opens the graph's Analyse panel on its Query tab: the matches on the case's graph are listed there and lit, with
  the links among them, and any that are not on the graph are counted. Metrics now lists the items that are the only way between
  two groups of others. Both are shown only to people whose rights allow those tabs, and need nothing new from the server.
- **One marking in this release** (D-217, ADR-157 Amendment 5). A new install has a single marking, OFFICIAL unless
  `ospreyflow install --marking-label` (or `markings.label`) says otherwise, shown on the strip at the top of every page.
  `--markings off` is the default; `on`, data markings, arrives in a later release and is refused, and the starting markings
  profile is no longer asked. Admin › System says the mode. An administrator can change the strip's label in Admin › Themes
  (`administer_system`, audited as every appearance change); until then the install's stands. With one marking the pages make no
  read of the scheme for the strip, and no form asks for a marking or a clearance: each sends the one marking. Admin no longer offers Markings and grading; Admin ›
  Grading scheme says the scheme is set at install in this release. The demo packs load at the one marking, and the demo
  accounts and the first administrator hold it as their clearance. An existing deployment that names no mode keeps its markings as before.
- **Load data hides what your rights don't allow.** An action needing a right you don't hold is no longer drawn: before, it was a
  disabled button with "You need …". This covers Deploy, Run, Test, the schedule, Pause and Resume, Read now, Save, Upload,
  Export and Import, Mark owned externally, and subscribing to lists. An action stopped by the data's state, such as no folder
  chosen yet or a pipeline with its own schedule, is still drawn, disabled, with its reason. A section whose actions are all
  hidden still shows what it holds.
- **The graph's Analyse panel works beside the graph, as the prototype draws it.** The side column is headed "Analyse panel". Its
  tabs, How are these connected?, Query and Metrics, switch in place with the arrow keys. Find the connection answers in the panel
  and lights the route on the graph, without loading the page again. Choosing two items on the graph fills From and To; choosing 3
  to 25 offers How are these connected? for all of them. Query starts a pattern (Ask in words, or a kind of item to find) on the
  query builder's page, and Metrics' Show on the graph lights the most connected items. Each tab is shown only to people whose
  rights allow it, and Ask in words only to those who may ask the model. Find connections, Find paths and the query builder stay
  as pages of their own, and the panel works without scripts.
- **Initial people on the deployment's own sign-in** (D-222; ADR-159 Amendment 2). On Keycloak, `sign_in.initial_people`,
  `--admin` and `--person` take usernames: the install makes each account, in place of the single first administrator, and shows
  each person's one-time code once on its own terminal, written nowhere else. Applied once; Admin › Audit records how many people
  were added, not who.
- **What a case reads is changed on its own step, as the prototype's Case settings has it.** The settings page no longer carries
  the "Change what this case reads" section. Its "Reads dataset" row has Change instead, for the case's Author who can change it.
  The step has the same choice, words and button, with Cancel back to the settings page, and works without scripts.
- **Admin › API reference groups every route into areas.** The service's routes carry no tags, so the page had put all of them in one
  area, "Other". A route with no tag now takes its area from its path ("Admin", "Investigations", "Datasets"); an area of more than
  60 routes is split by the next word of the path where that word has at least 5 routes ("Investigations: Rules"). A tag, when a
  route has one, still wins.
- **Ask AI beside Search on every page** (hand-off 053; ADR-098 Amendment 18, proposed). Outside a case the button reads "Ask AI"
  and opens a start page that answers questions about using OspreyFlow from the help guides alone: no case data is read, the answer
  is shown once and kept nowhere, and the same safeguards apply as inside a case. Inside a case it is "Ask AI about this case", as
  before; on Home it sits beside Home's Search. It is shown only to people who may ask the model (`ask_model`), and no role gains
  a right. Each question is recorded in Admin › Audit without its words.
- **A case's settings page follows the prototype's Case settings.** Its History is the case's whole History, with All, Case steps,
  Dossiers, Data and Case filters. An Editor or Author can restore a case step from it, and data is never undone. "Who can work"
  names the unit and role only, and the panel on handling codes is gone. The name, the Author and the questions can be changed by
  the case's Author, as before.
- **The timeline's Over time is drawn as one panel of lanes** (0.7.6, the frozen v9 prototype): each kind's name and total in a label column at the left, a row for each kind of one height, its periods as bars (or its events as marks) in the kind's colour, and one date axis with a few ticks under all of them. The table of counts is under it in a closed fold, *Show the counts as a table*. Speed is a drop-down before Play; the kinds' boxes are small; the dates are From and To drop-downs (listed by the month for a long case, and said), with the typed dates kept under *Type exact dates*. Zoom and pan are as before.
- **Probable matches are scored by Splink 5.0.0** (from 3.9.9; ADR-021 Amendment 4). Its GPL graph library stays out:
  5.0.0 makes it optional, and it is not installed. The screens say "Splink 5.0.0" where they named the library.
- **The graph store moves to ArcadeDB 26.11.1**, which fixes CVE-2026-119577 (ADR-101 Amendment 3). Its built-in MCP server is
  switched off on every install by replacing its jar with an empty one (its own setting could be turned back on by the store's
  administrator account), and its unauthenticated remote JMX on ports 9999 and 9998 is switched off.
- **No password or token is passed on a command line any more** (any account on a server could read one there). The graph
  store reads its administrator password, and on Enterprise its cluster token, from a file; backups, restores and the first
  sign-in pass their passwords another way. `ospreyflow update` brings an existing deployment to the same shape.
- **A report's definition can be exported and imported as one YAML file** (0.7.6 item 8.2b), as a dataset's release is: its
  title and blocks only, never a figure, marking, account, id or dossier block. An import, with a preview and a dry run first,
  always lands as a new draft report and is never published; a file that is not a report definition is refused in words. Both
  need the rights that change a report, at Editor; each export is recorded in the export ledger, and every step is audited.
- **The people an install adds, and the way back in** (D-216; ADR-159 Amendment 1): on Entra ID and access-token sign-in an install
  can add people by user ID before they first sign in (`sign_in.initial_people`, or `ospreyflow install --admin`, `--person` and
  `--people-file`), at least one an administrator. They are added once, at the first start, and never again, each recorded in
  Admin › Audit. On the server, `ospreyflow people add-admin` makes someone an administrator if nobody can administer, and
  `ospreyflow people list-admins` lists them without their IDs. Administration guide, sections 5a.6 and 5a.7.
- **Sign-in with an access-token provider** (ADR-159): Lite and Small can sign people in with an OAuth 2.0 provider that issues
  an access token and no ID token (`sign_in.access_token` in the answers file or `osprey.yaml`; the client secret from
  `OSPREY_ACCESS_TOKEN_CLIENT_SECRET` at install). The token only admits a person: its signature (asymmetric algorithms only),
  issuer, expiry, client and one required role are checked by the pages and by the Conduit on every request. Roles, clearance,
  unit and handling codes are set in Admin › People, never read from the token; people are keyed by the provider's user ID; the
  first administrators are named by user ID. A refused token is told "sign-in refused", and the reason is on Admin › Audit. No
  refresh: the session ends with the access token. Administration guide, section 5a.5.

**Upgrading from 0.7.5.**

- **Trained probable-match scores may move a little after the upgrade; nothing else does.** Scores on the default weights
  are unchanged. A trained version published under 0.7.5 is read as it is and scores exactly as before, so nothing is
  retrained and no probable match appears or disappears on upgrading. A dataset trained again under 0.7.6 may score a few
  points lower or higher than the same training under 0.7.5 (on the demo data every pair kept its band; the two worked
  figures went from 89.3% and 97.7% to 84.6% and 95.8%), because Splink 5.0.0 estimates its weights a little
  differently. Before you publish a new training, read its impact as usual. A link scored before the upgrade says
  "Splink 3.9.9" until its dataset is scored again. Nothing to do.
- **A dashboard registered before 0.7.6 that never had a case chosen sees nothing until its cases are chosen.** A
  dashboard identity now reads only the cases chosen for it in Admin › Dashboards, enforced in the store. Choose its
  cases there, and it reads them from its next request.
- **On Keycloak, a registered dashboard loses any access past its chosen cases and its own routes.** Before 0.7.6 a
  Keycloak dashboard identity was treated as a person; it is now held, as on Entra ID, to the dashboard routes alone
  (anything else is refused, 403) and to the cases chosen for it. A report or integration that read more through a
  dashboard's account stops doing so: choose the cases it needs in Admin › Dashboards.
- **Your cases says whose datasets its cases are on**, in one line across the page: "Every case on <your unit>'s datasets.
  Every analyst in the unit can work them." The unit is named by its display name.

### Known issue

On an Apple Silicon Mac, or where Docker has about 16 GB of memory, loading the prison-intelligence demo pack can stop part way with a time-out from the graph store. Nothing is half-loaded: the pack's load is undone. The rest of the install is finished and OspreyFlow works.

To load the pack, give Docker more memory if you can (24 GB or more), then run:

    ospreyflow demo add prison-intelligence

A fix is planned for the next release.

## v0.7.5 — 2026-12-16

**0.7.5 is a fresh install only. There is no upgrade from 0.7.0**, nor from 0.6.x, although 0.7.0's notes said an upgrade from
0.7.0 was intended. `ospreyflow update`, an install over an existing deployment and the cloud runbook all refuse a 0.7.0 deployment
before changing anything. To move to 0.7.5: back up, uninstall and install 0.7.5 as a new deployment. Later releases upgrade
from 0.7.5.

**Read this first.**

- **The server-rendered pages are the front end, on every install** (Lite, Small and Enterprise). There is no switch: the
  `pages.enabled` setting is gone, and a `pages:` key in `osprey.yaml` is refused.
- **React is removed** from the product: the React workspace, its image and its service are deleted, and so is the guided install
  page with its option, `ospreyflow install --gui`, which is now refused as an unknown option. Every install is answered in the
  terminal: at the prompts, by flags, or from an answers file (`--config install.yaml --yes`).
- **Report packs are gone** (ADR-113 Amendment 6). The Packs page, trends shown together, the Packs tab and the
  `/v1/investigations/{id}/packs…` routes are removed, with no migration: no deployment held a pack, and 0.7.5 installs fresh.
  Dossiers replace them. "Publish a closed version" stays a dossier feature, and Reports › Published lists the published dossiers.
- **Dashboards are removed**: OspreyFlow is not a BI tool; outside reporting through a published API is planned (ADR-156). The
  Dashboards page is gone from Reports, and an `osprey.yaml` that turns `reporting.superset` on is refused by the installer.
  Reports keeps its own pages: Figures, Trends, the report canvas, Published and Data feeds.
- **The default look is gone**, and so is the `pages.enabled` setting. The GOV.UK-styled pages replace it (below).
- **A laptop signs in over HTTPS.** A local-lite install makes its own certificate authority, limited to `localhost` names, and serves
  `https://ospreyflow.localhost` (or `https://<name>.localhost:<port>`). The installer says where its root certificate is: trust it once
  in your browser or system. Its private key stays in the deployment's folder and is in no backup: after a restore, the
  deployment answers with its own install's authority, and `ospreyflow restore` says which root to trust once more.

**What is new.**

- **GOV.UK-styled pages everywhere, made from shared patterns.** One design system, delivered as the GOV.UK theme's pack, replaces the
  default look. Lists, filters, summaries, field groups and commands are drawn by the same parts on every page, so a page that needs a
  table or a form uses the one the others do. The crown, the GOV.UK logotype and the GOV.UK typeface show only with
  `appearance.govuk_identity` on and the service on a gov.uk address; otherwise the pages use the plain GOV.UK-style look. OspreyFlow
  is designed to meet the GDS Service Standard; an independent accessibility audit, a penetration test and a DPIA are planned.
- **The documentation describes the pages.** The guides, the specification's current-state text and the architecture diagrams
  say the Glass is server-rendered pages from shared patterns. Load data's pictures are design mock-ups, captioned as such, until
  the released screens replace them.
- **The live graph and the map follow the 0.7.5 design** (ADR-155): a one-row toolbar, bubbles and communities with their boundaries,
  a compact legend, the shared zoom and full-screen control, and a folded timeline under the graph. The map has a date strip with
  **Play**.
- **Load data in seven sections:** Domain model, Data sources, Data mappings, Lists, Runs and schedules, Data submissions and
  Provenance reports, with a step strip that says where each stands.
  - **Do this step for me** is on step 1 (Domain model): it opens the step's one action, filled in with the defaults the page already
    offers, for you to confirm. On step 2 (Data sources) there is a link only; nothing in 0.7.5 chooses a marking or a legal basis for a person.
  - **Build the next pipeline for me** is on the Dataset map, one source at a time. It uses only suggestions at or above 0.6, runs Test
    and never Load, and lists each as "suggested, applied by you" (ADR-140 Amendment 23a).
- **A second person closes a high-severity alert.** Closing one that someone other than its owner may read is a proposal, and a second
  person's approval; the proposer cannot approve their own (ADR-133).
- **Sign out** is on every page. It ends your session here and at the sign-in service.
- **The places carry task names:** Analyse networks, Load data, and Rules and alerts.
- **The Admin pages** (People, Roles, Connections, Datasets, Demo packs, Grading scheme, Base maps, Models, Operations, System,
  Organisation and units, Dashboards, Audit) are pages like the rest. A model's key is write-only: typed once, never shown back. A
  connection names a secret and never holds its value (ADR-140 Amendment 13).

**Known limits, and what waits for 0.7.6.** Each is a thing 0.7.5 does not yet do, as it stands today.

- **Known build gap: the cloud-platform shape.** It needs organisation sign-in (Entra), which is not in 0.7.5, so its installer still
  refuses it, as in 0.7.0.
- **Units and codes read raw.** A unit shows its real name (on the demo, "verify") and a handling code shows as the code alone ("P"),
  on Your account and on Admin › Cases. A display name for units (or a rename that moves its members) and a plain-words glossary of
  handling codes come in 0.7.6.
- **Your cases** has Your level, Domains, Made and Details, but not the Note and Last worked columns the design shows.
- **New case** pre-chooses no dataset, and its list offers every dataset, including the map gazetteers, each labelled with its unit.
- **Submitted data (a case)** shows a state as plain bold text, with no Verified, Added or Rejected badge and no **Evidence** column, so
  attached evidence cannot be seen there.
- **Provenance** has four gaps. (1) **In dossiers** does not list the dossiers that cite the item, For and Against: it says it is not
  built yet. (2) The item's type and marking are not shown above its title, because the read carries no marking. (3) Each fact does
  not name its own source: every fact says "The item's own sources". (4) The "Merged" line of the item's audit is missing. All four
  need a new read. The item history on the Studio's provenance page is switched off until its route exists.
- **Watches** has no **Name**, **Severity** or **Runs** fields: a watch is a saved pattern to choose, then **Save as a rule**.
- **Load data step 2 (Data sources)** is a link only. A per-dataset default marking, handling code, originator, owning unit and legal
  basis, so that a button could register sources, comes in 0.7.6.
- **Undoing a run** stays the operator's command until 0.7.6 (ADR-140 Amendment 29).
- **Accessibility statement.** 0.7.5 carries holding lines. The full statement follows the planned independent accessibility audit.
  The sign-in page's first box also shows a heavy focus ring on load; that is left as it is.
- **The graph's selection bar** shows **Ask about these**, and says that asking arrives in the next release.
- **Analyse** is a part of the graph's page, not a page of its own.
- **Admin** shows **Approval rights** and **Uploads** as *Coming*, and the Dashboards tab stays where it is.
- **Installing:** there is no terminal installer screen (the install is prompts, flags or an answers file), and `ospreyflow uninstall`
  leaves the deployment's folder behind, so a later install of the same name refuses until it is removed.
- **The graph store stays on ArcadeDB 26.10.1.** Its advisory CVE-2026-119577 concerns connections over ArcadeDB's Postgres, Bolt,
  MongoDB and Redis wire protocols. OspreyFlow uses HTTP only and starts none of those servers; the store's HTTP port is published on
  loopback only on Lite and not at all on Enterprise, so the advisory's path is not reachable. The upgrade comes in 0.7.6
  (ADR-101 Amendment 3).

**Known issues.**

- ArcadeDB's built-in MCP endpoint is still loaded (ADR-101 Amendment 3). It is switched off with the move to ArcadeDB 26.11.1 in
  0.7.6, and its port is not published outside the host.
- Nothing yet refuses a deployment that uses the developer stack's gateway key. A deployment mints its own; the refusal comes in 0.7.6.
- Releases and Promote to live are in 0.7.6, not in this release.

**Fixed.**

- An upload no longer acts before its anti-forgery check: the access token is not renewed, and the rest of the body is not read, for
  a request whose token has not been checked.
- The alert queue says an ended session as one, not as the "could not be read" or not-found page.

## v0.7.0 — 2026-12-01

**Read this first.**

- **0.7.0 is a fresh install.** Upgrading from 0.6.x is not supported: back up, uninstall and install 0.7.0. An upgrade
  from 0.7.0 is intended.
- **The front end is the React workspace, for every deployment.** The server-rendered GOV.UK pages are built but
  switched off (`pages.enabled` in `osprey.yaml`, default off) and are not for use yet: a local-lite deployment cannot
  turn them on, because they need an HTTPS sign-in address its own certificate cannot give them. Below, "in the React
  workspace" is what a person sees by default; "built as a page, off" is built and not shown.
- **Minimum memory:** 16 GB for local-lite (decimal: a 16 GB laptop passes; Docker Desktop must be allowed at least
  that much), and 30 GiB for Small, so a server of a nominal 32 GB.
- **The demo packs load** (`ospreyflow demo add`), shown on a fresh local-lite install under the GOV.UK theme.

**What is new in 0.7.0.**

- **Administration:** the invite form offers only what the inviter can give, and waits until everything it reads has
  arrived; a late read never overwrites an administrator's edit; the models screen adds, edits and removes engines (in
  the React workspace). The whole Admin console, Themes included, is also built as a page, off.
- **Themes:** the GOV.UK theme for the React workspace, set in `osprey.yaml` (`appearance.brand: govuk`), with the
  GOV.UK identity (crown, logotype, typeface) behind its own switch, off by default (in the React workspace). Admin's
  Themes screen is built as a page, off; `ospreyflow appearance show` and `reset` work either way.
- **Rules and monitoring:** reports, rules, watches, alerts and the alert queue, built as pages, off.
- **Documents:** a case's documents, their reader, findings and marks, built as pages, off.
- **The graph and the map:** a live graph page with paths, patterns, connections, first seen, labels and value icons,
  chart export, match strictness and site plans; the case map with places (built as pages, off).
- **Ask:** asking a question of a case's graph from the live graph page (built as a page, off).
- **Boards:** a case's boards, their matches and promotions (built as pages, off).
- **Node pictures:** the icon a node is drawn with is chosen the same way in both front ends (in the React workspace,
  unchanged to the eye; the pages' legend icons are built as a page, off).
- **The graph is drawn with Sigma 4,** the speed work with it (in the React workspace). See the known gap about a
  browser with no graphics processor.
- **The map moves to MapLibre 6,** which closes CVE-2026-85061 (in the React workspace).
- **One dataset per case** is unchanged from 0.6.1.
- **Installing:** the 16 GB floor above; the API image fetches DuckDB's spatial extension over HTTPS only, so it builds
  where outbound port 80 is closed; a bundle with images (`--images`) builds, for an offline install; a critical CVE in
  a build-time package (`cross-spawn`) is closed; and the developers' seed through `harness.apply` names its case's
  dataset (see the known gap about seeding).

**Security fixed in 0.7.0.**

- **No model engine's access token is left on the model gateway.** A token could outlive its engine's record four ways:
  the deployment switched to local-only models, a models file restored without the engine, a re-render that drops it,
  and an Add whose record could not be saved. All four now remove the token, and tokens already left behind are removed
  when the deployment starts.
- **The model gateway moves to LiteLLM 1.101.3**, which closes CVE-2026-114612 (a privilege escalation to the
  gateway's administrator in 1.101.0).

**Known security issues, each fixed in the next release (no date is promised).** 0.7.0 has not been deployed with real data.

Three reach the React workspace, which is shown by default:

- **A document's full text, through the dossier's document route** (`GET /v1/investigations/{id}/dossier/documents/{document_id}`).
  Who can reach it: anyone signed in whose role carries `investigate` (an analyst) in the same unit, whatever the case
  or their clearance, by asking for a document by its id.
- **The React governance save erases the per-row markings.** Who can reach it: anyone whose roles carry both
  `edit_pipelines` and `add_ingest_files` (the Studio's engineer), by saving a source's governance in the workspace;
  every row is then marked at the source's one classification. The GOV.UK page keeps them.
- **A node's id and a count, through the map and three analytics routes.** Who can reach it: anyone signed in whose
  role carries `investigate`, through the workspace map's hotspot histogram, or by calling `histogram`, `cross-filter`
  or `first-seen` directly: where a link they may see joins a node they may not, they see that node's id with a count.

The rest are in pages that are off, or in the Studio's back end:

- **A source registered with a marking nobody judged.** Registering a dataset source does not check its marking, so a
  source can be registered above the registrar's clearance or the deployment's highest.
- **An upload through the page service renews the sign-in before the anti-forgery check.** Unsaved typing is also lost
  on an upload.
- **A release's outcome tells a less-cleared releaser that an item exists which they may not see.**
- **Administration pages:** an access save can remove handling codes the giver does not hold; the update-check text and
  a model engine's address are shown as sent, so they can carry a credential; a schedule owner's name appears in a
  refusal; some forms are shown before the rights check; the administrator's dataset list is not cut to their unit.
- **The graph pages:** adding to the graph is held by a 16 kB form limit, and one access question is open.

**Known gaps, each closed in the next release.**

- The GOV.UK pages have no hotspot or heat layer in 0.7.0.
- With scripts off, a link type cannot be proposed from a GOV.UK page.
- The case map's sites list says "not available".
- The site plans' page has no test that it hides a site marked above the reader's clearance. The Conduit refuses such a
  site; the page's own test is in the next release.
- **Seeding with `harness.apply --seed`** (the developers' and exit tests' path) is refused: the case it makes and the
  sample dataset sit in two units. The demo packs (`ospreyflow demo add`) do not take this path and load.
- **The graph is slow in a browser with no graphics processor.** Since the move to Sigma 4, on such a machine the first
  frame takes about 11 s, a link appears about 18 s after a zoom, and panning runs at about 1.3 s a frame. Laptops with
  graphics hardware are not affected.

**Moving an existing laptop install.**

- An `ospreyflow` command installed from an older release keeps using the folder it recorded: point it at the new
  checkout with `OSPREYFLOW_HOME`, or write the checkout's `OspreyFlow_Core` folder into `~/.config/ospreyflow/home`.
- `ospreyflow install --config` needs `--mode` on the command line even when the answers file names the mode, and the
  answers file's `config:` must be an absolute path.
- `ospreyflow uninstall` leaves `deploy/generated/<profile>` behind; if that deployment was rendered before 0.6.0, the
  next install refuses it. Move the folder away first.
- A keyed model provider's key must be set in the terminal **before** the install (`OSPREY_MODEL_KEY_<NAME>`), because
  the install refuses without it; the refusal that says so is hidden by the log's redactor.

**Known items for the next release.** The page service's sign-in on the cloud-platform shape; no database role's
password sent to PostgreSQL in plain text; the map's keys kept as the model keys are.

**Tests that did not run for this release.** Twelve live test files were skipped by the release's live run, each for
want of something the runner does not have:

- **A live model or model gateway:** the Laurium model port's `test_laurium_findings_pending`, `test_laurium_key_live`,
  `test_laurium_reads_a_real_model_live` and `test_laurium_service`, and the golden set's `test_golden_ask_to_search`.
- **A leased test stack:** `test_deployment_ceiling_staged_live`, `test_phase7_exit_live`, `test_grading_change_live`,
  `test_schedule_notices_needs_you`, `test_subscribed_lookup_live` and `test_worker_isolation_live`.
- **ffmpeg:** `test_phone_extraction_load`.

Of the whole-deployment exit tests, the restore, over-the-wire and sustained-load tests never ran (the seeding above
fails; the install and start beneath them passed), and the end-to-end criterion's last step, a saved pattern's monitor
firing again on a later ingest, did not pass on GitHub's fresh stores. The rest ran green.

**Earlier entries for this release.**

**The Glass (ADR-014 Amendment 2).**
- **The map moves to MapLibre 6**, which closes CVE-2026-85061 (fixed from 6.4.1) instead of accepting it. The map
  now needs WebGL 2: a browser or device without it shows a message saying so, where the map would have been a
  blank panel. The map's worker file is served by the Glass itself. The Graph, and every other view, are unchanged.

**Settings (ADR-152 Amendment 3).**
- **`pages.enabled` exists in `osprey.yaml`, and is off. It is not for use yet.** It says whether a deployment runs
  the page service, the server-rendered pages; it is `false` unless the owner sets it, and nothing else turns it on
  (not a profile, a brand or a release). The renderers read it: while it is off, or not written, every deployment's
  rendered files are exactly what they were, in every shape and under each brand, and a value that is not `true` or
  `false` is refused in words. In a test, the page service's addresses (its
  issuer, public origin, sign-in and trust, and the front proxy's alias and listener for it) are worked out in one
  place, and a setting that could not sign anyone in is refused in words rather than rendered: plain HTTP, a
  certificate from the front proxy's own authority or an own certificate with no `ca`, an IP address or bracketed
  origin, an origin with a path, query, fragment or user name, a port the front proxy already uses, and the
  cloud-platform shape. A GOV.UK deployment whose tree is complete with the setting off is refused in words too (no
  tree is complete yet).

**The GOV.UK identity switch (ADR-152 decision 14).**
- **`appearance.govuk_identity` exists in `osprey.yaml`, and is off.** The crown, the GOV.UK logotype and the GOV.UK typeface
  (GDS Transport, licensed for services on GOV.UK domains only) now show only when a deployment turns it on. **A deployment
  under `appearance.brand: govuk` that does not set it will look different after it updates:** the header shows the
  organisation's name (and the service's, after it) in place of the GOV.UK logo, the type is Arial, and the footer carries no
  crown. To keep today's look, set `govuk_identity: true` under `appearance:` in that deployment's own `osprey.yaml`, and build
  from source (below). The typeface also needs a gov.uk address: with the switch on at any other address the crown stays off
  and the type is Arial, because GDS Transport's licence is for services on GOV.UK domains. A default build of the Glass no
  longer holds GDS Transport's files; the renderer passes the switch to the workspace's build only for `brand: govuk` with it
  on. **Turning it on needs a build of the workspace from source** (`ospreyflow start --build`, a checkout, or a cloud platform's
  `ospreyflow images push`): the release's own images are default builds, so a render that pulls the workspace image with the
  switch on is refused in words (`appearance.govuk_identity is on, and this render pulls the workspace image`) until a release
  carries a build with the face for it. A deployment already built from source takes the switch on its next
  refresh (`scripts/refresh.py`), which puts the build argument on the workspace's build stanza (and takes it off when the
  switch is off again). **The workspace built with the switch on is its own image, with its own tag**
  (`osprey/workspace:local-govuk`; `…/workspace:<commit>-govuk` in a cloud platform's registry), so a default deployment
  and a GOV.UK one on the same machine, or sharing a registry, never run each other's image: a start that does not rebuild
  runs the image its own tag holds. Every other deployment, and every other service, keeps the tag it had.
  **A GOV.UK deployment gets the switch's key in its sign-in page when it is refreshed or applied; until then its sign-in page
  draws no GOV.UK identity** (no logotype, no crown), whatever the setting, because the page's script reads a missing key as off.

**The Ingest Studio (ADR-152).**
- **Every section of the Ingest Studio is built as a page, off** (`pages.enabled` is off). The React screens are
  unchanged.

## v0.6.1 — 2026-11-16

A patch to v0.6.0: Ask & Chat opens as a drawer again, and search on Small and Lite keeps up with new data.

**The Glass (ADR-145 Amendment 20).**
- **Ask & Chat opens as a drawer again**, beside the view, which stays in reach. **Expand**, at the drawer's top,
  makes it v0.6.0's full page over the view, keeping the question you were typing, the engine you chose and your
  place in the conversation; **Show as a drawer**, beside the page's heading, turns it back. Esc closes the drawer,
  as it closes other drawers, and so do **Close** and a second press of the rail. Each opening is the drawer; the
  search results' *Ask a question about '…' instead* opens the page, in the results' place. The drawer stays beside a
  view or a search you choose, and beside the graph when you choose a marker or *Show all on graph*; it closes when
  you go to another place. The search results and the batch job's panel make room for it.

**Search (ADR-150 Amendment 4).**
- **Search on Small and Lite is fed by the Conduit.** Where no worker runs (`local-lite`, `small`), the
  Conduit now sends every graph change to the search index itself, so demo packs and loads added after
  the install are searchable as they are written. In v0.6.0 nothing fed the index on those shapes, and
  once more than 10,000 changes were waiting, case search answered only exact identifiers. A deployment
  already in that state catches up by itself once it runs v0.6.1, with no rebuild (ADR-150 Amendment 4).

## v0.6.0 — 2026-11-18

**v0.6.0 is installed fresh: there is no upgrade to it from any earlier version.**

The release that searches. Search runs on OpenSearch, with each reader's access inside every query, and
every change to the graph reaches the index in the graph's own transaction. It was measured on a
client-size synthetic load of about 281,000 people, and each search met its budget. On the `cloud-platform`
profile, scheduled runs, reporting and the data-safety fixes are in. The Glass is easier to find your way
around: one view switch, a case line that says what is open, and "view" kept for saved views alone.

**Before you install.**
- **A new deployment, not an earlier one moved.** Install v0.6.0 where no OspreyFlow deployment is, or
  into a new namespace on `cloud-platform`. A deployment made by an earlier release stays on that release.
  `ospreyflow update`, an install over an existing deployment and the rendered `INSTALL.md` each refuse
  an earlier one, in words, before anything is changed ("v0.6.0 is installed fresh; this deployment is
  v0.5.1, and nothing moves it onto v0.6.0…"). A deployment at v0.6.0 or later is not refused.
- **The search index is built from the graph** on `install`, by `ospreyflow start --build` (its last
  step) and after a restore, wherever the deployment searches with OpenSearch (`components.search:
  opensearch`, the default). A build that fails fails the install, saying so.
- **On `cloud-platform`, `INSTALL.md` builds the index by a Job** once the Conduit and the workers are
  rolled out (administration guide §6a.1). With reporting on, Superset and the report sync need Entra
  registrations of their own, and `INSTALL.md` counts them.
- **Hosted model engines are bounded at 120 seconds a call, and the deployment's own model at 900**
  (administration guide §10), set in `deployment.env` on Lite and Small.
- **A model engine's key is entered in Admin › Models** (**Enter key**, then **Set the key**), write-only,
  kept by the model gateway alone and used with nothing restarted. `ospreyflow models key` does the same
  from the command line. A key given at install is handed to the gateway, and its line leaves
  `deployment.env`.

**Search (ADR-149, ADR-150).**
- **Search on OpenSearch**, with the reader's clearance, handling codes, the case's datasets and a
  document's owning unit in every query, never applied after the answer. Names are found with typos,
  variants and sounds-like matches, and full text with the passage highlighted. Ranking is strict, by
  tier, with no word-rarity scoring.
- **The index feed:** every load, merge, new version, promotion and deletion reaches the index through an
  outbox written in the graph's own transaction. A rebuild from the graph and a drift check come with it.
- **The search results page,** over the view: groups counting records (so *All* need not equal their sum,
  and the page says so), **Show on graph** and **Open**, and an over-long query refused with its limit
  named.
- **Suggestions as you type** fill their page, case-sensitive ones included. When they are limited, the
  line says why.
- **Without an index** (`postgres-fulltext`), or while OpenSearch does not answer, search falls back to
  the graph's exact search, up to 100 matches, and says so. Its candidates are found by index first
  (ADR-124 Amendment 21), so it stays inside its 5-second budget at client size.
- **Ask & Chat's *Whole case*** reads the case through the search service, as the asker.

**Measured** (step 4, ADR-149 Amendment 2: the shipping code, at the poc shape's limits, p50 / p95).
- Suggestions 56 / 61 ms (budget 300 ms); a name search 111 / 126 ms (budget 1 s); full text 144 /
  184 ms (budget 1.5 s); an exact identifier ranked first 117 / 144 ms (budget 1 s).
- A drawn node searchable in 1.0 / 2.1 s (budget 5 s). With OpenSearch stopped mid-session, every search
  fell back and said so, the slowest in 1.5 s.
- **The leak test at scale:** in 500 cases, nothing a part-cleared reader may not see was in their
  results, counts, suggestions or snippets, and a fully cleared control found each hidden record.
- Not measured here: the suggestion list in a browser, the full rebuild and drift check on the whole load,
  and each container's peak.

**The `cloud-platform` profile (ADR-148).**
- **Scheduled runs on Entra ID:** a schedule, a watched folder, *Run now*, `ospreyflow run`, a scheduled
  rule, the KYC check, a list's refresh and a watch run as their owner. Roles, and whether the owner is
  disabled, are read from *People and roles* at each run. Access comes from the owner's last sign-in and
  is refused past 24 hours, in words.
- **Reporting:** Superset and the report sync, one copy each, signed in with Entra ID. Embedded boards are
  read through the guest token, with each dashboard identity's rows alone.
- **OpenSearch on the poc shape:** two nodes, reached by the namespace's IAM role with SigV4
  (`opensearch_signing`), no fine-grained access control, and rebuilt rather than backed up.
- **Data safety:** the shared volume in the backup set, and the standard shape's Ingest root too. RDS's
  point-in-time restore is 35 days, and the backup sets expire at 34, a day inside it.
- **The administrator fallback:** where Entra sends no clearance, unit or handling codes, an
  administrator sets them, never above their own. **Guest accounts** are refused until a people manager
  turns them on for the tenant. **A token of the other version** is refused in words.
- **Amazon Bedrock is London-only:** the models AWS serves in-Region there (Amazon Nova and the Titan
  embeddings), not current Claude models, which London serves only through AWS's EU and global profiles.
  Claude through the EU profile is not offered.
- **The run API admits an orchestrator only with this API's app role `OspreyFlow.Run`** (ADR-148
  Amendment 20). The client's Entra administrator defines it on the API's registration (allowed member
  types: Applications) and grants it to the orchestrator's own application with admin consent, as the
  rendered `INSTALL.md`'s *What it needs* says. Any other application of the tenant is refused (403), in
  words saying where to grant it.
- **`ospreyflow run` on Entra ID sends the API's scope,** `OSPREY_TOKEN_SCOPE`: the API's application ID
  URI followed by `/.default`. Without it Entra ID issues no token (AADSTS1002012), and the command says
  so. Keycloak needs none.
- **The poc manifest:** one source for the shape's containers, Jobs, images, registry, managed services,
  Entra registrations and egress, held to the render both ways. `seed_poc` seeds the named case with the
  first administrator as its author.

**The Glass.**
- **Navigation** (ADR-145 Amendments 15 and 17). The rail holds panels alone. One view switch in the top
  bar: Graph, Map, Drawing board and Reports, with the rest under **More**. The bar stays one line high,
  folding less-used views into More. The case line reads "Case ‹name› · Saved views (n) · reads
  ‹dataset›".
- **Fewer rows above the graph** (ADR-145 Amendment 19). The case line says what is on the graph,
  "Whole case" or "Saved view: ‹name›" with **Details ▾** and **Back to the whole case**, so there is no
  strip over the graph, and it stays one line on a narrow window. **Match strictness** is a control in the
  graph's toolbar. **Hide toolbar** gives the graph the toolbar's row; **Show toolbar** or T, with the graph
  selected, brings it back, and the choice is remembered for you in this browser. The Map has the buttons.
- **Saved views:** "view" now means a saved view alone. **Back to the whole case** is on the case line,
  which names the view open. The list starts with *The whole case*, and
  a view saved under the default name is told apart by its first item and when it was saved. The graph
  toolbar's *Views* menu is gone (ADR-144 Amendment 6), and *Clear view* is **Clear the graph**.
- **A batch job past the working set's cap** (ADR-151): the expansion runs on the server as you, and its
  result is saved as a private view of the case.
- **Merged records arrive as one** when they enter the graph, worked out for each reader from what they
  may see (ADR-124 Amendment 19). A view or a batch result past about 10,000 nodes now opens with its
  links (ADR-124 Amendment 20).
- **The selection's actions,** one set in the bar and the menu, with **Expand by link type**.
- **Mark for suppression** says it hides nothing yet. It asks why, keeps the reason, survives a reload and
  offers **Remove suppression mark**.
- **Help** opens its panel from every view. The map's attribution is readable in every look. The version
  shown is the code's own. Every panel and menu is on the page's own type scale, and no screen carries an
  internal note.
- **The GOV.UK look's type:** headings, labels and controls are on one scale, in both looks. Names are
  in the page's face, and only values and code are in mono.
- **Words, not codes:** a hosted engine's refusals and time-outs; a sign-in refused for an access value
  not set, a token-version mismatch or a guest; an analytics field refused with a 422; the Ingest Studio's
  messages saying *pipeline*; a Studio SQL step stopped at its time limit; and only an administrator may
  give the administrator role.
- **Ask & Chat is a page** (ADR-145 Amendment 18): it opens over the view as the search results page does,
  with **Back to ‹view›** first and focus on its heading, the view kept beneath it and inert. The results
  page and the Ask & Chat page replace each other, and Back from either returns to the view. Opening it
  while a document is open closes the document and shows the page. **Show all on graph** closes the page
  and puts focus on the canvas.
- **Ask & Chat's earlier questions** collapse to their lines, the newest answer open; asking a new
  question closes the earlier ones, and a closed line says how many proposals in it are left to decide.
- **Under an Ask & Chat answer, Show all on graph** puts every item its markers stand for on the case's
  graph, selected together; what cannot be shown is counted, never named. **Save as a view** saves them
  as a saved view of the case, named from the question.

**Rules and watches.**
- **What raises alerts** says why a hotlist or watch stopped, in the same words as under *Stopped*.
- **A watch stays active** until three unreachable evaluations in a row (ADR-044 Amendment 2), and a
  stopped hotlist or watch shows why beside its badge.

**The local basemap (ADR-147), for operators building one.**
- **The gazetteer holds settlements alone:** OSM's `place` of city, borough, town, village, hamlet,
  isolated_dwelling, suburb, quarter or neighbourhood. For Great Britain that is 56,486 places of about
  1.06 million named points; farms, localities and points of interest are left out.
- **The places load 5,000 to a transaction.** A failed batch is rolled back alone and stops the load, and
  the gazetteer's dataset is registered only once the whole load is in. planetiler runs with a 2 GB heap.
- **The places' points are written when the Conduit is stopped.** The build opens the analytics store as
  the Conduit does; while a running Conduit holds DuckDB, the build goes on without the points and says so.
- **Two stages, so most of a build runs beside a working deployment:** `python -m services.api.map_admin
  build <region> --unit <unit> --by <who> --stage tiles` downloads the extract, runs planetiler and saves
  the settlements beside it. It checks no unit, reaches no database and reads no settings, so it runs as a
  bare `docker run` of the Conduit's image with only the tiles folder mounted, registering nothing
  (`--unit` is still given). `--stage places`, in a one-off container of the deployment's own Conduit with
  the Conduit stopped, checks the unit, loads that file with its points and registers the provider; without
  the first stage's files it is refused in words. `ospreyflow map build` is still the whole build.
- **What Great Britain takes** (measured on a 16-core server): a 2.1 GB download, planetiler 7 min 18 s
  at a peak of 3.0 GB of memory, the load 37 min at 2.4 GB, and about 5 GB of disk, 3.5 GB of which can be
  removed afterwards.

**Images and the release.**
- **Every image's distribution upgrade is made again each day wherever it is built:** `ospreyflow start
  --build`, install and apply, `ospreyflow images push`, the Makefiles, CI and the release workflow each
  pass the day's date (`OSPREY_UPGRADE_STAMP`), so a builder's cached copy of that layer can no longer keep
  a distribution's older fixes.
- **The Superset image's PostgreSQL client libraries** (libpq, libecpg and libpgtypes) are at
  15.20-0+deb12u1, which fixes 192 HIGH CVEs found at 15.19, and its build stops, in words, if any is older.
- **A release is made by the product repository's own workflow,** which stops if the tag is not the
  code's own `VERSION`.

**Fixed.**
- **The Glass no longer throws its page away** when a search draws under React's StrictMode.
- **On Lite, where no worker runs,** the Conduit runs every job type's loop.
- **The graph adapter's write path** finds items by type index, so a load's time grows with its own size
  alone (ADR-124 Amendment 18).
- **The search results page is drawn over the graph's toolbar and zoom**, in every look; before, they
  showed through it.
- **People are matched again where no person has a date of birth.** If none of a deployment's people
  had one (every source loaded without that column), the matching run for people failed every time,
  without saying so, and no two records of one person were ever linked. People with a date of birth
  are matched as before.
- **The report sync reaches a Valkey that needs a password or TLS.** On the cloud-platform shape, where
  Valkey is the platform's own over TLS with a password, it was refused as soon as a dashboard was
  registered, and restarted again and again without pulling anything. It now opens Valkey as the rest
  of OspreyFlow does. The Lite and Small shapes were not affected.
- **A Reports Viewer reads in Superset and changes nothing there.** Superset's own Gamma role, which a
  Reports Viewer was given, let them save dashboards and charts. They are now given a read-only role, and
  so is every account at its first sign-in. A builder of reports reads every board's figures in Superset,
  whatever the case or clearance, so the guides now say to give that right only to people cleared for
  them all.
- **The POC seed (`INSTALL.md` step 9) can reach the buckets.** On the cloud-platform shape the seed's Job
  ran with no service account and without the deployment's bucket prefix. So the HMP seed was refused
  at the staging bucket, and the seed could never succeed. It now runs as the Conduit's own account,
  with the same bucket prefix and the same access to S3.
- **A failed POC seed now ends step 9 failed.** The step went on to rebuild the search index after a
  seed that had failed, and then ended as if it had succeeded. It now stops after a failed seed, and
  its last line says that the seed did not succeed.
- **Step 6's token-version check now reads every Conduit pod's log.** It read the log of one pod alone,
  and the cloud-platform shape runs two, so it could say that no sign-in had been refused while the other
  pod was refusing every one.

## v0.5.1 — 2026-11-14

The release a shared Kubernetes platform installs from. The `cloud-platform` profile's proof-of-concept
shape (`shape: poc`) was installed on a kind cluster by following its own install runbook exactly as
written, then checked, backed up, restored and decommissioned. Sixteen places where a platform team would
have been stuck or misled were found and fixed, and the runbooks were run again. People sign in with
Entra ID on that profile. The workspace gains a reworked left rail, a Views menu, a one-line context row
in the GOV.UK look, and a refresh that keeps you signed in and where you were.

**Before you update.**
- **Back up first,** as for every update: `ospreyflow update` takes its own backup and rolls back if
  anything fails.
- **Small and Lite deployments: the deployment's PostgreSQL restarts once** with a higher
  `max_connections` (660 on Small), rendered by `ospreyflow apply` from what the deployment's own services
  hold (ADR-114 Amendment 43). Nothing else to do.
- **The `ospreyflow` command is installed with `uv tool install ./cli`** (administration guide §6a). An
  install made earlier keeps working; if `ospreyflow --help` fails with "No module named 'httpx'", update
  the checkout. The command loads only the standard library and PyYAML again.

**The `cloud-platform` profile (ADR-148), as installed and checked on kind.**
- The install and decommission runbooks, rendered for the deployment, were run block by block. The fixes
  include: the decommission no longer empties the backups it was told to keep, nor sends the last backup
  to a bucket with an empty name; a decommission can be taken up again in a new shell; a restore's Jobs
  no longer hold the disks at the decommission; images are pinned from the cluster registry's own copies,
  so a version not yet published can be installed; a restore waits for every service before it ends; and
  its log ends with a line that says it succeeded.
- **The Conduit and the workspace say when they are ready**, so the install's waits, `helm --wait` and a
  rolling update no longer send people to a service that is not yet listening.
- **The managed PostgreSQL (RDS) is `db.t4g.large` with `max_connections` = 1000**, set in its parameter
  group (the UK public sector client's module: `db_parameter`, `pending-reboot`). Two Conduits side by side in an update, the
  worker, the gateway and, from v0.5.2, reporting fit with room to spare.
- **Entra ID sign-in**: two app registrations (the workspace's and the API's) and the first
  administrators named by object id (administration guide §6a.11).

**Known limits on the `cloud-platform` profile in this release.**
> With Entra ID sign-in, nothing can yet act as a person who is not present. So **loads are started by
> hand** in the Ingest Studio: a pipeline's schedule and watched folder, *Run now* in Operations and
> `ospreyflow run` are refused, and so are a scheduled rule, the daily check for lapsing KYC documents, a
> screening list's refresh schedule and a watch's runs. A load judges only its own starter's rules,
> hotlists and watches. The scheduled runs' refusals read "the identity provider could not be reached…",
> although Entra may be answering, and they never pause the schedule. *People and roles* gives roles,
> adds people by object id and disables them; clearance, unit and handling codes, invitations, resets and
> removal are Entra's. RDS keeps 7 days of point-in-time restore against 35 days of backup sets. One S3
> read takes at most 1,000 objects; SSE-KMS buckets cannot be read; Athena reads its default catalog
> alone. A map provider the Conduit proxies must be declared in `osprey.yaml` and rendered. Reporting
> (Superset) is not on this profile. The administration guide's §6a has the whole of it. **v0.5.2**
> brings scheduled runs, reporting and the data-safety fixes.

**The workspace.**
- **A refresh keeps you signed in and where you were** (ADR-050 Amendment 3): it signs in again silently
  against the identity provider's own session, and returns to Home, the case or the place you refreshed.
- **The left rail** carries Ask & Chat (Questions renamed) and Dashboards, with History, Ownership and
  Connection strength under Explore Details; **Help** opens its panel over any view (ADR-145 Amendment 12).
- **A Views menu by the graph** opens a case's saved views in one click (ADR-144 Amendment 3).
- **In the GOV.UK look, inside a case,** a slim header, a one-line banner and the context bar on one row
  give the canvas about 100 pixels more; off gov.uk, no crown is drawn (ADR-132 Amendment 8).
- **Home's *Your access and tasks*** spans the page with plainer words (ADR-145 Amendment 11).

**Access and screening lists.**
- **Screening lists carry markings throughout** (ADR-146 Amendment 7): one owner on two lists raises one
  alert citing both, each citation shown only to a reader cleared for its list; Disable's plan, its
  refusal and the audit read never show a list the administrator is not cleared for, not even its kind or
  a count; every list's audit entry records the list's marking.

**The demo and the shared key.**
- **A banner's own text** (`appearance.banner_text`, ADR-132 Amendment 7) and, off gov.uk, a GOV.UK
  footer without the Crown's marks.
- **A shared key in front of a deployment** (`network.access_key`, ADR-114 Amendments 41 and 42): the
  product's proxy asks for it on all three names, once, with `noindex` on every response.

**Operations.**
- A deployment's PostgreSQL allows what its services hold at rest (ADR-114 Amendment 43).
- Digest-pinned images are locked from their reference, never looked up again.
- The guides describe the cloud profile as this release is, each statement held to the code by a test.

## v0.5.0 — 2026-11-10

The workspace is rebuilt around four places, branches give way to case views, analysts draw on
boards and promote what they draw, alerts arrive in one queue that can route to a team, and Admin
becomes a place of its own. Rules are written in a rule editor, a dataset's definitions move between
environments as a release, and an outside scheduler can run a pipeline. A deployment installed from
v0.4.12 is updated by the route in *Updating from v0.4.12*, below, once.

**Before you update.**
- **Back up first, and know where the backup goes.** Backups no longer go inside the checkout: a
  set is written to `<backups folder>/<deployment>/`. An `osprey.yaml` from v0.4.x names no backups
  folder (or the placeholder `/var/lib/osprey/backups`), so its sets, the update's own backup
  included, go to `~/OspreyFlow/backups/<deployment>/`, and the backup's first line says so; name a
  folder as `components.storage.backups` to stop that line (administration guide §13). Sets taken
  before this release stay where they were: `ospreyflow doctor` names each such folder, its size
  and the one command that moves it, and never moves or deletes a set itself; until they are moved,
  `ospreyflow restore` still lists and restores them. `doctor` warns when the backups folder is
  under a folder a sync client copies.
- **Nothing to do for the numeric user.** Every image now runs as `10001:10001`. The Python images
  already did, so the volumes an existing deployment wrote need no change of owner. One exception:
  on Linux, the harness image no longer carries a `docker` group, so whoever runs it with the Docker
  socket adds `--group-add "$(stat -c %g /var/run/docker.sock)"`.
- **Nothing changes for the highest marking unless you set it.** `deployment.highest_marking` is
  new and unset by default, which means the handling scheme's highest: everything you load today
  still loads. Set it only to refuse loads marked above it; a value outside the scheme stops the
  Conduit starting.
- **Git is gone from the Conduit's image.** A pipeline's recipe is committed in-process, into the
  same repository as before, which carries over as it is. Only someone who ran `git` by hand inside
  the `api` container loses anything.
- **The grading scheme** is new: `grading.scheme`, by default `5x5x5`, changed only with
  `ospreyflow grading change`. **A model provider named `local`** is now refused (it is the
  deployment's own engine's name): rename it before updating.
- **Rights.** Rights come with the roles, so existing people gain the new ones on update: Analysts
  may draw on boards, promote and propose link types; Data Engineers review promotions, accept link
  types, edit a dataset's model and merge datasets; Administrators manage models. No one is given
  the new Rule author role or the Super user preset: assign them in Admin. Analysts can no longer
  make a branch. A Data Engineer no longer opens Rules and Monitoring without a rule-writing or
  triage role.

**Updating from v0.4.12.** For a deployment installed from v0.4.12, with the checkout at v0.5.0, run
these steps in this order. Each takes `--name <x>`, the deployment's own name.
1. `ospreyflow backup --name <x>`.
2. `ospreyflow apply --name <x>`. It brings the deployment's settings across, keeping every secret,
   and reports the model keys not yet moved.
3. `ospreyflow update --name <x>`.
4. `ospreyflow apply --name <x>` again. This one moves the model keys into the model gateway.
5. The seven one-off scripts, in this order, each first with `--dry-run` (which writes nothing and
   says what it would do), then without; a second run changes nothing. They run inside the
   deployment: on Lite the container is `osprey-local-lite-api-1`; on a deployment installed by
   name, `docker ps` names its `api` container:
   `docker exec osprey-local-lite-api-1 python -m scripts.<name> --dry-run`
   1. `migrate_cases_to_one_dataset` places every case on one dataset (a case naming several reads a
      composite of them, so it reads exactly what it read before) and gives it its analyst layer. A
      case it cannot place is reported, never guessed.
   2. `migrate_branches_to_views` turns each branch into a view of its original case. A branch's own
      drawn or added items move into the original's layer, tagged with the branch's name, so nothing
      is lost; a case opened from an alert stays a case. Each view is private to the original case's
      maker; the people the branch was shared with are listed, to share the view with them. Until it
      runs, existing branches stay cases.
   3. `seed_target_models` gives each dataset its first domain model, live, from the packs its cases
      chose, so no case loses a pack's figures. A pack the ontology no longer carries is named.
   4. `make_home_cases` gives each dataset its home case, its Author the dataset's maker. A dataset
      whose maker is a service account, disabled or gone is named as needing an owner.
   5. `migrate_rules_to_datasets` turns each whole-deployment rule into one rule per dataset, in that
      dataset's home case, with the same conditions, owner and name. A running rule stays running;
      one still waiting for its first approval becomes a draft. A dataset with no home case is
      reported, and its rule is left whole and running until a second run.
   6. `migrate_sources` registers each recipe's file as a source of its dataset and moves each
      pipeline's folder watch onto it. Files read under different governance are named, for you to
      register by hand on the Studio's Sources tab.
   7. `remark_alert_nodes` re-marks alerts written before this release no lower than the links they
      cite. An alert resting on markings of different units is listed, not changed.
6. Assign the **Rule author** role to someone in Admin, so that the converted rule drafts can be
   written and tested; no one is given it on update. Making a rule live needs *Deploy rules* and a
   role that opens Rules and Monitoring: an Analyst has both, as does the Super user preset; Rule
   author alone does not, and a Data Engineer cannot open the place.
7. Give an owner to each home case named "needs an owner": Admin › Datasets › *Change owner…*.

- **Plain `ospreyflow update` first is refused.** Run on a v0.4.12 deployment before step 2, it
  refuses in one line naming these steps, and changes nothing.
- **If an apply leaves the model gateway unhealthy**, `ospreyflow start --name <x>` brings the whole
  deployment up and recovers it.
- **What was rehearsed.** The refusal, the first apply (step 2), the seven scripts and the end state
  were rehearsed on a copy of a v0.4.12 deployment. The release's own update (step 3) and the second
  apply's move of the model keys (step 4) follow from the code, and are checked after release.

**The workspace has four places.**
- **Four places, each with one job:** the Glass (investigate a case), the Ingest Studio (bring data in), Rules
  and Monitoring (work the alerts), and Admin (run the deployment). You see only the places your roles open.
  A place switcher sits in the top bar (inside the GOV.UK header under that theme), and a context banner says
  where you are. You arrive at **Home**, which replaces *Start*: a card for each place, what needs your
  attention, your recent cases, and *What you can do, and what you answer for*, with **Why can I do this?**
  for each right. **Needs you**, in the top bar, lists what waits for you.
- **No branches.** A selection is kept with **Save as a view**: a view is a saved lens on the case that holds
  no data, opens read-only, and changes nothing in the case. *Views in this case* lists them, private or shared.
- **Figures replace the Reports view.** A case's figures, and the dashboards, are read in the Glass; a
  board's Alerts panel counts its open alerts.

**Drawing boards, and promotion.**
- **A drawing board** holds what you know that the data does not yet say: you declare a person, an account or
  a place, and draw links, with a marking, a grading and a source note. It goes into the case's own analyst
  layer, read with the dataset and never written into it; no other case sees it. A drawing can also be a case
  of its own, on a starter model (the POLE core, FIBO, NIEM or STIX).
- **Promote…** proposes drawn items into the dataset. Where the dataset asks for a second person, nothing is
  readable outside the case until one of its Authors with *Review promotions*, never the proposer, approves it
  in the Ingest Studio's *Analyst promotions*. A promotion can be reverted.
- **A drawn dataset merged into another**, in the Ingest Studio: map the models, match, dry run, merge.
- **A removed case's layer** is merged into the dataset or deleted, each after a dry run, by the dataset's
  Authors in the Ingest Studio; an administrator may also delete it in Admin › Datasets.
- **Your own link types.** An analyst proposes a link type in a case; a data engineer accepts it into the
  dataset's model.

**Rules and Monitoring.**
- **One queue for every alert you may see**: rules, hotlists, watched patterns, alerts raised by an analyst and
  drawn items, filtered by whose they are, their age, state and severity. Each says what fired it, in words.
- **Team routing.** A rule's alerts can go to one team (**‹Team› only**): only its members, and the Authors of
  the dataset's home case, read them, enforced in the query. The team's lead, or their cover, gives an alert
  to a member, or sets it aside with **Suppress until…** (up to 90 days; it stays open and counted).
- **From the Glass:** **Save as a watch**, **Watch for this**, and **Raise an alert…** to the case or the dataset.
- **Drawn watches.** Drawing an item watches for it: every load that writes something like it, a release
  of held rows included, raises a *Drawn items* alert, "A load met a drawn item", with **Open the
  board**; the load's result says how many.
- **A new role, Rule author**, writes the rules and works the alerts. Rules and Monitoring opens to whoever
  triages alerts or writes rules, and reads the queue.
- **The rule editor.** A rule is declared on a dataset, chosen first and fixed once saved, and written
  as a sentence whose conditions offer only the types in the dataset's live model. It is saved as a
  draft, tested on the last 30 days (the count is of what you may see), and made live; where the
  dataset asks for a second person, someone other than its author approves it. Every step is listed
  under *Changes*. Each version keeps its BPMN and DMN files, shown as BPMN on screen, and exported or
  checked for import through the API. A rule can read a reference list, and a refresh of that list
  starts the rules that name it. Writing and testing a rule needs Rule author; making it live needs
  *Deploy rules*. A new rule cannot cover the whole deployment; the existing ones are converted by
  `migrate_rules_to_datasets`.

**The Ingest Studio.**
- **Pipelines in guided and expert mode**, with a drawer beside the pipeline and a Preview that marks nothing.
- **Staging steps as pipeline nodes:** Lookup, Join, Filter, Derive, Union and Dedupe, each with a live sample
  of the first ten rows, writing nothing. Guided mode stays free of any expression language.
- **The expert steps:** a sandboxed SQL transform and a fuzzy match, for holders of *Write SQL transforms*.
- **Connectors:** a screening-list connector; SQL and API connections bound to the datasets an administrator
  names, never to a private, loopback or metadata address.
- **A dataset's domain model**, its changes flagging and pausing exactly the pipelines they affect.
- **Deploy.** **Deploy as v‹n›** commits a pipeline's recipe to the deployment's own repository; **Deploy and
  run now** runs it too.

**Admin.**
- **Admin is a place of its own**, in sections: People and roles, Roles, Teams, Datasets, Grading scheme,
  Connections, Models, Maps, Operations, Audit and System. *Coming:* Approval rights and Uploads.
- **Roles.** Five built-in roles (Analyst, Data Engineer, Administrator, Reports Viewer, Rule author), custom
  roles copied from them, and the Super user preset. A refusal names the roles that would allow it.
- **Teams**, with a lead and cover.
- **Disable…** reads what a person answers for (cases, teams, hotlists, watches, rules, schedules, views,
  boards, proposed link types and drawn watches) and asks who takes each; nothing is deleted, every transfer is
  audited, and a recipient not cleared to an item's marking is refused.
- **Datasets**, with their Authors, kind and linked cases; a dataset's home case is never removed.
- **Audit**, read by unit; **Operations**, with promotions waiting and overdue.
- **Models**: add, edit and remove engines; calls and tokens per engine; limits per engine.
- **Maps**: each provider with its state; the local basemap built and verified; a unit's gazetteer.
- **The grading scheme** a deployment uses, and `ospreyflow grading change`, refused without a dry run first.

**The map.**
- **A basemap switch**, by keyboard too.
- **Find a place** searches the gazetteers the case's dataset holds, never an outside geocoder.
- **The gazetteer panel**: beside the place search, *Gazetteers in this case's dataset*, with **Add** and **Remove**.

**The deployment.**
- **A highest marking per deployment** (`deployment.highest_marking`): a load, an upload, a demonstration
  pack, a promotion, or a merge of a case's layer or a drawn dataset marked above it is refused before
  anything is written. Admin › System shows it.
- **Backups in a folder you name**, never inside the checkout: see *Before you update*.
- **Every image runs as the numeric user 10001:10001**: the workspace and Superset images were the last to
  change. See *Before you update* for the harness image.
- **Git is no longer in the Conduit's image**: a pipeline's recipe is committed in-process.
- **The preflight checks a named deployment's own published ports**, read from its `deployment.env`.

**Releases, and pipelines run from outside.**
- **A dataset's release** (its domain model, published pipelines and reference lists) moves between
  environments as a YAML bundle: `ospreyflow release export`, and `ospreyflow release import`, with
  `--dry-run` first, or *Export* on the Ingest Studio's Releases tab. A bundle never carries a
  credential, loaded data, an owner, a case's membership, a folder path or a licensed list's rows. A
  bundle that does not match its own manifest is refused whole, and an import lands drafts only, each
  pipeline judged as the Studio's own save is; nothing goes live until it is made live in the Studio.
- **Run a pipeline from your own scheduler.** `ospreyflow run`, as the deployment's service identity,
  triggers a deployed pipeline, which runs as its owner; the same external run id never loads twice.
  `--wait` waits for the run, and `--fail-on` exits with a failure when held or rejected rows reach
  the limit you give. A pipeline can be marked *Owned externally*, and the Runs tab offers an Airflow
  DAG for it.
- **Run quotas.** An administrator can limit how many runs a dataset or a unit has a day, whatever
  starts them; a run past the quota is refused in words before anything is read. Admin › Operations
  shows the day's runs, and an alert when a quota is nearly used, by unit.

**Accessibility.** The accessibility checks now also measure colour contrast where the automated
checker cannot decide it, so text too faint to read fails the build.

**Known issues.**
- **A failed or refused scheduled load's notice is recorded but not yet shown anywhere.** A fix is
  coming.
- **To move a release install onto a source checkout**, use `ospreyflow apply`, not
  `ospreyflow start --build`.
- **An install is refused at preflight if `127.0.0.1:2480` is already taken.** As a workaround, set
  `OSPREY_ARCADEDB_PORT` to the graph port.
- **A rule kept just for its author** (from a template or a sentence) raises *Watched pattern*
  alerts at medium severity, although the template's card says high.
- **Two v0.4.12 updates of different deployments within one hour are refused.** Update them one at a
  time, each with `ospreyflow update --name <deployment>`.

## v0.4.12 — 2026-11-05

v0.4.11 was tagged but never released: its security scan stopped it (the first bullet below), so
nothing was published under it. Everything meant for v0.4.11 is in this release.

- **The NER image takes Debian's security fixes**, as every other image does: it had no `apt-get
  upgrade`, so a fix Debian made before the Python base image was rebuilt (apt's CVE-2026-109518)
  stopped this release's security scan on that image alone.
- **Remove a person in Admin → People.** *Remove*, once confirmed in words, deletes the account
  from the identity provider: they can no longer sign in, and their sign-in name and email address
  are free again. What they made keeps their id, shown in place of their name; the audit log says
  whose id it was. Your own account, an account OspreyFlow itself uses and the last enabled person
  who can manage people are refused in words.
- **Join someone the organisation's sign-in refused to their account.** A person arriving through
  the organisation whose email an OspreyFlow account already holds is still refused in words, and
  is now listed in Admin → People's *Refused organisation sign-ins* (the last seven days, by their
  name at the organisation). An administrator chooses the account that is theirs and confirms; their
  next sign-in through the organisation lands in it, with its roles. Audited. Run `ospreyflow
  repair-sign-in` once after updating: it lets the identity provider record the refusals, and gives
  the Conduit's account the `view-events` it needs to read them.
- **Joining by email, for an organisation that verifies every address.** A new answer,
  `sign_in.organisation.trust_email: true` (`governance.organisation_provider.trust_email`; off by
  default), joins an organisation arrival to the account holding the same email automatically. It
  hands that account to whoever the organisation's provider gives the address (the 2023 "nOAuth"
  takeovers), so it is for an organisation whose security officer signs off that every address is
  verified; `ospreyflow doctor`, the install and `repair-sign-in` warn of it each time. `ospreyflow
  apply` now also brings the identity provider up to date when the organisation's sign-in settings
  change.

- **Run now runs on exactly the file Verify checked.** Verify now reads the file a run will read
  (a pipeline's source that names its own file included; it used to read the file chosen at
  Connect, so a file could pass Verify while the run loaded another) and records it with a hash of
  its contents. *Run now* checks that file first and, if it has changed since Verify or another
  file is named, loads nothing and says so in words, asking for Verify again. The Studio's Run
  panel no longer takes a file. A recipe published before this, or by a demonstration pack's seed,
  runs as before; scheduled and watched runs are unchanged. A run's answer no longer carries the
  server's path to the file it read.
- **No identifiers meant for a machine in the Inspector or the Studio's Map.** The Inspector no
  longer shows a node's id, a link's Type ID, or internal references such as a place's site
  reference, and names properties as a person reads them ("Prison number"); a link's end that is
  not on the canvas is named in words. The Map names link types by their labels ("Held at"), not
  their keys. Held rows name their source file by its file name.
- **An offline bundle for another platform.** `ospreyflow update --make-bundle FILE` now carries
  the `linux/amd64` images, the platform a release is run on, whatever the machine making it runs
  on; `--platform linux/arm64` carries the other platform a release is built for, and any other is
  refused. A bundle made on an Apple-silicon Mac used to carry the Mac's own arm64 images, and an
  amd64 server's `update --from` refused it. Each image is now pulled by the manifest its signed
  index names for the platform, and Docker is asked its platform before it is saved; cosign's own
  image is the platform's too. `update --from` refuses a bundle for another platform than its
  machine's, in words, before anything is checked or loaded.
- **An install is ready only once its extraction model is in.** A fresh install said it was ready
  while the model server was still downloading the extraction model (the 14b on a GPU is about
  9 GB), and Ask answered "not found" for a minute or two. The install now says which model is
  downloading, and its size, waits until it is downloaded and its digest checked, and only then
  says it is installed. A refused download stops the install, naming `ospreyflow logs
  ollama-models`.
- **A server of your own needs its certificate and key.** An answers file whose `server:` gives
  no `certificate` or no `key` is now refused, in words naming both and section 5a of the
  administration guide, before anything is installed. It used to fall back to a certificate the
  front proxy obtains itself, which needs port 80 and a public name a server inside an
  organisation's network does not have. A cloud's server is unchanged.
- **The Prison Intelligence pack looks after post-ingest resolution itself.** An install that
  chooses it (the `crime` starter does) now writes `components.post_ingest_resolution: false` and
  says so, so a fresh install no longer turns resolution back on under the pack. Added later with
  `ospreyflow demo add prison-intelligence`, it refuses, in words and with nothing added, while
  resolution is on, naming the setting and `ospreyflow apply`. Resolution is the whole
  deployment's setting: the deployment's other demo cases gain no automatic "same as" links either;
  an analyst's own Resolve now still works.
- **The stores keep their data in named volumes.** PostgreSQL, ArcadeDB (its databases and its
  settings), Valkey and OpenSearch now each have a volume of their own (`<project>_postgres-data`
  and so on), on Lite and on Small on a server of your own. Their data had been in unnamed volumes,
  and OpenSearch's inside its container: kept across a restart, `apply` and `update`, but not by
  `docker compose down` then `up`, and `uninstall --keep-data` kept volumes a later install never
  found. Now `uninstall --keep-data` keeps data the next install finds.
- **An existing deployment's data is moved into them once.** The first `update` (after its
  backup), `start`, `start --build`, `apply` or install from a newer checkout stops the deployment,
  copies each store's data with the store's own image keeping every owner and permission, checks the
  copy file by file, and starts each store on its named volume only once it holds the same
  databases (or keys) as before. It needs room for a second copy of the stores' data. The old
  volumes are kept, and named, with the command to remove them once the deployment works as before
  (administration guide §14.1). Valkey's data, which its image keeps inside its container, is
  copied from the stopped container and checked like the rest, so its working sets and queues
  (which no backup holds) are kept. A move that fails removes nothing, says why, and puts back
  every file the command wrote, so `ospreyflow start` runs the deployment on its old data; an
  update then rolls back to the previous release on its own, untouched data.
- **A restore starts the identity provider again before it brings the accounts back.** A Keycloak
  left running while its database was replaced refused the restore ("could not authenticate to
  Keycloak: 500").
- **No role, no dataset list.** A person given a unit before a role — someone arriving through the
  organisation's sign-in, say — was shown that unit's list of datasets by name (never their data).
  A person holding no role is now told no dataset's name or id anywhere: the unit's list and a
  case's datasets come back empty, and a model engine's reason for being unavailable names none.
  Nothing changes for anyone with a role. Home says *No cases to show* rather than drawing an empty
  table.
- **The organisation's sign-in button names the provider.** Where `sign_in.organisation.label` is
  given, the welcome page reads *Continue with* and that name (for example *Continue with Example
  Department account*); without a label it still reads *Continue with organisation sign-in*.
- **A window left alone no longer keeps its sign-in alive.** A window renews its sign-in only after
  the person has pressed a key, clicked or scrolled since the last renewal. Each renewal counted as
  activity at the identity provider, so an open window nobody touched stayed signed in for up to
  10 hours; it now reaches the identity provider's idle limit (30 minutes by default), and the
  person is asked to sign in again when they come back, the page kept. Their first action renews at
  once, so someone working is never interrupted.
- **No refresh token for the workspace.** The workspace's sign-in client is given no refresh token
  (it never used one: its renewal asks the identity provider's own session). `ospreyflow
  repair-sign-in` switches it off on an existing deployment.
- **System health says when the Conduit cannot act for people.** After a wipe or a re-import, when
  the identity provider refuses the Conduit's own credential (rules, hotlists and list screening
  then fail), Admin → System's new *Acting for people* line says "The Conduit cannot act for people:
  run `ospreyflow repair-sign-in`", and Home says it too. Checked at most once every 30 seconds,
  and never shows the secret.
- **An organisation arrival whose email an account already holds is told so.** Someone signing in
  through the organisation for the first time, whose email an OspreyFlow account already holds, met
  the identity provider's own "Account already exists" page, which offered to join the two. They
  are now told, in OspreyFlow's words on the sign-in page, that the address already belongs to an
  OspreyFlow account and to sign in with it or ask their administrator. Nothing is made, and the
  accounts are never joined by email: an organisation's email is not proof of owning the account.
  `ospreyflow repair-sign-in` puts this in place on an existing deployment.
- Update with `ospreyflow update`. The first update moves the stores' data to named volumes once,
  after its backup, and prints the old volumes it leaves in place; remove them once the deployment
  works as before. Run `ospreyflow repair-sign-in` afterwards on a deployment that signs in through
  an organisation, so its realm gains the new sign-in settings.

## v0.4.10 — 2026-11-04

- **On a GPU the model stays loaded.** The first question after a few idle minutes no longer
  waits about a minute for the model to load into the GPU again (`OLLAMA_KEEP_ALIVE=-1`, with
  `resources.gpu: nvidia` only).
- Update with `ospreyflow update`, then `ospreyflow apply` on a deployment with a GPU, so the model
  server is started again with the setting.

## v0.4.9 — 2026-11-04

- **No service-name band under the GOV.UK header.** Under the GOV.UK theme the band that named the
  service below the GOV.UK header is gone, on the workspace, the start and welcome pages and the
  sign-in page alike, so the workspace gets that height back (the owner's ruling, ADR-132
  Amendment 5). The service's name is in the page title, "<service> – GOV.UK", now on the sign-in
  page too. The "Beta" banner is unchanged: `appearance.phase: none` turns it off.
- **Uploads and demo packs work on Linux.** On a Linux server or computer, the folder the Ingest
  Studio's uploads and the demo packs' files go to (`uploaded/` in the ingest folder) was made by
  Docker, owned by root, and the Conduit could not write it: `ospreyflow demo add` and every upload
  failed with "Permission denied". Before anything starts, `install`, `apply`, `start` and `update`
  now make that folder and give it to the Conduit's user (uid 10001) when it cannot write it, with
  the Conduit's own image; it is never made writable by every account, and a folder the Conduit can
  already write is left as it is. A deployment updated from v0.4.8 or earlier is put right by its
  first `ospreyflow apply` or `ospreyflow start` afterwards.
- **The local engine fits the 14b wholly on a 16 GB GPU.** With `resources.gpu: nvidia`, the model
  server now keeps its KV cache at q8_0 with flash attention (`OLLAMA_FLASH_ATTENTION=1`,
  `OLLAMA_KV_CACHE_TYPE=q8_0`). Measured on the first server (RTX 5060 Ti, 16 GB), the same question:
  before, 18 GB, 15%/85% CPU/GPU, 9–11 s an answer; now 14 GB, 100% GPU, 3.3–3.6 s. The doctor now
  asks for at least 14 GiB of GPU memory for the 14b (12 before); below that it warns and names the
  7b. Without a GPU nothing changes. Run `ospreyflow apply` on a GPU deployment to take it.
- **`ospreyflow apply` fetches a newly chosen model.** Switching the GPU on (which chooses the 14b)
  or changing `models.extraction` re-rendered the deployment and restarted the gateway and the
  Conduit, but never fetched the new model, so every Ask on the local engine went to a model that
  was not there. `apply` now fetches it, and waits, before anything that uses it starts again; if
  the download fails, nothing is changed and it says so. `ospreyflow start --build` and
  `ospreyflow update` also wait for a changed model before starting the rest.
- **`ospreyflow backup` works once the object store holds files.** On Linux, after a demo pack or an
  upload, every backup failed with "Permission denied": the object store's working copy belonged
  to the Conduit's user, and the installing account could not remove it. It is now made as the
  account that runs the backup. A failed backup that cannot remove its partial set says so, renames
  it `<set>.incomplete` with an `INCOMPLETE` file in it, and `ospreyflow restore` refuses it. A
  partial set left by v0.4.8 or earlier has to be removed as root (`sudo rm -rf <set>`).
- Update with `ospreyflow update`. On a Linux server updating from v0.4.8 or earlier, run
  `ospreyflow apply` once afterwards, so the Conduit is given its upload folder.

## v0.4.8 — 2026-11-04

- **`ospreyflow update` works for an install from a release.** Every earlier release's update
  brought the deployment's files up to date with OspreyFlow's own images named in the project's old
  registry (`ghcr.io/ospreyflow`) instead of the release's (`ghcr.io/aykr`), so they were not pinned
  and the pull was refused ("denied"). The update rolled back each time, with nothing lost. It now
  uses the registry the release's lock names, as `install` does.
- **Updating from v0.4.6 or earlier, on a deployment where no recipe has been published yet,** the
  old release's backup stops the update before it starts ("Could not find the file
  /var/lib/osprey/data/recipes"; nothing is changed). Move the checkout to the new release first,
  then update: `git -C <your checkout> fetch --tags`, `git -C <your checkout> checkout v0.4.8`,
  `sh install.sh` in the checkout, then `ospreyflow update --to v0.4.8`.

## v0.4.7 — 2026-11-04

- **Installing on a hardened server works.** On a server whose installing account has a strict
  umask (077, or a CIS-hardened 027), the identity provider could not read its own settings and the
  install stopped at "build and start the deployment". Every file a service reads from the
  deployment's folder is now readable by it, whatever the umask; `deployment.env` stays readable by
  its owner alone. `ospreyflow doctor` and `install` refuse, in words, an organisation's root
  certificate (`server.ca`) that the identity provider could not read.
- **Demo packs load on Small.** The answers' `demo_packs` were accepted and silently not loaded on a
  server of your own; they now load once the first administrator exists. And `ospreyflow demo add`
  refused every pack on a deployment with no demo accounts; each now loads into its own case with
  the first administrator, `admin`, as its Author.
- **The first administrator can open the cases they author.** On a deployment without demo
  accounts (Small, and Enterprise), the first administrator, `admin`, is now made with both the
  Admin and the Analyst roles, whether or not demo packs load. The Admin role alone does not open a
  case's graph. An `admin` made by an earlier release keeps Admin alone: add the Analyst role in
  Admin, People and roles.
- **The local engine on an NVIDIA GPU.** On Small on a server of your own, or Lite on a Linux
  computer, the deployment's own model can run on the server's NVIDIA GPU: `gpu: nvidia` under
  `server:` in the answers file, or `resources.gpu: nvidia` in `osprey.yaml`. It answers much faster,
  and uses the larger `qwen2.5:14b-instruct` unless `models.extraction` names another. `ospreyflow
  doctor`, `install` and `apply` check the NVIDIA driver, Docker's NVIDIA Container Toolkit and the
  GPU's memory before anything starts; OspreyFlow installs neither. Off by default; not for Small
  in a cloud or Enterprise. See the administration guide, §5a.4.
- **The first backup of a new deployment works.** `ospreyflow backup` failed on 'recipes' before
  any recipe had been published, and left a half-written set behind. Items a new deployment does
  not have yet are now recorded as empty, and a backup that fails removes what it had started.
- Update with `ospreyflow update`.

## v0.4.6 — 2026-11-04

- **Installing and updating on a Linux server works.** Earlier releases refused every install and
  update on Linux with "permission denied" before checking any image: the release's signature was
  checked by cosign's container as a user that could not read the private folder the release was
  written to. cosign now runs as you. (Docker Desktop on a Mac hid the problem.)
- **An offline package can be made again.** `ospreyflow update --make-bundle` failed on the three
  model images pinned by digest alone (Ollama, LiteLLM, Speaches), which the release's lock named
  wrongly; it names them by repository and digest now.
- **The administration guide** (§5a) shows a firewall rule for the `DOCKER-USER` chain that limits
  who reaches the service without cutting off the server's own outbound HTTPS.
- Update with `ospreyflow update` (on a Mac or Windows). On Linux, no earlier release could install
  from a release, so install v0.4.6 afresh.

## v0.4.5 — 2026-11-04

- **Small on a server of your own.** Small can now run on one Linux server with every store in a
  container, without managed cloud services: HTTPS with your organisation's own certificate (checked
  before anything starts, by `ospreyflow doctor` and on each renewal), sign-in through your
  organisation's identity provider (OIDC, such as Entra ID) or local accounts, the stores sized to
  the server's memory, and backups to a folder you choose. Answer the new `server:` section and run
  `ospreyflow install --mode small`; the administration guide's section 5a has the steps.
- **Staying signed in.** A window renews its sign-in by itself before it expires. When your session
  has ended, it asks you to sign in again where you are, without losing the page.
- **`ospreyflow repair-sign-in`** also sets the Conduit's own client secret again, so a deployment
  whose stores were wiped can act for its people again.
- **What OspreyFlow says it is**, the same everywhere (README, About, the install page, the sign-in
  page and the website): "an open source intelligence mapping platform for crime analysis,
  anti-money-laundering, fraud detection, and event monitoring and alerting".
- **An offline update can verify on a machine that has never had cosign.** A bundle made with
  `ospreyflow update --make-bundle` now carries the cosign image that checks the release's
  signatures, pinned by digest; `ospreyflow update --from` loads it and runs it only if it is that
  exact image. Before, a machine with no network that had never pulled cosign could verify nothing.
- **A release's lock names every image any option can run**, Superset and ClickHouse included, so a
  deployment with dashboards on can take Superset from a release or a bundle; Superset's signature is
  checked like the other images OspreyFlow builds.
- **Fixes from the demo rehearsal.**
  - Connections: each route names its links, so routes through the same people read apart; a node
    put back on the canvas brings back its links; a search result chosen joins the working set
    before it is drawn.
  - Add from a list says how many different records were found and how many are in the view.
  - The timeline's weekly grid draws no stripes over its cells, and choosing it makes the timeline
    tall enough.
  - The reports' Outcomes figures count every closing reason.
  - Relationships, typologies and source files are named as a person reads them, never by a key.
  - The Connection strength legend is read again when you return to the window; the Matrix shows
    each strength as it arrives.
  - An alert can be given to people only, never to a service account.
  - The Prison Intelligence demo's chapter 4 draft is a whole, mapped branch the Studio completes.
- Update with `ospreyflow update`; an install from `Solirius/ospreyflow` must reinstall from
  `https://github.com/aykr/OspreyFlow.git` first (see v0.4.3).

## v0.4.4 — 2026-11-03

- **Architecture in the guides.** The administration guide's "How OspreyFlow is built" now opens
  with a level 0 diagram (who uses OspreyFlow and what it talks to) and a level 1 diagram naming
  the technology in every component and what each mode runs on, and a new section, "The
  interfaces, and what crosses each", gives every interface's direction, protocol, what crosses it
  and what guards it. The developer guide has the level 0 diagram.
- **Images built on fresh bases.** Every image build, including `ospreyflow start --build`, now
  pulls its base image first, so a base's security fixes arrive without waiting for a change of
  ours.
- **The Glass is served by nginx 1.30**, the maintained stable line, in place of 1.27, which
  reached its end of life.
- Update with `ospreyflow update`; an install from `Solirius/ospreyflow` must reinstall from
  `https://github.com/aykr/OspreyFlow.git` first (see v0.4.3).

## v0.4.3 — 2026-11-03

**OspreyFlow stays at `https://github.com/aykr/OspreyFlow`.** The move to `Solirius/ospreyflow`
announced with v0.4.2 has been withdrawn, and that repository, its images and its site are deleted.
Images and the Enterprise chart stay under `ghcr.io/aykr/`, and the site at
`https://aykr.github.io/OspreyFlow/`. OspreyFlow is an open source intelligence mapping,
anti-money-laundering and fraud detection platform, developed by Solirius Reply and released under the
Apache License 2.0.

- **Installed from `aykr/OspreyFlow` (v0.4.1 or earlier):** `ospreyflow update` brings you to this
  release; nothing else to do.
- **Installed from `Solirius/ospreyflow` (v0.4.2):** that install cannot update, because it looks for
  releases in the deleted repository and accepts only its signatures. Back up anything you need
  (`ospreyflow backup`), uninstall, and install again from a fresh clone:
  `git clone https://github.com/aykr/OspreyFlow.git`, then `sh install.sh` (`install.ps1` on Windows).

Everything in v0.4.2 below is in this release.

## v0.4.2 — 2026-11-02

Published only at `Solirius/ospreyflow`, since withdrawn (see v0.4.3); its changes are in v0.4.3.

- **Monitoring and alerting, a core feature.**
  - One alert queue for every kind of alert, with severity, team, assignment and who claimed each one.
  - Rules written as plain sentences, blank by blank from the ontology, shown as the pattern they draw
    and previewed on the last 90 days before they go live. Rules run on each load, before or after it
    commits, or on a schedule; a rule change and an alert's close can need a second person to approve
    (maker–checker).
  - Four more anti-money-laundering templates: a high-risk jurisdiction, large cash, a dormant account
    reactivated, and a sudden rise in velocity.
  - Screening lists as managed sources, with versions and re-screening against the changed entries
    only: connectors for the UK Sanctions List (FCDO), OFAC, the EU, the UN and OpenSanctions, proven on
    synthetic files. UN and OpenSanctions are marked "licence not confirmed".
  - Closing an alert takes one of five reasons and words, kept on the record.
  - Alerts in reports: an alert as a report pack item, alert trends in the trend builder, and the
    monitoring dashboard's sections.
- **Connection strength.** A link's strength and a shared attribute's rarity, in the legend, the
  Inspector and the canvas, with installation influencers set by maker–checker and overridden per case,
  a "client parity" composition, and sentence rules on strength and rarity.
- **The Matrix view.** The network as two tables a screen reader can walk.
- **The GOV.UK theme.** A deployment can take the GOV.UK brand for a gov.uk service: header, service
  navigation, phase banner, footer, the GOV.UK type scale and a matching sign-in page. OspreyFlow is
  credited in the footer and in About.
- **Starters and several deployments.** `ospreyflow install --starter <theme>-<domain>`, also on the
  guided install page's Mode screen; `deployment.name` lets one computer hold several Lite deployments,
  and `ospreyflow switch` runs one at a time.
- **Model engines.** Several engines, each with its own key (`ospreyflow models`, or the guided install
  page's Models screen). An analyst chooses the engine in Ask the case and Ask to search, within what the
  case's datasets allow: egress is set per dataset as well as by handling code.
- **`ospreyflow apply`** applies a changed `osprey.yaml` safely, and `deployment.env` is kept private
  (600, and a named deployment's folder 700).
- **Security.**
  - Lite answers on this computer only (loopback); Small and Enterprise are HTTPS.
  - Names, not identity-provider ids, wherever a person is shown.
  - pyasn1 and pypdf updated, and Superset's pyasn1 pin raised.
- **Accessibility.** Fixes from the GDS re-audit: each labelled field's spoken name contains its
  visible label, the start page reflows at 320 pixels, and the sign-in page names its language.
- **New demo material.** Public datasets with a VAST catalogue and a cyber-intrusion pack; Operation
  Ledger's monitoring week; the prison demo's monitoring batches.
- **The API's OpenAPI document** is published at `/v1/openapi.json`, behind sign-in, versioned with the
  release.

## v0.4.1 — 2026-10-29

Nothing to do before updating.

- **Fixed: the top bar never pushes the account menu off screen.** From 1,100 pixels the bar was held
  to one line, but a case's name and its scope badge can make it wider than the window (a Prison
  Intelligence case at 1,440 pixels was 1,466 wide, the account menu and its clearance off screen).
  Whole items now wrap to a second line whenever they do not fit, at any width.
- **Fixed: opening the timeline over a drawn map no longer blanks the map.** The map's camera jumped
  to the bottom edge of the world whenever its box changed height, because the map layer that draws
  the graph tied a node's position to that height. The layer is now part of OspreyFlow (MIT; see
  NOTICE), positions no longer depend on the box, and the map keeps the area it showed.
- **New demo pack: the Prison Intelligence scale cohort.** `ospreyflow demo add
  prison-intelligence-scale` adds 3,000 prisoners and 30,000 links across six establishments in a
  case of their own, for showing a large network grouped by community. Its 3,000 prison numbers, for
  *Add many from a list*, come from `python -m scripts.write_pid_files --out <folder> --profile
  scale`. Adding it again changes nothing.
- **Administration guide:** both Prison Intelligence packs are listed in §11.

## v0.4.0 — 2026-10-28

**Before you update.** Every published Ingest Studio pipeline is flagged once and must be
republished before it runs again: the core model moves to version 17 and the NIEM pack to version
3. If anyone on the deployment has changed a link or removed a picture, run this once after the
update, while the deployment is up:
`docker exec osprey-local-lite-api-1 python -m scripts.strip_change_provenance`
(see the bullet on link history). A second run changes nothing.

- **A new demonstration case, Prison Intelligence.** It adds a prison estate of prisoners, cells,
  visits, prison-phone calls, seized phones, prisoner money, throw-overs, incidents and
  intelligence reports, all invented. Add it with `ospreyflow demo add prison-intelligence`.
- **The Ingest Studio loads richer sources.**
  - A column can carry a row's own handling, tightened only, never loosened.
  - A Document holds its own text, so one report row gives both the report and its links.
  - A link can be a span from two columns, open or closed.
  - Account references in three spellings load as one account.
  - A pipeline remembers the rows it has loaded into each case, so running the same file again
    creates nothing. Verify says how many rows a run would skip.
  - An operator can revert a load. A revert that would take back someone else's data is refused.
  - Every entity and link on the Map screen can be reached and edited by keyboard.
- **For analysts.**
  - Add many from a list.
  - Select what is lit, and branch the slice.
  - The case brief.
  - Icons chosen by a property's value.
  - A property condition on a pattern node.
  - Graph facts cited in a Questions answer, and Ask to search, which turns a question into a
    draft pattern.
  - A weekday-by-hour cell brush on the timeline.
- **A hotlist alert explains itself.** It shows the hotlist, what matched, and which files and
  rows it was read from.
- **Row numbers count from 1.** Wherever a row is shown, the first row after the header is now
  row 1: an alert's "From:", the Inspector's source, a link's details, Verify's rejected rows and
  held rows. Data already loaded keeps its meaning and is not reloaded. The API still counts from
  0 (developer guide §6.1).
- **A case's domain packs.** A case is created with its domain models, an Author can change them,
  and they decide what Reports and Trends offer: KYC for an AML case, a POLE summary for the rest.
- **Large working sets.** One with more than 10,000 links opens grouped by community. Zoomed out,
  it draws one link per pair of communities, and above 10,000 nodes it draws nodes as dots.
- **Security: nothing withheld leaks through a count or a source.**
  - The status bar says only "This case holds material you are not cleared to see", never a
    figure.
  - A link's weight and counts come from the link alone, never from the whole corpus.
  - A link merges only within one audience.
  - An element's sources are shown only when every dataset it belongs to is one the case reads.
    Otherwise the Glass says "Its sources are in data this case does not read".
  - Link history is filtered for each reader, and a changed link no longer names the one it
    replaced. Links changed before this release still name it until the script above runs.
- **Security: pypdf 6.21.2.** It fixes three denial-of-service advisories, each caused by a
  malformed PDF (CVE-2026-115572, CVE-2026-115580, CVE-2026-115585).
- **Security: the dashboard's image (Superset).** It takes Authlib 1.9.1, brotli 1.2.1 and certifi
  2026.10.18, and an up-to-date uv. Thirty newer findings in Pillow, msgpack and dnspython cannot be
  fixed inside Superset 6.1.0, so they are excepted until Superset 7.0, as six were before. Superset
  here makes no thumbnails, screenshots or PDFs, so it decodes no image with Pillow. It unpacks only
  its own cached results with msgpack, and does not use dnspython.
- **Security: the name-recognition image** takes filelock 4.2.1, past CVE-2026-112940 (an arbitrary
  file overwrite).
- **Removed:** the unused hover overlay for links. A link's details are in the Inspector, which a
  click or `L` opens.
- **Fixed:**
  - A notice on the canvas no longer closes the Layout menu.
  - Overlays close on Escape from the moment they appear.
  - Hotlists and monitors fire on a deployment that checks their owners with the identity
    provider. It looked owners up by username, but they are recorded by subject id, so every owner
    read as unknown and nothing fired.

## v0.3.0 — 2026-10-19

- **Dependencies brought up to date.** Python: every package to its newest release (among them
  FastAPI 0.146, Starlette 1.9, pydantic 2.14, pyarrow 26, torch 2.14, transformers 5.20), and the
  name-recognition image's FastAPI, Starlette, uvicorn and torch with them. The Glass: React 19,
  Vite 8, Playwright 1.64, jsdom 29, immer 11, and every minor release. Held back, each for a
  reason: the graph renderer Sigma stays on 3.x (version 4 changes the APIs the canvas is drawn
  with; it is its own piece of work), MapLibre on 4.x (Sigma's map layer accepts no newer), splink
  on 3.9.9 and Stanza on 1.10.1 (their next releases bring GPL dependencies), and the Superset
  image as pinned.
- **About MapLibre's advisory GHSA-jrc7-96c5-q579** (an XSS bypass in its HTML sanitiser, fixed only
  in MapLibre 6.4.1): the Glass never passes HTML through that sanitiser — it shows no MapLibre
  popups, and draws the map's attribution itself as plain text — so the flaw is not reachable.
  MapLibre moves past it with the Sigma 4 work.
- **A clone keeps your deployment's secrets out of its commits.** The product's `.gitignore` now
  covers what `ospreyflow` writes into the folder — the rendered deployment (its `deployment.env`
  holds the generated passwords), backup sets, local data, the real-data exceptions list, and
  build output — so `git add -A` in a clone or fork no longer picks them up. If you have committed
  any of these already, remove them from your history.

## v0.2.0 — 2026-10-18

- **Prison and custody cases.** The crime case analysis pack (NIEM) gains an **incident** — an
  assault, a disorder or a find, with what was found and when — and the links a prison intelligence
  analyst works with: **shared a cell with** (the cell and the dates), **co-defendant of**, **in
  conflict with** (the reason), **visited** (in person or by video), and a person's **role in** an
  incident. Each link type has its own colour. The core model is unchanged, so no pipeline needs
  republishing.
- **The legend lists the links in view and filters them.** Under the types, each link type in its
  colour with how many, and a box to leave the type out of the view or bring it back.
- **The HMP demonstration case is a prison intelligence network.** Around its principal subject and
  relay group: cell histories, co-defendants, conflicts (one known only from intelligence, and so
  SECRET), incidents with who was involved, visitors in person and by video, prison-phone and outside
  numbers with their calls, and accounts with their payments — on the graph, the timeline and the
  map, where the prison, its yards and the outside towns are places. Everything in it is invented.
  A deployment that added HMP before this release gains the
  network with `ospreyflow demo add hmp`; the people and incidents it has are not added twice.
- **Security: a pipeline reads its source only from the ingest folder.** A pipeline author could
  give a draft any server path and read the file back as sample rows; a path outside the ingest
  folder is now refused, whether or not it exists. Every deployment on v0.1.x should update.
- **Fixed: an account is on the map where it is held, and a payment draws as a line.** The map
  placed only locations, so an account's branch point was never shown.
- **Fixed: the legend no longer runs over the open timeline;** it scrolls inside the canvas.
- **Fixed: Explore's *Add… → Just this entity* adds just that entity.** It drew the entity three
  links out, as choosing a search result does, and *with all n links* did the same before its own
  one-link step; on a busy case that put hundreds of nodes on the canvas. What Explore adds now
  also reaches the case's working set, so the counts and legend see it straight away.
- **Fixed: a resolution run no longer undoes an analyst's link.** A model's later match of a pair an
  analyst had linked by hand (or confirmed) replaced the link's confirmation and score with the
  model's, so the pair could stop showing as one. An analyst's decision now stands until an analyst
  changes it.
- **Fixed: new evidence for a corrected link is kept.** Once a link had been corrected or confirmed,
  a later load touching the same pair could add its evidence to the old version, which no view
  shows. It now goes to the current link.

## v0.1.1 — 2026-10-15

- **The Glass stays responsive while a large case's icons load.** When a node icon finished
  loading, the canvas redrew the whole graph in one go; on a slow machine a 50,000-node case froze
  for several seconds just after it appeared. It now redraws only the nodes, a share per frame.
- Includes everything in v0.1.0, among it the fix for a model download that stopped with
  `rename …-partial …: no such file or directory`.

## v0.1.0 — 2026-10-15

The first release.

- **Install and look after it with one command**: `ospreyflow install`, `start`, `stop`, `status`,
  `logs`, `backup`, `restore`, `demo` and `update`.
- **Signed releases and safe updates**: every image of a release, and its list of image digests,
  is signed by the release workflow and checked before it is used. `ospreyflow update` backs up,
  moves to the release, checks it, and puts the previous release and its data back if anything
  fails; `update --check` (and Admin → System) says whether a newer release exists; a release can
  be carried to a machine with no network in one file (`--make-bundle`, `--from`).
- **Nothing leaves the deployment unless a configured feature needs it**: every service sits on an
  internal network; only the front door and the model downloads reach outside.
- **Find connections**: how two people are connected, by degrees of separation, widened one degree
  at a time, with any route put on the canvas.
- **A client's own model provider**, used only for material whose handling code allows it.
- **Scheduled pipelines** with a run ledger, notices to their owners, and *Run now* and *Change
  schedule* in the Admin area.
- **The Glass to the design review**: the welcome page and sign-in, Home, smaller nodes with their
  icons from closer zoom, the theme in the top bar, and each case's datasets beside its name.
- **Three ways to install**: Lite on one machine, Small on one AWS or Azure server with managed
  services, and Enterprise on EKS or AKS from a Helm chart (`ospreyflow install --mode …`).
- **Demo packs**, added with `ospreyflow demo add`: three synthetic cases, PaySim from its published
  file, and the Enron email corpus as an optional download — real people's email, which you fetch
  from its source yourself and accept before anything is loaded; it is never part of a release.
- **Guides** for administrators, analysts and data engineers in `docs/`, as Markdown and PDF.
- **Cases and their branches in one tree**, a branch renamed or deleted where it is listed, and
  *Show links among these* across one to six degrees.
- **`ospreyflow repair-sign-in`** brings an existing deployment's sign-in up to date.
- **Fixed: a model download could fail** with `rename …-partial …: no such file or directory` when
  the model server started while the download was running.
- **The recogniser's models are checked**: every file is pinned by its SHA-256 when the image is
  built, and nothing else may be loaded.
