"use strict";
/* Položky oceněných rozpočtů, které zadavatelé zveřejnili v registru smluv (data/rozpocty.js).
   Data: r rozpočty, f názvy firem, p [kód, popis, jednotka, [pořadí rozpočtu, množství, jednotková cena, …]]. */
((DT) => {
  const { norm, median } = DT;
  DT.klicRozpoctu = (u) => { let h = 5381; for (const z of u) h = (h * 33 + z.charCodeAt(0)) >>> 0; return h.toString(36); };

  DT.pripravCeny = (d) => {
    const r = (d?.r ?? []).map((x) => ({ ...x, id: DT.klicRozpoctu(x.u), firma: d.f?.[x.w] || x.w, pol: [], celkem: 0 }));
    const g = (d?.p ?? []).map(([kod, popis, mj, v], i) => {
      const vyskyty = [];
      for (let j = 0; j + 2 < v.length; j += 3) {
        const x = r[v[j]]; if (!x) continue;
        const p = { kod, popis, mj, q: v[j + 1], c: v[j + 2], celkem: Math.round(v[j + 1] * v[j + 2] * 100) / 100, g: i };
        x.pol.push(p); x.celkem += p.celkem; vyskyty.push({ r: x, q: p.q, c: p.c });
      }
      return { kod, popis, mj, v: vyskyty, hledat: norm(kod + " " + popis) };
    });
    for (const x of r) x.pol.sort((a, b) => Math.abs(b.celkem) - Math.abs(a.celkem));
    return { r, g, podle: new Map(r.map((x) => [x.id, x])) };
  };

  // procenta (přesun hmot, VRN) nejsou cena za jednotku, srovnávat je nejde
  const srovnatelna = (g) => g.mj !== "%";
  DT.polozky = (C, f) => {
    const q = norm(f.q ?? ""), slova = q ? q.split(" ") : [];
    return C.g.filter((g) => srovnatelna(g) && slova.every((s) => g.hledat.includes(s))).map((g) => {
      const v = g.v.filter((x) => (!f.firma || x.r.w === f.firma) && x.c > 0), c = v.map((x) => x.c);
      return { ...g, v, min: Math.min(...c), max: Math.max(...c), med: median(c) };
    }).filter((g) => g.v.length).sort((a, b) => b.v.length - a.v.length || a.kod.localeCompare(b.kod));
  };

  // firmy: o kolik dražší než my u stejné položky (kód a jednotka), medián přes shodné položky
  DT.firmyCen = (C) => {
    const m = new Map(), nase = new Map();
    for (const g of C.g) if (srovnatelna(g)) { const c = g.v.filter((x) => x.r.w === DT.MY && x.c > 0).map((x) => x.c); if (c.length) nase.set(g, median(c)); }
    for (const x of C.r) {
      const f = m.get(x.w) ?? { ico: x.w, n: x.firma, rozpoctu: 0, polozek: 0, rozdily: [] }; f.rozpoctu++; f.polozek += x.pol.length; m.set(x.w, f);
    }
    for (const [g, my] of nase) for (const x of g.v) if (x.r.w !== DT.MY && x.c > 0) m.get(x.r.w).rozdily.push((x.c / my - 1) * 100);
    return [...m.values()].map(({ rozdily, ...f }) => ({ ...f, shod: rozdily.length, proti: median(rozdily) })).sort((a, b) => b.rozpoctu - a.rozpoctu || b.polozek - a.polozek);
  };

  DT.rozpocty = (C, f) => {
    const q = norm(f.q ?? "");
    return C.r.filter((x) => (!f.firma || x.w === f.firma) && (!f.nase || x.nase) && (!q || q.split(" ").every((s) => norm(`${x.t} ${x.a} ${x.firma}`).includes(s))))
      .sort((a, b) => b.d.localeCompare(a.d));
  };

  // středník a desetinná čárka: český Excel to otevře rovnou do sloupců
  const bunka = (v) => typeof v === "number" ? String(v).replace(".", ",") : /[;"\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
  DT.csv = (x) => ["Kód;Popis;MJ;Množství;Jednotková cena;Celkem", ...x.pol.map((p) => [p.kod, p.popis, p.mj, p.q, p.c, p.celkem].map(bunka).join(";"))].join("\r\n");
})(globalThis.DT ??= {});
