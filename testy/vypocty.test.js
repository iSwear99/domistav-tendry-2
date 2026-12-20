const { test } = require("node:test"), { deepEqual: eq, ok } = require("node:assert/strict");
for (const f of ["format", "prevod", "stav", "vypocty"]) require(`../js/${f}.js`);
const DT = globalThis.DT, D = "2026-12-17", ids = (a) => a.map((x) => x.id);
const t = (id, x = {}) => ({ id, title: "Zakázka " + id, authority: "Obec", aico: "9", kind: "VZ", value: null, odhad: x.value ?? null, km: 10, far: false, misto: "", published: "2026-12-01", deadline: "2026-12-30", ai: "", zmeny: [], lhp: "", expired: false, ...x });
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
  eq(f({ hodnota: "0-20" }), ["a"]); eq(f({ hodnota: "zna" }), ["a"]); eq(f({ hodnota: "100-" }), []);
  eq(ids(DT.filtrZ([t("odhad", { value: null, odhad: 5e6 })], { hodnota: "0-20" }, D)), ["odhad"]); eq(DT.filtrZ([t("odhad", { odhad: 5e6 })], { hodnota: "zna" }, D), []); eq(f({ q: "horice obec" }), ["a"]);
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
const U = [...prohry(5), u("v", { res: "vyhra", datum: "2025-02-01", wcena: 3e6, b: [{ i: "1", n: "Alfa" }] }), u("c")];
const zhruba = (x) => x == null ? x : Math.round(x * 10) / 10;
test("naše výsledky: číslo v pruhu = počet řádků v seznamu, na který vede", () => {
  const V = DT.vysledky({ U, K, dnes: D });
  eq(V.roky, [{ rok: "2025", v: 1, n: 1 }, { rok: "2026", v: 0, n: 5 }]);
  for (const x of V.roky) eq(x.n, DT.filtrU(U, { rok: x.rok }).filter((y) => y.res !== "ceka").length);
  eq([zhruba(V.odstup), V.zOdstupu, V.proher], [12, 5, 5]); eq(DT.vysledky({ U: prohry(4), K, dnes: D }).odstup, null);
  eq([Math.round(V.pomer), V.zPomeru], [83, 1]);
});
test("cena proti odhadu: zjevně nesmyslný odhad se nepočítá", () => {
  eq(zhruba(DT.odOdhadu(k("a", { price: 9e6, value: 1e7 }))), -10); eq(DT.odOdhadu(k("a", { price: 9e6, value: 1 })), null); eq(DT.odOdhadu(k("a", { price: 4e6, value: 1e7 })), null);
  eq(DT.odOdhadu(k("a", { price: 9e6, value: 1e7, est: true })), null); eq(DT.odOdhadu(k("a")), null);
});
test("cena proti druhé nabídce", () => {
  const b = (i, c, x = {}) => ({ i, n: "F" + i, c, ...x }), z = (b, x = {}) => zhruba(DT.odDruhe(k("a", { b, ...x })));
  eq(z([b("1", 9e6), b("2", 1e7), b("3", 1.2e7)]), -10); eq(z([b("1", 1.1e7), b("2", 1e7)]), 10); eq(z([b("1", 9e6), b("2", 5e6, { v: true }), b("3", 1e7)]), -10);
  eq(z([b("1", 9e6)]), null); eq(z([b("1", null), b("2", 2e7)]), null); eq(z([b("1", null), b("2", 2e7), b("3", 3e7)]), -50);
});
test("vítězové v okolí: výhry, objem, průměr proti odhadu a poslední zakázky", () => {
  const V = DT.vitezove([k("a", { price: 9e6, value: 1e7, awarded: "2026-01-01" }), k("b", { price: 8e6, value: 1e7, awarded: "2026-06-01" }), k("c", { price: 5e6, awarded: "2026-03-01" }), k("d", { est: true, awarded: "" }), k("e", { win: "Beta", wico: "2" }), k("f", { win: "", wico: "" })]);
  eq(V.length, 2); const [a] = V; eq([a.k, a.n, a.pocet, a.objem, zhruba(a.rozdil), a.zCen], ["1", "Alfa", 4, 22e6, -15, 2]); eq(ids(a.zakazky), ["b", "c", "a", "d"]);
  for (const f of DT.vitezove(DT.filtrK(K, DT.TRH, D))) eq(f.pocet, DT.filtrK(K, DT.TRH, D).filter((c) => DT.klicFirmy(c) === f.k).length);
});
test("filtry konkurence", () => {
  const X = [k("a", { b: [{ i: "5", n: "Gama", c: 1 }], ceny: 2, pr: [{ r: 2 }] }), k("b", { pr: [{ r: 1 }], ceny: 1 }), k("c", { pr: [{ r: 0 }] })];
  eq(ids(DT.filtrK(X, { rozpocet: true }, D)), ["a", "b"]); eq(ids(DT.filtrK(X, { ceny: true }, D)), ["a"]); eq(ids(DT.filtrK(X, { q: "gama" }, D)), ["a"]);
  eq(DT.filtrK(K, {}, D).length, K.length); eq(ids(DT.filtrK(K, { cena: "100-" }, D)), ["m100"]);
});
test("soupeři: průměrný rozdíl proti nám a společná řízení od posledního", () => {
  const n = (c, x = {}) => ({ i: "1", n: "Alfa", c, ...x }), my = { i: DT.MY, n: "my" };
  const X = [u("a", { my: 100, datum: "2026-01-01", b: [my, n(90)] }), u("b", { my: 100, datum: "2026-04-01", b: [my, n(96)], res: "vyhra", wico: DT.MY, win: "my" }), u("c", { my: null, datum: "2026-02-01", b: [n(50)] }), u("d", { my: 100, datum: "2026-03-01", b: [n(10, { v: true })] }), u("e", { my: 100, datum: "", b: [n(null)] })];
  const S = DT.souperi(X); eq(S.length, 1); const [f] = S;
  eq([f.ico, f.n, f.spolu, f.vyhry, f.zCen, zhruba(f.rozdil)], ["1", "Alfa", 5, 0, 2, -7]);
  eq(f.rizeni.map((x) => [x.u.id, zhruba(x.rozdil), x.proc]), [["b", -4, ""], ["d", null, "vyloučena"], ["c", null, "naši cenu neznáme"], ["a", -10, ""], ["e", null, "její cenu neznáme"]]);
});
test("soupeři: výhra s cenou ze smlouvy, vítěz mimo seznam nabídek, firma bez IČO", () => {
  const X = [u("a", { res: "prohra", my: 110, wcena: 100, wico: "1", win: "Alfa", b: [{ i: "1", n: "Alfa", c: null }, { i: "", n: "BETA, a.s.", c: 120 }] }), u("b", { res: "prohra", my: 100, wcena: 80, wico: "3", win: "Gama", b: [] }), u("c", { b: [{ i: "", n: "Delta", c: 5 }, { i: "", n: "Neuvedený účastník", c: 5 }] }), u("d", { res: "vyhra", wico: DT.MY, wcena: 50, b: [{ i: DT.MY, n: "my", c: null }, { i: "4", n: "Eta", c: 60 }] })];
  const m = new Map(DT.souperi(X, [k("x", { win: "Beta a.s.", wico: "2" })]).map((f) => [f.ico || f.n, f]));
  eq([...m.keys()].sort(), ["1", "2", "3", "4", "Delta"]); eq([m.get("1").vyhry, zhruba(m.get("1").rozdil)], [1, -9.1]); eq(zhruba(m.get("2").rozdil), 9.1);
  eq([m.get("3").vyhry, zhruba(m.get("3").rozdil)], [1, -20]); eq(zhruba(m.get("4").rozdil), 20);
});
test("firma z odkazu: bez výher, bez společného řízení i neznámá", () => {
  const K2 = [k("a", { b: [{ i: "5", n: "Jen uchazeč", c: 1 }] }), k("b", { win: "Beta", wico: "2", wicos: ["2", "1"], awarded: "2026-12-01" })], S = DT.souperi([u("x", { b: [{ i: "9", n: "Soupeř" }] })]);
  eq([DT.firma("1", S, K2).n, ids(DT.firma("1", S, K2).zakazky), DT.firma("1", S, K2).s], ["Alfa", ["b", "a"], null]);
  eq([DT.firma("5", S, K2).n, DT.firma("5", S, K2).zakazky], ["Jen uchazeč", []]); eq([DT.firma("9", S, K2).n, DT.firma("9", S, K2).s.spolu], ["Soupeř", 1]); eq(DT.firma("77", S, K2).n, "IČO 77");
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
test("zrušené řízení se nepočítá do úspěšnosti", () => {
  const V = DT.vysledky({ U: [u("a", { res: "vyhra", datum: "2026-02-01" }), u("b", { res: "zruseno", datum: "2026-03-01" }), u("c", { res: "ceka", datum: "2026-04-01" })], K: [], dnes: "2026-12-19" });
  eq(V.roky, [{ rok: "2026", v: 1, n: 1 }]);
});
test("rozdíl k druhé nabídce jen uvnitř jedné části a jen věrohodný", () => {
  const x = (price, ...b) => DT.odDruhe(k("z", { price, wico: "1", wicos: ["1"], b: b.map(([i, c]) => ({ i, n: "F" + i, c })) }));
  eq(zhruba(x(90, ["1", 90], ["2", 100])), -10); eq(x(100, ["1", 80], ["1", 20], ["2", 90]), null); eq(x(100, ["1", 40], ["2", 90]), null); eq(x(100, ["1", 100], ["2", 1]), null);
});
test("vítěz bez IČO a naše vyloučená nabídka", () => {
  const [f] = DT.souperi([u("a", { res: "prohra", my: 110, win: "Alfa", wcena: 100, b: [{ i: "", n: "Alfa", c: 100 }] })]); eq([f.vyhry, f.rizeni[0].w, f.spolu], [1, true, 1]);
  const [g] = DT.souperi([u("a", { res: "prohra", my: 110, b: [{ i: DT.MY, n: "my", c: 110, v: true }, { i: "2", n: "Beta", c: 100 }] })]); eq([g.zCen, g.rizeni[0].proc], [0, "naše nabídka byla vyřazena"]);
});
