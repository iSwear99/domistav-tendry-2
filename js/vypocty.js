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
  const veLhute = (d, f) => { if (!f) return true; if (f === "bez") return d == null; const [a, b] = f.includes("-") ? f.split("-") : ["0", f]; return d != null && d >= +a && (!b || d <= +b); };
  DT.filtrZ = (a, f, dnes) => a.filter((t) => {
    const d = dnu(t.deadline, dnes);
    return (!f.q || shoda(f.q, t.title, t.authority, t.misto, t.aico)) && (!f.km || (!t.far && (t.km == null || t.km <= +f.km))) && (!f.druh || t.kind === f.druh) && (!f.ai || t.ai === f.ai)
      && veLhute(d, f.lhuta) && (!f.hodnota || (f.hodnota === "zna" ? t.value != null : rozsah(t.odhad, f.hodnota)));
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
  const jeVitez = DT.jeVitez = (x, b) => b.w || Boolean(b.i && (b.i === x.wico || x.wicos?.includes(b.i)));
  const prumer = (p) => p.length ? p.reduce((a, b) => a + b, 0) / p.length : null, zname = (p) => p.filter((x) => x != null);
  const odPosledni = (datum) => (a, b) => (datum(b) || "").localeCompare(datum(a) || "");
  // nabídky s doplněnou naší cenou a s cenou vítěze ze smlouvy, když mezi nabídkami chybí
  DT.cenyNabidek = (x) => {
    const cena = x.wcena ?? (x.est ? null : x.price);
    return x.b.map((b) => b.i === MY && b.c == null && x.my ? { ...b, c: x.my } : (b.w || (b.i && b.i === x.wico)) && b.c == null && cena ? { ...b, c: cena, smluvni: true } : b);
  };
  // zdroje uvádějí i odhad 1 Kč nebo odhad za všechny části; mimo polovinu až dvojnásobek rozdíl nic neříká
  DT.odOdhadu = (c) => { const p = !c.est && c.price && c.value ? c.price / c.value : null; return p >= .5 && p <= 2 ? (p - 1) * 100 : null; };
  DT.odDruhe = (c) => {
    const platne = c.b.filter((b) => b.c && !b.v && !b.o), ostatni = platne.filter((b) => !jeVitez(c, b)).map((b) => b.c);
    const smluvni = c.est ? null : c.price, vitezne = platne.filter((b) => jeVitez(c, b)), cena = vitezne[0]?.c ?? smluvni;
    // víc nabídek jedné firmy znamená části zakázky, nabídka jinde než smlouva také; pak se ceny porovnat nedají
    const klice = platne.map((b) => b.i || norm(b.n)), casti = new Set(klice).size < klice.length || vitezne.length > 1, jinde = cena && smluvni && Math.abs(cena / smluvni - 1) > .15;
    const p = platne.length > 1 && ostatni.length && cena && !casti && !jinde ? cena / Math.min(...ostatni) : null;
    return p >= .5 && p <= 2 ? (p - 1) * 100 : null;
  };
  const souhrn = (zakazky) => {
    const r = zname(zakazky.map(DT.odOdhadu));
    return { pocet: zakazky.length, objem: zakazky.reduce((a, c) => a + (c.est ? 0 : c.price || 0), 0), rozdil: prumer(r), zCen: r.length, zakazky: [...zakazky].sort(odPosledni((c) => c.awarded)) };
  };
  DT.vitezove = (K) => [...Map.groupBy(K.filter(DT.klicFirmy), DT.klicFirmy)].map(([k, a]) => ({ k, n: a[0].win, ico: a[0].wico, ...souhrn(a) }));
  // vše o jedné firmě, i když nikdy nevyhrála nebo se s námi nepotkala
  DT.firma = (k, S, K) => {
    const s = S.find((f) => f.k === k) ?? null, moje = K.filter((c) => DT.klicFirmy(c) === k || c.wicos?.includes(k)), ico = /^\d{6,8}$/.test(k) ? k : "";
    const n = s?.n ?? moje.find((c) => DT.klicFirmy(c) === k)?.win ?? K.flatMap((c) => c.b).find((b) => b.i === k)?.n ?? (/^\d+$/.test(k) ? "IČO " + k : k);
    return { k, n, ico, s, ...souhrn(moje) };
  };

  // ── naše účasti ──
  DT.filtrU = (U, f) => U.filter((u) => (!f.res || u.res === f.res) && (!f.rok || u.datum.startsWith(f.rok)) && (!f.rozpocet || u.pr.some((p) => p.r)) && (!f.q || shoda(f.q, u.title, u.authority, u.win)));
  DT.ctiCenu = (text) => {
    const s = String(text).toLowerCase(), mil = /mil/.test(s), c = s.replace(/[^\d,.]/g, "");
    const n = Number(/,/.test(c) ? c.replace(/\./g, "").replace(",", ".") : /\.\d{3}(\.|$)/.test(c) ? c.replace(/\./g, "") : c);
    return c && n > 0 ? (mil ? n * 1e6 : n) : null;
  };
  DT.odstup = (u) => u.res === "prohra" && u.my && u.wcena ? (u.my / u.wcena - 1) * 100 : null;
  // firma bez IČO se pozná podle stejného jména jinde v datech, jinak se vede pod jménem
  DT.souperi = (U, K = []) => {
    const ica = new Map(), m = new Map(), klic = (b) => b.i || ica.get(norm(b.n)) || b.n;
    for (const x of [...K, ...U]) for (const b of [...x.b, { n: x.win, i: x.wico }]) if (b.i && b.n) ica.set(norm(b.n), b.i);
    for (const u of U) {
      const b = DT.cenyNabidek(u), my = u.my ?? (u.res === "vyhra" ? u.wcena : null), vitez = u.wico || ica.get(norm(u.win)) || u.win, nase = u.b.find((x) => x.i === MY), mimo = Boolean(nase?.v || nase?.o), videne = new Set([MY, "Neuvedený účastník"]);
      if (u.win && !b.some((x) => jeVitez(u, x) || klic(x) === vitez)) b.push({ i: u.wico, n: u.win, c: u.wcena, w: true });
      for (const x of b) {
        const k = klic(x); if (videne.has(k)) continue; videne.add(k);
        const ven = x.v || x.o, w = jeVitez(u, x) || Boolean(u.win) && k === vitez;
        const f = m.get(k) ?? { k, ico: k === x.n ? "" : k, n: x.n, vyhry: 0, rizeni: [] }; m.set(k, f); if (w) f.vyhry++;
        f.rizeni.push({ u, w, c: x.c, my, rozdil: !ven && !mimo && x.c && my ? (x.c / my - 1) * 100 : null, proc: x.o ? "odstoupila" : x.v ? "vyloučena" : !x.c ? "její cenu neznáme" : mimo ? "naše nabídka byla vyřazena" : !my ? "naši cenu neznáme" : "" });
      }
    }
    return [...m.values()].map((f) => {
      const r = zname(f.rizeni.map((x) => x.rozdil));
      return { ...f, spolu: f.rizeni.length, rozdil: prumer(r), zCen: r.length, rizeni: f.rizeni.sort(odPosledni((x) => x.u.datum)) };
    }).sort((a, b) => b.spolu - a.spolu || b.vyhry - a.vyhry);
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

  // ── naše výsledky v pruhu nad Konkurencí ──
  DT.vysledky = ({ U, K, dnes }) => {
    const roz = U.filter((u) => u.res === "vyhra" || u.res === "prohra"), odstupy = zname(U.map(DT.odstup)), pomery = zname(DT.filtrK(K, DT.TRH, dnes).map(DT.odOdhadu));
    return {
      roky: [...new Set(roz.map((u) => u.datum.slice(0, 4)))].filter(Boolean).sort().map((rok) => { const a = roz.filter((u) => u.datum.startsWith(rok)); return { rok, v: a.filter((u) => u.res === "vyhra").length, n: a.length }; }),
      odstup: odstupy.length >= 5 ? median(odstupy) : null, zOdstupu: odstupy.length, proher: roz.filter((u) => u.res === "prohra").length,
      pomer: pomery.length ? 100 + median(pomery) : null, zPomeru: pomery.length,
    };
  };
})(globalThis.DT ??= {});
