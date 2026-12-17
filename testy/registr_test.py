import io, sys, unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent.parent / "sber"))
import registr

def zaznam(i, ico="00268810", firma="25937499", predmet="Rekonstrukce gastroprovozu", datum="2026-11-19", cena="23598077.74", nav="", platny="1", dalsi=""):
    return (f"<zaznam><identifikator><idSmlouvy>{i}</idSmlouvy><idVerze>{i}9</idVerze></identifikator><odkaz>https://smlouvy.gov.cz/smlouva/{i}9</odkaz><casZverejneni>2026-11-20T10:00:00+01:00</casZverejneni>"
            f"<smlouva><subjekt><nazev>Město</nazev><ico>{ico}</ico></subjekt><smluvniStrana><nazev>Firma</nazev><ico>{firma}</ico></smluvniStrana>{dalsi}<predmet>{predmet}</predmet><datumUzavreni>{datum}</datumUzavreni><schvalil>Jan Novák</schvalil>"
            f"<hodnotaBezDph>{cena}</hodnotaBezDph>{'<navazanyZaznam>' + nav + '</navazanyZaznam>' if nav else ''}</smlouva><prilohy><priloha><nazevSouboru>Rozpocet.xlsx</nazevSouboru><odkaz>https://smlouvy.gov.cz/smlouva/soubor/{i}/Rozpocet.xlsx</odkaz></priloha></prilohy><platnyZaznam>{platny}</platnyZaznam></zaznam>")
def vypis(*z): return io.BytesIO(('<?xml version="1.0"?><dump xmlns="http://portal.gov.cz/rejstriky/ISRS/1.2/">' + "".join(z) + "</dump>").encode())
K = dict(title="Rekonstrukce gastroprovozu v budově Magistrátu", authority_ico="00268810", winner_ico="25937499", awarded="2026-11-19", price_contracted=23598077.74)
DVOJICE = {("00268810", "25937499")}

class Registr(unittest.TestCase):
    def cti(self, *z): return list(registr.zaznamy(vypis(*z), DVOJICE))
    def test_vybere_jen_hledane_dvojice_a_necte_osoby(self):
        r = self.cti(zaznam(1), zaznam(2, ico="1"), zaznam(3, firma="2"))
        self.assertEqual([x["id"] for x in r], ["1"]); self.assertNotIn("Novák", repr(r)); self.assertEqual(r[0]["pr"], [["Rozpocet.xlsx", "https://smlouvy.gov.cz/smlouva/soubor/1/Rozpocet.xlsx"]])
    def test_firma_muze_smlouvu_zverejnit_sama(self):
        self.assertEqual(len(self.cti(zaznam(1, ico="25937499", firma="00268810"))), 1)
    def test_firma_s_kymkoli(self):
        r = list(registr.zaznamy(vypis(zaznam(1, ico="55555555"), zaznam(2, firma="3")), set(), {"25937499"}))
        self.assertEqual([(x["id"], x["a"], x["w"], x["an"], x["wn"]) for x in r], [("1", "55555555", "25937499", "Město", "Firma")])
    def test_nakup_souperu_ani_spolecnik_nejsou_zadavatel(self):
        dalsi = "<smluvniStrana><nazev>Společník</nazev><ico>44444444</ico></smluvniStrana>"
        r = list(registr.zaznamy(vypis(zaznam(1, ico="25937499", firma="55555555"), zaznam(2, dalsi=dalsi)), set(), {"25937499", "44444444"}))
        self.assertEqual(sorted((x["id"], x["a"], x["w"], x.get("sdr")) for x in r), [("2", "00268810", "25937499", 2), ("2", "00268810", "44444444", 2)])
    def test_smlouva_podle_ceny(self):
        s, d = registr.prirad(K, self.cti(zaznam(1, predmet="Něco jiného", cena="500000"), zaznam(2)))
        self.assertEqual((s["id"], d), ("2", []))
    def test_cena_s_dph(self):
        self.assertEqual(registr.prirad(K, self.cti(zaznam(2, predmet="SOD", cena=str(round(23598077.74 * 1.21, 2)))))[0]["id"], "2")
    def test_bez_ceny_rozhodne_nazev(self):
        self.assertEqual(registr.prirad(K, self.cti(zaznam(1, predmet="Dodávka židlí", cena=""), zaznam(2, predmet="Smlouva o dílo - Rekonstrukce gastroprovozu v budově Magistrátu", cena="")))[0]["id"], "2")
    def test_cizi_zakazka_stejne_dvojice_se_neprirazi(self):
        self.assertIsNone(registr.prirad(K, self.cti(zaznam(1, predmet="Oprava střechy školy", cena="4000000")))[0])
    def test_dodatky_podle_vazby_i_podle_nazvu(self):
        s, d = registr.prirad(K, self.cti(zaznam(2), zaznam(3, predmet="Dodatek č. 1", nav="2", cena="", datum="2027-03-01"), zaznam(4, predmet="Dodatek č. 2 Rekonstrukce gastroprovozu v budově Magistrátu", cena="", datum="2027-04-01"), zaznam(5, predmet="Dodatek č. 1 Oprava střechy školy", cena="", datum="2027-04-01")))
        self.assertEqual(s["id"], "2"); self.assertEqual([x["id"] for x in d], ["3", "4"])
    def test_novejsi_verze_nahradi_starsi_a_neplatna_vypadne(self):
        s, _ = registr.prirad(K, registr.posledni(self.cti(zaznam(2), zaznam(2, predmet="Rekonstrukce gastroprovozu v budově Magistrátu, oprava"), zaznam(6, platny="0"))))
        self.assertIn("oprava", s["p"])
    def test_znama_adresa_smlouvy_ma_prednost(self):
        s, d = registr.prirad(K, self.cti(zaznam(2), zaznam(7, predmet="Jiný název", cena="1"), zaznam(8, predmet="Dodatek", nav="7", cena="")), "https://smlouvy.gov.cz/smlouva/79")
        self.assertEqual((s["id"], [x["id"] for x in d]), ("7", ["8"]))
    def test_stara_smlouva_mimo_dobu_se_neprirazi(self):
        self.assertIsNone(registr.prirad(K, self.cti(zaznam(2, datum="2023-01-01")))[0])
if __name__ == "__main__": unittest.main()
