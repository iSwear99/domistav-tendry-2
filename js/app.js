"use strict";
((DT) => {
  const { $, $$, esc, adresa } = DT;
  let zdroj = null, akt = null, neulozeno = false, casovac;
  const prohlizec = (() => { try { return window.localStorage; } catch { return null; } })();
  DT.sklad = DT.uloziste(prohlizec);
  const dnesek = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

  // ── stav ──
  function prepocti() {
    const R = DT.sklad.nacti(), zajem = new Set(Object.values(R).map((r) => r.otisk?.aico).filter(Boolean));
    // archiv má tisíce ukončených zakázek; potřeba jsou jen aktivní a ty, u kterých mohlo padnout rozhodnutí
    const T = zdroj.T.filter((t) => !t.expired || R[t.id] || zajem.has(t.aico)), stavy = DT.urciStavy(T, R), { U, hotove } = DT.spojUcasti(zdroj.U, zdroj.K, T, R);
    for (const id of hotove) if (stavy.has(id)) stavy.get(id).hotovo = true;
    DT.stav = { T, K: zdroj.K, U, R, stavy, dnes: dnesek(), meta: zdroj.meta, chybi: zdroj.chybi, kopie: zdroj.kopie, souperi: new Map(DT.souperi(U).map((f) => [f.ico, f])) };
  }
  function upozorni() {
    $("upozorneni").innerHTML = DT.upozorneni({ ...DT.stav, neulozeno }).map((u) => `<div class="upoz"><span>${esc(u.text)}</span>${u.znovu ? '<button class="tl" data-znovu>Zkusit znovu</button>' : ""}${u.vic ? `<details><summary>Podrobnosti</summary><ul>${u.vic.map((v) => `<li>${esc(v)}</li>`).join("")}</ul></details>` : ""}</div>`).join("");
  }
  DT.prekresli = () => { prepocti(); DT.stranky[akt].kresli(); upozorni(); };
  DT.uloz = (ok) => { neulozeno = !ok; prepocti(); upozorni(); };
  DT.hlaska = (text, vratit) => { $("hlaska").innerHTML = `<span>${esc(text)}</span>${vratit ? "<button data-vratit>Vrátit zpět</button>" : ""}`; $("hlaska").hidden = false; clearTimeout(casovac); casovac = setTimeout(() => { $("hlaska").hidden = true; }, 6000); };

  // ── adresy ──
  DT.nastavAdresu = (s, id) => history.replaceState(null, "", adresa(s, id));
  DT.neniVDatech = (s, text) => { DT.hlaska(text); DT.nastavAdresu(s); document.body.classList.remove("vdet"); };
  DT.naOci = () => $$(`#s-${akt} .z.sel`)[0]?.scrollIntoView({ block: "nearest" });
  function jdi() {
    const { s, id, q } = DT.ctiAdresu(location.hash), st = DT.stranky[s];
    akt = s;
    for (const x of $$(".str")) x.hidden = x.id !== "s-" + s;
    for (const a of $$(".nav a")) if (a.getAttribute("href") === "#/" + s) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    document.body.classList.toggle("vdet", Boolean(id)); document.title = st.nazev + ", DOMISTAV Tendry";
    st.otevri?.(id, q); st.kresli();
    if (id) { DT.naOci(); for (const d of $$(`#s-${s} .det`)) d.scrollTop = 0; }
    $("tip").hidden = true; $("vysledky").hidden = true;
  }
  addEventListener("hashchange", () => { if (zdroj) jdi(); });

  // ── ovládání ──
  for (const st of Object.values(DT.stranky)) for (const i of st.filtry ?? []) $(i).addEventListener("input", () => { if (zdroj) { st.zmenaFiltru?.(); st.kresli(); } });
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".hledat")) $("vysledky").hidden = true;
    if (!e.target.closest("#zda")) $("zda").open = false;
    const x = e.target.closest("button,[data-skok]"); if (!x) return;
    const d = x.dataset;
    if (d.skok) {
      e.preventDefault();
      if (d.skok === "obsah") $("obsah").focus();
      else $(d.skok).scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
    }
    else if ("znovu" in d) start();
    else if (!zdroj) { if (x.id === "nastaveni") DT.hlaska("Nastavení se otevře, až se načtou data."); }
    else if (x.id === "nastaveni") DT.nastaveni.otevri();
    else if (x.closest("#okno")) DT.nastaveni.klik(d);
    else if (d.raz) { DT.prerad(d.s, d.raz); DT.stranky[akt].kresli(); $$(`#s-${akt} [data-raz=${d.raz}]`)[0]?.focus(); }
    else if ("zpet" in d) { document.body.classList.remove("vdet"); DT.nastavAdresu(akt); }
    else if ("vratit" in d) DT.stranky.zakazky.vrat();
    else if (x.id === "tisk") print();
    else DT.stranky[akt].klik?.(d);
  });
  document.addEventListener("change", (e) => {
    if (e.target.id === "nasecena") DT.stranky.zakazky.cena(e.target.value);
    if (e.target.id === "obnova" && e.target.files[0]) DT.nastaveni.soubor(e.target.files[0]);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { $("zda").open = false; $("vysledky").hidden = true; $("tip").hidden = true; }
    if (e.repeat && !e.key.startsWith("Arrow")) return;      // držená klávesa nesmí roztřídit řadu zakázek
    if (!zdroj || $("okno").open || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey || akt === "prehled") return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      const r = $$(`#s-${akt} .sez .z`), i = r.findIndex((a) => a.classList.contains("sel")), n = i < 0 ? null : r[i + (e.key === "ArrowDown" ? 1 : -1)];
      if (n) { const detail = document.body.classList.contains("vdet"); history.replaceState(null, "", (n.matches("a") ? n : n.querySelector("a")).getAttribute("href")); jdi(); document.body.classList.toggle("vdet", detail); }
      e.preventDefault();
    } else DT.stranky[akt].klavesa?.(e.key.toLowerCase());
  });

  // ── hledání v celé aplikaci ──
  $("gq").addEventListener("input", () => {
    const q = DT.norm($("gq").value), v = $("vysledky");
    if (q.length < 2 || !zdroj) { v.hidden = true; return; }
    const { T, K, U, dnes } = DT.stav, slova = q.split(" "), ma = (...t) => { const s = DT.norm(t.join(" ")); return slova.every((x) => s.includes(x)); };
    const cast = (n, a) => a.length ? `<h2>${n}</h2>${a.slice(0, 5).join("")}${a.length > 5 ? `<small style="padding:2px 8px">a další: ${a.length - 5}</small>` : ""}` : "";
    const o = (h, n, p) => `<a href="${esc(h)}">${esc(n)}<small>${esc(p)}</small></a>`;
    v.innerHTML = cast("Aktivní zakázky", T.filter((t) => DT.ziva(t, dnes) && ma(t.title, t.authority, t.misto)).map((t) => o(adresa("zakazky", t.id), t.title, t.authority)))
      + cast("Firmy", DT.firmy(K).filter((f) => ma(f.n, f.ico)).sort((a, b) => b.pocet - a.pocet).map((f) => o(adresa("konkurence", "", { firma: f.k }), f.n, `${f.pocet} ${DT.sklon(f.pocet, "výhra", "výhry", "výher")}`)))
      + cast("Moje účasti", U.filter((u) => ma(u.title, u.authority)).map((u) => o(adresa("ucasti", u.id), u.title, u.authority)))
      + cast("Zadané zakázky", K.filter((c) => ma(c.title, c.authority)).map((c) => o(adresa("konkurence", c.id), c.title, c.win || c.authority)))
      || '<p class="prazdno" style="padding:16px">Nic jsme nenašli. Zkuste kratší část názvu nebo IČO.</p>';
    v.hidden = false;
  });
  $("gq").addEventListener("focus", () => { if ($("gq").value.trim().length > 1 && $("vysledky").innerHTML) $("vysledky").hidden = false; });

  // ── popisky u grafů ──
  const tip = (e) => {
    const x = e.target.closest?.("[data-tip]"), t = $("tip");
    if (!x) { t.hidden = true; return; }
    t.innerHTML = esc(x.dataset.tip) + (x.dataset.tip2 ? `<small>${esc(x.dataset.tip2)}</small>` : ""); t.hidden = false;
    const r = x.getBoundingClientRect(), w = t.offsetWidth, h = t.offsetHeight;
    t.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + "px";
    t.style.top = (r.top - h - 8 > 4 ? r.top - h - 8 : r.bottom + 8) + "px";
  };
  document.addEventListener("mouseover", tip); document.addEventListener("focusin", tip);

  // ── vzhled ──
  const VZHLED = "dt2.vzhled";
  DT.tema = (t) => { document.documentElement.dataset.t = t; try { prohlizec.setItem(VZHLED, t); } catch { /* vzhled se jen nezapamatuje */ } };
  const ulozeny = (() => { try { return prohlizec.getItem(VZHLED); } catch { return null; } })();
  document.documentElement.dataset.t = ["dark", "light"].includes(ulozeny) ? ulozeny : matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";

  // web může zůstat otevřený přes půlnoc nebo ve více kartách
  document.addEventListener("visibilitychange", () => { if (!document.hidden && zdroj && DT.stav.dnes !== dnesek()) start(); });
  addEventListener("storage", (e) => { if (zdroj && e.key === "dt2.rozhodnuti") DT.prekresli(); });

  // ── start ──
  const nactiKopii = () => new Promise((hotovo) => {
    if (DT.KOPIE) { hotovo(DT.KOPIE); return; }
    const s = document.createElement("script");
    s.src = "data/kopie.js"; s.onload = () => hotovo(DT.KOPIE ?? null); s.onerror = () => hotovo(null); document.head.append(s);
  });
  async function start() {
    let raw, chybi = [], kopie = "";
    try { ({ raw, chybi } = await DT.stahni((...a) => fetch(...a))); } catch (e) {
      raw = await nactiKopii(); kopie = raw?.kdy ?? "";
      if (!raw) {
        if (zdroj) { DT.hlaska("Nová data se nepodařilo stáhnout."); return; }
        for (const x of $$(".str")) x.hidden = x.id !== "s-prehled";
        $("prehled").innerHTML = `<div class="prazdno"><p>Data se nepodařilo stáhnout a uložená kopie tu není. Zkontrolujte připojení k internetu.</p><p>${esc(e.message)}</p><p style="margin-top:16px"><button class="tl hl" data-znovu>Zkusit znovu</button></p></div>`;
        return;
      }
    }
    zdroj = { ...DT.preved(raw, DT.DOPLNKY), chybi, kopie };
    prepocti(); upozorni(); jdi();
  }
  start();
})(globalThis.DT ??= {});
