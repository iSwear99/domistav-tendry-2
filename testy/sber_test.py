"""Testy sběrače. Spuštění: python -X utf8 -B -m unittest discover -s testy -p "*_test.py" """
import io, sys, unittest, unittest.mock, zipfile
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent.parent / "sber"))
import parovani, poloha, sit, zdroje

UC = lambda n, i, c, v="0", o="0": f"<ucastnik><ico>{i}</ico><nazev_subjektu>{n}</nazev_subjektu><nabidkova_cena_bez_dph>{c}</nabidkova_cena_bez_dph><ucastnik_vyloucen>{v}</ucastnik_vyloucen><ucastnik_odstoupil>{o}</ucastnik_odstoupil></ucastnik>"
CAST = lambda n, uc, cena, reg="": f"<cast_zakazky><nazev_casti_vz>{n}</nazev_casti_vz><ucastnici>{uc}</ucastnici><smluvni_cena_bez_DPH>{cena}</smluvni_cena_bez_DPH><url_v_registru_smluv>{reg}</url_v_registru_smluv></cast_zakazky>"
def profil(casti, nazev="Rekonstrukce školy", kod="VZ-1"):
    return f"""\ufeff<?xml version="1.0" encoding="utf-8"?><profil xmlns="urn:x"><zadavatel><ico_zadavatele>00111111</ico_zadavatele></zadavatel>
<zakazka><id_objektu>{kod}</id_objektu><nazev_vz>{nazev}</nazev_vz><casti_vz>{casti}</casti_vz><dokumenty>
<dokument><url>www.e-zakazky.cz/stazenisouboru/1</url><typ_dokumentu>smlouva</typ_dokumentu><jiny_dokument_nazev/></dokument>
<dokument><url>https://x.cz/document_download_2.html</url><typ_dokumentu>písemná zpráva zadavatele</typ_dokumentu></dokument></dokumenty></zakazka></profil>""".encode()
BEZCEN = UC("Alfa s.r.o.", "11111111", "") + UC("Beta a.s.", "22222222", "")
DVE = UC("Alfa s.r.o.", "11111111", "10000000.00") + UC("Beta a.s.", "22222222", "11000000")
K = dict(id="rvz:1", title="Rekonstrukce  školy", authority_ico="00111111", winner_ico="11111111", price_contracted=1e7, bidders=[])

class Profil(unittest.TestCase):
    def test_ucastnici_ceny_dokumenty_a_registr(self):
        z = zdroje.cti_profil(profil(CAST("", DVE, "10000000", "https://smlouvy.gov.cz/smlouva/5")))[0]
        self.assertEqual((z["ico"], z["ids"]), ("00111111", {"VZ-1"}))
        self.assertEqual([(u["n"], u["i"], u["c"]) for u in z["casti"][0]["uc"]], [("Alfa s.r.o.", "11111111", 1e7), ("Beta a.s.", "22222222", 1.1e7)])
        self.assertEqual(z["casti"][0]["reg"], ["https://smlouvy.gov.cz/smlouva/5"])
        self.assertEqual(z["dok"][0], ("smlouva", "", "https://www.e-zakazky.cz/stazenisouboru/1"))
    def test_nulova_cena_je_neuvedena_a_vylouceni_se_prenese(self):
        u = zdroje.cti_profil(profil(CAST("", UC("A", "1", "0", "1"), "")))[0]["casti"][0]["uc"][0]
        self.assertEqual((u["c"], u["v"], u["o"]), (None, True, False))
    def test_nesmysl_misto_xml(self):
        self.assertIsNone(zdroje.cti_profil(b"Zadavatel nema vyplnen profil")); self.assertIsNone(zdroje.cti_profil(b"<html><body>Udrzba</body></html>"))

