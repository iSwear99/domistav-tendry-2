"""Kde se staví: obec, vzdálenost od Hradce Králové a kontrola stejnojmenných obcí podle kraje."""
import math, re
from pathlib import Path
from zdroje import KRAJE, norm

STRED = (50.201829, 15.780675)      # stejný střed okruhu jako v původní aplikaci
BLIZKE = ("CZ020", "CZ051", "CZ052", "CZ053", "CZ063")
# okresní města okolních krajů; podle nich se pozná, jestli obec do kraje patří
SIDLA = {"CZ0521": (50.209, 15.833), "CZ0522": (50.437, 15.352), "CZ0523": (50.417, 16.163), "CZ0524": (50.163, 16.275), "CZ0525": (50.561, 15.913),
         "CZ0531": (49.951, 15.795), "CZ0532": (50.038, 15.779), "CZ0533": (49.756, 16.468), "CZ0534": (49.974, 16.394), "CZ0208": (50.186, 15.042),
         "CZ0204": (50.028, 15.200), "CZ0205": (49.948, 15.268), "CZ0514": (50.602, 15.335), "CZ0631": (49.606, 15.579)}
# zadavatelé s působností po celé zemi: jejich sídlo o místě stavby nic neříká
CELOSTATNI = re.compile(r"správa železnic|české dráhy|čd cargo|čeps|čepro|ministerstvo|česká národní banka|lesy české|ředitelství|povodí|vysoká škola|emobility", re.I)
OBECNI = re.compile(r"^(?:statutarni )?(mestska cast|mestsky obvod|mesto|mestys|obec) (.+)$")


def km(a, b):
    la, lo, lb, lp = map(math.radians, (*a, *b))
    return 12742 * math.asin(math.sqrt(math.sin((lb - la) / 2) ** 2 + math.cos(la) * math.cos(lb) * math.sin((lp - lo) / 2) ** 2))


def tvary(w):
    """Skloňované tvary slova z názvu obce; porovnávají se celá slova, takže „mostu“ není Mostek."""
    v = {w}
    if len(w) < 3:
        return v
    p = lambda n, *k: v.update(w[:len(w) - n] + x for x in k)
    if w.endswith("ec"): p(2, "ci", "ce", "cem")
    if w.endswith("ek"): p(2, "ku", "ka", "kem")
    if w.endswith("ce"): p(0, "mi"); p(1, "ich", "im")
    if w.endswith("ka"): p(2, "ce")
    if w.endswith("ha"): p(2, "ze")
    if w.endswith("a"): p(1, "e", "y", "u", "ou")
    if w.endswith("o"): p(1, "u", "a", "em")
    if w.endswith("ko"): p(2, "ce")
    if w.endswith("y"): p(1, "ach", "am", "", "ami")
    if w[-1] in "ie": p(0, "ch", "m")
    if w.endswith("uv"): p(2, "ove", "ova", "ovu")
    if w == "dvur": v.update(("dvore", "dvora", "dvorem"))
    if w[-1] not in "aeiouy": p(0, "e", "u", "a", "em")
    return v


JMENA, INDEX = {}, {}
for r in (Path(__file__).parent / "obce.csv").read_text(encoding="utf-8").splitlines():
    n, la, lo = r.split(";")[:3]
    c, sl = (float(la), float(lo)), norm(n).split()
    JMENA[c] = n
    if len(sl) > 1 or len(sl[0]) >= 3:
        t = [tvary(w) for w in sl]
        for x in t[0]:
            INDEX.setdefault(x, []).append((t, c))


def _obec(text, cely=False, zacatek=False):
    """Obec v textu: přednost má víceslovný název, pak ta bližší Hradci Králové."""
    s, out = norm(text).split(), []
    for i in range(len(s)) if not (cely or zacatek) else range(min(1, len(s))):
        for t, c in INDEX.get(s[i], ()):
            if i + len(t) <= len(s) and (not cely or len(t) == len(s)) and all(s[i + j] in t[j] for j in range(len(t))):
                out.append((-len(t), km(STRED, c), c))
    return min(out)[2] if out else None


def _odvod(t, okres):
    misto = t.get("place") or ""
    if misto and (c := _obec(misto)):
        # když zdroj uvádí jako místo jen okres, má přednost obec z názvu zakázky (Broumov, ne Náchod)
        z = _obec(t["title"]) if misto.strip() == okres else None
        return (z, "název zakázky") if z and z != c and km(z, c) < 40 else (c, "místo plnění")
    if m := OBECNI.match(norm(t["authority"])):
        dil = m[1] in ("mestska cast", "mestsky obvod")
        if c := _obec(m[2], cely=not dil, zacatek=dil):
            return c, "zadavatel"
    if c := _obec(t["title"]):
        return c, "název zakázky"
    sidlo = t.get("authority_seat") or ""
    if sidlo and "Praha" not in sidlo and (c := _obec(sidlo)):
        return c, "sídlo zadavatele"
    return None, ""


def spor(c, kraj):
    """Obec prokazatelně neleží v uvedeném kraji: nejbližší okresní město téhož kraje je přes 25 km daleko."""
    if not kraj:
        return False
    d = [km(c, s) for k, s in SIDLA.items() if k.startswith(kraj)]
    return not d or min(d) > 25 and kraj != "CZ020"


def jmenovec(c, kraj):
    """Stejnojmenná obec, která do kraje patří; jen když je jediná možná."""
    znamy = any(k.startswith(kraj) for k in SIDLA)
    a = [x for x, j in JMENA.items() if x != c and norm(j) == norm(JMENA[c]) and (not znamy or not spor(x, kraj) or kraj == "CZ063")]
    return a[0] if len(a) == 1 else None


def urci(t, o, ares):
    """Doplní k údajům ze stránky (o) místo a vzdálenost. ares(ičo) vrací [obec sídla, kód kraje] nebo None."""
    o = dict(o)
    kraj = o.get("kraj") or next((n[:5] for n in t.get("nuts") or [] if n[:5] in KRAJE), None)
    c, z = _odvod(t, o.get("okres"))
    overit = kraj or o.get("sidlo_kraj")
    if z == "zadavatel" and not overit:
        overit = (ares(t.get("authority_ico")) or [0, None])[1]
    if c and spor(c, overit):
        o["km_spor"], c, kraj = JMENA[c], jmenovec(c, overit) if z == "zadavatel" else None, overit
    if not c and not o.get("okres") and (not kraj or "km_spor" in o and z == "název zakázky") and not CELOSTATNI.search(t["authority"]):
        jm, kr = ares(t.get("authority_ico")) or (None, None)
        a = [x for x, j in JMENA.items() if j == jm]
        a = [x for x in a if not spor(x, kr)] or a
        if len(a) == 1:
            c, z = a[0], "sídlo zadavatele"
    if c:
        o.update(misto=JMENA[c], misto_zdroj=z, km=round(km(STRED, c)))
    elif o.get("okres"):
        o.update(misto=o["okres"], misto_zdroj="stránka zakázky")
    elif kraj:
        o.update(misto=KRAJE[kraj], misto_zdroj="kraj ze zdroje", daleko=kraj not in BLIZKE or "km_spor" in o and z == "zadavatel")
    return o
