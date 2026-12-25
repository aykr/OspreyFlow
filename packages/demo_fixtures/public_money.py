"""Public money: a council's counter-fraud demonstration (0.7.7 DEMO-P; D-391; rule 9: synthetic,
in-repo, never real). Fennmere Borough Council paid business recovery grants and pays its suppliers.
One phone number on two grant applications leads, in eight steps, to a ring of nine applicants, a
director spelt three ways, two suppliers owned by one holding company, a grants officer with an
undeclared interest, and invoices split to stay under the council's second-signature limit.

This module is the generator: pure (standard library only, no clock, no environment), drawn from
`random.Random(SEED)`, so the same rows come out on every run. `write_files` writes the files the
data engineer loads through Load data; `public_money_graph` runs them through the committed
recipes. Nothing here is real: every phone number is in Ofcom's drama ranges (07700 900xxx and
0118 496 0xxx), every account number has the check digits `00` (never valid) and a bank code,
"FICT", that does not exist, every company number carries the prefix `ZZ`, and every name is
made up from word lists that `tests/demo_fixtures/test_public_money.py` holds apart from the
other fixtures' lists.

The eight steps and what plants each (the plan is `DEMO_GUIDE.md`'s "Public money" section):

1. A tip-off: `FM-0107` and `FM-0233` both carry 07700 900412 (the second as +44 7700 900412), and
   the tip-off text quotes it.
2. One person, three spellings: the same director in three ring companies, same month and year of
   birth.
3. The network: nine applicants, four bank accounts, one address (Tarnway Yard).
4. Who owns it: two suppliers, each held 100% by a company held 100% by Quillon Tarn Holdings.
5. The person who said yes: the grants officer decided four of the nine, declared "none", and holds
   40% of Quillon Tarn Holdings; the declarations of interest, and the restricted register
   extract that holds his 40%, are marked above the rest.
6. Just under the limit: six invoices from one supplier, each under the £5,000 second-signature
   limit, together £29,500, inside nine days.
7. Never again: next month's invoices carry three more under the limit, to an account of the ring,
   and next month's applications carry one more with 07700 900412.
8. For the board: the money at risk, £81,000 of grants to the nine and £29,500 of invoices.
"""

from __future__ import annotations

import csv
import random
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
from pathlib import Path

SEED = 7707
PACK_ID = "public-money"
DATASET_ID = "public-money"
CASE_NAME = "Public money (synthetic demo)"
COUNCIL = "Fennmere Borough Council"
#: The second signature is needed at or over this amount; the step-6 rule's threshold.
SIGNING_LIMIT = 5000

#: The two numbers: the tip-off's, and a decoy used by one unrelated applicant.
TIP_PHONE = "07700 900412"
TIP_PHONE_ALT = "+44 7700 900412"
DECOY_PHONE = "07700 900418"

#: Invented, in `010_names_to_check.md`.
OFFICER = ("Bartholomew", "Wexcombe-Aird")
DIRECTOR_SPELLINGS = (
    ("Imogen", "Thrale-Quist"),
    ("Imogen", "Thralequist"),
    ("Imogen", "Thrale Quist"),
)
DIRECTOR_BORN = "1979-03-01"  # the register gives month and year; the first stands for the day
HOLDING = "Quillon Tarn Holdings Ltd"
SUPPLIER_RING = ("Vexmoor Gannet Print Ltd", "Tarnway Facilities Ltd")
INTERMEDIATES = ("Hollin Reach Services Ltd", "Marl Fenwick Estates Ltd")
RING_ADDRESS = "Unit 7, Tarnway Yard, Fennmere, FN9 4ZZ"

#: The people who use the demo, by seat (their accounts are the install's; none is Admin).
PEOPLE = {
    "analyst": "Priya Nandakumar-Hale",
    "second analyst": "Ysolde Tessarby-Orlenholt",
    "data engineer": "Tomasz Eddowes-Roy",
    "head of counter-fraud": "Marguerite Lindqvist-Okafor",
}

