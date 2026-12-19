"""Čtení veřejných zdrojů: XML profilů zadavatelů, NEN, registr smluv, písemné zprávy, stránky zakázek.

Samé čisté funkce nad staženým obsahem, síť je v sit.py."""
import html, io, re, time, unicodedata, urllib.parse, xml.etree.ElementTree as ET, zipfile

import polozky

KRAJE = {"CZ010": "Hlavní město Praha", "CZ020": "Středočeský kraj", "CZ031": "Jihočeský kraj", "CZ032": "Plzeňský kraj",
         "CZ041": "Karlovarský kraj", "CZ042": "Ústecký kraj", "CZ051": "Liberecký kraj", "CZ052": "Královéhradecký kraj",
         "CZ053": "Pardubický kraj", "CZ063": "Kraj Vysočina", "CZ064": "Jihomoravský kraj", "CZ071": "Olomoucký kraj",
         "CZ072": "Zlínský kraj", "CZ080": "Moravskoslezský kraj"}


def norm(s):
    s = "".join(c for c in unicodedata.normalize("NFKD", s or "") if not unicodedata.combining(c)).lower()
    return " ".join("".join(c if c.isalnum() else " " for c in s).split())


KOD = {norm(v).replace("kraj", "").strip(): k for k, v in KRAJE.items()}
kraj_kod = lambda s: KOD.get(norm(s).replace("kraj", "").strip())


def cislo(s):
    s = re.sub(r"[\s\xa0\u202f]", "", str(s or ""))
    s = s.replace(".", "").replace(",", ".") if "," in s else s
    try:
        return float(s)
    except ValueError:
        return None


# ── profil zadavatele (XML podle vyhlášky 168/2016 Sb.) ─────────────────────
tag = lambda e: e.tag.rsplit("}", 1)[-1].lower()


def prvni(e, *jmena):
    for x in e.iter():
        if tag(x) in jmena and (x.text or "").strip():
            return x.text.strip()
    return ""


def adresa(u):
    u = html.unescape((u or "").strip())
    return u if not u or u.startswith(("http://", "https://")) else "https://" + u.lstrip("/")


def _ucastnik(e):
    c = cislo(prvni(e, "nabidkova_cena_bez_dph", "cena_bez_dph"))
    return dict(n=prvni(e, "nazev_subjektu", "nazev_dodavatele", "nazev_ucastnika"), i=prvni(e, "ico"), c=c if c and c >= 1000 else None,
                v=prvni(e, "ucastnik_vyloucen") in ("1", "true"), o=prvni(e, "ucastnik_odstoupil") in ("1", "true"), d=prvni(e, "duvod_vylouceni"))


def cti_profil(b):
    """[{ico, ids, nazev, casti: [{nazev, uc, ceny, reg}], dok: [(typ, název, adresa)]}]; None, když místo profilu přišla hláška."""
    try:
        koren = ET.fromstring(b.lstrip(b"\xef\xbb\xbf \r\n\t"))
    except (ET.ParseError, ValueError):
        return None
    if tag(koren) == "html":
        return None
    ico, out = prvni(koren, "ico_zadavatele", "ico_vlastni"), []      # druhá jména polí: výpis podle starší vyhlášky
    for z in (e for e in koren.iter() if tag(e) == "zakazka"):
        casti = [e for e in z.iter() if tag(e) == "cast_zakazky"] or [z]
        out.append(dict(
            ico=ico, nazev=prvni(z, "nazev_vz"),
            ids={e.text.strip() for e in z.iter() if tag(e) in ("id_objektu", "id_nipez", "evidencni_cislo_vvz", "kod_vz_na_profilu", "kod_vz_na_vvz") and (e.text or "").strip()} - {""},
            casti=[dict(nazev=prvni(c, "nazev_casti_vz"), uc=[u for e in c.iter() if tag(e) == "ucastnik" and (u := _ucastnik(e))["n"]],
                        ceny=[v for e in c.iter() if tag(e) in ("smluvni_cena_bez_dph", "cena_celkem_dle_smlouvy_bez_dph") and (v := cislo(e.text))],
                        reg=[adresa(e.text) for e in c.iter() if tag(e) == "url_v_registru_smluv" and "/smlouva/" in (e.text or "")]) for c in casti],
            dok=[(prvni(d, "typ_dokumentu"), prvni(d, "jiny_dokument_nazev"), adresa(prvni(d, "url"))) for d in z.iter() if tag(d) == "dokument" and prvni(d, "url")]))
        if len(out[-1]["ids"]) > 1 and len(casti) == 1:      # číslo části není číslo zakázky
            out[-1]["ids"] = {prvni(z, "id_objektu")} | {i for i in out[-1]["ids"] if re.match(r"[ZPN]\d", i)}
    return out


