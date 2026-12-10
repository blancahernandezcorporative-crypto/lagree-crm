"""
Generates the synthetic data for the Lagree CRM.

EVERYTHING IS INVENTED: randomly combined names, emails on domains reserved for
examples (example.com / example.net / example.org, RFC 2606) and randomly
generated mobile numbers. No value comes from a real person.

The business is in Madrid, so the source systems produce Spanish-looking data
(names, "sí"/"no" answers, café product names). That is deliberate: this is
what the raw exports of such a business would look like.

Produces four CSV files (one per source, as each system would "deliver" them)
with deliberately injected defects, plus the ground truth used to check
whether identity resolution gets it right:

  data/bookings.csv         booking app: one row per class booking
  data/packs.csv            booking app: one row per pack purchase
  data/cafe.csv             café till: one row per ticket
  data/trial.csv            trial-class form
  data/ground_truth/row_to_person.csv   which real person is behind each row
  data/ground_truth/GROUND_TRUTH.md     injected defects and how many of each

Usage:  python3 scripts/generate_data.py
Deterministic (fixed seed): running it twice gives the same files.
"""

import csv
import os
import random
import unicodedata
from datetime import date, datetime, timedelta

random.seed(42)

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
GT = os.path.join(DATA, "ground_truth")
os.makedirs(GT, exist_ok=True)

START = date(2024, 6, 1)
TODAY = date(2026, 12, 9)

FIRST_F = ["María", "Lucía", "Paula", "Carmen", "Sofía", "Marta", "Laura", "Elena", "Ana",
           "Cristina", "Alba", "Irene", "Claudia", "Beatriz", "Patricia", "Inés", "Teresa",
           "Natalia", "Andrea", "Raquel", "Silvia", "Rocío", "Begoña", "Almudena", "Cayetana",
           "Pilar", "Mercedes", "Victoria", "Julia", "Carlota", "Olivia", "Martina", "Noelia",
           "Lorena", "Mónica", "Nuria", "Ángela", "Sara", "Eva", "Macarena", "Leticia", "Ainhoa"]
FIRST_M = ["Javier", "Álvaro", "Pablo", "Diego", "Jaime", "Gonzalo", "Íñigo", "Borja",
           "Alejandro", "Miguel", "Carlos", "Ignacio", "Fernando", "Rodrigo"]
SURNAMES = ["García", "Fernández", "González", "Rodríguez", "López", "Martínez", "Sánchez",
            "Pérez", "Gómez", "Martín", "Jiménez", "Ruiz", "Hernández", "Díaz", "Moreno",
            "Muñoz", "Álvarez", "Romero", "Alonso", "Gutiérrez", "Navarro", "Torres",
            "Domínguez", "Vázquez", "Ramos", "Gil", "Ramírez", "Serrano", "Blanco", "Molina",
            "Morales", "Suárez", "Ortega", "Delgado", "Castro", "Ortiz", "Rubio", "Marín",
            "Sanz", "Núñez", "Iglesias", "Medina", "Garrido", "Cortés", "Castillo", "Santos",
            "Lozano", "Guerrero", "Cano", "Prieto", "Méndez", "Calvo", "Gallego", "Vidal",
            "León", "Márquez", "Herrera", "Peña", "Cabrera", "Campos", "Vega", "Fuentes",
            "Carrasco", "Caballero", "Reyes", "Nieto", "Aguilar", "Pascual", "Herrero",
            "Lorenzo", "Montero", "Hidalgo", "Ibáñez", "Ferrer", "Durán", "Benítez", "Mora",
            "Vicente", "Vargas", "Arias", "Carmona", "Crespo", "Román", "Pastor", "Soto",
            "Velasco", "Moya", "Soler", "Parra", "Esteban", "Bravo", "Gallardo", "Rojas"]
DOMAINS = ["example.com", "example.net", "example.org"]