#: The marking of the declarations of interest and of the restricted register extract (the officer's
#: holding), above everything else the pack loads. A marking is a recipe's, never a row's (D-213).
SENSITIVE = "OFFICIAL-SENSITIVE"

APPLICATIONS = 300
RING_REFS = (42, 107, 158, 189, 233, 251, 267, 281, 296)
#: The four of the nine the officer decided, and the two that carry the tip-off's number.
OFFICER_REFS = (42, 158, 251, 281)
TIP_REFS = (107, 233)
RING_AMOUNT = 9000
RING_ACCOUNT_OF = (1, 1, 1, 2, 2, 3, 3, 4, 4)  # the nine applicants' four accounts, by position
APPROVED, DECLINED, PENDING = 190, 70, 40
PAYMENTS = APPROVED
SUPPLIERS = 40
INVOICES = 120
REGISTER_ROWS = 140  # 139 in the register and the officer's one in the restricted extract
DECLARATIONS = 30
NEXT_APPLICATIONS = 20
NEXT_INVOICES = 8
VEXMOOR_AMOUNTS = (4920, 4880, 4950, 4900, 4940, 4910)  # £29,500, each under the limit
NEXT_SPLIT_AMOUNT = 4950

FILES = {
    "applications": "fm_grant_applications.csv",
    "payments": "fm_grant_payments.csv",
    "suppliers": "fm_suppliers.csv",
    "register": "fm_company_register.csv",
    "register_restricted": "fm_company_register_restricted.csv",
    "declarations": "fm_declarations_of_interest.csv",
    "invoices": "fm_invoices.csv",
    "tip_off": "fm_tip_off.txt",
    "applications_next": "fm_grant_applications_next_month.csv",
    "invoices_next": "fm_invoices_next_month.csv",
}
#: The two files that wait out of Load data's sight until the presenter releases them.
NEXT_MONTH = ("applications_next", "invoices_next")
INCOMING = "incoming"

HEADERS: dict[str, tuple[str, ...]] = {
    "applications": (
        "application_ref",
        "received_on",
        "business_name",
        "company_number",
        "contact_given",
        "contact_family",
        "phone",
        "email",
        "bank_account",
        "address",
        "amount_requested",
        "approver_given",
        "approver_family",
        "decision",
        "decided_on",
    ),  # fmt: skip
    "payments": (
        "payment_ref",
        "application_ref",
        "paid_on",
        "amount",
        "payer_account",
        "payee_account",
    ),  # fmt: skip
    "suppliers": (
        "supplier_ref",
        "name",
        "company_number",
        "contact_given",
        "contact_family",
        "phone",
        "bank_account",
        "address",
        "approved_on",
    ),  # fmt: skip
    "register": (
        "company_number",
        "company_name",
        "incorporated_on",
        "registered_address",
        "person_given",
        "person_family",
        "person_role",
        "percent",
        "person_dob",
        "holder_company",
    ),  # fmt: skip
    "declarations": (
        "officer_given",
        "officer_family",
        "declared_on",
        "declared_interest",
        "companies_named",
        "title",
        "declaration_text",
    ),  # fmt: skip
    "invoices": (
        "invoice_ref",
        "supplier_ref",
        "received_on",
        "amount",
        "approver_1",
        "approver_2",
        "paid_on",
        "payer_account",
        "payee_account",
    ),  # fmt: skip
}
HEADERS["register_restricted"] = HEADERS["register"]
HEADERS["applications_next"] = HEADERS["applications"]
HEADERS["invoices_next"] = HEADERS["invoices"]

