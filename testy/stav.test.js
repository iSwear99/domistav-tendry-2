const { test } = require("node:test"), { deepEqual: eq, throws, rejects } = require("node:assert/strict");
require("../js/format.js"); require("../js/stav.js"); const DT = globalThis.DT;
const r = (stav, ts, x = {}) => ({ stav, ts, cena: null, otisk: { title: "", authority: "", aico: "", published: "", deadline: null, url: "" }, ...x });
const sklad = (d = {}) => ({ getItem: (k) => d[k] ?? null, setItem: (k, v) => { d[k] = String(v); }, removeItem: (k) => { delete d[k]; }, d });
test("přednost rozhodnutí před AI", () => {
  const po = (t, s) => DT.urciStavy([{ id: "a", aico: "", title: "", published: "", deadline: null, ...t }], s ? { a: r(s, 1) } : {}).get("a").stav;
  eq(po({ ai: "ne" }), "ai"); eq(po({ ai: "ne" }, "zvazuji"), "zvazuji"); eq(po({ ai: "ne" }, "nove"), "nove"); eq(po({ ai: "ano" }), "nove");
});
test("přečíslovaná a znovu vypsaná zakázka", () => {
  const a = { aico: "70889546", title: "Modernizace X", published: "2026-11-11", deadline: "2026-12-15" }, b = { ...a, title: "Modernizace  X", published: "2026-11-10", deadline: "2027-01-12" };
  const c = { aico: "00256552", title: "Knihovna", published: "2026-08-04", deadline: "2026-09-03" }, d = { ...c, published: "2026-11-05", deadline: "2026-12-22" };
  eq(DT.stejnaZakazka(a, b), true); eq(DT.stejnaZakazka(c, d), false); eq(DT.stejnaZakazka({ aico: "", title: "A", published: "2026-01-01" }, { aico: "", title: "A", published: "2026-01-01" }), false);
  const s = DT.urciStavy([{ id: "noveid", ...b }, { id: "novy", ...d }], { stare: r("zvazuji", 5, { otisk: a }), drivejsi: r("skryte", 5, { otisk: c }) });
  eq([s.get("noveid").stav, s.get("noveid").puvodniId], ["zvazuji", "stare"]); eq([s.get("novy").stav, s.get("novy").drive.stav], ["nove", "skryte"]);
});
test("slučování podle času", () => eq(DT.slouci({ a: r("nove", 20) }, { a: r("zvazuji", 10), b: r("skryte", 5) }), { vysledek: { a: r("nove", 20), b: r("skryte", 5) }, pridano: 1, zmeneno: 0 }));
test("záloha", () => {
  for (const t of ["", "{", "[]", "null", '{"a":1}', '{"aplikace":"jina"}', '{"aplikace":"domistav-tendry","verze":1,"rozhodnuti":{"a":{"stav":"<b>","ts":1}}}', '{"aplikace":"domistav-tendry","verze":1,"rozhodnuti":{"a":{"stav":"nove","ts":"x"}}}']) throws(() => DT.ctiZalohu(t), /záloh/i, t);
  const R = { a: r("podano", 3, { cena: 5e6 }) }; eq(DT.ctiZalohu(DT.zalohaText(R)), R);
});
test("dvě karty nad stejným úložištěm a plný prohlížeč", () => {
  const s = sklad(), k1 = DT.uloziste(s), k2 = DT.uloziste(s);
  eq(k1.zapis("a", r("zvazuji", 1)), true); eq(k2.zapis("b", r("skryte", 2)), true); eq(Object.keys(k1.nacti()).sort(), ["a", "b"]); eq(Object.keys(s.d), ["dt2.rozhodnuti"]);
  eq(DT.uloziste({ getItem: () => null, setItem() { throw new Error("plno"); } }).zapis("a", r("nove", 1)), false);
  eq(DT.uloziste(sklad({ "dt2.rozhodnuti": "{poskozeno" })).nacti(), {});
  eq(DT.uloziste(null).nacti(), {});
});
test("převzetí voleb z původní aplikace", () => {
  const T = [{ id: "a", title: "A", authority: "Z", aico: "1", published: "2026-01-01", deadline: null, url: "" }];
  const g = DT.zGistu({ watch: { a: { on: true, ts: 1 }, b: { on: true, ts: 2 } }, hidden: { b: { on: true, ts: 3 }, c: { on: true, ts: 4 } }, dislikes: { d: { on: false, ts: 5 }, e: { on: true, ts: 6 } }, ucast: { a: { on: true, ts: 7, cena: 5000000, t: {} } } }, T);
  eq([g.R.a.stav, g.R.a.cena, g.R.a.otisk.title, g.R.b.stav, g.R.c.stav, g.R.d, g.R.e.stav], ["podano", 5000000, "A", "zvazuji", "skryte", undefined, "skryte"]); eq(g.pocty, { podano: 1, zvazuji: 1, skryte: 2 });
});
test("čtení Gistu jen GET, jen api.github.com a srozumitelné chyby", async () => {
  const volani = [], odp = (map) => async (u, o) => { volani.push([u, o]); const [st, b] = map(u); return { ok: st < 400, status: st, json: async () => b, text: async () => JSON.stringify(b) }; };
  const dobre = (u) => u.includes("/gists/") ? [200, { files: { "domistav-tendry-sync.json": { content: '{"watch":{}}' } } }] : [200, [{ id: "g1", files: { "domistav-tendry-sync.json": {} } }]];
  eq(await DT.ctiGist("tajny", odp(dobre)), { watch: {} }); eq(volani.every(([u, o]) => (o.method ?? "GET") === "GET" && u.startsWith("https://api.github.com/gists")), true);
  await rejects(DT.ctiGist("x", odp(() => [401, {}])), /Token neplatí/); await rejects(DT.ctiGist("x", odp(() => [200, []])), /není zapnutá/);
});
