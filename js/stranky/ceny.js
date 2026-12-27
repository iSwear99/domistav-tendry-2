"use strict";
/* Ceny konkurence: položky oceněných rozpočtů ze smluv v registru. Data se načtou až při otevření stránky. */
((DT) => {
  const { esc, dat, cs, kc, mil, pct, adresa, fakt, $ } = DT;
  const NAJEDNOU = 150, pole = ["cq", "cfi", "cna", "cra"];
  let C = null, PU = null, firmaAdr = "", nacita = false, chyba = false, pohled = "rozpocty", vybrana = null, limit = NAJEDNOU, cele = false;

  // ceny ÚRS jsou zvlášť: když chybí, zbytek stránky funguje dál, jen bez záložky Položky ÚRS
  const priprav = () => { C = DT.pripravCeny(DT.ROZPOCTY ?? {}); PU = DT.URS ? DT.pripravUrs(C, DT.URS) : null; if (!PU && pohled === "urs") pohled = "polozky"; };
  function nacti() {
    if (C || nacita) return;
    if (DT.ROZPOCTY) { priprav(); return; }
    nacita = true; chyba = false;
    const soubor = (src) => new Promise((ok, zle) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); zle(); }; document.head.append(s); });
    Promise.all([soubor("data/rozpocty.js"), soubor("data/urs.js").catch(() => {})]).then(() => { nacita = false; priprav(); }, () => { nacita = false; chyba = true; }).then(() => DT.prekresli());
  }
  const filtr = () => ({ q: $("cq").value.trim(), firma: $("cfi").value, nase: $("cna").value === "1", razeni: $("cra").value });
  const ix = (v) => v.toLocaleString("cs-CZ", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const klicPolozky = (g) => "p-" + DT.klicRozpoctu(g.kod + "|" + g.popis + "|" + g.mj);
  const jc = (c) => (c < 100 ? ix(c) : cs(c, 0)) + " Kč";

  const radekRozpoctu = (x) => DT.radek("rc", adresa("ceny", x.id), x.id === vybrana, [
    `<span>${dat(x.d) || DT.nic("neznámo")}</span>`,
    `<span style="min-width:0"><b class="o">${esc(x.t)}</b><small class="o">${x.nase ? '<span class="st">naše řízení</span>' : ""}${x.dod ? '<span class="st">dodatek</span>' : ""}${x.sdr ? '<span class="st">sdružení</span>' : ""}${esc(x.firma)}, ${esc(x.a)}</small></span>`,
    `<span class="p num">${x.c ? mil(x.c) : DT.nic("neuvedena")}</span>`, `<span class="p num">${x.pol.length}</span>`,
  ]);
  const radekPolozky = (g) => DT.radek("rp", adresa("ceny", klicPolozky(g)), klicPolozky(g) === vybrana, [
    `<span class="num">${esc(g.kod)}</span>`, `<span style="min-width:0"><b class="o">${esc(g.popis)}</b><small>${esc(g.mj)}</small></span>`,
    `<span class="p num">${g.v.length > 1 ? `${jc(g.min)} až ${jc(g.max)}` : jc(g.min)}</span>`, `<span class="p num">${g.v.length}×</span>`,
  ]);
  const radekUrs = (g) => DT.radek("rk", adresa("ceny", "u-" + g.kod), "u-" + g.kod === vybrana, [
    `<span style="min-width:0"><b class="dva" title="${esc(g.popis)}">${esc(g.popis)}</b><small class="num">${esc(g.kod)}, ${esc(g.mj)}</small></span>`,
    `<span class="p num">${jc(g.med)}${g.v.length > 1 ? `<small>${jc(g.min).replace(" Kč", "")} až ${jc(g.max)}</small>` : ""}</span>`, `<span class="p num">${jc(g.urs)}</span>`,
    `<span class="p num"><b class="ix">${ix(g.index)}</b></span>`, `<span class="p num">${g.v.length}×</span>`,
  ]);
  const radekFirmy = (f) => DT.radek("rf", adresa("ceny", "", { firma: f.ico }), false, [
    `<span class="num">${f.rozpoctu}</span>`, `<span style="min-width:0"><b class="o">${esc(f.n)}</b><small>IČO ${esc(f.ico)}</small></span>`,
    `<span class="p num">${cs(f.polozek, 0)}</span>`, `<span class="p num">${f.ico === DT.MY ? DT.nic("my") : f.proti != null && f.shod >= 5 ? `${pct(f.proti)}<small>${f.shod} shodných položek</small>` : DT.nic("málo shod")}</span>`,
  ]);

  function detailRozpoctu(x) {
    const strana = x.s && /\.pdf/i.test(x.u) ? `#page=${x.s[0]}` : "", ukaz = cele ? x.pol : x.pol.slice(0, 60);
    return `${DT.zpet}<h2>${esc(x.t)}</h2><p class="kdo">${esc(x.a)}</p>
      <div class="fakta">${fakt("Firma", esc(x.firma), [x.nase ? "vítěz řízení, kterého jsme se účastnili" : "", x.sdr ? `ve sdružení ${x.sdr} firem, ceny jsou společné` : ""].filter(Boolean).join(", "))}${fakt("Cena smlouvy bez DPH", x.c && kc(x.c), x.dod ? "dodatek ke smlouvě" : "")}${fakt("Uzavřeno", dat(x.d))}</div>
      <div class="odk">${DT.ven(x.u + strana, "Otevřít rozpočet", true)}<button class="tl" data-csv="${esc(x.id)}">Stáhnout tabulku pro Excel</button>${x.k ? `<a class="tl" href="${esc(adresa(x.nase ? "ucasti" : "konkurence", x.k))}">Zakázka</a>` : ""}<a class="tl" href="${esc(adresa("ceny", "", { firma: x.w }))}">Všechny rozpočty firmy</a></div>
      <p class="pozn">Položky jsou automaticky vyčtené z dokumentu, započítané jen řádky, kde množství krát cena dává uvedený součet${x.s ? `, strany ${x.s[0]} až ${x.s[1]}` : ""}. Součet ${kc(x.celkem)}${x.c ? `, to je ${cs(x.celkem / x.c * 100, 0)} % ceny smlouvy` : ""}.</p>
      <h3>Položky podle objemu (${x.pol.length})</h3><table class="tab"><thead><tr><th>Položka</th><th class="p">Množství</th><th class="p">Jedn. cena</th><th class="p">Celkem</th></tr></thead><tbody>
      ${ukaz.map((p) => `<tr><td><a href="${esc(adresa("ceny", klicPolozky(C.g[p.g])))}">${esc(p.popis)}</a><small>${esc(p.kod)}</small></td><td class="p num">${cs(p.q, 3)} ${esc(p.mj)}</td><td class="p num">${jc(p.c)}</td><td class="p num">${kc(p.celkem)}</td></tr>`).join("")}</tbody></table>
      ${x.pol.length > ukaz.length ? `<p class="prazdno"><button class="tl" data-cele>Zobrazit všech ${x.pol.length} položek</button></p>` : ""}`;
  }

  function detailPolozky(g) {
    const v = [...g.v].sort((a, b) => a.c - b.c), med = DT.median(v.map((x) => x.c));
    return `${DT.zpet}<h2>${esc(g.popis)}</h2><p class="kdo">${esc(g.kod)}, ${esc(g.mj)}</p>
      <div class="fakta">${fakt("Nejnižší", jc(v[0].c))}${fakt("Typická (medián)", jc(med), `${v.length} ${DT.sklon(v.length, "rozpočet", "rozpočty", "rozpočtů")}`)}${fakt("Nejvyšší", jc(v.at(-1).c))}</div>
      <table class="tab"><thead><tr><th>Firma a stavba</th><th class="p">Množství</th><th class="p">Jedn. cena</th><th class="p">Proti mediánu</th></tr></thead><tbody>
      ${v.map((x) => `<tr class="${x.r.w === DT.MY ? "my" : ""}"><td><a href="${esc(adresa("ceny", x.r.id))}">${esc(x.r.firma)}</a><small>${esc(x.r.t)}, ${dat(x.r.d)}</small></td><td class="p num">${cs(x.q, 3)}</td><td class="p num">${jc(x.c)}</td><td class="p num">${v.length > 1 ? pct((x.c / med - 1) * 100) : ""}</td></tr>`).join("")}</tbody></table>
      <p class="pozn">Ceny jsou z různých let a ceníkových úrovní. Porovnávejte hlavně stejné období.</p>`;
  }

  function detailUrs(g) {
    const v = [...g.v].sort((a, b) => a.c - b.c), mimo = g.mimo.filter((x) => !$("cfi").value || x.r.w === $("cfi").value), n = v.length;
    // stejná cena ve více objektech téže stavby je jeden řádek se součtem množství
    const radky = new Map();
    for (const x of v) { const k = x.r.id + "|" + x.c, y = radky.get(k); if (y) { y.q += x.q; y.krat++; } else radky.set(k, { ...x, krat: 1 }); }
    const kdo = (x, pod) => `<td><a href="${esc(adresa("ceny", x.r.id))}">${esc(x.r.firma)}</a><small>${esc(x.r.t)}, ${dat(x.r.d)}</small>${pod}</td>`;
    return `${DT.zpet}<h2>${esc(g.popis)}</h2><p class="kdo">${esc(g.kod)}, ${esc(g.mj)}</p>
      <div class="fakta">${fakt("ÚRS " + DT.URS.uroven, jc(g.urs), "za " + esc(g.mj))}${fakt("Typická (medián)", jc(g.med), n > 1 ? `${jc(g.min)} až ${jc(g.max)}` : "jediná cena")}${fakt("Index proti ÚRS", ix(g.index), pct((g.index - 1) * 100))}</div>
      <table class="tab"><thead><tr><th>Firma a stavba</th><th class="p">Množství</th><th class="p">Jedn. cena</th><th class="p">Index</th></tr></thead><tbody>
      ${[...radky.values()].map((x) => `<tr class="${x.r.w === DT.MY ? "my" : ""}">${kdo(x, "")}<td class="p num">${cs(x.q, 3)}${x.krat > 1 ? `<small>v rozpočtu ${x.krat}×</small>` : ""}</td><td class="p num">${jc(x.c)}</td><td class="p num"><b>${ix(x.c / g.urs)}</b><small>${pct((x.c / g.urs - 1) * 100)}</small></td></tr>`).join("")}</tbody></table>
      ${mimo.length ? `<h3>Nezapočítané ceny (${mimo.length})</h3><p class="pozn">Kód souhlasí, ale popis nebo jednotka v rozpočtu neodpovídá databázi ÚRS. Může jít o upravenou položku, nebo o špatně čitelné PDF.</p>
      <table class="tab"><thead><tr><th>Firma, stavba a popis v rozpočtu</th><th class="p">Důvod</th><th class="p">Jedn. cena</th></tr></thead><tbody>${mimo.map((x) => `<tr class="mimo">${kdo(x, `<small>„${esc(x.popis)}“</small>`)}<td class="p">${x.duvod}</td><td class="p num">${jc(x.c)}<small>za ${esc(x.mj)}</small></td></tr>`).join("")}</tbody></table>` : ""}
      <p class="pozn">Index je cena z rozpočtu dělená cenou ÚRS ${DT.URS.uroven}. U starších rozpočtů vychází nižší i proto, že ceny od té doby rostly.</p>`;
  }

  // firma z adresy (odkaz z Konkurence) platí i tehdy, když od ní rozpočet nemáme: seznam je pak prázdný s vysvětlením
  function nabidniFirmy(F) {
    const v = firmaAdr || $("cfi").value, chybi = v && !F.some((f) => f.ico === v) ? `<option value="${esc(v)}">IČO ${esc(v)} (0)</option>` : "";
    $("cfi").innerHTML = '<option value="">Všechny</option>' + chybi + F.map((f) => `<option value="${esc(f.ico)}">${esc(f.n)} (${f.rozpoctu})</option>`).join("");
    $("cfi").value = v; firmaAdr = "";
  }

  function kresli() {
    nacti();
    if (!C) {
      $("cse").innerHTML = `<p class="prazdno">${chyba ? 'Rozpočty se nepodařilo načíst. <button class="tl" data-znovucen>Zkusit znovu</button>' : "Načítám rozpočty…"}</p>`;
      $("cde").innerHTML = ""; $("cst").innerHTML = ""; return;
    }
    const F = DT.firmyCen(C); nabidniFirmy(F);
    const f = filtr(), R = DT.rozpocty(C, f), P = pohled === "polozky" ? DT.polozky(C, { q: f.q, firma: f.firma }) : [], Fs = F.filter((x) => !f.firma || x.ico === f.firma), urs = pohled === "urs", N = urs ? DT.polozkyUrs(PU, f) : [];
    $("crap").hidden = !urs; $("cnap").hidden = urs;
    $("cst").innerHTML = DT.zalozky([["rozpocty", "Rozpočty", R.length], ["polozky", "Položky", pohled === "polozky" ? P.length : C.g.length], ...(PU ? [["urs", "Položky ÚRS", urs ? N.length : PU.length]] : []), ["firmy", "Firmy", F.length]], pohled, "cpo");
    $("cpo2").textContent = `${C.r.length} ${DT.sklon(C.r.length, "rozpočet", "rozpočty", "rozpočtů")} z registru smluv`;
    if (urs) $("cpo2").textContent = N.length ? `Typický index ${f.firma ? "firmy" : "všech položek"} ${ix(DT.median(N.map((x) => x.index)))}, ceny ÚRS ${DT.URS.uroven}` : "";
    const firmy = pohled === "firmy", s = firmy ? Fs : urs ? N : pohled === "polozky" ? P : R;
    $("cpl").classList.toggle("sama", firmy);
    DT.$$("[data-hl=ceny]")[0].className = "r hlv " + { rozpocty: "rc", polozky: "rp", urs: "rk", firmy: "rf" }[pohled];
    DT.$$("[data-hl=ceny]")[0].innerHTML = { rozpocty: ["Uzavřeno", "Stavba a firma", "Cena", "Položek"], polozky: ["Kód", "Popis", "Jednotková cena", "Výskyt"], urs: ["Popis podle ÚRS a kód", "Jednotková cena", "ÚRS", "Index", "Výskyt"], firmy: ["Rozpočtů", "Firma", "Položek", "Proti nám"] }[pohled].map((n) => `<span>${n}</span>`).join("");
    if (!firmy && !vybrana) vybrana = s[0] ? s[0].id ?? (urs ? "u-" + s[0].kod : klicPolozky(s[0])) : null;
    const prazdno = !C.r.length ? "Oceněné rozpočty zatím nemáme. Přibývají s každým sběrem dat." : f.firma && !C.r.some((x) => x.w === f.firma) ? "Od této firmy jsme v registru smluv oceněný rozpočet nenašli. Zadavatelé rozpočty často nezveřejňují." : "Filtrům nic neodpovídá.";
    $("cse").innerHTML = s.slice(0, limit).map(firmy ? radekFirmy : urs ? radekUrs : pohled === "polozky" ? radekPolozky : radekRozpoctu).join("")
      + (s.length > limit ? `<p class="prazdno"><button class="tl" data-vic>Zobrazit dalších ${Math.min(NAJEDNOU, s.length - limit)}</button></p>` : "") || `<p class="prazdno">${prazdno}</p>`;
    const r = C.podle.get(vybrana), nu = vybrana?.startsWith("u-") ? (N.find((x) => "u-" + x.kod === vybrana) ?? DT.polozkyUrs((PU ?? []).filter((x) => "u-" + x.kod === vybrana), {})[0]) : null, g = r ? null : C.g.find((x) => klicPolozky(x) === vybrana);
    $("cde").innerHTML = r ? detailRozpoctu(r) : nu ? detailUrs(nu) : g ? detailPolozky(g) : vybrana ? `${DT.zpet}<p class="prazdno">Tento rozpočet nebo položka v datech není. Položky se možná nepodařilo vyčíst, nebo je přinese až další sběr dat.</p>` : '<p class="prazdno">Vyberte rozpočet nebo položku ze seznamu.</p>';
  }

  function stahni(id) {
    const x = C.podle.get(id), a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + DT.csv(x)], { type: "text/csv;charset=utf-8" }));
    a.download = `rozpocet-${DT.norm(x.firma).replace(/ /g, "-").slice(0, 30)}-${x.d}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  DT.stranky.ceny = {
    nazev: "Ceny konkurence", kresli, filtry: pole, zmenaFiltru: () => { limit = NAJEDNOU; },
    otevri(id, q) {
      nacti(); cele = false;
      if (id) { vybrana = id; if (id.startsWith("p-")) pohled = "polozky"; else if (id.startsWith("u-")) pohled = "urs"; else if (pohled === "firmy") pohled = "rozpocty"; }
      else if (Object.keys(q).length) { $("cfi").value = ""; $("cna").value = q.nase ?? ""; $("cq").value = q.q ?? ""; pohled = ["polozky", "urs", "firmy"].includes(q.pohled) ? q.pohled : "rozpocty"; firmaAdr = /^\d{8}$/.test(q.firma ?? "") ? q.firma : ""; vybrana = null; limit = NAJEDNOU; }
    },
    klik(d) {
      if (d.cpo) { pohled = d.cpo; vybrana = null; limit = NAJEDNOU; DT.nastavAdresu("ceny"); }
      else if ("vic" in d) limit += NAJEDNOU;
      else if ("cele" in d) cele = true;
      else if (d.csv) { stahni(d.csv); return; }
      else if ("znovucen" in d) { chyba = false; nacti(); }
      else return;
      kresli();
    },
  };
})(globalThis.DT ??= {});
