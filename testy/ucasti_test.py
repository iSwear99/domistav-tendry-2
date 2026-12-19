"""Naše účasti dohledané v profilech zadavatelů, které původní data nemají."""
import json, sys, unittest, unittest.mock
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent.parent / "sber")); sys.path.insert(0, str(Path(__file__).parent))
import spust, ucasti
from spust_test import FalesnaSit, data

S = lambda i, n, extra="": f"<subjekt><ico>{i}</ico><nazev_subjektu>{n}</nazev_subjektu></subjekt>{extra}"
MY, GRO = S("26007177", "DOMISTAV HK s.r.o."), S("26012421", "GROTEX s.r.o.")
def cast(ucastnici=(MY, GRO), vyb=MY, bez="3697992.95", s_dph="4801271.47", lhuta="2026-03-02T10:00:00+01:00", stav="dokončen", nazev="Budova Křížová"):
    v = f"<vybrani_dodavatele><vybrany_dodavatel>{vyb}<smluvni_cena_s_DPH>{s_dph}</smluvni_cena_s_DPH><smluvni_cena_bez_DPH>{bez}</smluvni_cena_bez_DPH></vybrany_dodavatel></vybrani_dodavatele><datum_uzavreni_smlouvy>2026-04-07T00:00:00+02:00</datum_uzavreni_smlouvy>" if vyb else ""
    return (f"<cast_zakazky><id_objektu>12523</id_objektu><nazev_casti_vz>{nazev}</nazev_casti_vz><lhuty_zadavaciho_postupu><lhuta><druh_lhuty>lhůta podání nabídky</druh_lhuty><datum_konce_lhuty>{lhuta}</datum_konce_lhuty></lhuta></lhuty_zadavaciho_postupu>"
            f"<stav_zadavaciho_postupu>{stav}</stav_zadavaciho_postupu><datum_uverejneni>2026-02-11T12:04:26+02:00</datum_uverejneni><ucastnici>{''.join(f'<ucastnik>{u}</ucastnik>' for u in ucastnici)}</ucastnici>{v}</cast_zakazky>")
def profil(*casti, nazev="Budova Křížová", ico="00579033"):
    return f"<profil xmlns='urn:x'><zadavatel><nazev_zadavatele>Domov U Biřičky</nazev_zadavatele><ico_zadavatele>{ico}</ico_zadavatele></zadavatel><zakazka><id_objektu>VZ-12523</id_objektu><nazev_vz>{nazev}</nazev_vz><rezim_vz>Veřejné zakázky malého rozsahu</rezim_vz><casti_vz>{''.join(casti)}</casti_vz></zakazka></profil>".encode()
P = "https://zakazky.x.cz/profile_display_131.html"
def stary(stav="zakázka byla zadána", vitez=("08600813", "Stavby-Eda s.r.o.")):
    """Výpis podle starší vyhlášky, kterým profily vracejí řízení zhruba do roku 2022."""
    u = lambda i, n: f"<ucastnik><ico>{i}</ico><nazev_ucastnika>{n}</nazev_ucastnika><cena_bez_dph>-1</cena_bez_dph></ucastnik>"
    v = f"<dodavatel><ico>{vitez[0]}</ico><nazev_dodavatele>{vitez[1]}</nazev_dodavatele><cena_celkem_dle_smlouvy_DPH>21193310.65</cena_celkem_dle_smlouvy_DPH><cena_celkem_dle_smlouvy_bez_DPH>17515132.77</cena_celkem_dle_smlouvy_bez_DPH></dodavatel>" if vitez else ""
    return (f"<profil xmlns='urn:x'><zadavatel><nazev_zadavatele>SPŠ stavební</nazev_zadavatele><ico_vlastni>62690035</ico_vlastni></zadavatel><zakazka><VZ><kod_vz_na_profilu>P21V00000826</kod_vz_na_profilu><nazev_vz>Sportovní hala</nazev_vz><stav_vz>{stav}</stav_vz>"
            f"<druh_zadavaciho_rizeni>zjednodušené podlimitní řízení</druh_zadavaciho_rizeni><datum_cas_zverejneni>2021-12-03T09:23:05+01:00</datum_cas_zverejneni><datum_uzavreni_smlouvy>2022-03-15T00:00:00+01:00</datum_uzavreni_smlouvy></VZ>{u('25281861', 'ASJ s.r.o.')}{u('26007177', 'DOMISTAV HK s.r.o.')}{v}</zakazka></profil>").encode()

