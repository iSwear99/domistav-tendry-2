"use strict";
/* Položky s kódem z databáze ÚRS (data/urs.js): práce mají devět číslic, materiály osm.
   Data: uroven cenová úroveň, u {kód: [popis, jednotka, cena]}. Index je cena z rozpočtu dělená cenou ÚRS. */
((DT) => {
  const { norm, median } = DT;
  const STEJNE = { soub: "soubor", "soub.": "soubor", "kpl.": "kpl", ks: "kus", "ks.": "kus", "m²": "m2", "m³": "m3", bm: "m" };
  const jednotka = (m) => { const x = m.replace(/\s/g, "").toLowerCase(), y = STEJNE[x] ?? x; return y === "soubor" ? "kus" : y; };      // ÚRS u zařizovacích předmětů střídá kus a soubor
  const ctverice = (t) => { const s = new Set(); for (let i = 0; i + 4 <= t.length; i++) s.add(t.slice(i, i + 4)); return s; };
  const podil = (a, je) => { let n = 0; for (const x of a) if (je(x)) n++; return a.length ? n / a.length : 0; };

  /* Kód někdy zůstane a popis je jiný, to už je jiná práce. Rozpočty ale popisy krátí a PDF je komolí,
     proto stačí společná část písmen, nebo polovina slov se stejným začátkem. */
  DT.stejnyPopis = (rozpocet, urs) => {
    const a = norm(rozpocet), b = norm(urs), pb = ctverice(b.replace(/ /g, ""));
    if (podil([...ctverice(a.replace(/ /g, ""))], (x) => pb.has(x)) >= .3) return true;
    const cislo = (w) => /^\d+$/.test(w), sb = new Set(b.split(" ").flatMap((w) => [w, w.slice(0, 4)]));
    return podil(a.split(" ").filter((w) => w.length > 2 || cislo(w)), (w) => sb.has(cislo(w) ? w : w.slice(0, 4))) >= .5;
  };

  DT.pripravUrs = (C, U) => {
    const m = new Map();
    for (const g of C.g) {
      const u = Object.hasOwn(U.u, g.kod) ? U.u[g.kod] : null; if (!u) continue;
      const x = m.get(g.kod) ?? { kod: g.kod, popis: u[0], mj: u[1], urs: u[2], vse: [], mimo: [], hledat: norm(g.kod + " " + u[0]) };
      const duvod = jednotka(g.mj) !== jednotka(u[1]) ? "jiná jednotka" : DT.stejnyPopis(g.popis, u[0]) ? "" : "jiný popis";
      for (const v of g.v) if (v.c > 0) (duvod ? x.mimo : x.vse).push({ ...v, popis: g.popis, mj: g.mj, duvod });
      x.hledat += " " + g.hledat; m.set(g.kod, x);
    }
    return [...m.values()].filter((x) => x.vse.length);
  };

  // jedna nebo dvě ceny bývají překlep či upravená práce, v řazení podle indexu proto patří na konec
  const malo = (x) => x.vse.length < 3, kod = (a, b) => a.kod.localeCompare(b.kod);
  const RAZENI = {
    vyskyt: (a, b) => b.v.length - a.v.length || b.vse.length - a.vse.length || kod(a, b), kod,
    levne: (a, b) => malo(a) - malo(b) || a.index - b.index, drahe: (a, b) => malo(a) - malo(b) || b.index - a.index,
  };
  DT.polozkyUrs = (P, f) => {
    const slova = norm(f.q ?? "").split(" ").filter(Boolean);
    return P.filter((x) => slova.every((s) => x.hledat.includes(s))).map((x) => {
      const v = f.firma ? x.vse.filter((y) => y.r.w === f.firma) : x.vse; if (!v.length) return null;
      const c = v.map((y) => y.c), med = median(c);
      return { ...x, v, min: Math.min(...c), max: Math.max(...c), med, index: med / x.urs };
    }).filter(Boolean).sort(RAZENI[f.razeni] ?? RAZENI.vyskyt);
  };
})(globalThis.DT ??= {});
