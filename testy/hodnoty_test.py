import io, json, sys, unittest, zipfile
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent.parent / "sber")); sys.path.insert(0, str(Path(__file__).parent))
import hodnoty, spust
from spust_test import FalesnaSit, data

T = lambda **k: {**dict(id="t", title="Rekonstrukce školy", authority="Obec", authority_ico="00111111", deadline="2027-01-11T10:00:00", published="2026-12-05", kind="VZ", cpv=["45000000-7"], url="", value=None), **k}
R = lambda **k: {**dict(i="RVZ1", n="Rekonstrukce školy", a="00111111", v=5e6, d="2026-12-04", l="2027-01-11"), **k}
def zaznam(**k):
    return {"verejna_zakazka": {**dict(identifikator_NIPEZ="RVZ1", nazev_verejne_zakazky="Rekonstrukce školy", predpokladana_hodnota_bez_DPH_v_CZK=5e6, casti_verejne_zakazky=[], zadavaci_postupy=[dict(
        zadavatel_zadavaciho_postupu=dict(zadavatele=[dict(subjekt=dict(ico="111111"))]), uverejnovaci_formulare=[dict(datum_a_cas_uverejneni_ve_VVZ="2026-11-26T14:10:02.0")],
        lhuty=[dict(druh_lhuty="Lhůta pro podání nabídky", datum_a_cas_konce_lhuty="2027-01-11T10:00:00.0")])]), **k}}
def zip_(*z):
    b = io.BytesIO()
    with zipfile.ZipFile(b, "w") as f: f.writestr("VZ.json", json.dumps({"data": list(z)}))
    return b.getvalue()

class Registr(unittest.TestCase):
    def test_vypis(self):
        self.assertEqual(hodnoty.cti_registr(zip_(zaznam())), [dict(i="RVZ1", n="Rekonstrukce školy", a="00111111", v=5e6, d="2026-11-26", l="2027-01-11")])
    def test_soucet_casti_jen_kdyz_je_maji_vsechny(self):
        c = lambda *h: [dict(predpokladana_hodnota_casti_bez_DPH_v_CZK=x) for x in h]
        self.assertEqual(hodnoty.cti_registr(zip_(zaznam(predpokladana_hodnota_bez_DPH_v_CZK=None, casti_verejne_zakazky=c(1e6, 2e6))))[0]["v"], 3e6)
        self.assertEqual(hodnoty.cti_registr(zip_(zaznam(predpokladana_hodnota_bez_DPH_v_CZK=None, casti_verejne_zakazky=c(1e6, None)))), [])
    def test_vyslovne_neuverejnena(self):
        self.assertEqual(hodnoty.cti_registr(zip_(zaznam(predpokladana_hodnota_bez_DPH_v_CZK=None, predpokladana_hodnota_bude_uverejnena=False)))[0]["ne"], 1)
    def test_vadny_soubor(self):
        self.assertIsNone(hodnoty.cti_registr(b"<html>udrzba</html>"))
    def test_mesice(self):
        self.assertEqual(hodnoty.mesice("2027-01-20"), ["12-2026", "11-2026", "10-2026"])

