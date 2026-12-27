import io, json, os, sys, tempfile, unittest, zipfile
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent.parent / "sber"))
import urs

def xlsx(cesta, hlavicka, radky):
    """List jako z exportu KROS: texty přímo v buňkách, prázdné buňky chybí. Ceny jsou vymyšlené."""
    def bunka(i, r, v):
        a = f"{chr(65 + i)}{r}"
        return "" if v is None else f'<c r="{a}" t="n"><v>{v}</v></c>' if isinstance(v, (int, float)) else f'<c r="{a}" t="inlineStr"><is><t>{v}</t></is></c>'
    x = "".join(f'<row r="{n}">{"".join(bunka(i, n, v) for i, v in enumerate(r))}</row>' for n, r in enumerate([hlavicka, *radky], 1))
    with zipfile.ZipFile(cesta, "w") as z:
        z.writestr("xl/worksheets/sheet1.xml", f'<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>{x}</sheetData></worksheet>')

class Urs(unittest.TestCase):
    def setUp(self):
        self.t = tempfile.TemporaryDirectory(); self.d = Path(self.t.name); self.addCleanup(self.t.cleanup)
        xlsx(self.d / "URS_2026-02_stavebni_prace_X.xlsx", ["Díl", "Kód položky", "Popis položky", "MJ", "Jednotková cena [Kč]"], [["6", "612321141", "Omítka &amp; štuk", "m2", 400], [None, "998011001", "Přesun hmot", "%", 3], ["0", "030001000", "Zařízení staveniště", "…", 0]])
        xlsx(self.d / "URS_2026-02_materialy_X.xlsx", ["Typ", "Kód položky", "Popis položky", "MJ", "Jednotková cena [Kč]"], [["M", "28376422", "deska XPS", "m2", 500.5], ["M", "ABB.123", "jistič", "kus", 10]])
    def test_databaze(self):
        db = urs.databaze(self.d, self.d / "m")
        self.assertEqual(db, {"612321141": ["Omítka & štuk", "m2", 400.0], "28376422": ["deska XPS", "m2", 500.5]})
        self.assertEqual(urs.databaze(self.d, self.d / "m"), db)      # podruhé z mezipaměti
    def test_novy_soubor_obnovi_mezipamet(self):
        urs.databaze(self.d, self.d / "m"); f = self.d / "URS_2026-02_stavebni_prace_X v2.xlsx"
        xlsx(f, ["Kód položky", "Popis položky", "MJ", "Jednotková cena [Kč]"], [["612321141", "Omítka", "m2", 410]])
        os.utime(f, (9e9, 9e9))
        self.assertEqual(urs.databaze(self.d, self.d / "m")["612321141"][2], 410)
    def test_bez_databaze(self):
        self.assertIsNone(urs.databaze(self.d / "neni", self.d / "m"))
    def test_jen_kody_z_rozpoctu(self):
        (self.d / "rozpocty.js").write_text('(globalThis.DT ??= {}).ROZPOCTY = ' + json.dumps(dict(r=[], f={}, p=[["612321141", "Omítka", "m2", []], ["1", "x", "m", []]])) + ";\n", encoding="utf-8")
        self.assertEqual(urs.pro_web(self.d / "rozpocty.js", {"612321141": ["O", "m2", 400.0], "28376422": ["d", "m2", 5.0]}), dict(uroven="2026/II", u={"612321141": ["O", "m2", 400.0]}))
