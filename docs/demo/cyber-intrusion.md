# Cyber intrusion: from one night-time connection to the named actor

A ten-minute demonstration, with a longer script after it. The full tour of the product is
[Part 1 of the demo guide](../../DEMO_GUIDE.md); the demo accounts, the other
demonstrations and the commands between rehearsals are in [the reference](reference.md).

All of it is synthetic: a fictional water company (Northmere Water Services), a fictional actor
(Harbour Kestrel), documentation-range addresses and `.example` names only.

## Who it is for, and the one thing it proves

**Who it is for.** The head of security or the incident lead of a water or other utility, and the
regulator or board member they report to.

**The one thing it proves.** From one odd night-time connection, an analyst reaches the named actor,
its servers and every machine it touched in ten minutes, in STIX 2.1 (the standard the
organisation's other tools already speak), and the servers found are watched for the next day.

## The story

At 02:14 on 3 March 2026 an engineering workstation at the Ashgrove treatment works (ENG-WS-14,
192.0.2.14) calls an address nobody knows, 203.0.113.47. By the end: the actor Harbour Kestrel and
its Operation Tidewater; the backdoor BRINELOADER; two servers; three machines, among them the
control gateway (GW-CTRL-02, 192.0.2.57) that leads into the plant network; how they got in (a
phishing email on 2 March to the engineer Ottoline Ferrand-Wyke, about a remote-access flaw,
`CVE-2099-00001`, a number no real flaw has); and what to do: block the two servers, hunt for the
indicators, and watch.

Where the demonstration says what a thing is, it is a STIX 2.1 object in one of two bundle parts (the
second adds the engineer, the works, the flaw, the email, an indicator for its sender and three
asset-register notes). The core's *Device* has no name, so the hosts are the addresses the first part
made, named in the notes. There is no *exploits* or *delivers* link, so the malware *Targets* the
flaw.

## Before you start

**Add the demo pack.** As the administrator, on a laptop or a server:

```
ospreyflow demo add cyber-intrusion
```

The case's domains are STIX, whatever starter the install chose.

**What the case opens on.** A finished example, written after the seed by
`scripts/seed_cyber_examples.py` (found before made, so a second run adds nothing; it needs the demo
accounts): the purpose, the one question, a saved "How are these connected?" from 192.0.2.14 to
Harbour Kestrel, and the dossier "Harbour Kestrel's Operation Tidewater reached Northmere's plant
network", closed as Supported and published; the question is marked answered. Its confidence
("highly likely") and its gap ("no forensic image of the gateway") are on the dossier.

**The next day's log** is `packages/demo_fixtures/northmere_firewall_next_day.csv` (twelve rows, 7
March). Nothing loads it until step 7.

**The accounts.** Each password is in the deployment's settings
([the reference, §8a](reference.md)), never
printed.

| Person | Account | What they do |
| --- | --- | --- |
| The analyst | `osprey-demo-analyst` | Steps 1 to 8 |
| The data engineer | `osprey-demo-engineer` | Loads the next day's log in step 7 |

## The ten-minute script (as the analyst)

Each step's search is the case's own: **Search this case**, in the case bar at the top of every case
page.

1. **The story.**
   - **Where:** *Your cases*, "Cyber intrusion (synthetic demo)", then the **Case** menu, **Case
     settings**.
   - **Do:** read the purpose and the question.
   - **See:** "Whose servers did the engineering workstation call at 02:14", marked *Answered*.

