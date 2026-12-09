"""
Genera los datos sintéticos del Lagree CRM.

TODO ES INVENTADO: nombres combinados al azar, emails en dominios reservados
para ejemplos (example.com / example.net / example.org, RFC 2606) y móviles
generados aleatoriamente. Ningún dato procede de una persona real.

Produce cuatro CSV (uno por fuente, tal como "llegarían" de cada sistema)
con defectos inyectados a propósito, y la verdad de referencia (ground truth)
para comprobar después si la resolución de identidad acierta:

  data/bookings.csv         app de reservas: cada reserva de clase
  data/packs.csv            app de reservas: cada compra de bono
  data/cafe.csv             caja de la cafetería: cada ticket
  data/trial.csv            formulario de clase de prueba
  data/ground_truth/row_to_person.csv   qué persona real hay detrás de cada fila
  data/ground_truth/GROUND_TRUTH.md     defectos inyectados y cuántos de cada uno

Uso:  python3 scripts/generate_data.py
Es determinista (semilla fija): ejecutarlo dos veces da los mismos ficheros.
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

PACKS = {5: (95.0, 60), 10: (170.0, 90), 20: (300.0, 180)}  # clases: (precio €, días de validez)

# Registro de defectos inyectados (se vuelca a GROUND_TRUTH.md)
defects = {}


def bump(key, n=1):
    defects[key] = defects.get(key, 0) + n


def ascii_lower(s):
    return "".join(c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn").lower()


# ---------------------------------------------------------------------------
# Personas reales (ocultas). Cada una tiene un person_id que la app NO ve.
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
    """Como lo teclea la gente: mayúsculas, espacios al final."""
    r = random.random()
    if r < 0.15:
        bump("email con mayúsculas")
        local, dom = e.split("@")
        return local.capitalize() + "@" + dom
    if r < 0.22:
        bump("email con espacios al principio o al final")
        return f" {e} " if random.random() < 0.5 else f"{e} "
    if r < 0.26:
        bump("email todo en mayúsculas")
        return e.upper()
    return e


def messy_name(p):
    full = f"{p['first']} {p['last']}"
    r = random.random()
    if r < 0.12:
        bump("nombre en mayúsculas y sin tildes")
        return ascii_lower(full).upper()
    if r < 0.20:
        bump("nombre en minúsculas")
        return full.lower()
    if r < 0.25:
        bump("nombre con espacios dobles")
        return full.replace(" ", "  ", 1)
    return full


def dt_between(a, b):
    span = (b - a).days
    return a + timedelta(days=random.randint(0, max(span, 0)))


# ---------------------------------------------------------------------------
# Grupos de personas
# ---------------------------------------------------------------------------

alumnas = [new_person("alumna") for _ in range(60)]

# 8 parejas: dos personas distintas que comparten UN email en la app, cada una con su móvil
couples = []
for _ in range(8):
    a, b = new_person("alumna_pareja"), new_person("alumna_pareja")
    b["shared_email"] = a["email"]
    a["shared_email"] = a["email"]
    couples.append((a, b))
    alumnas += [a, b]
bump("parejas que comparten email con móviles distintos (2 personas cada una)", 8)

# 10 alumnas que cambian de email a mitad de su historia (mismo móvil)
two_email = random.sample([p for p in alumnas if p["group"] == "alumna"], 10)
for p in two_email:
    while True:
        e2 = f"{ascii_lower(p['first'])}{random.randint(100, 999)}@{random.choice(DOMAINS)}"
        if e2 not in used_emails:
            used_emails.add(e2)
            break
    p["email2"] = e2
bump("personas con dos emails distintos y el mismo móvil", 10)

cafe_only = [new_person("solo_cafe") for _ in range(60)]
leads = [new_person("lead") for _ in range(52)]

# 3 homónimos: personas DISTINTAS con exactamente el mismo nombre que una alumna
homonym_targets = random.sample([p for p in alumnas if p["group"] == "alumna"], 3)
for t in homonym_targets:
    h = new_person("lead_homonimo", first=t["first"], last=t["last"])
    leads.append(h)
bump("homónimos: dos personas distintas con el mismo nombre", 3)

# ---------------------------------------------------------------------------
# Generación de filas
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


cafe_regulars = set(random.sample([p["pid"] for p in alumnas], 40))
diff_mobile = random.sample(sorted(cafe_regulars), 8)
for pid in diff_mobile:
    people[pid]["cafe_mobile"] = new_mobile()  # da otro móvil en la cafetería (p. ej. el del trabajo)
bump("alumnas que en la cafetería dan un móvil distinto al de la app (no enlazables)", 8)

via_trial = set(random.sample([p["pid"] for p in alumnas if "shared_email" not in p], 30))
alias_trial = random.sample(sorted(set(p["pid"] for p in alumnas if p["group"] == "alumna") - via_trial
                                   - set(t["pid"] for t in homonym_targets)), 7)
bump("alumnas que pidieron la prueba con otro email y sin móvil (solo coincide el nombre)", 7)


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
    truth.append(("cafe", tid, pid))  # pid None = ticket anónimo


# --- Alumnas: bonos, reservas, café y (algunas) clase de prueba ---
for p in alumnas:
    # más altas recientes que antiguas (el estudio está creciendo)
    first_day = TODAY - timedelta(days=int(25 + (1 - random.random() ** 0.6) * ((TODAY - START).days - 25)))
    switch = first_day + timedelta(days=random.randint(60, 300))
    per_week = random.choice([1, 1, 1, 2, 2])
    p_renew = random.choice([0.7, 0.85, 0.9, 0.95])
    if "email2" in p:
        p_renew = 0.9                                       # siguen viniendo tras cambiar de email
        first_day = dt_between(START, TODAY - timedelta(days=400))
        switch = date(2100, 1, 1)                           # se fija al comprar el 2.º bono
    slot = random.choice([7, 8, 9, 10, 13, 18, 19, 20])  # hora habitual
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
            switch = buy                                     # cambia de email a partir del 2.º bono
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
            # café después de clase
            if status == "attended" and p["pid"] in cafe_regulars and random.random() < 0.35:
                after = when + timedelta(minutes=random.randint(55, 100))
                if random.random() < 0.85:
                    add_cafe(p, after)
                else:
                    add_cafe(None, after)  # no da el móvil: ticket anónimo
            day += timedelta(days=max(1, int(random.gauss(7 / per_week, 1))))
        if random.random() > p_renew and not ("email2" in p and pk_count[p["pid"]] < 2):
            break  # deja de venir
        buy = max(last_class, buy) + timedelta(days=random.randint(0, 20))

# Defecto: el móvil tecleado en el campo del nombre (5 reservas)
for b in random.sample(bookings, 5):
    b["name"] = b["mobile"]
bump("reservas con el móvil escrito en el campo nombre", 5)

# --- Solo café ---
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

# 12 clientes de solo café que acaban pidiendo una clase de prueba (con móvil)
for p in random.sample(cafe_only, 12):
    add_trial(p, dt_between(START + timedelta(days=60), TODAY - timedelta(days=3)),
              attended=random.random() < 0.5, mobile=True)
bump("clientes de cafetería que después piden clase de prueba con su móvil", 12)

# Tickets anónimos de paso (sin móvil)
for _ in range(80):
    d = dt_between(START, TODAY)
    add_cafe(None, datetime(d.year, d.month, d.day, random.randint(8, 18), random.randint(0, 59)))

# Defecto: móvil mal tecleado en caja (8 dígitos) → no se puede usar
typo_rows = random.sample([c for c in cafe_rows if c["mobile"]], 6)
for c in typo_rows:
    digits = "".join(ch for ch in c["mobile"] if ch.isdigit())[-9:]
    c["mobile"] = digits[:8]
bump("tickets con el móvil mal tecleado (8 dígitos, inutilizable)", 6)

# --- Leads que nunca compran ---
for p in leads:
    req = dt_between(START + timedelta(days=30), TODAY - timedelta(days=1))
    is_homonym = p["group"] == "lead_homonimo"
    add_trial(p, req, attended=random.random() < 0.35, mobile=(not is_homonym) and random.random() > 0.3)

# Defecto: emails inválidos en el formulario de prueba
bad = random.sample([t for t in trial_rows if t["request_id"] in
                     {r for s, r, pid in truth if s == "trial" and people[pid]["group"] == "lead"}], 5)
for t in bad:
    e = t["email"].strip()
    t["email"] = e.replace("@", "") if random.random() < 0.5 else e.rsplit(".", 1)[0]
bump("emails inválidos en el formulario de prueba (sin @ o sin dominio)", 5)

# Defecto: filas duplicadas exactas (la exportación repite filas)
for rows, n, label in [(bookings, 12, "reservas duplicadas exactas"), (cafe_rows, 8, "tickets duplicados exactos")]:
    for r in random.sample(rows, n):
        rows.insert(rows.index(r) + 1, dict(r))
    bump(label, n)

# ---------------------------------------------------------------------------
# Escritura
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
        w.writerow([s, r, pid or "", people[pid]["group"] if pid else "anonimo"])

# Resumen
n_unique_rows = {"bookings": len({b["booking_id"] for b in bookings}), "cafe": len({c["ticket_id"] for c in cafe_rows})}
persons_seen = {pid for _, _, pid in truth if pid}
groups = {}
for pid in persons_seen:
    groups[people[pid]["group"]] = groups.get(people[pid]["group"], 0) + 1
anon = sum(1 for s, _, pid in truth if s == "cafe" and pid is None)

lines = [
    "# Verdad de referencia (ground truth)",
    "",
    "Generado por `scripts/generate_data.py` (semilla fija 42). **Todos los datos son inventados**:",
    "nombres combinados al azar, emails en dominios reservados para ejemplos (example.com/.net/.org)",
    "y móviles aleatorios.",
    "",
    "La app **no usa** estos ficheros. Sirven para comprobar si la resolución de identidad acierta.",
    "",
    "## Filas por fuente (tal como llegan)",
    "",
    "| Fichero | Filas en el CSV | Filas únicas (sin duplicados exactos) |",
    "|---|---|---|",
    f"| bookings.csv | {len(bookings)} | {n_unique_rows['bookings']} |",
    f"| packs.csv | {len(packs_rows)} | {len(packs_rows)} |",
    f"| cafe.csv | {len(cafe_rows)} | {n_unique_rows['cafe']} |",
    f"| trial.csv | {len(trial_rows)} | {len(trial_rows)} |",
    "",
    "## Personas reales detrás de los datos",
    "",
    f"**{len(persons_seen)} personas distintas** aparecen en alguna fila identificable.",
    f"Además hay **{anon} tickets de café anónimos** (sin móvil): no pertenecen a nadie identificable.",
    "",
    "| Grupo | Personas |",
    "|---|---|",
] + [f"| {g} | {n} |" for g, n in sorted(groups.items())] + [
    "",
    "## Defectos inyectados a propósito",
    "",
    "| Defecto | Cuántos |",
    "|---|---|",
] + [f"| {k} | {v} |" for k, v in defects.items()] + [
    "",
    "Formatos de fecha distintos por fuente (a propósito):",
    "",
    "- bookings.csv → `dd/mm/aaaa HH:MM`",
    "- packs.csv → `aaaa-mm-dd`",
    "- cafe.csv → `aaaa-mm-dd HH:MM:SS`",
    "- trial.csv → `dd/mm/aaaa`",
    "",
    "Formatos de móvil mezclados: `612345678`, `612 34 56 78`, `+34612345678`, `+34 612 345 678`,",
    "`612-345-678`, `0034612345678`.",
    "",
    "Consentimiento en la app escrito de formas distintas: `sí`, `Si`, `true`, `1` / `no`, `false`, `0`.",
    "",
    "## Qué debería hacer la regla de identidad",
    "",
    "- Las **8 parejas** (mismo email, móviles distintos) **no** deben fusionarse: van a revisión (pasada 4).",
    "- Las **10 personas con dos emails** y el mismo móvil deben acabar en un solo contacto, marcado (pasada 3).",
    "- Las **7 alumnas** que pidieron la prueba con otro email y sin móvil solo coinciden por nombre:",
    "  van a revisión, no se fusionan (pasada 5). Son la misma persona, pero la regla no tiene pruebas suficientes.",
    "- Los **3 homónimos** también coinciden solo por nombre y van a revisión. Son personas distintas:",
    "  si la pasada 5 fusionara automáticamente, juntaría a desconocidos. Es el argumento de por qué no se fusiona por nombre.",
    "- Las **8 alumnas** que dan otro móvil en la cafetería **no se pueden enlazar**: su café queda como",
    "  un contacto aparte de \"solo café\". Es una limitación conocida, no un error.",
    "- Los tickets anónimos y los de móvil mal tecleado quedan sin resolver y se cuentan.",
]
with open(os.path.join(GT, "GROUND_TRUTH.md"), "w", encoding="utf-8") as f:
    f.write("\n".join(lines) + "\n")

print("\n".join(lines))