class Parovani(unittest.TestCase):
    def test_stejna_zakazka_pod_jinym_cislem(self):
        self.assertEqual(hodnoty.najdi(T(), [R()]), dict(v=5e6, z="registr"))
    def test_vlastni_cislo_ma_prednost_pred_nazvem(self):
        self.assertEqual(hodnoty.najdi(T(id="rvz:RVZ2"), [R(), R(i="RVZ2", n="Škola", v=7e6, l="")])["v"], 7e6)
    def test_jiny_zadavatel_nebo_nazev_ne(self):
        for r in (R(a="00222222"), R(n="Rekonstrukce školy, 2. část"), R(n="Rekonstrukce školky")):
            with self.subTest(r): self.assertIsNone(hodnoty.najdi(T(), [r]))
    def test_useknuty_nazev(self):
        dlouhy = "Stavební úpravy a dostavba galerie v centru města Rakovníka"
        self.assertTrue(hodnoty.najdi(T(title=dlouhy), [R(n=dlouhy[:50])]))
    def test_useknuti_pred_cislem_casti_neni_tataz_zakazka(self):
        dlouhy = "Stavební úpravy a dostavba galerie v centru města"
        self.assertIsNone(hodnoty.najdi(T(title=dlouhy + " - 2. etapa"), [R(n=dlouhy)]))
    def test_starsi_rizeni_se_stejnym_nazvem_ne(self):
        self.assertIsNone(hodnoty.najdi(T(), [R(l="2026-08-24", d="2026-07-22")]))
    def test_posunuta_lhuta_nevadi(self):
        self.assertTrue(hodnoty.najdi(T(), [R(l="2026-12-28", d="2026-12-01")]))
    def test_bez_lhuty_rozhoduje_datum_uverejneni(self):
        self.assertTrue(hodnoty.najdi(T(deadline=None, published="2026-09-25"), [R(l="", d="2026-09-30")]))
        self.assertIsNone(hodnoty.najdi(T(deadline=None, published="2026-11-25"), [R(l="", d="2026-03-30")]))
    def test_nejnovejsi_oznameni_vyhrava(self):
        self.assertEqual(hodnoty.najdi(T(), [R(v=4e6, d="2026-11-20"), R(v=6e6, d="2026-12-10")])["v"], 6e6)
    def test_neuverejnena(self):
        self.assertEqual(hodnoty.najdi(T(), [{**R(ne=1), "v": None}]), dict(ne=1))

class Ted(unittest.TestCase):
    OZN = {"publication-number": "834943-2026", "title-proc": {"ces": "Rekonstrukce školy"}, "buyer-identifier": ["00111111"], "estimated-value-proc": "36410532.9", "estimated-value-cur-proc": "CZK", "publication-date": "2026-12-07+01:00", "deadline-receipt-tender-date-lot": ["2027-01-11+01:00"]}
    def test_oznameni(self):
        self.assertEqual(hodnoty.cti_ted({"notices": [self.OZN]}), [dict(i="834943-2026", n="Rekonstrukce školy", a="00111111", v=36410532.9, d="2026-12-07", l="2027-01-11")])
    def test_jina_mena(self):
        self.assertNotIn("v", hodnoty.cti_ted({"notices": [{**self.OZN, "estimated-value-cur-proc": "EUR"}]})[0])
    def test_dotaz_je_jeden_za_vsechny(self):
        q = hodnoty.dotaz_ted(["00111111", "00222222"], "2026-12-20", 1)
        self.assertIn("buyer-identifier IN (00111111 00222222)", q["query"]); self.assertIn("publication-date >= 20260821", q["query"]); self.assertIn("cn-standard", q["query"])

