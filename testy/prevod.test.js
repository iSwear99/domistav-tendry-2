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
  eq([t1.value, t1.hs, t1.km, t1.misto, t1.proh], [12e6, true, 43, "Trutnov", "2026-12-19"]);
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