_STEMS = (
    "Vask", "Orlen", "Tessar", "Brannoch", "Skelm", "Pennock", "Yarrin", "Corvane", "Dunlock",
    "Esker", "Fallowe", "Gresk", "Harnoch", "Ildrin", "Jessam", "Kellock", "Lorrim", "Marnoch",
    "Nettlen", "Oskerry", "Pardew", "Quenby", "Rendoch", "Sarnock", "Tolmarsh", "Ullen",
    "Vardoch", "Wyncott", "Yelverne", "Zarrick", "Ambrin", "Bellock", "Carrowen", "Drennock",
    "Elmarsh", "Farrock", "Gannoch", "Hollen", "Ivenock", "Kinnoch", "Larrock", "Morvane",
    "Nantock", "Orrel", "Pellock", "Rathnoch", "Sennock", "Torrick", "Urnock", "Vellam",
)  # fmt: skip
_TAILS = (
    "wick", "mere", "ford", "combe", "ley", "holt", "shaw", "by", "thorpe", "worth", "gate",
    "stow", "well", "field",
)  # fmt: skip
_GIVEN = (
    "Alder", "Briony", "Corin", "Delphine", "Emrys", "Fenella", "Gareth", "Hollis", "Imelda",
    "Jory", "Kestrel", "Linnet", "Marlow", "Nell", "Orrin", "Perrin", "Quinlan", "Rowena",
    "Soren", "Tamsin", "Ulric", "Verity", "Wystan", "Zillah", "Anwen", "Bram", "Cerys",
    "Dafydd", "Elowen", "Fintan", "Greer", "Hywel", "Isolde", "Jago", "Kerensa", "Lowen",
    "Merryn", "Ottilie", "Padraig", "Rhiannon", "Siân", "Teague", "Una", "Vaughn", "Wilmot",
)  # fmt: skip
_TRADES = (
    "Cleaning", "Print", "Catering", "Joinery", "Plumbing", "Landscaping", "Bakery", "Signs",
    "Haulage", "Fitness", "Repairs", "Design", "Studio", "Salon", "Cafe", "Glazing", "Textiles",
)  # fmt: skip
_STREETS = ("Road", "Lane", "Close", "Street", "Avenue", "Way", "Row", "Gardens")
_POST = "ABDEFGHJLNPQRSTUWXY"  # never the letters Z, so "ZZ" is the ring's alone
_STAFF_ROLES = ("Grants officer", "Finance")


def iban(n: int) -> str:
    """An account number that cannot be real: check digits 00, bank code FICT."""
    return f"GB00 FICT 9900 0011 2233 {n:04d}"


COUNCIL_ACCOUNT = iban(4400)
RING_ACCOUNTS = tuple(iban(4400 + n) for n in (1, 2, 3, 4))
#: Next month's three split invoices go to the third of the ring's four accounts.
NEXT_SPLIT_ACCOUNT = RING_ACCOUNTS[2]


def company_number(n: int) -> str:
    """`ZZ` and six digits: no real number carries that prefix (the owner checks it)."""
    return f"ZZ{100000 + n:06d}"


@dataclass
class World:
    """Every row of every file, by the key of `FILES`, and what the tests and the guide read."""

    rows: dict[str, list[dict[str, str]]] = field(default_factory=dict)
    tip_off: str = ""
    #: The nine applicants' business names, in the order of `RING_REFS`.
    ring_businesses: list[str] = field(default_factory=list)
    #: Every surname the generator drew, which no other fixture uses.
    surnames: set[str] = field(default_factory=set)
    #: The new application that carries the tip-off's number, next month.
    next_tip_ref: str = ""