class Cteni(unittest.TestCase):
    def test_vyhra_s_udaji_rizeni(self):
        u, = ucasti.z_profilu(profil(cast()), P)
        self.assertEqual((u["id"], u["vysledek"], u["kind"], u["authority"], u["deadline"][:10], u["published"], u["awarded"]), ("profil:00579033:VZ-12523", "vyhra", "VZMR", "Domov U Biřičky", "2026-03-02", "2026-02-11", "2026-04-07"))
        self.assertEqual(u["url"], "https://zakazky.x.cz/contract_display_12523.html"); self.assertEqual([b["ico"] for b in u["bidders"]], ["26007177", "26012421"])
    def test_cena_ktera_neodpovida_zadne_dani_se_vezme_z_ceny_s_dph(self):
        self.assertEqual(ucasti.z_profilu(profil(cast()), P)[0]["price_contracted"], 3967992.95)
        self.assertEqual(ucasti.z_profilu(profil(cast(bez="100000", s_dph="112000")), P)[0]["price_contracted"], 100000)
    def test_prohra_zruseni_a_cekani(self):
        v = lambda **k: ucasti.z_profilu(profil(cast(**k)), P)[0]["vysledek"]
        self.assertEqual(v(vyb=GRO), "prohra"); self.assertEqual(v(vyb="", stav="zrušen"), "zruseno"); self.assertEqual(v(vyb="", stav="neukončen"), "ceka")
    def test_starsi_format_vypisu(self):
        u, = ucasti.z_profilu(stary(), P)
        self.assertEqual((u["id"], u["title"], u["authority_ico"], u["vysledek"], u["kind"], u["published"], u["awarded"]), ("profil:62690035:P21V00000826", "Sportovní hala", "62690035", "prohra", "VZ", "2021-12-03", "2022-03-15"))
        self.assertEqual((u["winner"], u["winner_ico"], u["price_contracted"], [(b["ico"], b["cena"]) for b in u["bidders"]]), ("Stavby-Eda s.r.o.", "08600813", 17515132.77, [("25281861", None), ("26007177", None), ("08600813", None)]))
        self.assertEqual(ucasti.z_profilu(stary("zakázka byla zrušena", None), P)[0]["vysledek"], "zruseno"); self.assertEqual(ucasti.z_profilu(stary(vitez=("26007177", "DOMISTAV HK s.r.o.")), P)[0]["vysledek"], "vyhra")
    def test_cizi_rizeni_a_hlaska_nic(self):
        self.assertEqual(ucasti.z_profilu(profil(cast(ucastnici=(GRO,), vyb=GRO)), P), []); self.assertIsNone(ucasti.z_profilu(b"<html/>", P))
    def test_vic_casti_ma_vlastni_zaznamy(self):
        a, b = ucasti.z_profilu(profil(cast(nazev="1. část"), cast(nazev="2. část", vyb=GRO)), P)
        self.assertNotEqual(a["id"], b["id"]); self.assertIn("2. část", b["title"]); self.assertEqual(b["vysledek"], "prohra")

    def test_vic_vitezu_plati_nase_cena(self):
        x = cast().replace("<vybrani_dodavatele>", f"<vybrani_dodavatele><vybrany_dodavatel>{GRO}<smluvni_cena_bez_DPH>754243</smluvni_cena_bez_DPH></vybrany_dodavatel>")
        u, = ucasti.z_profilu(profil(x), P); self.assertEqual((u["price_contracted"], u["winner_ico"].split(";")[0], u["vysledek"]), (3967992.95, "26007177", "vyhra"))
        TRI = S("3", "Gama"); x = cast(ucastnici=(MY, GRO, TRI), vyb=GRO, bez="100000", s_dph="121000").replace("</vybrani_dodavatele>", f"<vybrany_dodavatel>{TRI}<smluvni_cena_bez_DPH>500000</smluvni_cena_bez_DPH></vybrany_dodavatel></vybrani_dodavatele>")
        self.assertIsNone(ucasti.z_profilu(profil(x), P)[0]["price_contracted"])
    def test_zrusene_i_s_vybranym_dodavatelem(self):
        self.assertEqual(ucasti.z_profilu(profil(cast(stav="zrušen")), P)[0]["vysledek"], "zruseno")
    def test_vitez_bez_ico_neoznaci_ostatni_bez_ico(self):
        u, = ucasti.z_profilu(profil(cast(ucastnici=(MY, S("", "Alfa"), S("", "Beta")), vyb=S("", "Alfa"))), P)
        self.assertEqual([(b["nazev"], b["vybran"]) for b in u["bidders"]], [("DOMISTAV HK s.r.o.", False), ("Alfa", True), ("Beta", False)])