# ── výsledek na NEN ─────────────────────────────────────────────────────────
def cti_nen(h):
    """Účastníci z veřejné stránky výsledku; None, když stránka výsledek nenese."""
    h = html.unescape(h)
    i = h.find("<h2>Seznam účastníků</h2>")
    if i < 0:
        return None
    out = []
    for r in re.findall(r'<tr[^>]*>(.*?)</tr>', h[i:], re.S):
        b = {k: re.sub(r"<[^>]+>", "", v).strip() for k, v in re.findall(r'<td[^>]*data-title="([^"]+)"[^>]*>(.*?)</td>', r, re.S)}
        if b.get("Úřední název"):
            c = cislo(b.get("Nabídková cena bez DPH")) if b.get("Měna", "CZK") == "CZK" else None
            out.append(dict(n=b["Úřední název"], i="", c=c if c and c >= 1000 else None, v=False, o=False, d="", w=b.get("Dodavatel byl vybrán") == "Ano"))
    return out


# ── registr smluv ───────────────────────────────────────────────────────────
def cti_registr(h):
    out = {}
    for p in re.findall(r'/smlouva/soubor/\d+/[^"<>\s]+', h):
        out.setdefault(p, (urllib.parse.unquote(p.split("?")[0].rsplit("/", 1)[-1]), "https://smlouvy.gov.cz" + html.unescape(p)))
    return list(out.values())


# ── texty dokumentů ─────────────────────────────────────────────────────────
def strany(b):
    """Text po stranách; None, když ho soubor nenese (sken, poškozený soubor)."""
    try:
        if b[:4] == b"%PDF":
            from pypdf import PdfReader
            konec, s = time.monotonic() + 120, []      # jeden zamotaný výkres nesmí zdržet celý sběr
            for p in PdfReader(io.BytesIO(b)).pages[:600]:
                if time.monotonic() > konec:
                    break
                s.append(p.extract_text() or "")
            return s
        if b[:2] == b"PK":
            with zipfile.ZipFile(io.BytesIO(b)) as z:
                if "word/document.xml" in z.namelist():
                    x = z.read("word/document.xml").decode("utf-8", "replace")
                    return [html.unescape(re.sub(r"<[^>]+>", " ", re.sub(r"</w:p>", "\n", x)))]
    except Exception:      # cizí soubory bývají poškozené nejrůznějšími způsoby, sběr kvůli nim nesmí skončit
        pass
    return None


CASTKA = re.compile(r"(?<![\d.,/])(\d{1,3}(?:[ .\xa0]\d{3})+(?:,\d{1,2})?|\d{5,}[,.]\d{2})(?![\d/])")
FORMA = re.compile(r"\b(spol s r o|s r o|a s|v o s|k s|z s|spolecnost|druzstvo)\b")


