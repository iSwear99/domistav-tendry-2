"use strict";
/* Konkurence: firmy, které s námi soutěží nebo v okolí vyhrávají, a zadané zakázky.
   Stavby se mezi sebou srovnat nedají, proto se ukazuje jen rozdíl uvnitř jednoho řízení, nikdy průměr cen. */
((DT) => {
  const { esc, dat, cs, kc, mil, pct, adresa, fakt, nic, norm, MY, $ } = DT;
  const RADKU = 150, KARET = 20, pole = { q: "kq", km: "kkm", cena: "kce", obdobi: "kob", dalsi: "kdo" };
  const ZAL = [["souperi", "Naši soupeři"], ["vitezove", "Vítězové v okolí"], ["zakazky", "Zadané zakázky"]];
  let pohled = "souperi", firma = null, pevna = null, vybrana = null, limit = KARET;
  const nastav = (f) => { for (const [k, i] of Object.entries(pole)) $(i).value = f[k] ?? ""; };
  const filtr = () => { const f = Object.fromEntries(Object.entries(pole).map(([k, i]) => [k, $(i).value.trim()])); return { ...f, ceny: f.dalsi === "ceny", rozpocet: f.dalsi === "rozpocet" }; };
  const vyber = () => DT.filtrK(DT.stav.K, filtr(), DT.stav.dnes);
  const krok = () => pohled === "zakazky" ? RADKU : KARET;

  function souperi() {
    const slova = norm($("kq").value).split(" ").filter(Boolean);
    return DT.stav.souperi.filter((f) => { const t = norm([f.n, f.ico, ...f.rizeni.flatMap((x) => [x.u.title, x.u.authority])].join(" ")); return slova.every((s) => t.includes(s)); });
  }
  const karty = () => DT.serad(pohled === "souperi" ? souperi() : DT.vitezove(vyber()), pohled);

  // ── rozdíly slovy, ať je hned jasné, kdo byl levnější ──
  const slovy = (x, pod, nad, stejne) => Math.abs(x) < .05 ? stejne : `${cs(Math.abs(x))} % ${x < 0 ? pod : nad}`;
  const protiNam = (x) => slovy(x, "levnější", "dražší", "stejná cena");
  const protiOdhadu = (x) => slovy(x, "pod odhadem", "nad odhadem", "přesně odhad");
  const odhad = (c) => { const r = DT.odOdhadu(c); return r != null ? protiOdhadu(r) : nic(c.value && c.price && !c.est ? "odhad nesedí" : "bez odhadu"); };
  const druha = (c) => { const r = DT.odDruhe(c); return r != null ? slovy(r, "pod druhou", "nad nejnižší", "stejně jako druhá") : nic("druhou neznáme"); };
  const rozdil = (x) => x.rozdil != null ? protiNam(x.rozdil) : nic(x.proc);
  const kdoVyhral = ({ u, w }) => w ? "<b>vyhrála</b>" : u.res === "vyhra" ? "vyhráli jsme" : u.res === "ceka" ? nic("čeká na výsledek") : u.res === "zruseno" ? nic("řízení zrušeno") : u.win ? "vyhrála " + esc(u.win) : nic("vítěz neuveden");
  const zaPocet = (n, jedna, par, moc) => n === 1 ? "jen za 1 " + jedna : `průměr za ${n} ${DT.sklon(n, jedna, par, moc)}`;
  const zaRizeni = (n) => zaPocet(n, "řízení", "řízení", "řízení"), zaZakazky = (n) => zaPocet(n, "zakázku", "zakázky", "zakázek");

  const radky = (a, z) => `<ul class="fz">${a.slice(0, 5).map(z).join("")}</ul>`;
  const radek = (datum, h, nazev, a, b) => `<li><span class="num">${dat(datum) || nic("bez data")}</span><a href="${esc(h)}">${esc(nazev)}</a><span class="num">${a}</span><span>${b}</span></li>`;
  function karta(f) {
    const s = pohled === "souperi", sel = f.k === firma, cislo = (v, p) => `<span class="fu num"><b>${v}</b><small>${p}</small></span>`;
    const r = f.rozdil == null ? `<span class="fu">${nic("rozdíl neznáme")}</span>` : s ? cislo(protiNam(f.rozdil), "než my, " + zaRizeni(f.zCen)) : cislo(protiOdhadu(f.rozdil), zaZakazky(f.zCen));
    return `<div class="z fk${sel ? " sel" : ""}"><div class="fh"><h2><a href="${esc(adresa("konkurence", "", { firma: f.k }))}"${sel ? ' aria-current="true"' : ""}>${esc(f.n)}</a>${f.k === MY ? '<span class="nove">to jsme my</span>' : ""}</h2>
      ${s ? cislo(f.spolu + "×", "jsme se potkali") + cislo(f.vyhry + "×", "vyhrála") : cislo(f.pocet + "×", "vyhrála") + cislo(f.objem ? mil(f.objem) : nic("?"), "Kč celkem")}${r}</div>
      ${s ? radky(f.rizeni, (x) => radek(x.u.datum, adresa("ucasti", x.u.id), x.u.title, rozdil(x), kdoVyhral(x))) : radky(f.zakazky, (c) => radek(c.awarded, adresa("konkurence", c.id), c.title, odhad(c), druha(c)))}</div>`;
  }
  const radekZakazky = (c) => DT.radek("", adresa("konkurence", c.id), c.id === vybrana, [
    `<span>${dat(c.awarded) || nic("neznámo")}</span>`,
    `<span style="min-width:0"><b class="o">${esc(c.title)}</b><small class="o">${c.pr.some((p) => p.r === 2) ? '<span class="vyh">s rozpočtem</span>, ' : ""}${c.win ? esc(c.win) : "vítěz neuveden"}</small></span>`,
    `<span class="p num">${c.price ? mil(c.price) : nic("neuvedena")}</span>`, `<span class="p num">${DT.poctyNabidek(c)}</span>`, `<span class="p num">${c.km ?? nic("?")}</span>`,
  ]);

  // ── detail firmy ──
  function detailFirmy(k) {
    const f = DT.firma(k, DT.stav.souperi, DT.stav.K), s = f.s, my = k === MY, cena = (c) => c ? mil(c) : nic("neznáme");
    const tabulka = (hlavy, r) => `<table class="tab uzka"><thead><tr>${hlavy.map((h, i) => `<th${i ? ' class="p"' : ""}>${h}</th>`).join("")}</tr></thead><tbody>${r.join("")}</tbody></table>`;
    const bunka = (h, nazev, pod, b) => `<tr><td><a href="${esc(h)}">${esc(nazev)}</a><small>${pod}</small></td>${b.map((x) => `<td class="p num">${x}</td>`).join("")}</tr>`;
    return `${DT.zpet}<h2>${esc(f.n)}</h2><p class="kdo">${f.n === "IČO " + f.ico ? "Tuto firmu v datech nemáme." : f.ico ? "IČO " + f.ico : "IČO zdroj neuvádí"}</p>
      <div class="fakta ctyri">${my ? "" : fakt("S námi v řízení", (s?.spolu ?? 0) + "×", s ? `vyhrála ${s.vyhry}×` : "v našich řízeních jsme ji nenašli") + (s ? fakt("Její cena proti naší", s.rozdil != null && protiNam(s.rozdil), s.rozdil != null ? zaRizeni(s.zCen) : "obě ceny neznáme u žádného řízení") : "")}${fakt("Výhry v okolí", f.pocet + "×", f.objem ? `celkem ${mil(f.objem)} Kč bez DPH` : f.pocet ? "" : "mezi zadanými zakázkami jsme ji nenašli")}${f.pocet ? fakt("Proti odhadu zadavatele", f.rozdil != null && protiOdhadu(f.rozdil), f.rozdil != null ? zaZakazky(f.zCen) : "") : ""}</div>
      <div class="odk">${my ? `<a class="tl" href="${esc(adresa("ucasti"))}">Moje účasti</a>` : DT.cenyFirmy(f.ico, "Ceny firmy po položkách")}${DT.tlAres(f.ico)}</div>
      ${s ? `<h3>Společná řízení (${s.spolu})</h3>${tabulka(["Řízení", "Její cena", "Naše cena", "Rozdíl"], s.rizeni.map((x) => bunka(adresa("ucasti", x.u.id), x.u.title, [dat(x.u.datum), kdoVyhral(x)].filter(Boolean).join(", "), [cena(x.c), cena(x.my), x.rozdil != null ? pct(x.rozdil) : x.proc === "vyloučena" || x.proc === "odstoupila" ? nic(x.proc) : ""])))}` : ""}
      ${f.pocet ? `<h3>Výhry v okolí (${f.pocet})</h3>${tabulka(["Zakázka", "Cena", "Proti odhadu", "Proti druhé"], f.zakazky.map((c) => bunka(adresa("konkurence", c.id), c.title, [dat(c.awarded), c.wicos.length > 1 && "více vítězů", esc(c.authority)].filter(Boolean).join(", "), [c.price ? (c.est ? "asi " : "") + mil(c.price) : nic("neznáme"), DT.odOdhadu(c) != null ? pct(DT.odOdhadu(c)) : "", DT.odDruhe(c) != null ? pct(DT.odDruhe(c)) : ""])))}
      <p class="pozn">Všechny výhry z dat bez ohledu na filtry, ceny bez DPH. Odhad je předpokládaná hodnota zadavatele. Druhá je nejnižší známá nabídka jiného uchazeče; plus znamená, že vítěz nebyl nejlevnější.</p>` : ""}`;
  }

  function detailZakazky(c) {
    const vitez = c.win ? `<h3>Vítěz</h3><p><a href="${esc(adresa("konkurence", "", { firma: DT.klicFirmy(c) }))}"><b>${esc(c.winv)}</b></a></p>` : "";
    return `${DT.zpet}<h2>${esc(c.title)}</h2><p class="kdo">${esc(c.authority)}</p>
      <div class="fakta">${fakt(c.est ? "Předpokládaná cena" : "Vysoutěžená cena bez DPH", c.price && kc(c.price), c.price && c.value && !c.est ? `${cs(c.price / c.value * 100, 0)} % předpokládané hodnoty` : "")}${fakt("Zadáno", dat(c.awarded))}${fakt("Vzdálenost", c.km != null && c.km + " km", c.mimo ? "zadavatel sídlí mimo okruh" : "")}</div>
      <div class="odk">${DT.tlRozpocet(c)}${DT.tlZdroj(c)}${DT.ven(c.reg, "Smlouva v registru")}${DT.tlAres(c.wico)}${DT.cenyFirmy(c.wico)}</div>${DT.poznZdroj(c)}${DT.smlouvaPozn(c)}
      ${vitez}${c.paid ? `<p class="muted">Uhrazeno ${kc(c.paid)}${c.price ? ", " + pct((c.paid / c.price - 1) * 100) + " proti smlouvě" : ""}</p>` : ""}
      ${DT.nabidky(c)}${DT.prilohy(c)}`;
  }

  // ── pruh s našimi výsledky ──
  function pruh() {
    const { dnes } = DT.stav, V = DT.vysledky(DT.stav), rok = (r) => V.roky.find((x) => x.rok === r), letos = rok(dnes.slice(0, 4)), loni = rok(String(dnes.slice(0, 4) - 1)), roky = V.roky.slice(-4), mx = Math.max(1, ...roky.map((r) => r.n));
    const udaj = (h, v, p, pod) => { const t = `<b class="num">${v}</b><span>${p}<small>${pod}</small></span>`; return h ? `<a class="vu" href="${esc(h)}">${t}</a>` : `<div class="vu">${t}</div>`; };
    return udaj(adresa("ucasti", "", letos ? { rok: letos.rok } : undefined), letos ? `${letos.v} z ${letos.n}` : "0", letos ? "řízení jsme letos vyhráli" : "rozhodnutých řízení letos", loni ? `loni ${loni.v} z ${loni.n}` : "z veřejných dat")
      + (roky.length ? `<div class="vr"><span>Naše výhry po letech</span><div>${roky.map(({ rok, v, n }) => `<a href="${esc(adresa("ucasti", "", { rok }))}"><span class="bar" aria-hidden="true">${v ? `<i class="pl" style="width:${v / mx * 100}%"></i>` : ""}${n - v ? `<i style="width:${(n - v) / mx * 100}%"></i>` : ""}</span><small class="num"><b>${esc(rok)}</b> ${v} z ${n}</small></a>`).join("")}</div></div>` : "")
      + (V.odstup != null ? udaj(adresa("ucasti", "", { res: "prohra" }), pct(V.odstup), "proti vítězi, když prohrajeme", `typicky, ceny známe u ${V.zOdstupu} z ${V.proher} proher`) : "")
      + (V.pomer != null ? udaj("", cs(V.pomer, 0) + " %", "odhadu stojí typická výhra v okolí", `${V.zPomeru} zakázek za 12 měsíců, 5 až 100 mil. Kč`) : "");
  }

  function kresli() {
    const z = pohled === "zakazky", S = souperi(), a = vyber(), V = DT.vitezove(a), s = z ? DT.serad(a, "konkurence") : karty();
    $("kvy").innerHTML = pruh();
    const pocty = { souperi: S.length, vitezove: V.length, zakazky: a.length };
    $("kst").innerHTML = DT.zalozky(ZAL.map(([k, n]) => [k, n, pocty[k]]), pohled, "po");
    for (const i of ["kkm", "kce", "kob", "kdo"]) $(i).closest(".pole").hidden = pohled === "souperi";
    $("kpo").textContent = pohled === "souperi" ? `Rozdíl ceny známe u ${S.filter((f) => f.rozdil != null).length} z ${S.length} firem` : `Celkem ${mil(a.reduce((x, c) => x + (c.est ? 0 : c.price || 0), 0))} Kč bez DPH`;
    $("khz").hidden = !z; $("khf").hidden = z; DT.$$("[data-hl]", $("s-konkurence")).forEach((h) => { h.innerHTML = ""; });
    DT.hlavicka(z ? "konkurence" : "firmy", z ? "konkurence" : pohled);
    if (z) { if (!s.some((c) => c.id === vybrana)) vybrana = s[0]?.id ?? null; }
    else if (!(firma && firma === pevna) && !s.some((f) => f.k === firma)) firma = s[0]?.k ?? null;
    const dalsi = s.length > limit ? `<p class="prazdno"><button class="tl" data-vic>Zobrazit dalších ${Math.min(krok(), s.length - limit)}</button></p>` : "";
    const pozn = pohled === "vitezove" ? '<p class="pozn">Odhad je předpokládaná hodnota zadavatele. Druhá je nejnižší známá nabídka jiného uchazeče.</p>' : pohled === "souperi" ? '<p class="pozn">Jen z veřejných dat, proto neznáme všechny ceny. Vyloučené a odstoupené nabídky se do průměru nepočítají.</p>' : "";
    $("kse").innerHTML = s.length ? s.slice(0, limit).map(z ? radekZakazky : karta).join("") + dalsi + pozn
      : `<p class="prazdno">${pohled !== "souperi" ? "Filtrům nic neodpovídá. Zkuste širší cenu, období nebo vzdálenost." : DT.stav.souperi.length ? "Hledání nic neodpovídá. Zkuste kratší část názvu." : "Zatím neznáme uchazeče žádného našeho řízení."}</p>`;
    const c = z && DT.stav.K.find((x) => x.id === vybrana);
    $("kde").innerHTML = z ? (c ? detailZakazky(c) : '<p class="prazdno">Vyberte zakázku ze seznamu.</p>') : firma ? detailFirmy(firma) : '<p class="prazdno">Vyberte firmu ze seznamu.</p>';
  }

  // vybraný řádek musí být v seznamu i hluboko za první stránkou
  const dosah = (i) => { limit = Math.max(limit, Math.ceil((i + 1) / krok()) * krok()); };
  DT.stranky.konkurence = {
    nazev: "Konkurence", kresli, filtry: Object.values(pole), zmenaFiltru: () => { limit = krok(); pevna = null; },
    otevri(id, q) {
      if (q.pohled === "firmy") q = { ...q, pohled: "vitezove" };      // odkazy z předchozí verze
      if (id) {
        const c = DT.stav.K.find((x) => x.id === id);
        if (!c) { DT.neniVDatech("konkurence", "Tato zakázka už v datech není."); return; }
        if (pohled !== "zakazky") { pohled = "zakazky"; limit = RADKU; }
        vybrana = id;
        if (!vyber().includes(c)) nastav(DT.filtrK([c], DT.TRH, DT.stav.dnes).length ? DT.TRH : {});
        dosah(DT.serad(vyber(), "konkurence").indexOf(c));
      } else if (q.firma) {
        const je = () => pohled !== "zakazky" && karty().some((f) => f.k === q.firma);
        if (!je()) { pohled = DT.stav.souperi.some((f) => f.k === q.firma) ? "souperi" : "vitezove"; limit = KARET; if (!je()) $("kq").value = ""; }
        firma = pevna = q.firma; dosah(karty().findIndex((f) => f.k === firma));
      } else if (ZAL.some(([k]) => k === q.pohled)) { pohled = q.pohled; firma = pevna = null; limit = krok(); }
    },
    klik(d) {
      if (d.po) { pohled = d.po; firma = pevna = null; limit = krok(); DT.nastavAdresu("konkurence"); }
      else if ("vic" in d) limit += krok();
      else return;
      kresli();
    },
  };
})(globalThis.DT ??= {});
