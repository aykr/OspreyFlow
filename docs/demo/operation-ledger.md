# Operation Ledger: one suspicious report becomes a named owner

A ten-minute demonstration, with a longer script and a monitoring week after it. The full tour of
the product is [Part 1 of the demo guide](../../DEMO_GUIDE.md); the demo
accounts, the other demonstrations and the commands between rehearsals are in
[the reference](reference.md).

All of it is synthetic, in "Operation Ledger (synthetic demo)".

## Who it is for, and the one thing it proves

**Who it is for.** A money-laundering reporting officer or financial-crime lead at a bank, and the
person who buys their software.

**The one thing it proves.** One suspicious report becomes a named owner behind a trust, and next
week's data is watched without anyone asking, each step shown in words and with its evidence.

## The story

A mail-forwarding address in Birmingham took twenty-six cash deposits just under £10,000. Three people
paid them in (Carter, Ruiz and Zelinsky) for a shell company, Brightpath Consulting Ltd, and the money
went round through Brightpath and Crescent Imports Ltd. Who stands behind Crescent? The route runs
through a trust, Aegean Fiduciary Trust, and Tamarind Holdings, to Elena Petrov and Priya Nair. Hale
Logistics Ltd took £82,500 back from the shell but owns nothing: a counterparty, not an owner. Part of Tamarind is held by
Kestrel Nominees, a share nobody has stated, and that is the next question.

## Before you start

**Add the demo pack.** As the administrator, on a laptop or a server:

```
ospreyflow demo add operation-ledger
```

The load is proven on a 31 GB machine; a 16 GB machine is not yet proven, so say which you have.

**What the case opens on.** A finished example, written after the seed by
`scripts/seed_ledger_examples.py` (found before made, so a second run adds nothing; it needs the demo
accounts): the case's purpose and one question, the sketch "The ring on one page", a saved "How are
these connected?" from Elena Petrov to Crescent Imports Ltd, and the dossier "Crescent Imports is
controlled through the trust by Petrov and Nair", closed as Supported and published. The question is
marked answered by it.

**The accounts.** Each password is in the deployment's settings
([the reference, §8a](reference.md)), never
printed.

| Person | Account | What they do |
| --- | --- | --- |
| The analyst | `osprey-demo-analyst` | The ten minutes. The analyst made the sketch, and a sketch is its maker's own. An Editor of the case holding the right to deploy, so it deploys a rule the Author wrote |
| The data engineer | `osprey-demo-engineer` | Loads the onboarding file and the next week's export (the longer script) |
| The administrator | `osprey-demo-admin` | The case's Author: writes a rule, and never deploys it. Holds Admin, so it also shows the screening lists (the longer script) |

## The ten-minute script (as the analyst)

1. **Your cases** (the analyst).
   - **Where:** **Your cases**.
   - **Do:** look for the case.
   - **See:** "Operation Ledger (synthetic demo)" in the list.

![Your cases. 1: the marking strip. 2: Operation Ledger (synthetic demo).](../images/demo/operation-ledger/01-your-cases.png)

2. **The case opens** (the analyst).
   - **Where:** **Your cases**.
   - **Do:** choose "Operation Ledger (synthetic demo)".
   - **See:** the case, its name the main heading.

![Operation Ledger, opened. 1: the case.](../images/demo/operation-ledger/02-case-opens.png)

3. **Open on the story** (the analyst).
   - **Where:** the case's **Case** menu, **Case settings**.
   - **Do:** read **What this case is for** and **Questions this case should answer**.
   - **See:** "A mail-forwarding address in Birmingham took twenty-six cash deposits just under £10,000.
     Who is behind it, and is it still going on?"; the question "Who stands behind Crescent Imports?",
     marked *Answered*; and the case record's count, "1 dossier and 1 saved result."

