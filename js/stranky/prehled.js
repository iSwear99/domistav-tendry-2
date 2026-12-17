"use strict";
((DT) => {
  const { esc, dat, cs, mil, milKc, pct, zakazek, adresa, $ } = DT;
  const odkaz = (h, t) => `<a href="${esc(h)}">${t}</a>`;
  const panel = (trida, nadpis, pod, obsah, dal = "") => `<section class="panel ${trida}"><h2>${nadpis}</h2><p class="pod">${pod}</p>${obsah}${dal && `<p class="dal">${dal}</p>`}</section>`;
  const pruh = (h, nazev, dil, hodnota, tip) => `<a class="prh" href="${esc(h)}" data-tip="${esc(tip[0])}" data-tip2="${esc(tip[1])}"><span class="nm">${nazev}</span><span class="bar">${dil}</span><span class="h num">${hodnota}</span></a>`;
  const plny = (podil) => `<i class="pl" style="width:${podil * 100}%"></i>`;

  function cisla(P, dnes) {
    const letos = P.roky.find((r) => r.rok === dnes.slice(0, 4)), loni = P.roky.find((r) => r.rok === String(+dnes.slice(0, 4) - 1)), n7 = P.do7.length, na = P.aktivni.length;
    const c = (h, hodnota, popis, pod, hl) => `<a class="cislo${hl ? " hlavni" : ""}" href="${esc(h)}"><b class="num">${hodnota}</b><span>${popis}</span><small>${pod}</small></a>`;
    return `<div class="cisla">${[
      c(adresa("zakazky", "", { lhuta: "7" }), n7, `${zakazek(n7)} s lhůtou do 7 dnů`, n7 ? `nejbližší ${dat(P.do7[0].deadline)}` : "teď nic nespěchá", true),
      c(adresa("zakazky", "", { lhuta: "" }), na, `${zakazek(na)} k rozhodnutí`, "do 50 km od Hradce Králové"),
      letos ? c(adresa("ucasti", "", { rok: letos.rok }), `${letos.v} z ${letos.n}`, "řízení jsme letos vyhráli", loni ? `loni ${loni.v} z ${loni.n}` : "z veřejných dat") : c(adresa("ucasti"), "0", "rozhodnutých řízení letos", loni ? `loni vyhráno ${loni.v} z ${loni.n}` : "z veřejných dat"),
      P.medianOdstup != null ? c(adresa("ucasti", "", { res: "prohra" }), pct(P.medianOdstup), "typicky proti vítězi, když prohrajeme", `ceny známe u ${P.odstupy.length} z ${P.proher} proher`) : "",
    ].join("")}</div>`;
  }

  function reseni(P, dnes) {
    const s = P.nejblizsi.slice(0, 8);
    return panel("hlavni", "Co řešit teď", "Nejbližší lhůty zakázek k posouzení a těch, které zvažujeme", s.length ? `<div class="kratky">${s.map((t) => `<a href="${esc(adresa("zakazky", t.id))}">${DT.ramecek(t, dnes)}<span class="co"><b>${esc(t.title)}</b><small>${esc(t.authority)}</small></span><span class="kde">${DT.misto(t)}</span><span class="p num">${t.value ? milKc(t.value) : DT.nic("hodnota neuvedena")}</span></a>`).join("")}</div>` : '<p class="muted">Žádná zakázka k posouzení nemá uvedenou lhůtu.</p>',
      odkaz(adresa("zakazky", "", { lhuta: "" }), `Všech ${P.aktivni.length} otevřených zakázek`));
  }

  function lhuty(P) {
    const mx = Math.max(1, ...P.lhuty.map((l) => l.n));
    return panel("", "Kdy lhůty končí", "Počet otevřených zakázek", P.lhuty.map((l) => pruh(adresa("zakazky", "", { lhuta: l.k }), l.nazev, plny(l.n / mx), l.n, ["Lhůta " + l.nazev, `${l.n} ${zakazek(l.n)}`])).join(""));
  }
  function zmeny(P) {
    const s = P.zmeny.slice(0, 4);
    return panel("", "Co se změnilo", "Za posledních 14 dní", s.length ? `<ul class="zmeny">${s.map(({ t, z }) => `<li>${odkaz(adresa("zakazky", t.id), esc(t.title))}<small>${dat(z.date)}, ${DT.zmena(z)}</small></li>`).join("")}</ul>` : '<p class="muted">U otevřených zakázek se nic nezměnilo.</p>');
  }
  function roky(P) {
    const r = P.roky.slice(-4).reverse(), mx = Math.max(1, ...r.map((x) => x.n));
    return panel("", "Jak si vedeme", '<span class="leg"><i class="ct pl"></i>vyhráno <i class="ct"></i>nevyhráno</span>', r.map(({ rok, v, n }) => pruh(adresa("ucasti", "", { rok }), rok, (v ? plny(v / mx) : "") + (n - v ? `<i style="width:${(n - v) / mx * 100}%"></i>` : ""), `${v} z ${n}`, [rok, `vyhráno ${v}, nevyhráno ${n - v}`])).join("") || '<p class="muted">Zatím neznáme výsledek žádného řízení.</p>',
      P.sRozpoctem ? odkaz(adresa("ucasti", "", { res: "prohra", rozpocet: "1" }), `Rozpočty vítězů u našich proher (${P.sRozpoctem})`) : "") + odkaz(adresa("ceny", "", { pohled: "firmy" }), "Ceny soupeřů po položkách");
  }
  function souperi(P) {
    return panel("", "S kým soutěžíme", "Nejčastější soupeři a jejich typická cena proti naší", P.souperi.length ? `<table class="tab"><thead><tr><th>Firma</th><th class="p">Společně</th><th class="p">Vyhrála</th><th class="p">Cena</th></tr></thead><tbody>${P.souperi.slice(0, 6).map((f) => `<tr><td>${odkaz(adresa("konkurence", "", { firma: f.ico }), esc(f.n))}</td><td class="p num">${f.spolu}</td><td class="p num">${f.vyhry}</td><td class="p num" title="${f.zCen ? `Obě ceny známe u ${f.zCen} řízení` : "Obě ceny neznáme u žádného řízení"}">${f.rozdil != null ? pct(f.rozdil) : DT.nic("?")}</td></tr>`).join("")}</tbody></table>` : '<p class="muted">Zatím neznáme uchazeče žádného našeho řízení.</p>');
  }
  function trh(P) {
    const firmy = P.firmy.slice(0, 6), fm = firmy[0]?.objem || 1;
    return panel("", "Kdo v okolí vyhrává", "Zakázky za 5 až 100 mil. Kč za 12 měsíců, součet v mil. Kč", firmy.map((f) => pruh(adresa("konkurence", "", { firma: f.k, trh: 1 }), esc(f.n), plny(f.objem / fm), cs(f.objem / 1e6, 0), [f.n, `${f.pocet} ${zakazek(f.pocet)}, ${mil(f.objem)} Kč`])).join("") || '<p class="muted">Za posledních 12 měsíců neznáme žádnou zadanou zakázku.</p>',
      odkaz(adresa("konkurence", "", { pohled: "firmy" }), "Všechny vítězné firmy"));
  }

  DT.stranky.prehled = {
    nazev: "Přehled",
    kresli() {
      const { dnes, meta } = DT.stav, P = DT.prehled(DT.stav);
      $("prehled").innerHTML = `<div class="uvod"><h1>Přehled k ${dat(dnes)}</h1><span class="muted">${meta.updated ? `data z ${dat(meta.updated)}` : ""}</span><button class="tl" id="tisk">Vytisknout nebo uložit PDF</button></div>
        ${cisla(P, dnes)}<div class="mriz">${reseni(P, dnes)}<div class="vedle">${lhuty(P)}${zmeny(P)}</div></div><div class="mriz tri">${roky(P)}${souperi(P)}${trh(P)}</div>
        <p class="pozn">Účasti a ceny pocházejí jen z veřejných dat, proto nemusí být úplné. Ceny jsou bez DPH a bez dodatků ke smlouvám.${P.pomer != null ? ` Vítězná cena v okolí je typicky na ${cs(P.pomer, 0)} % předpokládané hodnoty.` : ""}</p>`;
    },
  };
})(globalThis.DT ??= {});