class _Pool:
    """Unique invented people, companies, phone numbers and addresses, drawn in a fixed order."""

    def __init__(self, rng: random.Random) -> None:
        self.rng = rng
        self.families: set[str] = set()
        self.names: set[str] = set()
        self.phones: set[str] = {TIP_PHONE, DECOY_PHONE}
        self.addresses: set[str] = {RING_ADDRESS}
        self.accounts = 0

    def person(self) -> tuple[str, str]:
        while True:
            family = self.rng.choice(_STEMS) + self.rng.choice(_TAILS)
            if family not in self.families:
                self.families.add(family)
                return self.rng.choice(_GIVEN), family

    def company(self) -> str:
        while True:
            name = (
                f"{self.rng.choice(_STEMS)}{self.rng.choice(_TAILS)} {self.rng.choice(_TRADES)} Ltd"
            )
            if name not in self.names:
                self.names.add(name)
                return name

    def phone(self) -> str:
        while True:
            n = self.rng.randint(0, 999)
            # 07700 900600 to 900899 are the PID's (`pid_plan._outside_numbers`), so those draws are
            # Reading's drama numbers, 0118 496 0600 to 0899, one for one: no number is both a PID
            # number and a Public money one, and the draws (so the rest of the world) are as before
            # (INT 127).
            number = f"0118 496 0{n:03d}" if 600 <= n < 900 else f"07700 900{n:03d}"
            if number not in self.phones:
                self.phones.add(number)
                return number

    def address(self) -> str:
        while True:
            made = (
                f"{self.rng.randint(1, 140)} {self.rng.choice(_STEMS)}{self.rng.choice(_TAILS)} "
                f"{self.rng.choice(_STREETS)}, Fennmere, FN{self.rng.randint(1, 8)} "
                f"{self.rng.randint(1, 9)}{self.rng.choice(_POST)}{self.rng.choice(_POST)}"
            )
            if made not in self.addresses:
                self.addresses.add(made)
                return made

    def account(self) -> str:
        self.accounts += 1
        return iban(1000 + self.accounts)


def _slug(name: str) -> str:
    return "".join(c for c in name.lower() if c.isalnum())


def _email(given: str, family: str, business: str) -> str:
    return f"{_slug(given)}.{_slug(family)}@{_slug(business)}.example.org"


def _day(start: date, offset: int) -> str:
    return (start + timedelta(days=offset)).isoformat()


def _stamp(day: date, rng: random.Random) -> str:
    return datetime(day.year, day.month, day.day, rng.randint(9, 16), rng.choice((5, 20, 35, 50))
                    ).strftime("%Y-%m-%dT%H:%M:%SZ")  # fmt: skip


def _application(
    ref: int,
    pool: _Pool,
    *,
    business: str,
    number: str,
    contact: tuple[str, str],
    phone: str,
    account: str,
    address: str,
    amount: int,
    decision: str,
    approver: tuple[str, str],
    received: date,
    decided: date | None,
) -> dict[str, str]:
    return {
        "application_ref": f"FM-{ref:04d}",
        "received_on": received.isoformat(),
        "business_name": business,
        "company_number": number,
        "contact_given": contact[0],
        "contact_family": contact[1],
        "phone": phone,
        "email": _email(contact[0], contact[1], business),
        "bank_account": account,
        "address": address,
        "amount_requested": str(amount),
        "approver_given": approver[0] if decision != "pending" else "",
        "approver_family": approver[1] if decision != "pending" else "",
        "decision": decision,
        "decided_on": decided.isoformat() if decided is not None else "",
    }


