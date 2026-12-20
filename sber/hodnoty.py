"""Předpokládaná hodnota zakázek, u kterých ji původní data nemají.

Hromadné zdroje: měsíční výpis Registru veřejných zakázek (ISVZ, zahrnuje i NEN) a evropský věstník TED.
Zbytek: data vložená ve stránce NEN a zadávací dokumentace. Odhad z jistoty a nejvyšší přípustná cena
se vedou zvlášť (min, max) a nikdy se nevydávají za zveřejněnou hodnotu."""
import datetime as dt, html, io, json, re, sys, time, urllib.error, urllib.parse, urllib.request, zipfile

from parovani import ico8
from sit import AGENT
from zdroje import cislo, norm

VYPIS = "https://isvz.nipez.cz/sites/default/files/content/opendata-rvz/VZ-{}.zip"
TED = "https://api.ted.europa.eu/v3/notices/search"
NABIDKY = "Lhůta pro podání nabídky"
den = lambda s: dt.date.fromisoformat(str(s)[:10]) if re.match(r"\d{4}-\d\d-\d\d", str(s or "")) else None


# ── Registr veřejných zakázek ──
def mesice(dnes):
    """Tři poslední uzavřené měsíce od nejnovějšího; výpis běžícího měsíce vychází až začátkem dalšího."""
    d, out = den(dnes).replace(day=1), []
    for _ in range(3):
        d = (d - dt.timedelta(days=1)).replace(day=1)
        out.append(f"{d.month:02d}-{d.year}")
    return out


def _hodnota(v):
    for x in (v.get("predpokladana_hodnota_bez_DPH_v_CZK"), v.get("predpokladana_hodnota_bez_DPH") if v.get("predpokladana_hodnota_bez_DPH_mena") in (None, "CZK") else None):
        if x:
            return float(x)
    c = [x.get("predpokladana_hodnota_casti_bez_DPH_v_CZK") for x in v.get("casti_verejne_zakazky") or []]
    return float(sum(c)) if c and all(c) else None


def cti_registr(b):
    """Zakázky s hodnotou nebo s výslovným údajem, že se neuveřejňuje. None, když soubor není výpis."""
    try:
        with zipfile.ZipFile(io.BytesIO(b)) as z:
            data = json.loads(z.read(next(n for n in z.namelist() if n.lower().endswith(".json"))))["data"]
    except (zipfile.BadZipFile, StopIteration, ValueError, KeyError, TypeError):
        return None
    out = []
    for x in data:
        v = x.get("verejna_zakazka") or {}
        h, P = _hodnota(v), v.get("zadavaci_postupy") or []
        if not h and v.get("predpokladana_hodnota_bude_uverejnena") is not False:
            continue
        zad = next((str(s["ico"]) for p in P for z in (p.get("zadavatel_zadavaciho_postupu") or {}).get("zadavatele") or [] if (s := z.get("subjekt") or {}).get("ico")), "")
        postupy = [*P, *(c.get("zadavaci_postup_pro_cast") or {} for c in v.get("casti_verejne_zakazky") or [])]
        lhuty = [*(l for p in postupy for l in p.get("lhuty") or []), *(l for i in x.get("historie_lhut") or [] for l in i.get("zaznamy") or [])]
        konec = max((str(l["datum_a_cas_konce_lhuty"])[:10] for l in lhuty if l.get("druh_lhuty") == NABIDKY and l.get("datum_a_cas_konce_lhuty")), default="")
        start = min((str(f["datum_a_cas_uverejneni_ve_VVZ"])[:10] for p in P for f in p.get("uverejnovaci_formulare") or [] if f.get("datum_a_cas_uverejneni_ve_VVZ")), default=str(v.get("casova_znacka") or "")[:10])
        out.append(dict(i=v.get("identifikator_NIPEZ") or "", n=" ".join((v.get("nazev_verejne_zakazky") or "").split()), a=ico8(zad) or "", **({"v": h} if h else {"ne": 1}), d=start, l=konec))
    return out