class Dokument(unittest.TestCase):
    def test_hodnota(self):
        for x, v in (("3. Předpokládaná hodnota veřejné zakázky činí 20 141 653,- Kč bez DPH.", 20141653), ("Předpokládaná hodnota Veřejné zakázky činí 25.655.844,97 Kč bez DPH, z toho předpokládaná hodnota Zakázky č. 1 je 20.541.022,72 Kč bez DPH", 25655844.97),
                     ("Předpokládaná hodnota zakázky: 8,5 mil. Kč bez DPH", 8.5e6), ("PŘEDPOKLÁDANÁ  HODNOTA ZAKÁZKY\n 3 000 000,00 CZK", 3e6)):
            with self.subTest(x): self.assertEqual(hodnoty.z_dokumentu(x), dict(v=v, z="dokumentace"))
    def test_nejvyssi_pripustna_cena(self):
        self.assertEqual(hodnoty.z_dokumentu("neuvádí předpokládanou hodnotu veřejné zakázky. Nejvyšší možná nabídková cena činí 105 647 651,00 Kč bez DPH."), dict(max=105647651, z="dokumentace"))
    def test_nejvyssi_cena_po_castech_se_secte(self):
        self.assertEqual(hodnoty.z_dokumentu("Nejvyšší možná nabídková cena činí: Část A - Stavební práce 76 623 618,00 Kč bez DPH Část B - Vybavení depozitáře 1 444 550,00 Kč bez DPH Nabídka obsahující vyšší")["max"], 78068168)
    def test_jistota(self):
        self.assertEqual(hodnoty.z_dokumentu("poskytli jistotu. Výše jistoty je stanovena na částku 480.000,- Kč."), dict(min=24e6, z="jistota"))
        self.assertEqual(hodnoty.z_dokumentu("poskytnout jistotu ve výši 250 000,- Kč"), dict(min=12.5e6, z="jistota"))
    def test_cizi_castky_ne(self):
        for x in ("předpokládané hodnoty vyhrazeného dodatečného plnění 5 000 000 Kč", "Předpokládaná hodnota se nezveřejňuje. Smluvní pokuta činí 50 000 Kč", "70 % předpokládané hodnoty, pokuta 100 000 Kč", "referenční zakázka v předpokládané hodnotě nejméně 5 000 000 Kč", "jistotu ve výši 2 % z ceny"):
            with self.subTest(x): self.assertIsNone(hodnoty.z_dokumentu(x))
    def test_hodnota_s_dph_ne(self):
        self.assertIsNone(hodnoty.z_dokumentu("Předpokládaná hodnota zakázky činí 12 100 000 Kč včetně DPH"))
    def test_vyber_souboru(self):
        O = [("Příloha č. 2 ZD - Návrh smlouvy.pdf", "a"), ("Výkaz výměr.xlsx", "b"), ("Vyzva_Rek_strechy.pdf", "c"), ("00 Zadavaci dokumentace.pdf", "d"), ("Projektová dokumentace.zip", "e"), ("Kvalifikační dokumentace.docx", "f")]
        self.assertEqual(sorted(hodnoty.vyber_dokumenty(O)), ["c", "d"])

class Nen(unittest.TestCase):
    def test_vlozena_data(self):
        self.assertEqual(hodnoty.z_nen('%22predpokladHodnota%22:1234567.5,%22x%22'), 1234567.5)
        self.assertIsNone(hodnoty.z_nen('%22predpokladHodnota%22:null')); self.assertIsNone(hodnoty.z_nen("<html>"))

