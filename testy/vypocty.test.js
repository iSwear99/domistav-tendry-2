const { test } = require("node:test"), { deepEqual: eq, ok } = require("node:assert/strict");
for (const f of ["format", "prevod", "stav", "vypocty"]) require(`../js/${f}.js`);
const DT = globalThis.DT, D = "2026-12-17", ids = (a) => a.map((x) => x.id);
const t = (id, x = {}) => ({ id, title: "Zakázka " + id, authority: "Obec", aico: "9", kind: "VZ", value: null, km: 10, far: false, misto: "", published: "2026-12-01", deadline: "2026-12-30", ai: "", zmeny: [], lhp: "", expired: false, ...x });
const k = (id, x = {}) => ({ id, title: "Stavba " + id, authority: "Obec", aico: "8", win: "Alfa", wico: "1", winv: "Alfa", value: null, price: 1e7, km: 10, awarded: "2026-11-05", est: false, b: [], pr: [], ceny: 0, slouceno: [], ...x });
const u = (id, x = {}) => ({ id, title: "Řízení " + id, authority: "Obec", aico: "7", win: "", wico: "", value: null, published: "", deadline: null, slouceno: [], b: [], pr: [], res: "ceka", my: null, wcena: null, datum: "2026-05-01", doc: "", rucne: false, ...x });
const r = (stav, x = {}) => ({ stav, ts: Date.parse("2026-12-10"), cena: null, otisk: DT.otisk(x.t ?? {}), ...x });

