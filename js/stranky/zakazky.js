"use strict";
((DT) => {
  const { esc, dat, cas, dnu, kc, mil, adresa, fakt, $ } = DT;
  const ZAL = [["otevrene", "Otevřené"], ["nove", "K posouzení"], ["zvazuji", "Zvažujeme"], ["podano", "Nabídka podána"], ["skryte", "Skryli jsme"], ["ai", "Vyřazené AI"]];
  const PRAZDNE = {
    otevrene: "Žádná aktivní zakázka teď nečeká na rozhodnutí. Další přibudou s novými daty.", nove: "Všechny aktivní zakázky jste už roztřídili. Další přibudou s novými daty.",
    zvazuji: "Zatím nic nezvažujete. V záložce K posouzení vyberte zakázku a stiskněte Z.", podano: "Žádná podaná nabídka nečeká na výsledek. V detailu zakázky stiskněte P.",
    skryte: "Žádnou aktivní zakázku jste neskryli.", ai: "AI teď žádnou zakázku nevyřadila.",
  };
  const AI = { ano: "AI doporučuje", nejisto: "AI si není jistá", ne: "AI vyřadila" };
  const ZDROJ_MISTA = { zadavatel: "podle zadavatele", "název zakázky": "podle názvu zakázky", "sídlo zadavatele": "podle sídla zadavatele", "kraj ze zdroje": "zdroj uvádí jen kraj" };
  const MINULY = { zvazuji: "jste zvažovali", podano: "jste označili jako podanou nabídku", skryte: "jste skryli" };
  const pole = { q: "zq", km: "zkm", lhuta: "zlh", hodnota: "zho", druh: "zdr", ai: "zai" };
  let tab = "otevrene", vybrana = null, zpetne = null, pevna = null;

  const filtr = () => Object.fromEntries(Object.entries(pole).map(([k, i]) => [k, $(i).value.trim()]));
  const vycisti = () => { for (const [k, i] of Object.entries(pole)) $(i).value = k === "km" ? "50" : ""; };
  const vZalozce = (k) => DT.zalozka(DT.stav.T, DT.stav.stavy, k, DT.stav.dnes);
  const seznam = () => DT.serad(DT.filtrZ(vZalozce(tab), filtr(), DT.stav.dnes), "zakazky");
  const najdi = (id) => DT.stav.T.find((t) => t.id === id);
  DT.zmena = (z) => `${esc(z.label.toLowerCase())} ${DT.hod(z.old)} → <b>${DT.hod(z.new)}</b>`;

  const IKONY = {
    zvazuji: ["Zvažujeme", '<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1.1 5.9-5.3-2.9-5.3 2.9 1.1-5.9L3.5 9.7l5.9-.8z"/>'],
    podano: ["Nabídka podána", '<path d="M3.5 5.5h17v13h-17z"/><path d="m4 6.5 8 6.5 8-6.5"/>'],
    skryte: ["Skrýt", '<circle cx="12" cy="12" r="8.5"/><path d="m6 6 12 12"/>'],
  };
  const tlacitka = (t, st) => Object.entries(IKONY).map(([k, [n, cesta]]) => `<button class="ik" data-do="${st === k ? "nove" : k}" data-id="${esc(t.id)}" aria-pressed="${st === k}" aria-label="${n}: ${esc(t.title)}" title="${st === k ? "Vrátit k posouzení" : n}"><svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true">${cesta}</svg></button>`).join("");

  const PUVOD = { stranka: "ze stránky zakázky", registr: "z registru veřejných zakázek", ted: "z evropského věstníku TED", nen: "z NEN", dokumentace: "ze zadávací dokumentace" };
  const hodnotaRadku = (t) => {
    const dve = (b, m) => `<b>${b}</b><small>${m}</small>`;
    if (t.value) return dve(DT.cs(t.value, 0), "Kč bez DPH");
    if (t.hmax) return dve("do " + mil(t.hmax), "nejvyšší cena");
    if (t.hmin) return dve("od " + mil(t.hmin), "odhad z jistoty");
    if (t.hlim) return `<small>neuvedena, <br>limit ${DT.cs(t.hlim / 1e6, 0)} mil.</small>`;
    return t.hn ? "<small>hodnotu <br>nezveřejnili</small>" : "<small>hodnota <br>neuvedena</small>";
  };
  const hodnotaDetailu = (t) => {
    if (t.value) return [kc(t.value), t.hz ? (t.hu ? `<a href="${esc(t.hu)}" target="_blank" rel="noopener noreferrer">${PUVOD[t.hz]}</a>` : PUVOD[t.hz] ?? "") : ""];
    if (t.hmax) return ["nejvýš " + kc(t.hmax), "Nejvyšší přípustná nabídková cena podle zadávací dokumentace, hodnotu zadavatel neuvádí"];
    if (t.hmin) return ["od " + mil(t.hmin) + " Kč", "Náš odhad: jistota smí být ze zákona nejvýš 2 % hodnoty"];
    if (t.hlim) return ["", `Zadavatel ji neuvádí. Zakázka malého rozsahu smí mít nejvýš ${DT.cs(t.hlim / 1e6, 0)} mil. Kč`];
    return ["", t.hn ? "Zadavatel v registru uvedl, že ji nezveřejní" : ""];
  };

  function radek(t) {
    const { dnes, stavy } = DT.stav, zmena = t.lhp || t.zmeny.some((z) => z.date >= DT.posunDny(dnes, -7)), sel = t.id === vybrana;
    const misto = [esc(t.misto), t.km != null ? `~${t.km} km` : t.far ? "mimo okruh" : ""].filter(Boolean).join(" ");
    const st = (kl, x) => `<span class="st ${kl}">${x}</span>`;
    const stitky = [t.kind && st(t.kind === "VZ" ? "plny" : "modry", t.kind === "VZ" ? "VZ" : "malý rozsah"), misto ? st(t.km != null ? "plny" : "", misto) : st("", "poloha neurčena"),
      t.proh && dnu(t.proh, dnes) >= 0 && st("pozor", "prohlídka " + dat(t.proh)), ...t.cpv.slice(0, 2).map((c) => st("cpv", "CPV " + esc(c)))].filter(Boolean).join("");
    return `<div class="z zr${sel ? " sel" : ""}"><div class="hlava"><h2><a href="${esc(adresa("zakazky", t.id))}"${sel ? ' aria-current="true"' : ""}>${esc(t.title)}</a>${t.published >= DT.posunDny(dnes, -2) ? '<span class="nove">nové</span>' : ""}${zmena ? '<span class="nove zm">změna</span>' : ""}</h2><p>${esc(t.authority)}</p><div class="stitky">${stitky}</div></div>
      <span class="hodnota num">${hodnotaRadku(t)}</span>${DT.ramecek(t, dnes)}<span class="rakce">${tlacitka(t, stavy.get(t.id).stav)}</span></div>`;
  }

  function detail(t) {
    const { dnes, stavy, K } = DT.stav, s = stavy.get(t.id), d = dnu(t.deadline, dnes), kota = DT.kotaLhuty(t, dnes), ozn = DT.oznaceni(t, dnes);
    const zk = K.filter((c) => c.aico && c.aico === t.aico && c.win).sort((a, b) => b.awarded.localeCompare(a.awarded));
    const uLhuty = [cas(t.deadline) && "v " + cas(t.deadline), ozn || (d != null && !kota ? (d === 0 ? "končí dnes" : "za " + DT.dnuText(d)) : ""), t.lhp && "posunuto z " + dat(t.lhp)].filter(Boolean).join(", ");
    const uMista = t.misto ? [t.km != null ? t.km + " km od Hradce Králové" : t.far ? "mimo okruh 50 km" : "vzdálenost neznámá", ZDROJ_MISTA[t.mz]].filter(Boolean).join(", ") : "";
    const uProhl = t.proh ? [cas(t.proh) && "v " + cas(t.proh), dnu(t.proh, dnes) < 0 ? "už proběhla" : ""].filter(Boolean).join(", ") : "";
    const druh = t.kind === "VZ" ? "Zákonná zakázka" : t.kind ? "Zakázka malého rozsahu" : "";
    return `${DT.zpet}<h2>${esc(t.title)}</h2><p class="kdo">${esc(t.authority)}</p>
      <div class="fakta ctyri">${fakt("Lhůta pro nabídky", dat(t.deadline), uLhuty)}${fakt("Předpokládaná hodnota bez DPH", ...hodnotaDetailu(t))}${fakt("Místo", esc(t.misto) || (t.km != null ? t.km + " km" : ""), uMista || (t.km != null ? "od Hradce Králové" : ""))}${fakt("Prohlídka místa", dat(t.proh), uProhl)}</div>
      ${kota}${s.stav === "podano" ? `<div class="pole cena"><label for="nasecena">Naše cena v Kč bez DPH (nepovinné)</label><input id="nasecena" inputmode="numeric" autocomplete="off" value="${s.rozhodnuti.cena ? DT.cs(s.rozhodnuti.cena, 0) : ""}"></div>` : ""}
      ${s.drive ? `<p class="pozn" style="margin:0 0 18px">Zakázku stejného názvu ${MINULY[s.drive.stav]} ${dat(new Date(s.drive.ts).toISOString())}. Tahle je vypsaná znovu.</p>` : ""}
      <div class="odk">${DT.tlZdroj(t)}${DT.ven(t.doc, "Zadávací dokumentace")}</div>${DT.poznZdroj(t)}
      ${t.place && t.place !== t.misto ? `<h3>Místo plnění podle zadavatele</h3><p>${esc(t.place)}</p>` : ""}
      ${t.predmet ? `<h3>Předmět</h3><p>${esc(t.predmet)}</p>` : ""}
      ${t.zmeny.length ? `<h3>Změny</h3><ul>${t.zmeny.map((z) => `<li>${dat(z.date)} ${DT.zmena(z)}</li>`).join("")}</ul>` : ""}
      ${zk.length ? `<h3>Kdo u tohoto zadavatele vyhrával (${zk.length})</h3><table class="tab"><tbody>${zk.slice(0, 5).map((c) => `<tr><td><a href="${esc(adresa("konkurence", c.id))}">${esc(c.win)}</a><small>${esc(c.title)}</small></td><td class="p num">${c.price ? mil(c.price) : ""}</td></tr>`).join("")}</tbody></table>` : ""}
      <h3>Další údaje</h3><p class="muted">${[druh, t.published && "vyhlášeno " + dat(t.published), t.cpv.length && "CPV " + t.cpv.map(esc).join(", ")].filter(Boolean).join(", ")}</p>
      ${AI[t.ai] ? `<details class="hodn"><summary>Hodnocení AI</summary><p><b>${AI[t.ai]}.</b> ${esc(t.duvod)}</p></details>` : ""}`;
  }

  function akce(t) {
    const st = DT.stav.stavy.get(t.id).stav, b = (k, n, kl, hl) => `<button class="tl${hl ? " hl" : ""}" data-do="${k}">${n}${kl ? `<kbd>${kl}</kbd>` : ""}</button>`;
    if (st === "nove") return b("zvazuji", "Zvažujeme", "Z", true) + b("podano", "Nabídka podána", "P") + b("skryte", "Skrýt", "S");
    if (st === "zvazuji") return b("podano", "Nabídka podána", "P", true) + b("nove", "Vrátit k posouzení") + b("skryte", "Skrýt", "S");
    return b("nove", "Vrátit k posouzení", "", true) + (st === "podano" ? "" : b("zvazuji", "Zvažujeme", "Z"));
  }

  function kresli() {
    const s = seznam(), vse = vZalozce(tab).length;
    // výslovně otevřená zakázka zůstane v detailu, i když do seznamu nepatří (skrytá, po lhůtě)
    if (!s.some((t) => t.id === vybrana) && !(vybrana === pevna && najdi(vybrana))) vybrana = s[0]?.id ?? null;
    $("zst").innerHTML = DT.zalozky(ZAL.map(([k, n]) => [k, n, vZalozce(k).length]), tab, "zt");
    DT.hlavicka("zakazky"); $("zpo").textContent = `Zobrazeno ${s.length} z ${vse}`;
    const dalsi = ["zdr", "zai"].filter((i) => $(i).value).length;
    DT.$$("#zda summary")[0].textContent = "Další filtry" + (dalsi ? ` (${dalsi})` : "");
    $("zse").innerHTML = s.map(radek).join("") || `<p class="prazdno">${vse ? "Filtrům nic neodpovídá. Zkuste některý uvolnit." : PRAZDNE[tab]}</p>`;
    const t = najdi(vybrana); $("zak").hidden = !t;
    $("zde").innerHTML = t ? detail(t) : '<p class="prazdno">Vyberte zakázku ze seznamu.</p>'; $("zak").innerHTML = t ? akce(t) : "";
  }

  function proved(kam, id = vybrana) {
    const t = najdi(id); if (!t || DT.stav.stavy.get(t.id).stav === kam) return;
    const s = seznam(), i = s.indexOf(t), dal = s[i + 1] ?? s[i - 1], puvodni = DT.stav.stavy.get(t.id).rozhodnuti;
    zpetne = { id: t.id, r: DT.stav.R[t.id] ?? null, tab };
    const ulozeno = DT.sklad.zapis(t.id, { stav: kam, ts: Date.now(), cena: puvodni?.cena ?? null, otisk: DT.otisk(t) });
    DT.uloz(ulozeno); if (!ulozeno) { kresli(); return; }
    if (id === vybrana) vybrana = dal?.id ?? null; pevna = null; document.body.classList.remove("vdet");
    // na telefonu se detail otevře až klepnutím; adresa s číslem by klepnutí na tutéž zakázku spolkla
    DT.nastavAdresu("zakazky", matchMedia("(max-width: 900px)").matches ? null : vybrana); kresli(); DT.naOci();
    DT.hlaska(`Přesunuto do „${ZAL.find(([k]) => k === kam)[1]}“`, true);
  }

  DT.stranky.zakazky = {
    nazev: "Zakázky", kresli, filtry: Object.values(pole),
    otevri(id, q) {
      if (id) {
        const t = najdi(id);
        if (!t) { DT.neniVDatech("zakazky", "Tato zakázka už v datech není."); return; }
        const sedi = () => seznam().includes(t);
        if (!(tab === "otevrene" && sedi())) tab = DT.stav.stavy.get(id).stav;
        vybrana = pevna = id;
        if (!sedi()) vycisti();
        if (!sedi()) $("zkm").value = "";
      } else if ("lhuta" in q) { vycisti(); tab = "otevrene"; $("zlh").value = q.lhuta; vybrana = null; }
    },
    klik(d) {
      if (d.zt) { tab = d.zt; vybrana = pevna = null; DT.nastavAdresu("zakazky"); kresli(); }
      else if (d.do) proved(d.do, d.id);
    },
    vrat() {
      if (!zpetne) return;
      DT.uloz(DT.sklad.vrat(zpetne.id, zpetne.r)); tab = zpetne.tab; vybrana = zpetne.id; zpetne = null; $("hlaska").hidden = true;
      DT.prekresli(); DT.naOci();
    },
    klavesa(k) { const kam = { z: "zvazuji", s: "skryte", p: "podano" }[k]; if (kam && DT.$$(`#zak [data-do=${kam}]`).length) proved(kam); },
    cena(text) {
      const s = DT.stav.stavy.get(vybrana), n = DT.ctiCenu(text);
      if (s?.stav !== "podano") return;
      if (text.trim() && !n) { DT.hlaska("Cenu se nepodařilo přečíst. Napište ji číslem, třeba 12 500 000 nebo 12,5 mil."); return; }
      DT.uloz(DT.sklad.zapis(vybrana, { ...s.rozhodnuti, ts: Date.now(), cena: n, otisk: DT.otisk(najdi(vybrana)) })); kresli();
      DT.hlaska(n ? "Naše cena je uložená, nabídku najdete v Moje účasti." : "Cena smazána.");
    },
  };
})(globalThis.DT ??= {});