class Krok(unittest.TestCase):
    def beh(self, t, strany=None, stav=None, ted=None, registr=None):
        d = data(); d["tenders"] = t; s = FalesnaSit(strany or {"nic": b""}); b = spust.Beh(d, stav or {}, s, "2026-12-20", 1, None, ted=lambda q: ted or {"notices": []}, registr_vz=registr); b.aktivni(); b.hodnoty(); return b, s
    def test_registr_se_stahne_jednou(self):
        b, s = self.beh([T()], {"VZ-11-2026": zip_(zaznam())}); self.assertEqual(b.pro_web()["aktivni"]["t"]["h"], dict(v=5e6, z="registr"))
        _, s2 = self.beh([T()], {"VZ-11-2026": zip_(zaznam())}, json.loads(json.dumps(b.s)), registr=b.registr_vz); self.assertFalse([u for u in s2.volano if "VZ-11-2026" in u])
    def test_ted(self):
        b, _ = self.beh([T()], ted={"notices": [Ted.OZN]}); self.assertEqual(b.pro_web()["aktivni"]["t"]["h"], dict(v=36410532.9, z="ted", u="https://ted.europa.eu/cs/notice/-/detail/834943-2026"))
    def test_uvedenou_hodnotu_nehleda(self):
        b, s = self.beh([T(value=1e6)]); self.assertFalse([u for u in s.volano if "isvz" in u]); self.assertNotIn("h", b.s["aktivni"].get("t", {}))
    def test_dokumentace_jen_u_zbytku(self):
        u = "https://zakazky.x.cz/contract_display_5.html"; h = '<a href="document_download_7.html">Zadávací dokumentace.docx</a>'.encode()
        x = io.BytesIO()
        with zipfile.ZipFile(x, "w") as z: z.writestr("word/document.xml", "<w:p>Předpokládaná hodnota veřejné zakázky činí 20 141 653 Kč bez DPH</w:p>")
        b, _ = self.beh([T(url=u)], {"contract_display_5": h, "document_download_7": x.getvalue()}); self.assertEqual(b.pro_web()["aktivni"]["t"]["h"]["v"], 20141653)
        _, s = self.beh([T(url=u)], {"contract_display_5": h, "document_download_7": x.getvalue()}, json.loads(json.dumps(b.s))); self.assertFalse([v for v in s.volano if "document" in v])
        b, s = self.beh([T(url=u)], {"contract_display_5": h}, ted={"notices": [Ted.OZN]}); self.assertFalse([v for v in s.volano if "document" in v])
    def test_dokumentace_z_profilu_pvu(self):
        u = "https://www.vhodne-uverejneni.cz/zakazka/skola"; x = io.BytesIO()
        with zipfile.ZipFile(x, "w") as z: z.writestr("word/document.xml", "<w:p>Předpokládaná hodnota veřejné zakázky činí 8 000 000 Kč bez DPH</w:p>")
        P = "<profil><zadavatel><ico_vlastni>00111111</ico_vlastni></zadavatel><zakazka><VZ><nazev_vz>Rekonstrukce školy</nazev_vz></VZ><dokument><url>https://www.vhodne-uverejneni.cz/index.php?m=xenorders&amp;h=orderdocument&amp;a=detail&amp;document=1</url><typ_dokumentu>výkaz výměr</typ_dokumentu></dokument><dokument><url>https://www.vhodne-uverejneni.cz/index.php?m=xenorders&amp;h=orderdocument&amp;a=detail&amp;document=2</url><typ_dokumentu>výzva k podání nabídek</typ_dokumentu></dokument></zakazka></profil>".encode()
        b, s = self.beh([T(url=u)], {"profil/00111111/XMLdataVZ": P, "document=2": x.getvalue()})
        self.assertEqual(b.pro_web()["aktivni"]["t"]["h"]["v"], 8e6); self.assertFalse([v for v in s.volano if "document=1" in v])
        _, s = self.beh([T(url=u)], {"profil/00111111/XMLdataVZ": P}, json.loads(json.dumps(b.s))); self.assertFalse([v for v in s.volano if "XMLdataVZ" in v])
    def test_jistota_neplati_u_maleho_rozsahu(self):
        u = "https://zakazky.x.cz/contract_display_5.html"; h = '<a href="document_download_7.html">Výzva.docx</a>'.encode(); x = io.BytesIO()
        with zipfile.ZipFile(x, "w") as z: z.writestr("word/document.xml", "<w:p>poskytnout jistotu ve výši 250 000 Kč</w:p>")
        b, _ = self.beh([T(url=u, kind="VZMR")], {"contract_display_5": h, "document_download_7": x.getvalue()}); self.assertNotIn("h", b.pro_web()["aktivni"]["t"])
    def test_vypadek_ted_nesmaze_co_uz_vime(self):
        b, _ = self.beh([T()], ted={"notices": [Ted.OZN]}); d = data(); d["tenders"] = [T()]
        def chyba(q): raise OSError("503")
        c = spust.Beh(d, json.loads(json.dumps(b.s)), FalesnaSit({"nic": b""}), "2026-12-21", 1, None, ted=chyba); c.aktivni(); c.hodnoty(); self.assertEqual(c.pro_web()["aktivni"]["t"]["h"]["v"], 36410532.9)

if __name__ == "__main__": unittest.main()