def ceny_z_textu(text, uc, k):
    """{pořadí účastníka: cena} z písemné zprávy. Hledá částku mezi jménem firmy a jménem další firmy.

    Výsledek platí, jen když jsou aspoň dvě ceny a cena vítěze sedí na smlouvu."""
    t, ref = re.sub(r"[\s\xa0]+", " ", text), k.get("price_contracted")
    plocho, mapa = [], []
    for i, ch in enumerate(t):                      # hledání jmen bez mezer a diakritiky: PDF slova často rozděluje
        for c in unicodedata.normalize("NFKD", ch).lower():
            if c.isalnum():
                plocho.append(c); mapa.append(i)
    plocho, mista = "".join(plocho), []
    for n, u in enumerate(uc):
        jadro = FORMA.sub(" ", norm(u["n"])).replace(" ", "")
        for vzor in {u.get("i") or "", jadro if len(jadro) >= 5 else ""} - {""}:
            mista += [(mapa[m.start()], mapa[m.end() - 1] + 1, n) for m in re.finditer(re.escape(vzor), plocho)]
    mista.sort()
    out = {}
    for j, (_, konec, n) in enumerate(mista):
        if n in out:
            continue
        dal = next((z for z, _, m in mista[j + 1:] if m != n), konec + 600)
        usek = t[konec:min(dal, konec + 600)]
        v = [c for m in CASTKA.finditer(usek) if (c := cislo(m[1])) and (0.3 * ref <= c <= 3.5 * ref if ref else c > 50_000)]
        if v:
            out[n] = v[1] if len(v) > 1 and abs(v[0] / v[1] - 1.21) < 0.005 else v[0]
    vit = next((n for n, u in enumerate(uc) if u.get("i") and u["i"] in (k.get("winner_ico") or "")), None)
    if len(out) < 2 or vit not in out or not ref:
        return {}
    r = out[vit] / ref
    if abs(r - 1.21) < 0.005:
        return {n: round(c / 1.21, 2) for n, c in out.items()}
    return out if abs(r - 1) < 0.02 else {}


# ── položkový rozpočet ──────────────────────────────────────────────────────
MJ = r"(?:m2|m3|m²|m³|mb|bm|m|kus|ks|kpl|kompl?|komplet|soubor|soub|sada|t|kg|hod|h|%|den|měsíc)"
POLOZKA = re.compile(r"(?<!\w)" + MJ + r"\s+-?\d[\d \xa0]*[,.]\d{1,6}\s+-?\d[\d \xa0]*[,.]\d{2}(?!\d)")


def rozpocet_strany(s):
    """{s: [první, poslední strana], p: počet položek} oceněného položkového rozpočtu, nebo None."""
    pocty = [len(POLOZKA.findall(x)) for x in s]
    plne = [i + 1 for i, n in enumerate(pocty) if n >= 3]
    celkem = sum(n for n in pocty if n >= 3)
    return dict(s=[plne[0], plne[-1]], p=celkem) if celkem >= 12 else None


def posud_soubor(b, firmy=()):
    """{r: 2} s položkami, {r: 0} bez rozpočtu, {r: None} nejde posoudit (sken). i: která z hledaných IČO v něm jsou, pol: vytěžené položky."""
    if b[:2] == b"PK":
        try:
            with zipfile.ZipFile(io.BytesIO(b)) as z:
                jm = z.namelist()
                if "xl/workbook.xml" in jm:
                    t = norm(html.unescape(re.sub(r"<[^>]+>", " ", (z.read("xl/sharedStrings.xml") if "xl/sharedStrings.xml" in jm else b"").decode("utf-8", "replace"))))
                    try:
                        pol = polozky.z_excelu(b)
                    except (KeyError, IndexError, ValueError, ET.ParseError):
                        pol = []
                    return dict(r=2, p=len(pol), pol=pol) if len(pol) >= 12 else dict(r=2 if re.search(r"\bmj\b|merna jednotka", t) and re.search(r"j cena|jednotkova cena|cena za mj|cena celkem", t) else 0)
        except (zipfile.BadZipFile, OSError):
            return dict(r=None)
    s = strany(b)
    if s is None or sum(map(len, s)) < 150 * len(s):
        return dict(r=None)
    pol, cisla = polozky.z_textu(s), set(re.findall(r"(?<!\d)\d{8}(?!\d)", re.sub(r"(?<=\d)[ \xa0](?=\d)", "", " ".join(s))))
    o = dict(i=sorted(cisla & set(firmy))) if cisla & set(firmy) else {}
    if r := rozpocet_strany(s):
        o.update(r=2, **r)
    elif len(pol) >= 12:
        plne = [n + 1 for n, x in enumerate(s) if polozky.z_textu([x])]
        o.update(r=2, p=len(pol), s=[plne[0], plne[-1]] if plne else [1, len(s)])
    else:
        o["r"] = 0
    return {**o, **({"pol": pol} if o["r"] == 2 and pol else {})}


ROZPOCET_NAZEV = re.compile(r"rozpocet|vykaz|soupis|polozkov|kros|cenova nabidka|kryci list")
podle_nazvu = lambda n: bool(ROZPOCET_NAZEV.search(norm(n))) or bool(re.search(r"\.(xlsx?|xc4|esox?|unixml)$", n, re.I))


