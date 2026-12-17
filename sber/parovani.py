"""Přiřazení záznamu z profilu zadavatele k zakázce z původní aplikace a kontrola nabídkových cen."""
import re, urllib.parse
from zdroje import norm


def profil_z(u):
    """Adresa profilu, pod kterou se čte XMLdataVZ; None, když se z adresy zakázky poznat nedá."""
    u = (u or "").split("?")[0].split("#")[0]
    s = urllib.parse.urlsplit(u)
    w = s.netloc.lower().removeprefix("www.")
    if not s.netloc or w == "nen.nipez.cz":
        return None
    for vzor in (r".*?/profile_(?:display|cent)_\d+\.html?", r"(?i).*?/profil-zadavatele/[^/]+(?:/\d+)?(?=/|$)", r".*?/detail/Z\d+", r".*?/nabidkaGORDION/(?:profil/)?[^/]+", r".*?/profil(?:y)?/[^/]+"):
        if (m := re.match(vzor, u)) and "detail.jsf" not in m[0]:
            return m[0]
    if w in ("tenderarena.cz", "egordion.cz", "vhodne-uverejneni.cz", "e-zakazky.cz", "eveza.cz") or w.endswith("profilzadavatele-vz.cz"):
        return None
    return f"{s.scheme}://{s.netloc}/profile_display_2.html" if re.match(r"zakazky\.|ezak\.|.*\.ezak\.", w) else None


ico8 = lambda s: (s or "").strip().zfill(8) if (s or "").strip() else ""
blizko = lambda a, b, tol=0.01: bool(a and b) and abs(a / b - 1) <= tol


def _nazev(a, b):
    a, b = norm(a), norm(b)
    return a == b or min(len(a), len(b)) >= 25 and (a.startswith(b) or b.startswith(a))


def vsechny(k, zaznamy):
    """[(záznam, část)] stejné zakázky, nejjistější první. Zadavatel musí sedět vždy.

    Jisté je stejné číslo zakázky, nebo podobný název a smluvní cena. Samotný shodný název stačí,
    jen když je jediný a záznam žádnou cenu nepopírá: zadavatelé tentýž název používají opakovaně."""
    cena, vitez = k.get("price_contracted"), {ico8(i) for i in re.split(r"[;,\s]+", k.get("winner_ico") or "") if i}
    cisla, nazev = {i.split(":")[-1] for i in [k["id"], *(k.get("slouceno") or [])]}, norm(k["title"])
    jiste, nejiste, jedny = [], [], {}
    # tatáž zakázka z překrývajících se období profilu: ponechat úplnější záznam
    for z in zaznamy:
        kl = (ico8(z["ico"]), frozenset(z["ids"]), norm(z["nazev"]))
        if kl not in jedny or sum(len(c["uc"]) for c in z["casti"]) > sum(len(c["uc"]) for c in jedny[kl]["casti"]):
            jedny[kl] = z
    for z in jedny.values():
        if ico8(z["ico"]) != ico8(k.get("authority_ico")):
            continue
        cislo = bool(z["ids"] & cisla)
        for c in z["casti"]:
            ceny = c["ceny"] or [u["c"] for u in c["uc"]]
            sedi = any(blizko(x, cena) or blizko(x, (cena or 0) * 1.21, 0.002) for x in ceny)
            firma = bool(vitez & {ico8(u["i"]) for u in c["uc"]})
            mozna = len(z["casti"]) == 1 and (firma or not c["uc"] or not vitez)
            if cislo and (sedi or mozna) or sedi and (_nazev(z["nazev"], k["title"]) or _nazev(c["nazev"], k["title"])):
                jiste.append(((sedi, cislo, sum(u["c"] is not None for u in c["uc"]), len(c["uc"])), z, c))
            elif mozna and nazev in (norm(z["nazev"]), norm(c["nazev"])) and not (cena and c["ceny"]):
                nabidka = next((u["c"] for u in c["uc"] if u["c"] and ico8(u["i"]) in vitez), None)
                if not (cena and nabidka) or blizko(nabidka, cena, .05) or blizko(nabidka, cena * 1.21, .05):
                    nejiste.append((z, c))
    if jiste:
        return [x[1:] for x in sorted(jiste, key=lambda x: x[0], reverse=True)]
    return nejiste if len(nejiste) == 1 else []


def najdi(k, zaznamy):
    return next(iter(vsechny(k, zaznamy)), None)


def over_ceny(uc, k):
    """Ceny bez DPH, které dávají smysl proti smlouvě; podezřelé se vyprázdní."""
    ref = k.get("price_contracted")
    vitez = {ico8(i) for i in re.split(r"[;,\s]+", k.get("winner_ico") or "") if i}
    cv = next((u["c"] for u in uc if u["c"] and (u.get("w") or ico8(u["i"]) in vitez)), None)
    if not ref:
        return uc
    deleno = 1.21 if blizko(cv, ref * 1.21, 0.003) else 1
    if cv and not 0.75 <= cv / deleno / ref <= 1.34:
        return [{**u, "c": None} for u in uc]
    return [{**u, "c": round(u["c"] / deleno, 2) if u["c"] and 0.25 * ref <= u["c"] / deleno <= 5 * ref else None} for u in uc]


def dopln_ico(uc, znami):
    """NEN uvádí jen jména; IČO doplní podle seznamu uchazečů z původních dat."""
    m = {norm(b.get("nazev")): b.get("ico") or "" for b in znami or []}
    return [{**u, "i": u["i"] or m.get(norm(u["n"]), "")} for u in uc]
