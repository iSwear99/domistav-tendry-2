"""Doplní k zakázkám, co původní aplikace nemá: nabídkové ceny, přílohy smluv s rozpočtem, hodnotu a místo.

Seznam zakázek čte z veřejných dat původní aplikace, nic do ní nezapisuje. Výsledek:
  data/doplnky.js   doplněné údaje pro web
  data/kopie.js     poslední stažená data, aby web fungoval i bez původní aplikace
  data/rozpocty.js  položky oceněných rozpočtů, které zadavatelé zveřejnili v registru smluv
  data/urs.js       ceny ÚRS k položkám těchto rozpočtů (z místní databáze, viz urs.py)
  data/stav.json, registr.json, polozky.json    paměť sběrače, ať se nic nestahuje dvakrát (na web se nenahrává)
Spuštění: python -X utf8 sber/spust.py [--minut 40]
"""
import argparse, collections, datetime as dt, json, os, re, sys, threading, time, traceback, urllib.parse
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import hodnoty, parovani, poloha, registr, ucasti, urs, zdroje
from sit import TEMPO, Sit, web

KOREN = Path(__file__).resolve().parent.parent
ZDROJ = "https://iswear99.github.io/domistav-tendry/data/"
SOUBORY = ("tenders", "competition", "ucasti", "smlouvy", "ai_filter", "changes", "dokumenty", "meta")
KROKY = ("aktivni", "hodnoty", "okruh", "ucasti", "vypisy_registru", "dohledej")
LET_ZPET, POKUSU, NEJVIC_POMALYCH, HLEDANI = 4, 5, 20, 45      # naše účasti: kolik uzavřených let zpět, kolik pokusů o vadný profil, kolik zadavatelů na portálu s dlouhými pauzami a kolik minut nejvýš (a nejvýš 30 % běhu)
REJSTRIKY = ("https://zakazky.cenakhk.cz/profile_index.html", "https://zakazky.pardubickykraj.cz/profile_index.html")      # portály, kde má každá organizace kraje vlastní profil
VERZE_VYPISU = 2      # 2: zadavatel smlouvy soupeře je ten, kdo ji zveřejnil (při změně čtení se výpisy přečtou znovu)
DILEK = 360      # po kolika sekundách se práce znovu rozdělí a uloží
PROFILY_DOKUMENTU = ("vhodne-uverejneni.cz", "e-zakazky.cz")      # dokumenty zakázky uvádí jen strojový výpis profilu
BEZ_SOUBORU = ("nen.nipez.cz", "tenderarena.cz")      # dokumenty čtení roboty nedovolují
# písemné zprávy z Tender areny, které roboti číst nesmějí; přepsané ručně z veřejných profilů
RUCNI = json.loads((Path(__file__).parent / "rucni.json").read_text(encoding="utf-8"))
den = lambda s: dt.date.fromisoformat(s[:10])
stari = lambda dnes, kdy: (den(dnes) - den(kdy)).days if kdy else 9999


def zapis(cesta, text):
    """Přes dočasný soubor: přerušený zápis nesmí nechat web s půlkou dat."""
    cesta = Path(cesta); cesta.parent.mkdir(parents=True, exist_ok=True)
    t = cesta.with_name(cesta.name + ".tmp")
    t.write_text(text, encoding="utf-8", newline="\n")
    for i in range(5):
        try:
            return os.replace(t, cesta)
        except PermissionError:      # soubor má zrovna otevřený prohlížeč nebo zálohování
            time.sleep(1 + i)
    os.replace(t, cesta)


def zapis_js(cesta, jmeno, data):
    j = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c").replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")
    zapis(cesta, f"(globalThis.DT ??= {{}}).{jmeno} = {j};\n")


POLE = ("id", "title", "authority", "authority_ico", "kind", "value", "dist_km", "site_visit", "published", "deadline", "url", "place", "predmet", "cpv", "expired")


def mala_kopie(data, dnes):
    """Záložní kopie bez starých ukončených zakázek, ty web k ničemu nepotřebuje."""
    od = (den(dnes) - dt.timedelta(days=120)).isoformat()
    T = [{k: t[k] for k in POLE if k in t} for t in data["tenders"] if not t.get("expired") or max(t.get("published") or "", t.get("deadline") or "") >= od]
    return {**data, "tenders": T, "kdy": dnes}


v_trhu = lambda k: (k.get("dist_km") if k.get("dist_km") is not None else 999) <= 50 and 5e6 <= (k.get("price_contracted") or 0) <= 1e8
cen = lambda uc: sum(u.get("c") is not None for u in uc or [])


def poradi(data):
    """Naše účasti, potom okolní trh, potom zbytek; novější dřív."""
    u = {x["id"]: x for x in data["ucasti"]["ucasti"].values()}
    k = sorted((x for x in data["competition"] if x["id"] not in u), key=lambda x: (v_trhu(x), x.get("awarded") or ""), reverse=True)
    return [*u.values(), *k]


def znamych_cen(k, o):
    return max(cen(o.get("ceny")), sum(b.get("cena") is not None for b in k.get("bidders") or []))


def stahni_soubor(sit, u):
    """(konečná adresa, obsah); E-ZAK a PVU uvádějí stránku s odkazem na soubor."""
    if web(u) == "vhodne-uverejneni.cz":
        u = u.replace("a=detail&", "a=download&")
    b = sit.get(u)
    if b and b[:400].lstrip().lower().startswith((b"<!doctype", b"<html")):
        m = re.search(r'href="(document_\d+/[^"]+)"', b.decode("utf-8", "replace"))
        if not m:
            return u, None
        u = urllib.parse.urljoin(u, m[1]); b = sit.get(u)
    return u, b


