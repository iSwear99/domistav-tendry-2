const { test } = require("node:test"), { deepEqual: eq } = require("node:assert/strict");
require("../js/format.js"); require("../js/prevod.js"); const DT = globalThis.DT;
const { vzorek, doplnky } = require("./vzorek.js");
test("převod bez doplňků", () => {
  const d = DT.preved(vzorek());
  eq(d.T.length, 4); eq(d.K[0].win, "A s.r.o."); eq(d.K[0].wico, "11111111"); eq(d.K[0].winv, "A s.r.o.; B a.s.");
  eq(d.K[1].reg, "https://smlouvy.gov.cz/smlouva/1"); eq(d.K[1].low, true); eq(d.K[1].pr[0].r, 1);
  eq(d.K[0].url, ""); eq(d.T[1].url, ""); eq(d.T[0].zmeny[0].date, "2026-12-16"); eq(d.T[0].km, 40);
  eq(d.U[1].wcena, 100); eq(d.U[1].b[0].i, "26007177"); eq(d.meta.updated.slice(0, 10), "2026-12-17");
});
test("naše firma jen podle čísel", () => {
  const b = (x) => DT.preved({ tenders: [], competition: [], ucasti: { ucasti: { a: { id: "a", bidders: [x] } } } }).U[0].b[0].i;
  eq(b({ nazev: "Domistav HK s.r.o.", nid: "d2a936f7-5dc2-4f70-99bf-fbac8905afb6" }), "26007177"); eq(b({ nazev: "DOMISTAV CZ", ico: "99999999" }), "99999999");
});
test("holé záznamy nespadnou", () => {
  const h = DT.preved({ tenders: [{ id: "x" }], competition: [{ id: "y" }], ucasti: { ucasti: { z: { id: "z" } } } });
  eq(h.T[0].title, "Název neuveden"); eq(h.T[0].deadline, null); eq(h.T[0].zmeny, []); eq(h.K[0].b, []); eq(h.K[0].awarded, ""); eq(h.U[0].res, "ceka");
});
test("doplněné údaje zakázky", () => {
  const [t1, , , t4] = DT.preved(vzorek(), doplnky()).T;
  eq([t1.value, t1.hz, t1.km, t1.misto, t1.proh], [12e6, "stranka", 43, "Trutnov", "2026-12-19"]);
  eq([t1.deadline, t1.lhp], ["2026-12-23T10:00", "2026-12-21T10:00:00"]); eq([t4.km, t4.misto], [187, "Dobřany"]);
});
test("smlouva jen podle firmy a data je označená i z doplňků", () => {
  const v = vzorek(), id = v.competition[0].id;
  eq(DT.preved(v, { zakazky: { [id]: { reg: "https://smlouvy.gov.cz/smlouva/3", low: 1 } } }).K[0].low, true);
  eq(DT.preved(v, { zakazky: { [id]: { reg: "https://smlouvy.gov.cz/smlouva/3" } } }).K[0].low, false);
});
test("doplněné ceny nic nepřepíší a nezdvojí účastníky", () => {
  const [k1, k2, k3] = DT.preved(vzorek(), doplnky()).K;
  eq(k1.b.map((b) => [b.i, b.c, b.v]), [["11111111", 1e7, false], ["33333333", 1.2e7, false], ["44444444", 1.3e7, true]]);
  eq([k1.cz, k1.ceny], ["NEN", 3]); eq([k2.reg, k2.low, k2.pr[0].r, k2.pr[0].p], ["https://smlouvy.gov.cz/smlouva/9", false, 2, 310]);
  eq([k3.km, k3.mimo], [null, true]);
  const r = vzorek(); r.competition[0].bidders[1].cena = 999; eq(DT.preved(r, doplnky()).K[0].b[1].c, 999);
});
test("neznámý původní účastník zabrání přidávání dalších", () => {
  const r = vzorek(); r.competition[0].bidders.push({ nazev: "Jiná firma", ico: "55555555" });
  eq(DT.preved(r, doplnky()).K[0].b.map((b) => b.i), ["11111111", "33333333", "55555555"]);
});
test("lhůta z doplňků jen když se živá od čtení stránky nezměnila", () => {
  const d = (o) => { const x = doplnky(); x.aktivni.t1 = { ...x.aktivni.t1, ...o }; return DT.preved(vzorek(), x).T[0]; };
  eq(d({ puv: "2026-12-21" }).deadline, "2026-12-23T10:00");
  eq(d({ puv: "2026-12-18" }).deadline, "2026-12-21T10:00:00");
  eq(d({ puv: "2026-12-21", lhuta: "2026-12-19T10:00" }).deadline, "2026-12-21T10:00:00");
  eq(d({ puv: "" }).deadline, "2026-12-21T10:00:00");
  const r = vzorek(); r.tenders[0].deadline = null; eq(DT.preved(r, doplnky()).T[0].deadline, "2026-12-23T10:00");
});
test("všichni vítězové zakázky", () => eq(DT.preved(vzorek()).K[0].wicos, ["11111111", "22222222"]));
test("dohledané účasti se přidají, ale nezdvojí", () => {
  const d = doplnky(), nova = { id: "profil:1:VZ-9", title: "Křížová", authority: "Domov", authority_ico: "00579033", vysledek: "vyhra", deadline: "2026-03-02", price_contracted: 4e6, winner: "DOMISTAV HK s.r.o.", winner_ico: "26007177", bidders: [] };
  d.ucasti = [nova]; eq(DT.preved(vzorek(), d).U.map((u) => [u.id, u.res]).at(-1), ["profil:1:VZ-9", "vyhra"]);
  const r = vzorek(); r.ucasti.ucasti.z = { ...nova, id: "rvz:9" }; eq(DT.preved(r, d).U.filter((u) => u.title === "Křížová").length, 1);
  r.ucasti.ucasti.z.deadline = "2025-03-02"; eq(DT.preved(r, d).U.filter((u) => u.title === "Křížová").length, 2);
});
test("zrušené řízení není čekání ani prohra", () => {
  const d = doplnky(); d.zakazky.u3 = { res: "zruseno" }; const { U } = DT.preved(vzorek(), d);
  eq(U.find((u) => u.id === "u3").res, "zruseno");
});
test("nabídky: dvojí zápis s daní a bez daně, ceny s DPH, doplněné IČO podle jména", () => {
  const r = vzorek(), k = r.competition[0]; k.winner = "A s.r.o."; k.winner_ico = "11111111"; k.price_contracted = 1e7;
  k.bidders = [{ nazev: "A s.r.o.", ico: "11111111", cena: 1.21e7, vybran: true }, { nazev: "C s.r.o.", ico: "33333333", cena: 1.331e7 }, { nazev: "C s.r.o.", ico: "", cena: 1.1e7 }, { nazev: "A s.r.o.", ico: "", cena: 1e7, vybran: true }];
  eq(DT.preved(r, null).K[0].b.map((b) => [b.i, b.c]), [["11111111", 1e7], ["33333333", 1.1e7]]);
  k.bidders = k.bidders.slice(0, 2); eq(DT.preved(r, null).K[0].b.map((b) => b.c), [1e7, 1.1e7]);
  k.bidders = [{ nazev: "A s.r.o.", ico: "11111111", cena: 1e7, vybran: true }, { nazev: "A s.r.o.", ico: "11111111", cena: 4e6, vybran: true }]; eq(DT.preved(r, null).K[0].b.length, 2);
  r.competition[2].winner = "C s.r.o."; r.competition[2].winner_ico = ""; k.bidders.push({ nazev: "C s.r.o.", ico: "33333333", cena: 1 }); const c = DT.preved(r, null).K[2]; eq([c.wico, c.wicos], ["33333333", ["33333333"]]);
});