class Parovani(unittest.TestCase):
    def test_podle_nazvu_a_ceny(self):
        z = zdroje.cti_profil(profil(CAST("", DVE, "10000000")))
        r = parovani.najdi(K, z); self.assertEqual(len(r[1]["uc"]), 2)
    def test_jiny_zadavatel_ne(self):
        self.assertIsNone(parovani.najdi({**K, "authority_ico": "99999999"}, zdroje.cti_profil(profil(CAST("", DVE, "10000000")))))
    def test_jina_cena_i_vitez_ne(self):
        self.assertIsNone(parovani.najdi({**K, "price_contracted": 5e6, "winner_ico": "33333333"}, zdroje.cti_profil(profil(CAST("", DVE, "10000000")))))
    def test_z_casti_se_vybere_ta_se_stejnou_cenou(self):
        z = zdroje.cti_profil(profil(CAST("1", UC("C", "3", "500000"), "500000") + CAST("2", DVE, "10000000")))
        self.assertEqual(parovani.najdi(K, z)[1]["uc"][0]["n"], "Alfa s.r.o.")
    def test_vice_casti_bez_shody_ceny_ne(self):
        z = zdroje.cti_profil(profil(CAST("1", DVE, "500000") + CAST("2", DVE, "700000")))
        self.assertIsNone(parovani.najdi(K, z))
    def test_jmenovec_s_jinou_cenou_ne(self):
        z = zdroje.cti_profil(profil(CAST("", DVE, "41200000")))
        self.assertIsNone(parovani.najdi(K, z))
    def test_delsi_nazev_je_jina_zakazka_kdyz_nesedi_cena(self):
        z = zdroje.cti_profil(profil(CAST("", BEZCEN, ""), "Rekonstrukce školy v ulici Dlouhé, činnost koordinátora"))
        k = {**K, "title": "Rekonstrukce školy v ulici Dlouhé"}
        self.assertIsNone(parovani.najdi(k, z)); self.assertIsNotNone(parovani.najdi(k, zdroje.cti_profil(profil(CAST("", DVE, "10000000"), "Rekonstrukce školy v ulici Dlouhé, činnost koordinátora"))))
    def test_dve_stejnojmenne_bez_ceny_jsou_nejiste(self):
        z = zdroje.cti_profil(profil(CAST("", BEZCEN, ""), kod="VZ-8")) + zdroje.cti_profil(profil(CAST("", BEZCEN, ""), kod="VZ-9"))
        self.assertIsNone(parovani.najdi(K, z)); self.assertIsNotNone(parovani.najdi(K, z[:1]))
    def test_tentyz_zaznam_dvakrat_neni_dve_zakazky(self):
        z = zdroje.cti_profil(profil(CAST("", BEZCEN, ""), kod="VZ-8"))
        self.assertEqual(len(parovani.vsechny(K, z + [dict(z[0])])), 1)
    def test_shoda_ceny_prebije_vic_nabidek(self):
        z = zdroje.cti_profil(profil(CAST("", BEZCEN + UC("Gama", "3", "12000000") + UC("Delta", "4", "13000000"), ""), kod="VZ-8")) + zdroje.cti_profil(profil(CAST("", UC("Alfa s.r.o.", "11111111", "10000000"), "10000000"), kod="VZ-9"))
        self.assertEqual(parovani.najdi(K, z)[0]["ids"], {"VZ-9"}); self.assertEqual(len(parovani.vsechny(K, z)), 1)
    def test_ceny_s_dph_se_prepoctou_podle_smlouvy(self):
        uc = [dict(n="Alfa", i="11111111", c=12100000.0, v=False, o=False, d=""), dict(n="Beta", i="22222222", c=13310000.0, v=False, o=False, d="")]
        self.assertEqual([u["c"] for u in parovani.over_ceny(uc, K)], [1e7, 1.1e7])
    def test_nesmyslne_ceny_se_zahodi(self):
        uc = [dict(n="Alfa", i="11111111", c=1e7, v=False, o=False, d=""), dict(n="Beta", i="22222222", c=1250.0, v=False, o=False, d="")]
        self.assertEqual([u["c"] for u in parovani.over_ceny(uc, K)], [1e7, None])
    def test_kdyz_vitez_nesedi_na_smlouvu_nic(self):
        uc = [dict(n="Alfa", i="11111111", c=6e6, v=False, o=False, d=""), dict(n="Beta", i="22222222", c=7e6, v=False, o=False, d="")]
        self.assertEqual([u["c"] for u in parovani.over_ceny(uc, K)], [None, None])

