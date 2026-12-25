"""The `cyber-intrusion` pack's story (DEMO-C, 0.7.7): how the intruder got in, who was
phished, which machines the plant's operators call what, and the next day's firewall log.

**A second bundle part, and the first stays byte for byte** (the adviser's answer 1).
`cyber_intrusion.py` is unchanged and its golden hash with it; this module adds the objects the
story needs as a second
STIX 2.1 bundle that refers to the first's objects by id, and the graph those objects make. Same
namespace, same fixed times, so it is as deterministic as the first.

**What is added, all fictional, all inside the existing ontology (no new type, edge or route).**
- the phished engineer, Ottoline Ferrand-Wyke (STIX `identity`, an individual; a `Person`);
- the works, Ashgrove treatment works (STIX `location`; a `Location`);
- the remote-access flaw (STIX `vulnerability`, `CVE-2099-00001`, a year no real identifier has; a
  `Vulnerability`);
- the phishing email (STIX `email-message` and `email-addr`, seen in an `observed-data`; a
  `Document` and two email `Endpoint`s), and an indicator for its sender that indicates the
  campaign;
- three asset-register notes (STIX `note`) that name the victim's three hosts: ENG-WS-14,
  HIST-01 and GW-CTRL-02. **The core's `Device` has no name property**, and the store refuses a
  property a type
  does not declare, so the hosts stay the `Endpoint`s part one made and each note is a `Document`
  they are `MENTIONED_IN`; the engineer `USES` the workstation.
- the pack has no "exploits" or "delivers" edge, so the malware `TARGETS` the flaw (both ends
  allowed by `stix.yaml`).

**The next day's firewall log** (`northmere_firewall_next_day.csv`, made here so a test holds the
file to the generator): twelve connections on 7 March, eleven ordinary and one from a fourth
host, 192.0.2.88, to the first command-and-control server at 02:11. Loaded through Load data with
`cyber_intrusion_recipe.yaml` it writes `COMMUNICATED_WITH` between endpoints, the same shape the
Ledger's recipe writes `TRANSACTED` in, and finds the server by its address.

Every address is in an RFC 5737 range and every domain under `.example`. Nothing is real (rule 9).
"""

from __future__ import annotations

import csv
import io
import json
from typing import Any

from schemas.domain import Edge, Node

from .cyber_intrusion import (
    ACTOR,
    CAMPAIGN,
    CREATED,
    MALWARE,
    SERVERS,
    CyberGraph,
    _edge,
    _node,
    _relationship,
    _sdo,
    node_id,
    stix_id,
)
from .cyber_intrusion import graph as first_graph

ENGINEER = "Ottoline Ferrand-Wyke"
WORKS = "Ashgrove treatment works"
WORKS_SHORT = "Ashgrove"
FLAW = "Remote gateway flaw (synthetic)"
CVE = "CVE-2099-00001"
PHISH_FROM = "licensing@cdn-sync.tidewater.example"
PHISH_TO = "o.ferrand-wyke@northmere-water.example"
PHISH_SUBJECT = "Remote gateway licence expires today: renew to keep plant access (synthetic)"
PHISH_SENT = "2026-03-02T16:52:00Z"
PHISH_MESSAGE_ID = "<20260302165200.0001@cdn-sync.tidewater.example>"
#: The three named hosts: (name, address, what it is), in the order the plant lists them.
HOSTS = (
    ("ENG-WS-14", "192.0.2.14", "engineering workstation, used by Ottoline Ferrand-Wyke"),
    ("HIST-01", "192.0.2.31", "process historian"),
    ("GW-CTRL-02", "192.0.2.57", "control gateway to the plant network"),
)
SERVERS_WATCHED = SERVERS
#: The one line the guide's section must say about the actor.
ACTOR_LINE = ACTOR

ODD_HOST = "192.0.2.88"
ODD_AT = "2026-03-07T02:11:00Z"
LOG_COLUMNS = ("source_ip", "destination_ip", "seen_at", "duration_s")
#: Ordinary traffic that day: (source, destination, time, seconds). None reaches a watched server.
_ORDINARY = (
    ("192.0.2.20", "198.51.100.200", "2026-03-07T08:02:00Z", "31"),
    ("192.0.2.21", "198.51.100.200", "2026-03-07T08:15:00Z", "12"),
    ("192.0.2.22", "198.51.100.201", "2026-03-07T09:40:00Z", "95"),
    ("192.0.2.23", "203.0.113.200", "2026-03-07T10:05:00Z", "7"),
    ("192.0.2.40", "198.51.100.201", "2026-03-07T11:30:00Z", "44"),
    ("192.0.2.20", "203.0.113.201", "2026-03-07T13:12:00Z", "18"),
    ("192.0.2.21", "203.0.113.200", "2026-03-07T14:47:00Z", "26"),
    ("192.0.2.22", "198.51.100.200", "2026-03-07T15:20:00Z", "63"),
    ("192.0.2.23", "198.51.100.201", "2026-03-07T16:01:00Z", "9"),
    ("192.0.2.40", "203.0.113.201", "2026-03-07T17:33:00Z", "21"),
    ("192.0.2.40", "198.51.100.200", "2026-03-07T18:10:00Z", "15"),
)
LOG_ROWS = len(_ORDINARY) + 1