def jmeno_souboru(u):
    n = urllib.parse.unquote(u.split("?")[0].rstrip("/").rsplit("/", 1)[-1])
    n = re.sub(r"^[0-9a-f]{32}-", "", n)
    return re.sub(r"-(pdf|docx?|xlsx?|zip)$", r".\1", n) if re.search(r"[a-z]{3}", n) and "index.php" not in n else "Smlouva na profilu zadavatele"


def patri(f, vitez, jedina):
    """Smlouva z profilu zadavatele je vítězova: je v ní jeho IČO, nebo je jediná možná a nejmenuje jinou firmu."""
    return not vitez or bool(set(vitez) & set(f.get("i") or [])) or jedina and not f.get("i")


vitezove = lambda k: {parovani.ico8(i) for i in re.split(r"[;,\s]+", k.get("winner_ico") or "") if i}


class Beh:
    def __init__(self, data, stav, sit, dnes, minut, uloz, dilek=DILEK, vypisy=None, stahni=None, polozky=None, ted=None, registr_vz=None):
        self.d, self.sit, self.dnes, self.uloz = data, sit, dnes, uloz
        self.konec, self.dilek, self.zkuseno = time.monotonic() + minut * 60, dilek, set()
        self.s = {k: stav.get(k) or {} for k in ("zakazky", "aktivni", "profily", "nen", "nen_nic", "soubory", "stranky", "ares", "hledano", "nove", "hodnoty")}
        self.ted, self.registr_vz = ted, {} if registr_vz is None else registr_vz
        self.vypisy, self.stahni, self.polozky, self.smlouvy_souperu = {} if vypisy is None else vypisy, stahni, {} if polozky is None else polozky, []
        self.zamek, self.pocty, self.mimo, self.puvodni = threading.Lock(), collections.Counter(), stav.get("mimo") or [], list(data["ucasti"]["ucasti"].values())
        self.minut = minut
        self.zarad()

    def zarad(self):
        """Dohledané účasti přidá k původním, aby se u nich hledaly ceny a smlouvy stejně jako u ostatních."""
        U = self.d["ucasti"]["ucasti"]
        self.pridane = []
        for u in sorted(self.s["nove"].values(), key=lambda u: not u["deadline"]):      # starší výpis lhůtu nemá, úplnější záznam má přednost
            if not ucasti.je_znama(u, [*self.puvodni, *self.pridane]):
                self.pridane.append(u)
        for u in self.pridane:
            U[u["id"]] = u
        self.k, self.nase, self.firmy = poradi(self.d), {x["id"] for x in U.values()}, souperi(self.d)
        self.vitezove = {i for k in self.k for i in vitezove(k)}
        for k in self.k:
            for i in [k["id"], *(k.get("slouceno") or [])]:
                if (x := RUCNI.get(i)) and x.get("ceny"):
                    self.o(k).update(cz="písemná zpráva", cu=x["cu"], ceny=[dict(n=c[0], i=c[1], c=c[2], **({"w": True} if "w" in c[3:4] else {}), **({"v": True} if "v" in c[3:4] else {}), **({"o": True} if "o" in c[3:4] else {}), **({"d": c[4]} if c[4:] else {})) for c in x["ceny"]])

    def o(self, k):
        return self.s["zakazky"].setdefault(k["id"], {})

    def po_webech(self, prace):
        """prace: [(adresa, parametr, funkce)]. Každý web jede svým tempem, weby běží vedle sebe."""
        weby, konec = collections.defaultdict(list), min(self.konec, time.monotonic() + self.dilek)
        for u, x, fce in prace:
            weby[web(u)].append((u, x, fce))
        def jeden(polozky):
            for u, x, fce in polozky:
                if time.monotonic() > konec or self.sit.mrtvy(u):
                    return
                self.zkuseno.add((fce.__name__, u))
                try:
                    fce(u, x)
                except Exception:      # jedna vadná stránka nesmí zastavit ostatní
                    self.pocty["chyby"] += 1
                    print("chyba", u, traceback.format_exc(limit=-2), file=sys.stderr)
        with ThreadPoolExecutor(24) as ex:
            list(ex.map(jeden, weby.values()))
        if self.uloz:
            self.uloz(self.vysledek(), self.pro_web())

    def dohledej(self):
        """Ceny a smlouvy ze všech webů najednou. Co jeden dílek zjistí (zprávu, smlouvu), z toho další čerpá."""
        while time.monotonic() < self.konec:
            vse = [*self.profily(), *self.nen(), *self.zpravy(), *self.smlouvy(), *self.jinde()]
            prace = [(u, x, f) for u, x, f in vse if (f.__name__, u) not in self.zkuseno and not self.sit.mrtvy(u)]
            if not prace:
                return
            self.po_webech(prace)
            print(dt.datetime.now().strftime("%H:%M"), "zbývá", len(prace), dict(self.pocty), flush=True)

    # ── naše účasti, které původní data nemají ──
    def ucasti(self):
        """Profily zadavatelů z okolí po letech zpět. Uzavřený rok se čte jednou, poslední rok vždy po měsíci."""
        konec, self.konec = self.konec, min(self.konec, time.monotonic() + min(HLEDANI, self.minut * .3) * 60)
        poradi_p = collections.Counter()
        for x, vaha in [*((u, 10000) for u in self.d["ucasti"]["ucasti"].values()), *((x, 1) for x in [*self.d["competition"], *self.d["tenders"]] if (x.get("dist_km") if x.get("dist_km") is not None else 999) <= 50)]:
            for u in (x.get("url"), x.get("authority_profile"), x.get("profile_url")):
                if p := parovani.profil_z(u):
                    poradi_p[p.replace("http://", "https://")] += vaha
        self.po_webech([(r, None, self._rejstrik) for r in REJSTRIKY if stari(self.dnes, (self.s["hledano"].get(r) or {}).get("kdy")) >= 30])
        for r in REJSTRIKY:
            for p in (self.s["hledano"].get(r) or {}).get("p", []):
                poradi_p[p] += 5000
        rok, pocet, vybrane = int(self.dnes[:4]), collections.Counter(), []
        for p, _ in poradi_p.most_common():      # stovky malých obcí na pomalém portálu by braly hodiny
            w = web(p); pocet[w] += 1
            if w not in TEMPO or pocet[w] <= NEJVIC_POMALYCH:
                vybrane.append(p)
        while time.monotonic() < self.konec:
            prace = []
            for p in vybrane:
                h = self.s["hledano"].get(p) or {}
                okna = [(f"{(den(self.dnes) - dt.timedelta(days=360)):%d%m%Y}", f"{den(self.dnes):%d%m%Y}", None)] if stari(self.dnes, h.get("kdy")) >= 30 else []
                okna = [o for o in okna if h.get("n", {}).get("", 0) < POKUSU]
                okna += [(f"0101{r}", f"3112{r}", r) for r in range(rok - 1, rok - LET_ZPET - 1, -1) if r not in h.get("r", []) and h.get("n", {}).get(str(r), 0) < POKUSU]
                prace += [(f"{p}/XMLdataVZ?od={a}&do={b}", (p, r), self._nase) for a, b, r in okna]
            prace = [x for x in prace if ("_nase", x[0]) not in self.zkuseno and not self.sit.mrtvy(x[0])]
            if not prace:
                break
            self.po_webech(prace)
            print(dt.datetime.now().strftime("%H:%M"), "profily k prohledání", len(prace), dict(self.pocty), flush=True)
        self.konec = konec
        self.zarad()

    def _rejstrik(self, r, _):
        p, strana, posledni = [], 1, 1
        while strana <= min(posledni, 40):
            b = self.sit.get(f"{r}?page={strana}")
            if b is None and not self.sit.neni(f"{r}?page={strana}"):
                return
            h = (b or b"").decode("utf-8", "replace")
            posledni = max([posledni, *map(int, re.findall(r"profile_index\.html\?page=(\d+)", h))])
            p += re.findall(r"profile_display_\d+\.html", h); strana += 1
        self.s["hledano"][r] = dict(kdy=self.dnes, p=[urllib.parse.urljoin(r, x) for x in dict.fromkeys(p)])

    def _nase(self, u, x):
        (p, rok), b = x, self.sit.get(u)
        if b is None and self.sit.neni(u) or b and "nemá vyplněn evidenční číslo profilu".encode() in b:
            b = b"<profil/>"      # profil už neexistuje, nebo výpis vůbec neumí
        h = self.s["hledano"].setdefault(p, {})
        if b is None or (z := ucasti.z_profilu(b, p)) is None:
            if not self.sit.odmitl(u):      # vadný profil se zkusí ještě v několika bězích, pak už neubírá čas ostatním
                n = h.setdefault("n", {}); n[str(rok or "")] = n.get(str(rok or ""), 0) + 1
            return
        if rok:
            h["r"] = sorted({*h.get("r", []), rok})
        else:
            h["kdy"] = self.dnes
        self.pocty["obdobi"] += 1
        for q in z:
            if max(q["deadline"] or "", q["awarded"], q["published"])[:4] >= str(int(self.dnes[:4]) - LET_ZPET - 1):
                if q["id"] not in self.s["nove"] or not rok:
                    self.s["nove"][q["id"]] = q; self.pocty["nase ucasti"] += 1

    # ── 1. profily zadavatelů ──
    def profily(self):
        podle, adresy = collections.defaultdict(list), collections.defaultdict(collections.Counter)
        for k in self.k:
            podle[parovani.ico8(k.get("authority_ico"))].append(k)
        for x in [*self.k, *self.d["tenders"]]:
            if (i := parovani.ico8(x.get("authority_ico"))) in podle:
                for u in (x.get("url"), x.get("authority_profile"), x.get("profile_url")):
                    if p := parovani.profil_z(u):
                        adresy[i][p.replace("http://", "https://")] += 1
        prace = []
        for i, zak in podle.items():      # zadavatelé jdou v pořadí důležitosti svých zakázek
            for p, _ in adresy[i].most_common(3):
                if i and stari(self.dnes, self.s["profily"].get(p)) >= 6:
                    prace.append((p, zak, self._profil))
        return prace

    def obdobi(self, p, zak):
        """Která období profilu číst: celý rok, když je tu zakázka, kterou jsme v něm ještě nehledali, jinak jen nové záznamy."""
        do, nove = den(self.dnes), [k for k in zak if p not in self.o(k).get("pf", [])]
        out = [(do - dt.timedelta(days=400 if nove or not self.s["profily"].get(p) else 45), do)]
        for k in nove:      # naše starší řízení leží mimo poslední rok
            if k["id"] in self.nase and (od := k.get("published") or k.get("deadline")) and den(od) - dt.timedelta(days=30) < out[0][0]:
                out.append((den(od) - dt.timedelta(days=30), min(den(k.get("awarded") or od) + dt.timedelta(days=120), out[0][0])))
        return out

    def _profil(self, p, zak):
        zaz, ok = [], True
        for od, do in self.obdobi(p, zak):
            while od <= do:
                kon = min(od + dt.timedelta(days=200), do)
                b = self.sit.get(f"{p}/XMLdataVZ?od={od:%d%m%Y}&do={kon:%d%m%Y}")
                z = None if b is None else zdroje.cti_profil(b)
                if z is None:
                    ok = False
                else:
                    zaz += z
                od = kon + dt.timedelta(days=1)
        for k in zak:
            if ok:
                self.o(k)["pf"] = sorted({*self.o(k).get("pf", []), p})
            n = parovani.vsechny(k, zaz)
            if not n:
                continue
            o = self.o(k)
            self._ceny(k, o, n[0][1]["uc"], "profil zadavatele", p)
            if not o.get("reg") and (r := [r for _, c in n for r in c["reg"]]):
                o["reg"] = r[0]
            dok = list(dict.fromkeys(d for z, _ in n for d in z["dok"]))
            casti = max(len(z["casti"]) for z, _ in n) > 1      # smlouvy visí u celé zakázky, čí jsou, prozradí jen jejich text
            if (z := [u for t, _, u in dok if "zpráva" in t.lower()] or [u for t, _, u in dok if "výběr" in t.lower()]):
                o["zz"] = z[-3:]
            if s := [[nz, u, casti] for t, nz, u in dok if t.lower() == "smlouva"]:
                o["sml"] = s[:20]
        if ok:
            self.s["profily"][p] = self.dnes; self.pocty["profily"] += 1

    def _ceny(self, k, o, uc, odkud, adresa):
        uc = parovani.over_ceny(parovani.dopln_ico(uc, k.get("bidders")), k)
        if uc and (cen(uc), len(uc)) > (cen(o.get("ceny")), len(o.get("ceny") or [])):
            o.update(ceny=[{x: v for x, v in u.items() if v not in (False, "") or x in "nic"} for u in uc], cz=odkud, cu=adresa)

    # ── 2. výsledky na NEN ──
    def nen(self):
        prace = []
        for k in self.k:
            m = re.match(r"https://(?:www\.)?nen\.nipez\.cz/verejne-zakazky/detail-zakazky/(N[\w-]+)", k.get("url") or "")
            if m and (znamych_cen(k, self.o(k)) < max(1, len(k.get("bidders") or []))) and stari(self.dnes, self.s["nen"].get(k["id"])) >= 30 and stari(self.dnes, self.s["nen_nic"].get(k["id"])) >= 7:
                prace.append((f"https://nen.nipez.cz/verejne-zakazky/detail-zakazky/{m[1]}/vysledek", k, self._nen))
        return prace

    def _nen(self, u, k):
        b = self.sit.get(u)
        uc = zdroje.cti_nen(b.decode("utf-8", "replace")) if b else None
        if uc is not None:
            self._ceny(k, self.o(k), uc, "NEN", u); self.s["nen"][k["id"]] = self.dnes; self.pocty["nen"] += 1
        elif b or not self.sit.odmitl(u):
            self.s["nen_nic"][k["id"]] = self.dnes

    # ── 3. písemné zprávy ──
    def zpravy(self):
        prace = []
        for k in self.k:
            o = self.o(k)
            uc = o.get("ceny") or k.get("bidders") or []
            if len(uc) > 1 and znamych_cen(k, o) < len(uc):
                prace += [(u, k, self._zprava) for u in o.get("zz") or [] if web(u) not in BEZ_SOUBORU and u not in self.s["soubory"]]
        return prace

    def _zprava(self, u, k):
        kon, b = stahni_soubor(self.sit, u)
        if b is None:
            if not self.sit.odmitl(u):
                self.s["soubory"][u] = dict(kdy=self.dnes)
            return
        self.s["soubory"][u] = dict(kdy=self.dnes); self.pocty["zpravy"] += 1
        s, o = zdroje.strany(b), self.o(k)
        zaklad = o.get("ceny") or [dict(n=x.get("nazev") or "", i=x.get("ico") or "", c=x.get("cena"), v=bool(x.get("vyloucen")), o=bool(x.get("odstoupil")), d=x.get("duvod") or "") for x in k.get("bidders") or []]
        if s and (c := zdroje.ceny_z_textu("\n".join(s), zaklad, k)):
            nove = [{**x, **({"c": c[i], "z": 1} if x.get("c") is None and i in c else {})} for i, x in enumerate(zaklad)]
            if cen(nove) > cen(zaklad):
                o.update(ceny=nove, cz="písemná zpráva", cu=kon); self.pocty["ceny ze zprav"] += 1

    # ── 4. smlouvy a rozpočty ──
    def registr_z(self, k, jistota=False):
        s = self.d["smlouvy"]
        l = next((s["links"][i] for i in [k["id"], *(k.get("slouceno") or [])] if i in s["links"]), {})
        # přesný odkaz z profilu má přednost před dohledaným podle firmy a data
        o = self.o(k)
        r = o.get("reg") or (l.get("url") if l.get("confidence") == "high" else k.get("registr_url") or o.get("rs"))
        if not jistota:
            return r or l.get("url")
        return (r, False) if r else (l.get("url"), bool(l.get("url")))

    def vypisy_registru(self):
        """Měsíční výpisy celého registru: smlouva, kterou původní data nenašla, přílohy a dodatky."""
        if not self.stahni:
            return
        dvojice = {(parovani.ico8(k.get("authority_ico")), i) for k in self.k for i in vitezove(k)}
        zacatky = [k["awarded"] for k in self.k if k.get("awarded") and vitezove(k) and k["awarded"] >= "2016-07"]
        pary = [(den(k["awarded"]), f"{a}:{i}") for k in self.k if k.get("awarded") and (a := parovani.ico8(k.get("authority_ico"))) for i in vitezove(k)]
        tri_roky = den(self.dnes) - dt.timedelta(days=3 * 365 + 31)
        for m in registr.mesice((den(min(zacatky)) - dt.timedelta(days=10)).isoformat() if zacatky else self.dnes, self.dnes):
            v = self.vypisy.get(m) or {}
            zacatek = dt.date(int(m[:4]), int(m[5:]), 1)
            konec = zacatek + dt.timedelta(days=31 + 45)      # zveřejňuje se do 30 dnů
            # co se v měsíci hledá: dvojice zakázek, jejichž smlouva mohla vyjít právě tehdy, a soupeři za poslední 3 roky
            dv = sorted({p for d, p in pary if d - dt.timedelta(days=30) <= zacatek + dt.timedelta(days=31) and d + dt.timedelta(days=150) >= zacatek})
            fi = sorted(self.firmy) if zacatek + dt.timedelta(days=31) >= tri_roky else []
            nove = set(dv) - set(v.get("dv", [])) or set(fi) - set(v.get("f", []))
            if time.monotonic() > self.konec or v and v.get("ver") == VERZE_VYPISU and not nove and (stari(self.dnes, v["kdy"]) < 6 or den(v["kdy"]) > konec):
                continue
            try:
                self.vypisy[m] = dict(kdy=self.dnes, ver=VERZE_VYPISU, dv=dv, f=fi, z=self.stahni(m, dvojice, self.firmy)); self.pocty["vypisy"] += 1
            except (OSError, ValueError, SyntaxError) as e:
                self.pocty["chyby"] += 1; print("výpis registru", m, repr(e), file=sys.stderr)
        podle, vse = collections.defaultdict(list), registr.posledni([x for v in self.vypisy.values() for x in v["z"]])
        for x in vse:
            podle[x["a"], x["w"]].append(x)
        self.smlouvy_souperu = smlouvy_souperu(vse, self.firmy, self.dnes)
        for k in self.k:
            z = [x for i in vitezove(k) for x in podle.get((parovani.ico8(k.get("authority_ico")), i), [])]
            if not z:
                continue
            o, r = self.o(k), self.registr_z(k)
            s, dod = registr.prirad(k, z, r)
            if not s:
                continue
            if s["u"] != r:
                o["rs"] = s["u"]
            if self.registr_z(k) == s["u"]:
                o["pr"], o["prz"] = [dict(n=n, u=u) for n, u in s["pr"]], s["u"]
                o["dod"] = [[x["d"], x["u"], x["c"]] for x in dod]
                if k["id"] in self.nase:      # u našich řízení i položky z dodatků
                    o["pr"] += [dict(n=n, u=u, d=1) for x in dod for n, u in x["pr"]]

    def smlouvy(self):
        prace = []
        for k in self.k:
            r, o = self.registr_z(k), self.o(k)
            if r and o.get("prz") != r:
                zname = self.d["smlouvy"]["prilohy"].get(r)
                if zname:
                    o["pr"], o["prz"] = [dict(n=p["nazev"], u=p["url"]) for p in zname], r
                else:
                    prace.append((r, k, self._registr))
        for k in self.k:
            o = self.o(k)
            if k.get("price_contracted") and k["price_contracted"] < 1e6:
                continue
            pr = sorted(o.get("pr") or [], key=lambda p: not zdroje.podle_nazvu(p["n"]))[:20 if k["id"] in self.nase else 8]
            kand = [p["u"] for p in pr] + ([] if pr and k["id"] not in self.nase else [x[1] for x in o.get("sml") or []])
            prace += [(u, k, self._soubor) for u in kand if web(u) not in BEZ_SOUBORU and u not in self.s["soubory"] and re.search(r"\.(pdf|xlsx|docx)\b|document|stazenisouboru|index\.php", u, re.I)]
        return prace

    def jinde(self):
        """Rozpočty soupeřů z jejich jiných zakázek: u našich řízení je vítěz často nezveřejní."""
        f = sorted(((n, u) for x in self.smlouvy_souperu for n, u in x["pr"] if u not in self.s["soubory"] and re.search(r"\.(pdf|xlsx|docx)\b", u, re.I) and not NEZAJIMA.search(zdroje.norm(n))), key=lambda x: not zdroje.podle_nazvu(x[0]))
        return [(u, None, self._soubor) for _, u in f]

    def _registr(self, r, k):
        b = self.sit.get(r)
        if b is not None:
            self.o(k).update(pr=[dict(n=n, u=u) for n, u in zdroje.cti_registr(b.decode("utf-8", "replace"))], prz=r); self.pocty["registr"] += 1

    def _soubor(self, u, k):
        kon, b = stahni_soubor(self.sit, u)
        if b is None and not self.sit.odmitl(u):      # soubor na webu není; znovu ho hledat nemá smysl
            self.s["soubory"][u] = dict(kdy=self.dnes, r=None)
        if b is not None:
            self.s["soubory"][u] = dict(kdy=self.dnes, **self.posudek(u, b), **({"u": kon} if kon != u else {})); self.pocty["soubory"] += 1

    def posudek(self, u, b):
        p = zdroje.posud_soubor(b, self.vitezove)
        if pol := p.pop("pol", None):
            self.polozky[u] = pol
        return p

    def prilohy(self, o, vitez=()):
        """Přílohy pro web: r 2 = uvnitř jsou oceněné položky, 1 = jen podle názvu, 0 = bez rozpočtu, d = z dodatku."""
        out = []
        for n, u, jiste, d in [*((p["n"], p["u"], None, p.get("d")) for p in o.get("pr") or []), *((x[0], x[1], not x[2:] or not x[2], None) for x in o.get("sml") or [])]:
            f = self.s["soubory"].get(u) or {}
            if jiste is not None and not patri(f, vitez, jiste):
                continue
            r = 2 if f.get("r") == 2 else int(zdroje.podle_nazvu(n))
            out.append({"n": n or jmeno_souboru(f.get("u") or u), "u": f.get("u") or u, "r": r, **({"d": 1} if d else {}), **({"s": f["s"]} if f.get("s") else {}), **({"p": f["p"]} if f.get("p") else {}), **({"pol": 1} if self.polozky.get(f.get("u") or u) else {})})
        return out

    # ── 5. aktivní zakázky ──
    def ares(self, ico):
        ico = parovani.ico8(ico)
        if ico and ico not in self.s["ares"] and (b := self.sit.get("https://ares.gov.cz/ekonomicke-subjekty-v-be/rest/ekonomicke-subjekty/" + ico)):
            s = json.loads(b).get("sidlo") or {}
            self.s["ares"][ico] = [s.get("nazevObce"), zdroje.kraj_kod(s.get("nazevKraje"))]
        return self.s["ares"].get(ico)

    def aktivni(self):
        T = [t for t in self.d["tenders"] if not t.get("expired")]
        adr = lambda t: re.sub(r"/profile_display_\d+\.html/(contract_display_)", r"/\1", t.get("url") or "")
        self.po_webech([(adr(t), t, self._stranka) for t in sorted(T, key=lambda t: self.s["stranky"].get(t["id"], {}).get("kdy") or "") if re.search(r"vhodne-uverejneni\.cz/|contract_display_\d+", adr(t)) and (self.s["stranky"].get(t["id"], {}).get("kdy") != self.dnes or "contract_display" in adr(t) and "dok" not in self.s["stranky"][t["id"]])])
        for t in T:
            o = self.s["stranky"].get(t["id"], {})
            self.s["aktivni"][t["id"]] = poloha.urci(t, {k: v for k, v in o.items() if k not in ("kdy", "puv", "dok")}, self.ares)
            if "lhuta" in o:
                self.s["aktivni"][t["id"]]["puv"] = o.get("puv", "")
        zive = {t["id"] for t in T}
        for cast in ("aktivni", "stranky"):
            self.s[cast] = {i: o for i, o in self.s[cast].items() if i in zive}

    def _stranka(self, u, t):
        if b := self.sit.get(u):
            self.s["stranky"][t["id"]] = dict(kdy=self.dnes, puv=(t.get("deadline") or "")[:10], **zdroje.cti_stranku(h := b.decode("utf-8", "replace"), t["title"]), dok=hodnoty.vyber_dokumenty(hodnoty.odkazy(h, u))); self.pocty["stranky"] += 1

    # ── 5b. předpokládané hodnoty, které původní data nemají ──
    def hodnoty(self):
        T = {t["id"]: t for t in self.d["tenders"] if not t.get("expired") and not t.get("value") and not self.s["stranky"].get(t["id"], {}).get("value")}
        H = self.s["hodnoty"] = {i: o for i, o in self.s["hodnoty"].items() if i in T}
        if not T:
            return
        M = hodnoty.mesice(self.dnes)
        for m in M:
            if m not in self.registr_vz and (b := self.sit.get(hodnoty.VYPIS.format(m))) and (z := hodnoty.cti_registr(b)):
                self.registr_vz[m] = z
        for m in set(self.registr_vz) - set(M):
            del self.registr_vz[m]
        registr_vz, ted = [x for m in M for x in self.registr_vz.get(m, [])], self._ted(sorted({i for t in T.values() if (i := parovani.ico8(t.get("authority_ico")))}))
        for i, t in T.items():
            a = [hodnoty.najdi(t, registr_vz), hodnoty.najdi(t, ted, "ted")]
            if n := next((x for x in a if x and x.get("v")), None):
                H[i] = dict(h=n)
            elif any(a) and not H.get(i, {}).get("h", {}).get("v"):
                H.setdefault(i, {})["ne"] = 1
        zbyva, prace, profily = {i: t for i, t in T.items() if not H.setdefault(i, {}).get("h", {}).get("v")}, [], collections.defaultdict(list)
        for i, t in zbyva.items():
            u, o = t.get("url") or "", H[i]
            if "nen.nipez.cz/" in u and "/detail-zakazky/" in u and o.get("kdy") != self.dnes:
                prace.append((u, i, self._hodnota_nen))
            elif web(u) in PROFILY_DOKUMENTU and "dok" not in o and (p := parovani.profil_z(u) or web(u) == "vhodne-uverejneni.cz" and f"https://www.vhodne-uverejneni.cz/profil/{parovani.ico8(t.get('authority_ico'))}"):
                profily[p].append(t)
        self.po_webech([*prace, *((p, z, self._dokumenty_z_profilu) for p, z in profily.items())])
        self.po_webech([(d, (i, t["kind"]), self._hodnota_dok) for i, t in zbyva.items() for d in [*(self.s["stranky"].get(i, {}).get("dok") or []), *(H[i].get("dok") or [])] if d not in H[i].get("cteno", [])])
        self.pocty["hodnoty"] = sum(1 for o in H.values() if o.get("h"))

    def _ted(self, ica):
        """Oznámení všech zadavatelů najednou; výpadek TED nic nemění, dřív nalezené hodnoty zůstávají."""
        out = []
        try:
            for strana in range(1, 9) if self.ted and ica else ():
                d = self.ted(hodnoty.dotaz_ted(ica, self.dnes, strana)); out += hodnoty.cti_ted(d)
                if len(d.get("notices") or []) < 250:
                    break
                time.sleep(1.5)
        except (OSError, ValueError) as e:
            print("TED neodpověděl:", type(e).__name__, file=sys.stderr)
        return out

    def _hodnota_nen(self, u, i):
        if b := self.sit.get(u):
            self.s["hodnoty"][i]["kdy"] = self.dnes
            if v := hodnoty.z_nen(b.decode("utf-8", "replace")):
                self.s["hodnoty"][i]["h"] = dict(v=v, z="nen")

    def _dokumenty_z_profilu(self, p, zak):
        od = min(t.get("published") or self.dnes for t in zak)[:10]
        d = lambda x: "".join(reversed(x.split("-")))
        if (b := self.sit.get(f"{p}/XMLdataVZ?od={d((dt.date.fromisoformat(od) - dt.timedelta(days=10)).isoformat())}&do={d(self.dnes)}")) is None or (Z := zdroje.cti_profil(b)) is None:
            return
        for t in zak:
            D = [x for z in Z if zdroje.norm(z["nazev"]) == zdroje.norm(t["title"]) for x in z["dok"]]
            D = [(f"{typ} {n}", u) for typ, n, u in sorted(D, key=lambda x: "výzva" not in x[0].lower())]
            self.s["hodnoty"][t["id"]]["dok"] = hodnoty.vyber_dokumenty(D, 4)

    def _hodnota_dok(self, u, x):
        i, druh = x
        o, (kon, b) = self.s["hodnoty"][i], stahni_soubor(self.sit, u)
        if not b and not self.sit.neni(u):
            return
        o.setdefault("cteno", []).append(u)
        h = hodnoty.z_dokumentu(" ".join(zdroje.strany(b) or [])) if b else None
        if not h or o.get("h", {}).get("v") or "min" in h and (druh != "VZ" or o.get("h")):      # zákonný strop jistoty se zakázek malého rozsahu netýká
            return
        o["h"] = {**h, "u": kon}

    # ── 6. stejnojmenné obce v konkurenci ──
    def okruh(self):
        self.mimo, pocty = [], collections.Counter(zdroje.norm(j) for j in poloha.JMENA.values())
        for k in self.d["competition"]:
            m = poloha.OBECNI.match(zdroje.norm(k["authority"]))
            if m and (k.get("dist_km") if k.get("dist_km") is not None else 999) <= 50 and pocty[m[2]] > 1 and time.monotonic() < self.konec:
                kraj = (self.ares(k.get("authority_ico")) or [0, None])[1]
                c = poloha._obec(m[2], cely=True)
                if c and poloha.spor(c, kraj):
                    self.mimo.append(k["id"])

    def vysledek(self):
        return dict(meta=dict(kdy=self.dnes), mimo=self.mimo, **self.s)

    def pro_web(self):
        Z, podle = {}, {k["id"]: k for k in self.k}
        for i in podle:
            o = self.s["zakazky"].get(i) or {}
            x = {k: o[k] for k in ("ceny", "cz", "cu", "dod") if o.get(k)}
            r, nejista = self.registr_z(podle[i], True)
            if r:
                x["reg"] = r
            if nejista:
                x["low"] = 1   # smlouva dohledaná jen podle firmy a data: web upozorní
            if p := self.prilohy(o, vitezove(podle[i])):
                x["pr"] = p
            if v := next((RUCNI[j]["res"] for j in [i, *(podle[i].get("slouceno") or [])] if RUCNI.get(j, {}).get("res")), None):
                x["res"] = v
            if x:
                Z[i] = x
        return dict(meta=dict(kdy=self.dnes), zakazky=Z, aktivni={i: {**a, **({"h": h["h"]} if (h := self.s["hodnoty"].get(i, {})).get("h") else {"hn": 1} if h.get("ne") else {})} for i, a in self.s["aktivni"].items()}, mimo=self.mimo, ucasti=self.pridane)