![Cyber intrusion's case settings. 1: the marking strip. 2: the question: whose servers did the workstation call at 02:14.](../images/demo/cyber-intrusion/01-the-story.png)

2. **The alert.**
   - **Where:** **Search this case**.
   - **Do:** search `203.0.113.47`.
   - **See:** the address, the infrastructure it indicates ("Tidewater C2 one") and its indicator.

![Cyber intrusion: a search for 203.0.113.47. 1: the server called at 02:14.](../images/demo/cyber-intrusion/02-the-alert.png)

3. **Whose is it.**
   - **Where:** **Dossiers**, where the case's saved results are kept; then **Search this case**.
   - **Do:** open the saved connection from 192.0.2.14 to Harbour Kestrel; then search
     `Harbour Kestrel`.
   - **See:** the route through the malware and the campaign; then the actor.

![Cyber intrusion: a search for Harbour Kestrel. 1: the threat actor.](../images/demo/cyber-intrusion/03-whose-is-it.png)

4. **The campaign.**
   - **Where:** **Search this case**.
   - **Do:** search `Operation Tidewater`.
   - **See:** the actor, the malware and its hash indicator, two servers, the victim.

![Cyber intrusion: a search for Operation Tidewater. 1: the campaign.](../images/demo/cyber-intrusion/04-the-campaign.png)

5. **How far.**
   - **Where:** **Timeline**; then **Search this case**.
   - **Do:** look along the timeline; search each host, `192.0.2.14`, `192.0.2.31` and `192.0.2.57`.
   - **See:** four connections, 3 to 6 March, at night, from three hosts. The notes name them:
     workstation, historian, control gateway.

![Cyber intrusion's timeline. 1: the machines the campaign touched, in order.](../images/demo/cyber-intrusion/05-how-far.png)

6. **How it got in.**
   - **Where:** **Search this case**.
   - **Do:** search `Ferrand-Wyke`.
   - **See:** the engineer, Ottoline Ferrand-Wyke, the phishing email to her mailbox, the sender, and
     the flaw the malware targets.

![Cyber intrusion: a search for Ferrand-Wyke. 1: the engineer whose workstation let it in.](../images/demo/cyber-intrusion/06-how-it-got-in.png)

7. **Where else** (three acts, the presenter's).
   - **Where:** **Rules and alerts**, *Alert rules*, *Hotlists*; then *Load data*; then *Alerts*.
   - **Do:** before anything loads, search `192.0.2.88`: no result names it. Add `203.0.113.47` and
     `198.51.100.23` to a hotlist. As the data engineer, load the log through *Load data* (a file),
     mapped as `packages/demo_fixtures/cyber_intrusion_recipe.yaml` (two addresses found by value, a
     timed *Communicated with* link).
   - **See:** the log is twelve connections; one is from a fourth host, 192.0.2.88, to 203.0.113.47
     at 02:11. Expect **one hotlist alert, high**, on 203.0.113.47. A high alert closes only by a
     proposal and a second person's approval; the demo has one analyst account, so show that step
     from a slide.

![Cyber intrusion: Rules and alerts. 1: the rules that watch the servers found.](../images/demo/cyber-intrusion/07-where-else.png)

8. **For the board.**
   - **Where:** **Reports**, **Published**.
   - **Do:** open the dossier.
   - **See:** "Harbour Kestrel's Operation Tidewater reached Northmere's plant network", read frozen,
     with its confidence and the gap.

![Cyber intrusion, Reports › Published. 1: the published dossier.](../images/demo/cyber-intrusion/08-for-the-board.png)

The automated walk (`apps/pages/test/walkthroughs/steps/cyber-intrusion.json`, with
`packs/cyber-intrusion.spec.ts`) drives these eight steps up to the presenter's acts, and runs only
where `OSPREY_WALK_PACKS` names the demonstration.

## What to say if asked

- **"Is any of this real?"** No. The addresses are in the ranges set aside for documentation
  (192.0.2.0/24, 198.51.100.0/24 and 203.0.113.0/24), the names end `.example`, and
  `CVE-2099-00001` is a number no real flaw has.
- **"Can we bring our own threat intelligence?"** The case reads STIX 2.1 bundles, the standard
  other tools already speak.
- **"Has the hotlist alert been seen in the product?"** Not yet: it is read from the rules' code,
  `evaluation.py` and `alerts.py`. Say so.
- **"What do we not know?"** There is no image of the gateway; how the first foothold reached it is
  not known; and nobody can say 192.0.2.88 is the last.

## The longer script (about 40 minutes)

The ten minutes first, then:

- step 7 built live in *Load data* over the log (the recipe's two entities and its link, *Verify*,
  publish and run);
- the map of the works;
- the blocklist as a published report;
- *Expand* on each indicator;
- the gaps said aloud: what we do not know (no image of the gateway, how the first foothold reached
  it, whether 192.0.2.88 is the last).
