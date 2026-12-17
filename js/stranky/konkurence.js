"use strict";
((DT) => {
  const { esc, dat, cs, kc, mil, pct, sklon, adresa, fakt, $ } = DT;
  const NAJEDNOU = 150, pole = { q: "kq", km: "kkm", cena: "kce", obdobi: "kob", dalsi: "kdo" };
  let pohled = "zakazky", firma = null, vybrana = null, limit = NAJEDNOU;
  const nastav = (f) => { for (const [k, i] of Object.entries(pole)) $(i).value = f[k] ?? ""; };
  const filtr = () => { const f = Object.fromEntries(Object.entries(pole).map(([k, i]) => [k, $(i).value.trim()])); return { ...f, firma, ceny: f.dalsi === "ceny", rozpocet: f.dalsi === "rozpocet" }; };
  const vyber = () => DT.filtrK(DT.stav.K, filtr(), DT.stav.dnes);
  const jeICO = (k) => /^\d{6,8}$/.test(k);

  function radekFirmy(f) {
    const s = DT.stav.souperi.get(f.k);
    return DT.radek("", adresa("konkurence", "", { firma: f.k }), false, [
      `<span class="num">${f.pocet}</span>`, `<span style="min-width:0"><b class="o">${esc(f.n)}</b>${f.ico ? `<small>IČO ${esc(f.ico)}</small>` : ""}</span>`,
      `<span class="p num">${f.pomer != null ? `typicky ${cs(f.pomer, 0)} %` : DT.nic("neznámá")}</span>`, `<span class="p num">${s ? s.spolu + "×" : DT.nic("nikdy")}</span>`, `<span class="p num">${mil(f.objem)}</span>`,
    ]);
  }
  const radekZakazky = (c) => DT.radek("", adresa("konkurence", c.id), c.id === vybrana, [
    `<span>${dat(c.awarded) || DT.nic("neznámo")}</span>`,
    `<span style="min-width:0"><b class="o">${esc(c.title)}</b><small class="o">${c.pr.some((p) => p.r === 2) ? '<span class="vyh">s rozpočtem</span>, ' : ""}${c.win ? esc(c.win) : "vítěz neuveden"}</small></span>`,
    `<span class="p num">${c.price ? mil(c.price) : DT.nic("neuvedena")}</span>`, `<span class="p num">${DT.poctyNabidek(c)}</span>`, `<span class="p num">${c.km ?? DT.nic("?")}</span>`,
  ]);

  function detail(c) {
    const vitez = c.win ? `<h3>Vítěz</h3><p><a href="${esc(adresa("konkurence", "", { firma: DT.klicFirmy(c) }))}"><b>${esc(c.winv)}</b></a></p>` : "";
    return `${DT.zpet}<h2>${esc(c.title)}</h2><p class="kdo">${esc(c.authority)}</p>
      <div class="fakta">${fakt(c.est ? "Předpokládaná cena" : "Vysoutěžená cena bez DPH", c.price && kc(c.price), c.price && c.value && !c.est ? `${cs(c.price / c.value * 100, 0)} % předpokládané hodnoty` : "")}${fakt("Zadáno", dat(c.awarded))}${fakt("Vzdálenost", c.km != null && c.km + " km", c.mimo ? "zadavatel sídlí mimo okruh" : "")}</div>
      <div class="odk">${DT.tlRozpocet(c)}${DT.tlZdroj(c)}${DT.ven(c.reg, "Smlouva v registru")}${DT.tlAres(c.wico)}${DT.cenyFirmy(c.wico)}</div>${DT.poznZdroj(c)}${DT.smlouvaPozn(c)}
      ${vitez}${c.paid ? `<p class="muted">Uhrazeno ${kc(c.paid)}${c.price ? ", " + pct((c.paid / c.price - 1) * 100) + " proti smlouvě" : ""}</p>` : ""}
      ${DT.nabidky(c)}${DT.prilohy(c)}`;
  }

  function panel(a) {
    $("kfi").hidden = !firma;
    if (firma) {
      const v = DT.stav.K.filter((c) => DT.klicFirmy(c) === firma), s = DT.stav.souperi.get(firma);
      const n = v[0]?.win ?? s?.n ?? DT.stav.K.flatMap((c) => c.b).find((b) => b.i === firma)?.n ?? firma;
      $("kfi").innerHTML = `<h2>${esc(n)}</h2>${jeICO(firma) ? `<span>IČO ${firma}</span>` : ""}<span>${a.length} ${sklon(a.length, "výhra", "výhry", "výher")} ve filtru, ${v.length} celkem</span>${s ? `<span>s námi ${s.spolu}× v řízení, ${s.vyhry}× vyhrála</span>` : ""}${DT.tlAres(firma)}${a.length < v.length ? '<button class="tl" data-vsevyhry>Všechny výhry firmy</button>' : ""}<button class="tl" data-zrus>Zrušit výběr firmy</button>`;
    }
  }

  function kresli() {
    const a = vyber(), fs = DT.firmy(a), firmy = pohled === "firmy" && !firma, s = DT.serad(firmy ? fs : a, firmy ? "firmy" : "konkurence");
    $("kst").innerHTML = DT.zalozky([["zakazky", "Zadané zakázky", a.length], ["firmy", "Vítězné firmy", fs.length]], firmy ? "firmy" : "zakazky", "po");
    $("kpo").textContent = `Celkem ${mil(a.reduce((x, c) => x + (c.est ? 0 : c.price || 0), 0))} Kč bez DPH`;
    panel(a); DT.hlavicka("konkurence", firmy ? "firmy" : "konkurence"); $("kpl").classList.toggle("sama", firmy);
    if (!firmy && !s.some((c) => c.id === vybrana)) vybrana = s[0]?.id ?? null;
    const dalsi = s.length > limit ? `<p class="prazdno"><button class="tl" data-vic>Zobrazit dalších ${Math.min(NAJEDNOU, s.length - limit)}</button></p>` : "";
    $("kse").innerHTML = s.slice(0, limit).map(firmy ? radekFirmy : radekZakazky).join("") + dalsi
      || `<p class="prazdno">${firma ? "Firma v tomto výběru nic nevyhrála." : "Filtrům nic neodpovídá."} Zkuste širší cenu, období nebo vzdálenost.</p>`;
    const c = firmy ? null : DT.stav.K.find((x) => x.id === vybrana);
    $("kde").innerHTML = c ? detail(c) : '<p class="prazdno">Vyberte zakázku ze seznamu.</p>';
  }

  DT.stranky.konkurence = {
    nazev: "Konkurence", kresli, filtry: Object.values(pole), zmenaFiltru: () => { limit = NAJEDNOU; },
    otevri(id, q) {
      if (id) {
        const c = DT.stav.K.find((x) => x.id === id);
        if (!c) { DT.neniVDatech("konkurence", "Tato zakázka už v datech není."); return; }
        pohled = "zakazky"; vybrana = id;
        if (!vyber().includes(c)) { firma = null; nastav(DT.filtrK([c], DT.TRH, DT.stav.dnes).length ? DT.TRH : {}); }
        // vybraný řádek musí být v seznamu i hluboko za prvními 150
        limit = Math.max(limit, Math.ceil((DT.serad(vyber(), "konkurence").indexOf(c) + 1) / NAJEDNOU) * NAJEDNOU);
      } else if (!Object.keys(q).length) { if (firma) { firma = null; vybrana = null; limit = NAJEDNOU; nastav(DT.TRH); } }      // Zpět z výběru firmy
      else if (q.firma || q.pohled) {
        firma = q.firma ?? null;
        pohled = q.pohled === "firmy" ? "firmy" : "zakazky"; limit = NAJEDNOU; vybrana = null;
        nastav(firma && !q.trh ? {} : DT.TRH);
      }
    },
    klik(d) {
      if (d.po) { pohled = d.po; if (pohled === "firmy") firma = null; limit = NAJEDNOU; }
      else if ("zrus" in d) { firma = null; nastav(DT.TRH); vybrana = null; }
      else if ("vsevyhry" in d) { location.hash = adresa("konkurence", "", { firma }); return; }
      else if ("vic" in d) { limit += NAJEDNOU; kresli(); return; }
      else return;
      DT.nastavAdresu("konkurence"); kresli();
    },
  };
})(globalThis.DT ??= {});
