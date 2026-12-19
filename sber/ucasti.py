"""Naše účasti z profilů zadavatelů: řízení, která původní data neznají (malé zakázky menších organizací a starší roky)."""
import re, urllib.parse, xml.etree.ElementTree as ET
import parovani
from zdroje import _ucastnik, cislo, norm, prvni, tag

MY = "26007177"


def _cena(e):
    """Smluvní cena bez DPH. Když poměr k ceně s DPH neodpovídá žádné sazbě, zadavatel se přepsal a platí cena s DPH."""
    c, s = cislo(prvni(e, "smluvni_cena_bez_dph", "cena_celkem_dle_smlouvy_bez_dph")), cislo(prvni(e, "smluvni_cena_s_dph", "cena_celkem_dle_smlouvy_dph"))
    return round(s / 1.21, 2) if s and (not c or s / c > 1.22) else c


def _lhuta(e):
    return next((prvni(x, "datum_konce_lhuty") for x in e.iter() if tag(x) == "lhuta" and "nab" in prvni(x, "druh_lhuty").lower()), "")


def adresa(p, cislo_vz):
    m = re.fullmatch(r"VZ-(\d+)", cislo_vz)
    return re.sub(r"/profile_display_\d+\.html?$", f"/contract_display_{m[1]}.html", p) if m else p


def z_profilu(b, p):
    """Záznamy ve tvaru původních dat; None, když místo profilu přišla hláška."""
    try:
        koren = ET.fromstring(b.lstrip(b"\xef\xbb\xbf \r\n\t"))
    except (ET.ParseError, ValueError):
        return None
    if tag(koren) == "html":
        return None
    ico, out = parovani.ico8(prvni(koren, "ico_zadavatele", "ico_vlastni")), []      # druhá jména polí: výpis podle starší vyhlášky, zhruba do roku 2022
    for z in (e for e in koren.iter() if tag(e) == "zakazka"):
        casti, cvz, nazev = [e for e in z.iter() if tag(e) == "cast_zakazky"] or [z], prvni(z, "id_objektu") or prvni(z, "kod_vz_na_profilu"), prvni(z, "nazev_vz")
        stary = bool(prvni(z, "kod_vz_na_profilu"))
        for n, c in enumerate(casti, 1):
            vyb = [(v, parovani.ico8(prvni(v, "ico")), prvni(v, "nazev_subjektu", "nazev_dodavatele")) for v in c.iter() if tag(v) == ("dodavatel" if stary else "vybrany_dodavatel")]
            vyb.sort(key=lambda x: x[1] != MY)      # při více vítězích platí naše smlouva
            vico, uc = {i for _, i, _ in vyb if i}, [u for e in c.iter() if tag(e) == "ucastnik" and (u := _ucastnik(e))["n"]]
            for u in uc:
                u["i"] = parovani.ico8(u["i"])
            if MY not in vico | {u["i"] for u in uc}:
                continue
            je_vybran = lambda u: u["i"] in vico if u["i"] else norm(u["n"]) in {norm(j) for _, i, j in vyb if not i}
            uc += [dict(n=j, i=i, c=None, v=False, o=False, d="") for _, i, j in vyb if not any(u["i"] == i if i else norm(u["n"]) == norm(j) for u in uc)]
            ceny = {_cena(v) for v, _, _ in vyb}
            cast, zrus = prvni(c, "nazev_casti_vz"), "zruš" in prvni(c, "stav_zadavaciho_postupu", "stav_vz").lower()
            out.append(dict(
                id=f"profil:{ico}:{cvz}" + (f"-{n}" if len(casti) > 1 else ""), source="profil zadavatele", title=f"{nazev}, {cast}" if len(casti) > 1 and cast and cast != nazev else nazev,
                authority=prvni(koren, "nazev_zadavatele"), authority_ico=ico, url=adresa(p, cvz), authority_profile=p, kind="VZMR" if "malého" in prvni(z, "rezim_vz", "druh_zadavaciho_rizeni") else "VZ",
                published=prvni(c, "datum_uverejneni", "datum_cas_zverejneni")[:10], deadline=_lhuta(c) or None, value=cislo(prvni(c, "predpokladana_hodnota_bez_dph", "predpokladana_hodnota")),
                bidders=[dict(nazev=u["n"], ico=u["i"], cena=u["c"], vybran=je_vybran(u), vyloucen=u["v"], odstoupil=u["o"], duvod=u["d"]) for u in uc],
                winner="; ".join(j for _, _, j in vyb), winner_ico=";".join(i for _, i, _ in vyb), price_contracted=_cena(vyb[0][0]) if vyb and (MY in vico or len(ceny) == 1) else None,
                awarded=prvni(c, "datum_uzavreni_smlouvy")[:10], vysledek="zruseno" if zrus else "vyhra" if MY in vico else "prohra" if vyb else "ceka"))
            if out[-1]["published"] and out[-1]["deadline"] and out[-1]["published"] > out[-1]["deadline"][:10]:
                out[-1]["published"] = ""      # profil uvádí den poslední změny, ne vyhlášení
    return out


def je_znama(u, znama):
    """Totéž řízení: stejný zadavatel a číslo zakázky, nebo název a lhůta. Useknutý název bez lhůty potvrdí jen cena."""
    cvz = u["id"].split(":")[-1]
    for k in znama:
        if parovani.ico8(k.get("authority_ico")) != u["authority_ico"]:
            continue
        if cvz in {i.split(":")[-1] for i in [k["id"], *(k.get("slouceno") or [])]}:
            return True
        a, b = (u.get("deadline") or "")[:10], (k.get("deadline") or "")[:10]
        stejny, cena = norm(u["title"]) == norm(k["title"]), parovani.blizko(u.get("price_contracted"), k.get("price_contracted"))
        if parovani._nazev(u["title"], k["title"]) and (a == b if a and b else stejny or cena):
            return True
    return False
