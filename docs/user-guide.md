# OspreyFlow — User Guide

The service is an open-source intelligence mapping platform for crime analysis, anti-money-laundering,
fraud detection, and event monitoring and alerting.

For analysts: the people who investigate in the service. It covers signing in, the four places,
cases and their views, the graph, the map, the timeline, drawing boards and the case's figures,
monitoring and alerts, and how the service decides what you can see. It describes what is built, and
says plainly where something is not yet ("coming").

The other guides in this folder are the [administration guide](administration-guide.md), for
whoever installs and runs the service, the [developer guide](developer-guide.md), for data
engineers, and the [architecture guide](architecture-guide.md), for how it is built. The screenshots show the synthetic demonstration cases; no real data appears in them.

## Why the service is built this way

Your work is only as sound as the tool that holds it, so here is what the service is built to and what each
part means for you. The [architecture guide](architecture-guide.md) (its section "Why the service is built
this way") gives the fullest account, with what holds each constraint today and what is "coming".

- **Software sovereignty.** Your organisation can inspect, modify, host and replace the software you work
  in. The software dependencies are under open-source licences, and a gate checks the build's package list
  against an allowlist on every change; it does not yet reach every package inside the images. Model
  weights, map data, fonts and base images are outside that check; a register and a gate for them are coming.
- **Data sovereignty.** The deployment is run by your organisation, on its own network, with no route out
  except the few an install and an administrator set up. A hosted model engine is an opt-in; ask your
  administrator whether one is on.
- **Privacy control.** What you see is meant to be bounded by handling markings and case membership, so a
  record you may not see is meant to be left out of what you are shown, and no count is meant to reveal it
  either. Known gaps on the read side remain, and the architecture guide lists them. One touches you if you
  can build reports: in the boards' editor a builder sees the figures behind every board, for every case and
  clearance, so that right is for people cleared for all of them.
- **Security management.** Case reads, your changes, and your report and assessment exports are
  recorded and traceable to you, and so is every question you ask a model (which engine answered, and
  whether it answered, never your question or its answer) and every sign-in and sign-out.
- **Analytical accountability.** A judgement carries its evidence and a probability band, and what a model
  suggests stays *inferred* until you confirm it (section 10).

<!-- document-control:begin -->
## Document control

**Version 2.44** · 2026-12-25 · For OspreyFlow v0.7.7 · Issued

| Version | Date | What changed |
| --- | --- | --- |
| 2.44 | 2026-12-25 | The 0.7.7 release cut: the guide is for OspreyFlow v0.7.7 (it named v0.7.6). |
| 2.43 | 2026-12-24 | Pictures (hand-off 073): the themed sign-in page and Export the chart retaken from the pages as built (seat 2's picture run on the clean install), with captions saying what to look at. |
| 2.42 | 2026-12-24 | Pictures (hand-off 073): the Inspector with an item chosen, Metrics and Find connections with routes retaken from the pages as built (seat 2's picture run on the clean install), with captions saying what to look at. |
| 2.41 | 2026-12-24 | Pictures (hand-off 073): the timeline's **By day and hour** retaken from the pages as built (seat 2's picture run on the clean install), with a caption saying what to look at. |
| 2.40 | 2026-12-24 | §5.14 (0.7.7 item 0.28; D-493): an item, or a link drawn to an item, that a judgement or a dossier uses can't be withdrawn or taken off, in one sentence that is the same for everyone and names nothing; an item a judgement uses stays locked; and the known issue that a take-off stopped part way may say nothing was taken off after some links were withdrawn (0.7.8) (seat 1, adviser 077). Version set at merge. |
| 2.39 | 2026-12-24 | Put right against the code (adviser 075): Home's Rules and alerts card is said as the page says it ("N claimed by you", "N open in your team's queue", or "N alerts open in your cases' queues"); Submit a direct link needs the rights to submit data and to work on sketches (`submit_data` and `work_boards`), and with no marking of yours among the sketch's it says so and offers no form; in a case whose dataset is drawn an Author may stop a rule and an Editor may not; Needs you links Rules and alerts only to a person whose rights open it. |
| 2.38 | 2026-12-24 | Pictures (hand-off 050): fifteen retaken from the pages as built on 24 December 2026 (seat 2's picture run), each cropped to what its section speaks of, with captions saying what to look at; the nine with no new shot are captioned as older screens, to be retaken; four added where the text already describes them: Everything you can open (§5.5), the person page (§5.5), Trends (§9) and a running rule's page with Stop this rule (§7.4). Version set at merge. |
| 2.37 | 2026-12-24 | §1: every question asked of a model and every sign-in and sign-out is recorded (the adviser's 072); they were given as coming. |
| 2.36 | 2026-12-24 | Checked against the pages as built (adviser 064): §3 to §6 (Home, Cases, the Glass, Ask & Chat) and §6a to §11 (Load data, Rules and alerts, Ownership, Figures and reports, Judgements, Export) read page by page and put right where they differed; Home's and Needs you's words; the withdrawn item a judgement or a dossier rested on. §1, §2, §5.11 and §5.12 not re-read. |
| 2.35 | 2026-12-23 | §7.4: the administrator who asked to stop a rule for every case may **Withdraw the request** whether they are an Editor or an Author of the case; turning down someone else's request still needs the case's Author (ADR-146 Amendment 14). |
| 2.34 | 2026-12-23 | §7.4: **Stop this rule** on a rule's page, for anyone who may deploy a rule in the case (an Editor or Author holding Deploy alert rules), after a confirmation, with no second person; the rule then reads *Stopped*, its open alerts stay open, and it is never started again. A rule for every case: one administrator asks, a second approves or turns it down with a reason, and the one who asked may withdraw; **Start it again** for a rule kept just for you that an administrator paused. Each is offered only to someone who may do it (0.7.7 W14; ADR-146 Amendment 14). |
| 2.33 | 2026-12-23 | §5.14 (0.7.7 W7): **Take off this sketch**, for an item from the dataset on your sketch (in the sketch's panel when it is chosen, and in **Loaded items on this sketch**): it comes off this sketch only, and the sketch says how many links you drew to it go with it and asks once first; after **Show what is linked to it**, **Take these off again** while the sketch is unchanged. Undo still does not take them off. |
| 2.32 | 2026-12-23 | §5.2 and §5.14 (0.7.7 W7): **Show what is linked to it**, in the sketch's panel in Field intelligence, places an item's linked items on the sketch (at most 50 at a time, each refusal said); **Submit a direct link…**, under a path found by **How are these connected?** on the graph's Analyse panel, puts a link you believe in on one of your sketches as submitted data. |
| 2.31 | 2026-12-23 | §5.5: **Everything you can open**, the search results' second tab and Home's search box, finds people, phones, vehicles, places and cases in every case you can open, each with why it matched and the cases it is in, records probably one person grouped, with **Show** and **Probable matches** beside them, and the bar at the top searching everything again; Home's box does so for those who may search records, and searches case names for others; nothing from a case you cannot open is found, named or counted (0.7.7 W15). Version set at merge. |
| 2.30 | 2026-12-23 | §7.6: a draft is deployed by a holder of Deploy alert rules who wrote no part of it, not only one who did not save it last; **Deploy the rule** is offered only to someone whose Deploy will be accepted, and otherwise the page says why; saving a draft without changing anything keeps its test (0.7.7 item 0.20). |
| 2.29 | 2026-12-23 | §9: **Trends** draws the first eight saved trends as charts, each with the day it was saved, one line, its counts and weeks, and **The figures as a table** folded; the others are listed by name (0.7.7 p43). Version set at merge. |
| 2.28 | 2026-12-23 | §7.6: a rule runs as its owner, so a draft naming a pattern its owner cannot read is refused when it is saved and at **Deploy the rule** ("The rule runs as its owner, ‹name›, who can't read this pattern. …"); on a case with several Authors, only the rule's owner saves its draft as a sentence or over a pattern; a scheduled rule whose last run failed for this says "This rule can't run: its owner can't read the pattern it uses" on its page (0.7.7 item 0.19). |
| 2.27 | 2026-12-23 | §5 (Dossiers and the case record): **Change comment** beside each item or dossier in a dossier's evidence for and against, for those who may change the dossier (saved as a new version; the old comment stays in Versions; a closed dossier shows neither it nor **Take out**); a saved result opens on a page of its own from **Saved results**, with what was asked, what was found, who saved it and when, **Cite it in a dossier** and **Run it again** (0.7.7 W4). |
| 2.26 | 2026-12-23 | §6: **Wrong?** under each of your own answers on the Ask page, **Marked as wrong** with **Undo**, and what your administrator sees (0.7.7 W3). |
| 2.25 | 2026-12-22 | §5.14: a type not on the list is proposed as a new type on the sketch, for a holder of the right to propose types: **What kind of thing is it?** and **Why is a new type needed?**, shown in its case alone until another analyst has checked it and a data engineer has added it; the item says it is of a new type, its class and who it waits for; Submitted data says the class and why. §6a.6: a data engineer decides it on **Proposals and versions**, where **Sits under** may be changed before **Add to the draft model** (0.7.7 ET-S; D-259). Version set at merge. |
| 2.24 | 2026-12-22 | §5.2, the Inspector: the account of **Add to the case** and **Confirm this item** made true to the page (0.7.7 W8 follow-up): **In the case** is read only by the people added in this session since the item was selected (anyone already in the case still has **Add to the case**, and the mark goes when another item is selected); **Confirm this item** needs the right to investigate as well as the right to confirm what a model found. |
| 2.23 | 2026-12-22 | §7.1, the menu: with no case chosen, Open alerts and Closed alerts show **Alert rules** and **Reports** too, under "Choose a case first"; each link lists the cases you may open, then opens that page for the one you choose (0.7.7). |
| 2.22 | 2026-12-22 | §7.5: **Change the pattern** on a draft over several items (0.7.7 W6, the owner's drawing of 22 December): each saved pattern once at its latest version, **Save the draft**, **Last test** after a change, nothing saved when the draft already uses the latest version, and each refusal said. |
| 2.21 | 2026-12-22 | §9.0, Reports: **Bring in a report from a file** and, in each row, **Download its design**, for an editor of the case; a report made from a file is marked **Brought in from a file** (0.7.7 W5). Version row added by INT (the merge came without one). |
| 2.20 | 2026-12-22 | §5.2, the Inspector: **Add to the case**, beside each person who shares an item's contacts, adds them with the contacts they share and the links among them (all or none); **Confirm this item**, on an item a model found, asks first and then draws it as a solid item with your name and the date (0.7.7 W8, controls 6 and 7, the owner's drawings of 22 December). |
| 2.19 | 2026-12-22 | §6a.4: **Allow its size and run it again** on one run's page, for a run stopped past its dataset's change limit (0.7.7 W9, the owner's drawing of 22 December): the question, **Allow it and run**, the new run linked, and each refusal said. |
| 2.18 | 2026-12-22 | §5.2, the graph: **Why we think so** on a same-as link (the match against the case's strictness, each field side by side, and what made the match); **Confirm, the same person** sends a *Same as* to Submitted data on your own *Confirmed matches* sketch for another analyst to verify; **Not the same** asks why, works for any two items you can see, and shows what you said before as **You said** (0.7.7 M1 and W1, D-376; the change was merged with the match panel, `582fa73ba`; its row added by INT). |
| 2.17 | 2026-12-22 | §7.10: "(section 6a.5)" back beside the sentence it belongs to. |
| 2.16 | 2026-12-22 | §7.10: a list the screening rules check every customer against is refreshed by an administrator, on the server (0.7.7 D1, ADR-133 Amendment 15). |
| 2.15 | 2026-12-22 | The 0.7.6 release cut: the guide is for OspreyFlow v0.7.6 (it named v0.7.5). |
| 2.14 | 2026-12-21 | §5.2: the live graph as 0.7.6 draws it (toolbar, the Key, Find on the graph, the Analyse panel with From and To drop-downs; adviser 085, D-306). |
| 2.13 | 2026-12-21 | §5.1, **Add many from a list** (D-298): the empty graph's **Where to start** holds the box in place, with **Add to the graph**; the page is **Add items from a list** (it was *Add many to the graph*); what may be pasted is said as the page says it, and a name finds nothing. Version set at merge. |
| 2.12 | 2026-12-20 | A dataset's own case, where it said its home case (D-154): the words only, nothing changes in what it does. |
| 2.11 | 2026-12-16 | The 0.7.5 release cut: the guide is for OspreyFlow v0.7.5 (it named v0.7.0). |
| 2.10 | 2026-12-15 | The 0.7.5 documentation refresh (hand-off 082): the Glass is described as the service's pages, not a workspace; stale marks of the React era are gone. |
| 2.09 | 2026-12-14 | Draft (hand-off 034): §3 and §5 describe the 0.7.5 pages' navigation (the header, Where you are, the case bar, the case tabs and the graph's toolbar, from `caseTabs.ts`, `caseBar.ts` and `liveGraph.ts`). **Not yet rewritten, and marked in the text:** §5.2's timeline strip, §6 (Ask & Chat, the rail and the drawer). Other sections were not walked against the pages. |
| 2.08 | 2026-12-14 | Draft for 0.7.5 (hand-off 031): every screenshot flagged for a new capture (each was taken of the React workspace or before the GOV.UK pages), to be retaken on `sweep` at the end; **Sign out** and the two-person close named where they are used. |
| 2.07 | 2026-12-13 | §6a rewritten for Load data's seven sections (strip, menu, dataset line; the Domain model page and its diagram with **Organise** and **Inspect the changes in the diagram**; Data sources; Data mappings; Lists; Runs and schedules; Data submissions; Provenance reports), the sections renumbered 6a.1 to 6a.8. §5.5: the search results page as built (a table for each type, *On the graph*, **Show** and **Add to the graph**, **Where from**). §5.14 and §9: the shared zoom and full-screen control on the drawing board and the report canvas. The Dossiers page, and **Your account**'s **Your work**. The place is named **Rules and alerts** throughout, as the service names it (it was *Rules and Monitoring*). §7.3: **Show on the graph** as 0.7.5 builds it, on the alert and its row in the queue: what it brings first (what matched, the links on the rule's path, the record), the graph's line "From alert …" with **Clear**, the Inspector's **About this alert**, the hand-offs to Analyse, the map and the timeline, and **Add to a dossier**; an alert's **Match** in words. New §9.0, **Reports**: the case's reports, creating one, adding, moving, placing and changing blocks, citing a block in a dossier, and publishing a version, as the built page words them. §7.5: a hotlist's or watched pattern's alerts are filed in its case and seen only by those who hold it; older ones were filed in their dataset's home case. §5: the trail's note reads "Between two sightings the position is not known" (group 3). |
| 2.06 | 2026-12-13 | §5.1 and §5.2: the 0.7.5 live graph's one-row toolbar, bubbles and communities with folding boundaries, the compact legend, **Add…** with the busiest links, the shared zoom and full-screen control, and the folded timeline dock; **Ask AI about these** arrives with 0.7.6. Version set at merge. |
| 2.05 | 2026-12-09 | The role table's Data Engineer merges the submitted data analysts have verified (C3), as the role list says; §1.1 names the roles as the role list does ("Reports Viewer", "Data Engineer"). Version set at merge. |
| 2.04 | 2026-12-09 | §7.2 and §7.4: a rule kept just for you is yours alone: nobody else reads it, in the list, its page, the rule audit or the audit, administrators included; only you change, test or retire it; it cannot be shared ("A private rule can't be shared. Make a new rule for the case."); a leaver's is retired at **Transfer and disable**, not handed on (the owner's R202 and R208). §7.6, §7.8, §7.11 and §7.12: a draft's page has **Preview on the last 90 days**, **Test over the last 30 days** and **Deploy the rule**, deployed once tested by another holder of Deploy alert rules, never its writer, with nothing waiting (R113); the sentences saying these pages cannot preview or make a rule live are gone (FE13). Version set at merge. |
| 2.03 | 2026-12-09 | §5.4: the case's timeline page, its three views; **Over time** counts by 7 days when the case has events on more than 60 days ("Counted in 7-day periods, from ‹day›."), and its table pages at 26 periods ("Showing periods 1 to 26 of ‹N›.", **Next page**, **Previous page**), every bar drawn on each page (the owner's R208; the visual sweep's F06b). Version set at merge. |
| 2.02 | 2026-12-09 | §5.2, the timeline strip: when there is nothing to play it says why, of what is known: the case has no dated events only when its own count is none; otherwise the graph is empty, or nothing on it is dated; items drawn later bring **Play** (the visual sweep's F02). Version set at merge. |
| 2.01 | 2026-12-09 | §5.1 and §5.2: an empty graph says so and lists the case's five **Most connected** items you can see, with **Put on graph** for an Editor or Author (R201); the live graph needs the right to investigate, and without it is the same "not found" page as a case you cannot see (it no longer names the tools it leaves out); the case's views include **Submitted data**. §3: Home says what the service is for. Version set at merge. |
| 2.00 | 2026-12-09 | §1.1, **How cases and data work**, the analysts' explainer of the service's page *How this works* (the owner's R91; FE13): your units, role, clearance and codes decide what you see; cases on your units' datasets, with no sharing to set up; what you add is submitted data, verified by another analyst and merged by a data engineer (C3); dossiers and the case record; provenance. §1: you see the cases of your units. Version set at merge. |
| 1.99 | 2026-12-08 | §5.14: **Add to a board** and **Attach evidence…** from the graph's item menu and the Inspector, choosing one of your own boards or a new one; evidence is a file added on the board as submitted data (FC9; the owner's R94 (2)). Numbered at C3's merge. |
| 1.98 | 2026-12-08 | §5.14 and §5.15: a new kind of link is named on a board's link form, and **Same as…** submits two items as the same; the case's *Link types in this case* page and the graph's **Define a new link type** are gone (FC8 part 2; the owner's R94). Numbered at C3's merge. |
| 1.97 | 2026-12-08 | §5.14: what you draw on a board is submitted data, checked by another person; a board has no *Promote…* any more, and drawing needs the right to submit data (FC8; the owner's R94 and R127 Q3). Numbered at C3's merge. |
| 1.96 | 2026-12-07 | §9: the case's Reports tabs begin with **Reports**, the case's reports, then Figures, Trends, Published, Data feeds and Dashboards (FC12; relay 14:41, Q-F2). Version set at merge. |
| 1.95 | 2026-12-07 | §9.1: *Published* lists published reports beside the dossiers, newest first, as "Report · Version n"; a report opens read as it was published, its figures counted for you, and is withdrawn with a reason as a dossier is (ADR-152 Amendment 7 decision 5). |
| 1.94 | 2026-12-07 | Dossiers replace report packs (the owner's ruling R124; ADR-113 Amendment 6): §9's tabs are Figures, Trends, Published and Data feeds; §9.1 is *Published*, the case's published dossiers, read frozen and withdrawn with a reason; an alert trend is cited in a dossier; §11 exports no pack. |
| 1.93 | 2026-12-07 | §5.2: the working set's limit offers two choices, **Expand by one relationship instead** and **Run as a batch job**, and no **Save a smaller view…**; a batch job keeps what it finds with the job, for you alone, for a day, counted again as you are each time you look, and saves no view (the owner's ruling R146: no saved views of any kind in 0.7.5, a slice of a case kept in a dossier; ADR-151 Amendment 1). The graph's scripts-off sentence points to the case's map, the selection bar offers **Remove from the case**, and the case map is the case's own, with no saved view's map (FC1, C-0154). |
| 1.92 | 2026-12-07 | §6: the deployment's own model is IBM's Granite (the owner's R129): an answer's line reads "(granite4:micro)", with a GPU or without, unless your administrator chose another. |
| 1.91 | 2026-12-07 | §7's stopped reason for a watch whose owner is not held on Entra ID reads "Its owner is not held in Admin › People.", the section being called *People* (the conductor's ruling C-0832 of 7 December 2026, following the 6 December prototype's admin frame; ADR-148 Amendment 19). PDF made again. |
| 1.90 | 2026-12-07 | §9: the Figures count held rows for a data engineer who is the case's Editor or Author, not for every Editor; an Analyst sees none (ADR-112 Amendment 13; the owner's ruling R128; the conductor's C-0137a). |
| 1.89 | 2026-12-06 | §7.7: held rows are a data engineer's to see, release and reject, by the rights to read and decide them; an Analyst holds neither (ADR-112 Amendment 13; the owner's ruling R128). |
| 1.88 | 2026-12-06 | The guide says *the service* where it named the product, outside its title page and code (FC17 part 3; the owner's ruling R102: the service name is used for every name a person sees, guides included; the adviser's answer of 6 December 2026, option (ii)): a deployment names the service, and the guide is built before it is named. Internal names (the `ospreyflow` command, folders, packages, `OspreyFlow.Run`) stay. The sign-in page's words are quoted as they now are. Held by `tests/test_guides_name_no_product.py`. |
| 1.87 | 2026-12-06 | §5.2 and §5.6, the live graph as 0.7.5 group 4 lays it out (the owner's ruling R79; the agreed design): the case's views as tabs above it (**Graph**, **Map**, **Timeline**, **Board**), then one title row with the jumps, the rest under **More tools**; the Graph | Map switch replaced by the tabs (FE2, R100); the graph and its side column the window's height, the side column held in view; the legend, zoom and selection bar on the canvas, the legend with how many of each type; the selected item at the top of the Inspector, with its **Provenance**; the timeline open when the case has dated events; each fold under the graph saying what it holds. New captures of the graph and the Inspector. FE1 (R96, and the owner's ruling of 6 December): **Search this case** at the end of the row of links at the top, that row and the marking pinned as you scroll, and the case's name the main heading on its views. |
| 1.86 | 2026-12-05 | The domain packs' table: the demo case reading the crime pack is *Fenwick Moor throw-overs*, its new name. |
| 1.85 | 2026-12-05 | The graph page, the map and the trail, Rules and alerts, and Load data, as 0.7.5's pages build them (`2627cd48a`): a new §6a, *Load data: sources, pipelines and held rows*; §7 is *Rules and alerts*, with *All alert rules*, *Hotlists, and rules over several items*, *Held rows* and *Alerts from the typologies*. The switch between Graph and Map and Play on the map (R62, R68; `7411e812e`) in §5.2, §5.3 and §5.6. PDF made again. |
| 1.84 | 2026-12-03 | The table of places: the places are named for their tasks, as the one glossary has them on screen (0.7.5 slice H1, `b8ab0a2d0`): *Analyse networks*, *Load data* and *Rules and alerts* (were the Glass, the Ingest Studio and Rules and Monitoring). |
| 1.83 | 2026-12-01 | The release: the guide is for OspreyFlow v0.7.0. |
| 1.82 | 2026-11-21 | *Why OspreyFlow is built this way*: the licence line says the gate checks the build's package list against an allowlist on every change and does not yet reach every package inside the images, in place of saying every software dependency is under an open-source licence; model weights, map data, fonts and base images stay outside that check, with a register and a gate for them coming (DC1c, round 5). PDF made again. |
| 1.81 | 2026-11-21 | *Why OspreyFlow is built this way*: the privacy line says what you see is *meant to be* bounded by handling markings and case membership, and no longer states it as fact; it names the one gap that touches an analyst who can build reports, that the boards' editor shows the figures behind every board for every case and clearance (DC1c, the verifier's finding). PDF made again. |
| 1.80 | 2026-11-21 | *Why OspreyFlow is built this way*: the licence line says model weights, map data, fonts and base images are outside the check that holds it, with a register and a gate for them coming (DC1c, verifier's finding). PDF made again. |
| 1.79 | 2026-11-21 | *Why OspreyFlow is built this way*: the privacy line no longer says a count is always hidden; it says the aim and that known gaps on the read side remain (DC1c, verifier's finding). PDF made again. |
| 1.78 | 2026-11-20 | A passage, *Why OspreyFlow is built this way*, after the opening, fitted to an analyst: the five constraints and what each means for the person working in a case (DC1c). Held by `tests/test_intent_in_the_guides.py`. PDF made again. |
| 1.77 | 2026-11-16 | The header names v0.6.1, the patch to v0.6.0 (Ask & Chat a drawer by default, ADR-145 Amendment 20; search on Small and Lite fed by the Conduit, ADR-150 Amendment 4). Held by `tests/test_guides_release_header.py`. Version set at the cut. PDF made by the orchestrator at the cut. |
| 1.76 | 2026-11-16 | §6, Ask & Chat's drawer as reviewed (ADR-145 Amendment 20): Esc closes it as it closes other drawers; a marker or *Show all on graph* shows the graph with the drawer kept beside it; closing returns focus to what you opened it from. |
| 1.75 | 2026-11-16 | v0.6.1 (the owner, 16 Nov): Ask & Chat (§6) opens as a drawer beside the view again, with **Expand** to make it the page and **Show as a drawer** to turn it back, keeping your question, engine and place; Esc closes the drawer, as other drawers; a marker or *Show all on graph* keeps the drawer; each opening is the drawer, and the results' *Ask a question about '…' instead* opens the page; §3's rail row and §5.5's Ask line say so (ADR-145 Amendment 20). |
| 1.74 | 2026-11-16 | v0.6.0 (the owner, 16 Nov; built as v0.6.1's first item), the Glass's rows (ADR-145 Amendment 19, decisions 1 to 4): §3, the case line says what is on the graph, "Whole case" or "Saved view: ‹name›" with its tag, **Details ▾** and **Back to the whole case**, and stays one line on a narrow window; §5.13, no strip over the graph: *Details* holds the count of what could not be shown, that nothing changes the case, where the view came from with **← Back to the alert**, and a merged drawing's notes; focus to the saved view's name. Held by `tests/test_user_guide_navigation.py`, `tests/test_guide_navigation_words.py` and `tests/test_user_guide_saved_views.py`. §5.2, **Match strictness** is a control in the graph's toolbar, and **Hiding the toolbar**: **Hide toolbar** and **Show toolbar**, T with the graph selected, remembered for you in this browser; the Map has the buttons (ADR-145 Amendment 19, decisions 5 and 6). |
| 1.73 | 2026-11-16 | §9's **Reports**: in the boards' editor a builder sees the figures behind every board, for every case and clearance, so the right to manage dashboards is given only to people cleared for all of them (ADR-148 Amendment 21, the owner's ruling of 16 November). |
| 1.72 | 2026-11-15 | Ask & Chat (§6) opens as a page over the view, as the search results do, with **Back to** the view; the results page and the Ask page replace each other; the rail's row in §3 says so (ADR-145 Amendment 18, v0.6.0); *Show all on graph*'s words past the limit say *Save as a view* is under the answer in Ask & Chat, since the page has gone. Held by `tests/test_user_guide_ask_chat.py` and `tests/test_user_guide_ask_items.py`. Version set at merge. PDF made by the orchestrator at merge. |
| 1.71 | 2026-11-15 | §6, *An answer's items* (v0.6.0 item 5, the owner's closed list): **Show all on graph** puts an answer's items on the case's graph, selected, a saved view closed first, what it cannot show a count and past the limit nothing; **Save as a view** names the view from the question and saves it as a saved view of the case. Held by `tests/test_user_guide_ask_items.py`. Version set at merge. PDF made by the orchestrator at merge. |
| 1.70 | 2026-11-15 | §7.5: **What raises alerts** says why a hotlist or watch stopped, in the same words under *Stopped*; a stopped rule says nothing more (v0.6.0 #14, ADR-044 Amendment 1). Held by `tests/test_user_guide_alert_sources_stopped_why.py`. PDF made by the orchestrator at merge. |
| 1.69 | 2026-11-15 | The header names v0.6.0, the one release v0.5.2's work ships in (the owner's plan of 15 November); v0.5.2 is not published. Held by `tests/test_guides_release_header.py`. Version set at merge. PDF made by the orchestrator at merge. |
| 1.68 | 2026-11-15 | Ask & Chat (§6), "Earlier questions": each earlier question collapses to its line, the newest answer open, a closed line counting its proposals to decide (v0.6.0 item 3, the owner, 15 Nov). Version set at merge. PDF made by the orchestrator at merge. |
| 1.67 | 2026-11-15 | Ask & Chat (§6): a marker sits after its words and is named "Show on the graph:" and what it shows; the line under an answer with markers; the engine named in lower case after "Answered by" (the owner, 15 Nov; ADR-129 Amendment 6). Version set at merge. PDF made by the orchestrator at merge. |
| 1.66 | 2026-11-15 | The header names v0.5.2, the release this guide describes (step 5's sweep, §2, at the cut). Held by `tests/test_guides_release_header.py`. Version set at merge. PDF made by the orchestrator at merge. |
| 1.65 | 2026-11-14 | "View" means a saved view alone (ADR-145 Amendment 17, ADR-144 Amendment 6). §3: the case line's **Saved views (n)** (*Saved views* while unread), and "› Saved view: ‹name›" while one is open. §4 and §5: the Cases panel's saved views, **More** in place of More views with its name for a screen reader, the case line's parts in their order; §5.2, **Clear the graph**. §5.13, *Saved views*: the strip's **Back to the whole case** first and its words, the list's **The whole case** row and *Open now*, a view saved under the Glass's default name told apart by its first item and when it was saved, focus to the strip and back, the canvas's notice in a saved view, and the graph toolbar's Views menu gone. §5.12, the client's words gone (studio's V3): the composition is **Rarity plus adds**, its scale the raw-sum scale, the measure the **share of pair links**, and the influencers' "to be confirmed" note struck. Held by `tests/test_user_guide_navigation.py`, `tests/test_guide_navigation_words.py`, `tests/test_user_guide_saved_views.py` and `tests/test_guides_no_client_words.py`. Version set at merge. PDF made by the orchestrator at merge. |
| 1.64 | 2026-11-14 | §5.2: a batch result, and a view, up to the view's limit saved and opened with its links, and *Show links among all* on a large canvas, since the links among a set are found a thousand records at a time (ADR-124 Amendment 20). Held by `tests/test_user_guide_am20.py`. PDF made by the orchestrator at merge. |
| 1.63 | 2026-11-14 | A watch whose owner is not held in *People and roles* quotes the stopped reason's new words ("Its owner is not held in Admin › People and roles.", ADR-148 Amendment 19). Version set at merge. PDF made by the orchestrator at merge. |
| 1.62 | 2026-11-14 | §7.5: a watch stays active through two unreachable evaluations in a row, with a note saying so, and stops at the third (ADR-044 Amendment 2). |
| 1.61 | 2026-11-14 | Step 5's wording sweep. §5.2: records arrive shown as one where they match, worked out for you alone (ADR-124 Amendment 19); *Mark for suppression (hides nothing yet)* as built, a mark that hides nothing, kept for the session that made it, the suppression itself not built; the batch job's limits (the Editor level, the expand right, ten minutes). §5.5: the limited line's reason, a 50-character search refused in the Conduit's words, and each group counting its own records. Then the early part. §2: a refresh keeps you signed in and where you were, for the tab alone, forgotten at sign-out (ADR-050 Amendment 3). §3: under GOV.UK, the slim header and phase banner and the one-row context banner on every screen but Home and sign-in (ADR-132 Amendment 8). §5.5: the box's filters as it labels them (Ignore case, Match, Entity types, Only nodes on screen, Reset filters), its more line, its limited line (a *Starts with* search alone), one character with *Only nodes on screen*, and a *Starts with* search of at most 50 characters where there is an index. §6: Ask & Chat for Ask the case. Held by `tests/test_guides_v051_gaps.py`, `test_user_guide_search_results.py` and `test_guide_navigation_words.py`. PDF made by the orchestrator at merge. |
| 1.60 | 2026-11-14 | §5.2: an expansion past the working set's limit may be **run as a batch job** (ADR-151): run on the server as you, saved as a private view of the case, or refused with its figures past a view's own limit of 50,000 nodes and 250,000 links; its result opens as your private view when it is done, and the job carries on with the panel closed. Held by `tests/test_user_guide_batch_expansion.py`. PDF made by the orchestrator at merge. |
| 1.59 | 2026-11-14 | §5.5: the fallback's depth line as studio's fix words it, "Only the first 100 matches are listed, and the filters apply to those alone.", shown only where the search found more than 100: the fallback asks one past its depth, so exactly 100 matches is a whole list. Held by `tests/test_user_guide_search_results.py`. PDF made by the orchestrator at merge. |
| 1.58 | 2026-11-14 | §5.5: the fallback's paging as studio's fix built it: *Next page* offered only while a further page holds records, and where the search reached the fallback's 100, the last page's line adds, even with a dataset or a group chosen, "Only the first 100 matches are listed: narrow the search to see others." in the Conduit's words. Held by `tests/test_user_guide_search_results.py`. PDF made by the orchestrator at merge. |
| 1.57 | 2026-11-14 | §5.5: the search results page as v0.5.2's step 3e′ built it (ADR-145 Amendment 15 Part A, spec 02 §2.0c): Enter on the typed words opens it over the view, a suggestion moved to still chosen; the heading and the Conduit's count, a group's own once chosen; the groups, the datasets and dates, *Clear filters*; 20 a page; each result's *Show on graph* (the records it stands for, one that could not be read said) and, for a document, *Open* (the results set aside while it is read over the view); *Back to ‹view›*; the empty line; the Ask line; a search over 200 characters refused with its limit named, never cut, and the Conduit's other refusals in its words; the fallback's one line, its first 100 exact matches, counts always marked incomplete, datasets without counts and no dates. §12: Enter in the top bar's search box. Held by `tests/test_user_guide_search_results.py`. PDF made by the orchestrator at merge. |
| 1.56 | 2026-11-14 | §7.5: a *Stopped* hotlist or watch says why beside the word, each reason in the Conduit's words (ADR-044 Amendment 1). PDF made by the orchestrator at merge. |
| 1.55 | 2026-11-14 | §6, Ask & Chat: **Whole case** as v0.5.2's Part D(iii) built it (ADR-098 Amendment 9, ADR-129 Amendment 5, rules-b's wording): the case searched with the question's own words, as you, by names and words, not meaning; a question past 200 characters refused with what to do; a document on the canvas read whole, one elsewhere by its passage; each other record a source, `[S-n]`, selecting its records. Held by `tests/test_user_guide_ask_chat.py`. PDF made by the orchestrator at merge. |
| 1.54 | 2026-11-14 | The Glass's navigation as the owner decided it on 13 November (ADR-145 Amendment 15) and the selection's actions as Part C built them (ADR-078 Amendment 1). §3: the banner is the case line, "Case ‹name› ▾ · Views in this case · reads ‹dataset›", *All cases* opening the Cases panel, the cross-link *Open this case's data in the Ingest Studio ↗*; no mode lines. §4: the case switcher and the Cases panel in place of the rail's Cases drawer; *Roles, teams and Authors* from Admin and the Studio. §5's table: the rail Explore, Ask & Chat and History; the view switch Graph, Map, Drawing board and Reports, with Matrix, Figures, Ownership and Connection strength under More views; *Build a report*. §5.2: the selection bar's words and order, the menu's *Expand by link type*, the fold of types with no links, the selection's actions first, the menu key and Shift+F10. §5.12, §5.13, §5.14, §7.1, §8, §9 and §12 follow. Five screenshots marked for a new capture. Held by `tests/test_user_guide_navigation.py`. PDF made by the orchestrator at merge. |
| 1.53 | 2026-11-14 | §7.5 and §7.11: where people sign in with Entra ID, your watches, hotlists and rules run as you, and a scheduled rule's run acts as you, while you have signed in within the last 24 hours (administration guide §6a.7; ADR-148 Amendment 16). PDF made by the orchestrator at merge. |
| 1.52 | 2026-11-14 | §6, Ask & Chat, as v0.5.2's Part D built it (ADR-098 Amendment 7, rules-b's wording): **Read from** (*Selected items*, *Everything on the graph*, *Whole case* not available yet), the *About* and *Will read* lines and the engine before anything is sent, an answer from links and events when there is no document; *Ask the model about these…* on any selection saves a private view and asks there; asking needs Editor, no longer a document. Held by `tests/test_user_guide_ask_chat.py`. PDF made by the orchestrator at merge. |
| 1.51 | 2026-11-13 | §7.5 and §7.11: where people sign in with Entra ID (a shared platform), a load judges only its starter's rules, hotlists and watches, a watch's own runs do not happen, and a scheduled rule is refused (administration guide §6a.7; docs' v0.5.2 sweep, part one). PDF made by the orchestrator at merge. |
| 1.50 | 2026-11-13 | §3, §4, §5 and §5.13–5.14: the Glass's mode toggle is **Graph · Drawing board** (it was *Case · Boards*), with a line saying what each mode is (ADR-145 Amendment 13); **Views ▾** by the graph lists the case's saved views and opens one, the Cases drawer keeping its list (ADR-144 Amendment 3). PDF reprinted alone. |
| 1.49 | 2026-11-13 | §5 and §6: the rail as the owner ruled (ADR-145 Amendment 12): Cases, Explore, *Ask & Chat* (Questions renamed) and Dashboards on the rail; *⋯ More* is *⋯ Explore Details*, holding History, Ownership and Connection strength; Help (and **?**) opens the keys, with the user guide's link, over any view, and closes again. PDF reprinted alone. |
| 1.48 | 2026-11-13 | §3: Home's *What you can do, and what you answer for* is now *Your access and tasks*, across the page below the two columns (ADR-145 Amendment 11, the owner's ruling): *Waiting for you*, "Nothing is waiting for you.", *Your access to each case*, each line "Editor: Operation Ledger (synthetic demo)". |
| 1.47 | 2026-11-12 | §3: Home's guides. *Read the user guide (PDF)* under the Glass's card, the developer guide under the Ingest Studio's and the administration guide under Admin's, each with its place's card alone, opened in a new tab or saved, as the version this deployment was built with (ADR-145 Amendment 10). PDF made by the orchestrator at merge. |
| 1.46 | 2026-11-11 | The second look at 1.45. §7.10: lists are imported in the Ingest Studio by a data engineer, or anyone holding Load screening lists and Edit pipelines; who here sees a refresh's counts. Captions 23 and 26 say that their pictures still show the former Lists and Watches tabs, to be retaken |
| 1.45 | 2026-11-11 | The review of 1.44, against the code. §7.6: *Make live*, *Approve* and *Reject* need Deploy rules and Rules and Monitoring itself, so an Analyst, not a Data Engineer; *Deploy the sentence* needs Deploy rules and Keep watches. §7.1, §7.2, §7.4, §7.9 and §7.10: a rule kept just for its author is listed as a *Watched pattern*, and a template or pattern rule kept so raises medium alerts whatever its template's severity, stated as a known issue. §7.4: *Retire*, *Use* and *Deploy* need Deploy rules. §7.10: the screening lists are shown read-only under *What raises alerts*, and imported, mapped and refreshed in the Ingest Studio's *2 Sources*. Captions 23, 24 and 26 recaptioned |
| 1.44 | 2026-11-11 | Rules' L2.10 and L2.11 as built (ADR-146 Amendment 6). §7.1: the place's four tabs, the one queue's five kinds and its filters. §7.2: a rule's own severity; who sees an alert, *‹Team› only* among them. §7.3: What fired it, Open the board, the lead's Give to and Suppress until…. §7.4 and §7.5: what raises alerts, hotlists and watched patterns there, Save as a watch, Watch for this, drawn items' watches. §7.6: the rule editor: a dataset chosen once, the sentence, Preview, Save the draft, Test on the last 30 days, Make live (Deploy rules), the second person by the dataset's setting, Show as BPMN; no whole-deployment rule. §7.11 and §7.12 brought in line |
| 1.43 | 2026-11-10 | Describes v0.5.0. §7: the alerts journey, the rule editor included, built and no longer *coming*; the section is still to be rewritten for it. |
| 1.42 | 2026-11-10 | Rules' L2.10, case's L3.6 and L3.H1 as built, no longer *coming*. §4: a rule's alerts routed to one team, read by its members and the home case's Authors, given out or suppressed by its lead. §5.14: a drawn item's watch, the *Drawn items* alert when a load meets it, and the load result's count |
| 1.41 | 2026-11-10 | Admin's L2.7 as built. §3: Home's *What you can do, and what you answer for*, with *Why can I do this?*; *Needs you* in the top bar. |
| 1.40 | 2026-11-10 | Promotion as built (case lane's L3.4). §5.14: *Promote…*, its sheet and its checks, one load into the case's dataset, reviewed where the dataset asks; *Promotions from this board*; the board's Alerts panel and the canvas's alert badge. §7.1: the place's tabs as built, Connection strength in the Glass's rail. Still coming: Figures' Drawing panel (the Conduit does not count it yet). |
| 1.39 | 2026-11-09 | Brought up to the product as built (docs lane, D2a). §1: the four places. §3: Home, the place switcher and the context banner. §4: no branches; the new-case form; home cases, a dataset's Authors, teams; levels and roles in the words the Glass's help uses; views in the Cases drawer. §5: the rail, the view switch and More views; §5.2 *Save as a view*; §5.3 the basemap switch and *Find a place*; new §5.13 case views, §5.14 drawing boards, §5.15 your own link types. §9: the case's Figures tab, Dashboards on the rail, the Alert monitoring board, and the Reports Viewer's journey. §7 and the alerts it describes wait for the alerts journey (one queue, what raises alerts, watches, team routing, Raise an alert, the rule editor); its place is now Rules and Monitoring. Coming, and said so: promoting drawn items, *What you can do* on Home. |
| 1.38 | 2026-11-05 | Describes v0.4.12 (v0.4.11 was not released). No change to its content. |
| 1.37 | 2026-11-05 | Describes v0.4.11. No change to its content. |
| 1.36 | 2026-11-05 | The owner's rulings (build order step 33; ADR-112 Amendment 3): §2, when the sign-in page says your email already belongs to an OspreyFlow account, your administrator can join your organisation account to it, after which your organisation's sign-in takes you straight into that account. |
| 1.35 | 2026-11-04 | The owner's ruling (ADR-091 Amendment 1; build order step 30): §5.6, the Inspector shows no identifier meant for a machine — no node id, no link Type ID, and no internal reference such as a place's site reference; properties are named as you read them ("Prison number"); a link's end that is not on the canvas is named in words. Held rows name their source file by its file name. |
| 1.34 | 2026-11-04 | The owner's rulings (ADR-115 Amendment 5, ADR-050 Amendment 2, ADR-114 Amendment 33; build order step 28): §2, the organisation's sign-in button names the organisation's provider; what it means when the sign-in page says your email already belongs to an OspreyFlow account; staying signed in — a window renews its sign-in only while you are working in it, so one left alone asks you to sign in again when you come back, the page kept. |
| 1.33 | 2026-11-04 | Describes v0.4.10. No change to its content. |
| 1.32 | 2026-11-04 | Describes v0.4.9. No change to its content. |
| 1.31 | 2026-11-04 | The owner's ruling (ADR-132 Amendment 5): §4, under the GOV.UK theme the service's name is in the browser tab's title; the band under the GOV.UK header that named it is gone, giving the workspace its height back. |
| 1.30 | 2026-11-04 | Describes v0.4.8. No change to its content. |
| 1.29 | 2026-11-04 | Describes v0.4.7. No change to its content. |
| 1.28 | 2026-11-04 | §6: on a deployment whose own model has an NVIDIA GPU (ADR-135 Amendment 1), it answers much faster and is the larger qwen2.5:14b-instruct, as its "Answered by" line shows. |
| 1.27 | 2026-11-04 | Describes v0.4.6. No change to its content. |
| 1.26 | 2026-11-04 | Describes v0.4.5. No change to its content. |
| 1.25 | 2026-11-03 | Rehearsal fixes (build order step 18c). §5.2: **Show links among these** within a number of degrees says when the routes are already drawn; a node put back on the canvas brings back its links. §5.5: a search result chosen goes into the case before it is drawn, so a large draw you cancel leaves the node in the case. §5.4: **Cyclical** makes the timeline tall enough to read the grid; the grid draws correctly with cells chosen or the map open. §5.5: *Add many from a list* says how many different records were found ("37 found, naming 36 different records") and how many records are in the view after adding. §5.8: each route names its links, so two routes through the same people read apart. §5.6: a source file is named by its file name. A large expansion names relationships by their labels. §5.12: the strength legend is read again when you come back to the window. §9: the Figures' **Outcomes** has a column for every closing reason (True match, False positive, Duplicate, No further action, Referred) and one for closed with no outcome; an alert closed as Referred is no longer counted open. Ask the case names the person who asked at once. |
| 1.24 | 2026-11-03 | §2: staying signed in — a window renews its sign-in by itself, and when your session has ended it asks you to sign in again where you are, without losing the page. |
| 1.23 | 2026-11-03 | Rehearsal fixes (build order step 15). §5.12: the Matrix's Strength and Rarity fill in as each answer arrives, read *Working out…* meanwhile, and a refused rarity no longer blanks the strengths. §7.3: *Give to* offers people only, never a service account. §9.1: a pack says some items are *not shown* (you may not see something they rest on, or it has since been taken back, as a reverted load takes back its alerts), no longer "withheld from you"; a close reason that ends with a full stop is not given a second. |
| 1.22 | 2026-11-02 | Checked against the Glass end to end (build order step 10). §7.1: Monitoring's tabs include **Lists** and **Connection strength**, and say which levels see Held rows and Audit. §5.12: the legend marks the composition, not the rarity measure, as a case override (a case cannot choose the measure). §7.6: the *For* choices as the builder words them (*just me*). |
| 1.21 | 2026-11-02 | §5.12: shared-attribute rarity is now worked out by the client's own measure (one less a shared value's share of the pairs linked through values of its kind), with the earlier measure still to choose; the two compositions, standard and client parity, and the raw sum on the client's scale; an influencer triggered by a dataset; a case switched to client parity by its Author. §7.6: a strength figure on the client's scale. |
| 1.20 | 2026-11-02 | New §5.12, How connection strength is worked out: a link's strength from its own count and recency, the influencers that change it (direct links, and a boost from a record that evidences the link, such as an assault), shared-attribute rarity, the legend, the two new filters in Metrics, the Matrix's two sorts, the Inspector's explanation, who changes influencers, and why two analysts can see different rarity. §7.6: a rule on connection strength or rarity. |
| 1.19 | 2026-11-02 | §4: the demonstration cases each starter brings, and their domains; a public dataset's case. |
| 1.18 | 2026-11-01 | §7.5: a hotlist can hold an account number, matched on the account however its spaces are written. §7.4: a money-flow rule judges only movements between accounts its author may see. §7.10: the UK Sanctions List (FCDO) among the lists; the closed OFSI list says so. |
| 1.17 | 2026-11-01 | §7.3: closing an alert takes one of five closing reasons (True match, False positive, Duplicate, No further action, Referred) and words. §7.5 and the left rail: watches, and the alert inbox, are in Monitoring's Watches tab; the rail has no Watches entry. §7.10: UN and OpenSanctions are marked "licence not confirmed", and whoever manages lists sees only their own unit's counts. Ask to search answers on the engine you choose when the case's data may leave (the engine choice). The mark on the top bar is read aloud as "Osprey, go to Home". |
| 1.16 | 2026-11-01 | §7.11: a rule that runs on a schedule, every day or every week, and its runs. §7.12: a second person's approval — for a rule for the whole deployment, and for closing a high-severity alert; a rule's versions. §7.3 and §7.10 point to them, and a list may be refreshed on a schedule. |
| 1.15 | 2026-11-01 | §7.9: the four new AML templates (a high-risk jurisdiction, large cash, a dormant account reactivated, a sudden rise in velocity). §7.10: screening lists — the Lists tab, re-screening when a list changes, and a match confirmed by a person. |
| 1.14 | 2026-11-01 | §7.6–7.8: a rule written as a sentence, blank by blank from the ontology, and its drawn pattern; frequency and amount conditions; Preview on the last 90 days. |
| 1.13 | 2026-11-01 | §9.1–9.3: an alert in a report pack (open or closed, inferred or confirmed); alert trends in the Trends tab; the monitoring figures dashboards receive. |
| 1.12 | 2026-11-01 | §7 rewritten as Monitoring and alerts: the Monitoring place and its one queue for every kind of alert; severity, who may see an alert, giving it to a member, and closing it with a reason; the typologies as rule templates; whom a hotlist's alerts reach. §12: the canvas says the node the keyboard is on. |
| 1.11 | 2026-11-01 | §5.11: the Matrix, the graph as two tables a screen reader can walk, with its keys in §12. |
| 1.10 | 2026-11-01 | §6: an engine marked "under contract" or "no contract", and one the case's data may not reach shown not available, with the reason. |
| 1.9 | 2026-11-01 | §6: choosing the model engine in Ask the case and Ask to search, and what an answer's "Answered by" line means. |
| 1.8 | 2026-11-01 | The opening says what OspreyFlow is for: intelligence mapping, for crime analysis, anti-money-laundering, fraud detection, and event monitoring and alerting. |
| 1.7 | 2026-10-29 | Describes v0.4.1: the top bar wraps to a second line when its items do not fit, and the map keeps what it showed when the timeline opens. |
| 1.6 | 2026-10-28 | A source row is counted from 1 everywhere it is shown: the first row after the header is row 1. |
| 1.5 | 2026-10-27 | Add many from a list; Select what is lit and the weekday-by-hour cell brush on the timeline; the case brief; icons by value; a property condition on a pattern node; graph facts in an answer; Ask to search; a hotlist alert that explains itself; and sources withheld where a case does not read their data. |
| 1.4 | 2026-10-18 | §5.3: accounts where they are held, and payments as lines, on the map. |
| 1.3 | 2026-10-18 | §5.2: link types in the legend, left out of the view or brought back, and the custody links of a prison case. |
| 1.2 | 2026-10-15 | A cover page, contents, a list of figures, and this version history. |
| 1.1 | 2026-10-14 | Cases and their branches shown as one tree; a branch renamed or deleted where it is listed. |
| 1.0 | 2026-10-14 | First issue, with screenshots of the synthetic demonstration cases. |

<!-- document-control:end -->

---

## 1. What the service is

The service holds a case's people, organisations, accounts, phones, places, documents and events as
one graph, and gives you one place — the **Glass** — in which the network, the map, the
timeline, the Matrix and the case's figures are views of the same working set. Selecting something on
the graph selects it on the map; dimming a period on the timeline dims it everywhere.

The service has **four places**, each with one job. You see only the places your roles open:

| Place | Key | What it is for |
| --- | --- | --- |
| **Analyse networks** | `G` | Investigate a case: search, expand, map, read its figures and its boards. |
| **Load data** | `I` | Bring data in: sources, pipelines, the domain model and held rows (developer guide). |
| **Rules and alerts** | `R` | Work the alerts that rules and watches raise, and see what raises them (section 7). |
| **Admin** | `A` | Run the deployment: people, roles, teams, datasets, models, maps and operations (administration guide). |

Three things about the data run through everything below:

- **What you see is decided for you, and nothing hidden is hinted at.** Every record carries a
  classification and handling codes; you see what your clearance allows, in the cases of your units
  (section 1.1). A record you cannot see is not drawn, not counted in a figure, and cannot be found by its
  links. The status bar says how many items were hidden by handling — never which. The same holds
  for where a record came from: a record's sources are named only when every dataset the record
  belongs to is one this case reads (section 5.6).
- **A model's findings are suggestions.** Anything a model produces is *inferred*, drawn dashed, until
  a person confirms it. Nothing is promoted automatically.
- **Records are never merged.** Records that seem to be one person or organisation are linked with a
  score, and shown as one at the strictness the case is set to. Change the strictness and they come
  apart again; nothing was overwritten.

### 1.1 How cases and data work

You work on your units' datasets through cases. What you add stays in your case until another analyst
verifies it and a data engineer merges it into the dataset.

#### What you can see

- Your units. Every dataset belongs to one unit and a person belongs to one or more. You see only your
  units' datasets and the cases on them. Anything else is not there for you.
- Your role. It decides what you can do with them: an Analyst works cases, a Reports Viewer reads
  reports, a Data Engineer loads the data.
- Your clearance and codes. They decide, item by item, what you see. An item marked above your clearance,
  or carrying a handling code you do not hold, is left out and never hinted at.

#### Two people in one case

Two people in the same case can see different items. Each sees what their own clearance and codes allow.

#### Cases

- Start a case on one of your units' datasets. You become its Author: you name it and hand it over from
  Case settings.
- Every Analyst in the case's unit can work your case, and every Reports Viewer there can read its
  reports. There is no sharing to set up.
- A drawing always belongs to a case. Starting one asks which dataset it is about and makes a case for
  it.
- If work must stay with fewer people, ask an administrator. It can be narrowed with a handling code, or
  worked in its own unit.

#### Adding to the data

A case reads its dataset and never changes it. New items and links are drawn on the case's board, and
each is submitted data: the case's Submitted data tab shows where each one stands. Another analyst
verifies it and a data engineer merges it into the dataset; a rejected item comes back to you with the
reason.

Analyse can add the items a found path turns up to the case, which keeps them. You cannot make a new
dataset: ask a data engineer to load new data.

#### Dossiers and the case record

A dossier is your hypothesis. You gather items for and against it, with your comments, name the gaps, and
give a conclusion with a probability word. It is Working, Supported or Not supported, and every change is
kept as a version.

Dossiers stay in the case and never go to the dataset. The case's dossiers are its case record: a closed
dossier is read-only and stays in it.

When a load is undone, or a promotion taken back, an item in a dossier can go. The dossier stays for everyone who could
read it before, and where the item was it says "An item that was here has been withdrawn." It does not say which item.

The **Dossiers** page of a case ("‹case› · Case record") has what the case is for and how it is being
answered: **What this case is for** (with **Change**), a table of **Questions this case should answer**
(each with its **Status**, *Open* or *Answered*, and the **Dossiers that address it**, or *None yet*), and
**Dossiers (n)**, each with its hypothesis, what is **For** and **Against** it, its **Versions** and its
**Last change**, then **Start a dossier**. **Mark as answered** is a person's act alone, never a model's, and
names the dossier that answers the question. Under it, **Saved results (n)** are the results saved from the
Analyse panel on the graph, each with **Run it again**. Choose a result's title to open it: its page says
what was asked, what was found, who saved it and when, with the line "This is what was found on that day. The
case may have changed since.", then **Cite it in a dossier** (choose a dossier that is open, whether it is for
or against it, and a comment if you wish; it is there for those who may change dossiers) and **Run it again**,
which takes you to the graph, where a saved question is run. You see a saved result only if you may open the case
and investigate, and only if you may see everything it rests on: one that rests on an item above your clearance
is not in your list and its page says "That saved result is not in this case." A dossier's own page has the tabs **Dossier** and
**Versions (n)**: the evidence for and against with your comments (**Add an item**, **Cite a saved
result**, **Take out**, and **Change comment** beside each item or dossier), **Analysis cited**, **Gaps** (**Add a gap**), the **Conclusion** (**Your
judgement** and **Confidence**, then **Save the conclusion**) and **Close the dossier**, as **Supported** or
**Not supported**, which needs a conclusion and a confidence; **Reopen** and **Publish this version** follow.
**Change comment** opens "Your comment on ‹the item›" with what you wrote; **Save the comment** keeps it as a
new version of the dossier, and the old comment stays in **Versions**. It is for those who may change the
dossier today: a Viewer, a closed dossier and an earlier version show neither **Change comment** nor **Take out**.
An empty comment is not saved ("Enter a comment"); one past 2,000 characters is refused, and if the dossier was
closed, or the item taken out, since the page was drawn, the page says so in the words of the service.
Every change is a version: **Compare version n with now**, or **Restore version n as a new version**, which
brings it back as a new version, so nothing is lost.

#### Where a fact came from

Open an item's Provenance page from the graph. It shows where each fact came from, the steps taken in
this case, and your other cases that hold the item.
The same words are the service's own page **How this works** (*How cases and data work*), linked from **About**.

## 2. Signing in

![The welcome page: the marking at the top, the service's name, and Sign in](images/user/01-welcome.png)

Open your deployment's address. The welcome page never asks for your password: **Sign in** takes you
to the deployment's own sign-in page, at `id.` in front of the same address.

![The sign-in page in the deployment's own theme, with the marking strip above and the service's name: a sign-in name, a password with its show button, Continue, and "I can't sign in"](images/user/02-sign-in.png)

Your administrator invites you. With email set up, you get a link to choose a password; otherwise
they give you a **one-time code** in person, and you choose your password the first time you sign
in. If you forget it, ask your administrator to reset your sign-in. Where your organisation's own
sign-in is set up, the welcome page offers it first, by its name — for example **Continue with
Example Department account** — and goes straight to your organisation's sign-in page. If that page
comes back saying "This email address already belongs to an account", your administrator
has already made you an account with that address: sign in with it, or ask them to join your organisation account to it — from then on your organisation's
sign-in takes you straight into that account, with everything it holds.

**Staying signed in.** Each page you open counts as using the service, so a session that is in use does not end by itself until it has lasted its longest. A session ends after an hour of doing nothing, or eight hours after you signed in (a deployment may set the eight to as many as twelve hours, and then the idle time rises to match). When it has ended, the next page says **You've been signed out**: "You were signed out because you hadn't done anything for ‹a period›, or because ‹a period› had passed since you signed in. Anything you saved is kept.", with **Sign in again**, a link that signs you in and brings you back to the page you asked for. Nothing you had not saved on that page is kept.

**Refreshing the page** reads it again, as you, and stays signed in while the session lasts. **Sign out** ends it, so the next person to sign in there does not start where you were.

**Signing out**: the account button at the top right (your name and clearance) has **Sign out**.

## 3. Home

![Home: Search across your cases and the help, the places your roles open with what waits in each, and your recent cases](images/user/03-start.png)

After signing in you arrive at **Home**. A person who has not yet seen **Welcome** is sent there first. Home
says "Find anyone or anything in your cases" and, under it, **Search** "finds things by their words: a name, a
number, a place or a help topic." Then it shows:

- **a search box** ("A name, number, registration, place, case or help topic"), with **Search**. It searches every
  case you can open, and the help guides, and opens **Search results** on its **Everything you can open** tab
  (section 5.5). Only what you may open is ever found. If your account does not let you search records, the box
  says "Search your cases" and finds your cases by their names, and the help guides by their words. Beside the box,
  **Ask AI** (for someone who may ask the model) opens Ask on the help guides;
- **a card for each place your roles open**, with who it is for, its sentence, a live figure and a link
  on. An analyst sees **Analyse networks** and **Rules and alerts**. Analyse networks shows how many cases are open to you, with
  **Continue:** to the last case you opened. Rules and alerts shows how many alerts you have claimed ("N claimed by you") and how many are open in your team's queue, or, with none claimed, how many alerts are open in your cases' queues.
  With no place at all, Home says "Your account opens no place yet. Ask an administrator to give you a role.";
- **a link under each card's words**: **How cases and data work** (Analyse networks), **How data reaches a dataset** (Load
  data) and **How access works** (Admin), each to Help; **Rules and alerts** has **Read the user guide's chapter on alerts
  (PDF)**. The guides themselves open as PDFs from Help; the deployment checks your roles again before it sends one;
- **Needs you**, a card of its own after the places' that is there only when something is waiting for you: for
  example a promotion waiting past the days your administrator set (for one who may review it) and proposed link
  types to decide in a dataset you work on, with **See everything that needs you**; each opens where it is decided,
  when your rights reach it;
- **Recent:** a line of your newest cases, each a link, or "No cases to show yet." with **Start a case**.

Where a figure on a card could not be read, the card says "Its figures could not be read just now." A
fuller account of what you may do, right by right, is on **Help** (section 12 lists its keys).

**Moving between places.** The header lists the places you may use, and the mark at the top left brings you back
Home. Under the header, **Where you are** is a trail from the place to the page: "Analyse networks › ‹case name› ›
Timeline", each part but the last a link. On a case page, the **case bar** under it holds **Search this case**, **Ask AI about this
case** and **About this case**. The case's own pages are in its tabs (section 5). Under the GOV.UK theme the header, the
service's name and the trail are the GOV.UK design system's own parts. If you can open both Analyse networks and Load data,
a case's data is one step away: **Load data** keeps the dataset you were working on.

### Your account

**Your account** (in the header, beside **Sign out**) says who the service knows you as: your
**Name**, **Unit**, **Clearance**, **Handling codes** and your **Roles**, each role by the
Help page's label ("A custom role" for one an administrator made). An administrator sets all of these:
the page says "To change your unit, clearance, codes or roles, ask an administrator.", with **Who are the
administrators?** where the deployment names where to ask. Under **Signing in**, **How you sign in** says "With your
organisation's account", with **Manage** where the deployment has a sign-in service. **Your work** has **Your cases**
(with how many are open to you) and **Alerts you have claimed**, which opens the alert queue's own list.

## 4. Cases

Everything happens inside a **case**. Your level on a case decides what you may do there:

| Level | What it means |
| --- | --- |
| **Viewer** | Reads the case. Changes nothing in it. |
| **Editor** | Works the case: adds, links, confirms and works its alerts, as their role allows. |
| **Author** | Answers for the case: gives levels, and may remove it. A dataset's Authors are the Authors of the dataset's case. |

Whoever creates a case is its first Author. **A level never widens what you can see**: a record above
your clearance stays hidden in a case you author. A case you have no level on does not appear at all.
What you may do in a case is your level and your **roles** together:

| Role | What it is for |
| --- | --- |
| **Analyst** | Investigates cases, works alerts and keeps watches. Reads figures and boards. |
| **Data Engineer** | Builds and runs pipelines, merges the submitted data analysts have verified and decides held rows. |
| **Administrator** | Looks after people, roles, teams, datasets and the deployment. Does not investigate by being one. |
| **Reports Viewer** | Reads a case's figures and published dossiers, and sees the alerts on cases they can read. Never works an alert. |
| **Rule author** | Writes the rules that raise alerts, and works the alerts in the queue. |

Your administrator may also have given you a role of the deployment's own, or the **Super user**
preset (Analyst, Data Engineer and Rule author together, still never the second person on your own
work). *Roles, teams and Authors*, opened from Admin and from the Ingest Studio, says the same in full:
each place, role, right and level.

**Starting a case.** **New case**, on **Your cases**, asks for a **Case name** ("Left empty, the case is called ‹Untitled case›") and **Which dataset is this case about?**: one of your unit's datasets, each with its unit. A case reads one existing dataset and never makes one: new datasets come only through Load data, so where your unit has none yet the page says "Your unit has no dataset yet. A data engineer loads data in Load data; then you can start a case on it." You may tick the case's **Domain models** here too; with no box ticked the page says what you get. Under **Purpose (optional)** you may say **What is this case for?** (at most 2,000 characters) and add the **Questions this case should answer** (up to 20, one per box, with **Add another question**); both can be changed later in **Case settings**. **Create case** makes it. A third way is **Start a drawing**, beside **New case**: a drawing as a case of its own (section 5.14).

**One dataset, and its own case.** A case reads one **dataset**: search, paths, Explore and watches
all stay within it. A record can belong to more than one dataset; you may see it through the one the
case reads, but what it says of where it came from (its sources) is shown only when the case reads
all of them (section 5.6). Every dataset also has one case of its own, named for it, which holds the
dataset's own reports and its alerts that belong to no working case. A dataset's **Authors** are the
Authors of the dataset's case: they answer for the dataset. Owning is not acting: reviewing a promotion or
accepting a type also needs that right.

**Teams.** A team is a set of people with a lead, made by an administrator. A dataset's Authors may
be a team as well as people: its members answer for the dataset while they are in the team, and not
after. A rule's alerts can go to one team (**‹Team› only**, under the rule's *Alert goes to*): only its
members, and the Authors of the dataset's case, read them, and its lead, or their cover, gives
each to a member (**Give to**) or sets it aside with **Suppress until…**. *Coming:* a case level
given to a team.

**Your cases** says "Every case on ‹your unit›'s datasets. Every analyst in the unit can work them." It has **New case** and **Start a drawing**, and two tabs: **All you can open (n)** and **You're the Author (n)**. The table has the columns **Case**, **Reads dataset** and **Author** ("You" or "Another analyst"). A case's name opens its graph, and **About this case**, beside it, opens the case's own page. That page holds **Case details**, the case's **parts**, its **Brief** and its **History**. The parts are in four groups: **Read and analyse the network** (the graph, **Explore the case's data**, **Search this case**, **Ask a question**, **Query builder**, **Find connections**, **Find paths**, **The case's timeline**, **The case map**, **Site plans**, **Add items from a list**, **Connection strength**), **Record what you find** (**Sketches in this case**, **Dossiers**, **The case's assessment**, **The case's documents**, **The case's history**, **Case history**, and ownership for those who may trace it), **Rules, alerts and reports** and **The case's data** (**Submitted data**, **Load data for this case**). **About this case** needs the right to investigate; without it the page says which right and that an administrator gives it. **Case settings** has **Who can work this case**, which the Author manages, and **What this case is for**: the purpose and the questions the case should answer, which only the Author changes (**Change the purpose and questions**). A change to them is a step, "Edited the purpose or questions", in the case's history; it cannot be restored.

**The case brief.** The **Brief** on **About this case** holds what the case is for.

- **Priority information requirement** is one statement of the question that matters most.
- **Information requirements** are up to twenty, each of up to 2,000 characters, each marked **Open** or
  **Answered**. **Mark answered** and **Reopen** are done by a person; nothing else changes a status,
  and a model never does.
- **Attach…** links a requirement to what answers it: a **Trend**, a **Saved pattern**, an **Assessment**
  or a **Canvas view**, up to ten to a requirement. Choosing an attachment's name opens it where it
  lives: a canvas view opens as a case, a trend opens Figures on its Trends tab, and a pattern or
  assessment takes you to its panel. **Detach** removes the link only.
- Anyone who may read the case reads the brief. Only the case's **Author** edits it (**Edit the priority
  requirement**, **Add a requirement**, **Edit**, **Remove**). Ctrl/Cmd+Enter saves a box and Esc
  cancels it.
- An attachment you may not read is left out entirely: no title, no placeholder and no count. Two
  people with different access can therefore see different attachments under the same requirement.
- Editing the priority, a requirement's text or status, adding one or removing one puts a step,
  "Edited the brief", in **History**. That step cannot be restored, since a brief is not a canvas.
  Attaching and detaching are recorded, but do not appear in History.

**The demonstration cases a deployment starts with.** Your administrator may have installed
the service from a **starter** (a theme and a domain; administration guide §1a). Each starter brings
the demonstration cases of its domain, all synthetic, each set to its domain's packs (so its reports
and choices fit it). Every pack stays available to the cases you create.

| Starter | The demonstration cases it brings | The cases' domain |
| --- | --- | --- |
| `…-crime` | Fenwick Moor throw-overs; HMP fixture (synthetic demo) | NIEM |
| `…-aml` | Operation Ledger (synthetic demo), with its synthetic screening lists | FIBO |
| `…-fraud` | Fixture Corp (synthetic demo); PaySim only if your administrator downloads and adds it | FIBO |
| `…-cyber` | Cyber intrusion (synthetic demo): a STIX 2.1 threat case | STIX |
| `…-blank` | None, and no demonstration accounts | — |

The theme (`ospreyflow-…` or `govuk-…`) changes only the look: under the GOV.UK theme, the browser
tab's title names the service your administrator chose ("<service> – GOV.UK"), the same on every
case. There is no band under the GOV.UK header naming it. A dataset your administrator
added from outside, such as a VAST Challenge dataset, is a case of its own named after the dataset,
"(public dataset)".

## 5. The Glass

![A case with nothing drawn yet: Welcome back and Where to start, with the case's most connected items to add](images/user/04-case-where-to-start.png)

A case page has the same parts wherever you are in the case. Each page is a page of its own: choosing a view or a part opens it, and the address in the browser says where you are.

| Part | What it is |
| --- | --- |
| **Header** | The service's name, the places you may use (**Analyse networks**, **Load data**, **Rules and alerts**, and **Admin** for those who hold it), search, and your account with **Sign out** |
| **Where you are** and **case bar** | A trail from the place to the page, and under it **Search this case**, **Ask AI about this case** and **About this case**; the dataset the case reads is on **About this case** (section 3) |
| **Case tabs** | One row: the views (**Graph**, **Map**, **Timeline**, **Field intelligence** and **Submitted data**), then **Reports** and **Dossiers**, those your rights allow. The page you are on is named, not linked. **Case** opens a list of the case's own pages: **Where to start**, **History and restore**, **Assessment**, **Documents**, **Site plans**, **Add items from a list** and **Case settings** |
| **The page itself** | The graph, the map, the timeline, the case's sketches (**Field intelligence**), its submitted data, its reports or its dossiers |
| **The graph's toolbar** | On the graph: **Draw your graph**, **Layout**, **Strictness**, **Tools ▾** and **Analyse**, with the shared zoom and full-screen control, a **Key** and the **Analyse panel** beside the graph (it holds the **Inspector**) |
| **Timeline** | Under the graph, folded: open it to see the case's dated events |

### 5.1 Where to start

**Where to start** (under **Case ▾**, or the **Where to start** box on the graph's canvas) shows what
the case holds: counts of each type, the most connected entities, the busiest links and days, groups
and the entities that bridge them, what is new since the last loads, and starter questions. **Add…**
on any entity offers **Just this item**, **With its 25 busiest links**, **With its 50 busiest links** and **With all its links**. The busiest are
the strongest by the link's stored weight, and only links you may see count. On a graph with nothing on it, **Where to start** is a box on the canvas whose folds are **What this case holds**, **Add many from a list** (section 5.5) and **Most connected**; beside it, **Welcome back** says "The graph is empty. Search, or start from what this case holds.", with **Pick up where you left off** (a link to **History and restore**) and **Keys worth knowing** (`/` searches this case, Enter expands the item in focus, F fits the graph to the window, Esc clears the selection). **Dismiss** closes the box.

### 5.2 The graph

![The live graph: the toolbar, the canvas with its Key and zoom, the timeline strip and the count of items and links under it, and the Analyse panel with the Inspector beside it](images/user/05-canvas.png)

**The live graph** (`/cases/graph`, opened from the case) is headed "Live graph: ‹case›": "See the people,
things and links in this case, follow a link to what is next to it, and add what you find. Anyone's change
to the case appears here without reloading the page." The graph is the case's own, shared by everyone
working on it.

**The graph's controls.** One row sits above the canvas, in this order: **Draw your graph**, **Layout**, **Strictness**, **Tools ▾** and **Analyse**. A fold, **How to use the graph**, is under it. On the canvas, **Find on the graph** looks an item up by name, number or place without leaving the graph, **Where to start** opens the box of section 5.1, and **Key**, at the top right, folds the legend away.

- **Draw your graph** opens a sketch: draw people, places and links freely, then turn any of them into case data
  (section 5.14).
- **Layout** is a list of arrangements; for grouping it holds **Bubbles by type** and **Bubbles by community**. A
  bubble is a circle drawn round its items with its name and how many items it holds; the items inside keep their own links.
- **Strictness** is how closely records must match to be drawn as one (**Records shown as one**, below): **Strict**, **Balanced** or **Broad**.
- **Tools ▾** holds the display controls and the graph's own pages. The display controls are **Communities**, **Ranking**,
  **Grid**, **Labels** and **Icons**, and, with scripts on, **Show previous positions**, **Show links among the view**,
  **Export the chart** and **Clear the graph**. The pages are **Query builder**, **Find connections**, **Find paths**,
  **Neighbourhood risk of an item** (for those who may trace ownership) and **Connection strength**; each is offered only where
  your rights reach it. **Grid**, **Labels** and **Icons** are yours alone, kept in this browser and never sent.
- **Communities** colours the items by the groups they form, and the Key names each group with its colour and its item
  count. Each group's boundary is a dashed outline with a small chip: press the chip, or Enter or Space on it, to fold the group
  to one bubble and again to open it. The Key's **Collapse all** and **Expand all** do it for every group.
- **Ranking** sizes the items by their rank: the more connected an item, the larger it is drawn, and a short message says so.
- **Find on the graph** takes a name, number, registration or place, and shows the matching item on the graph. If nothing on
  the graph matches, it says so and points to **Search this case** at the top, which looks further.
- **The Key** is folded until you open it. It lists only the item types and link types that are on the graph, and has a tick box
  for each link type (**Show ‹type› links**): clear one and that type is hidden, and tick it to bring it back.
- **Analyse** opens the **Analyse panel** beside the graph (it also has **Narrow**, **Full width** and **Hide**). The panel holds the
  **Inspector** (section 5.6), then **Analyse**, with three tabs. **How are these connected?** has **From** and **To**, each a
  drop-down ("Choose an item") listing the items on the graph by name, **Up to** a number of steps, and **Find the connection**; Shift-click 2 to 25
  items on the graph and it fills From and To for you. **Query** opens the query builder, and **Metrics** ranks what is drawn
  (section 5.7). The panel opens on **How are these connected?**. Under it, "Or on a page of its own:" links to **Find connections by name** and
  **Find paths, more than one route**. With nothing on the graph it says "Nothing is on this case's graph yet, so there is nothing to analyse."
  Under a path it finds, **Submit a direct link…** asks which of your own sketches the link should go on, the **Kind of link**
  (the case's kinds, or **Same as**), its **Handling marking** and its **Grade**. The marking can be raised above the path's own
  strictest item or link, never lowered. It is submitted data, *Added*, with this analysis as its source and the path attached,
  and its two ends are placed on your sketch ("Submitted. It is in Submitted data as Added…"). Another analyst verifies it before a
  data engineer can merge it. You see it if you hold the rights to submit data and to work on sketches and are an Editor of the case, and
  the sketch must be one you made. If none of the handling markings you may use is one the sketch offers, it says "None of the handling markings you may use is one this sketch offers, so you can't submit a link from here. Nothing was submitted." and draws no form. If you have no sketch, it says "You have no sketch of your own in this case to put it on. Make one in Field intelligence, then come back." If the sketch is gone, an item of the path is no longer there or no longer yours to see, the
  links no longer join in order, the kind of link is not one this case has or cannot join those two kinds of item, the marking is
  below the path's or above what you or the case may hold, or the grade is not in this deployment's scheme, it says so and nothing
  is submitted.

**Zoom and full screen.** Every canvas in the service (the graph, the case map, the dataset map and the pipeline canvas in Load
data) has the same control in its corner: **Zoom out** (−), the percentage, **Zoom in** (+), **Fit to view** and **Full screen**. In
full screen the protective marking stays on screen, the side column is hidden and comes back over the canvas with **Show side
column**, and **Exit full screen (Esc)** leaves. Esc first clears a selection, and a second press leaves full screen. Without
scripts the full screen button is not offered, and the canvas is the drawing at its own size in a box that scrolls.

**The timeline under the graph** is folded to one line ("Timeline", the number of dated events and their dates, or "no dated events"), with a small chart of the events by date beside it; open it with its
summary line. It opens by itself when the address asks for dates, cells or a comparison. The count of labels and any short message are lines on the canvas itself.

**An empty graph.** While nothing is on the case's graph, the canvas shows the **Welcome back** and **Where to start** boxes (section 5.1). **Most connected** lists the case's five most connected items you can see, each as
"‹name› · ‹type› · n links", from the same ranking as Where to start, with **Add…** on each (**Just this item**, or with its busiest links) and
**See them all in Where to start**. Without scripts the canvas says "Nothing is on this case's graph yet. Choose Where to start, search this case, or Find connections to put items on it." and an Editor or Author of the case has **Put on graph** on each of the five, which adds that one item to the
case's graph, as **Add to the graph** on a search result does (section 5.5); the graph then
says "It has been put on the case's graph." or "It could not be put on the case's graph. Nothing has
changed, and there is nothing you need to do." A Viewer sees the five with no button. An item you may
not see is never among them.

**The page** uses the window's width.

**The case's views.** Every page of a case opens with the case's name and its views as tabs: **Graph**, this page,
**Map**, the case's graph as it stands now, on a map (section 5.3), **Timeline** (section 5.4), **Field intelligence**, the case's sketches
(section 5.14), and **Submitted data** (what this case has added through sketches, and where each item stands; it needs the right to
investigate), then **Reports**, **Dossiers** and **Case ▾**. A screen reader names them *Views of this case*. Each is offered only if your rights open it. Dates chosen on the graph's
timeline go with **Graph** and **Map**. All are plain links, so they work from the keyboard and without scripts.

**Search this case** ("Search this case or the help") is in the row under the header, beside **Ask AI about this case**; outside a case the same
place searches your cases. That row and the protective marking above it stay at the top of
the window as you scroll. **The case bar**, to its left, says where you are and has **About this case**; **Ask AI about this case** opens Ask
(section 6), with "Answers are suggested by AI. Check them against the case before you rely on them." in the panel beside the graph.

**The graph's pages** are reached from **Tools ▾** (section 5.2's list: **Query builder** (section 5.10), **Find connections** (section 5.8), **Find paths**, **Neighbourhood risk of an item**, **Connection strength** (section 5.12)) and from **Case ▾**: **Where to start** (section 5.1), **Add items from a list** (section 5.5) and **History and restore** (section 5.9). Each is a link that works without scripts. The live graph itself needs the right to investigate: without it, the case's graph is the
same "not found" page as a case you cannot see, with nothing drawn, and none of these pages is opened.

**The canvas** is as tall as the window allows under what is above it on a first view, and grows with a taller window. **The
legend**, **Key**, sits on the canvas: the item types on the graph, each with how many,
then the link types, each with its count. **Zoom out**, the percentage, **Zoom in**, **Fit to view** and **Full screen** sit at its lower left, and the selection bar
at its foot. The drawing keeps a margin inside the canvas's edges, so an item is not hidden under them.

**The graph needs scripts.** Without them the page says "The live graph needs scripts switched on." and
points to the case's map, which lists every item on the case's graph by name.

**Selecting.** Click an item; Ctrl-click, or Space from the keyboard, adds or removes one. The selection
bar then says how many are selected and offers, as your level allows: **Expand** (one item, an Editor),
**Show links** (two or more, an Editor), **Remove from the case** (an Editor; not for an item drawn on a
sketch; it never touches the dataset), **Clear**, and **Undo select what is lit** after a selection made from the
timeline. With exactly two selected, someone who may resolve records, at Editor, also has **Mark as not the
same**, asking "Why?" (required, kept with the change, up to 1,000 characters); it works for any two items you can
see. (To say two items are the same, draw a **Same as** on a sketch.) **Remove from the case** and **Clear the graph** take items off the case's graph for everyone in
the case ("Nothing is deleted from the data."), and **Show hidden links** brings back links you hid.
**The Selected item** box, at the top of the Inspector in the side column, names the item, its type and its group; an Editor who
may edit the graph sets or removes its **Picture** there, with its marking and legal basis.

**Expanding.** Press Enter on an item, or choose from its menu, to draw its links. Every expansion is
counted first. One that would add more than **500** nodes asks first ("Large expansion"): **Add all**,
**Expand by** one type with its count, or **Cancel**. One past the graph's own limit is refused ("This
expansion is too large", "Nothing has been added."), with **Expand by one relationship instead** and
**Run as a batch job**. A case keeps no saved views: a slice of a case is kept in a dossier. Expanding needs
the Editor level and the right to investigate; without either the page says so and adds nothing.

**A batch job** runs the same expansion on the server as you, reading only what you may see, and keeps
what it finds with the job, for you alone, for a day; nothing is added to the case's own graph and no view
is saved. Its page, **Batch expansion**, says where the job has got to, with **Check again**; when it is
done it says how many items and links it found that you may see, counted again as you are each time you
look, so anything you can no longer read is not counted. A result past the graph's own limit, more than
**50,000** nodes or **250,000** links, is refused with its figures and keeps nothing: narrow it by link
type, depth or dates. The links among the records are found a thousand records at a time, so a result up
to that limit is counted with its links. A batch job needs the Editor level on the case, as expanding does, and the right to
expand; without the level the page says "You cannot run a batch job in this case: it needs the Editor
level, as expanding the case's graph does. No job was started." One that would take longer than ten
minutes is stopped and keeps nothing. One batch job of yours runs in a case at a time, and its page says
so: "Closing this page does not stop the job. While it runs, asking for a batch expansion in this case
again follows it."

**An item's menu** opens on the selection with `\`, the menu key or Shift+F10; it has no mouse route yet.
It holds the selection's actions, an expand entry for each kind of link with its count (the kinds with no
links folded into one line, "‹n› types with no links"), **Find paths…**, **Set picture…**, **Why are
these shown as one?**, **Play on the map** on a person or a vehicle (not one drawn by hand), and, for an
Editor who may edit the graph, **Mark for suppression (hides nothing yet)**. **Play on the map** opens the graph's map with
that person or vehicle chosen for the trail (section 5.3). **Find paths…** asks for the other end and lights each route in turn ("Route 1 of 3: 2 links"),
with **Next route**, **Previous route** and **See the route as a table**.

**Mark for suppression (hides nothing yet)** proposes a record for suppression, in the open. It asks first
"Why should it be suppressed?", which is required and kept with the mark. A mark hides nothing and changes
no record: the item is still shown, cited and exported as before, to everyone who may see it. On a marked
item the menu offers **Remove suppression mark** in its place. A suppression that takes effect, once its evidence is
loaded through Load data, is not built yet.

**Link types.** A link's colour says its type where the type has one. The **Legend** lists the types in
view, with how many of each, with **Icons by value** (a type's icon chosen by one of its properties, such as a phone or a keypad
for an Endpoint, or a parcel over a wall for a throw-over incident). Enter on a legend entry leaves that
type out of the drawing, and Enter again brings it back; nothing is removed. A prison or custody case (the
Prison Intelligence Dataset demonstration case is one) carries the links a prison intelligence analyst works
with, such as **shared a cell with**, **co-defendant of**, **in conflict with**, **visited** and a person's
**role in** an incident, beside the phones, calls, accounts and payments any case can hold.

**Records shown as one.** Records the service thinks are one are drawn as one at the case's **match
strictness**. Records drawn into the graph, by a search, an expansion or a list, arrive already shown as one where they
match at the case's strictness. What is shown as one is worked out for you alone, from the records you may see: a record
hidden from you joins nothing. When someone else on the case changes the strictness, your graph shows it in full when
the case is loaded again; an expansion brings it only for the records it adds. Under the graph, **Match
strictness** says which it is; an Editor or Author changes it to **Strict**, **Balanced** (where a case
starts) or **Broad**. **Why are these shown as one?**, on such an item, explains it: the group's records, where each
came from and how sure, then the reasons in plain words.

**Why we think so.** On a same-as link (reach it with L, then press \\), **Why we think so** shows how sure the match
is against the case's strictness, each field compared side by side with how much it pushed the score up or down, and
what made the match (the matching engine, its rules and its weights). It never shows a value you could not already
see on the graph. Then:

- **Confirm, the same person** sends a **Same as** to **Submitted data**, on your own *Confirmed matches* sketch,
  for another analyst to verify. Nothing takes effect until then, the records always stay separate, and a watch on
  them is told only once the link is verified and merged.
- **Not the same** asks why, and is recorded with your reason. For a probable match, if a later run changes the
  score, the match is shown to you again; what you said is shown as **You said**.
- **Explain the cluster** lists the group's records, where each came from and how sure, with the reasons in plain
  words. If you may ask a model, a line marked **Suggested by AI** follows: check it against the records before you
  rely on it.

**Groups and ranking.** **Communities** groups closely linked items (**Collapse all**, **Expand all**, or
`G` on an item). **Ranking: measures such as betweenness**, under the graph, ranks what is drawn by a
measure you choose under **Rank by**, and can **Compare with** a second: Degree, Weighted degree,
Betweenness, Eigenvector, PageRank, Clustering coefficient and Clique Metric (these need the right to run
analysis), and Connection strength, Shared-attribute rarity and Mentions, with its **Strength legend**.

**The timeline strip**, under the graph, works with or without scripts. It is open when the case has dated
events and folded when it has none. Its fold says how many dated events the case has and over what dates. **Over time** has **Play**, **Pause**, a **Speed** of 0.5 to 8
times and **Back to the start**; **Choose dates** and **Show these dates on the graph**, which dims, never
removes, what falls outside them; **Show the whole case**; **Compare with another case**; **Select what is
shown** (section 5.4); and **The same figures as tables, on the timeline page**. **By day and hour** has
**Choose cells** (days, from hour, to hour) and **Show these cells on the graph**, **Weekends, all day** and
**Clear the cells**. With scripts on you can drag across the strip or the grid instead.

**When there is nothing to play**, the strip says why, of what is known, and offers no **Play**: "This case has
no dated events, so there is nothing to play." only when the case's own count, the one its fold says, is
none; otherwise it is the graph's: "Nothing is on the graph yet, so there is nothing to play.", or "Nothing
on the graph has a dated event, so there is nothing to play." ("… a dated event in these dates, …" with
dates chosen). If when the case's items were first seen could not be read, it says "When this case's items
were first seen could not be read just now, so there is nothing to play." Items with dated events put on
the graph later bring **Play**, without reading again.

**The Analyse panel** is the side column, the window's height, held in view as the page scrolls, and it scrolls on its own. It has **Narrow**, **Full width** and **Hide**. It holds the **Inspector** (section 5.6, with **Arrange** to move it), **Analyse** (section 5.2) and **Ranking** (opened from **Tools ▾**). Ask beside the graph
sits at the top of the Inspector.

**Under the graph**, two folds, shown under **Show 2 more sections: Matrix view, Match strictness (Balanced)**: **Matrix view: the graph's items and links, as two
tables** (section 5.11) and **Match strictness** with its setting ("Match strictness: Balanced"). Under them, **Back to this case** and **Back to Home**.

**Not on this page yet:** a lasso, a menu by right-click, and a way to select a link with the pointer (from
the keyboard, `L` steps through the focused item's links).

### 5.3 The map

![The map: the places on the case's graph now on the basemap, a site's plan, and the side column with Throw-overs, Places, Trail, Hotspots, Boundary, Layers and Keys](images/user/06-map.png)

**The graph now, on a map.** The **Map** tab (section 5.2) opens "‹case›: the graph now,
on a map": "The places among the items on this case's graph now, as you may see them, on the case's basemap. Nothing on
this page changes the graph." The **Graph** tab goes back. The map page shows the number of places, of links drawn and of events, and **Maps and sites** (top right, section below). Beside the map, a **Side column** (with **Narrow** and **Hide**) has seven tabs: **Throw-overs**, **Places**, **Trail**, **Hotspots**, **Boundary**, **Layers** and **Keys**. **Throw-overs** offers four numbered steps, each a button, and the map follows: **1. Where and when** (opens Hotspots), **2. Who was near** (Boundary), **3. Play one morning** (Trail) and **4. Who is behind it** (takes the people, numbers and vehicles found to the graph), with the throw-overs counted by place. What the last steps find is inferred from where and when people and vehicles were read: a lead, not a finding. The map has the same timeline strip as the graph (section 5.4). Under the map, **Show 4 more sections** opens **Items on the graph now**, **The links between places on the case's graph**, **Find a place** and **Gazetteers**. **Items on the graph now** lists every item on the
graph, with its **Type** and whether it is **On the map** ("Yes" or "No map position"). Someone without the right
**Investigate** sees the items listed and no places drawn, and is told which right draws them. The case map
is always the case's own. The case's
parts (**The case map**) open it. A place you may not see is not drawn, not listed and not counted.

**The map.** With scripts on, the map is drawn on the case's basemap, with **Zoom in**, **Zoom out**,
**Turn left**, **Turn right**, **North up, flat**, **3D** and **Fit to the places**. From the keyboard:
"the arrow keys move it, + and - zoom, Shift with left or right turns it, Shift with up or down tilts
it, and ] and [ step from one place to the next and back, saying each one's name. Every action also has
a button." A place with its own outline is drawn as that shape, raised in 3D by its height. Places close
together are drawn as one dark circle with their number: press it to zoom in and split them. Pointing at
a place shows its name, type, where it is and its events. If the basemap has not been built, the map
cannot be drawn just now, or the browser has no WebGL 2, the page says so, and the table below shows the
same places.

**The key, in words.** Beside the map, **Key** says what each mark means: one line for each type on the
map ("‹type›: a circle", or a square, a diamond, a triangle, a pin, a hexagon or a page), "A line: a
link between two places", "A filled outline: a place's own shape" and the dark circle with a number.
**Places are sized by their events**: the key says "Larger: more events". Where the events cannot be
counted it says instead that every place is drawn the same size. Under **Show on the map**, switches
turn **Places**, **Links between places**, **Places' own shapes**, **Buildings**, **Names** and **Heat:
where events are densest** on and off at once, without reloading; only the layers the map has are
offered.

**The places, as tables.** Under the map, **The places in this view** lists each place with a map
position, its **Name**, **Type** and **Where** ("51.5072 N, 0.1276 W"); choose a name to read its type,
where it is, its events and its links in the view. **The links between places in this view** lists each
link's ends, its type, and whether it is drawn on the map or "One end has no map position." Everything
the map shows is in these tables, so the page can be read without the picture, and without scripts.

**Draw a boundary.** Under **Draw a boundary**, type **The boundary's corners**, one a line, as latitude
then longitude ("51.43, -1.14"), 3 to 50 of them in order around the area, then **Draw boundary**. With
scripts on, **Draw on the map** lets you press the map for each corner instead (by keyboard, move the map
and press Space, or **Add a corner at the centre**; Enter finishes, Esc cancels). The page then says how
many places of the view are inside the boundary and names them, with **Show only these places**, **Show
every place**, **Remove the boundary** and **Change the boundary**.

**Hotspot cells** lists the places where the most events happened, busiest first, with each place's
events and its share of the view's events, as a chart and a table; choose one to show it alone with the
map centred on it, and **Show every cell** to go back. **Where events are densest** gives the heat layer
as a table, each area's centre and its count. Both need the right the page names.

**Find a place.** Type at least 2 letters of **Part of a place's name** (at most 100) and press
**Find**. It searches the gazetteers this case reads: "No outside service is asked." Each place found
has **Show on the map**, which centres the map on it; if more match than are listed, it says "More
places match: say more of the name." Under **Gazetteers**, someone who holds the right to run pipelines
adds a gazetteer to the case's dataset, or removes it.

**Maps and sites.** **Maps and sites**, a link on the case map, has two tabs. **Choose a map** offers **Streets**, **Plain**, **High contrast** and **A site plan** (where one is pinned); **Use this map** keeps your choice for you, in every case. **Sites** lists the case's site plans, each a place with its own plan, such as a prison, pinned to the map so items inside it sit in the right wing or yard. **Site plans**, among the case's own pages, opens the same list. **Add a site** takes four steps: **Name and marking**, **The plan** (a PDF, PNG or JPEG), **Pin it to the map** (by three matching points, unless the file already holds map coordinates) and **Check** of the fit. Adding one needs the right Edit graph and the Editor level on the case.

#### The trail

**The trail** plays where a person or vehicle was seen, in time order, from the sightings the case
holds. Under **Whom to play**, choose up to two of the people and vehicles on the map (the graph's, or the
view's); with neither, it says there is nobody to play. **Play on the map**, from an item on the graph (section 5.2),
arrives with that person or vehicle chosen: "‹name› is chosen, sent from the graph." Choosing anyone yourself takes its
place. Type **From (UTC)** and **To (UTC)** (for example, 8 March 2026 07:20),
or leave both empty for the day of the first sighting, and press **Show the trail**.

The page then gives each one's number of sightings in the slice and the table **Sightings, in time
order**: when, who, where they were seen (the case's place at that position, or "a camera") and the time
since the last. "Between two sightings the position is not known. The broken line joins sightings in time
order. It is not a route." The first person or vehicle is drawn in long dashes, the second in dots. Step
through with **◀ Previous sighting** and **Next sighting ▶**, or choose a time in the table. With scripts
on, **Play the trail** has **Play** and **Pause**, a **Time in the slice** slider, a **Speed** (5 minutes,
15 minutes or 1 hour a second) and **How long the trail stays** (30 minutes, 2 hours or the whole slice).
At most 5,000 sightings are sent at once for one person or vehicle; at that many the page says there may
be more, and to narrow the time slice.

**Seen at the same camera.** With two chosen, the page lists the times both were read at the same
camera within **Seen at the same camera within, in minutes** of each other (1 to 1440; 15 unless you
change it). "Inferred: “seen together” is worked out from the reads' times and places. Nobody has
confirmed it." The first 50 are listed, and the page says how many more there are. Too many reads to
compare at once shows nothing, and asks you to narrow the time slice or choose a smaller tolerance.

#### Who was read near an incident

Once a boundary is drawn, its result offers **Who was read inside this boundary near an incident**:
the people and vehicles read inside the boundary close in time to one of the case's incidents (a
throw-over, say), most incidents first. Choose the **Time either side of an incident, in minutes** (1 to
1440, 15 by default), whether to keep **Only those near more than one incident**, and, if you like, the
incidents' dates, then **Find who was near**. Each row says who, how many incidents they were near on how
many days, and where they were read. "Inferred: near in time and place. It is a reason to look, not
evidence of taking part." The first 50 are listed and the rest counted. Past what one search works
through, nothing is shown, not even part of the answer, and the page says what to narrow.

### 5.4 The timeline

**The case's timeline** is the case's **Timeline** view (`/cases/timeline?case=…`), a page of its own that
works without scripts and needs the right to investigate. Its tabs, *Show the timeline*, are **Over time**,
**By day and hour** and **List**; times are in UTC. Beside them it says how many events there are and over what dates. At the left, **Kinds of event** has a tick box for each kind with its count and **Show these kinds**; **Only events with** has a drop-down of items (**Any item**) and **Show these events**; **Dates** has **From** and **To** and **Show**, with **Type exact dates** folded under them. **Speed** (**Slow**, **Normal: a week a second** or **Fast**) and **Play** step through the events a week at a time; without scripts, **Show one week at a time** does the same with **Previous week** and **Next week**.

- **Over time** counts the case's events by the day ("Counted by the day."), or by the hour when they all
  fall on one day ("Counted by the hour."). When the case has events on more than 60 days it counts them in
  7-day periods, "Counted in 7-day periods, from ‹day›.", and in 30-day or 365-day periods past 400 of
  those; the total is the same either way. A bar is drawn for every period, and a table gives the same
  figures; periods with no events are not listed. Past 26 periods the table shows 26 a page, says
  "Showing periods 1 to 26 of ‹N›.", and has **Next page** and **Previous page** under *Pages of the
  periods*; every bar is still drawn on every page, and the dates, kinds and item you chose are kept from
  page to page.
- **By day and hour** is a grid of the case's events, each cell an hour of a day of the week.
- **List** lists the events, newest first, a page at a time.

**Show a window of dates** (**From** and **To**) narrows each view to those dates; **Show the whole case**
undoes it, and **Show these dates on the graph** takes the window to the graph. A case with no dated
events says "This case has no dated events."

![The timeline: the kinds of event to show on the left, and the case's events in a lane for each kind, counted in 7-day periods](images/user/14-timeline.png)

**The strip under the graph** (section 5.2) is the case's timeline beside the graph; the **Timeline** page above is the same figures on a page of their own. On the strip, **Over time** counts the case's events by the day. **Choose dates**, under **More**, takes the dates you type; with scripts on, drag across the chart to choose a span, and drag the handles of the strip under it, or press it, to zoom. Everything outside the dates is **dimmed, never removed**, on the graph and the map alike. **Show the whole case** removes the dates. **Play** shows the network as its events happen, at 0.5 to 8 times, with **Pause** and **Back to the start**.

**Select what is shown.** With dates chosen, **Select what is shown** replaces your selection with every node that has a link with at least one event in the dates, its two ends included. A link is *lit* when it has such an event; a node is lit when a lit link touches it. **Undated links are never lit**: a link with no event has no date to fall in the dates, and there is no setting to include them. The selection bar says so ("Lit in 5 Jan – 30 Apr 2026: undated links are not included") and offers **Undo select what is lit**, which gives back the selection you had; it is offered while the selection is still exactly the lit nodes. If nothing is lit, the selection is left alone and it says so. Dates are UTC. Without scripts, **Choose dates** is a form under **More**, and the button is shown once dates are chosen.

**Save as a trend.** On the timeline page, **Save as a trend** keeps the kinds shown, counted by week and split by kind, as a trend (it needs the right to run analysis). Under **Save as a trend** the page says what it will save, over how many weeks ("A trend counts back at most 104 weeks."; at most twelve kinds), and gives **The trend's title** (it starts as "Kinds of event by week") and **Save as a trend**. A trend keeps the length of time, not the dates, and counts every event of the kinds, not only those with a chosen item. Trends are read in Figures (section 9).

![By day and hour: the kinds of event on the left, and the weekday-against-hour grid, darker where there are more events, with the same figures as a table underneath](images/user/15-timeline-weekly.png)

**By day and hour** shows the same events as a grid of weekday against hour, for habits and routines. It always draws the case's whole range. Hours and days are UTC.

**Choosing cells.** Under **More**, **Choose days and hours** takes the days (Mon to Sun), a **From hour** and a **To hour** (0 to 23), or **Weekends, all day**; with scripts on, drag across the grid instead, which sets the hours too. The chosen cells stay outlined and the rest of the grid stays visible. **Show these cells on the graph** applies them, and **Clear the cells** removes them. Once cells are chosen, the map's timeline counts only the events that fall in them, the canvas dims what does not, and the status line counts what is dimmed as for dates. **Select what is shown** honours them as well: it lights only links with an event inside the cells (and inside the dates, when some are chosen).

**The map's timeline.** The map has the same strip, with **Play** and **Select what is shown** (section 5.3): what is lit is ringed on the map.

### 5.5 Search

![Search results in a case: In this case and Everything you can open, the filters, and each person found with why it matched, its source, its marking and whether it is on the graph](images/user/16-search.png)

**Search this case**, in the service row at the top of every case page (its box says "Search this case or the help") (and **Search** on a narrow window, which opens the page with the box), searches the records the case reads, by names, identifiers and titles, as you: press Enter or **Search**. On the graph, `/` moves to the box from anywhere that is not a field. Outside a case the same box searches your cases by name. A phone number or account reference is read the same way however you type it, so `07700 900640` finds the number held as `+447700900640`. A search is not a list of suggestions: it opens the **Search results** page.

**The results page.** The page **Search results** has two tabs, **In this case** and **Everything you can open**; its summary line says what was searched, in which case and datasets, and how many
records match as the Conduit counts them (the total of the types ticked), "(counts may be incomplete)"
when the Conduit cannot be sure. Each
type of record has its own heading and its own table, with a count: the results are sorted by type, then
by relevance, and a record that is in more than one group is counted in each. A table has **Name** (a link
that opens the item on the case's graph), **Why it matched** (the real property, such as "Site
reference", or "Family name, sounds like 'Smyth'", the sounds-like and spelt-like matches being for names
alone), **Source**, **Marking** (the classification only), **On the graph** (*Yes*, *No* or *Added in this
case*, for a record submitted in the case and not yet merged) and an action: **Show**, for a record that
is on the graph, or **Add to the graph**, for one that is not, offered from Editor on the case. A
**Documents** link opens the documents that mention the record. On a person, **Records of this person** opens the person page (below). Tick 2 to 25 results and **How are these connected?** ("Choose 2 to 25 results.") finds how they connect.

![Everything you can open: results for “Vance” in every case you can open, each with its kind, why it matched, its datasets and the cases it is in, with Show and Probable matches beside](images/user/27-search-everything.png)

**Everything you can open.** The second tab, and the search box on **Home**, search people, phones, vehicles, places and cases in every case you can open, not only the case you are in. The page says "Results for “…” in every case you can open." and lists each result with its kind, its name (a link: a person opens their page in the first case they are in, anything else opens on that case's graph) and one line saying why it matched and which datasets it is in, ending "· in" the cases it is in, each a link. Records that are probably the same person are shown as one, tagged "N records, probably the same person", with **See why**; a case whose name holds your words says your level on it and what it reads ("You are the Author · reads …"). Beside the results, **Show** ticks the kinds to list, **Cases** among them, and **Probable matches** chooses **Group at Balanced** (the default), **Group at Strict** or **Don't group**; press **Filter** to apply them. Results come 20 a page. On this page the search bar at the top searches everything again; a search it refuses, such as one with no words, is said above the results and beside the bar. Nothing from a case you cannot open is found, named or counted. With nothing found the page says "No people, phones, vehicles, places or cases match “…” in the cases you can open." Opened from a case, **In this case** goes back to that case's search. Home's box searches everything only if your role lets you search records; otherwise it searches your cases by name and the help guides. Outside a case, on other pages, the search box at the top searches your cases by name and the help.

The box beside the tables narrows the list (it updates as you choose where scripts run; otherwise press **Filter**): **Show**, a tick for each type with its count (none
ticked shows every type), and **Where from**: **Everything**, **The dataset only**, or **Added in this case only**.
**More filters** folds the dates (**From date** and **To date**) and the datasets away, open when one is set. Results come 20 a page,
with **Next page** and **Previous page** (the page says "Showing 1 to 20 of 51"). A record the result names that could not be read is said, as in
"1 of its 2 records could not be read.", never left out in silence. With nothing found the page says
"No results for ‘…’ in this case", with what to try. Where Ask AI is offered to you, a last line, "Ask a question about '…'
instead", opens its page with your words in the question box, sending nothing until you press **Ask**.

![The person page: the name, 1 record, Grouped at Balanced. Nothing is merged., what the records say and the records, with In your cases and Linked to beside](images/user/28-person.png)

**The person page.** A result that is a person opens **Person**: the name, how many records there are ("1 record", or "N records, probably the same person") and "Grouped at Balanced. Nothing is merged." (or Strict, or "Not grouped"). **What the records say** gives what they hold; **The records** is a table of **Record**, **From**, **How sure**, **Where** and **Actions** (**Show on the graph** where the record is on this case's graph, **See why** for a match). Beside it, **In your cases** lists the cases the person is in, each a link, and **Linked to** lists what the records are linked to. Only records in cases you can open are listed or counted. A record from another case has **Bring into this case**. It asks **Which of your sketches** the copy goes on and its grade, and says that this case's readers will see the copy, whether or not they can open the case it came from; the copy does not name that case. A copy goes on your sketch as *Added*, linked as the same as the record you started from, and another analyst verifies it; nothing is merged. It needs the rights to submit data and to investigate and the Editor level on this case. Without a sketch of your own, the page says so, with **Make a sketch**. A record already brought is tagged "Brought in, as Added".

A search can be at most 200 characters. A longer one is refused, saying the limit and how many
characters yours has, and is never cut short: shorten it and press Enter again. Other refusals come in
the Conduit's words, as when a date filter's end is before its start ("the date filter ends before it
starts") or a page is asked for past the deepest the search lists ("results are listed 1000 deep at
most; narrow the search to see further").

Where the search index cannot answer, the page says so in one line, such as "Search is limited to
exact identifiers: this deployment has no search index.", and looks no further than the first 100
exact matches. Its counts are of those, and always marked incomplete; the datasets are offered without
counts, and there are no dates to filter by. A date filter already set is not applied, and the line
then adds "The date filter is not applied." **Next page** is offered only while a further
page holds records, and where the search found more than 100, the last page's line adds "Only the
first 100 matches are listed, and the filters apply to those alone.", even when a dataset or a group
has narrowed the list.

**Add many from a list.** On an empty graph, **Where to start** has **Add many from a list**: paste prison numbers, National Insurance numbers, phone numbers or account references, one to a line, and choose **Add to the graph**. They are counted first on the page **Add items from a list**, which is also among the case's parts, and nothing is added until you say so. A name finds nothing there: to add a person by name, search the case. Adding needs Editor on the case and the right to investigate; without them, the page says so and nothing is added.

1. Paste identifiers into the box **Identifiers** ("At most 5,000 at once."). They may be prison numbers, National Insurance numbers, phone numbers or account references, one a line or separated by commas or spaces. A number written with spaces, such as `+44 7700 900640`, is one number. A name or a record id finds nothing here: to add a person by name, search the case.
2. Press **Count them**. It says, for example, "40 identifiers read. 37 found, naming 36 different records. 3 matched nothing you can see. 1 repeated." Nothing is on the graph yet. Changing the text clears the count, so a count is always of what you would add.
3. Press **Add ‹n› to the graph** to put those records on the graph. Tick **Also add the links among them and the rest of the graph** first to draw the links among the records added and those already there. For a very large view it adds the records without looking for links, as Expand does. **Start again with another list** empties the box; **Back to the live graph** returns to the graph.

What the figures mean. *Found* counts every identifier that resolved, repeats included. *Matched
nothing you can see* is one figure for an identifier that does not exist and one you may not see: the
words, the counts and the work done are the same either way, so a list cannot be used to test whether a
hidden person exists. *Repeated* counts identifiers that name what an earlier one did, so three
spellings of one number count three times as found, twice as repeated, and as one record; when the
records found are fewer than the identifiers found, the count says how many different records there are. If more records than the lookup reads
share a value, it says so, "could not be told apart", rather than guessing. A number is matched only to a
phone number and an account reference only to an account: a PIN holding the same digits is not a match.

The limit is **5,000** identifiers at once. More is refused, naming the figure, and nothing is added;
split the list. A list that would take the canvas past its limit adds nothing, and says how many it would have been against the limit.
The box is never shown an identifier back, only counts.

### 5.6 The Inspector

![The Inspector with a person chosen on the graph: the item's type, name and marking, its details, its nine links named, and Expand and Provenance, with the chosen item ringed on the graph and the bar of what you can do with it underneath](images/user/17-inspector.png)

The **Inspector** is the first panel in the live graph's side column (section 5.2). With nothing selected
it says "Select an item or a link on the graph to see it here."

**The selected item** shows its **Details** (its **Type**, its **Marking** and its properties), its
**Provenance** (its **Source** in the Matrix view's words: "Recorded", or "Inferred by a model, not yet confirmed" until a
person confirms it, or "Not yet matched"; **First seen**; **Last confirmed**, when it has been; and **Read from**, how many
source records, never which, or "Not shown: it comes from a dataset this case does not read"), **Its
links in the case's graph** (how many of each type, or "It has no links in the case's graph."), **Who
shares its contacts** and, for someone who may trace ownership, **Neighbourhood risk** ("Its score from
the case's alerts near it, on a page of its own."). Under **Who shares its contacts**, choose **Ask who
shares contacts by ‹type›** for one kind of link at a time: it lists who shares at least two of the item's
contacts, the ten who share most first, with **Show more** up to fifty. An Editor of the case, who may
investigate, also has **Add to the case** beside each person listed: it adds the person, the contacts they
share and the links between them, and says how many items and links were placed ("Case history records
it."). If they would not all fit, none is added, and the page says so. A person you add while the item is
selected then reads **In the case**; the mark is kept only until you select another item, and someone who was
already in the case before still shows **Add to the case** (adding them again places nothing and says so). A
Viewer sees the list without the button.

On an item a model found (its **Source** says "Inferred by a model, not yet confirmed"), an Editor who holds the
rights to confirm what a model found and to investigate has **Confirm this item**, beside **Expand** and **Provenance**. It
asks "Confirm that ‹name› is right?" first: you are saying you checked it against its source; it is then
drawn as a solid item, with your name and today's date, and any judgement that relied on it is flagged for a
second look. **Confirm it** does it; **Cancel**, or Escape, does not. If someone confirmed it first, or you may no
longer see it, the page says so and changes nothing. Both are reached by Tab and used by Enter; both need the
page's script.

**The selected link** shows its **Details** (**Type**, **From**, **To**, **Marking**, **Dates** and its
properties); its **History** of changes ("This link has not been changed." when there are none); its
events, emails or messages, fifty to a page with **Newer** and **Older**, and **Read** for an email; and
its **Notes**. An Editor who may edit the graph has **Change this link**, except on a drawn link or a
same-as link, and adds a note with **Add a note**; only a note's writer may change or remove it.

**What you read, not what a machine stores.** A property is named as you read it ("Prison number", not
`prison_number`). The Inspector shows no item id and no link type id. A link whose other end is not on the
graph names that end in words rather than by its id.

**Left out**, at the end of every selection, says what the Inspector does not show: "Left out
of this panel for now: a link's strength explained, judgements and an item's own picture." It shows
no **source file or row** (the file and row a record came from); where a hotlist match came from is on its alert (section 7.5). Without scripts, the page says
"This item's details and links are on the live graph.", and an item opened there has **Play on the map**; the map says
when it is not one of the graph's people or vehicles.

### 5.7 Metrics

![Metrics in the Analyse panel: the most connected items with their link counts, then the links that are the only way between two groups of items](images/user/20-metrics.png)

**Metrics** ranks what is drawn by degree, weighted degree, betweenness, eigenvector, PageRank,
clustering coefficient, the clique metric, connection strength or shared-attribute rarity (§5.12),
and can compare two. Choose a row to go to it. Its filters — relationship strength, a metric's
value — dim, never remove. A metric is shown as size, never as colour.

### 5.8 Find connections

![Find connections with routes found: two people chosen from the matches, and "Vance, Callum and Ellery, Marcus are 1 degree apart" with the route, Visited, and the choice to show routes at 2 degrees](images/user/18-find-connections.png)

Choose a **From** and a **To** — by search, or the node you have selected — and **Find connections**
says how many degrees apart they are and lists the routes at that distance, then widens one degree
at a time, up to eight. Each route names its people and its links ("Vance, Callum → Fairlop, Dominic →
Skellion, Rory, by passes items to, then associate of"): two routes through the same people by
different links are different routes. Any route can be drawn on the canvas, marking each node with its distance
from From. **Find paths**, under **Tools**, gives the shortest paths between two items.

### 5.9 History

![History of a case: each named step and when it was made, with Restore, or Cannot be restored](images/user/11-history.png)

**History and restore**, under **Case ▾**, opens "History of ‹case›": "Restoring a step sets the case's graph back to how it was then." A table lists the changes in the order the case records them, with **Step** (named, such as "Expanded 36 nodes from 1 seed", "Opened an alert" or "Started the graph from an item"), **When** (UTC) and **Restore**, which goes back to that step. An edit to the case's brief ("Edited the brief") or its purpose and questions ("Edited the purpose or questions") says "Cannot be restored" (section 4). **Case history**, a separate page among the case's parts, lists everything that happened in the case: its steps, dossiers and data.

### 5.10 The query builder

The **query builder** is a page of its own, **Query builder: ‹case›**, opened from **Tools ▾** on the live graph (**Query builder**) or from the **Query** tab of the Analyse panel (section 5.2). "Draw the pattern you are looking for, part by part. It
is counted before it runs, and nothing is added to the case's graph until you say so." The page works
without scripts. It has no measures and no cross-filter.

- **Add a part**: choose the **Type of the part**, then **Add the part**. A pattern holds at most 26 parts.
  Under **Find an item to pin**, find an item by its words and **Pin in the pattern** to fix a part to it.
- **Link two parts**: choose **From part**, the **Link** and **To part**, then **Link them**. Every part
  must be linked to the first, or pinned.
- **Count and run**: **Count the matches** says about how many items match ("About 12 items"); **Run the
  pattern** lists them (**Name**, **Type**, **Marking**); **Add these to the case's graph** puts them on
  the live graph, which needs the Editor level. Too many to show says so, and asks you to add a condition
  or pin a part; nothing is cut short.
- **Save this pattern**: give it a **Name for the pattern** and **Save the pattern** (an Editor); **Your
  saved patterns** lists each with its version, and **Load** brings one back.

**A condition on a part.** Under **Add a condition**, choose a property of a part, type a value and press
**Add the condition**: the part then matches only where the property equals the value ("‹type›, where
`niu_area` is “North Wing”").

- It is an equality. There is no "not", no range, no list of values and no "contains".
- A part carries at most three conditions; the value is at most 200 characters.
- Only text properties the case's data model marks as searchable are offered, and never a sensitive one.
  A pattern naming a sensitive or unsupported property is refused with the property named, before anything
  is counted.
- The condition counts and runs inside what you may see, like the rest of the pattern: a hidden item that
  would have matched leaves no trace in the count.

**Ask in words.** Under **Ask in words**, type **Your question** ("Ask about the case in a sentence, and the
model proposes a pattern for it. Nothing runs until you count or run it.") and press **Propose a pattern**.
"The model may take up to 15 minutes to answer. Keep this page open, and press Propose a pattern once." The
model is given only your question and the case's vocabulary, not your data, and it cannot run anything.
Its proposal is drawn as the pattern, with the model's explanation, a count made before anything runs, and
"Proposed by ‹engine›, from your question. Check it before you run it." **Restore the previous pattern**
puts back what you had. Where the question cannot be put as a pattern, the page says "Could not express the
question as a pattern.", with the reason. Asking needs the right to ask the model.

A drawn pattern becomes an alert rule over several items in Rules and alerts (section 7.5).

### 5.11 The Matrix

**Matrix view**, a fold under the live graph (section 5.2; **Matrix view: the graph as two tables** jumps
to it), shows the same graph as two tables: **Items** and **Links**. It is the way to work through the
graph with a screen reader, or whenever a list reads better than a picture. It is drawn from the live
graph, so it needs scripts.

- **Items** has a row for each item on the graph: its **Name**, **Type**, **Marking**, **Source** and how
  many **Links in view** it has. **Links** has a row for each link: the **Link**, **From**, **To**,
  **Marking** and **Source**. **Source** says where it came from in words: **Recorded**, **Inferred by a
  model, not yet confirmed** or **Not yet matched**.
- The tables hold only what the graph holds. What you are not cleared to see is not in them, and they give
  no count of it.
- Choose a column's heading to sort the whole table by it. Each table's caption says how it is sorted and
  which rows are shown ("Rows 101 to 200 of 12,481"); a long table is shown a hundred rows at a time.
  **Sort links by connection strength** and **Sort links by rarity** add that column to **Links**.
- Each row has **Show**, which puts the graph's focus on that item.

From the keyboard: "Each table is a grid: Tab reaches it once. The arrow keys move between cells; Home and
End go to the ends of a row, and with Ctrl to the first and last cell; Page Down and Page Up turn the page;
Enter selects a row on the graph too, and Space adds it to the selection or takes it out; Show puts the
graph's focus on that item."

### 5.12 How connection strength is worked out

How strong a link is drawn rests on three ideas. Each can be seen, filtered and explained on its own.

**1. The link's own evidence.** A link's stored weight comes from that link alone: how often it
occurred, against what is heavy for its type (forty calls, twelve weeks in one cell, six payments),
and how recently, halving every ninety days. A standing link (custody, family, co-defendants, group
membership) has a fixed weight. No other link moves it, so nothing you cannot see changes it.

**2. Influencers.** An influencer changes how strong a kind of link is drawn when you look at it:

| Part | What it says |
| --- | --- |
| **What triggers it** | A record that evidences the link: for example an Incident whose category is assault, disorder or find, at one end of the link or involving both people. Or **a dataset**: every link in that dataset (an assaults table, say), as the client's own code boosts a whole table. **Direct links** have no trigger. |
| **Link types it changes** | Named link types, such as *In conflict with* or *Role in*; or *a pair linked through a shared value* (two people who share a phone, say), which takes an added boost only. |
| **The change** | **Add** a boost (the usual), **multiply**, set a **floor** (at least this strong), or **exclude** (no stronger than its stored weight). |
| **How it changes the strength, and its label** | A size for the change; the **Label in the legend** is what is shown for it. |

The service ships two. **Direct link**: calls, money transfers, visits and cell shares are drawn
stronger than links that are only inferred or shared. **Evidenced by an assault, disorder or find**:
a role in such an incident, and a conflict, association or cell share between people in one, are drawn
stronger. Their sizes are calibrated so that a boost moves an ordinary link about as far as doubling
its count would. Boosts add up.

**An influencer applies only if you may see the record that evidences the link,** or, for a dataset,
only if your case reads that dataset. An assault report above your clearance never thickens a line
you can see, so it never tells you it exists; a dataset your case does not read is not named in your
legend at all. The stored
weight never changes: influencers are applied as the link is read, so a change takes effect at once.

**3. Shared-attribute rarity.** Two people who share something few others share are more interesting
than two who share what everyone does. A thing two people of one kind share (a cell, a phone number, a
visitor, a report, a group) is a **shared value**. By default rarity is worked out as the **share of pair links**: a value held by *k* people links *k × (k − 1) / 2* pairs, and its rarity is one less its share
of all the pairs linked through values of its kind. A phone two people share, among phones that link
few pairs, scores near 1; the prison everyone is held in scores near 0. Two people take the rarity of
the rarest value they share. Your installation may choose the earlier measure instead, **inverse
frequency**, which adds, for each thing two people share, the logarithm of how many people there are
over how many share it; the legend says which is in force. It is worked out per dataset unless you
choose across the case's datasets, and over what you may see only: if two analysts have different
access, they can see different rarity for the same pair, and both are right for what each may see.
Rarity is its own measure, never folded into the strength, except under rarity plus adds (below).

**Two compositions.** How the three ideas make a strength is the installation's choice, shown in the
legend:

| Composition | Strength is | Drawn on |
| --- | --- | --- |
| **Standard** (shipped) | the link's stored weight, from its own count and recency, with the influencers applied | 0 to 1 |
| **Rarity plus adds** | rarity plus the influencers' added boosts, with no count and no recency: a raw sum | 0 to 1, through a curve that keeps the sums' order; the Inspector also shows the **raw sum on the raw-sum scale** |

Under rarity plus adds, a stored link's rarity is that of the link itself among the links of its type you
can see in its dataset (one less one over how many there are), and a pair linked through a shared
value takes that value's rarity. Only added boosts count in the sum: a multiplier, floor or exclusion
is left out, and the legend says so. Because rarity is worked out over what you may see, so is a strength under rarity plus adds. An installation chooses its composition in the same way as its influencers (a
proposal and a second person's approval); a case's Author may switch one case to rarity plus adds, to
compare the two on the same case, and back.

**Where you see it.** **Connection strength**, among the case's parts, is a page of its own. It says how strength is worked out in this case ("Strength is worked out as the drawn strength, from 0 to 1, as ‹the installation› chooses", or as the raw sum of rarity and boosts) and how rarity is measured, and its table, **Influencers in force**, lists each with its **Influencer**, **From** (shipped, installation-wide or this case's own), **Changes**, **How** and **When**; any switched off in this case are listed under **Switched off in this case**. On the graph, **Sort links by connection strength**, under the Matrix view (section 5.11), orders the links by strength, and the graph's **Ranking** ranks and compares by *Connection strength* and *Shared-attribute rarity* (section 5.2). A link's strength is not explained link by link on these pages.

**Who changes influencers.** An installation-wide set is proposed on **This installation's influencers** by someone holding the right to manage influencers, and takes effect only when **another**
person with that right approves it; the proposer can withdraw it but never approve it, and every
version is kept; a version may also choose the composition and the rarity measure. A case's **Author**
may add influencers for that case, switch off installation-wide ones in it, or choose its composition
under **How strength is worked out in this case** (**Add an influencer to this case**, **Switch off in this case**, then **Why, in words** and **Change**); that needs no second person, because it changes only
that case. Only an Author of the case can. Both are recorded in the audit.

**Rules on strength.** A rule written as a sentence (§7.6) may say "and the connection strength
between it and … reaches X", or "… the shared-attribute rarity between it and another … reaches X". A
strength figure is on the drawn scale (0 to 1) or **on the raw-sum scale** (the raw sum, which only rarity plus adds has: under the standard composition such a rule raises nothing). It is previewed like
any other, and judged as its author, on what its author may see: it never raises an alert on evidence
its author could not read.

### 5.13 Saved views

A case keeps no saved views of its own: the graph has no **Save as a view** and no list of saved views. What you want to keep of a case, a slice of its graph with your reasons, goes in a dossier (section 9), and what you want to keep drawn goes on a sketch (section 5.14). A view that was saved before still opens, read-only, on a page of its own that says "A saved view of this case, as the people who may see it saw it when it was saved. Nothing on this page changes it." It shows the items and links as a graph, with their tables, and nothing in it changes the case.

### 5.14 Drawing boards

A **drawing board** is a **sketch**: where you write down what you know that the data does not yet say. You
declare a person, an account or a place, and draw the links between them. What you draw goes into
the case's own **analyst layer**: it is read with the case's dataset but never written into it, and
no other case can see it or infer it. The analysis canvas never draws.

**Opening a sketch.** The case's **Field intelligence** tab opens **Sketches in this case**: "The sketches of this case you may see: your own, and those shared with the case. Nothing is drawn on this page." The table has **Sketch**, **Who can see it** (*Visible only to you* or *Visible to everyone in the case*), **Drawn items** and **Made**. **New sketch** asks for a **Sketch name** (1 to 200 characters), then **Make the sketch**. A new sketch is yours alone until you **Share with the case** ("Everyone on the case can then see this sketch, and what is on it at their own level. Sharing cannot be undone."); on a sketch someone else drew you read it. **Delete this sketch** asks first ("What was drawn on it stays in the case.") and **Delete sketch** confirms. An open sketch shows, at the left, **Add to this sketch** (**Find an item already in this case**, with **Search**) and **Suggested from documents** (what a read of the case's documents found, each with **Place on the sketch**; "None waiting." when there is nothing), the sketch itself under its name with **Add an item**, **Draw a link**, **Same as…** and **Arrange**, and at the right **Your sketch**, which says where a chosen item stands and counts what is *added*, *verified*, *rejected* and *merged* on it, with **Open Submitted data**. A key, **What the outlines mean**, says what each outline is: *In the dataset (or merged into it)*, *Added on a sketch, not yet verified*, *Verified by another analyst*, *Rejected, with a reason*. The same items and links are always in the tables under the picture, **The sketch in tables**, and under **About this sketch** (**Who can see it**, **Made**).

**A drawing as a case of its own.** **Start a drawing**, beside **New case** on **Your cases**, asks **What are you drawing?** and **Which dataset is this about?** (one of your unit's datasets; a drawing always belongs to a case, so it needs one), then **Start drawing**. It makes a case called "Drawing: ‹what you drew›", with you as Author, and its sketch.

**Zooming the sketch.** The sketch's picture has one control, shared with the report canvas (section 9),
above it: **Zoom out**, the percentage, **Zoom in**, **Fit to view** and **Full screen**. The steps are 25, 50,
75, 100, 125, 150, 200, 300 and 400 per cent; **Fit to view** returns to 100. The picture scrolls inside its
region when it is wider than the page. In **Full screen** the sketch fills the window and the marking stays
on screen; the page's side column is hidden, and **Exit full screen (Esc)** is the control's last button.
**Esc** first clears a selection and then leaves full screen. Everything is a button, reached by Tab and
pressed with Enter or Space, and where scripts are off the control is not drawn and the picture is shown
whole at its own size.

**Drawing.** **Add an item** (or a double-click on the sketch with scripts on) asks you to choose what kind of item it is (the kinds are the case's model's). If you hold the right to propose types, type one that is not on the list under **Another type**: a type on the list, typed in any letter case, is that type; any other is a new type, and the page says it is shown in this case alone until another analyst has checked it and a data engineer has added it. A new type asks **What kind of thing is it?** (Person, Object, Location, Event or Organisation) and **Why is a new type needed?**, each required. Without that right, only the listed types can be chosen, and the page says to ask a Data Engineer. Then it asks what you call it, its handling marking, its grade (source, intelligence and handling) and where it comes from in a **Source note**. Without a note it says "Give a source note: where this comes from." **Add to sketch** places it, "‹name› added to the sketch, with a watch for it." Dragging an item moves it. To draw a link, use **Draw a link** (or drag from the ● on an item): choose the **Type of link**, **From**, **To** and **What the link says**, then **Draw the link**. A link may join a drawn item to a loaded one; the loaded item is untouched. When no type fits, leave the type unchosen, type a name under **Or a new kind of link** and say **Why no kind of link fits** (section 5.15). **Arrange** lays the sketch out as **Tidy**, **Organic**, **Hierarchy** (taking the item you chose as the top), **Cluster by type** or **Circle**; **Undo** undoes the last Arrange or the last Add, one step.

- **The marking ceiling.** A sketch says the highest marking it may hold. An item, an edit or a
  picture marked above it is refused, in words.
- **Your own items only.** You edit the items you drew, with **Change**, and **Withdraw** them instead of deleting: "Links and pictures drawn to it are withdrawn with it. Nothing is deleted." Withdrawing ends its watch, and the record of it is kept.
- **An item in use is locked.** An item that a judgement or a dossier uses can't be withdrawn, and nor can one whose
  drawn link or picture is used. The sketch says "This item can't be withdrawn. A judgement or a dossier uses it." The
  sentence is the same for everyone: it does not say which judgement or dossier, and you are told even if you cannot read
  it. A judgement can't be removed, so an item it uses stays locked.
- **Pictures.** **Picture**, beside one of your own items, offers **Upload a picture** (**The picture's file**: a PNG, JPEG, WebP or GIF) or **Or choose one of this sketch's pictures** already on it, **Use this picture**. A reader not cleared for the picture sees none.
- **Suggested matches in the case's data.** Where a drawn item may be the same as something loaded, the sketch lists the pair as a suggestion, not a match: **Yes, they are the same** keeps a link in this case, nothing is merged, and **Yes, keep them apart** says the opposite. Neither changes the loaded item.
- **Same as….** With two items or more on the sketch, **Same as…** asks for a **First item** and a **Second item**, then **Submit as the same**: "Submitted as the same, for another person to check." Each stays as it is; nothing is merged.
- **Show what is linked to it.** In **Your sketch**, choose an item and **Show what is linked to it**: the items one
  link away, as you may see them, are placed on the sketch, and "3 linked items placed on this sketch." says how many. Nothing is
  added to the dataset. One press places at most 50: if more are linked, nothing is placed and it says how many ("212 items are
  linked to it, more than the 50 one expand places. Search the case and place the ones you want instead."), and **Add to this
  sketch** is the way to place the ones you want. If nothing more is linked (or what is linked is on the sketch already) it says so;
  if the item is no longer on the sketch, or you may not see it, it says so; and if you lack the right to submit data or to
  investigate, or the Editor level on the case, it says which. With scripts on, the panel says **Choose an item** until you
  choose one on the picture, and the control then shows for it; with scripts off it is always shown, with its own choice of item.
  Undo does not take the items placed off: the banner's **Take these 3 off again** does, while the sketch is as that press left it
  (once an item or a link is placed, drawn, withdrawn or taken off, the offer goes, and each item is taken off on its own instead).
- **Take off this sketch.** An item from the dataset on your sketch comes off it again with **Take off this sketch**: in the
  sketch's panel when the item is chosen, and in its row of **Loaded items on this sketch**. It comes off this sketch only; the
  dataset, the case and your other sketches keep it, and you can place it again. If you drew links to it on this sketch, the sketch
  first says how many go with it ("1 link you drew to it on this sketch will be withdrawn with it.") and asks once; a withdrawn link
  is kept, not deleted. Items you drew keep **Withdraw** instead. If the item is no longer on the sketch, or a link to it has been
  promoted or verified, it says so and nothing is taken off. If a link you drew to it is used by a judgement or a dossier, it is
  locked, and the sketch says "A link drawn to it on this sketch can't be withdrawn: a judgement or a dossier uses it. Nothing was
  taken off." **One case is wrong in 0.7.7:** if a judgement or a dossier starts to use one of those links at the same moment as
  you take the item off, some of its links may already have been withdrawn, and the item stays on the sketch, but the sketch still
  says "Nothing was taken off". Look at the sketch again to see which links are left. A fix is planned for 0.7.8.
- **Who may draw.** You need the rights to submit data and to investigate, and the Editor level on the case.

**What you draw is submitted data.** Each item you draw on a sketch is submitted data: another person checks it, and it is merged into the dataset from Load data. A sketch has no **Promote…**. **Promotions from this sketch** still lists a promotion sent before submitted data began, as *Waiting for review*, *Committed*, *Rejected* or *Reverted*, and one waiting is still reviewed by one of the dataset's Authors who may review promotions, never by you.

**From the graph: Add to a board and Attach evidence.** (The graph's menus say *board* for a sketch.) On the case's graph, an item's menu (open it with \\ on the
selected item) and an item open in the Inspector offer **Add to a board** and **Attach evidence…**; a link offers **Add to
a board**, which places both of its items. Each asks **Which board**: your own boards, the one you opened last first, or
**A new board** with its name. **Add to the board** places the item as it is in the data ("‹name› added to the board.");
nothing about it changes. **Attach evidence…** opens the chosen board's form: the **File** (a picture, a video or a text
file), **What it shows**, its marking and its grade, then **Attach**. The file is added on that board as Evidence of the
item, with the item placed beside it, and both are submitted data, *Added* with your name ("Evidence attached to ‹name›.
It's in Submitted data as Added."). Evidence is attached to items, not links, for now. You need the right to submit data.

**When new data meets a drawn item.** What you draw is watched in the case's dataset, with nothing to
set. When a load writes something that looks like a drawn item (the same identifier, or a like name
of the same type), a **Drawn items** alert, "A load met a drawn item", reaches Rules and alerts ›
Alerts, with **Open the board**, and the Ingest Studio's load result says how many it raised for you.
The watch holds while you keep a level on the case. *Coming:* a list of your drawn items' watches,
and a drawn link meeting new data.

### 5.15 Your own link types

When no type fits a link you draw on a drawing board (section 5.14), name a new one on the link form:
**Or a new kind of link**, with **Why no kind of link fits**, then **Draw the link**. The new kind is
submitted for another person to check and used on this case at once, marked proposed, while a data
engineer of the dataset decides it in the Ingest Studio's **1 Model** (added to the draft domain
model, or declined); the person who proposed it never decides it. The case has no page of its own for
link types.

## 6. Ask & Chat: questions to the model

![Ask AI about this case: what the answer comes from, and your conversations in this case (taken while no model was ready)](images/user/12-questions.png)

**Ask & Chat** is a page of the case, **Ask AI about this case**: the case bar's **Ask AI about this case** opens it, and the case's parts list offers **Ask a question**. It says "Ask a question in your own words. The answer comes from what you can see in this case, with its sources. You can also ask how to use ‹the service›: then it reads only the help guides." Home's **Ask AI** (section 3) opens the same kind of question over the help guides alone. Asking needs Editor. When it reads the whole case, a question of more than 200 characters is refused, with what to do instead: shorten it.

**Starting.** A question has a box, **Your question** (at most 2,000 characters), and two choices beside it. One is the model (see **Which model answers**, below); the other is **what it reads**: **Everything on the graph** ("Every item, link and document on your graph."), **The whole case** ("Finds things by their names and words, then reads what it finds.") or the service's help ("The help guides ... No case data is read."). Where you began from items chosen on the graph, "Asking about the ‹n› items you chose on the graph, and the links around them." is offered with **Ask about the whole graph instead**. **Ask** sends the question and waits: the model may take up to 15 minutes, so keep the page open and press **Ask** once; the page says "A local model can take a few minutes: you can leave and the answer will be here." and "Questions and answers are recorded and may be reviewed." It answers from the documents and **graph facts** only, citing each: each sentence of an answer carries its source numbers, each a link to its row in **Sources**, and a sentence with no source is marked "No source". A search over the whole case uses your question's own words, as you, so it finds things by their names and words, not by what they mean. With no document to read it answers from the links and events, and says so. Asking needs Editor. While no model is ready, the page says "No AI model is ready to answer questions yet. A model is offered once it has finished downloading and answers. Try again in a few minutes." in place of the box.

Every answer carries **Suggested by AI**, with the AI mark, and the line "Check it against the case before you rely on it." Under it, a quiet line says which model answered, whether the question "Stayed on this service" or "Left this service", and how long it took. Under the answer, **Revise** lets you change what was read and ask again (it keeps both versions, as tabs), **Cite in a dossier** and **Suggest to the sketch** use the answer elsewhere, and **Wrong?** marks it (below). **How this was answered** shows the steps it took and a checklist of the seventeen safeguards, each *met*, *flagged* or not applicable for this answer, with **How Ask AI is kept safe** explaining them.

**The conversation.** **Your conversations** lists your own, each a link with when it was asked and how many questions it holds; **New conversation** starts another, and a follow-up carries its conversation with it. **Asked by others in this case** lists the case's other questions that you may read. Only you can continue your own. Others on the case can read a question only if they may see everything it read. Where the box is not offered, the page says why: the right it needs (the right to ask the model a question, which an administrator gives), or the Editor's or the Author's level on the case (an Author of the case gives it), or that no model is set up that may read this case (an administrator sets one up in Settings, under Models).

**What it proposes.** Under an answer, **Proposed by the model** lists what the model suggests adding. A proposal is a suggestion, not a fact, and each says so in words: *proposed by the model, not yet reviewed*. A reader who may review (the right to add files and extract from them, and Editor or Author on the case) is offered **Accept as inferred**, which adds it to the case marked as the model's until a person confirms it, and **Reject**, which adds nothing. A proposal already in the dataset says so and has no buttons; one someone else has already reviewed says that. The page says once what was done ("Accepted, inferred: …" or "Rejected: nothing was added to the case.") and takes you back to that answer.

**An answer's items.** Under an answer whose markers stand for items, **Show all on graph** puts every item they stand for on the case's graph and takes you to it; a person who may not change the case's graph is told so in words. What it cannot show, a record you may not see or no longer held, or a link whose two ends you cannot both see, is told only as a count ("3 of this answer's items could not be shown."), never which. Past the graph's limit it adds nothing and says so ("Too many for the canvas: … Nothing was added."). An answer whose markers stand for links alone offers only **Show all on graph**. Items an answer cites that are not on the graph have **Bring onto the graph**.

Each marker in an answer (a graph fact, `[G-n]`, or a record the search found, `[S-n]`) is a link. Choosing one opens, under the answer, a box saying what the marker stands for and what **Show on the graph** would change, with that button and **Close**; any other action on the page closes it. Read aloud, each marker's name ends with the marker itself, so you can say the marker you see to choose it.

**Wrong?** Under each of your own answers, beside the model's name, **Wrong?** marks the answer as wrong; it needs the right to ask the model and the right to investigate, at any level on the case, and is never offered on someone else's answer. The answer then says **Marked as wrong**, with the line "Your administrator sees how many answers each model had marked, never your name", and **Undo** takes the mark back. The mark changes nothing in the answer; it is counted, by model alone, in Audit's **Ask AI: answers marked wrong** (the administration guide). If the server does not answer, the page says the mark may or may not have been saved: look at the conversation before you try again.

**Ask beside the graph.** On the graph, **Ask AI about this case** opens **Ask AI about this case** at the top of the side column (section 5.2): the latest answer with its question, the question's box for someone who may ask, **Show on the graph** for the answer's items and a link to **The whole conversation, on the Ask page**. After an answer, **Try:** offers up to three pairs of the items it cites as links into the Analyse panel (**Asked through AI**). An answer asked there comes back to the graph.

**Graph facts.** Along with the documents, the model is given a numbered, plain account of the graph; each link among its items is a fact, `[G-1]`, `[G-2]`, with its type, its two ends by name, its first and last date, how often it occurred, its dataset's label and whether it is direct or inferred. It holds only what you may see, and never an identifier of the system. It has no path facts: a question about a connection is answered from the links it holds. The documents and the graph facts share one limit. Over it, the question is refused, saying how many characters each came to and the limit, and that nothing was sent: ask about something narrower. Nothing is trimmed. An answer is shown later only to someone who could see every item it was built from, so a reader cleared lower does not see an answer built on events above their clearance. A fact the model cites that was not in the account it was given is dropped, and the page says how many of the model's claims could not be matched to what it read.

**Which model answers.** The model's chip beside the question lists the models you may use, in two groups, **On this service** and **Subscriptions**, with one marked **Recommended** ("Chosen by your administrator."); one that may not answer is shown with its reason. Your administrator chooses the deployment's model, in Settings, under Models. Where a provider other than the deployment's own is enabled, whether it answers is decided for each dataset, never by the person asking: an administrator decides, for each dataset, whether its material may be sent to a provider at all (never, only to one under contract, or to any). Every dataset starts at "never", so until your administrator changes yours, every question is answered by the deployment's own model; where no engine may answer, the page says "No engine may answer this question." **"Answered by …".** Under each answer, a small line says which engine and model produced it, for example "Answered by Gemini (gemini/gemini-2.5-flash)" or "Answered by this deployment's own model (granite4:micro)". It is what the deployment says it used. An answer kept before engines were named says "The model that answered was not recorded."

**On a deployment with a GPU.** Where your administrator has given the deployment's own model an NVIDIA graphics card (GPU), that model answers much faster than on a computer's processors alone. It is the same model, so its line reads "(granite4:micro)" as before, unless your administrator chose another. Nothing else changes: the same material stays in the deployment, and the same checks decide which engine answers.

To ask in words for a pattern rather than an answer, use **Ask to search** in the query builder (section 5.10).

## 6a. Load data: sources, pipelines and held rows

**Load data** (key `I`) is the place where data is brought in: "Declare the domain model and the sources,
then build pipelines on the dataset map. Each pipeline is tested before it loads." It is for data
engineers: it opens to whoever holds **Edit pipelines** (in the built-in roles, the Data Engineer, and the
Super user preset), and each page checks again the right its own work needs, saying which right is missing
("‹What› needs ‹right›. Ask an administrator to give it to you."). The [developer guide](developer-guide.md)
goes further into the domain model and what each step of a pipeline does.

### 6a.1 Opening Load data

Load data works on a dataset directly, not through a case. Choose **Load data** in the top bar. It opens
on the first of your unit's datasets: "Your unit's datasets. Load data works on a dataset directly, not
through a case." **Change dataset** moves to another dataset of your unit, **Who can work on it** says who
may, and **New dataset** makes one (it needs Edit pipelines). A unit with no dataset says "Your unit has no
dataset to load data into yet."

Every page is under the line "Load data, in order:", seven steps, each with where it stands (*Done*, *Not
started* or *Not known*) where the page can say:

1. **Domain model**: what the dataset may hold.
2. **Data sources**: where the data comes from.
3. **Data mappings**: map, test and set rules.
4. **Lists**: reference lists and screening lists.
5. **Runs and schedules**: load, undo, release.
6. **Data submissions**: from analysts' cases.
7. **Provenance reports**: where it all came from.

The menu down the side lists the pages of the step you are on, and the other steps as links. Load data's
first page, **Where this dataset stands**, says which step is next and offers **Build the next pipeline for
me** when a file is waiting for one. **1 proposed link type waits for you in Proposals and versions** says
how many link types analysts have proposed (section 5.15).

### 6a.2 Sources: bringing data in

**2 Data sources**: "A source is declared once and can feed any number of pipelines." The list gives each
source's **Source** name, its **Columns** (**See the columns**), its **Marking**, its **Refresh** ("By hand",
"When a file matching … arrives", or "Paused: ‹why›") and its **State** (*Registered*). A file in the
dataset's folder that no source reads is *Not registered yet*, with **Register**. Reading the list needs
the right to add files. The side menu has **Sources**, **Connect a source**, **Cloud storage and other
services**, **A source and its settings**, **Profile of a source** and **Markings and handling codes**.

- **Register a source** (a link under the list) takes four steps: **Connection** (a file, or an SQL database, an API, JSON files,
  an S3 bucket or Athena), **File** or **What to read**, **Governance and refresh**, and **Check and
  register**: "Nothing is written until you register. The source is then profiled, masked by its marking."
  Governance asks for the **Classification**, **Handling code**, **Originator**, **Owning unit**, the
  units its rows may name and the **Legal basis**, and the refresh: **By hand**, or **When a new file
  arrives (folder watch)**, as the whole file each time or only rows past a watermark column.
- **Files loaded but not registered**: "These files are in the dataset's folder, but no source reads them
  yet. A pipeline can read a file, but it carries no marking until it is registered." **Register these
  files** asks each file's name, marking and legal basis, then **Register the files**.
- **Start a pipeline from a file** (a link under the list) opens **Connect**: "Connect asks three things of every source: where
  the data is, the handling marking on it, and the legal basis for processing it." Choose the
  **Connector** (a format with no reader yet is marked "(not yet available)"), and where the data is: a file
  already on the server, a path or address, or one **From your computer** with **Upload the file** (at most
  512 MB unless your administrator set another limit). Answer the **Handling marking** and **Legal basis**,
  then **Create draft**. **Skip rows this case has already loaded** sets key columns that keep a row from
  loading twice. **Continue to Profile** shows the rows sampled, each column's inferred type, its empty and
  distinct values and samples, and **What will hurt later** (a ragged row, say).
- **A source's page** has its **Profile** and **Lineage** (the pipelines that read it), **Edit
  governance**, **Pause the refresh** and **Resume the refresh** (the right to schedule pipelines) and
  **Refresh now**.
- **Files added to the dataset**: images, video and text added straight to the dataset, each a Document
  with its own marking, with **Add files**.
- **Screening lists** (a link under the list, and under step 4, **Lists**): **Add a screening list**,
  **Subscribe this dataset** or **Stop reading this list**, **Refresh now**, **Schedule**, and **Import rows
  for one of this dataset's lists**; **Import a list** brings in a new one. Each list shows its **Kind**,
  **Template**, **Version**, **Entries**, **Last import**, **Refreshed** and whether it is *Subscribed*.
  "Each list is imported once for the deployment. This dataset's rules and lookups read only the lists it
  subscribes to." Rules and alerts shows the lists read-only (section 7.10). **Reference lists**, also
  under **Lists**, are on the Domain model page.

**Not there yet:** **Re-profile** on a source's page only reloads the page, and **Open in a pipeline**
opens the list of pipelines without making one from the source. **Profile** leads nowhere further: go on
from **3 Pipelines**.

### 6a.3 Pipelines

A **pipeline** is a set of steps that loads one source into a dataset. **3 Data mappings** has two tabs,
**Dataset map** and **Pipeline editor**, and the side menu adds **Test before loading** and **Load
rules**. The **Dataset map** draws the sources on the left, the domain model on the right and the pipelines,
in the order they run, between them ("29 of 37 types are mapped"); choose any of them to see its detail.
**Run order** lists the pipelines by stage, each with its state (*Deployed*, *Draft* or *Not run*) and its
last run. **Add a pipeline: start by connecting its source** starts one from **Connect** (section 6a.2).
**Change the run order** sets the order, and **Load this dataset** runs each deployed pipeline in that
order, one at a time, as you: "A Pipeline that fails stops the Pipelines that run after it. The rest carry
on." That needs the right to run pipelines.

**Building a pipeline.** A draft opens in the **Pipeline editor**, for someone who holds Edit pipelines. Its
steps are boxes: sources, transformations (**Lookup**, **Filter**, **Derive**, **Dedupe**, **Join** and
more, under **Show all**) and the domain model's items and links. Drag one onto the canvas from **Add to the
pipeline**, or press it; join two by pressing the dot on the right of one box and then the dot on the left
of the next. **How to build a pipeline** and **Keys** are on the page. The same changes are also made by
form, under **Change the pipeline by form** (**Add to the pipeline**, **Join two boxes**, **Add the line**,
**Apply step settings**, **Remove from the canvas**). **Rename** names the pipeline, **Use the suggested
mapping** fills it, **Fold every box** tidies the canvas, **Save the pipeline** and **Discard changes** keep
or drop the work, and **Finish and return to the dataset map** leaves. **Guided** and **Expert** are two
ways to edit. A deployed pipeline is not changed in the editor: "open a new
version of it to change it", with **Reopen for editing** on Deploy.

- **What this pipeline makes**: each **Entity type** it writes, and what to do **When a record matches**
  (**Use it, or create**, **Use it only**, or **Create**) and on what. The **Map** step binds each field to
  the domain model, with suggestions to **Use this suggestion**. A pipeline that writes nothing says so: "A
  pipeline must finish in at least one item or link of the domain model."
- **A preview** shows at most ten rows: "A preview is not Test: nothing is marked tested and nothing is
  written."
- **SQL**: **Edit as SQL** and **Check SQL** take "One SELECT over the tables it reads, carrying each row's
  _ref. You write it; the Studio never writes or translates it." Writing SQL, and the **Fuzzy match** step,
  need the right to write SQL transforms. There is no other expression or scripting language.

**Test, then deploy.** **Test**, **Deploy as v‹n›** and **Deploy and run now** are offered once the
pipeline is saved ("Save the pipeline first: Test and Deploy use what is saved."). Nothing is deployed until
**Test** passes. **Test before loading** says "A test reads the source and runs the pipeline without changing the dataset. Nothing loads until the test passes and you confirm."; **Test it** needs the right to verify pipelines. **Deploy** sets a deployed pipeline's
schedule and folder watch, with **Run now**. **Load rules** chooses which of the case's rules judge this
pipeline's loads and what a hit does, with **Save the load rules**.

### 6a.4 Runs and promotions

**Runs and schedules** (step 5) has **Runs**, **One run, and undoing it**, **Run now and schedules**,
**Releases**, **Promote to live** and **Publish and export** (section 6a.6). **Runs**: "Open a run to see
what it did and how to undo it." It lists **Every run, newest first**, each with its **Pipeline**, **When**,
**Added**, **Changed**, **Removed**, who **Started by** it and its **Result**. Under **By day** is "One row
per deployed pipeline, one cell per day. Choose a cell for that day's run reports." Each cell says whether the
day's run succeeded, needs a person, is running, was scheduled and not yet run, was skipped or missed, or did
not happen. From here: **Run now or schedule** each pipeline, **External orchestration and quota** (to mark a
pipeline owned by an outside orchestrator, **Mark owned externally**, and **Take it back**), **Promotions from
cases** and **Read the runs again**.

- **Promotions from cases**: what analysts promoted from a whiteboard (section 5.14), each *Waiting for
  review*, *Committed*, *Rejected* or *Reverted*, decided with **Approve and commit** or **Reject with a
  reason** by someone who may review promotions. It is also in step 6, **Data submissions**, with **Review
  submitted data** and **Drawn merges**; **Merge this drawing into a dataset** is there for someone who may
  merge datasets.
- **A run stopped for its size can be let carry on.** One run's page says *Waiting for someone to allow its size* when it would have changed more rows than the dataset's load rules allow one run. Someone who may run pipelines sees **Allow its size and run it again**, then "Run it again, allowing its size this once?" and **Allow it and run**; the run is read again from the same file and starts as a new run in their name, linked from the old one, and the limit stays for every other run. A run already allowed says by whom and when; a pipeline changed since, a run someone has already started again, a composite or drawn dataset and rows above your clearance are each said on the page. **Change the load rules instead** goes to Load rules. It works from the keyboard and with scripts off.
- **Undoing a run is a button.** Open the run (**One run, and undoing it**). Someone who holds Revert loads
  gives **Why are you undoing it?** (500 characters at most, kept in the audit and shown to the analysts) and
  chooses **Undo this run**. It takes the run's items and links out of the dataset; the run stays in the list
  as *Undone* and cannot itself be undone: load again instead. A run that loaded rows above your clearance
  can be undone only by someone who may read all of them. For operators, the page also shows the command that
  does the same with the Conduit stopped (developer guide, section 6.4).

### 6a.5 Held rows

A rule that runs before each load commits may hold the rows it hits for a person to review. Load data's
card on Home counts them ("3 rows held for review"), and a run's page lists the rows it held. They are
decided in Load data, on **Held rows**, a page of step 5 reached from a run that held rows (**Back to runs**
returns): "Rows a check could not judge before its load committed, held out of the dataset's graph for a
person to review. A release loads them now, as they would have been; a rejection keeps them as the record
of what was refused. Only rows at or below your marking are listed." **Release and load** or **Reject**, with a
reason. Section 7.7 says more.

### 6a.6 The domain model and releases

**1 Domain model** has **The model**, **Proposals and versions** and **Probable-match rules**. It says which
version is live and whether a draft is open ("Live: version 4", "Draft open: version 5"), with **See the
impact**, **Make live**, **Discard draft**, **Show YAML**, the packs it is **Built on** (with **Save the
starting point**), the **Entity types** and **Link types** (each with **New entity type** and **New link
type** forms), the model **as a diagram**, and its **Versions**, with **See the version history**.
**Reference lists** are under step 4, **Lists**. A link type an analyst proposed (section 5.15) is decided on
**Proposals and versions**: added to the draft model, or declined. So is an entity type proposed on a sketch
(section 5.14), shown as **New type: ‹name›** with the class it **Sits under** and why it was proposed:
**Add to the draft model** asks what it sits under, the analyst's choice already chosen ("‹name› chose Object.
You can change it."), and a reason. Neither is decided by the person who proposed it.

**Releases** (step 5): "A release is a named set of this dataset's model, pipelines and lists, so the same
set-up can be moved to another environment or kept as a record." It lists the releases exported from or
brought into the dataset. To make one, use **Publish and export**. "A release moves between installs as a
file: export it on this install, then, on the live install, **Promote to live** shows what would change and
brings it in." A release never carries a credential, loaded data, case membership, an owner, or a licensed
screening list's rows. "Everything imported is a draft. Make the model live on its own page when it is ready." Exporting needs Edit domain model and Publish
pipelines; importing needs Edit domain model and Edit pipelines.

## 7. Rules and alerts

> **Alerts are worked in Rules and alerts**, the third place (key `R`), "For analysts and rule authors".
> Its pages work on one case: **Alert rules**, **Alerts** and **Reports**, in a list down the side of
> every page. An alert has its own address; **Show on the graph** puts what it matched on the case's graph.
> Every alert you may see is in one queue (7.1); a rule is written on a dataset in the rule editor (7.6)
> and saved as a draft.

### 7.1 The Rules and alerts place

![Rules and alerts opened from the top bar: what raises an alert, and Choose a case to see its alert queue](images/user/09-monitoring.png)

**Rules and alerts** (key `R`) is the place for alerts. "Rules and alerts is open to people with the right"
it names; without it, the page says which rights would open it. Opened from the top bar, with no case, it
says "Choose a case to see its alert queue." and lists your cases. Every other page in it works on the
case you chose. The first page says what raises an alert: "A rule raises an alert when the case's data
matches a pattern. A watch checks a pattern on a schedule. A hotlist raises an alert when a value you are
watching appears."

Down the side of every page:

- **Alert rules**: **One kind of item** (the rule editor, §7.6), **Several items** (rules drawn as a
  pattern, §7.5), **Hotlists** (§7.5), **Screening lists** (§7.10) and **All alert rules** (§7.4);
- **Alerts**: **Open alerts**, the queue (below), and **Closed alerts**;
- **Reports**: **Figures**, **Trends**, **Published** and **Data feeds**
  (section 9).
  With no case chosen (on **Open alerts** or **Closed alerts** before you pick one), **Alert rules** and
  **Reports** are still in the menu, under "Choose a case first": each link lists the cases you may
  open, and the one you choose opens that page.

**One queue holds every alert you may see.** The **Alert queue**: "The alerts the service sends you for
this case. This page only shows them." **An alert concerning anything you cannot see is neither shown nor
counted**, whatever its kind. Under **Filter the queue**, five choices say which alerts to list, then
**Filter**:

- **Whose alerts**: **All, suppressed included**, **Mine**, **My teams'** or **Unassigned**. Only
  **All, suppressed included** lists an alert that is suppressed (§7.3);
- **Older than, in days**: a whole number from 1 to 3,650, or empty for any age;
- **Show which alerts**: **Open, claimed and closing**, **Closed** or **All**;
- **Kind of alert**: **Every kind**, **One kind of item**, **Hotlists**, **Several items**, **Raised by an
  analyst** or **Drawn items**;
- **Severity**: **Any**, **High**, **Medium** or **Low**.

The server makes the choice. The page is **Alerts**, captioned *Rules and alerts*. Each row gives the **Alert**, its **Kind** (what a rule looks for, such as
"Structuring", or "Hotlist", "Several items", "Raised by an analyst", "Dataset alert" or "A load met a
drawn item"), its **Severity**, its **State** (Open, Claimed, "Claimed by ‹name›", Closing or Closed, with ", suppressed"
where it is), **When** it was raised, its **Case** and **Graph**, whose **Show on the graph** says what the graph would first show for it. The queue gives no count. With nothing to list it
says "No alerts yet.", with **Set up what raises alerts**, or, with a filter
on, "No alerts here.", with **Show every alert**.

### 7.2 Severity and who sees an alert

Every alert is **high**, **medium** or **low**. A rule written in the rule editor sets its own severity
(§7.6). So does whoever raises an alert by hand. Every other alert takes its kind's:

| Alert | Severity |
| --- | --- |
| A hotlist match | High |
| A screening match (a case's rule from the template) | High |
| Shared contact details (a case's rule from the template) | Low |
| Any other template's case rule, a watched pattern, a drawn item | Medium |
| A rule made from a template or a saved pattern, kept just for its author | Medium, whatever its template |

**Known issue: a rule kept just for its author is listed as several items.** Every alert from a rule
made from a template or a saved pattern and kept just for its author is listed as **Several items**,
under **Kind of alert: Several items**, not under **One kind of item**, and is **medium**, whatever its template
says: a screening match from it, high from a case's rule, is medium. A rule for the case is not affected.

Who may see an alert is said at the top of its page, after its kind and severity ("Hotlist · High severity
· The case team"):

- **The case team**: a rule's alert, and one raised to the case, reaches every member of the case.
- **Team ‹name› only**: a rule whose alerts go to a team (§7.6). Only that team's members who hold the
  case, and the Authors of the dataset's case, read it. This is enforced in the query that reads the
  queue, not by hiding rows: to anyone else, the alert is not there and is not counted.
- **Shared with team …**: a watched pattern's alert, and a hotlist's alert when its owner has shared it,
  reach the owner and the people of the owner's **unit**.
- **Only its owner**: a hotlist kept to its owner, a drawn item's alert, and a rule kept just for its
  author.

**A rule kept just for you is yours alone**. Nobody else in the case reads it:
to them it is not there, in the list, on its page, in **Changes to this case's rules** or in the audit,
administrators included, and its alerts and counts are yours alone. Only you change it, test it or retire
it; another person who tries is told "A rule kept just for one person is changed, tested or retired by them
alone." It cannot be shared: a change that would send its alerts to the case or a team is refused, "A
private rule can't be shared. Make a new rule for the case." When an administrator hands on a leaver's work
with **Transfer and disable**, a rule kept just for the leaver is retired, not handed on.

### 7.3 Working an alert, and closing it

Open an alert from the queue. Its page is headed with its kind, then its severity and who sees it, and
says **What it found**, where it stands ("Raised ‹when›", "Suppressed until ‹day›: ‹reason›", or a close
waiting for a second person), **What fired it** (for a hotlist, §7.5), **What matched** ("3 items:", each
with its type), **The links it cites** and **The transactions this alert cites** (When, From, To and
Amount). An alert from a typology has **See the trend**. **Back to the queue** returns to the queue.

**Show on the graph.** On an alert that matched items, someone who holds the right to investigate has
**Show on the graph**, on the alert's page and on its row in the queue. It first says what it will bring:
"It brings 3 items and 2 links: what matched, the steps of the rule between them, and the record it came
from.", and that "Show on the graph adds these 3 items and 2 links to the case's graph, which everyone working
on this case shares. Anything already on it stays as it is, and nothing is taken off.", with **Show on the
graph** and **Cancel**. It brings what matched and the links on the rule's path between them, not their
neighbours (**Expand** on the graph does that), and opens the case's live graph with those items lit. Over
the graph a line says where they came from, "From alert ‹name› · 3 items, 2 links", with **Clear**; the
Inspector has **About this alert**: **Why it was raised**, **The rule**, **When** and **Open the alert**.
From there, **How are these connected?** opens Analyse on those items, **Show the alert on the map** opens
the case map at the alert's time (the trail plays it there), and **Show the alert on the timeline** lights
it in its lanes. To keep what it found, select the items and use **Add to a dossier** in the selection bar.
The page says how many items could not be shown, never which. Putting items on the graph needs
the Editor level ("You need the Editor level on this case to change its graph. Nothing was added."), and
adds nothing past the graph's limit.

An alert's **Match** says "Not yet confirmed: no one has confirmed this match." until a person closes it as
**True match**; then "Confirmed as a true match."

**Working it** needs the right to triage alerts:

- **Claim** it to work on it. **Release** gives it back.
- **Give to (a member of the case)**, then **Give**: an alert for the case team can be given to a member
  of the case. A person is offered, never an account a service or a loading script uses.

**A team's own alerts** (*Team ‹name› only*) have a lead. The team's lead, or their cover while the cover
lasts, gives each to a member with **Give to (a member of the team)**, and may set one aside: **Suppress
until (at most 90 days ahead)**, a day, month and year, and **Why, in words: the reason for suppressing
it**, then **Suppress until…**. The alert stays open and is listed under **All, suppressed included**
until that day.

**Closing needs a reason, in two parts.** Under **Close this alert**, choose one **Closing reason** —
**True match** ("What it found will be confirmed."), **False positive**, **Duplicate**, **No further
action** or **Referred** — and fill **Why, in words: the reason for closing** (at most 2,000 characters),
then **Close the alert**. **True match** confirms what the alert found ("Closed as True match; what it
found is now confirmed."); every other reason leaves it a suggestion ("Closed: what it found stays a
suggestion."). The service accepts no reason outside this list. After a close, the page opens the next open
alert in the queue, or the queue itself.

**Closing a high-severity alert that someone else may see needs a second person** (§7.12): the button reads
**Propose the close**, and another member approves it.

### 7.4 All alert rules

**All alert rules** is one table of the case's rules and watches, with the columns **Rule**, **About**, **State** (*Deployed*, *Draft: never runs* or *Stopped*), **Severity** and **Raised** (the alerts of the last 30 days, with the share closed as not of interest). Under **Filter the rules**, each column has a filter ("Filter by …") that keeps the rows whose words in that column hold what you type; **Show every rule** clears them. Under it the page says how many are shown, "‹n› of ‹m› shown. Counts are of the alerts you can see." **Write a new rule** opens the rule editor (§7.6).

**A rule's page** says **About this rule**: **What it looks for**, **When it runs**, **Draft or live**,
**Dataset**, **Made** and **Whose alerts** (a rule just for its author: "Its alerts are for its author
alone."). **What it looks for** reads the rule as a sentence, with any conditions it was made with before these pages:
on the item's properties; linked by a link type, within a number of steps, at a location in an area, on one of its
author's hotlists or on a screening list; how often (a number of times, a total amount, or a first time, within some
days); and how strongly connected, where *the connection strength* reaches a figure up to 1, or *on the raw-sum scale* a
raw sum up to 10 (met only under rarity plus adds), or *the shared-attribute rarity* reaches a figure (section 5.12).
It lists its **Versions** ("It has no versions yet." for a new one), and a scheduled rule has
**Schedule and runs** (§7.11). **The rule's files**: "The rule as the standards write it: BPMN 2.0 for the
steps, DMN for the decision.", with **Download as BPMN** and **Download as DMN**, each recorded in the
export ledger; only a rule written as a sentence, for one dataset, has them. **Show its alerts** opens the
case's queue. **Changes to this case's rules**, the rule audit, is offered to the case's Authors and
administrators who may read it (it never shows another person's rule kept just for them). The page's foot also links to **Changes to rules**, **Held rows** and **Screening lists**. Held rows are decided in Load data (§7.7).

Rules made from the typology templates (§7.9) and rules for the whole deployment, made before these pages,
are listed here and still run; these pages make neither.

![A running rule's page: what it looks for, when it runs, Active, and Stop this rule](images/user/30-rule-stop.png)

**Stopping a rule.** Anyone who may deploy a rule in the case may also stop it: an Editor or Author of the
case who holds Deploy alert rules, the person who wrote it included. On a running rule's page **Stop this
rule** asks first, "Stop ‹name›?": it raises no more alerts, for anyone in the case; its open alerts stay
open, and still need closing; it can't be started again (to run it again, write a new rule). **Stop this
rule** there stops it at once, with no second person ("The rule is stopped. It raises no more alerts."), and
**Keep it running** goes back. The rule then reads *Stopped*, with the day; it is kept, with its stop among
its **Versions**, and the stop is in **Changes to this case's rules**. A run already under way when it is
stopped finishes, and what it finds is still raised; the next does not start. A draft waiting on the rule is
left as it is and can no longer be deployed. In a case whose dataset is drawn, an Author of the case may stop a rule and an Editor may not,
until the drawing is merged.

A rule for every case is stopped only by two administrators. One asks (**Ask to stop this rule**); it keeps
running meanwhile ("You asked to stop this rule. It keeps running until a second administrator approves.").
A second administrator sees "An administrator asked to stop this rule. It keeps running until you decide.",
with **Approve: stop the rule** ("The rule is stopped in every case. Alerts already open stay open.") or
**Turn down**, which asks "Why are you turning it down?" (the person who asked sees it). The one who asked
may **Withdraw the request**, at the level they asked with (an Editor or an Author of the case): the rule
goes on running. Turning down someone else's request needs the case's Author. Everyone else is told
"This rule covers every case. Only an administrator can ask to stop it, and a second one approves."

A rule kept just for you that an administrator paused says "An administrator paused this rule. It raises no
alerts while it is paused.", with **Start it again** for you, when you are the case's Author ("The rule is
running again, for you alone."). Each of these is offered only to someone the service would let do it.

### 7.5 Hotlists, and rules over several items

![All alert rules: every alert rule of the case, hotlists and watched patterns among them, with its state, severity and the alerts it raised](images/user/13-watches.png)

**Your watches are kept in Alert rules**, and their alerts are in the one queue.

**Hotlists.** "A hotlist raises an alert when a value you are watching appears in the case's data." Under
**Add a value to a hotlist**:

- **Value**: the value to watch for: a phone number, an email address, an account number, a vehicle's
  registration or any other identifier the case holds.
- **How to match it**: **Exactly this value**, **Starts with this value**, **Contains this value** or
  **Matches a pattern (regular expression)**. "Exact and starts-with compare the value as the case stores
  it, so "07700 900 418" and "+44 7700 900418" are the same number. Contains ignores case, spaces and
  dashes. A pattern runs on the value as the case stores it (a phone number as +447700900418),
  case-sensitively unless it starts with (?i), at most 200 characters."
- **Look in**: **Any identifier**, or one kind of item. The kinds offered are those the dataset's domain
  model gives an identifier: in the core model, a device, an endpoint (a phone number or account), a
  location, an organisation, a person and a vehicle.
- **Review date**, in the future, and **Who its alerts reach**: **Only me** or **Me and my team**. Where
  your deployment fixes this, the page says "This deployment fixes who a hotlist's alerts reach." and offers
  no choice.

**Check what it matches** adds nothing: it says "Would match 3 values in this case today." ("at least",
where the case is too large to count them all), with **See them**, and "Nothing has been added." **Add to
the hotlist** keeps it: "‹value› is on your hotlists. Its alerts reach whom you chose." **Your hotlists**
lists each value with its **Match**, **Look in**, who sees it, its **Review date** and its state, and
**Change who its alerts reach**. Adding a value needs the Editor level on the case ("Only an Editor of
this case may add a value to a hotlist here."). A hotlist takes one value at a time; there is no import.

**Where its alerts are filed.** A hotlist's alerts, and a watched pattern's, are filed in the case where
the value or the pattern was added, and only people who hold that case see them: someone without the case
neither sees such an alert in their queue nor opens it by its address. A hotlist's alert is **high** as it is raised (section 7.2).

**A match on something you may not see.** A hotlist matches inside what its owner may see, and a match on
an item hidden from its owner names nothing. Where the deployment is set to tell owners of such a match
(it is not, unless an administrator has set it), only an **Exactly this value** entry raises one, "A hotlisted identifier
matched data you cannot see.", which names no item and has no **Show on the graph**; a starts-with,
contains or pattern entry raises nothing for it. Otherwise no such alert is raised at all.

**Rules over several items** (**Several items**): "A rule over several items is drawn as a pattern: the
items, their types and the links between them. Draw the pattern in the query builder, then save it here as
a rule." Under **Save a saved pattern as a rule**, choose the **Saved pattern** and **Save as a rule**:
"Saved as a rule. It runs as data loads, and every day at 06:00." **Your rules over several items** lists
each with when it runs ("Daily at 06:00, and as data loads", "Weekly, and as data loads" or "Only as data
loads"), its state and its schedule; change it with **How often it runs on its own** and **Set the
schedule**. Saving one needs the Editor level on the case. A rule over several items cannot yet say a time
between its items ("within 30 minutes of an incident"), and none is ended from these pages. Its alerts are
listed as **Several items**.

**Change a draft's pattern.** A draft over several items shows its **Pattern** with the version it uses ("Keeper's
vehicle at the wall, version 1") and, if you hold the rights **Investigate** and **Author rules**, **Change the
pattern**. It opens its own page, which lists each of your saved patterns once, at its latest version, with "It uses
the pattern's latest version when you save". Choose one and **Save the draft**: "Draft saved. Test it again before it
can be deployed.", and **Last test** reads "Not tested since the pattern changed". The draft's severity and its
limit on a match stay as they were. If the draft already uses the latest version of that pattern, nothing is saved:
"Nothing has changed. The draft already uses the latest version of this pattern.", and its test stands. A pattern that
is no longer yours, a rule that is private, retired or waiting for a second person's approval, and a missing right
or level are each said on the page, and nothing is saved.

**A watch that is *Stopped* says why**, beside the word ("Stopped: ‹why›"), in these words:

- its owner was disabled, or, as a guest, is no longer admitted: "Its owner can no longer sign in to
  the service."
- on a deployment signing in with Entra ID, its owner's access is out of date: "Its owner has not
  signed in to the service within the last 24 hours, so their clearance and unit are out of date. It
  is active again at the first load after they sign in."
- on Entra ID, its owner is not in *People*: "Its owner is not held in
  Admin › People."
- the identity provider refused: "The identity provider refused to act as its owner."
- its owner's sign-in could not be checked at three loads in a row: "Its owner's sign-in could not be
  checked at three loads in a row. It is tried again at the next." One or two such loads leave it
  *Active*, matching nothing, and say so beside the word: "Its owner's sign-in could not be checked at
  the last load. It stops if that happens at three loads in a row." or "Its owner's sign-in could not
  be checked at the last two loads. It stops if the next is the third in a row."
- its owner could not be acted as, for no reason given: "Its owner could not be acted as at the last
  load."
- a rule over several items whose saved pattern is no longer its owner's: "Its saved pattern is no longer
  its owner's."
- a hotlist whose value is no longer one the matching takes: "Its value is no longer one the service can
  match, so it finds nothing. Keep it again in a form that is taken."

A hotlist or watch stopped because its owner could not be acted as is active again at the first load
that can act as them. One whose saved pattern is no longer its owner's stays stopped until it is. A
hotlist whose value is not taken is active again at the first load that takes it.

**What raises alerts** says the same words under *Stopped* beside each of your stopped hotlists and
watched patterns. On these pages, what raises alerts is **All alert rules**, **Hotlists** and **Several
items**. A rule there that is *Stopped* says nothing more, as a rule's retirement records no reason.

**A hotlist alert explains itself.** Under **What fired it** it reads, for example:

- "Your hotlist entry 07700 900640 (kept as written), reviewed by 31 Jan 2027": the value **as you typed
  it**, and the hotlist's review date. Only the hotlist's owner sees this line.
- the files the matched record came from, and the row in each: "pid_seized_comms_batch2.csv, row 3".

**Row numbers count data rows from 1**: the first row after the header is row 1, so "row 3" is the third
data row, the fourth line of the file. **Where a matched record belongs to data this case does not read**,
the alert says "read from data this case does not read", with no file and no row: a file name is as much a
source as a row. An alert on another analyst's hotlist is listed to you only when its owner shares it with
your team.

**Drawn items.** Drawing an item on a whiteboard sets a watch for it on the case's dataset; there is no
button. When a load writes something that looks like the drawn item, an alert, "A load met a drawn item",
lands in the queue for whoever drew it.

**Where people sign in with Entra ID** (a deployment on a shared platform), your rules, hotlists and
watches are judged at another person's load, and your watch's own runs happen, only while you have
used the service within the last 24 hours. Otherwise, at a load your hotlists and watches are marked
*Stopped*, with that reason beside it, until the first load after you sign in again: the
administration guide, §6a.7, says why.

### 7.6 The rule editor: a rule written as a sentence

<!-- needs a new capture: shows the old rule editor before 0.7.5's pages -->
![A rule written as a sentence, its drawn pattern, and its preview on the last 90 days (an older screen, taken before 15 December 2026 and to be retaken)](images/user/22-rule-sentences.png)

**One kind of item**, or **Write a new rule** on **All alert rules**, opens the rule editor, **Write a new
rule**. Saving a rule needs an Author of the case who may write rules: "Only an Author of this case who may
write rules can save a rule."

**1. The dataset.** "Which dataset does this rule watch?": "A rule watches one dataset, chosen first and
never changed." Choose it, then **Continue**. A case with none says "This case has no dataset a rule can
watch yet."

**2. The sentence.** The editor reads as a sentence, each blank a choice:

- **Rule name**: up to 120 characters. It names the rule and its alerts.
- **When a …**: the kind of item the rule is about, from "Any kind of item the domain model declares for
  this dataset".
- **… raise an alert of severity**: **Low**, **Medium** or **High**.
- **… for**: **This case's team**, or a team by name; each says who will see its alerts ("Its alerts will
  appear in Alerts, seen by the 6 members of ‹Team› and the Authors of the dataset's case.").
- **It runs**: **After each load commits**, **Before each load commits** (then what a hit does: **Load the
  rows, with the alert**, or **Hold the rows for a person to review**, §7.7), or **On a schedule**
  (§7.11).
- **Whose rule**: **This case: its alerts reach the case's queue**, or **Just me: its alerts reach me
  alone**.

**3. Save as a draft.** **Save as a draft**: "“‹name›” is saved as a draft. A draft never runs." It is in
**All alert rules**, under its name.

**Conditions, a count and a link.** On a draft's page, the sentence is added to piece by piece, each piece its own page (**Back to the draft** returns). **Conditions on the item**: **Add a condition** takes **Which property** of the kind of item, **The test** (*is*, *is one of*, *is above*, *is below*, *is between two dates*, each offered only for the properties it fits) and **The value**; a rule has at most five, and **Remove** takes one off. **How often**: **Set a count in a time window** raises the alert only when the item has a dated link at least 2 to 1,000 times within 1 to 366 days. **The link**: **Add a link** says what the item must be linked to, or be on, by **What kind of link**: *Linked by a link type*, *Within a number of steps*, *On a hotlist* (one of your active hotlists), *On a screening list*, or *Present at a place inside a drawn area* (draw it on the map, or type 3 to 64 corners); a rule has one link. **The rule, as a sentence** says the rule back in words as it stands. A rule over several items takes one of your saved patterns instead (**Save a pattern as a rule**, §7.5). There is no template. Conditions on how strongly connected two items are are not written by the editor; a rule's page shows them on a rule made before these pages (§7.4).

**4. Preview, test and deploy.** A draft's page has **Preview on the last 90 days** ("Over the last 90 days,
in ‹dataset›, this rule would have raised n alerts."), **Test over the last 30 days** ("Over the last 30 days
it would have raised n alerts.") and **Deploy the rule**. A draft is deployed once it is tested, by another
holder of Deploy alert rules at Editor level or above who wrote no part of it: anyone who saved a change to it
is told "You wrote this draft, so another holder of Deploy alert rules deploys it.", and the one who deploys it
is the second person, so nothing waits ("“‹name›” is deployed. It now runs, and its alerts reach the case's
queue."). **Deploy the rule** is offered only to someone whose Deploy will be accepted; anyone else is told
why instead ("It can be deployed once it is tested.", or that the rule's owner can't read its pattern). Saving a
draft again without changing anything keeps its test. A draft does not run until it is deployed. A rule over several items, from a saved pattern, has **Test the pattern now**
instead of a preview.

**A rule runs as its owner.** Whoever saves its draft, a rule runs as the person who made it, and reads its pattern as
them; a saved pattern is readable by its saver alone. So a draft that names a pattern the rule's owner cannot read is
refused when it is saved, and again at **Deploy the rule**: "The rule runs as its owner, ‹name›, who can't read this
pattern. Choose a pattern they can read, or ask them to save it." On a case with several Authors, a rule written as a
sentence draws its pattern as whoever saves it, so only the rule's owner saves its draft ("…who can't read the pattern
drawn from your sentence: it would be saved as yours. Ask the rule's owner to save the draft."). A scheduled rule whose
last run failed this way says on its page "This rule can't run: its owner can't read the pattern it uses".

### 7.7 Held rows

A rule that runs before each load commits may hold the rows it hits for a person to review. **Held rows** is a
page of Load data, step 5 (**Runs and schedules**), for whoever may read held rows: a data engineer (an Analyst
does not hold that right). Open it from a run that held rows. Rules and alerts does not decide them. "Rows a
check could not judge before its load committed, held out of the dataset's graph for a person to review. A
release loads them now, as they would have been; a rejection keeps them as the record of what was refused.
Only rows at or below your marking are listed."

Each load's rows are headed with how many there are, their source and when they were held, with why and
each row. **Release and load** loads them now, after a page asking "Release and load …?" ("They are loaded
now, as they would have been; the case's rules judge them again."), and needs the right to decide held rows
and to load data. **Reject** needs **Reason (required to reject)** and the right to decide held rows; the
rows are kept as the record of what was refused. "Nothing is held for review." when nothing is. Load data's
tile on Home counts the rows held for review (section 6a.5).

### 7.8 Preview on the last 90 days

A draft's **Preview on the last 90 days** (§7.6) counts the alerts it would have raised in the rule's
dataset; it changes nothing. "The preview found more than can be counted at once, so no number is given.
Narrow the rule with a condition and preview again." when it finds too many to count.

### 7.9 Alerts from the typologies

<!-- needs a new capture: shows the old templates form before 0.7.5's pages, which make no rule from a template -->
![What raises alerts: the AML templates, and the form filled from "High-risk jurisdiction" (an older screen, taken before 15 December 2026 and to be retaken)](images/user/24-aml-templates.png)

Rules made earlier from the typology templates still run and raise alerts named for what they look for:
structuring, rapid movement, circular flow, screening matches, shared contact details, unverified
customers, and the four AML templates (**High-risk jurisdiction**, **Large cash**, **Dormant account
reactivated** and **Sudden rise in velocity**). Each is named in the queue's **Kind** column, and its alert
page has **See the trend**. The money-flow templates judge only movements whose two accounts the rule's
author may see. These pages offer no template to make a new rule from.

### 7.10 Screening lists, re-screened when they change

<!-- needs a new capture: shows the former Lists tab -->
![The former Lists tab, before the lists moved to Load data: each list's version, entries, last update and state, the latest refreshes, and subscribing (an older screen, taken before 15 December 2026 and to be retaken)](images/user/23-screening-lists.png)

**Screening lists**, under **Alert rules**, shows each list the case's dataset reads, read-only: the
**List**, its **Version**, how many **Entries**, its **Last update**, its **State** and its **Schedule**
("By hand only", or when it was refreshed and when it is next). "Lists are subscribed to and refreshed in
Load data's Lists, not here." (section 6a.2). A list the screening rules check every customer against is
refreshed by an administrator, on the server. With none, it says "No screening list is subscribed yet."

When a list changes, the service re-screens every customer in every case that has a screening rule against
**the entries that changed only**: those added and those whose names, date of birth or country changed.
Each new match raises a screening alert in that case's queue, naming the customer and the list entry, with
its score. Like every screening match, it is a suggestion: the link between the customer and the listed
party is inferred until a person confirms it, by closing the alert as a **True match** (§7.3). Customers
are screened as the rule's deployer and within the case's datasets.

### 7.11 A rule that runs on a schedule

![A rule set to run every day at 06:00: How often, At and On, then Set the schedule](images/user/25-scheduled-rule.png)

In the rule editor (§7.6), **It runs: On a schedule** asks **When a scheduled rule runs**: **How often**
(**Every day** or **Every week**), **At** (an hour, "Europe/London time") and, for a weekly rule, **On** a
day. At each run the rule looks at what is already stored over the last day or week, as its author sees
it, and raises an alert for each new finding, once.

- **It runs as its author**, never as the system: it judges only what they may see, and only while they
  may still sign in, still hold the right to write or deploy rules, and are still an Author of the case (an
  Editor, for a rule just for them).
- **Schedule and runs**, on the rule's page, says when it runs next ("Next run ‹when›.") and what each run
  did, or "It has not run yet."
- **If it is refused three times in a row**, it stops, and says why.
- **Where people sign in with Entra ID**, a rule's scheduled run acts as its author only while they have
  used the service within the last 24 hours. Otherwise it is recorded as not run, and runs at its next slot
  after they sign in (the administration guide, §6a.7).

A rule saved as a draft does not run, on a schedule or otherwise, until it is deployed (§7.6).

### 7.12 A second person's approval

![A high-severity alert: what it found and what matched, then Close this alert with a closing reason, Why, and Propose the close, which a second person decides](images/user/26-second-person.png)

**Closing a high-severity alert** that someone else may see needs a second person who may triage alerts,
and the person who proposed the close can never approve it. Choosing a closing reason, writing why and
**Propose the close** proposes it: the alert stays in the queue as *Closing*. Its page then says "A second
person decides this close", and another member chooses **Approve**, or **Send back** with **Why send it
back**. You see "You proposed this close; another member with the right approves it. You may withdraw it.",
with **Withdraw the close**. An alert only you can see has no second reader, and you close it alone.

**A rule waiting for a second person.** A rule's page says when a version of it is waiting for a second
person's approval, and lists who approved or rejected each version under **Versions**. A tested draft never
waits: the one who deploys it, never its writer, is the second person (§7.6). Only a change to a rule for
the whole deployment, made before these pages, waits for an administrator's approval, which these pages do
not offer.

## 8. Ownership and due diligence

![Ownership: the Name to look up, at least 2 characters, and Find](images/user/10-ownership-due-diligence.png)

**Ownership**, a page of the case (a link on the case's page for whoever may trace ownership), asks for a **Name to look up** (at least 2
characters) and **Find**. It traces who stands behind an organisation or account: every beneficial owner
at or above the threshold (**Beneficial owner at (%)**, 25% by default), their cumulative share through each chain, and anyone
holding control whatever their share. A circle of cross-holdings is traced once, and said so. **Due
diligence** gives the verification status, risk band and score with each factor's weight, and the
verifying documents. All of it is worked out as you read, from what you can see, and stored nowhere: "Nothing shown here is written to the graph." **Find another entity** starts again.

## 9. Figures and reports

![The case's Figures: the alerts counted for you, and the open alerts by source and age](images/user/07-reports-figures.png)

**Reports** is a tab of the case, beside **Graph**, **Map**, **Timeline**, **Field intelligence**, **Submitted data**
and **Dossiers**, and its pages are also in the menu of Rules and alerts, under **Reports**. **Create a new
report** is at the top of each of its pages. **Figures** shows the case's own alert and record counts: "Counted
for you: an alert concerning anything you cannot see is in no figure here." It says how many alerts were
raised in the last 12 weeks and the day they were counted. **Choose the rule and the period** (folded away)
sets the **Period**, the last 4, 12, 26 or 52 weeks, and a rule. The page then shows, each as a chart with the
same figures in a table:

- **Alerts**: how many are open, and **Open alerts by source and age** (hotlists, monitors, sentence rules)
  with the **Newest** alerts, each with **Show on the graph**, and **See every alert in the queue**;
- **Alerts raised each week** and **Alerts raised by rule**;
- **Closed by outcome** and **Time to close**, or "No alerts were closed in this period.";
- **Hotlist matches**;
- **Team view by rule**: for each rule, the alerts **Unassigned**, **Mine**, **Older than 7 days** and **Closed
  as not of interest**;
- **POLE summary**, **Records by POLE class**, **Records by type** and the number of links, counted on the day
  shown and not for the period.

**Download the figures (CSV)** is there for whoever may read the case's feed. Every figure is **counted for
you**: anything you cannot see is in no figure. A period too long to count says to choose a shorter one; it
never shows part of a chart.

The case's Reports tabs are **Reports** (the case's reports, which you build and read; for whoever may investigate the case), **Figures**, then, as your rights allow, **Trends**, **Published** (§9.1) and **Data feeds**.

![Trends: a saved trend drawn as a chart, its name, the day it was saved, one line with the total and the busiest week, each week's bar and count, and The figures as a table, Cite in a dossier and Delete](images/user/29-trends.png)

**Trends** shows each of the case's first eight saved trends as a chart: its name (open it for the trend's own page), "Saved on ‹day›", one line with the total and the busiest week, the bars with each week's count above and the week under it, and **The figures as a table** to unfold. Under each chart are **Cite in a dossier**, which cites the trend as evidence in a dossier you choose, and **Delete**, which asks "Delete the trend ‹name›? Dossiers that cite it keep their copy." before it takes the saved trend away (**Yes, delete it**; only an editor of the case may). "Charts are drawn for the first 8 saved trends. The other ‹n› are listed by name." **New trend** saves another. A trend that cannot be drawn, such as one past its bounds, says why in place of its chart. Each chart is counted for you, as the trend's own page is.

**Reading a report.** A report opens on a canvas of its blocks, with the same zoom and full-screen control as the
drawing board (section 5.14): **Zoom out**, the percentage, **Zoom in**, **Fit to view** and **Full screen**.
A report is zoomed in the same steps, by the size of its text and figures; in **Full screen** it fills the
window with the marking still on screen, and **Esc** clears a selection and then leaves. With scripts off the
control is not drawn and the report is read whole.

A **Reports Viewer** reads the figures, trends and published dossiers of the cases they can read, and sees the alerts on those cases;
they never work an alert. The service does not host an organisation's dashboards: it is not a business-intelligence tool. Outside
reporting through a published API is planned.

### 9.0 Reports: build one, read one

**Reports**, the first tab, lists the case's reports: "Charts and tables built from this case's data to help
test a hypothesis." Each row gives the **Report**, its **Blocks**, its **Version**, when it was **Last
changed**, and whether it is **Published**, with **View** and, for an editor of the case, **Edit**. Reading
needs the right to investigate and the Viewer level; changing a report needs the right to record assessments
and the Editor level ("Only an editor of this case can change its reports.").

**Create a new report** starts one ("The report is started."); **Change the title** names it. In **Editing**,
every change is a button or a form, and works with scripts off:

- **Add a block**: **What it shows**, **Kinds of event** or **Kinds of item**, and **The kind, by its name**;
  then **Show** it as **Count**, **Table**, **Breakdown by a property** (kinds of item only, with the
  **Property, for a breakdown**), **Over time, by week**, **By day and hour** or **On the map** (kinds of event
  only), optionally **From** and **To** (YYYY-MM-DD); then **Add the block**.
- Each block's **Change ‹block›**: **Move up**, **Move down**, **Remove**; **What it shows** to change its view;
  **Place and size** (a column from 0 to 11, a row, a width of 1 to 12 columns and a height of 1 to 12 rows,
  fitting the twelve columns); and **Cite ‹block› in a dossier**, choosing the dossier and whether it is
  evidence **For the hypothesis** or **Against the hypothesis**.
- **Add a dossier** puts one of the case's dossiers on the canvas, with its status and confidence.
- **Tidy** lays the blocks out again. **Done** leaves editing.

Each block's figures are counted for whoever reads the report: anything they may not see is in no figure.
Where a block's events come from a source above the reader's clearance, it says so: "Some of these events are
withheld: their source is above your clearance. They are not counted as zero."
**Publish this version** freezes it: "This version is published and frozen. Reports viewers can read it in
Reports, Published." (§9.1).

**A report's design, out as a file and in.** An editor of the case sees, on the list, **Bring in a report from
a file** and, in each row, **Download its design** of that report. A design is the title and the blocks: it holds
no data, no figures and no names, and each download is recorded. **Download its design** saves one file, named
by the service. **Bring in a report from a file** asks you to **Choose the file** (a report's design, downloaded
from a case here or on another install) and then **See what it would make**: "A new report in this case, ‹title›.
It starts as a draft, and is not published.", the blocks in order, and "Its figures are drawn from this case, as
you may see it. Nothing has been saved yet." **Make this report** makes it, as a new draft; **Cancel** leaves the
case as it was. A file the service cannot read is refused whole, in its words ("The file cannot be imported: …"),
and nothing is made. A file of more than 256 KB is refused. The page keeps neither the file nor its text. A Reports
viewer is offered none of this; one who reaches it by its address is told, as for any change to a report, that
only an editor of the case may do it. A report made this way is marked **Brought in from a file** under its title on the list.

### 9.1 Published

**Published** lists the case's dossiers and reports that have been published, newest first:
"Dossiers and reports. A published version is frozen: what it holds does not change. Reports viewers
read these. Publish a closed dossier from its page." A dossier's row gives its hypothesis, its version
and marking, its conclusion with its confidence, and who published it and when. A report's row says
"Report · Version n", and who published it and when. Open either to read it as it was published,
read-only; a report's figures are counted from what you may see, and it says when some are withheld.
You need only the right to read reports to read them.

A dossier is published from its own page once it is closed, and a report from its own page when you
edit it (**Publish this version**). An editor of the case with the right to record assessments can
**Withdraw** a publication, saying why: it leaves Published, and the version and its publication stay
in the case record and its history. A dossier that cites anything you may not see is not listed for
you at all.

### 9.2 Alert trends

In **Trends**, **What to count** offers **Events** or **Alerts**. An alert trend counts the alerts
raised each week or month that you may see. Split it by **rule** (each typology rule by its name,
hotlists together, monitors together), **typology**, **severity** or **outcome**, and narrow it with
up to five filters on the same fields. Alerts are counted, never summed. An alert on something you
cannot see is in no bar and no total. Save an alert trend and cite it in a dossier as any trend; it
is bounded in the same way (104 periods and 12 series), and past that you are asked to narrow it.

### 9.3 The monitoring figures

The Figures page includes monitoring figures for every kind of alert: alerts raised per week by
rule, alerts closed per week by outcome, how long alerts took to close, and hotlist matches per
week. They are counted as you may see them, case by case. A hotlist kept "only me" is counted for
its owner alone.

## 10. Judgements

The case's **Assessment** page (under **Case** in the case's tabs) records what you conclude. It lists **Judgements**
(each with its **Statement**, **Probability**, **Evidence** and **Review**), **Intelligence gaps** (**Question**,
**Status** and **Linked entities**) and **Assumptions** (**Statement**, **If it is false** and **Linked
judgements**). Under **Record in this case**, **Record a judgement** takes a **Statement**, one **Probability**
(remote chance, highly unlikely, unlikely, realistic possibility, likely, highly likely, almost certain), and
**Supporting evidence** and **Contradicting evidence**, chosen from the items on the case's graph that you may
see. A judgement cannot be saved without at least one supporting item ("Choose at least one item."). **Save the
judgement** records it. **Record an intelligence gap** and **Record an assumption** work the same way (a gap's
status is *Open*, *Tasked*, *Answered* or *Closed*; an assumption says what follows if it is false). "Each form
records one item in this case. Nothing can be changed or removed once recorded." A judgement is hidden from
anyone who cannot read all of its supporting evidence, and the **Review** column says "Flagged for review:
‹why›" when something it cites is corrected or split. When an item it rests on is taken back (a load is undone, or a promotion taken back), the judgement stays for
everyone who could read it before, and the **Review** column says "An item this rests on has been withdrawn." It does not say which item.

## 11. Export

![Export the chart, from Tools on the graph: what it exports (a picture of the graph as drawn now, marked with its handling), that each export is recorded, and Export and Cancel](images/user/19-export.png)

**Export** is on two pages. On the **Assessment** page, under **Export**, "Exports what you may see of the items on
the case's graph, as a file marked with its handling. Each export is recorded." Under **What to export**,
choose one, then **Export**. On the **Graph**, **Export the chart** saves a picture of the graph as it is
drawn now.

| Artefact | Where | File |
| --- | --- | --- |
| **A subgraph (JSON)** | Assessment | JSON |
| **The assessment as a report (HTML)** | Assessment | A self-contained HTML page |
| **Export the chart** | Graph | PNG |

Only an editor of the case can export ("Only an editor of this case can export."). Each export is marked with
the handling level and the time, and items that cannot leave are named, with the reason ("The following item
cannot be included in this export:", with *access denied* or *evidence not verifiable*). An item marked
*consult originator* needs an originator's sign-off ("The following item requires an originator's sign-off
before this export can proceed:"): someone who may override gives a **Justification** (2,000 characters at
most) and an **Originator reference** (200 at most), then **Export with override**. Anyone else is told
"Someone who may override must export this." Every export is recorded.

## 12. Keys

| Where | Key | Does |
| --- | --- | --- |
| On the graph | `/` | Moves to the case's search box, from anywhere that is not a field |
| The case bar's search box | Enter | The search results page for the words typed |
| Canvas | Tab, Shift+Tab | Move into and out of the canvas |
| Canvas | Arrows | Step to the next or previous neighbour; a screen reader hears its name, type and links |
| Canvas | Ctrl/Cmd+Arrows | Step within the selection; with Shift, through every node |
| Canvas | Space | Add or remove the focused node from the selection |
| Canvas | Enter | Expand the focused node, or read a document |
| Canvas | `\`, the menu key, Shift+F10 | The focused node's or the selected link's menu |
| Canvas | `L`, Shift+`L` | The next or previous link of the focused node |
| Canvas | `G` | Fold or unfold the focused node's group |
| Canvas | `F` | Fit the graph to the view |
| Canvas | `+`, `=`, `-` | Zoom in, zoom out |
| Canvas | Shift+Arrows | Move the selection; with Alt, further |
| Canvas | Delete | Hide the selected link, or remove the selection from view |
| Matrix | Arrows, Home, End | Move between cells; with Ctrl, Home and End go to the first and last cell |
| Matrix | Page Down, Page Up | The next or previous page of rows |
| Matrix | Enter | Select the row's node or link |
| Matrix | Space | Add the row's node to the selection, or take it out |
| Canvas | Esc | Clear the selection, leaving the focus on the canvas |
| Anywhere | Esc | Close a menu or a panel that is open |
| A note's box, the link-change form | Ctrl/Cmd+Enter | Add the note; save the change to a link |
| Side panels | Alt+Up, Alt+Down | Move a panel up or down the column |

Every action in the Glass can be reached from the keyboard. Panning is by
pointer only, by design: the arrows, Space, `+`, `-` and `F` do the same work from the keyboard.
