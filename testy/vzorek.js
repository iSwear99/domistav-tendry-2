// Malá ručně psaná data ve tvaru původní aplikace. Každé volání vrací nový objekt.
const NEN = "d2a936f7-5dc2-4f70-99bf-fbac8905afb6";
exports.vzorek = () => ({
  tenders: [
    { id: "t1", title: "Oprava školy", authority: "Město Trutnov", authority_ico: "00278360", kind: "VZ", cpv: ["45"], value: null, dist_km: 40, published: "2026-12-10", deadline: "2026-12-21T10:00:00", url: "https://zakazky.trutnov.cz/profile_display_2.html/contract_display_1881.html", expired: false },
    { id: "t2", title: "Nákup lamp", authority: "Obec Raná", authority_ico: "1", kind: "VZMR", value: 3e6, dist_km: 30, published: "2026-12-01", deadline: "2027-01-08", url: "javascript:alert(1)", expired: false },
    { id: "t3", title: "Stará zakázka", authority: "Obec Raná", authority_ico: "1", kind: "VZ", value: 8e6, dist_km: 30, published: "2026-10-01", deadline: "2026-11-01", expired: true },
    { id: "t4", title: "Bez lhůty", authority: "Město Dobřany", authority_ico: "00256552", kind: "VZ", value: 9e6, dist_km: 39, published: "2026-12-15", deadline: null, expired: false },
  ],
  competition: [
    { id: "k1", title: "Most", authority: "Kraj", authority_ico: "70889546", winner: "A s.r.o.; B a.s.", winner_ico: "11111111;22222222", awarded: "2026-11-03", price_contracted: 1e7, value: 1.1e7, dist_km: 10, url: "https://nen.nipez.cz/",
      bidders: [{ nazev: "A s.r.o.", ico: "11111111", cena: null, vybran: true }, { nazev: "C s.r.o.", ico: "33333333", cena: null }] },
    { id: "k2", title: "Škola", authority: "Kraj", authority_ico: "70889546", winner: "B a.s.", winner_ico: "22222222", awarded: "2026-10-03", price_contracted: 2e7, dist_km: 20, slouceno: ["k2stare"], url: "https://zakazky.cenakhk.cz/contract_display_13352.html" },
    { id: "k3", title: "Odhad", authority: "Kraj", authority_ico: "70889546", winner: "B a.s.", winner_ico: "22222222", awarded: "2026-10-04", price_contracted: 3e7, estimated: true, dist_km: 20 },
  ],
  ucasti: { ucasti: {
    u1: { id: "u1", title: "Hala", authority: "Kraj", authority_ico: "70889546", vysledek: "vyhra", my: { cena: 1e7 }, winner: "DOMISTAV HK s.r.o.", winner_ico: "26007177", winner_cena: 1e7, awarded: "2026-05-01" },
    u2: { id: "u2", title: "Dílny", authority: "Kraj", authority_ico: "70889546", vysledek: "prohra", my: { cena: 110 }, winner: "A s.r.o.", winner_ico: "11111111", winner_cena: 100, awarded: "2026-06-01", bidders: [{ nazev: "Domistav HK s.r.o.", nid: NEN, cena: 110 }, { nazev: "A s.r.o.", ico: "11111111", cena: 100 }] },
    u3: { id: "u3", title: "Kuchyň", authority: "Kraj", authority_ico: "70889546", vysledek: "ceka", deadline: "2026-12-01" },
  } },
  smlouvy: { links: { k2stare: { url: "https://smlouvy.gov.cz/smlouva/1", confidence: "low" } }, prilohy: { "https://smlouvy.gov.cz/smlouva/1": [{ nazev: "Rozpočet.pdf", url: "https://smlouvy.gov.cz/smlouva/soubor/1/a.pdf", rozpocet: true }] } },
  ai_filter: { verdikty: { t1: { verdikt: "ano", duvod: "Stavba" }, t2: { verdikt: "ne", duvod: "Dodávka" } } },
  changes: { t1: [{ date: "2026-12-11", label: "Lhůta", old: "2026-12-18", new: "2026-12-21" }, { date: "2026-12-16", label: "Název", old: "x", new: "y" }] },
  dokumenty: { zd: { t1: { doc_url: "https://a.cz/zd.pdf" } } },
  meta: { updated: "2026-12-17T08:02:00+01:00", errors: [] },
});
exports.doplnky = () => ({
  meta: { kdy: "2026-12-17" },
  aktivni: { t1: { value: 12e6, lhuta: "2026-12-23T10:00", puv: "2026-12-21", misto: "Trutnov", misto_zdroj: "zadavatel", km: 43, prohlidka: "2026-12-19" }, t4: { misto: "Dobřany", misto_zdroj: "zadavatel", km: 187, km_spor: "Dobřany" } },
  mimo: ["k3"],
  zakazky: {
    k1: { cz: "NEN", cu: "https://nen.nipez.cz/x/vysledek", ceny: [{ n: "A, s.r.o.", i: "", c: 1e7, w: true }, { n: "C s.r.o.", i: "33333333", c: 1.2e7 }, { n: "D a.s.", i: "44444444", c: 1.3e7, v: true, d: "nesplnil" }] },
    k2: { reg: "https://smlouvy.gov.cz/smlouva/9", pr: [{ n: "Smlouva.pdf", u: "https://smlouvy.gov.cz/smlouva/soubor/9/s.pdf", r: 2, s: [12, 40], p: 310 }] },
  },
});