class Nen(unittest.TestCase):
    def test_ucastnici(self):
        radek = lambda n, c, v: f'<tr class="gov-table__row"><td data-title="Úřední název">{n}</td><td data-title="Nabídková cena s DPH">1</td><td data-title="Nabídková cena bez DPH">{c}</td><td data-title="Měna">CZK</td><td data-title="Dodavatel byl vybrán">{v}</td></tr>'
        h = '<h2>Uveřejněné dokumenty</h2><tr><td data-title="Úřední název">Ne</td></tr><h2>Seznam účastníků</h2><table>' + radek("AV &amp; S, a.s.", "11 570 000,00", "Ano") + radek("B", "", "Ne") + "</table>"
        self.assertEqual(zdroje.cti_nen(h), [dict(n="AV & S, a.s.", i="", c=11570000.0, v=False, o=False, d="", w=True), dict(n="B", i="", c=None, v=False, o=False, d="", w=False)])
    def test_skorapka_neni_vysledek(self):
        self.assertIsNone(zdroje.cti_nen("<html>Nemáte povolený javascript.</html>"))

class Zprava(unittest.TestCase):
    UC = [dict(n="EUROVIA CZ a.s.", i="45274924"), dict(n="KAMPA - MARYNKA s.r.o.", i="26014998"), dict(n="MDS solution s.r.o.", i="07674856")]
    K = dict(winner_ico="07674856", price_contracted=16198206.38)
    def test_tabulka_v_jednom_odstavci(self):
        t = "4. Cena sjednaná ve smlouvě na VZ 16 198 206,38 Kč bez DPH. 6. Označení účastníků IČ Obchodní jméno Sídlo Nabídková cena v Kč bez DPH 1 45274924 EUROVIA CZ a.s. U Michelského lesa 1581/2 140 00 Praha 4 22 046 261,55 2 26014998 KAMPA - MARYNKA s.r.o. č.p. 435 512 36 Horní Branná 24 860 000,00 4 07674856 MDS solution s.r.o. Vraclavská 163 566 01 Vysoké Mýto 16 198 206,38 7. Označení vyloučených"
        self.assertEqual(zdroje.ceny_z_textu(t, self.UC, self.K), {0: 22046261.55, 1: 24860000.0, 2: 16198206.38})
    def test_jedina_nalezena_cena_nestaci(self):
        self.assertEqual(zdroje.ceny_z_textu("07674856 MDS solution s.r.o. 16 198 206,38", self.UC, self.K), {})
    def test_vitez_nesedi_se_smlouvou(self):
        self.assertEqual(zdroje.ceny_z_textu("45274924 EUROVIA CZ a.s. 22 046 261,55 07674856 MDS 9 000 000,00", self.UC, self.K), {})
    def test_cena_se_nebere_od_jine_firmy(self):
        t = "45274924 EUROVIA CZ a.s. vyloučen 26014998 KAMPA - MARYNKA s.r.o. 24 860 000,00 07674856 MDS solution s.r.o. 16 198 206,38"
        self.assertEqual(zdroje.ceny_z_textu(t, self.UC, self.K), {1: 24860000.0, 2: 16198206.38})