![Operation Ledger's case settings. 1: what the case is for, and its question.](../images/demo/operation-ledger/03-the-story.png)

4. **The sketch** (the analyst).
   - **Where:** **Field intelligence**.
   - **Do:** open "The ring on one page".
   - **See:** the shell (Brightpath Consulting Ltd), the three who paid in (Carter, Ruiz, Zelinsky) and
     Hale Logistics Ltd.

![Operation Ledger's sketches. 1: the sketch of the structuring ring.](../images/demo/operation-ledger/04-the-sketch.png)

5. **A drumbeat** (the analyst).
   - **Where:** **Timeline**.
   - **Do:** look along **Events over time**.
   - **See:** "The case's timeline": the deposits, and the trading they hide in.

![Operation Ledger's timeline. 1: the deposits, in a drumbeat.](../images/demo/operation-ledger/05-drumbeat.png)

6. **The dossiers** (the analyst).
   - **Where:** **Dossiers**.
   - **Do:** find the case's dossier.
   - **See:** "Crescent Imports is controlled through the trust by Petrov and Nair".

![Operation Ledger's dossiers. 1: the case's dossiers.](../images/demo/operation-ledger/06-dossiers.png)

7. **Who is behind Crescent** (the analyst).
   - **Where:** **Dossiers**.
   - **Do:** open "Crescent Imports is controlled through the trust by Petrov and Nair".
   - **See:** it cites the saved connection (Petrov to Crescent, through the trust and Tamarind
     Holdings), Petrov and Nair for, and Hale Logistics Ltd against (a counterparty, not an owner);
     closed as *Supported*; its conclusion begins "Elena Petrov and Priya Nair hold Crescent Imports
     through Aegean Fiduciary Trust and Tamarind Holdings". Say what the unstated Kestrel Nominees share
     still leaves open.

![Operation Ledger's dossiers. 1: the dossier on who is behind Crescent.](../images/demo/operation-ledger/07-who-is-behind.png)

8. **For the board** (the analyst).
   - **Where:** **Reports**.
   - **Do:** open the case's reports.
   - **See:** the case's reports, with **Published** among them.

![Operation Ledger's reports. 1: the case's reports.](../images/demo/operation-ledger/08-reports.png)

9. **The published dossier** (the analyst).
   - **Where:** **Reports**, **Published**.
   - **Do:** open the dossier.
   - **See:** the dossier, read frozen, with its conclusion ("highly likely") and who published it.

![Operation Ledger, Reports › Published. 1: the published dossier.](../images/demo/operation-ledger/09-published.png)

The automated walk (`apps/pages/test/walkthroughs/steps/operation-ledger.json`, run by
`packs/operation-ledger.spec.ts`) drives exactly these nine, and fails if any is missing.

## What to say if asked

- **"Is any of this real?"** No: the people, companies, accounts and deposits are all synthetic.
- **"How sure is the conclusion?"** "Highly likely", a word from the deployment's yardstick, chosen by
  the analyst who wrote the dossier. The dossier keeps what is for and against it.
- **"Is Hale Logistics an owner?"** No. It took money back from the shell, but nothing shows it owns
  Crescent: the dossier holds it against.
- **"What is still open?"** The share Kestrel Nominees holds in Tamarind, which nobody has stated.
- **"Who can see what the board sees?"** The published dossier is read frozen: what was published
  does not change under the reader.

## The longer script (about 40 minutes)

The ten minutes first, then, in this order:

1. **The onboarding gate.** As the data engineer, load
   `packages/demo_fixtures/ledger_onboarding_applications.csv` through *Load data* with the
   onboarding recipe: Halcyon Marine, owned by the same trust, is matched before commit.
2. **The monitoring week**, below, which the presenter does by hand: the hotlist entry is the act,
   so the seed does not make it.

## The monitoring week

The last act, after the structuring ring, the onboarding gate and the ownership trace, which it
leaves as they were (the golden tests are `tests/scenarios/test_ledger_monitoring_storyline.py`).
It shows ongoing monitoring: what the next week's data raises, what a list update raises, and how a
closed alert reaches the case's reports.

The place is **Rules and alerts**. Every step below is made on the pages, in the rule editor's and the
hotlist's own words; the two money-flow rules (rapid movement and circular flow) are not part of it,
because the pages offer no way to write a new rule of that kind. The act uses the hotlist and the
case's screening rule.

**Before the act** (once per rehearsal; the seed has written the files and subscribed the list):

- On the server, `python -m scripts.refresh_screening_list "UK Sanctions List (synthetic)"`: it
  prints version 28/09/2026, five entries (a ship is not screened), every customer re-screened, no
  alert. As the administrator, *Rules and alerts*, *Alert rules*, *Screening lists* then shows the
  list at that version.
- The list update needs the case's screening rule, *Screen customers against the lists*. The seed
  makes it live after each load commits, written as the case's Author (`osprey-demo-admin`), and a reseed
  leaves it as it is. Check it is live under *All alert rules*; if a rehearsal retired it, reseed.

**1. After the suspicious activity report** (as the analyst):

- *Alert rules*, *Hotlists*: add Jamal Carter's Lloyds account, `GB58 LOYD 3096 1700 7099 43`, with
  its alerts reaching *Only me* (the account number is matched however its spaces are written).
  Say why: a hotlist watches a value, so the next week's data is checked against it as it loads.

**2. The next weekly export** (the presenter, then the data engineer):

- `python -m scripts.seed_internal ledger --release-week-2` puts `ledger_transactions_week2.csv`
  (13 rows, 5 to 11 October 2026) in the dataset's folder. Nothing else changes; the Conduit stays
  up.
- As the engineer, build a pipeline over it in *Load data* mapped as
  `packages/demo_fixtures/ledger_transactions_recipe.yaml` (two accounts found by number, a
  *transacted* link with its time, amount and type), as the onboarding gate builds its own. *Checks
  on load* lists the case's rules and applies every case rule while nothing is chosen (the
  default). Publish and run it.
- As the analyst, *Alerts*, *Open alerts*: one new alert,
  **H1**, the hotlist, high, yours alone: a £9,700 cash deposit into Carter's account.

  The week's ordinary trading between the three counterparties raises nothing.

**3. A list update** (the presenter, then the administrator):

- `python -m scripts.seed_internal ledger --release-list-update` puts the list's version 2 where the
  subscription reads it.
- On the server, `python -m scripts.refresh_screening_list "UK Sanctions List (synthetic)"`:
  "Version 06/10/2026: 1 added, 1 changed, 1 removed. … customers re-screened against 2 changed
  entries; 1 alert raised."
- As the analyst: **K1**, a screening alert, high: Sofia Ruiz matches "RUIZ, Sofia" on a sanctions
  list, score 1.00, "a suggestion to confirm, not a finding"; the link to the listed party is
  inferred.

**4. Close and report** (as the analyst):

- Open **H1**. Under **Close this alert**, choose **Referred** and give the reason in words: "To the
  MLRO: a further SAR on the Carter account." Then **Close the alert**. H1 is yours alone, so no
  second person is needed (closing a high alert that someone else may see asks for one: **Propose the
  close**, and another member approves it, as K1 would).
- Open H1 again: it says it was closed, as *Referred*, and its **Match** still reads "Not yet
  confirmed: no one has confirmed this match." (only **True match** confirms what an alert found).
  What is published is a dossier, read frozen on *Reports*, *Published*, and the walk does not use
  one.
- The monitoring figures for the week (the Figures page's monitoring sections): raised by rule,
  hotlists 1 and KYC screening 1; closed by outcome, referred 1; hotlist matches 1; still open, K1.
  A colleague's board holds the case alert and no hotlist (it is yours alone).

**Between rehearsals:** `python -m scripts.seed_internal ledger --reset-week-2` takes the week's file
out of the dataset's folder and puts the list's version 1 back; refresh the list afterwards (it
delists Ruiz and raises nothing). It cannot undo the week's load. Revert it, from `OspreyFlow_Core`,
with `python -m scripts.seed_internal ledger --revert-load <load id> --reverted-by <you> --stop-api`:
it runs the revert inside the deployment, with the Conduit stopped for it and started again (on the
GOV.UK deployment, prefix `OSPREYFLOW_DEPLOYMENT_DIR=~/.ospreyflow/deployments/govuk`). The load id
is on the run, at the end of its line in *Runs* ("load 01…"); the run's own id is taken too. The
revert reports the nodes the recipe loaded: the week loads no new node (its accounts were there
already, so the run says 0 created). `python -m scripts.revert_load` run by itself on the host has no
store settings and refuses. The reset cannot remove the hotlist entry (a hotlist entry cannot be
removed on the pages) nor take back the close. Close H1 as *Referred*, never *True match*, in a
rehearsal: a true match confirms the alert's own node, and the revert then refuses the load.