# ── TED ──
def dotaz_ted(ica, dnes, strana):
    od = (den(dnes) - dt.timedelta(days=121)).strftime("%Y%m%d")
    return dict(query=f"buyer-identifier IN ({' '.join(ica)}) AND publication-date >= {od} AND notice-type = cn-standard SORT BY publication-date DESC",
                fields=["publication-number", "title-proc", "buyer-identifier", "estimated-value-proc", "estimated-value-cur-proc", "publication-date", "deadline-receipt-tender-date-lot"], limit=250, page=strana, scope="ALL")


def stahni_ted(q):
    r = urllib.request.Request(TED, json.dumps(q).encode(), {"Content-Type": "application/json", "User-Agent": AGENT})
    with urllib.request.urlopen(r, timeout=90) as o:
        return json.load(o)


def cti_ted(d):
    jeden, out = lambda x: x[0] if isinstance(x, list) and x else x or "", []
    for o in d.get("notices") or []:
        v = cislo(jeden(o.get("estimated-value-proc"))) if jeden(o.get("estimated-value-cur-proc")) == "CZK" else None
        for a in dict.fromkeys(ico8(i) for i in o.get("buyer-identifier") or []):
            if a:
                out.append(dict(i=o["publication-number"], n=" ".join(str(jeden((o.get("title-proc") or {}).get("ces"))).split()), a=a, **({"v": v} if v else {}), d=str(o.get("publication-date") or "")[:10], l=str(max(o.get("deadline-receipt-tender-date-lot") or [""]) if isinstance(o.get("deadline-receipt-tender-date-lot"), list) else o.get("deadline-receipt-tender-date-lot") or "")[:10]))
    return out


# ── párování ──
def _nazev(a, b):
    """Stejný název, nebo týž název v jednom ze zdrojů useknutý. Číslo v chybějícím zbytku může být část či etapa."""
    if a == b:
        return bool(a)
    k, d = sorted((a, b), key=len)
    return len(k) >= 40 and d.startswith(k) and not re.search(r"\d|\b(cast|etapa|faze)\b", d[len(k):])


def _doba(t, r):
    """Stejné řízení, ne starší zrušené se stejným názvem: lhůta se posouvá nejvýš o týdny."""
    lt, lr, pt, pr = den(t.get("deadline")), den(r["l"]), den(t.get("published")), den(r["d"])
    if lt and lr:
        return (lt - lr).days <= 45
    if pt and pr:
        return abs((pt - pr).days) <= 45
    return not (lt and pr) or -5 <= (lt - pr).days <= 120


def najdi(t, zaznamy, zdroj="registr"):
    """Hodnota zakázky z hromadného zdroje, nebo None."""
    a, n, cislo_rvz = ico8(t.get("authority_ico")), norm(t["title"]), t["id"].removeprefix("rvz:")
    vl = [r for r in zaznamy if r["i"] == cislo_rvz]
    R = [r for r in vl if r.get("v")] or [r for r in zaznamy if a and r["a"] == a and _nazev(n, norm(r["n"])) and _doba(t, r)] or vl
    if not R:
        return None
    if S := [r for r in R if r.get("v")]:
        r = max(S, key=lambda r: r["d"])
        return dict(v=r["v"], z=zdroj, **({"u": "https://ted.europa.eu/cs/notice/-/detail/" + r["i"]} if zdroj == "ted" else {}))
    return dict(ne=1) if any(r.get("ne") for r in R) else None


# ── NEN ──
def z_nen(h):
    m = re.search(r'"predpokladHodnota":"?([\d.]+)', urllib.parse.unquote(h))
    return (float(m[1]) or None) if m else None


