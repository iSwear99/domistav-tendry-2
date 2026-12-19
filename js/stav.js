"use strict";
((DT) => {
  const STAVY = ["nove", "zvazuji", "podano", "skryte"], KLIC = "dt2.rozhodnuti", GIST = "domistav-tendry-sync.json";
  DT.otisk = (t) => ({ title: t.title ?? "", authority: t.authority ?? "", aico: t.aico ?? "", published: t.published ?? "", deadline: t.deadline ?? null, url: t.url ?? "" });

  const stejnyNazev = (a, b) => Boolean(a.aico) && a.aico === b.aico && DT.norm(a.title) === DT.norm(b.title);
  DT.stejnyNazev = stejnyNazev;
  // zdroj občas dá téže zakázce nové číslo: lhůta nebo den vyhlášení pak sedí; u znovu vypsané zakázky ne
  DT.stejnaZakazka = (a, b) => stejnyNazev(a, b) && (
    DT.jeDatum(a.deadline) && DT.jeDatum(b.deadline) && a.deadline.slice(0, 10) === b.deadline.slice(0, 10)
    || DT.jeDatum(a.published) && DT.jeDatum(b.published) && Math.abs(DT.dnu(a.published, b.published.slice(0, 10))) <= 3);

  DT.urciStavy = (T, R) => {
    const podle = new Map(), klic = (x) => x.aico + "|" + DT.norm(x.title);
    for (const [id, r] of Object.entries(R)) if (r.otisk?.aico) podle.set(klic(r.otisk), [...(podle.get(klic(r.otisk)) ?? []), [id, r]]);
    return new Map(T.map((t) => {
      const dalsi = (podle.get(klic(t)) ?? []).filter(([id]) => id !== t.id).sort((a, b) => b[1].ts - a[1].ts);
      const prenos = R[t.id] ? null : dalsi.find(([, r]) => DT.stejnaZakazka(r.otisk, t));
      const rozhodnuti = R[t.id] ?? prenos?.[1] ?? null;
      const drive = dalsi.find(([, r]) => r.stav !== "nove" && !DT.stejnaZakazka(r.otisk, t))?.[1] ?? null;
      return [t.id, { stav: rozhodnuti?.stav ?? (t.ai === "ne" ? "ai" : "nove"), rozhodnuti, puvodniId: prenos?.[0] ?? t.id, drive }];
    }));
  };

  DT.slouci = (mistni, cizi) => {
    const vysledek = { ...mistni }; let pridano = 0, zmeneno = 0;
    for (const [id, r] of Object.entries(cizi)) {
      if (!vysledek[id]) pridano++; else if (r.ts > vysledek[id].ts) zmeneno++; else continue;
      vysledek[id] = r;
    }
    return { vysledek, pridano, zmeneno };
  };

  const platne = (r) => r && typeof r === "object" && STAVY.includes(r.stav) && Number.isFinite(r.ts);
  const uprav = (r) => ({ stav: r.stav, ts: r.ts, cena: Number.isFinite(r.cena) && r.cena > 0 ? r.cena : null, otisk: DT.otisk(r.otisk ?? {}) });
  DT.zalohaText = (R) => JSON.stringify({ aplikace: "domistav-tendry", verze: 1, rozhodnuti: R }, null, 1);
  DT.ctiZalohu = (text) => {
    let d;
    try { d = JSON.parse(text); } catch { throw new Error("Soubor není čitelná záloha."); }
    if (d?.aplikace !== "domistav-tendry" || !d.rozhodnuti || typeof d.rozhodnuti !== "object") throw new Error("Tento soubor není záloha z této aplikace.");
    if (!Object.values(d.rozhodnuti).every(platne)) throw new Error("Záloha je poškozená, nic jsme z ní nenačetli.");
    return Object.fromEntries(Object.entries(d.rozhodnuti).map(([id, r]) => [id, uprav(r)]));
  };

  DT.uloziste = (sklad) => {
    const nacti = () => {
      try { return Object.fromEntries(Object.entries(JSON.parse(sklad.getItem(KLIC)) ?? {}).filter(([, r]) => platne(r))); } catch { return {}; }
    };
    const uloz = (R) => { try { sklad.setItem(KLIC, JSON.stringify(R)); return true; } catch { return false; } };
    // před zápisem vždy znovu načíst: web může být otevřený ve více kartách
    return {
      nacti, zapis: (id, r) => uloz({ ...nacti(), [id]: r }), slouci: (R) => uloz(DT.slouci(nacti(), R).vysledek),
      vrat: (id, r) => { const R = nacti(); if (r) R[id] = r; else delete R[id]; return uloz(R); },
    };
  };

  DT.zGistu = (d, T) => {
    const podle = new Map(T.map((t) => [t.id, t])), R = {}, pocty = { podano: 0, zvazuji: 0, skryte: 0 };
    for (const [cast, stav] of [["ucast", "podano"], ["watch", "zvazuji"], ["hidden", "skryte"], ["dislikes", "skryte"]])
      for (const [id, x] of Object.entries(d?.[cast] ?? {})) {
        if (!x?.on || R[id]) continue;
        const z = podle.get(id) ?? { title: x.t?.title, authority: x.t?.authority, aico: x.t?.authority_ico, published: x.t?.published, deadline: x.t?.deadline, url: DT.url(x.t?.url) };
        R[id] = uprav({ stav, ts: Number(x.ts) || 0, cena: Number(x.cena) || null, otisk: z }); pocty[stav]++;
      }
    return { R, pocty };
  };

  DT.ctiGist = async (token, fetch) => {
    const cti = async (u) => {
      const o = await fetch(u, { method: "GET", headers: { Authorization: "Bearer " + token, Accept: "application/vnd.github+json" }, cache: "no-store" });
      if (o.status === 401 || o.status === 403) throw new Error("Token neplatí, nebo nemá oprávnění číst Gisty.");
      if (!o.ok) throw new Error("GitHub neodpověděl správně (chyba " + o.status + "). Zkuste to později.");
      return o.json();
    };
    for (let strana = 1; strana <= 5; strana++) {
      const seznam = await cti(`https://api.github.com/gists?per_page=100&page=${strana}`), g = seznam.find((x) => x.files?.[GIST]);
      if (g) {
        const s = (await cti("https://api.github.com/gists/" + encodeURIComponent(g.id))).files[GIST];
        try { return JSON.parse(s.content); } catch { throw new Error("Uložené volby se nepodařilo přečíst."); }
      }
      if (seznam.length < 100) break;
    }
    throw new Error("Synchronizace v původní aplikaci není zapnutá.");
  };
})(globalThis.DT ??= {});
