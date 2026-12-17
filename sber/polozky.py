"""Položky oceněného rozpočtu z PDF a Excelu (KROS, RTS): [kód, popis, jednotka, množství, jednotková cena].

Platí jen řádek, kde množství krát jednotková cena dá uvedený součet. Tím odpadnou špatně přečtená čísla."""
import html, io, re, zipfile
import xml.etree.ElementTree as ET

MJ = r"(?:m2|m3|m²|m³|mb|bm|km|m|kusů|kus|ks|kpl\.?|kompl\.?|komplet|soubor|soub\.?|sada|pár|tkm|t|kg|hod|hzs|Nh|h|%|den|dní|měsíc|měs|ha|l|l/s|kW|bod|úsek|100 ?m|100 ?kus)"
C = r"-?\d{1,3}(?:[ \xa0]\d{3})+[,.]\d{1,6}|-?\d+[,.]\d{1,6}"
ZACATEK = re.compile(r"(?m)^[ \t]*\d{1,4}[ \t]+(?:([KM])[ \t]+)?(?=[\w./-]*\d)([\w./-]{3,24})[ \t]+(?=\S)")
TROJICE = re.compile(rf"(?<![\w,.])?({MJ})\s*({C})\s+({C})\s+({C})(?!\d)", re.I)
STOP = re.compile(r"(?m)^\s*(?:VV|PP|PSC|P|D|Díl:?)\s")
cislo = lambda s: float(re.sub(r"[ \xa0]", "", s).replace(",", "."))
sedi = lambda q, j, c: j > 0 and c and abs(q * j - c) <= max(.06, abs(c) * .004)


def z_textu(strany):
    t, out = "\n".join(strany), []
    z = list(ZACATEK.finditer(t))
    for i, m in enumerate(z):
        usek = t[m.end():min(z[i + 1].start() if i + 1 < len(z) else len(t), m.end() + 900)]
        if s := STOP.search(usek):
            usek = usek[:s.start()]
        for x in TROJICE.finditer(usek):
            q, j, c = map(cislo, x.group(2, 3, 4))
            if sedi(q, j, c):
                popis = " ".join(usek[:x.start()].split())
                if popis:
                    out.append([m[2], popis[:200], x[1], q, j])
                break
    return out


def z_excelu(b):
    out = []
    with zipfile.ZipFile(io.BytesIO(b)) as z:
        N = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
        ss = ["".join(t.text or "" for t in si.iter(N + "t")) for si in ET.fromstring(z.read("xl/sharedStrings.xml")).iter(N + "si")] if "xl/sharedStrings.xml" in z.namelist() else []
        for n in sorted(n for n in z.namelist() if re.match(r"xl/worksheets/sheet\d+\.xml", n)):
            sl = None
            for r in ET.fromstring(z.read(n)).iter(N + "row"):
                rad = {}
                for c in r.iter(N + "c"):
                    v = c.findtext(N + "v")
                    if v is None:
                        v = "".join(x.text or "" for x in c.iter(N + "t")) or None
                    elif c.get("t") == "s":
                        v = ss[int(v)]
                    if v is not None:
                        rad[re.match(r"[A-Z]+", c.get("r", "A"))[0]] = v.strip()
                h = {re.sub(r"[^a-zěščřžýáíéúůó/]", "", v.lower()): k for k, v in rad.items()}
                najdi = lambda *j: next((h[x] for x in h for y in j if x.startswith(y)), None)
                hl = [najdi("kód", "číslopolož"), najdi("popis", "název"), najdi("mj"), najdi("množství"), najdi("j.cena", "jcena", "cena/mj", "jednotkovácena"), najdi("cenacelkem", "celkem")]
                if all(hl):
                    sl = hl
                elif sl and all(k in rad for k in sl):
                    try:
                        q, j, c = (float(rad[k].replace(",", ".")) for k in sl[3:])
                    except ValueError:
                        continue
                    if sedi(q, j, c):
                        out.append([rad[sl[0]], " ".join(rad[sl[1]].split())[:200], rad[sl[2]], round(q, 4), round(j, 2)])
    return out