# ── zadávací dokumentace ──
CASTKA = r"(?<![\d.,/])(\d{1,3}(?:[ .]\d{3})+(?:,\d{1,2})?|\d{5,}(?:,\d{1,2})?|\d{1,4}(?:,\d{1,3})?(?= ?mil))(?:,-+)? ?(mil(?:\.|ion\w*)?)? ?(Kč|CZK)?"
HODNOTA = re.compile(r"předpokládan(?:á hodnota|ou hodnotu)([^.;\d]{0,110}?)" + CASTKA + r"(.{0,22})", re.I)
CIZI = re.compile(r"vyhrazen|dodatecn|opc|referen|nejmene|pokut|uverejn|zverejn|neuv|nesdel|jistot|\bcast|vcetne dph|s dph|limit")
NEJVYS = re.compile(r"(?:nejvyšší|maximální)\w* (?:(?:možn|přípustn|akceptovateln)\w+ )?(?:nabídkov\w+ )?cen[ay]\b(.{0,400})", re.I)
JISTOTA = re.compile(r"jistot\w*[^%]{0,90}?(?:výši|částk[uy]|částce|činí)\s?:? ?" + CASTKA, re.I)


def _kc(c, mil):
    v = cislo(c)
    if v and "," not in c:
        v = float(re.sub(r"\D", "", c))
    return v * 1e6 if v and mil else v


def z_dokumentu(text):
    """{v} zveřejněná hodnota, {max} nejvyšší přípustná nabídková cena, {min} odhad z jistoty (zákon ji omezuje na 2 % hodnoty)."""
    t = re.sub(r"\s+", " ", text.replace("\xa0", " "))
    for m in HODNOTA.finditer(t):
        mezi, za = norm(m[1]), norm(m[5])
        if CIZI.search(mezi) or re.search(r"^(vc\w*|vcetne|s) dph", za) or not (m[4] or re.search(r"\b(kc|czk|bez dph)\b", mezi)):
            continue
        if (v := _kc(m[2], m[3])) and v >= 50_000:
            return dict(v=v, z="dokumentace")
    for m in NEJVYS.finditer(t):
        usek = re.split(r"\bNabídk|\. [A-ZÁ-Ž]", m[1])[0]
        c = [v for x in re.finditer(CASTKA, usek, re.I) if x[3] and (v := _kc(x[1], x[2])) and v >= 50_000]
        if c and not re.search(r"(včetně|s) DPH", usek, re.I):
            return dict(max=sum(c) if "část" in usek.lower() else c[0], z="dokumentace")
    for m in JISTOTA.finditer(t):
        if m[3] and (v := _kc(m[1], m[2])) and v >= 5_000:
            return dict(min=v * 50, z="jistota")
    return None


DOBRE = re.compile(r"zadavaci (dok|pod)|\bvyzva\b|\bzd\b")
SPATNE = re.compile(r"priloh|smlouv|\bsod\b|prohlas|kvalif|kryci|neplatn|projektov|vykaz|rozpoc|vysvetlen|\b(zip|xlsx?|7z|rar)\b")


def vyber_dokumenty(odkazy, nejvys=2):
    """Soubory, kde hodnota bývá: výzva a zadávací dokumentace."""
    a = [(n, u) for n, u in odkazy if DOBRE.search(norm(n)) and not SPATNE.search(norm(n))]
    return [u for _, u in ([x for x in a if re.search(r"\.(pdf|docx?)$", x[0].strip(), re.I)] or a)][:nejvys]


def odkazy(h, u):
    """[(název, adresa)] dokumentů na stránce zakázky v E-ZAK."""
    out = []
    for m in re.finditer(r'(?s)<a\s[^>]*href="([^"]*document_(?:download_)?\d+[^"]*)"[^>]*>(.*?)</a>', h):
        if n := " ".join(html.unescape(re.sub(r"<[^>]+>", " ", m[2])).split()):
            out.append((n, urllib.parse.urljoin(u, html.unescape(m[1]))))
    return out
