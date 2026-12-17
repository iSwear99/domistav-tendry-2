const { test } = require("node:test"), { deepEqual: eq } = require("node:assert/strict");
for (const f of ["format", "prevod", "ceny"]) require(`../js/${f}.js`);
const DT = globalThis.DT;
const R = () => ({
  f: { "1": "Alfa s.r.o.", [DT.MY]: "DOMISTAV HK s.r.o." },
  r: [{ w: "1", t: "Škola", a: "Obec", d: "2026-05-01", c: 1e6, u: "https://smlouvy.gov.cz/s/1.pdf", n: 2, s: [5, 9], k: "u1", nase: 1 }, { w: DT.MY, t: "Hala", a: "Město", d: "2026-02-01", c: 2e6, u: "https://smlouvy.gov.cz/s/2.pdf", n: 2 }, { w: "1", t: "Dodatek", a: "Obec", d: "2026-07-01", c: 1e5, u: "https://smlouvy.gov.cz/s/3.pdf", n: 1, dod: 1 }],
  p: [["611", "Omítka vápenná", "m2", [0, 100, 300, 1, 50, 330]], ["712", "Hydroizolace", "m2", [0, 10, 500]], ["P1", "Přesun hmot", "%", [1, 1.5, 9000, 2, 1, 50]]],
});
test("příprava: firmy, klíče a součty", () => {
  const C = DT.pripravCeny(R());
  eq(C.r.map((x) => [x.firma, x.pol.length, x.celkem]), [["Alfa s.r.o.", 2, 35000], ["DOMISTAV HK s.r.o.", 2, 30000], ["Alfa s.r.o.", 1, 50]]);
  eq(C.r[0].id === DT.klicRozpoctu(C.r[0].u), true); eq(C.r[0].pol[0], { kod: "611", popis: "Omítka vápenná", mj: "m2", q: 100, c: 300, celkem: 30000, g: 0 });
});
test("položky: hledání, firma, rozpětí cen bez procent", () => {
  const C = DT.pripravCeny(R()), p = DT.polozky(C, { q: "omitka" });
  eq(p.map((x) => [x.kod, x.v.length, x.min, x.max, x.med]), [["611", 2, 300, 330, 315]]);
  eq(DT.polozky(C, { firma: DT.MY }).map((x) => x.kod), ["611"]); eq(DT.polozky(C, {}).map((x) => x.kod), ["611", "712"]);
  eq(DT.polozky(C, { q: "611" }).length, 1); eq(DT.polozky(C, { q: "presun" }).length, 0);
});
test("firmy: kolik rozpočtů a jak drahé proti nám u shodných položek", () => {
  const f = DT.firmyCen(DT.pripravCeny(R()));
  eq(f.map((x) => [x.ico, x.rozpoctu, x.polozek, x.shod, x.proti == null ? null : Math.round(x.proti)]), [["1", 2, 3, 1, -9], [DT.MY, 1, 2, 0, null]]);
});
test("rozpočty: filtr podle firmy, textu a našich proher", () => {
  const C = DT.pripravCeny(R());
  eq(DT.rozpocty(C, { firma: "1" }).map((x) => x.t), ["Dodatek", "Škola"]); eq(DT.rozpocty(C, { nase: true }).map((x) => x.t), ["Škola"]); eq(DT.rozpocty(C, { q: "hala" }).map((x) => x.t), ["Hala"]);
});
test("tabulka pro Excel", () => {
  const C = DT.pripravCeny(R()), t = DT.csv(C.r[0]);
  eq(t.split("\r\n")[0], "Kód;Popis;MJ;Množství;Jednotková cena;Celkem"); eq(t.split("\r\n")[1], "611;Omítka vápenná;m2;100;300;30000");
  eq(DT.csv({ pol: [{ kod: "1", popis: 'Řez "A"; B', mj: "m", q: 1.5, c: 2.25, celkem: 3.375 }] }).split("\r\n")[1], '1;"Řez ""A""; B";m;1,5;2,25;3,375');
});