class Rozpocet(unittest.TestCase):
    R = "1 K 113106121 Rozebrání dlažeb z betonových dlaždic m2 120,000 45,00 5 400,00 CS ÚRS 2026 01\n"
    def test_polozky_s_cenami(self):
        self.assertEqual(zdroje.rozpocet_strany(["Smlouva o dílo", self.R * 8, "x", self.R * 9, "Podpisy"]), dict(s=[2, 4], p=17))
    def test_slepy_vykaz_bez_cen_neni_rozpocet_viteze(self):
        self.assertIsNone(zdroje.rozpocet_strany(["113106121 Rozebrání dlažeb m2 120,000\n" * 30]))
    def test_par_polozek_ve_smlouve_neni_rozpocet(self):
        self.assertIsNone(zdroje.rozpocet_strany([self.R * 3]))
    def test_excel(self):
        b = io.BytesIO()
        with zipfile.ZipFile(b, "w") as z:
            z.writestr("xl/workbook.xml", "<workbook/>"); z.writestr("xl/sharedStrings.xml", "<sst><si><t>PČ</t></si><si><t>MJ</t></si><si><t>Množství</t></si><si><t>J.cena [CZK]</t></si></sst>")
            z.writestr("xl/worksheets/sheet1.xml", "<row/>" * 80)
        self.assertEqual(zdroje.posud_soubor(b.getvalue())["r"], 2)
    def test_necitelny_sken(self):
        self.assertEqual(zdroje.posud_soubor(b"%PDF-1.4 vadny"), dict(r=None))
    def test_prilohy_ze_stranky_registru(self):
        h = '<a href="/smlouva/soubor/45/Smlouva%20o%20d%C3%ADlo.pdf">Smlouva</a><a href="/smlouva/soubor/46/Rozpocet.xlsx?backlink=ab">x</a><a href="/smlouva/soubor/45/Smlouva%20o%20d%C3%ADlo.pdf">znovu</a>'
        self.assertEqual(zdroje.cti_registr(h), [("Smlouva o dílo.pdf", "https://smlouvy.gov.cz/smlouva/soubor/45/Smlouva%20o%20d%C3%ADlo.pdf"), ("Rozpocet.xlsx", "https://smlouvy.gov.cz/smlouva/soubor/46/Rozpocet.xlsx?backlink=ab")])

class Adresy(unittest.TestCase):
    def test_profil_z_adresy_zakazky(self):
        for u, p in {"https://zakazky.cenakhk.cz/profile_display_2.html": "https://zakazky.cenakhk.cz/profile_display_2.html",
                     "https://zakazky.mukolin.cz/": "https://zakazky.mukolin.cz/profile_display_2.html",
                     "https://www.tenderarena.cz/profily/hradeckralove": "https://www.tenderarena.cz/profily/hradeckralove",
                     "https://tenderarena.cz/dodavatel/seznam-profilu-zadavatelu/detail/Z0004730/zakazka/55": "https://tenderarena.cz/dodavatel/seznam-profilu-zadavatelu/detail/Z0004730",
                     "https://tenderarena.cz/dodavatel/zakazka/910309": None, "https://nen.nipez.cz/verejne-zakazky/detail-zakazky/N006": None, "": None,
                     "https://www.e-zakazky.cz/Profil-Zadavatele/3b53dbc9/zakazka/P1": "https://www.e-zakazky.cz/Profil-Zadavatele/3b53dbc9",
                     "https://www.egordion.cz/nabidkaGORDION/profilNmnm": "https://www.egordion.cz/nabidkaGORDION/profilNmnm",
                     "https://www.vhodne-uverejneni.cz/profil/mesto-dobrany": "https://www.vhodne-uverejneni.cz/profil/mesto-dobrany"}.items():
            self.assertEqual(parovani.profil_z(u), p, u)

