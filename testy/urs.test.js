const { test } = require("node:test"), { deepEqual: eq } = require("node:assert/strict");
for (const f of ["format", "prevod", "ceny", "urs"]) require(`../js/${f}.js`);
const DT = globalThis.DT;
// ceny v testu jsou vymyšlené
const URS = { uroven: "2026/II", u: { "612321141": ["Omítka vápenocementová vnitřních ploch nanášená ručně dvouvrstvá stěn", "m2", 400], "725813111": ["Ventily rohové bez připojovací trubičky", "soubor", 200], "28376422": ["deska izolační XPS hrana rovná tl 100mm", "m2", 500] } };
const R = () => ({
  f: { "1": "Alfa", "2": "Beta" },
  r: [{ w: "1", t: "Škola", a: "Obec", d: "2026-05-01", u: "a" }, { w: "2", t: "Hala", a: "Město", d: "2025-02-01", u: "b" }],
  p: [["612321141", "Vápenocementová omítka štuková dvouvrstvá vnitřních stěn nanášená ručně", "m2", [0, 10, 300, 1, 5, 500, 1, 5, 0]],
    ["612321141", "Omítka vápenocementová vnitřních ploch nanášená ručně", "M2", [1, 1, 360]],
    ["612321141", "RTO Dodávka zábradlí nerez", "m2", [0, 1, 9000]], ["612321141", "Omítka vápenocementová vnitřních ploch", "kus", [0, 1, 7000]],
    ["725813111", "Ventil rohový bez připojovací trubičky", "ks", [0, 2, 100]], ["28376422", "deska XPS hrana rovná tl 100mm", "m2", [1, 3, 600]],
    ["612321999", "Kód mimo databázi", "m2", [0, 1, 1]], ["612321141.R", "Upravená omítka", "m2", [0, 1, 1]]],
});
const P = () => DT.pripravUrs(DT.pripravCeny(R()), URS);
test("jen kódy z databáze ÚRS, práce i materiály, jeden kód je jeden řádek", () => {
  eq(P().map((x) => [x.kod, x.urs, x.vse.map((v) => v.c)]), [["612321141", 400, [300, 500, 360]], ["725813111", 200, [100]], ["28376422", 500, [600]]]);
});
test("cena s jiným popisem nebo jednotkou se do indexu nepočítá, ale zůstane vidět", () => {
  eq(P()[0].mimo.map((v) => [v.c, v.duvod, v.popis]), [[9000, "jiný popis", "RTO Dodávka zábradlí nerez"], [7000, "jiná jednotka", "Omítka vápenocementová vnitřních ploch"]]);
});
test("zkrácený popis z rozpočtu je tatáž položka", () => {
  eq(DT.stejnyPopis("Potrubí vodovodní plastové PP-RCT svar polyfúze D 20x2,8 mm", "Potrubí z trubek polypropylenových spojovaných svařováním z vícevrstvého PP-RCT s hliníkovou fólií S3,2 (PN 16) D 20/2,8"), true);
  eq(DT.stejnyPopis("Vypínač 400A", "odpínač stejnosměrný kompaktní 630A 3-pól."), false); eq(DT.stejnyPopis("", "cokoli"), false);
});
test("index z mediánu, filtr firmy a hledání", () => {
  eq(DT.polozkyUrs(P(), {}).map((x) => [x.kod, x.med, x.index]), [["612321141", 360, .9], ["28376422", 600, 1.2], ["725813111", 100, .5]]);
  eq(DT.polozkyUrs(P(), { firma: "2" }).map((x) => [x.kod, x.v.length, x.med]), [["612321141", 2, 430], ["28376422", 1, 600]]);
  eq(DT.polozkyUrs(P(), { q: "omitka stukova" }).map((x) => x.kod), ["612321141"]); eq(DT.polozkyUrs(P(), { q: "2837" }).length, 1);
});
test("řazení podle indexu dává položky s málo cenami až na konec", () => {
  eq(DT.polozkyUrs(P(), { razeni: "levne" }).map((x) => x.kod), ["612321141", "725813111", "28376422"]);
  eq(DT.polozkyUrs(P(), { razeni: "drahe" }).map((x) => x.kod), ["612321141", "28376422", "725813111"]);
});
