import json, sys, tempfile, time, unittest, unittest.mock
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent.parent / "sber")); sys.path.insert(0, str(Path(__file__).parent))
import spust
from sber_test import CAST, DVE, UC, profil

class FalesnaSit:
    def __init__(self, strany): self.strany, self.volano, self.vypadek = strany, [], not strany
    def mrtvy(self, u): return False
    def odmitl(self, u): return self.vypadek
    def neni(self, u): return not self.vypadek
    def get(self, u):
        self.volano.append(u)
        return next((b for k, b in self.strany.items() if k in u), None)
def data(**k):
    z = dict(id="profil:x:VZ-1", title="Rekonstrukce školy", authority="Město X", authority_ico="00111111", winner="Alfa s.r.o.", winner_ico="11111111", price_contracted=1e7, awarded="2026-11-01", dist_km=10, url="https://zakazky.x.cz/profile_display_2.html", bidders=[])
    return dict(tenders=[], competition=[{**z, **k}], ucasti={"ucasti": {}}, smlouvy={"links": {}, "prilohy": {}})

class Sber(unittest.TestCase):
    def sber(self, strany, d=None, stav=None):
        s = FalesnaSit(strany); r = spust.sber(d or data(), stav or {}, s, "2026-12-17", minut=5); return r, s
    def test_ceny_a_registr_z_profilu(self):
        (_, r), _ = self.sber({"XMLdataVZ": profil(CAST("", DVE, "10000000", "https://smlouvy.gov.cz/smlouva/5")), "smlouva/5": b'<a href="/smlouva/soubor/9/Rozpocet.xlsx">'})
        o = r["zakazky"]["profil:x:VZ-1"]
        self.assertEqual([u["c"] for u in o["ceny"]], [1e7, 1.1e7]); self.assertEqual(o["cz"], "profil zadavatele")
        self.assertEqual(o["reg"], "https://smlouvy.gov.cz/smlouva/5"); self.assertEqual(o["pr"][0]["n"], "Rozpocet.xlsx"); self.assertEqual(o["pr"][0]["r"], 1)
    def test_vypadek_nesmaze_co_uz_mame(self):
        stav = {"zakazky": {"profil:x:VZ-1": {"ceny": [{"n": "Alfa", "i": "11111111", "c": 1e7}]}}}
        (_, r), _ = self.sber({}, stav=stav)
        self.assertEqual(r["zakazky"]["profil:x:VZ-1"]["ceny"][0]["c"], 1e7)
    def test_hotove_se_znovu_nestahuje(self):
        x = {"XMLdataVZ": profil(CAST("", DVE, "10000000"))}
        (r, _), _ = self.sber(x); _, s = self.sber(x, stav=json.loads(json.dumps(r)))
        self.assertEqual(s.volano, [])
    def test_vypadek_profilu_se_zkusi_pristi_beh(self):
        (r, _), _ = self.sber({}); _, s = self.sber({}, stav=r)
        self.assertTrue(any("XMLdataVZ" in u for u in s.volano))
    def test_pomaly_web_nezdrzi_ostatni_a_uklada_se_prubezne(self):
        z = data()["competition"][0]
        d = dict(data(), competition=[{**z, "id": f"p{i}", "authority_ico": f"0022222{i}", "url": f"https://www.vhodne-uverejneni.cz/profil/0022222{i}"} for i in range(8)] + [{**z, "id": "r", "url": "", "registr_url": "https://smlouvy.gov.cz/smlouva/5"}])
        class Pomala(FalesnaSit):
            def get(self, u):
                if "vhodne" in u: time.sleep(.15)
                return super().get(u)
        s, ulozeno = Pomala({"smlouva/5": b'<a href="/smlouva/soubor/9/Rozpocet.xlsx">'}), []
        spust.sber(d, {}, s, "2026-12-17", minut=.7 / 60, uloz=lambda st, w: ulozeno.append(json.dumps(w)), dilek=.2)
        self.assertTrue(any("vhodne" in u for u in s.volano)); self.assertIn("Rozpocet.xlsx", ulozeno[-1]); self.assertGreater(len(ulozeno), 1)
    def test_co_selhalo_se_v_jednom_behu_nezkousi_porad_dokola(self):
        _, s = self.sber({})
        self.assertEqual(len(s.volano), len(set(s.volano)))
    def test_hlaska_misto_profilu_se_nepovazuje_za_precteny_profil(self):
        (r, _), _ = self.sber({"XMLdataVZ": b"<html><body>Probiha udrzba</body></html>"}); self.assertEqual(r["profily"], {})
    def test_nova_zakazka_si_vyzada_cely_rozsah_profilu(self):
        x = {"XMLdataVZ": profil(CAST("", DVE, "10000000"))}; (r, _), _ = self.sber(x)
        stav = json.loads(json.dumps(r)); stav["profily"] = {p: "2026-12-01" for p in stav["profily"]}
        _, s = self.sber(x, stav=json.loads(json.dumps(stav))); self.assertEqual(len([u for u in s.volano if "XMLdataVZ" in u]), 1)
        d = data(); d["competition"].append({**d["competition"][0], "id": "profil:x:VZ-2", "title": "Jiná"})
        _, s = self.sber(x, d, stav); self.assertGreater(len([u for u in s.volano if "XMLdataVZ" in u]), 1)
    def test_nase_stara_ucast_si_vyzada_dobu_sveho_rizeni(self):
        d = data(); d["ucasti"]["ucasti"]["s"] = {**d["competition"][0], "id": "s", "published": "2022-01-10", "awarded": "2022-04-20"}; d["competition"] = []
        _, s = self.sber({"XMLdataVZ": profil(CAST("", DVE, "10000000"))}, d)
        self.assertTrue(any("od=11122021" in u for u in s.volano), s.volano)
    def test_smlouvy_vic_casti_jen_overene_podle_ico(self):
        casti = CAST("1", UC("C", "33333333", "500000"), "500000") + CAST("2", DVE, "10000000")
        for text, ma in ((b"IC 33333333", False), (b"IC 11111111", True), (b"bez cisla", False)):
            with self.subTest(text), unittest.mock.patch.object(spust.zdroje, "strany", lambda b: [b.decode() + " " * 400]):
                (_, r), _ = self.sber({"XMLdataVZ": profil(casti), "stazenisouboru/1": b"%PDF " + text})
                self.assertEqual(bool(r["zakazky"]["profil:x:VZ-1"].get("pr")), ma)
    def test_nen_bez_vysledku_se_odlozi(self):
        d = data(url="https://nen.nipez.cz/verejne-zakazky/detail-zakazky/N006-26-V1"); x = {"vysledek": b"<html>skorapka</html>"}
        (r, _), _ = self.sber(x, d); _, s = self.sber(x, d, json.loads(json.dumps(r)))
        self.assertFalse(any("vysledek" in u for u in s.volano))
    def test_nejdele_nectena_stranka_jde_prvni(self):
        T = [dict(id=i, title="x", authority="Obec", authority_ico="", url=f"https://www.vhodne-uverejneni.cz/zakazka/{i}", deadline=None) for i in ("a", "b", "c")]
        d = data(); d["tenders"] = T; b = spust.Beh(d, {"stranky": {"a": {"kdy": "2026-12-16"}, "b": {"kdy": "2026-12-10"}}}, FalesnaSit({}), "2026-12-17", 1, None); b.aktivni()
        self.assertEqual([u[-1] for u in b.sit.volano if "vhodne" in u], ["c", "b", "a"])
    def test_stranka_si_pamatuje_lhutu_ktera_platila(self):
        t = dict(id="a", title="x", authority="Obec", authority_ico="", url="https://www.vhodne-uverejneni.cz/zakazka/a", deadline="2026-12-20T10:00:00"); d = data(); d["tenders"] = [t]
        (_, r), _ = self.sber({"vhodne": "<b>Nabídku podat do:</b><i>05.01.2027 10:00</i>".encode()}, d); self.assertEqual(r["aktivni"]["a"]["puv"], "2026-12-20")
    def test_registr_doplni_smlouvu_prilohy_a_dodatky(self):
        z = lambda i, **k: dict(id=i, u=f"https://smlouvy.gov.cz/smlouva/{i}9", kdy="2026-11-02", a="00111111", w="11111111", p="Rekonstrukce školy", d="2026-11-01", c=1e7, cd=None, nav="", pr=[["SOD.pdf", f"https://smlouvy.gov.cz/smlouva/soubor/{i}/SOD.pdf"]], **k)
        volano = []
        def stahni(m, dv, firmy): volano.append(m); return [z("5"), {**z("6"), "p": "Dodatek č. 1", "nav": "5", "d": "2026-12-01", "c": 5e5}] if m == "2026_11" else []
        s, v = FalesnaSit({}), {}
        st, r = spust.sber(data(), {}, s, "2026-12-17", minut=5, vypisy=v, stahni=stahni); o = r["zakazky"]["profil:x:VZ-1"]
        self.assertEqual((o["reg"], o["pr"][0]["n"], o["dod"]), ("https://smlouvy.gov.cz/smlouva/59", "SOD.pdf", [["2026-12-01", "https://smlouvy.gov.cz/smlouva/69", 5e5]]))
        self.assertEqual(volano, ["2026_10", "2026_11", "2026_12"]); volano.clear(); spust.sber(data(), json.loads(json.dumps(st)), s, "2026-12-18", minut=5, vypisy=v, stahni=stahni); self.assertEqual(volano, [])
        spust.sber(data(), {}, s, "2026-12-24", minut=5, vypisy=v, stahni=stahni); self.assertEqual(volano, ["2026_11", "2026_12"])
    def test_smlouva_dohledana_jen_podle_firmy_a_data_nese_varovani(self):
        d = data(); d["smlouvy"]["links"]["profil:x:VZ-1"] = {"url": "https://smlouvy.gov.cz/smlouva/7", "confidence": "low"}
        b = spust.Beh(d, {"zakazky": {"profil:x:VZ-1": {"ceny": [{"c": 1}]}}}, FalesnaSit({}), "2026-12-17", 1, None)
        o = b.pro_web()["zakazky"]["profil:x:VZ-1"]; self.assertEqual((o["reg"], o.get("low")), ("https://smlouvy.gov.cz/smlouva/7", 1))
        d["smlouvy"]["links"]["profil:x:VZ-1"]["confidence"] = "high"; self.assertNotIn("low", spust.Beh(d, b.s, FalesnaSit({}), "2026-12-17", 1, None).pro_web()["zakazky"]["profil:x:VZ-1"])
    def test_mesic_registru_se_precte_znovu_jen_pro_nove_hledane(self):
        d = data(); z = d["competition"][0]; d["competition"].append({**z, "id": "stara", "awarded": "2026-06-15", "authority_ico": "00999999"})
        volano, v, s = [], {}, FalesnaSit({})
        def stahni(m, dv, firmy): volano.append(m); return []
        st, _ = spust.sber(d, {}, s, "2026-12-17", minut=5, vypisy=v, stahni=stahni); volano.clear()
        d["competition"].append({**z, "id": "nova", "awarded": "2026-07-01", "authority_ico": "00888888"})
        spust.sber(d, json.loads(json.dumps(st)), s, "2026-12-18", minut=5, vypisy=v, stahni=stahni)
        self.assertEqual(volano, ["2026_06", "2026_07", "2026_08", "2026_09", "2026_10", "2026_11"])
        volano.clear(); v["2026_06"].pop("ver"); spust.sber(d, json.loads(json.dumps(st)), s, "2026-12-18", minut=5, vypisy=v, stahni=stahni); self.assertEqual(volano, ["2026_06"])
    def test_rozpocty_souperu_z_jinych_zakazek(self):
        d = data(); d["competition"] = []; d["ucasti"]["ucasti"]["n"] = {"id": "n", "title": "Škola", "authority": "Obec", "authority_ico": "00222222", "vysledek": "prohra", "winner": "Alfa s.r.o.", "winner_ico": "11111111", "awarded": "2026-12-01", "bidders": [{"nazev": "Alfa s.r.o.", "ico": "11111111"}, {"nazev": "Beta", "ico": "22222222"}]}
        z = lambda i, w, c: dict(id=i, u=f"https://smlouvy.gov.cz/smlouva/{i}", kdy="2026-12-02", a="00333333", w=w, an="Město Y", wn="Alfa", p="Zateplení domu", d="2026-12-01", c=c, cd=None, nav="", pr=[["Rozpočet.pdf", f"https://smlouvy.gov.cz/smlouva/soubor/{i}/R.pdf"]])
        ptal = []
        def stahni(m, dv, firmy): ptal.append(firmy); return [z("5", "11111111", 5e6), z("6", "22222222", 2e5)]
        radky = "\n".join(f"{n} K 61999500{n % 10} Začištění omítek m 2,000 {n}0,00 {2 * n}0,00" for n in range(1, 21)); pol, v = {}, {}
        with unittest.mock.patch.object(spust.zdroje, "strany", lambda b: [radky]):
            s = FalesnaSit({"soubor/": b"%PDF"}); st, _ = spust.sber(d, {}, s, "2026-12-17", minut=5, vypisy=v, stahni=stahni, polozky=pol)
        self.assertEqual(ptal[0], {"11111111", "22222222"}); self.assertFalse(any("soubor/6/" in u for u in s.volano))
        r = spust.rozpocty(d, st, v, pol)
        self.assertEqual([(x["w"], x["t"], x["a"], x["c"], x["n"]) for x in r["r"]], [("11111111", "Zateplení domu", "Město Y", 5e6, 20)]); self.assertEqual(r["f"]["11111111"], "Alfa s.r.o.")
        p = next(p for p in r["p"] if p[0] == "619995001"); self.assertEqual(p[:3], ["619995001", "Začištění omítek", "m"]); self.assertEqual(p[3], [0, 2, 10, 0, 2, 110])
    def test_rozpocet_naseho_rizeni_je_oznaceny(self):
        d = data(); d["ucasti"]["ucasti"]["n"] = {**d["competition"][0], "vysledek": "prohra"}
        st = {"zakazky": {"profil:x:VZ-1": {"pr": [{"n": "R.pdf", "u": "https://a/r.pdf"}]}}, "soubory": {"https://a/r.pdf": {"r": 2, "p": 1, "s": [3, 4]}}}
        r = spust.rozpocty(d, st, {}, {"https://a/r.pdf": [["1", "x", "m", 1, 5.5]]})["r"]
        self.assertEqual([(x["k"], x["nase"], x["s"]) for x in r], [("profil:x:VZ-1", 1, [3, 4])])
    def test_rozpocet_sdruzeni_je_oznaceny(self):
        d = data(winner_ico="11111111;22222222")
        st = {"zakazky": {"profil:x:VZ-1": {"pr": [{"n": "R.pdf", "u": "https://a/r.pdf"}]}}, "soubory": {"https://a/r.pdf": {"r": 2, "p": 1}}}
        self.assertEqual(spust.rozpocty(d, st, {}, {"https://a/r.pdf": [["1", "x", "m", 1, 5.5]]})["r"][0].get("sdr"), 2)
    def test_mala_kopie_dat(self):
        z = lambda i, **k: {"id": i, "expired": True, "published": "2026-01-01", "title": "x", "state": "zbytecne", **k}
        k = spust.mala_kopie({"tenders": [z("stara"), z("nedavna", published="2026-11-01"), z("ziva", expired=False), z("lhuta", deadline="2026-12-01")], "meta": {}}, "2026-12-17")
        self.assertEqual([t["id"] for t in k["tenders"]], ["nedavna", "ziva", "lhuta"]); self.assertNotIn("state", k["tenders"][0])
    def test_stejnojmenna_obec_v_konkurenci(self):
        d = data(); z = d["competition"][0]
        d["competition"] = [{**z, "id": "dobrany", "authority": "Město Dobřany", "authority_ico": "00256552"}, {**z, "id": "trutnov", "authority": "Město Trutnov", "authority_ico": "00278360"}]
        (s, r), sit = self.sber({"00256552": '{"sidlo":{"nazevObce":"Dobřany","nazevKraje":"Plzeňský kraj"}}'.encode()}, d)
        self.assertEqual(r["mimo"], ["dobrany"]); self.assertFalse(any("00278360" in u and "ares" in u for u in sit.volano))
    def test_rozpocet_podle_nazvu_zustane_i_kdyz_se_nenajdou_polozky(self):
        b = spust.Beh(data(), {"soubory": {"u1": {"r": 0}, "u2": {"r": 0}, "u3": {"r": 2, "s": [3, 9], "p": 40}}}, FalesnaSit({}), "2026-12-17", 1, None)
        p = b.prilohy({"pr": [{"n": "Rozpočet.pdf", "u": "u1"}, {"n": "Smlouva.pdf", "u": "u2"}, {"n": "SOD.pdf", "u": "u3"}]})
        self.assertEqual([x["r"] for x in p], [1, 0, 2])
    def test_odkaz_po_polozkach_jen_kdyz_jsou_polozky_vytezene(self):
        st = {"soubory": {"u3": {"r": 2, "s": [3, 9], "p": 40}, "u4": {"r": 2, "p": 30}}}
        b = spust.Beh(data(), st, FalesnaSit({}), "2026-12-17", 1, None, polozky={"u4": [["1", "x", "m", 1, 2]]})
        p = b.prilohy({"pr": [{"n": "SOD.pdf", "u": "u3"}, {"n": "Rozpočet.pdf", "u": "u4"}]})
        self.assertEqual([x.get("pol") for x in p], [None, 1])
    def test_zapis_je_citelny_pro_web_a_atomicky(self):
        with tempfile.TemporaryDirectory() as t:
            spust.zapis_js(Path(t) / "a.js", "DOPLNKY", {"x": "</script> "})
            s = (Path(t) / "a.js").read_text(encoding="utf-8")
            self.assertTrue(s.startswith("(globalThis.DT ??= {}).DOPLNKY = ")); self.assertNotIn("</script>", s); self.assertEqual(list(Path(t).iterdir()), [Path(t) / "a.js"])
if __name__ == "__main__": unittest.main()