class Znama(unittest.TestCase):
    U = ucasti.z_profilu(profil(cast()), P)[0]
    def test_stejna_i_useknuty_nazev(self):
        k = {**self.U, "id": "rvz:1"}; self.assertTrue(ucasti.je_znama(self.U, [k])); self.assertTrue(ucasti.je_znama(self.U, [{**k, "deadline": None}]))
        self.assertTrue(ucasti.je_znama(self.U, [{"id": "profil:sken:VZ-12523", "authority_ico": "579033", "title": "Jinak napsaný název"}]))
    def test_etapa_neni_tataz_zakazka(self):
        u = {**self.U, "title": "Stavební úpravy základní školy v obci - II. etapa", "deadline": None}
        self.assertFalse(ucasti.je_znama(u, [{"id": "a", "authority_ico": "00579033", "title": "Stavební úpravy základní školy v obci", "deadline": "2021-03-02", "price_contracted": 1e6}]))
        self.assertTrue(ucasti.je_znama(u, [{"id": "a", "authority_ico": "00579033", "title": "Stavební úpravy základní školy v obci", "price_contracted": 3967992.95}]))
    def test_znovu_vypsana_a_jiny_zadavatel_ne(self):
        self.assertFalse(ucasti.je_znama(self.U, [{**self.U, "id": "rvz:1", "deadline": "2025-03-02"}])); self.assertFalse(ucasti.je_znama(self.U, [{**self.U, "id": "rvz:1", "authority_ico": "1"}]))