class Sit(unittest.TestCase):
    def test_rozestupy_a_konec_po_odmitnuti(self):
        cas, spanek, volani = [0.0], [], []
        def otevri(u):
            volani.append(u); raise sit.Odmitnuto("429")
        s = sit.Sit(otevri=otevri, hodiny=lambda: cas[0], spi=lambda d: (spanek.append(round(d, 1)), cas.__setitem__(0, cas[0] + d)))
        for i in range(5): self.assertIsNone(s.get(f"https://tenderarena.cz/{i}"))
        self.assertEqual(len(volani), 3)                       # po třetím odmítnutí web do konce běhu nechá být
        self.assertTrue(all(d >= 10 for d in spanek))
    def test_neexistujici_stranka_neni_chyba_serveru(self):
        import urllib.error
        for kod, neni in ((404, True), (410, True), (500, False), (502, False)):
            with self.subTest(kod), unittest.mock.patch("urllib.request.urlopen", side_effect=urllib.error.HTTPError("u", kod, "", {}, None)):
                s = sit.Sit(spi=lambda _: None); self.assertIsNone(s.get("https://a.cz/x")); self.assertEqual(s.neni("https://a.cz/x"), neni)
    def test_jen_http(self):
        self.assertIsNone(sit.Sit(otevri=lambda u: b"x").get("file:///C:/tajne.txt"))

class Poloha(unittest.TestCase):
    def km(self, **t): return poloha.urci({"title": "", "authority": "", "nuts": [], "place": "", **t}, {}, lambda i: SIDLA.get(i))
    def test_stejnojmenne_obce(self):
        self.assertEqual(self.km(authority="Město Dobřany", authority_ico="00256552")["km"], 187)
        self.assertEqual(self.km(authority="Město Nové Hrady", authority_ico="00245267")["km"], 171)
        self.assertTrue(self.km(authority="Obec Kozojedy", authority_ico="00257931")["daleko"])
    def test_obec_v_okoli(self):
        o = self.km(authority="Město Trutnov", authority_ico="00278360"); self.assertEqual((o["misto"], o["km"]), ("Trutnov", 43))
    def test_okres_neprebije_obec_z_nazvu(self):
        o = poloha.urci({"title": "ZŠ Broumov – rekonstrukce", "authority": "Kraj", "nuts": [], "place": "Náchod"}, {"okres": "Náchod", "kraj": "CZ052"}, lambda i: None)
        self.assertEqual(o["misto"], "Broumov")
    def test_celostatni_zadavatel_bez_mista_zustane_neurceny(self):
        self.assertNotIn("km", self.km(authority="Ministerstvo obrany", title="Oprava střechy", authority_ico="60162694"))
SIDLA = {"00256552": ["Dobřany", "CZ032"], "00245267": ["Nové Hrady", "CZ031"], "00257931": ["Kozojedy", "CZ032"], "00278360": ["Trutnov", "CZ052"], "60162694": ["Praha", "CZ010"]}

class Stranka(unittest.TestCase):
    def test_ezak(self):
        h = "<h4>Místo plnění</h4><ul><li>Náchod</li><li>Královéhradecký kraj</li></ul><h4>Zadavatel</h4><li>Datum ukončení příjmu nabídek: <b>05.01.2027 10:00</b></li><li>Předpokládaná hodnota: <b>13 100 000 Kč</b></li><li>Datum prohlídky místa plnění: <b>21.12.2026 09:30</b></li>"
        self.assertEqual(zdroje.cti_stranku(h, "x"), dict(lhuta="2027-01-05T10:00", value=13100000.0, kraj="CZ052", okres="Náchod", prohlidka="2026-12-21T09:30"))
    def test_bez_udaju(self):
        self.assertEqual(zdroje.cti_stranku("<p>Předpokládaná hodnota: <b>neuvedena</b></p>", "x"), {})
    def test_radek_na_profilu_pvu(self):
        self.assertEqual(zdroje.cti_stranku("<td>Kanalizace (etapa 2)</td><td>Pardubický kraj</td><td>8\u00a0500\u00a0000,00</td><td>30.12.2026</td>", "Kanalizace  (etapa 2)"), dict(kraj="CZ053", value=8500000.0, lhuta="2026-12-30"))

if __name__ == "__main__": unittest.main()