NEZAJIMA = re.compile(r"harmonogram|pojist|plna moc|\bgdpr\b|obchodni podminky|vykres|bankovni zaruka|\bvop\b")


def souperi(data):
    """Firmy z našich řízení včetně nás: naše ceny jsou potřeba k porovnání."""
    U = data["ucasti"]["ucasti"].values()
    return {i for u in U for i in [*vitezove(u), *(parovani.ico8(b.get("ico")) for b in u.get("bidders") or [])] if i}


def smlouvy_souperu(vse, firmy, dnes):
    """Stavební smlouvy soupeřů nad milion korun za poslední tři roky, nejnovější první."""
    od = (den(dnes) - dt.timedelta(days=3 * 365)).isoformat()
    return sorted((x for x in vse if x["w"] in firmy and (x["d"] or "") >= od and (x["c"] or (x["cd"] or 0) / 1.21) >= 1e6 and not x["nav"]), key=lambda x: x["d"], reverse=True)


def rozpocty(data, stav, vypisy, polozky):
    """Oceněné rozpočty po položkách: r rozpočty, f názvy firem, p [kód, popis, jednotka, [pořadí rozpočtu, množství, cena, …]]."""
    nase, f, out, dnes = data["ucasti"]["ucasti"], {}, {}, (stav.get("meta") or {}).get("kdy") or dt.date.today().isoformat()
    for x in [*data["competition"], *nase.values()]:
        for b in x.get("bidders") or []:
            if i := parovani.ico8(b.get("ico")):
                f[i] = b.get("nazev") or f.get(i)
        if len(v := list(vitezove(x))) == 1 and x.get("winner"):
            f[v[0]] = x["winner"]
    nase_id = {x["id"] for x in nase.values()}
    def pridej(u, pole):
        s = stav["soubory"].get(u) or {}
        if polozky.get(u) and s.get("r") == 2 and u not in out:
            out[u] = {**pole, "u": s.get("u") or u, "n": len(polozky[u]), **({"s": s["s"]} if s.get("s") else {})}
    for k in poradi(data):
        o, v = stav["zakazky"].get(k["id"]) or {}, sorted(vitezove(k))
        for q in [*(o.get("pr") or []), *(dict(u=x[1]) for x in o.get("sml") or [] if patri(stav["soubory"].get(x[1]) or {}, v, not x[2:] or not x[2]))]:
            if v:
                pridej(q["u"], {"w": v[0], "t": k["title"], "a": k["authority"], "d": k.get("awarded") or "", "c": k.get("winner_cena") or k.get("price_contracted"), "k": k["id"], **({"nase": 1} if k["id"] in nase_id else {}), **({"dod": 1} if q.get("d") else {}), **({"sdr": len(v)} if len(v) > 1 else {})})
    for x in smlouvy_souperu(registr.posledni([x for m in vypisy.values() for x in m["z"]]), souperi(data), dnes):
        for _, u in x["pr"]:
            pridej(u, {"w": x["w"], "t": x["p"], "a": x["an"], "d": x["d"], "c": x["c"] or round(x["cd"] / 1.21, 2), **({"sdr": x["sdr"]} if x.get("sdr") else {})})
            f.setdefault(x["w"], x["wn"])
    p = {}
    for n, u in enumerate(out):
        for kod, popis, mj, q, c in polozky[u]:
            p.setdefault((kod, zdroje.norm(popis), mj.lower()), [kod, popis, mj, []])[3].extend((n, round(q, 3), round(c, 2)))
    return dict(r=list(out.values()), f={r["w"]: f.get(r["w"]) or r["w"] for r in out.values()}, p=list(p.values()))