def generate() -> World:
    """The whole world, once: every file's rows, the tip-off, and what the steps stand on."""
    rng = random.Random(SEED)
    pool = _Pool(rng)
    world = World()
    officers = [pool.person() for _ in range(3)]
    finance = [pool.person() for _ in range(4)]
    numbers = iter(range(1, 10_000))

    # --- the applications (steps 1, 3, 5) ----------------------------------------------------
    start = date(2026, 6, 1)
    ring_position = {ref: i for i, ref in enumerate(RING_REFS)}
    decisions = ["approved"] * (APPROVED - len(RING_REFS)) + ["declined"] * DECLINED
    decisions += ["pending"] * PENDING
    rng.shuffle(decisions)
    ordinary = iter(decisions)
    applications: list[dict[str, str]] = []
    businesses: dict[str, tuple[str, str]] = {}  # business -> (company number, decision)
    for ref in range(1, APPLICATIONS + 1):
        received = start + timedelta(days=round(60 * (ref - 1) / (APPLICATIONS - 1)))
        decided_after = timedelta(days=rng.randint(3, 14))
        if ref in ring_position:
            i = ring_position[ref]
            business = pool.company()
            world.ring_businesses.append(business)
            decision, amount = "approved", RING_AMOUNT
            approver = OFFICER if ref in OFFICER_REFS else officers[i % len(officers)]
            phone = TIP_PHONE_ALT if ref == 233 else TIP_PHONE if ref == 107 else pool.phone()
            account, address = RING_ACCOUNTS[RING_ACCOUNT_OF[i] - 1], RING_ADDRESS
        else:
            business = pool.company()
            decision = next(ordinary)
            amount = rng.choice(range(2500, 7751, 250))
            approver = officers[ref % len(officers)]
            phone = DECOY_PHONE if ref == 77 else pool.phone()
            account, address = pool.account(), pool.address()
        number = company_number(next(numbers))
        businesses[business] = (number, decision)
        applications.append(
            _application(
                ref,
                pool,
                business=business,
                number=number,
                contact=pool.person(),
                phone=phone,
                account=account,
                address=address,
                amount=amount,
                decision=decision,
                approver=approver,
                received=received,
                decided=None if decision == "pending" else received + decided_after,
            )
        )
    world.rows["applications"] = applications
    world.surnames.update(pool.families)

    # --- the payments: one per approved application, from the council's account ----------------
    payments: list[dict[str, str]] = []
    for row in applications:
        if row["decision"] != "approved":
            continue
        paid = date.fromisoformat(row["decided_on"]) + timedelta(days=rng.randint(2, 9))
        payments.append(
            {
                "payment_ref": f"PAY-{len(payments) + 1:04d}",
                "application_ref": row["application_ref"],
                "paid_on": _stamp(paid, rng),
                "amount": row["amount_requested"],
                "payer_account": COUNCIL_ACCOUNT,
                "payee_account": row["bank_account"],
            }
        )
    payments.sort(key=lambda p: p["paid_on"])
    for n, row in enumerate(payments, 1):
        row["payment_ref"] = f"PAY-{n:04d}"
    world.rows["payments"] = payments

    # --- the suppliers (step 4) and their invoices (step 6) ------------------------------------
    suppliers: list[dict[str, str]] = []
    supplier_accounts: dict[str, str] = {}
    supplier_numbers: dict[str, str] = {}

    def supplier(name: str, account: str, address: str, approved: str) -> None:
        given, family = pool.person()
        ref = f"SUP-{len(suppliers) + 1:03d}"
        number = company_number(next(numbers) if name not in INTERMEDIATES else 900)
        supplier_numbers[name] = number
        supplier_accounts[ref] = account
        suppliers.append(
            {
                "supplier_ref": ref, "name": name, "company_number": number,
                "contact_given": given, "contact_family": family, "phone": pool.phone(),
                "bank_account": account, "address": address, "approved_on": approved,
            }
        )  # fmt: skip

    background = [pool.company() for _ in range(SUPPLIERS - len(SUPPLIER_RING))]
    for n, name in enumerate(background):
        supplier(name, pool.account(), pool.address(), _day(date(2024, 4, 1), 11 * n))
    supplier(SUPPLIER_RING[0], iban(4501), "Unit 2, Gannet Works, Fennmere, FN3 7QX", "2026-03-02")
    supplier(SUPPLIER_RING[1], iban(4502), "Unit 4, Tarnway Yard, Fennmere, FN9 4ZY", "2026-03-16")
    world.rows["suppliers"] = suppliers
    by_name = {s["name"]: s for s in suppliers}

    invoices: list[dict[str, str]] = []

    def invoice(
        sup: dict[str, str], amount: int, received: date, store: list[dict[str, str]]
    ) -> None:
        paid = received + timedelta(days=6)
        second = rng.choice(finance) if amount >= SIGNING_LIMIT else None
        first = rng.choice(finance)
        store.append(
            {
                "invoice_ref": f"INV-{len(store) + 1:04d}", "supplier_ref": sup["supplier_ref"],
                "received_on": received.isoformat(), "amount": str(amount),
                "approver_1": f"{first[0]} {first[1]}",
                "approver_2": f"{second[0]} {second[1]}" if second else "",
                "paid_on": _stamp(paid, rng), "payer_account": COUNCIL_ACCOUNT,
                "payee_account": sup["bank_account"],
            }
        )  # fmt: skip

    # Background: each supplier's invoices are 24 days apart, so none is ever three in 14 days.
    slots = INVOICES - len(VEXMOOR_AMOUNTS) - 3
    for slot in range(slots):
        sup = by_name[background[slot % len(background)]]
        received = date(2026, 8, 17) + timedelta(days=24 * (slot // len(background)) + slot % 12)
        big = rng.random() < 0.12
        amount = rng.randrange(5200, 9801, 100) if big else rng.randrange(950, 4851, 50)
        invoice(sup, amount, received, invoices)
    # Tarnway Facilities: three ordinary invoices, over the limit and signed twice.
    for received, amount in ((date(2026, 7, 6), 6200), (date(2026, 8, 24), 5400),
                             (date(2026, 10, 19), 7100)):  # fmt: skip
        invoice(by_name[SUPPLIER_RING[1]], amount, received, invoices)
    # Step 6: six from Vexmoor Gannet Print, 5 to 13 October, each under the limit.
    for received, amount in zip(
        (date(2026, 10, d) for d in (5, 6, 8, 9, 12, 13)), VEXMOOR_AMOUNTS, strict=True
    ):
        invoice(by_name[SUPPLIER_RING[0]], amount, received, invoices)
    invoices.sort(key=lambda r: r["paid_on"])
    for n, row in enumerate(invoices, 1):
        row["invoice_ref"] = f"INV-{n:04d}"
    world.rows["invoices"] = invoices

    # --- the register (steps 2, 4, 5) ----------------------------------------------------------
    register: list[dict[str, str]] = []

    def reg(
        number: str, name: str, address: str, *, person: tuple[str, str] | None = None,
        role: str = "holder", percent: str = "100", born: str = "", holder_company: str = "",
        incorporated: str = "2019-01-01", into: list[dict[str, str]] | None = None,
    ) -> None:  # fmt: skip
        (register if into is None else into).append(
            {
                "company_number": number, "company_name": name, "incorporated_on": incorporated,
                "registered_address": address,
                "person_given": person[0] if person else "",
                "person_family": person[1] if person else "",
                "person_role": role if person else "company_holder", "percent": percent,
                "person_dob": born, "holder_company": holder_company,
            }
        )  # fmt: skip

    def born() -> str:
        return f"{rng.randint(1958, 1991)}-{rng.randint(1, 12):02d}-01"

    spelled = {2: 0, 5: 1, 8: 2}  # the ring applicants (by position) the director's spellings own
    for i, business in enumerate(world.ring_businesses):
        row = applications[RING_REFS[i] - 1]
        who = DIRECTOR_SPELLINGS[spelled[i]] if i in spelled else pool.person()
        dob = DIRECTOR_BORN if i in spelled else born()
        for role in ("director", "holder"):
            reg(row["company_number"], business, RING_ADDRESS, person=who, role=role, born=dob)
    for sup in suppliers:
        name = sup["name"]
        if name in SUPPLIER_RING:
            continue
        who = pool.person()
        dob = born()
        for role in ("director", "holder"):
            reg(sup["company_number"], name, sup["address"], person=who, role=role, born=dob)
    quillon, mid_numbers = (
        company_number(900 + 9),
        [company_number(900 + 1), company_number(900 + 2)],
    )
    for name, intermediate, number in zip(SUPPLIER_RING, INTERMEDIATES, mid_numbers, strict=True):
        sup = by_name[name]
        reg(sup["company_number"], name, sup["address"], person=pool.person(), role="director",
            born=born())  # fmt: skip
        reg(sup["company_number"], name, sup["address"], holder_company=intermediate)
        reg(number, intermediate, "Suite 3, Fennmere Chambers, Fennmere, FN1 1AB",
            person=pool.person(), role="director", born=born())  # fmt: skip
        reg(number, intermediate, "Suite 3, Fennmere Chambers, Fennmere, FN1 1AB",
            holder_company=HOLDING)  # fmt: skip
    chambers = "Suite 3, Fennmere Chambers, Fennmere, FN1 1AB"
    owner = pool.person()
    reg(quillon, HOLDING, chambers, person=owner, role="director", born=born())
    reg(quillon, HOLDING, chambers, person=owner, role="holder", percent="60", born=born())
    restricted: list[dict[str, str]] = []
    reg(quillon, HOLDING, chambers, person=OFFICER, role="holder", percent="40",
        born="1971-08-01", into=restricted)  # fmt: skip
    # Padding: ordinary applicants that are companies, one holder row each, to the file's size.
    fill = [r for r in applications if r["business_name"] not in world.ring_businesses]
    for row in fill:
        if len(register) >= REGISTER_ROWS - 1:
            break
        who = pool.person()
        reg(row["company_number"], row["business_name"], row["address"], person=who, born=born())
    assert len(register) + len(restricted) == REGISTER_ROWS, len(register)
    world.rows["register"] = register
    world.rows["register_restricted"] = restricted
    # The register's own companies: numbers for the suppliers' owners match theirs.
    for row in register:
        if row["company_name"] in INTERMEDIATES:
            row["company_number"] = mid_numbers[INTERMEDIATES.index(row["company_name"])]

    # --- the declarations of interest (step 5) -------------------------------------------------
    declarations: list[dict[str, str]] = []

    def declare(who: tuple[str, str], interest: str, named: str, when: str) -> None:
        text = f"Declaration of interest by {who[0]} {who[1]}, {when}. {interest}" + (
            f" Companies named: {named}." if named else ""
        )
        declarations.append(
            {
                "officer_given": who[0], "officer_family": who[1], "declared_on": when,
                "declared_interest": interest, "companies_named": named,
                "title": f"Declaration of interest: {who[0]} {who[1]}, {when}",
                "declaration_text": text,
            }
        )  # fmt: skip

    declare(OFFICER, "None.", "", "2026-04-06")
    for who in officers:
        declare(who, "None.", "", "2026-04-07")
    interests = ("Governor of a local primary school.", "None.", "Member of a cycling club.",
                 "None.", "Trustee of a village hall.", "None.")  # fmt: skip
    while len(declarations) < DECLARATIONS:
        who = pool.person()
        declare(who, interests[len(declarations) % len(interests)], "",
                _day(date(2026, 4, 6), len(declarations) % 20))  # fmt: skip
    world.rows["declarations"] = declarations
    world.surnames.update(pool.families)

    # --- the tip-off (step 1) ------------------------------------------------------------------
    world.tip_off = (
        f"To: counter-fraud mailbox, {COUNCIL} (synthetic demonstration)\n"
        "Date: 14 September 2026\n"
        "Subject: Business recovery grant, something is not right\n\n"
        "I would rather not give my name. I work near Tarnway Yard. Over the summer several small "
        "firms there have been paid the council's business recovery grant, and when I rang the "
        f"number they gave, {TIP_PHONE}, the same man answered for three different firms. He said "
        "he was just helping them with the forms. Two of them are not trading at all as far as I "
        "can see. I think the same people are behind them. Please look into it before more money "
        "goes out.\n"
    )

    # --- next month (step 7) -------------------------------------------------------------------
    nxt: list[dict[str, str]] = []
    first_new = APPLICATIONS + 1
    for n in range(NEXT_APPLICATIONS):
        ref = first_new + n
        received = date(2026, 11, 2) + timedelta(days=n)
        tip = n == NEXT_APPLICATIONS - 1
        business, number = pool.company(), company_number(next(numbers))
        nxt.append(
            _application(
                ref,
                pool,
                business=business,
                number=number,
                contact=pool.person(),
                phone=TIP_PHONE if tip else pool.phone(),
                account=pool.account(),
                address=pool.address(),
                amount=6000 if tip else rng.choice(range(2500, 7751, 250)),
                decision="pending",
                approver=("", ""),
                received=received,
                decided=None,
            )
        )
        if tip:
            world.next_tip_ref = nxt[-1]["application_ref"]
    world.rows["applications_next"] = nxt

    nxt_inv: list[dict[str, str]] = []
    twin = {"supplier_ref": "", "payee": NEXT_SPLIT_ACCOUNT}
    for received in (date(2026, 11, 3), date(2026, 11, 4), date(2026, 11, 6)):
        nxt_inv.append(
            {
                "invoice_ref": f"INV-N{len(nxt_inv) + 1:03d}", "supplier_ref": twin["supplier_ref"],
                "received_on": received.isoformat(), "amount": str(NEXT_SPLIT_AMOUNT),
                "approver_1": f"{finance[0][0]} {finance[0][1]}", "approver_2": "",
                "paid_on": _stamp(received + timedelta(days=6), rng),
                "payer_account": COUNCIL_ACCOUNT, "payee_account": twin["payee"],
            }
        )  # fmt: skip
    for k in range(NEXT_INVOICES - 3):
        sup = by_name[background[10 + k]]
        received = date(2026, 11, 9) + timedelta(days=3 * k)
        invoice(sup, rng.randrange(1200, 4101, 50), received, nxt_inv)
        nxt_inv[-1]["invoice_ref"] = f"INV-N{len(nxt_inv):03d}"
    world.rows["invoices_next"] = nxt_inv
    return world


def write_files(folder: Path, world: World | None = None) -> list[Path]:
    """The pack's files, byte for byte the same each run: the first load's six and the tip-off in
    `folder`, next month's two under `folder/incoming/` until they are released."""
    built = world or generate()
    written: list[Path] = []
    for key, name in FILES.items():
        where = folder / (INCOMING if key in NEXT_MONTH else "") / name
        where.parent.mkdir(parents=True, exist_ok=True)
        if key == "tip_off":
            where.write_text(built.tip_off, encoding="utf-8", newline="\n")
        else:
            with where.open("w", encoding="utf-8", newline="") as handle:
                writer = csv.DictWriter(handle, fieldnames=HEADERS[key], lineterminator="\n")
                writer.writeheader()
                writer.writerows(built.rows[key])
        written.append(where)
    return written


def walk_expectations(world: World | None = None) -> dict[str, object]:
    """What the walkthrough's steps expect to see, from the generated rows, so the steps file
    (`apps/pages/test/walkthroughs/steps/public-money.json`) is held to the generator by a test."""
    built = world or generate()
    apps = built.rows["applications"]
    tip = [r for r in apps if r["phone"] in (TIP_PHONE, TIP_PHONE_ALT)]
    holding = built.rows["register_restricted"][0]
    return {
        "tip_phone": TIP_PHONE,
        "tip_contacts": [f"{r['contact_given']} {r['contact_family']}" for r in tip],
        "tip_title": "Tip-off received 14 September 2026",
        "spellings": [f for _, f in DIRECTOR_SPELLINGS],
        "ring_address": RING_ADDRESS,
        "ring_businesses": built.ring_businesses,
        "suppliers": list(SUPPLIER_RING),
        "holding": HOLDING,
        "holding_percent": holding["percent"],
        "officer": f"{OFFICER[0]} {OFFICER[1]}",
        "officer_approvals": len([r for r in apps if r["approver_family"] == OFFICER[1]]),
        "declaration_title_start": f"Declaration of interest: {OFFICER[0]} {OFFICER[1]}",
        "vexmoor_invoices": len(VEXMOOR_AMOUNTS),
        "vexmoor_total": sum(VEXMOOR_AMOUNTS),
        "grants_at_risk": RING_AMOUNT * len(RING_REFS),
    }