# ── stránka aktivní zakázky (PVU, E-ZAK) ────────────────────────────────────
# začátek PSČ → kraj; jen jednoznačné začátky (51 a 67 leží ve více krajích)
PSC = {p: k for k, ps in {"CZ010": "10 11 12 13 14 15 16 17 18 19", "CZ020": "25 26 27 28 29", "CZ031": "37 38 39", "CZ032": "30 31 32 33 34",
       "CZ041": "35 36", "CZ042": "40 41 42 43 44", "CZ051": "46 47", "CZ052": "50 54 55", "CZ053": "53 56 57", "CZ063": "58 59",
       "CZ064": "60 61 62 63 64 66 69", "CZ071": "77 78 79", "CZ072": "76", "CZ080": "70 71 72 73 74"}.items() for p in ps.split()}


def cti_stranku(h, nazev):
    """Předpokládaná hodnota, lhůta, kraj, okres a prohlídka ze stránky zakázky nebo z řádku na profilu."""
    x = re.sub(r"(?is)<(script|style).*?</\1>", " ", h)
    x = re.sub(r"[\s|]*\|[\s|]*", "|", html.unescape(re.sub(r"(?s)<[^>]+>", "|", x))).replace("\xa0", " ")
    o = {}
    if m := re.search(r"\|Sídlo\|(?:[^|]+\|){1,2}?\d{3} ?\d\d ([^|]+)\|([^|]+)\|", x):
        o["sidlo_kraj"] = kraj_kod(m[2])
    elif m := re.search(r"\|Informace o zadavateli\|.{0,200}?\|Adresa\|[^|]*\|(\d\d)\d ?\d\d ", x):
        o["sidlo_kraj"] = PSC.get(m[1])
    if m := re.search(r"\|" + re.escape(" ".join(nazev.split())) + r"\|([^|]+)\|([\d\s]+,\d\d|nezveřejněna)\|(\d\d)\.(\d\d)\.(\d{4})\|", x):
        if k := kraj_kod(m[1]):
            o["kraj"] = k
        if (v := cislo(m[2])) and v >= 10_000:
            o["value"] = v
        o["lhuta"] = f"{m[5]}-{m[4]}-{m[3]}"
    if m := re.search(r"(?:Nabídku podat do|Datum ukončení příjmu nabídek):?\|(\d\d)\.(\d\d)\.(\d{4}) (\d\d:\d\d)", x):
        o["lhuta"] = f"{m[3]}-{m[2]}-{m[1]}T{m[4]}"
    if (m := re.search(r"Předpokládaná hodnota(?: v Kč bez DPH)?:?\|([\d\s\u202f]+(?:,\d\d)?) ?Kč", x)) and (v := cislo(m[1])) and v >= 10_000:
        o["value"] = v
    # E-ZAK: nadpis „Místo plnění“ a pod ním okresy či kraje až po oddíl Zadavatel; PVU: „Hlavní místo plnění|kraj“
    if m := re.search(r"\|Místo plnění\|((?:[^|]+\|){1,4}?)Zadavatel\|", x) or re.search(r"(?i)hlavní místo plnění\|([^|]+)\|", x):
        mista = [p.strip() for p in m[1].strip("|").split("|")]
        for p in mista:
            if k := kraj_kod(p):
                o.setdefault("kraj", k)
        okresy = [p for p in mista if not kraj_kod(p) and norm(p) != "ceska republika"]
        if okresy and len(okresy[0]) < 40:
            o["okres"] = ", ".join(okresy[:3])
    if m := re.search(r"Datum prohlídky místa plnění:\|(\d\d)\.(\d\d)\.(\d{4})(?: (\d\d:\d\d))?", x):
        o["prohlidka"] = f"{m[3]}-{m[2]}-{m[1]}" + (f"T{m[4]}" if m[4] else "")
    elif m := re.search(r"(?i)prohlídka místa plnění (?:se |pro)[^|]{0,40}?(\d{1,2})\. ?(\d{1,2})\. ?(20\d\d)(?:[^|\d]{0,12}(\d{1,2})[:.](\d\d))?", x):
        o["prohlidka"] = f"{m[3]}-{int(m[2]):02}-{int(m[1]):02}" + (f"T{int(m[4]):02}:{m[5]}" if m[4] else "")
    return o
