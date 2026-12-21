"use strict";
((DT) => {
  const MY = DT.MY = "26007177", MY_NEN = "d2a936f7-5dc2-4f70-99bf-fbac8905afb6";
  const prvni = (s) => String(s ?? "").split(";")[0].trim();
  const cislo = (n) => typeof n === "number" && Number.isFinite(n) ? n : null;

  const ucastnik = (q) => ({
    n: q.nazev || "Neuvedený účastník", i: q.ico === MY || (q.icos || []).includes(MY) || q.nid === MY_NEN ? MY : q.ico || "", c: cislo(q.cena),
    v: Boolean(q.vyloucen), o: Boolean(q.odstoupil), d: q.duvod || "", w: Boolean(q.vybran), z: q.cena_zdroj === "dokument",
  });

  // doplněné ceny jen doplňují: známá cena zůstane a noví účastníci přibudou, jen když všichni původní mezi nimi jsou
  function spojNabidky(b, dopl) {
    const zbyle = dopl.map((x) => ({ n: x.n, i: x.i || "", c: cislo(x.c), v: Boolean(x.v), o: Boolean(x.o), d: x.d || "", w: Boolean(x.w), z: Boolean(x.z) }));
    let vsichni = true;
    const spojene = b.map((p) => {
      const j = zbyle.findIndex((x) => p.i && x.i ? p.i === x.i : DT.norm(p.n) === DT.norm(x.n));
      if (j < 0) { vsichni = false; return p; }
      const [x] = zbyle.splice(j, 1), nova = p.c == null && x.c != null;
      return { ...p, i: p.i || x.i, c: p.c ?? x.c, v: p.v || x.v, o: p.o || x.o, d: p.d || x.d, w: p.w || x.w, z: nova ? x.z : p.z };
    });
    return vsichni ? [...spojene, ...zbyle] : spojene;
  }

  /* Zdroj občas zapíše tutéž nabídku dvakrát, s daní a bez daně, nebo uvede všechny ceny s daní.
     Pozná se to podle poměru 1,21: u dvojice uvnitř firmy, nebo u vítěze proti smluvní ceně. */
  const sDani = (a, b) => Boolean(a && b) && Math.abs(a / b / 1.21 - 1) < .003;
  function bezDane(b, smluvni, vitez) {
    const out = [];
    for (const x of b) {
      const j = out.findIndex((y) => (y.i && x.i ? y.i === x.i : DT.norm(y.n) === DT.norm(x.n)) && (sDani(x.c, y.c) || sDani(y.c, x.c) || x.c === y.c && x.n !== "Neuvedený účastník"));
      if (j < 0) out.push(x);
      else out[j] = { ...out[j], i: out[j].i || x.i, w: out[j].w || x.w, v: out[j].v || x.v, o: out[j].o || x.o, c: x.c == null ? out[j].c : Math.min(x.c, out[j].c) };
    }
    const v = out.filter((x) => vitez(x) && x.c);
    return out.length === b.length && v.length === 1 && sDani(v[0].c, smluvni) ? out.map((x) => x.c == null ? x : { ...x, c: Math.round(x.c / .0121) / 100 }) : out;
  }

  DT.preved = (raw, dopl) => {
    // firma bez IČO je tatáž, když její jméno jinde v datech nese jediné IČO
    const jmena = new Map(), pridej = (n, i) => { if (n && i) (jmena.get(DT.norm(n)) ?? jmena.set(DT.norm(n), new Set()).get(DT.norm(n))).add(i); };
    for (const x of [...(raw.competition ?? []), ...Object.values(raw.ucasti?.ucasti ?? {}), ...(dopl?.ucasti ?? [])]) {
      for (const q of x.bidders ?? []) pridej(q.nazev, q.ico);
      if (!/[;,]/.test(x.winner_ico ?? "")) pridej(prvni(x.winner), prvni(x.winner_ico));
    }
    const icoPodle = (n) => { const s = jmena.get(DT.norm(n)); return s?.size === 1 ? [...s][0] : ""; };
    const ai = raw.ai_filter?.verdikty ?? {}, zmeny = raw.changes ?? {}, zd = raw.dokumenty?.zd ?? {};
    const links = raw.smlouvy?.links ?? {}, prilohy = raw.smlouvy?.prilohy ?? {};
    const aktivni = dopl?.aktivni ?? {}, zak = dopl?.zakazky ?? {}, mimo = new Set(dopl?.mimo ?? []);

    // hodnotu drží jen zveřejněný údaj; nejvyšší cena, odhad z jistoty a zákonný strop se vedou zvlášť
    const hodnota = (t, o) => {
      const h = o?.h ?? {}, v = cislo(t.value) || cislo(o?.value) || cislo(h.v) || null, hmax = v ? null : cislo(h.max) || null, hmin = v || hmax ? null : cislo(h.min) || null;
      const hlim = v || hmax || hmin || t.kind !== "VZMR" ? null : !t.cpv?.length || t.cpv.some((c) => String(c).startsWith("45")) ? 9e6 : 3e6;
      return { value: v, hz: !v || cislo(t.value) ? "" : cislo(o?.value) ? "stranka" : h.z ?? "", hu: v && cislo(t.value) ? "" : DT.url(h.u), hmax, hmin, hlim, hn: Boolean(!v && !hmax && !hmin && o?.hn), odhad: v ?? hmax ?? hmin ?? hlim };
    };
    const T = (raw.tenders ?? []).map((t) => {
      const o = aktivni[t.id], url = DT.url(t.url), lhuta = t.deadline || null;
      // stránka zakázky platí, jen dokud zdroj od jejího čtení lhůtu nezměnil; dřív lhůtu nikdy neposune
      const zive = (lhuta ?? "").slice(0, 10), nova = Boolean(o?.lhuta) && o.lhuta.slice(0, 10) !== zive && (!zive || o.puv === zive && o.lhuta.slice(0, 10) > zive);
      const neznama = o && ("km_spor" in o || !o.misto || o.misto_zdroj === "kraj ze zdroje");
      return {
        id: t.id, title: t.title || "Název neuveden", authority: t.authority || "Zadavatel neuveden", aico: t.authority_ico || "", kind: t.kind || "",
        ...hodnota(t, o), km: o && "km" in o ? o.km : neznama ? null : cislo(t.dist_km), far: Boolean(o?.daleko),
        misto: o?.misto || "", mz: o?.misto_zdroj || "", proh: t.site_visit || o?.prohlidka || "", published: t.published || "",
        deadline: nova ? o.lhuta : lhuta, lhp: nova && lhuta ? lhuta : "", url, jenProfil: DT.jenProfil(url), place: t.place || "", predmet: t.predmet || "",
        cpv: (t.cpv ?? []).slice(0, 6), ai: ai[t.id]?.verdikt ?? "", duvod: ai[t.id]?.duvod ?? "", doc: DT.url(zd[t.id]?.doc_url),
        zmeny: [...(zmeny[t.id] ?? [])].reverse(), expired: Boolean(t.expired),
      };
    });

    const spol = (x) => {
      const l = [x.id, ...(x.slouceno ?? [])].map((i) => links[i]).find(Boolean), o = zak[x.id] ?? {}, url = DT.url(x.url);
      const puvodni = DT.url(l?.url) || DT.url(x.registr_url), reg = DT.url(o.reg) || puvodni;
      const p = new Map((prilohy[puvodni] ?? []).filter(() => reg === puvodni).map((q) => [q.url, { n: q.nazev, u: DT.url(q.url), r: q.rozpocet ? 1 : 0 }]));
      for (const q of o.pr ?? []) p.set(q.u, { ...q, u: DT.url(q.u), r: Math.max(q.r || 0, p.get(q.u)?.r ?? 0) });
      const win = prvni(x.winner), wico = prvni(x.winner_ico) || icoPodle(win), wicos = String(x.winner_ico ?? "").split(/[;,\s]+/).filter(Boolean);
      if (!wicos.length && wico) wicos.push(wico);
      const b = bezDane(spojNabidky((x.bidders ?? []).map(ucastnik), o.ceny ?? []).map((q) => q.i ? q : { ...q, i: icoPodle(q.n) }), x.estimated ? null : cislo(x.price_contracted), (q) => q.w || wicos.includes(q.i));
      return {
        id: x.id, title: x.title || "Název neuveden", authority: x.authority || "Zadavatel neuveden", aico: x.authority_ico || "", win, wico, wicos,
        value: cislo(x.value), published: x.published || "", deadline: x.deadline || null, url, jenProfil: DT.jenProfil(url), reg, low: o.reg ? Boolean(o.low) : Boolean(reg) && l?.confidence === "low",
        slouceno: x.slouceno ?? [], b, ceny: b.filter((q) => q.c != null).length, cz: o.ceny ? o.cz || "" : "", cu: o.ceny ? DT.url(o.cu) : "",
        pr: [...p.values()].filter((q) => q.u).sort((a, c) => c.r - a.r),
      };
    };
    const K = (raw.competition ?? []).map((c) => ({
      ...spol(c), winv: c.winner || "", awarded: c.awarded || "", price: cislo(c.price_contracted), est: Boolean(c.estimated), paid: cislo(c.price_paid),
      km: mimo.has(c.id) ? null : cislo(c.dist_km), mimo: mimo.has(c.id),
    }));
    const puvodni = Object.values(raw.ucasti?.ucasti ?? {}), den = (x) => String(x.deadline ?? "").slice(0, 10);
    // původní data mohla dohledané řízení mezitím dostat sama: stejný zadavatel, název a lhůta, která si neodporuje
    const jeTam = (x) => puvodni.some((u) => u.id === x.id || u.authority_ico === x.authority_ico && DT.norm(u.title) === DT.norm(x.title) && (!den(u) || !den(x) || den(u) === den(x)));
    const U = [...puvodni, ...(dopl?.ucasti ?? []).filter((x) => !jeTam(x))].map((u) => ({
      ...spol(u), res: ["vyhra", "prohra", "zruseno"].find((r) => r === (zak[u.id]?.res ?? u.vysledek)) ?? "ceka", my: cislo(u.my?.cena), wcena: cislo(u.winner_cena) || cislo(u.price_contracted),
      datum: (u.awarded || u.deadline || u.published || "").slice(0, 10), doc: DT.url(u.ceny_dok), rucne: false,
    }));
    for (const u of U) u.my ??= u.b.find((b) => b.i === MY)?.c ?? null;
    return { T, K, U, meta: { updated: raw.meta?.updated ?? "", errors: raw.meta?.errors ?? [], doplneno: dopl?.meta?.kdy ?? "" } };
  };
})(globalThis.DT ??= {});