#: The worked example the case opens on (`scripts/seed_cyber_examples.py`).
PURPOSE = (
    "At 02:14 on 3 March an engineering workstation at the Ashgrove treatment works called an "
    "address nobody knows. Who is behind it, how did they get in, and how far have they reached?"
)
QUESTION = (
    "Whose servers did the engineering workstation call at 02:14, and which other machines "
    "has the same actor reached?"
)
HYPOTHESIS = "Harbour Kestrel's Operation Tidewater reached Northmere's plant network"
CONCLUSION = (
    "Harbour Kestrel's backdoor BRINELOADER reached the engineering workstation, the historian and "
    "the control gateway, by a phishing email to Ottoline Ferrand-Wyke. Block both servers and "
    "hunt for the indicators. We do not know what the gateway was used for: no forensic image of "
    "it has been taken.",
    "highly likely",
)
RESULT_COMMENT = (
    "The route from the workstation to the actor runs through the malware and the campaign."
)
CLOSED_AS = "supported"


def _sco(kind: str, key: str, **fields: Any) -> dict[str, Any]:
    return {"type": kind, "spec_version": "2.1", "id": stix_id(kind, key), **fields}


def _host_ref(address: str) -> str:
    """The host's address object, as part one made it (`stix_id("ipv4-addr", host)`)."""
    return stix_id("ipv4-addr", address)


def stix_objects() -> list[dict[str, Any]]:
    """Every object of the second part, in a fixed order."""
    from .cyber_intrusion import stix_objects as first

    held = {o["id"]: o for o in first()}
    campaign = held[stix_id("campaign", CAMPAIGN)]
    malware = held[stix_id("malware", MALWARE)]
    engineer = _sdo("identity", ENGINEER, name=ENGINEER, identity_class="individual",
                    sectors=["utilities"])  # fmt: skip
    works = _sdo("location", WORKS, name=WORKS, country="GB",
                 description="A fictional treatment works, invented for the demonstration.",
    )  # fmt: skip
    flaw = _sdo(
        "vulnerability", FLAW, name=FLAW,
        external_references=[{"source_name": "cve", "external_id": CVE}],
    )  # fmt: skip
    sender = _sco("email-addr", PHISH_FROM, value=PHISH_FROM)
    recipient = _sco("email-addr", PHISH_TO, value=PHISH_TO, display_name=ENGINEER)
    message = _sco(
        "email-message", PHISH_MESSAGE_ID, is_multipart=False, date=PHISH_SENT,
        from_ref=sender["id"], to_refs=[recipient["id"]], subject=PHISH_SUBJECT,
        message_id=PHISH_MESSAGE_ID,
    )  # fmt: skip
    seen = _sdo(
        "observed-data", f"email:{PHISH_MESSAGE_ID}", first_observed=PHISH_SENT,
        last_observed=PHISH_SENT, number_observed=1,
        object_refs=[message["id"], sender["id"], recipient["id"]],
    )  # fmt: skip
    indicator = _sdo(
        "indicator", f"email-addr:{PHISH_FROM}", name=f"Phishing sender: {PHISH_FROM}",
        pattern=f"[email-addr:value = '{PHISH_FROM}']", pattern_type="stix",
        indicator_types=["malicious-activity"], valid_from=CREATED,
    )  # fmt: skip
    notes = [
        _sdo(
            "note",
            name,
            abstract=name,
            content=f"{name} ({address}): {what}, {WORKS}.",
            object_refs=[
                _host_ref(address),
                works["id"],
                *([engineer["id"]] if name == "ENG-WS-14" else []),
            ],
        )  # fmt: skip
        for name, address, what in HOSTS
    ]
    relationships = [
        _relationship("targets", campaign, engineer),
        _relationship("targets", malware, flaw),
        _relationship("indicates", indicator, campaign),
    ]
    return [
        engineer,
        works,
        flaw,
        sender,
        recipient,
        message,
        seen,
        indicator,
        *notes,
        *relationships,
    ]


