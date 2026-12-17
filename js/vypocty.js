"use strict";
((DT) => {
  const { norm, dnu, median, MY } = DT;
  const shoda = (q, ...texty) => { const t = norm(texty.join(" ")); return norm(q).split(" ").every((s) => t.includes(s)); };
  const rozsah = (n, h) => { if (!h) return true; const [a, b] = h.split("-"); return n != null && n >= a * 1e6 && (!b || n <= b * 1e6); };

  // ── zakázky ──
  const prosla = (t, dnes) => { const d = dnu(t.deadline, dnes); return d != null && d < 0; };
  DT.oznaceni = (t, dnes) => prosla(t, dnes) ? "po lhůtě" : t.expired ? "zdroj ji vede jako neaktivní" : "";
  DT.ziva = (t, dnes) => !t.expired && !prosla(t, dnes);
  // zvažované a podané zůstávají i po lhůtě, aby tiše nezmizely
  DT.zalozka = (T, stavy, kod, dnes) => T.filter((t) => {
    const s = stavy.get(t.id), ziva = DT.ziva(t, dnes);
    if (kod === "otevrene") return ziva && (s.stav === "nove" || s.stav === "zvazuji");
    return s.stav === kod && (ziva || kod === "zvazuji" || kod === "podano") && !(kod === "podano" && s.hotovo);
  });
  // rozdělení podle lhůty: stejné volby má filtr v seznamu i graf na Přehledu
  DT.LHUTY = [["7", "do 7 dnů"], ["8-14", "8 až 14 dnů"], ["15-30", "15 až 30 dnů"], ["31-", "později"], ["bez", "neuvedena"]];
  const veLhute = (d, f) => { if (!f) return true; if (f === "bez") return d == null; const [a, b] = f.includes("-") ? f.split("-") : ["0", f]; return d != null && d >= +a && (!b || d <= +b); };
  DT.filtrZ = (a, f, dnes) => a.filter((t) => {
    const d = dnu(t.deadline, dnes);
    return (!f.q || shoda(f.q, t.title, t.authority, t.misto, t.aico)) && (!f.km || (!t.far && (t.km == null || t.km <= +f.km))) && (!f.druh || t.kind === f.druh) && (!f.ai || t.ai === f.ai)
      && veLhute(d, f.lhuta) && (!f.hodnota || (f.hodnota === "zna" ? t.value != null : rozsah(t.value, f.hodnota)));
  });

  // ── konkurence ──
  DT.TRH = { km: "50", cena: "5-100", obdobi: "12" };
  DT.klicFirmy = (c) => c.wico || c.win;
  // cena a firma z trhu počítají jen skutečné smluvní ceny, odhady by sumu zkreslily
  DT.filtrK = (K, f, dnes) => {
    const od = f.obdobi ? DT.posunMesice(dnes, -f.obdobi) : "";
    return K.filter((c) => (!f.km || (c.km != null && c.km <= +f.km)) && (!f.cena || (!c.est && rozsah(c.price, f.cena))) && (!od || c.awarded >= od)
      && (!f.firma || DT.klicFirmy(c) === f.firma) && (!f.ceny || c.ceny > 1) && (!f.rozpocet || c.pr.some((p) => p.r))
      && (!f.q || shoda(f.q, c.title, c.winv, c.authority, c.wico, ...c.b.map((b) => b.n + " " + b.i))));
  };
  DT.firmy = (K) => {
    const m = new Map();
    for (const c of K) {
      const k = DT.klicFirmy(c); if (!k) continue;
      if (!m.has(k)) m.set(k, { k, n: c.win, ico: c.wico, pocet: 0, objem: 0, pomery: [] });
      const f = m.get(k); f.pocet++;
      if (!c.est) { f.objem += c.price || 0; if (c.price && c.value) f.pomery.push(c.price / c.value * 100); }
    }
    return [...m.values()].map(({ pomery, ...f }) => ({ ...f, pomer: median(pomery) }));
  };

  // ── naše účasti ──
  DT.filtrU = (U, f) => U.filter((u) => (!f.res || u.res === f.res) && (!f.rok || u.datum.startsWith(f.rok)) && (!f.rozpocet || u.pr.some((p) => p.r)) && (!f.q || shoda(f.q, u.title, u.authority, u.win)));
  DT.ctiCenu = (text) => {
    const s = String(text).toLowerCase(), mil = /mil/.test(s), c = s.replace(/[^\d,.]/g, "");
    const n = Number(/,/.test(c) ? c.replace(/\./g, "").replace(",", ".") : /\.\d{3}(\.|$)/.test(c) ? c.replace(/\./g, "") : c);
    return c && n > 0 ? (mil ? n * 1e6 : n) : null;
  };
  DT.odstup = (u) => u.res === "prohra" && u.my && u.wcena ? (u.my / u.wcena - 1) * 100 : null;
  DT.souperi = (U) => {
    const m = new Map();
    for (const u of U) for (const b of u.b) if (b.i && b.i !== MY) {
      const f = m.get(b.i) ?? { ico: b.i, n: b.n, spolu: 0, vyhry: 0, rozdily: [] }; f.spolu++; if (u.wico === b.i) f.vyhry++; m.set(b.i, f);
      if (b.c && u.my && !b.v && !b.o) f.rozdily.push((b.c / u.my - 1) * 100);
    }
    return [...m.values()].map(({ rozdily, ...f }) => ({ ...f, rozdil: median(rozdily), zCen: rozdily.length })).sort((a, b) => b.spolu - a.spolu || b.vyhry - a.vyhry);
  };
  /* Nabídky zadané ručně se spojí s veřejným výsledkem: podle čísla, jinak podle zadavatele a názvu.
     Samotný název stačí jen u záznamu zadaného až po podání, jinak by výsledkem byla starší zakázka. */
  DT.spojUcasti = (U, K, T, R) => {
    const out = new Map(U.map((u) => [u.id, { ...u }])), hotove = new Set(), podle = new Map(T.map((t) => [t.id, t])), stavy = DT.urciStavy(T, R);
    const najdi = (pole, id, o, ts) => pole.find((x) => x.id === id || x.slouceno.includes(id)) ?? pole.find((x) => DT.stejnaZakazka(x, o))
      ?? pole.find((x) => DT.stejnyNazev(x, o) && !x.published && !x.deadline && (x.awarded ?? x.datum) >= new Date(ts).toISOString().slice(0, 10));
    // podání přečíslované zakázky přebije novější rozhodnutí o téže zakázce pod novým číslem
    const prebite = (id, r) => !podle.has(id) && T.some((t) => R[t.id] && t.id !== id && R[t.id].ts > r.ts && DT.stejnaZakazka(r.otisk, t));
    const podane = new Map(Object.entries(R).filter(([id, r]) => r.stav === "podano" && !prebite(id, r)));
    for (const [id, s] of stavy) if (s.stav === "podano" && s.puvodniId !== id) { podane.set(id, s.rozhodnuti); podane.delete(s.puvodniId); }
    for (const [id, r] of podane) {
      const t = podle.get(id), o = t ?? r.otisk, verejna = najdi([...out.values()], id, o, r.ts);
      if (verejna) { verejna.rucne = true; verejna.my ??= r.cena; if (verejna.res !== "ceka") hotove.add(id); continue; }
      const k = najdi(K, id, o, r.ts);
      if (k) hotove.add(id);
      out.set(k?.id ?? id, {
        ...(k ?? { id, title: o.title, authority: o.authority, aico: o.aico, win: "", wico: "", value: t?.value ?? null, url: o.url, jenProfil: DT.jenProfil(o.url), reg: "", low: false, b: [], pr: [], slouceno: [], ceny: 0, cz: "", cu: "" }),
        published: o.published, deadline: o.deadline, res: !k || !(k.wicos ?? [k.wico]).filter(Boolean).length ? "ceka" : (k.wicos ?? [k.wico]).includes(MY) ? "vyhra" : "prohra", my: k?.b.find((b) => b.i === MY)?.c ?? r.cena,
        wcena: k && !k.est ? k.price : null, datum: (k?.awarded || o.deadline || o.published || "").slice(0, 10), doc: "", rucne: true,
      });
    }
    return { U: [...out.values()], hotove };
  };

  // ── přehled ──
  DT.prehled = ({ T, K, U, stavy, dnes }) => {
    const aktivni = DT.filtrZ(DT.zalozka(T, stavy, "otevrene", dnes), { km: "50" }, dnes), poLhute = (a, b) => a.deadline.localeCompare(b.deadline);
    const roz = U.filter((u) => u.res !== "ceka"), odstupy = U.filter((u) => DT.odstup(u) != null).sort((a, b) => DT.odstup(b) - DT.odstup(a));
    const trh = DT.filtrK(K, DT.TRH, dnes), od = DT.posunDny(dnes, -14), pomery = trh.filter((c) => c.value).map((c) => c.price / c.value * 100);
    return {
      aktivni, do7: DT.filtrZ(aktivni, { lhuta: "7" }, dnes).sort(poLhute), bezLhuty: aktivni.filter((t) => !t.deadline).length, nejblizsi: aktivni.filter((t) => t.deadline).sort(poLhute),
      roky: [...new Set(roz.map((u) => u.datum.slice(0, 4)))].filter(Boolean).sort().map((rok) => { const a = roz.filter((u) => u.datum.startsWith(rok)); return { rok, v: a.filter((u) => u.res === "vyhra").length, n: a.length }; }),
      odstupy, medianOdstup: odstupy.length >= 5 ? median(odstupy.map(DT.odstup)) : null, proher: roz.filter((u) => u.res === "prohra").length, sRozpoctem: DT.filtrU(U, { res: "prohra", rozpocet: true }).length, souperi: DT.souperi(U),
      trh, firmy: DT.firmy(trh).sort((a, b) => b.objem - a.objem), pomer: median(pomery), pomerZ: pomery.length,
lhuty: DT.LHUTY.map(([k, n]) => ({ k, nazev: n, n: DT.filtrZ(aktivni, { lhuta: k }, dnes).length })),
      zmeny: aktivni.flatMap((t) => t.zmeny.filter((z) => z.date >= od).map((z) => ({ t, z }))).sort((a, b) => b.z.date.localeCompare(a.z.date)),
    };
  };
})(globalThis.DT ??= {});
