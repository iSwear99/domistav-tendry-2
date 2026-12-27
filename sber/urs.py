"""Ceny ÚRS k položkám rozpočtů: z místní databáze (export z KROS) vybere kódy, které v rozpočtech opravdu jsou.
Výsledek data/urs.js. Práce mají devítimístný kód, materiály osmimístný; kódy výrobců a upravené položky (.R) se neberou.
Spuštění samostatně: python -X utf8 sber/urs.py
"""
import json, re, zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

ADRESAR = Path("H:/Claude soubory/ÚRS cenová databáze")
MEZIPAMET = Path(__file__).parent / "mezipamet"
UROVEN = "2026-02"
SLOUPCE = ("Kód položky", "Popis položky", "MJ", "Jednotková cena [Kč]")
N = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"


def radky(cesta):
    """Kód, popis, jednotka a cena z prvního listu. List má přes 100 MB, proto se čte postupně."""
    with zipfile.ZipFile(cesta) as z, z.open("xl/worksheets/sheet1.xml") as f:
        kde = None
        for _, e in ET.iterparse(f):
            if e.tag != N + "row":
                continue
            r = {re.match("[A-Z]+", c.get("r"))[0]: "".join(t.text or "" for t in c.iter() if t.tag in (N + "t", N + "v")) for c in e}
            e.clear()
            if kde is None:
                kde = [next(s for s, v in r.items() if v == n) for n in SLOUPCE]
            else:
                yield [r.get(s, "") for s in kde]


def databaze(adresar=ADRESAR, mezipamet=MEZIPAMET):
    """{kód: [popis, jednotka, cena]}, nebo None, když databáze na tomto počítači není."""
    zdroje = [max(Path(adresar).glob(f"URS_{UROVEN}_{d}_*.xlsx"), key=lambda p: p.stat().st_mtime, default=None) for d in ("stavebni_prace", "materialy")]
    if None in zdroje:
        return None
    znak, m = [[p.name, p.stat().st_mtime] for p in zdroje], Path(mezipamet) / f"urs-{UROVEN}.json"
    if m.exists() and (u := json.loads(m.read_text(encoding="utf-8")))["znak"] == znak:
        return u["db"]
    db = {k: [popis.strip(), mj, float(cena)] for p in zdroje for k, popis, mj, cena in radky(p) if re.fullmatch(r"\d{8,9}", k) and mj != "%" and float(cena or 0) > 0}
    m.parent.mkdir(parents=True, exist_ok=True); m.write_text(json.dumps(dict(znak=znak, db=db), ensure_ascii=False), encoding="utf-8")
    return db


def pro_web(rozpocty, db):
    s = Path(rozpocty).read_text(encoding="utf-8")
    kody = {p[0] for p in json.loads(s[s.index(" = ") + 3:].rstrip().rstrip(";"))["p"]}
    return dict(uroven=UROVEN[:4] + "/" + "I" * int(UROVEN[5:]), u={k: db[k] for k in sorted(kody & db.keys())})


def obnov(data):
    """Vrátí počet kódů. Bez databáze zůstane dosavadní soubor."""
    from spust import zapis_js
    if (db := databaze()) is None:
        return None
    w = pro_web(Path(data) / "rozpocty.js", db); zapis_js(Path(data) / "urs.js", "URS", w)
    return len(w["u"])


if __name__ == "__main__":
    print("Kódů ÚRS:", obnov(Path(__file__).resolve().parent.parent / "data"))