MENU = [("Espresso", 1.80), ("Cortado", 2.00), ("Flat white", 3.20), ("Cappuccino", 3.00),
        ("Matcha latte", 4.20), ("Iced matcha", 4.50), ("Chai latte", 3.80), ("Cold brew", 3.50),
        ("Tostada de aguacate", 6.50), ("Bowl de açaí", 7.90), ("Croissant", 2.50),
        ("Banana bread", 3.20), ("Zumo verde", 4.80), ("Agua", 1.50)]

PACKS = {5: (95.0, 60), 10: (170.0, 90), 20: (300.0, 180)}  # classes: (price EUR, days valid)

# Log of injected defects (written to GROUND_TRUTH.md)
defects = {}


def bump(key, n=1):
    defects[key] = defects.get(key, 0) + n


def ascii_lower(s):
    return "".join(c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn").lower()


# ---------------------------------------------------------------------------
# Real (hidden) people. Each has a person_id that the app NEVER sees.
# ---------------------------------------------------------------------------

used_names, used_mobiles, used_emails = set(), set(), set()
people = {}


def new_mobile():
    while True:
        m = random.choice("67") + "".join(random.choice("0123456789") for _ in range(8))
        if m not in used_mobiles:
            used_mobiles.add(m)
            return m


def new_person(group, first=None, last=None):
    pid = f"P{len(people) + 1:04d}"
    if first is None:
        while True:
            first = random.choice(FIRST_F) if random.random() < 0.85 else random.choice(FIRST_M)
            last = f"{random.choice(SURNAMES)} {random.choice(SURNAMES)}"
            if (first, last) not in used_names:
                break
    used_names.add((first, last))
    while True:
        local = f"{ascii_lower(first)}.{ascii_lower(last.split()[0])}{random.randint(1, 99)}"
        email = f"{local}@{random.choice(DOMAINS)}"
        if email not in used_emails:
            used_emails.add(email)
            break
    p = {"pid": pid, "group": group, "first": first, "last": last, "email": email,
         "mobile": new_mobile(), "phone_style": random.choice(PHONE_STYLES),
         "consent": random.random() < 0.65}
    people[pid] = p
    return p


PHONE_STYLES = ["plain", "spaced", "plus", "plus_spaced", "dashed", "zeros"]


def fmt_phone(m, style):
    if style == "plain":
        return m
    if style == "spaced":
        return f"{m[:3]} {m[3:5]} {m[5:7]} {m[7:]}"
    if style == "plus":
        return f"+34{m}"
    if style == "plus_spaced":
        return f"+34 {m[:3]} {m[3:6]} {m[6:]}"
    if style == "dashed":
        return f"{m[:3]}-{m[3:6]}-{m[6:]}"
    return f"0034{m}"


def messy_email(e):
    """How people actually type it: capitals, trailing spaces."""
    r = random.random()
    if r < 0.15:
        bump("email with capital letters")
        local, dom = e.split("@")
        return local.capitalize() + "@" + dom
    if r < 0.22:
        bump("email with leading or trailing spaces")
        return f" {e} " if random.random() < 0.5 else f"{e} "
    if r < 0.26:
        bump("email all in capitals")
        return e.upper()
    return e


def messy_name(p):
    full = f"{p['first']} {p['last']}"
    r = random.random()
    if r < 0.12:
        bump("name in capitals without accents")
        return ascii_lower(full).upper()
    if r < 0.20:
        bump("name in lower case")
        return full.lower()
    if r < 0.25:
        bump("name with double spaces")
        return full.replace(" ", "  ", 1)
    return full


def dt_between(a, b):
    span = (b - a).days
    return a + timedelta(days=random.randint(0, max(span, 0)))


# ---------------------------------------------------------------------------
# Groups of people
# ---------------------------------------------------------------------------

clients = [new_person("client") for _ in range(60)]

# 8 couples: two different people sharing ONE email in the app, each with their own mobile
couples = []
for _ in range(8):
    a, b = new_person("client_couple"), new_person("client_couple")
    b["shared_email"] = a["email"]
    a["shared_email"] = a["email"]
    couples.append((a, b))
    clients += [a, b]
bump("couples sharing one email with different mobiles (2 people each)", 8)

# 10 clients who change email halfway through their history (same mobile)
two_email = random.sample([p for p in clients if p["group"] == "client"], 10)
for p in two_email:
    while True:
        e2 = f"{ascii_lower(p['first'])}{random.randint(100, 999)}@{random.choice(DOMAINS)}"
        if e2 not in used_emails:
            used_emails.add(e2)
            break
    p["email2"] = e2
bump("people with two different emails and the same mobile", 10)

cafe_only = [new_person("cafe_only") for _ in range(60)]
leads = [new_person("lead") for _ in range(52)]

# 3 namesakes: DIFFERENT people with exactly the same name as a client
homonym_targets = random.sample([p for p in clients if p["group"] == "client"], 3)
for t in homonym_targets:
    h = new_person("lead_namesake", first=t["first"], last=t["last"])
    leads.append(h)
bump("namesakes: two different people with the same name", 3)

# ---------------------------------------------------------------------------
# Row generation
# ---------------------------------------------------------------------------

bookings, packs_rows, cafe_rows, trial_rows = [], [], [], []
truth = []  # (source, row_id, pid)
bk_n = pk_n = tk_n = tr_n = 0
pk_count = {}


def app_email(p, when, switch):
    if "shared_email" in p:
        return p["shared_email"]
    if "email2" in p and when >= switch:
        return p["email2"]
    return p["email"]


def consent_str(ok):
    return random.choice(["sí", "Si", "true", "1"]) if ok else random.choice(["no", "false", "0"])


cafe_regulars = set(random.sample([p["pid"] for p in clients], 40))
diff_mobile = random.sample(sorted(cafe_regulars), 8)
for pid in diff_mobile:
    people[pid]["cafe_mobile"] = new_mobile()  # gives another mobile at the café (e.g. a work phone)
bump("clients who give the café a different mobile from the app one (cannot be linked)", 8)

via_trial = set(random.sample([p["pid"] for p in clients if "shared_email" not in p], 30))
alias_trial = random.sample(sorted(set(p["pid"] for p in clients if p["group"] == "client") - via_trial
                                   - set(t["pid"] for t in homonym_targets)), 7)
bump("clients who requested the trial with another email and no mobile (only the name matches)", 7)


def add_trial(p, req_date, attended, email=None, mobile=True, name=None):
    global tr_n
    tr_n += 1
    rid = f"TR-{tr_n:04d}"
    trial_d = req_date + timedelta(days=random.randint(2, 7))
    trial_rows.append({
        "request_id": rid,
        "name": name if name is not None else messy_name(p),
        "email": email if email is not None else messy_email(p["email"]),
        "instagram": "@" + ascii_lower(p["first"]) + "_" + ascii_lower(p["last"].split()[0]) + str(random.randint(1, 99)),
        "mobile": fmt_phone(p["mobile"], random.choice(PHONE_STYLES)) if mobile else "",
        "requested_at": req_date.strftime("%d/%m/%Y"),
        "trial_date": trial_d.strftime("%d/%m/%Y"),
        "attended": ("sí" if attended else "no") if trial_d <= TODAY else "",
        "marketing_ok": "sí" if p["consent"] else "no",
    })
    truth.append(("trial", rid, p["pid"]))


def add_cafe(p, when_dt, mobile_override=None):
    global tk_n
    tk_n += 1
    tid = f"TK-{tk_n:05d}"
    items = random.sample(MENU, random.choice([1, 1, 2, 2, 3]))
    mobile = ""
    pid = None
    if p is not None:
        pid = p["pid"]
        m = mobile_override or p.get("cafe_mobile") or p["mobile"]
        mobile = fmt_phone(m, random.choice(PHONE_STYLES))
    cafe_rows.append({
        "ticket_id": tid,
        "sold_at": when_dt.strftime("%Y-%m-%d %H:%M:%S"),
        "products": " + ".join(i[0] for i in items),
        "amount_eur": f"{sum(i[1] for i in items):.2f}",
        "mobile": mobile,
    })
    truth.append(("cafe", tid, pid))  # pid None = anonymous ticket


# --- Clients: packs, bookings, café and (some) trial class ---
for p in clients:
    # more recent sign-ups than old ones (the studio is growing)
    first_day = TODAY - timedelta(days=int(25 + (1 - random.random() ** 0.6) * ((TODAY - START).days - 25)))
    switch = first_day + timedelta(days=random.randint(60, 300))
    per_week = random.choice([1, 1, 1, 2, 2])
    p_renew = random.choice([0.7, 0.85, 0.9, 0.95])
    if "email2" in p:
        p_renew = 0.9                                       # keep coming after changing email
        first_day = dt_between(START, TODAY - timedelta(days=400))
        switch = date(2100, 1, 1)                           # set when the 2nd pack is bought
    slot = random.choice([7, 8, 9, 10, 13, 18, 19, 20])  # usual class hour
    if p["pid"] in via_trial:
        req = first_day - timedelta(days=random.randint(8, 25))
        add_trial(p, req, attended=True, mobile=random.random() > 0.3)
    if p["pid"] in alias_trial:
        req = first_day - timedelta(days=random.randint(8, 25))
        while True:
            alt = f"{ascii_lower(p['first'])}.{random.randint(1000, 9999)}@{random.choice(DOMAINS)}"
            if alt not in used_emails:
                used_emails.add(alt)
                break
        name = p["first"] + " " + p["last"]
        name = ascii_lower(name).upper() if random.random() < 0.5 else name.lower()
        add_trial(p, req, attended=True, email=alt, mobile=False, name=name)

    buy = first_day
    while buy <= TODAY:
        size = random.choices([5, 10, 20], weights=[45, 45, 10])[0]
        price, valid = PACKS[size]
        expires = buy + timedelta(days=valid)
        pk_n += 1
        pid_row = f"PK-{pk_n:04d}"
        if "email2" in p and pk_count.get(p["pid"], 0) == 1:
            switch = buy                                     # switches email from the 2nd pack on
        pk_count[p["pid"]] = pk_count.get(p["pid"], 0) + 1
        packs_rows.append({
            "purchase_id": pid_row,
            "name": f"{p['first']} {p['last']}",
            "email": app_email(p, buy, switch),
            "mobile": fmt_phone(p["mobile"], p["phone_style"]),
            "pack_type": f"Bono {size} clases",
            "classes_included": str(size),
            "price_eur": f"{price:.2f}",
            "purchased_at": buy.strftime("%Y-%m-%d"),
            "expires_at": expires.strftime("%Y-%m-%d"),
            "marketing_ok": consent_str(p["consent"]),
        })
        truth.append(("packs", pid_row, p["pid"]))

        used = 0
        day = buy + timedelta(days=random.randint(0, 3))
        last_class = buy
        while used < size and day <= min(expires, TODAY):
            r = random.random()
            status = "attended" if r < 0.85 else ("no_show" if r < 0.92 else "cancelled")
            hh = slot if random.random() < 0.8 else random.choice([7, 9, 13, 18, 20])
            when = datetime(day.year, day.month, day.day, hh, 0)
            bk_n += 1
            bid = f"BK-{bk_n:05d}"
            bookings.append({
                "booking_id": bid,
                "name": f"{p['first']} {p['last']}",
                "email": app_email(p, day, switch),
                "mobile": fmt_phone(p["mobile"], p["phone_style"]),
                "class_time": when.strftime("%d/%m/%Y %H:%M"),
                "machine": f"M{random.randint(1, 6)}",
                "status": status,
                "pack_purchase_id": pid_row,
            })
            truth.append(("bookings", bid, p["pid"]))
            if status != "cancelled":
                used += 1
            last_class = day
            # café after class
            if status == "attended" and p["pid"] in cafe_regulars and random.random() < 0.35:
                after = when + timedelta(minutes=random.randint(55, 100))
                if random.random() < 0.85:
                    add_cafe(p, after)
                else:
                    add_cafe(None, after)  # does not give the mobile: anonymous ticket
            day += timedelta(days=max(1, int(random.gauss(7 / per_week, 1))))
        if random.random() > p_renew and not ("email2" in p and pk_count[p["pid"]] < 2):
            break  # stops coming
        buy = max(last_class, buy) + timedelta(days=random.randint(0, 20))

# Defect: mobile typed into the name field (5 bookings)
for b in random.sample(bookings, 5):
    b["name"] = b["mobile"]
bump("bookings with the mobile typed into the name field", 5)

# --- Café only ---
for p in cafe_only:
    visits = random.randint(2, 15)
    first_v = dt_between(START, TODAY - timedelta(days=5))
    for _ in range(visits):
        d = dt_between(first_v, min(first_v + timedelta(days=random.randint(30, 500)), TODAY))
        when = datetime(d.year, d.month, d.day, random.randint(8, 18), random.randint(0, 59))
        if random.random() < 0.8:
            add_cafe(p, when)
        else:
            add_cafe(None, when)

# 12 café-only customers who end up requesting a trial class (with mobile)
for p in random.sample(cafe_only, 12):
    add_trial(p, dt_between(START + timedelta(days=60), TODAY - timedelta(days=3)),
              attended=random.random() < 0.5, mobile=True)
bump("café customers who later request a trial class with their mobile", 12)

# Anonymous walk-in tickets (no mobile)
for _ in range(80):
    d = dt_between(START, TODAY)
    add_cafe(None, datetime(d.year, d.month, d.day, random.randint(8, 18), random.randint(0, 59)))

# Defect: mistyped mobile at the till (8 digits) -> unusable
typo_rows = random.sample([c for c in cafe_rows if c["mobile"]], 6)
for c in typo_rows:
    digits = "".join(ch for ch in c["mobile"] if ch.isdigit())[-9:]
    c["mobile"] = digits[:8]
bump("tickets with a mistyped mobile (8 digits, unusable)", 6)

# --- Leads who never buy ---
for p in leads:
    req = dt_between(START + timedelta(days=30), TODAY - timedelta(days=1))
    is_homonym = p["group"] == "lead_namesake"
    add_trial(p, req, attended=random.random() < 0.35, mobile=(not is_homonym) and random.random() > 0.3)

# Defect: invalid emails in the trial form
bad = random.sample([t for t in trial_rows if t["request_id"] in
                     {r for s, r, pid in truth if s == "trial" and people[pid]["group"] == "lead"}], 5)
for t in bad:
    e = t["email"].strip()
    t["email"] = e.replace("@", "") if random.random() < 0.5 else e.rsplit(".", 1)[0]
bump("invalid emails in the trial form (no @ or no domain)", 5)

# Defect: exact duplicate rows (the export repeats rows)
for rows, n, label in [(bookings, 12, "exact duplicate bookings"), (cafe_rows, 8, "exact duplicate tickets")]:
    for r in random.sample(rows, n):
        rows.insert(rows.index(r) + 1, dict(r))
    bump(label, n)

# ---------------------------------------------------------------------------
# Output
# ---------------------------------------------------------------------------

def write(name, rows, fields):
    with open(os.path.join(DATA, name), "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=fields)
        w.writeheader()
        w.writerows(rows)


write("bookings.csv", bookings, ["booking_id", "name", "email", "mobile", "class_time", "machine", "status", "pack_purchase_id"])
write("packs.csv", packs_rows, ["purchase_id", "name", "email", "mobile", "pack_type", "classes_included", "price_eur", "purchased_at", "expires_at", "marketing_ok"])
write("cafe.csv", cafe_rows, ["ticket_id", "sold_at", "products", "amount_eur", "mobile"])
write("trial.csv", trial_rows, ["request_id", "name", "email", "instagram", "mobile", "requested_at", "trial_date", "attended", "marketing_ok"])

with open(os.path.join(GT, "row_to_person.csv"), "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f)
    w.writerow(["source_name", "source_row_id", "true_person_id", "person_group"])
    for s, r, pid in truth:
        w.writerow([s, r, pid or "", people[pid]["group"] if pid else "anonymous"])

# Summary
n_unique_rows = {"bookings": len({b["booking_id"] for b in bookings}), "cafe": len({c["ticket_id"] for c in cafe_rows})}
persons_seen = {pid for _, _, pid in truth if pid}
groups = {}
for pid in persons_seen:
    groups[people[pid]["group"]] = groups.get(people[pid]["group"], 0) + 1
anon = sum(1 for s, _, pid in truth if s == "cafe" and pid is None)

lines = [
    "# Ground truth",
    "",
    "Generated by `scripts/generate_data.py` (fixed seed 42). **All data is invented**:",
    "randomly combined names, emails on domains reserved for examples (example.com/.net/.org)",
    "and random mobile numbers. The business is in Madrid, so values look Spanish (names, `sí`/`no`,",
    "café products) on purpose: that is what its raw exports would look like.",
    "",
    "The app **does not use** these files. They exist to check whether identity resolution is right.",
    "",
    "## Rows per source (as they arrive)",
    "",
    "| File | Rows in the CSV | Unique rows (no exact duplicates) |",
    "|---|---|---|",
    f"| bookings.csv | {len(bookings)} | {n_unique_rows['bookings']} |",
    f"| packs.csv | {len(packs_rows)} | {len(packs_rows)} |",
    f"| cafe.csv | {len(cafe_rows)} | {n_unique_rows['cafe']} |",
    f"| trial.csv | {len(trial_rows)} | {len(trial_rows)} |",
    "",
    "## Real people behind the data",
    "",
    f"**{len(persons_seen)} different people** appear in at least one identifiable row.",
    f"There are also **{anon} anonymous café tickets** (no mobile): they belong to no identifiable person.",
    "",
    "| Group | People |",
    "|---|---|",
] + [f"| {g} | {n} |" for g, n in sorted(groups.items())] + [
    "",
    "## Deliberately injected defects",
    "",
    "| Defect | How many |",
    "|---|---|",
] + [f"| {k} | {v} |" for k, v in defects.items()] + [
    "",
    "A different date format per source (on purpose):",
    "",
    "- bookings.csv → `dd/mm/yyyy HH:MM`",
    "- packs.csv → `yyyy-mm-dd`",
    "- cafe.csv → `yyyy-mm-dd HH:MM:SS`",
    "- trial.csv → `dd/mm/yyyy`",
    "",
    "Mixed mobile formats: `612345678`, `612 34 56 78`, `+34612345678`, `+34 612 345 678`,",
    "`612-345-678`, `0034612345678`.",
    "",
    "Consent in the app written in different ways: `sí`, `Si`, `true`, `1` / `no`, `false`, `0`.",
    "",
    "## What the identity rule should do",
    "",
    "- The **8 couples** (same email, different mobiles) must **not** be merged: they go to review (pass 4).",
    "- The **10 people with two emails** and the same mobile must end up as one contact, flagged (pass 3).",
    "- The **7 clients** who requested the trial with another email and no mobile only match on name:",
    "  they go to review and are not merged (pass 5). They are the same person, but the rule lacks evidence.",
    "- The **3 namesakes** also match only on name and go to review. They are different people:",
    "  if pass 5 merged automatically it would join strangers. This is the argument for never merging on name.",
    "- The **8 clients** who give the café another mobile **cannot be linked**: their café visits stay",
    "  as a separate \"café only\" contact. A known limitation, not an error.",
    "- Anonymous tickets and mistyped mobiles stay unresolved and are counted.",
]
with open(os.path.join(GT, "GROUND_TRUTH.md"), "w", encoding="utf-8") as f:
    f.write("\n".join(lines) + "\n")

print("\n".join(lines))