test("hodnota z dalších zdrojů a její původ", () => {
  const d = (o, t = {}) => { const v = vzorek(), x = doplnky(); Object.assign(v.tenders[0], t); x.aktivni.t1 = { misto: "Trutnov", km: 43, ...o }; return DT.preved(v, x).T[0]; };
  const a = d({ h: { v: 5e6, z: "ted", u: "https://ted.europa.eu/x" } }); eq([a.value, a.hz, a.hu, a.odhad], [5e6, "ted", "https://ted.europa.eu/x", 5e6]);
  eq([d({ h: { v: 5e6, z: "ted" } }, { value: 7e6 }).value, d({ h: { v: 5e6, z: "ted" } }, { value: 7e6 }).hz], [7e6, ""]);
  const m = d({ h: { max: 78e6, z: "dokumentace" }, hn: 1 }); eq([m.value, m.hmax, m.odhad, m.hn], [null, 78e6, 78e6, false]);
  const j = d({ h: { min: 12e6, z: "jistota" } }); eq([j.value, j.hmin, j.odhad], [null, 12e6, 12e6]);
  eq([d({ hn: 1 }).hn, d({}).hn, d({}).odhad], [true, false, null]);
  eq([d({}, { kind: "VZMR" }).hlim, d({}, { kind: "VZMR", cpv: ["71000000-8"] }).hlim, d({}, { kind: "VZMR" }).value], [9e6, 3e6, null]);
});
