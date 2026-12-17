"use strict";
/* Kontrola proti původní aplikaci: čísla spočítaná přímo ze surových dat vedle čísel nového webu.
   Spuštění: node nastroje/porovnani.js   (konec s kódem 1 = rozdíl, který tu není vysvětlený) */
const fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const koren = path.join(__dirname, "..");
const nacti = (f) => vm.runInThisContext(fs.readFileSync(path.join(koren, f), "utf8"), { filename: f });
["format", "prevod", "stav", "vypocty", "zdroj"].forEach((f) => nacti(`js/${f}.js`));
if (fs.existsSync(path.join(koren, "data/doplnky.js"))) nacti("data/doplnky.js");
const DT = globalThis.DT, soucet = (a) => Math.round(a.reduce((x, n) => x + (n || 0), 0)), naDen = (s) => (s || "").slice(0, 10);

(async () => {
  const { raw, chybi } = await DT.stahni(fetch), w = DT.preved(raw, DT.DOPLNKY), dnes = new Date().toLocaleDateString("sv-SE");
  let spatne = 0;
  const radek = (n, a, b) => { if (a !== b) spatne++; console.log(`${a === b ? "  ok  " : "ROZDÍL"} ${n.padEnd(46)} ${String(a).padStart(15)} ${String(b).padStart(15)}`); };
  console.log(`${"".padEnd(53)} ${"původní data".padStart(15)} ${"nový web".padStart(15)}`);
  const zive = raw.tenders.filter((t) => !t.expired), v = raw.ai_filter.verdikty, U = Object.values(raw.ucasti.ucasti), C = raw.competition;
  radek("Zakázky celkem", raw.tenders.length, w.T.length);
  radek("Aktivní zakázky", zive.length, w.T.filter((t) => !t.expired).length);
  for (const k of ["ano", "nejisto", "ne"]) radek(`Aktivní, AI ${k}`, zive.filter((t) => v[t.id]?.verdikt === k).length, w.T.filter((t) => !t.expired && t.ai === k).length);
  radek("Známé hodnoty beze změny", zive.filter((t) => t.value).length, zive.filter((t) => t.value && w.T.find((x) => x.id === t.id).value === t.value).length);
  radek("Zadané zakázky", C.length, w.K.length);
  radek("Součet smluvních cen v Kč", soucet(C.map((c) => c.price_contracted)), soucet(w.K.map((c) => c.price)));
  for (const k of ["vyhra", "prohra", "ceka"]) radek(`Účasti, ${k}`, U.filter((u) => u.vysledek === k).length, w.U.filter((u) => u.res === k).length);
  // řízení může být v Konkurenci i v účastech, pokaždé s jinými cenami, proto se porovnává každý seznam zvlášť
  const zname = (x) => (x.bidders || []).map((b) => b.cena).filter((n) => typeof n === "number");
  const dvojice = [[C, w.K], [U, w.U]].flatMap(([a, b]) => a.map((x) => [zname(x), b.find((y) => y.id === x.id)])).filter(([c]) => c.length);
  radek("Řízení, kde zůstaly všechny původní ceny", dvojice.length, dvojice.filter(([c, y]) => c.every((n) => y.b.some((q) => q.c === n))).length);

  const puv = new Map(raw.tenders.map((t) => [t.id, t])), A = w.T.filter((t) => !t.expired);
  const vypis = (n, a, f) => { console.log(`\n${n}: ${a.length}`); a.slice(0, 12).forEach((x) => console.log("   " + f(x))); };
  console.log("\nVysvětlené rozdíly (nový web údaj doplnil nebo opravil podle stránky zakázky)");
  vypis("Jiná lhůta", A.filter((t) => puv.get(t.id).deadline && naDen(t.deadline) !== naDen(puv.get(t.id).deadline)), (t) => `${naDen(puv.get(t.id).deadline)} → ${naDen(t.deadline)}  ${t.title.slice(0, 70)}`);
  vypis("Jiná vzdálenost o víc než 3 km", A.filter((t) => puv.get(t.id).dist_km != null && (t.km == null || Math.abs(t.km - puv.get(t.id).dist_km) > 3)), (t) => `${puv.get(t.id).dist_km} → ${t.km ?? "neznámá"} km  ${t.title.slice(0, 70)}`);
  vypis("Zadané mimo okruh kvůli stejnojmenné obci", w.K.filter((c) => c.mimo), (c) => `${c.title.slice(0, 60)} | ${c.authority}`);
  console.log(`\nAktivní v původních datech, ale už po lhůtě k ${dnes}: ${A.filter((t) => t.deadline && naDen(t.deadline) < dnes).length}`);

  const bez = DT.preved(raw, null).K, trh = (a) => DT.filtrK(a, { ...DT.TRH, obdobi: "" }, dnes), pokryti = (a) => [a.length, a.filter((c) => c.ceny >= 2).length, a.filter((c) => c.reg).length, a.filter((c) => c.pr.some((p) => p.r === 2)).length, a.filter((c) => c.pr.some((p) => p.r)).length];
  console.log("\nCo víme navíc o konkurenci (zakázek / aspoň 2 ceny / smlouva v registru / ověřený rozpočet / i rozpočet jen podle názvu)");
  for (const [n, f] of [["okolí, 5 až 100 mil. Kč", trh], ["celá Konkurence", (a) => a]]) console.log(`   ${n.padEnd(26)} dřív ${pokryti(f(bez)).join(" / ")}   teď ${pokryti(f(w.K)).join(" / ")}`);
  if (chybi.length) { spatne++; console.log("\nNepodařilo se stáhnout: " + chybi.join(", ")); }
  console.log(spatne ? `\nNevysvětlených rozdílů: ${spatne}` : "\nČísla sedí."); process.exitCode = spatne ? 1 : 0;
})();
