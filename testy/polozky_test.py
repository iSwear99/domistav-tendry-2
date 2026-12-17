import io, sys, unittest, zipfile
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent.parent / "sber"))
import polozky

KROS = """PČ Typ Kód Popis MJ Množství J.cena [CZK] Cena celkem [CZK] Cenová soustava
VV Součet 179,153
15 K 619995001 Začištění omítek kolem oken, dveří, podlah nebo 
obkladů m 49,000 226,31 11 089,19 CS ÚRS 2024 01
VV "u dveří z chodby"(0,7+2,1*2)*(5+5) 49,000
16 K 642944121 Osazování ocelových zárubní dodatečné pl do 2,5 m2 kus18,000 1 458,79 26 258,22 CS ÚRS 2024 01
17 M 55331431 zárubeň jednokřídlá ocelová pro dodatečnou montáž tl 
stěny 75-100mm rozměru 700/1970, 2100mmkus 18,000 3 720,00 66 960,00 CS ÚRS 2024 01
D 9 Ostatní konstrukce a práce, bourání 57 070,41
6 K Pol111-R D+M parapetní mřížky hliníkové 800/100 mm ks 540,000 300,00 162 000,00
"""
RTS = """P.č. Číslo položky Název položky MJ Množství Cena / MJ Celkem
Díl: 4 Vodorovné konstrukce 1 712,00
1 411387531R00 Zabetonování otvorů 0,25 m2 ve stropech a klenbách kus 2,00000 856,00 1 712,00
Díl: 96 Bourání konstrukcí 12 376,00
2 970051130R00 Vrtání jádrové do ŽB do D 130 mm m 2,80000 4 420,00 12 376,00
3 997013211 Vnitrostaveništní doprava suti a vybouraných hmot pro 
budovy v do 6 m ručně
t 0,09288 909,00 84,43
"""
def xlsx(radky):
    s, ss = [], []
    def b(i, j, v):
        a = chr(65 + j) + str(i + 1)
        if isinstance(v, str): ss.append(v); return f'<c r="{a}" t="s"><v>{len(ss) - 1}</v></c>'
        return f'<c r="{a}"><v>{v}</v></c>'
    for i, r in enumerate(radky): s.append(f'<row r="{i + 1}">' + "".join(b(i, j, v) for j, v in enumerate(r) if v is not None) + "</row>")
    o = io.BytesIO(); ns = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"'
    with zipfile.ZipFile(o, "w") as z:
        z.writestr("xl/workbook.xml", "<x/>"); z.writestr("xl/worksheets/sheet1.xml", f'<worksheet {ns}><sheetData>{"".join(s)}</sheetData></worksheet>')
        z.writestr("xl/sharedStrings.xml", f'<sst {ns}>' + "".join(f"<si><t>{x}</t></si>" for x in ss) + "</sst>")
    return o.getvalue()

class Polozky(unittest.TestCase):
    def test_kros(self):
        p = polozky.z_textu([KROS])
        self.assertEqual([x[0] for x in p], ["619995001", "642944121", "55331431", "Pol111-R"])
        self.assertEqual(p[0], ["619995001", "Začištění omítek kolem oken, dveří, podlah nebo obkladů", "m", 49.0, 226.31])
        self.assertEqual(p[1][2:], ["kus", 18.0, 1458.79]); self.assertEqual(p[2][1:3], ["zárubeň jednokřídlá ocelová pro dodatečnou montáž tl stěny 75-100mm rozměru 700/1970, 2100mm", "kus"])
    def test_rts(self):
        p = polozky.z_textu([RTS]); self.assertEqual([(x[0], x[2], x[3], x[4]) for x in p], [("411387531R00", "kus", 2, 856), ("970051130R00", "m", 2.8, 4420), ("997013211", "t", .09288, 909)])
    def test_nasobek_musi_sedet(self):
        self.assertEqual(polozky.z_textu(["1 K 111111111 Něco m 2,000 100,00 999,00"]), [])
    def test_slepy_rozpocet_nema_polozky(self):
        self.assertEqual(polozky.z_textu(["1 K 111111111 Něco m 2,000 0,00 0,00\n2 K 111111112 Něco m 2,000"]), [])
    def test_mene_prace_maji_kladnou_jednotkovou_cenu(self):
        self.assertEqual(polozky.z_textu(["1 K 111111111 Něco m2 -2,000 100,50 -201,00"])[0][3:], [-2.0, 100.5])
    def test_excel(self):
        b = xlsx([["Soupis"], ["PČ", "Typ", "Kód", "Popis", "MJ", "Množství", "J.cena [CZK]", "Cena celkem [CZK]"], ["1", "K", "619995001", "Začištění", "m", 49, 226.31, 11089.19], [None, "VV", None, "výměra", None, 49], ["2", "K", "619995002", "Bez ceny", "m", 4, 0, 0]])
        self.assertEqual(polozky.z_excelu(b), [["619995001", "Začištění", "m", 49.0, 226.31]])
if __name__ == "__main__": unittest.main()