def sber(data, stav, sit, dnes, minut=40, uloz=None, kroky=KROKY, dilek=DILEK, vypisy=None, stahni=None, polozky=None, ted=None, registr_vz=None):
    b = Beh(data, stav, sit, dnes, minut, uloz, dilek, vypisy, stahni, polozky, ted, registr_vz)
    for k in kroky:
        getattr(b, k)()
        print(dt.datetime.now().strftime("%H:%M"), k, dict(b.pocty), flush=True)
    return b.vysledek(), b.pro_web()


def main():
    p = argparse.ArgumentParser(); p.add_argument("--minut", type=float, default=40); p.add_argument("--kroky", default=",".join(KROKY))
    a = p.parse_args()
    D, sit = KOREN / "data", Sit()
    zamek = D / "bezi.lock"; D.mkdir(exist_ok=True)
    if zamek.exists() and time.time() - zamek.stat().st_mtime < (a.minut + 60) * 60:
        sys.exit("Sběr už běží.")
    zamek.write_text(str(os.getpid()))
    try:
        data = {}
        for n in SOUBORY:
            b = sit.get(ZDROJ + n + ".json")
            if b is None:
                sys.exit(f"Data původní aplikace se nepodařilo stáhnout ({n}). Dosavadní soubory zůstaly beze změny.")
            data[n] = json.loads(b)
        if len(data["tenders"]) < 100 or len(data["competition"]) < 100:
            sys.exit("Stažená data jsou podezřele malá. Dosavadní soubory zůstaly beze změny.")
        st = json.loads((D / "stav.json").read_text(encoding="utf-8")) if (D / "stav.json").exists() else {}
        dnes = dt.date.today().isoformat()

        # paměť výpisů registru a vytěžené položky: velké soubory, ukládají se jen při změně
        cti = lambda n: json.loads((D / n).read_text(encoding="utf-8")) if (D / n).exists() else {}
        vypisy, polozky, registr_vz, ulozeno = cti("registr.json"), cti("polozky.json"), cti("registr_vz.json"), {}

        def uloz(s, w):
            for n, x in (("registr.json", vypisy), ("polozky.json", polozky), ("registr_vz.json", registr_vz)):
                znak = (",".join(sorted(x)) if n == "registr_vz.json" else len(x), sum(hash(v["kdy"]) for v in x.values()) if n == "registr.json" else 0)
                if ulozeno.get(n) != znak:
                    zapis(D / n, json.dumps(x, ensure_ascii=False, separators=(",", ":"))); ulozeno[n] = znak
            zapis(D / "stav.json", json.dumps(s, ensure_ascii=False, separators=(",", ":")))
            zapis_js(D / "doplnky.js", "DOPLNKY", w)
            zapis_js(D / "rozpocty.js", "ROZPOCTY", rozpocty(data, s, vypisy, polozky))
        zapis_js(D / "kopie.js", "KOPIE", mala_kopie(data, dnes))
        uloz(*sber(data, st, sit, dnes, a.minut, uloz, a.kroky.split(","), vypisy=vypisy, stahni=registr.stahni, polozky=polozky, ted=hodnoty.stahni_ted, registr_vz=registr_vz))
        try:
            print(dt.datetime.now().strftime("%H:%M"), "kódů ÚRS", urs.obnov(D), flush=True)
        except Exception:      # ceny ÚRS jsou doplněk, bez nich se zveřejní dosavadní
            print("chyba ÚRS", traceback.format_exc(limit=-2), file=sys.stderr)
    finally:
        zamek.unlink(missing_ok=True)


if __name__ == "__main__":
    main()