test("záložky a neaktivní zakázky", () => {
  const T = [t("a"), t("b", { deadline: "2027-01-05" }), t("prosla", { deadline: "2026-12-10" }), t("proslaZ", { deadline: "2026-12-10", expired: true }), t("ai", { ai: "ne" }), t("vysl")];
  const S = DT.urciStavy(T, { b: r("zvazuji"), proslaZ: r("zvazuji"), vysl: r("podano") }); S.get("vysl").hotovo = true;
  eq(ids(DT.zalozka(T, S, "nove", D)), ["a"]); eq(ids(DT.zalozka(T, S, "zvazuji", D)), ["b", "proslaZ"]); eq(ids(DT.zalozka(T, S, "otevrene", D)), ["a", "b"]);
  eq(ids(DT.zalozka(T, S, "podano", D)), []); eq(ids(DT.zalozka(T, S, "ai", D)), ["ai"]);
  eq(DT.oznaceni({ expired: true, deadline: "2026-12-10" }, D), "po lhůtě"); eq(DT.oznaceni({ expired: true, deadline: null }, D), "zdroj ji vede jako neaktivní"); eq(DT.oznaceni({ expired: false, deadline: D }, D), "");
});
test("filtry zakázek", () => {
  const T = [t("a", { deadline: "2026-12-20", value: 12e6, misto: "Hořice" }), t("b", { deadline: null, km: null }), t("far", { km: null, far: true }), t("c", { km: 60 })], f = (x) => ids(DT.filtrZ(T, { km: "50", ...x }, D));
  eq(f({}), ["a", "b"]); eq(f({ km: "" }), ["a", "b", "far", "c"]); eq(f({ lhuta: "7" }), ["a"]); eq(f({ lhuta: "bez" }), ["b"]); eq(f({ lhuta: "8-14" }), []); eq(f({ lhuta: "0-3" }), ["a"]); eq(f({ lhuta: "1-" }), ["a"]); eq(f({ q: "horice" }), ["a"]);
  eq(f({ hodnota: "0-20" }), ["a"]); eq(f({ hodnota: "zna" }), ["a"]); eq(f({ hodnota: "100-" }), []); eq(f({ q: "horice obec" }), ["a"]);
});
test("odstup", () => { ok(Math.abs(DT.odstup({ res: "prohra", my: 110, wcena: 100 }) - 10) < 1e-9); eq(DT.odstup({ res: "vyhra", my: 100, wcena: 100 }), null); eq(DT.odstup({ res: "prohra", my: null, wcena: 100 }), null); });
test("ručně podané nabídky se spojí s veřejným výsledkem", () => {
  const T = [t("t1"), t("t2"), t("t3"), t("t4"), t("t5")];
  const R = { t1: r("podano", { cena: 5e6, otisk: DT.otisk(T[0]) }), t2: r("podano", { cena: 6e6, otisk: DT.otisk(T[1]) }), t3: r("podano", { cena: 7e6, otisk: DT.otisk(T[2]) }), t4: r("zvazuji", { otisk: DT.otisk(T[3]) }), t5: r("podano", { otisk: DT.otisk(T[4]) }) };
  const K = [k("t1", { price: 4e6 }), k("jineid", { aico: "9", title: "Zakázka t5", awarded: "2026-12-15", wico: DT.MY })];
  const { U, hotove } = DT.spojUcasti([u("x2", { slouceno: ["t2"], res: "vyhra", my: 4.8e6 }), u("jina")], K, T, R), m = new Map(U.map((x) => [x.id, x]));
  eq(U.length, 5); eq([m.get("x2").my, m.get("x2").rucne], [4.8e6, true]); eq([m.get("t1").res, m.get("t1").my, m.get("t1").wcena, m.get("t1").rucne], ["prohra", 5e6, 4e6, true]);
  eq([m.get("t3").res, m.get("t3").my], ["ceka", 7e6]); eq(m.get("jineid").res, "vyhra"); eq([...hotove].sort(), ["t1", "t2", "t5"]);
});
test("stejný název zadaný před podáním nabídky není výsledek", () => {
  const T = [t("t1", { title: "Oprava cest" })], { U } = DT.spojUcasti([], [k("stara", { aico: "9", title: "Oprava cest", awarded: "2026-03-01" })], T, { t1: r("podano", { otisk: DT.otisk(T[0]) }) });
  eq(U[0].res, "ceka");
});
const T = [t("a", { deadline: "2026-12-20", ai: "ano", zmeny: [{ date: "2026-12-16", label: "Lhůta", old: "a", new: "b" }] }), t("b", { deadline: null }), t("z", { deadline: "2026-12-24" }), t("far", { deadline: "2026-12-19", km: null, far: true }), t("ne", { ai: "ne", deadline: "2026-12-18" })];
const K = [k("m5", { price: 5e6, value: 6e6 }), k("m100", { price: 1e8, wico: "2", win: "Beta", awarded: "2026-01-15" }), k("odhad", { est: true }), k("bezpolohy", { km: null }), k("maly", { price: 4.9e6 }), k("dalek", { km: 51 }), k("stary", { awarded: "2025-12-16" }), k("prosinec", { awarded: "2026-12-02", price: 2e7 })];
const prohry = (n) => Array.from({ length: n }, (_, i) => u("p" + i, { res: "prohra", my: 110 + i, wcena: 100, wico: "1", win: "Alfa", datum: "2026-04-01", b: [{ i: DT.MY, n: "my" }, { i: "1", n: "Alfa" }] }));
const S = DT.urciStavy(T, { z: r("zvazuji") }), U = [...prohry(5), u("v", { res: "vyhra", datum: "2025-02-01", wcena: 3e6, b: [{ i: "1", n: "Alfa" }] }), u("c")], P = DT.prehled({ T, K, U, stavy: S, dnes: D });
test("číslo na přehledu = počet řádků v seznamu, na který vede", () => {
  const otevrene = DT.zalozka(T, S, "otevrene", D);
  eq(ids(P.do7), ["a", "z"]); eq(P.do7.length, DT.filtrZ(otevrene, { km: "50", lhuta: "7" }, D).length); eq(P.bezLhuty, DT.filtrZ(otevrene, { km: "50", lhuta: "bez" }, D).length); eq(P.aktivni.length, DT.filtrZ(otevrene, { km: "50" }, D).length);
  eq(ids(P.trh).sort(), ["m100", "m5", "prosinec"]);
  for (const f of P.firmy) eq(f.pocet, DT.filtrK(K, { ...DT.TRH, firma: f.k }, D).length);
  for (const l of P.lhuty) eq(l.n, DT.filtrZ(otevrene, { km: "50", lhuta: l.k }, D).length);
  eq(P.lhuty.reduce((x, l) => x + l.n, 0), P.aktivni.length);
  for (const x of P.roky) eq(x.n, DT.filtrU(U, { rok: x.rok }).filter((y) => y.res !== "ceka").length);
});
test("přehled: lhůty, firmy, odstup, soupeři, změny", () => {
  eq(P.lhuty.map((l) => l.n), [2, 0, 0, 0, 1]); eq(P.firmy[0].k, "2"); eq(P.roky, [{ rok: "2025", v: 1, n: 1 }, { rok: "2026", v: 0, n: 5 }]);
  eq(P.medianOdstup.toFixed(1), "12.0"); eq(DT.prehled({ T, K, U: prohry(4), stavy: S, dnes: D }).medianOdstup, null);
  eq(P.souperi[0], { ico: "1", n: "Alfa", spolu: 6, vyhry: 5, rozdil: null, zCen: 0 }); eq(P.zmeny.length, 1); eq(Math.round(P.pomer), 83);
});
test("filtry konkurence", () => {
  const X = [k("a", { b: [{ i: "5", n: "Gama", c: 1 }], ceny: 2, pr: [{ r: 2 }] }), k("b", { pr: [{ r: 1 }], ceny: 1 }), k("c", { pr: [{ r: 0 }] })];
  eq(ids(DT.filtrK(X, { rozpocet: true }, D)), ["a", "b"]); eq(ids(DT.filtrK(X, { ceny: true }, D)), ["a"]); eq(ids(DT.filtrK(X, { q: "gama" }, D)), ["a"]);
  eq(DT.filtrK(K, {}, D).length, K.length); eq(ids(DT.filtrK(K, { cena: "100-" }, D)), ["m100"]);
});
test("soupeři: o kolik jsou typicky levnější nebo dražší než my, bez vyloučených", () => {
  const n = (c, x = {}) => ({ i: "1", n: "Alfa", c, ...x }), X = [u("a", { my: 100, b: [n(90)] }), u("b", { my: 100, b: [n(96)] }), u("c", { my: null, b: [n(50)] }), u("d", { my: 100, b: [n(10, { v: true })] })];
  const [f] = DT.souperi(X); eq([f.spolu, f.zCen, Math.round(f.rozdil)], [4, 2, -7]);
});
test("účasti: jen s rozpočtem vítěze", () => eq(ids(DT.filtrU([u("a", { pr: [{ r: 2 }] }), u("b", { pr: [{ r: 1 }] }), u("c")], { rozpocet: true })), ["a", "b"]));
test("neznámý vítěz je čekání, naše výhra i mezi více vítězi", () => {
  const T = [t("t1"), t("t2")], R = { t1: r("podano", { otisk: DT.otisk(T[0]) }), t2: r("podano", { otisk: DT.otisk(T[1]) }) };
  const { U } = DT.spojUcasti([], [k("t1", { win: "", wico: "", wicos: [] }), k("t2", { wico: "1", wicos: ["1", DT.MY] })], T, R), m = new Map(U.map((x) => [x.id, x]));
  eq([m.get("t1").res, m.get("t2").res], ["ceka", "vyhra"]);
});
test("staré podání přečíslované zakázky nepřežije novější rozhodnutí", () => {
  const T = [t("nove", { published: "2026-12-01" })], stary = { ...DT.otisk(T[0]) };
  const R = { stare: r("podano", { ts: 1, otisk: stary }), nove: r("skryte", { ts: 2, otisk: DT.otisk(T[0]) }) };
  eq(DT.spojUcasti([], [], T, R).U.length, 0);
});
test("cena zapsaná slovy", () => { eq(DT.ctiCenu("12,5 mil"), 12.5e6); eq(DT.ctiCenu("12 500 000"), 12.5e6); eq(DT.ctiCenu("1.250.000,50"), 1250000.5); eq(DT.ctiCenu("abc"), null); });
