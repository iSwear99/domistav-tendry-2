"use strict";
/* Prvky společné všem stránkám. Každý text z dat jde do HTML přes esc. */
((DT) => {
  const { esc, dat, dnu, kc, pct, sklon, MY } = DT;
  DT.stranky = {};
  DT.$ = (i) => document.getElementById(i);
  DT.$$ = (s, r = document) => [...r.querySelectorAll(s)];
  const NK = DT.NK = '<span class="sr"> (otevře se v nové kartě)</span>';
  DT.ven = (u, text, hlavni) => u ? `<a class="tl${hlavni ? " hl" : ""}" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${text}${NK}</a>` : "";
  DT.tlZdroj = (x) => DT.ven(x.url, x.jenProfil ? "Profil zadavatele" : "Otevřít zakázku");
  DT.poznZdroj = (x) => !x.url ? '<p class="pozn">Odkaz na zakázku zdroj neuvádí.</p>' : x.jenProfil ? '<p class="pozn">Přímý odkaz na zakázku zdroj neuvádí. Na profilu ji najdete podle názvu.</p>' : "";
  DT.tlAres = (i) => /^\d{6,8}$/.test(i) ? DT.ven("https://ares.gov.cz/ekonomicke-subjekty?ico=" + i, "Firma v ARES") : "";
  DT.nic = (s) => `<span class="muted">${s}</span>`;
  DT.fakt = (n, v, p = "") => `<div><span>${n}</span><b class="${v ? "" : "nic"}">${v || "neuvedeno"}</b>${p && `<p>${p}</p>`}</div>`;
  DT.zpet = '<button class="tl zpet" data-zpet>Zpět na seznam</button>';
  DT.zakazek = (n) => sklon(n, "zakázka", "zakázky", "zakázek");
  DT.dnuText = (d) => `${d} ${sklon(d, "den", "dny", "dnů")}`;
  DT.misto = (t) => {
    const km = t.km != null ? t.km + " km" : t.far ? "mimo okruh" : "vzdálenost neznámá";
    return t.misto ? `<span class="o">${esc(t.misto)}</span><small>${km}</small>` : t.km != null ? `<span>${km}</span>` : DT.nic("neurčeno");
  };

  // rámeček s počtem dnů do lhůty, stejný pro všechny zakázky
  DT.ramecek = (t, dnes) => {
    const d = dnu(t.deadline, dnes), ozn = DT.oznaceni(t, dnes), stari = -(dnu(t.published, dnes) ?? 0);
    if (d == null) return `<span class="dny bez">?<small>lhůta neuvedena</small>${ozn ? "<small>neaktivní</small>" : t.published ? `<small class="${stari > 60 ? "stare" : ""}">vyhl. ${dat(t.published)}</small>` : ""}</span>`;
    if (ozn) return `<span class="dny bez">${dat(t.deadline)}<small>${d < 0 ? "po lhůtě" : "neaktivní"}</small></span>`;
    return `<span class="dny${d <= 7 ? " brzy" : ""}">${d === 0 ? "dnes" : d + " d"}<small>do ${dat(t.deadline)}</small></span>`;
  };

  // ── řazení: hlavička je řada tlačítek, hodnoty bez údaje jdou vždy na konec ──
  const HL = {
    zakazky: [["lhuta", "Lhůta"], ["nazev", "Název"], ["km", "Vzdálenost"], ["cena", "Hodnota"], ["vyhl", "Vyhlášeno"]],
    konkurence: [["datum", "Zadáno"], ["nazev", "Zakázka a vítěz"], ["cena", "Cena"], ["nabidky", "Nabídky"], ["km", "Km"]],
    souperi: [["spolu", "Společná řízení"], ["nazev", "Firma"], ["vyhry", "Výhry"], ["rozdil", "Rozdíl ceny"]],
    vitezove: [["pocet", "Výhry"], ["nazev", "Firma"], ["objem", "Objem"], ["rozdil", "Proti odhadu"]],
    ucasti: [["datum", "Datum"], ["nazev", "Zakázka"], ["cena", "Cena"], ["nabidky", "Nabídky"]],
  };
  const HOD = {
    lhuta: (t) => t.deadline, nazev: (t) => t.title ?? t.n, cena: (t) => "wcena" in t ? t.wcena : "price" in t ? t.price : t.value, km: (t) => t.km, vyhl: (t) => t.published || null,
    datum: (t) => t.awarded || t.datum || null, nabidky: (c) => c.ceny || null, pocet: (f) => f.pocet, objem: (f) => f.objem, spolu: (f) => f.spolu, vyhry: (f) => f.vyhry, rozdil: (f) => f.rozdil,
  };
  const ODSHORA = ["cena", "objem", "pocet", "datum", "nabidky", "spolu", "vyhry", "vyhl", "lhuta"];
  const raz = { zakazky: ["lhuta", -1], konkurence: ["datum", -1], souperi: ["spolu", -1], vitezove: ["objem", -1], ucasti: ["datum", -1] };
  // nové zakázky mívají nejdelší lhůtu; kde lhůta chybí, řadí se sestupně, jako by byla měsíc po vyhlášení
  const lhutaOdhad = (t) => t.deadline ?? (DT.jeDatum(t.published) ? DT.posunDny(t.published, 30) : null);
  DT.serad = (a, s) => {
    const [k, d] = raz[s], f = k === "lhuta" && d < 0 ? lhutaOdhad : HOD[k];
    return [...a].sort((x, y) => { const p = f(x), q = f(y); return p == null || q == null ? (p == null) - (q == null) : d * (typeof p === "string" ? p.localeCompare(q, "cs") : p - q); });
  };
  DT.prerad = (s, k) => { if (raz[s][0] === k) raz[s][1] *= -1; else raz[s] = [k, ODSHORA.includes(k) ? -1 : 1]; };
  DT.hlavicka = (s, kl = s) => {
    DT.$$(`[data-hl=${s}]`)[0].innerHTML = HL[kl].map(([k, n]) => {
      const on = raz[kl][0] === k, nahoru = raz[kl][1] > 0;
      return `<button data-raz="${k}" data-s="${kl}" class="${on ? "on" : ""}" title="Seřadit podle sloupce ${n}">${n}${on ? `<span aria-hidden="true"> ${nahoru ? "↑" : "↓"}</span><span class="sr">, řazeno ${nahoru ? "vzestupně" : "sestupně"}</span>` : ""}</button>`;
    }).join("");
  };
  DT.radek = (tr, href, sel, bunky) => `<a class="r z ${tr}${sel ? " sel" : ""}"${sel ? ' aria-current="true"' : ""} href="${esc(href)}">${bunky.join("")}</a>`;
  DT.zalozky = (seznam, vybrana, attr) => seznam.map(([k, n, p]) => `<button data-${attr}="${k}" class="${k === vybrana ? "on" : ""}" aria-pressed="${k === vybrana}">${n}<b>${p}</b></button>`).join("");

  // ── kóta lhůty: celá čára je doba od vyhlášení do lhůty, plná část to, co zbývá ──
  DT.kotaLhuty = (t, dnes) => {
    const d = dnu(t.deadline, dnes), od = dnu(t.published, dnes);
    if (d == null || d < 0 || od == null || od > 0 || d - od < 1) return "";
    const text = d === 0 ? "lhůta končí dnes" : `${sklon(d, "zbývá", "zbývají", "zbývá")} ${DT.dnuText(d)} z ${d - od}`;
    return `<div class="lhuta${d <= 7 ? " brzy" : ""}"><p class="zb" style="max-width:none">${text}</p><div class="cara" aria-hidden="true"><i class="ub" style="flex:${-od}"></i><i class="kota" style="flex:${d}"></i></div><div class="kr"><span>vyhlášeno ${dat(t.published)}</span><span>lhůta ${dat(t.deadline)}</span></div></div>`;
  };

  // ── nabídky uchazečů ──
  DT.poctyNabidek = (x) => !x.b.length ? DT.nic("?") : `<span class="${x.ceny ? "" : "muted"}" title="Zveřejněné ceny a počet uchazečů">${x.ceny} z ${x.b.length}</span>`;
  DT.nabidky = (x) => {
    if (!x.b.length) return "";
    const ven = (b) => b.v || b.o, cena = x.wcena ?? (x.est ? null : x.price), vitez = (b) => DT.jeVitez(x, b);
    const bs = DT.cenyNabidek(x).sort((a, b) => (a.c ?? Infinity) - (b.c ?? Infinity) || 0);
    const radky = bs.map((b) => `<tr class="${b.i === MY ? "my" : ven(b) ? "mimo" : ""}"><td>${b.i && b.i !== MY ? `<a href="${esc(DT.adresa("konkurence", "", { firma: b.i }))}">${esc(b.n)}</a>` : `<b>${esc(b.n)}</b>`}${ven(b) ? `<small>${b.o ? "odstoupila" : "vyloučena"}${b.d && b.d !== "Ostatní" ? ": " + esc(b.d) : ""}</small>` : b.smluvni ? "<small>cena ze smlouvy</small>" : ""}</td><td class="p num">${b.c != null ? kc(b.c) : DT.nic("nezveřejněna")}</td><td class="p num">${vitez(b) ? '<b class="vyh">vítěz</b>' : b.c != null && cena ? pct((b.c / cena - 1) * 100) : ""}</td></tr>`).join("");
    const zeZpravy = bs.some((b) => b.z), dok = x.cu || x.doc;
    const odkud = zeZpravy ? `Část cen je automaticky vyčtená z dokumentů řízení, ověřte je.${dok ? ` <a href="${esc(dok)}" target="_blank" rel="noopener noreferrer">Otevřít dokument${NK}</a>` : ""}`
      : x.cz && x.ceny ? `Ceny zveřejnil ${x.cz === "NEN" ? "portál NEN" : "zadavatel na svém profilu"}.${x.cu && (x.cz === "NEN" || x.cz === "písemná zpráva") ? ` <a href="${esc(x.cu)}" target="_blank" rel="noopener noreferrer">${x.cz === "NEN" ? "Výsledek na NEN" : "Písemná zpráva na profilu"}${NK}</a>` : ""}`
      : !x.ceny ? "Ceny nabídek zadavatel ve strojově čitelné podobě nezveřejnil." : "";
    return `<h3>Uchazeči (${bs.length})</h3><table class="tab"><thead><tr><th>Firma</th><th class="p">Nabídka bez DPH</th><th class="p">Proti vítězi</th></tr></thead><tbody>${radky}</tbody></table>${odkud && `<p class="pozn">${odkud}</p>`}`;
  };

  // ── smlouva a přílohy: rozpočet vítěze jde první ──
  const stranou = (p) => p.s && /\.pdf|document|stazenisouboru|download/i.test(p.u) ? p.u + "#page=" + p.s[0] : p.u;
  DT.tlRozpocet = (x) => { const p = x.pr.find((q) => q.r === 2); return p ? DT.ven(stranou(p), "Rozpočet vítěze", true) : ""; };
  DT.prilohy = (x) => {
    const r = x.pr.filter((p) => p.r), popis = (p) => p.r === 2 ? `<b class="roz">položkový rozpočet</b>${p.s ? `, ${p.s[0] === p.s[1] ? "strana " + p.s[0] : `strany ${p.s[0]} až ${p.s[1]}`}` : ""}${p.p ? `, asi ${p.p} položek` : ""}` : p.r ? "<b>podle názvu rozpočet nebo výkaz</b>" : "";
    if (!x.pr.length) return x.reg ? '<h3>Rozpočet vítěze</h3><p class="muted">Přílohy smlouvy zatím nemáme načtené. Smlouvu otevřete v registru.</p>' : "";
    const po = (p) => p.pol ? `, <a href="${esc(DT.adresa("ceny", DT.klicRozpoctu(p.u)))}">po položkách</a>` : "";
    return `<h3>Smlouva a přílohy (${x.pr.length})</h3><ul>${x.pr.map((p) => `<li><a href="${esc(stranou(p))}" target="_blank" rel="noopener noreferrer">${esc(p.n)}${NK}</a>${p.r ? ", " + popis(p) : ""}${p.d ? " (dodatek)" : ""}${po(p)}</li>`).join("")}</ul>${r.length ? "" : '<p class="pozn">Rozpočet jsme v přílohách nenašli. Zadavatel ho nepřiložil, skryl jako obchodní tajemství, nebo jde o naskenovaný dokument.</p>'}`;
  };
  DT.cenyFirmy = (ico, text = "Ceny vítěze z jeho rozpočtů") => /^\d{8}$/.test(ico) && ico !== MY ? `<a class="tl" href="${esc(DT.adresa("ceny", "", { firma: ico }))}">${text}</a>` : "";
  DT.smlouvaPozn = (x) => x.low && x.reg ? '<p class="pozn">Smlouva je přiřazená jen podle firmy a data, cena nesedí přesně. Ověřte ji.</p>' : "";
})(globalThis.DT ??= {});