class Hledani(unittest.TestCase):
    def beh(self, strany, stav=None, d=None, minut=5):
        s = FalesnaSit(strany); d = d or data(); r = spust.sber(d, stav or {}, s, "2026-12-19", minut=minut, kroky=("ucasti",)); return r, s
    def test_nova_ucast_jde_na_web_a_dal_do_sberu(self):
        (st, w), s = self.beh({"XMLdataVZ": profil(cast())})
        self.assertEqual([u["id"] for u in w["ucasti"]], ["profil:00579033:VZ-12523"]); roky = {u.split("od=")[1][4:8] for u in s.volano if "XMLdataVZ" in u}; self.assertLessEqual({"2022", "2023", "2024", "2025"}, roky); self.assertNotIn("2021", roky)
        (_, w), s = self.beh({"XMLdataVZ": b"<profil/>"}, st); self.assertEqual(len(w["ucasti"]), 1); self.assertEqual([u for u in s.volano if "XMLdataVZ" in u], [])
    def test_co_uz_puvodni_data_maji_se_nepridava(self):
        d = data(); d["ucasti"]["ucasti"]["a"] = {**ucasti.z_profilu(profil(cast()), P)[0], "id": "a"}
        (_, w), _ = self.beh({"XMLdataVZ": profil(cast())}, d=d); self.assertEqual(w["ucasti"], [])
    def test_vypadek_se_zkusi_znovu(self):
        (st, _), _ = self.beh({}); _, s = self.beh({"XMLdataVZ": profil(cast())}, st); self.assertTrue(s.volano)
    def test_chyba_serveru_neni_prazdny_rok(self):
        class Chybna(FalesnaSit):
            def neni(self, u): return False
        s = Chybna({"jine": b""}); st, _ = spust.sber(data(), {}, s, "2026-12-19", minut=5, kroky=("ucasti",))
        self.assertFalse(any(h.get("r") for h in st["hledano"].values())); self.assertFalse(any(h.get("p") is not None for h in st["hledano"].values()))
        for _ in range(6): s = Chybna({"jine": b""}); st, _ = spust.sber(data(), json.loads(json.dumps(st)), s, "2026-12-19", minut=5, kroky=("ucasti",))
        self.assertEqual([u for u in s.volano if "XMLdataVZ" in u], [])      # po pěti bězích to vzdá, ať neubírá čas ostatním
    def test_profil_ktery_vypis_neumi_se_nezkousi_znovu(self):
        (st, _), _ = self.beh({"XMLdataVZ": "Zadavatel nemá vyplněn evidenční číslo profilu ve VVZ, není tudíž možné sestavit validní XML.".encode()})
        self.assertFalse(any(h.get("n") for h in st["hledano"].values()))
    def test_totez_rizeni_ve_dvou_formatech_je_jednou(self):
        d = data(); a = ucasti.z_profilu(stary(), P)[0]; b = {**a, "id": "profil:62690035:VZ-8135"}
        _, w = spust.sber(d, {"nove": {a["id"]: a, b["id"]: b}}, FalesnaSit({}), "2026-12-19", kroky=()); self.assertEqual(len(w["ucasti"]), 1)
    def test_pomaly_portal_jen_nejdulezitejsi_zadavatele(self):
        d = data(); d["competition"] += [{**d["competition"][0], "id": f"p{i}", "dist_km": 5, "url": f"https://www.vhodne-uverejneni.cz/profil/obec-{i}"} for i in range(60)]
        s = FalesnaSit({"XMLdataVZ": b"<profil/>"}); spust.sber(d, {}, s, "2026-12-19", minut=5, kroky=("ucasti",))
        self.assertEqual(len({u.split("/XMLdataVZ")[0] for u in s.volano if "vhodne" in u and "XMLdataVZ" in u}), spust.NEJVIC_POMALYCH)
    def test_rejstrik_portalu_prida_dalsi_zadavatele(self):
        _, s = self.beh({"cenakhk.cz/profile_index.html?page=1": b'<a href="/profile_display_77.html">A</a><a href="/profile_index.html?page=2">2</a>', "page=2": b'<a href="/profile_display_78.html">B</a>', "XMLdataVZ": b"<profil/>"})
        self.assertTrue(any("cenakhk.cz/profile_display_78.html/XMLdataVZ" in u for u in s.volano), s.volano)

class Rucne(unittest.TestCase):
    """Písemné zprávy z Tender areny: roboti je číst nesmějí, přepsané jsou ručně."""
    def test_ceny_a_zruseni(self):
        d = data(); R = {"profil:x:VZ-1": dict(cu="https://tenderarena.cz/dodavatel/zakazka/1", ceny=[["Alfa s.r.o.", "11111111", 1e7, "w"], ["DOMISTAV HK s.r.o.", "26007177", 1.1e7], ["Gama", "3", 9e6, "v", "nesplnil"]]), "x2": dict(res="zruseno")}
        d["ucasti"]["ucasti"]["x2"] = {**d["competition"][0], "id": "x2"}
        with unittest.mock.patch.object(spust, "RUCNI", R): _, w = spust.sber(d, {}, FalesnaSit({}), "2026-12-19", kroky=())
        o = w["zakazky"]["profil:x:VZ-1"]; self.assertEqual([c.get("c") for c in o["ceny"]], [1e7, 1.1e7, 9e6]); self.assertTrue(o["ceny"][2]["v"]); self.assertEqual(o["cz"], "písemná zpráva"); self.assertEqual(w["zakazky"]["x2"]["res"], "zruseno")
    def test_soubor_v_repozitari_je_v_poradku(self):
        for i, r in spust.RUCNI.items():
            for c in r.get("ceny", []): self.assertTrue(c[0] and len(c[1]) == 8 and (c[2] is None or c[2] > 1e5), (i, c))

if __name__ == "__main__": unittest.main()
