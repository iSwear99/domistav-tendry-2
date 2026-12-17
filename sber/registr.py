"""Otevřená data registru smluv: najde smlouvu s vítězem a její dodatky i s přílohami.

Registr zveřejňuje každý měsíc celý výpis (asi 110 MB). Čte se proudem, ukládají se jen záznamy
mezi hledanými dvojicemi zadavatel a vítěz. Kdo smlouvu schválil, se nečte.
"""
import datetime as dt, re, urllib.request
import xml.etree.ElementTree as ET
from parovani import ico8
from zdroje import norm
from sit import AGENT

NS = "{http://portal.gov.cz/rejstriky/ISRS/1.2/}"
VYPISY = "https://data.smlouvy.gov.cz/"
PRAZDNA = set("a v ve na do pro z ze s se o k ke u i c cp ul dilo smlouva smlouvy smlouve dodatek dodatku stavebni prace stavba akce nazev predmet sod".split())
den = lambda s: dt.date.fromisoformat(s[:10])


def text(e, jmeno):
    return (e.findtext(NS + jmeno) or "").strip() if e is not None else ""


def cena(e, jmeno):
    try:
        return float(text(e, jmeno))
    except ValueError:
        return None


def zaznamy(proud, dvojice, firmy=frozenset()):
    """Záznamy, kde proti sobě stojí hledaný zadavatel a firma, a všechny smlouvy vybraných firem. Smlouvu může zveřejnit kterákoli strana."""
    koren = None
    for udalost, e in ET.iterparse(proud, events=("start", "end")):
        if koren is None:
            koren = e
        if udalost == "start" or e.tag != NS + "zaznam":
            continue
        s = e.find(NS + "smlouva")
        if s is not None and text(e, "platnyZaznam") != "0":
            protistrany = s.findall(NS + "smluvniStrana")
            strany = {i: text(x, "nazev") for x in [s.find(NS + "subjekt"), *protistrany] if (i := ico8(text(x, "ico")))}
            vydal = ico8(text(s.find(NS + "subjekt"), "ico"))
            # u smluv soupeřů je zadavatel ten, kdo smlouvu zveřejnil; nákupy soupeře a jeho společníci ve sdružení se nepočítají
            for a, w in ((a, w) for a in strany for w in strany if a != w and ((a, w) in dvojice or w in firmy and a == vydal)):
                yield dict(**({"sdr": len(protistrany)} if len(protistrany) > 1 else {}), id=text(e.find(NS + "identifikator"), "idSmlouvy"), u=text(e, "odkaz"), kdy=text(e, "casZverejneni")[:10], a=a, w=w, an=strany[a], wn=strany[w], p=text(s, "predmet"), d=text(s, "datumUzavreni")[:10],
                           c=cena(s, "hodnotaBezDph"), cd=cena(s, "hodnotaVcetneDph"), nav=text(s, "navazanyZaznam"),
                           pr=[[text(p, "nazevSouboru"), text(p, "odkaz")] for p in e.iter(NS + "priloha") if text(p, "odkaz")])
        koren.clear()


def posledni(z):
    """Z více verzí téže smlouvy platí poslední zveřejněná."""
    return list({(x["id"], x["a"], x["w"]): x for x in sorted(z, key=lambda x: (x["kdy"], x["u"]))}.values())


def slova(s):
    return {w for w in re.findall(r"[a-z0-9]{2,}", norm(s)) if w not in PRAZDNA}


def shoda(a, b):
    a, b = slova(a), slova(b)
    return len(a & b) / min(len(a), len(b)) if len(a & b) >= 2 else 0


def sedi_cena(k, x):
    c = k.get("winner_cena") or k.get("price_contracted")
    return bool(c) and any(v and abs(v / c - 1) < .005 for v in (x["c"], (x["cd"] or 0) / 1.21, (x["cd"] or 0) / 1.12, (x["c"] or 0) / 1.21))


def prirad(k, z, znama=None):
    """(smlouva, dodatky). Smlouva je na známé adrese, nebo musí sedět cenou či názvem; jinak None."""
    a, w = ico8(k.get("authority_ico")), [ico8(i) for i in (k.get("winner_ico") or "").split(";")]
    z = [x for x in z if x["a"] == a and x["w"] in w and x["d"]]
    kdy = k.get("awarded") or k.get("deadline")
    s = next((x for x in z if znama and x["u"] == znama), None)
    if not s and not kdy:
        return None, []
    je_dodatek = lambda x: "dodat" in norm(x["p"]) or bool(x["nav"])
    if not s:
        od, do = den(min(kdy, k.get("deadline") or kdy)) - dt.timedelta(days=30), den(kdy) + dt.timedelta(days=200)
        kand = [(sedi_cena(k, x), shoda(k["title"], x["p"]), x) for x in z if od <= den(x["d"]) <= do and not je_dodatek(x)]
        kand = sorted((y for y in kand if y[0] or y[1] >= .6 and not cena_jina(k, y[2])), key=lambda y: (y[0], y[1], len(y[2]["pr"])), reverse=True)
        if not kand:
            return None, []
        s = kand[0][2]
    dod = [x for x in z if x is not s and (x["nav"] == s["id"] or je_dodatek(x) and not x["nav"] and x["d"] >= s["d"] and max(shoda(k["title"], x["p"]), shoda(s["p"], x["p"])) >= .6)]
    return s, sorted(dod, key=lambda x: x["d"])


def cena_jina(k, x):
    """Název sedí, ale cena je úplně jiná: jiná část nebo jiná služba téhož zadavatele."""
    c, v = k.get("winner_cena") or k.get("price_contracted"), x["c"] or (x["cd"] or 0) / 1.21
    return bool(c and v) and not .7 < v / c < 1.5


def mesice(od, do):
    r, m = int(od[:4]), int(od[5:7])
    while (r, m) <= (int(do[:4]), int(do[5:7])):
        yield f"{r}_{m:02}"
        r, m = (r, m + 1) if m < 12 else (r + 1, 1)


def stahni(mesic, dvojice, firmy=frozenset()):
    q = urllib.request.Request(f"{VYPISY}dump_{mesic}.xml", headers={"User-Agent": AGENT})
    with urllib.request.urlopen(q, timeout=180) as r:
        return list(zaznamy(r, dvojice, firmy))