def bundle() -> dict[str, Any]:
    return {"type": "bundle", "id": stix_id("bundle", f"{CAMPAIGN}: how it got in"),
            "objects": stix_objects()}  # fmt: skip


def bundle_json() -> str:
    """The second part as JSON, keys sorted: what its golden test hashes."""
    return json.dumps(bundle(), sort_keys=True, indent=2, ensure_ascii=False) + "\n"


def _email_endpoint(value: str) -> Node:
    return _node(
        "Endpoint", stix_id("endpoint", value),
        {"value_raw": value, "value_normalised": value, "endpoint_kind": "email"},
    )  # fmt: skip


def graph() -> CyberGraph:
    """What the second part adds to the graph: new nodes and links only (the hosts and the campaign
    are part one's, referred to by their ids)."""
    objects = {o["id"]: o for o in stix_objects()}
    nodes: dict[str, Node] = {}
    edges: list[Edge] = []

    def add(node: Node) -> str:
        nodes.setdefault(node.id, node)
        return node.id

    campaign = node_id(stix_id("campaign", CAMPAIGN))
    malware = node_id(stix_id("malware", MALWARE))
    for stix, obj in objects.items():
        if obj["type"] == "identity":
            given, _, family = obj["name"].partition(" ")
            add(_node("Person", stix, {"family_name": family, "given_names": given}))
        elif obj["type"] == "location":
            add(_node("Location", stix, {"name": obj["name"]}))
        elif obj["type"] == "vulnerability":
            add(_node("Vulnerability", stix, {"name": obj["name"], "cve": CVE}))
    person = node_id(stix_id("identity", ENGINEER))
    works = node_id(stix_id("location", WORKS))
    flaw = node_id(stix_id("vulnerability", FLAW))
    edges.append(_edge("TARGETS", campaign, person))
    edges.append(_edge("TARGETS", malware, flaw))
    # The phishing email: a document, its two addresses mentioned in it, the mailbox hers.
    seen = next(o for o in objects.values() if o["type"] == "observed-data")
    message = next(o for o in objects.values() if o["type"] == "email-message")
    email = add(_node("Document", seen["id"], {"title": message["subject"], "sent_at": PHISH_SENT,
                                               "message_id": PHISH_MESSAGE_ID}))  # fmt: skip
    sender, mailbox = add(_email_endpoint(PHISH_FROM)), add(_email_endpoint(PHISH_TO))
    edges += [_edge("MENTIONED_IN", sender, email), _edge("MENTIONED_IN", mailbox, email),
              _edge("USES", person, mailbox), _edge("INDICATES", sender, campaign)]  # fmt: skip
    indicator = next(o for o in objects.values() if o["type"] == "indicator")
    pattern = add(_node("Document", indicator["id"], {"title": indicator["pattern"]}))
    edges.append(_edge("INDICATES", pattern, campaign))
    # The asset register: each host named, the works mentioned, the engineer using her workstation.
    addresses = {_host_ref(address): address for _n, address, _w in HOSTS}
    for note in (o for o in objects.values() if o["type"] == "note"):
        document = add(_node("Document", note["id"], {"title": note["content"]}))
        for ref in note["object_refs"]:
            if ref in addresses:
                host = host_node_id(addresses[ref])
                edges.append(_edge("MENTIONED_IN", host, document))
                if person in [
                    node_id(r) for r in note["object_refs"] if r.startswith("identity--")
                ]:
                    edges.append(_edge("USES", person, host))
        edges.append(_edge("MENTIONED_IN", works, document))
    return CyberGraph(nodes=list(nodes.values()), edges=edges)


def host_node_id(address: str) -> str:
    """The id part one gave a host's endpoint: what a link to it must name."""
    return node_id(stix_id("endpoint", address))


def all_nodes_and_edges() -> CyberGraph:
    """Part one's graph and part two's, together: what the seed writes."""
    one, two = first_graph(), graph()
    return CyberGraph(nodes=[*one.nodes, *two.nodes], edges=[*one.edges, *two.edges])


def firewall_log_text() -> str:
    """The next day's log, as the CSV file holds it (LF line ends, no BOM)."""
    out = io.StringIO()
    writer = csv.writer(out, lineterminator="\n")
    writer.writerow(LOG_COLUMNS)
    for row in sorted([*_ORDINARY, (ODD_HOST, SERVERS[0][1], ODD_AT, "48")], key=lambda r: r[2]):
        writer.writerow(row)
    return out.getvalue()
