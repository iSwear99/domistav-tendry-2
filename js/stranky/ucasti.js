"use strict";
((DT) => {
  const { esc, dat, cs, kc, mil, pct, adresa, fakt, $ } = DT;
  const RES = { vyhra: ["Vyhráno", "plny"], prohra: ["Nevyhráno", ""], ceka: ["Výsledek nezveřejněn", ""], zruseno: ["Řízení zrušeno", ""] };
  const ZAL = [["", "Vše"], ["vyhra", "Vyhráno"], ["prohra", "Nevyhráno"], ["ceka", "Čeká na výsledek"], ["zruseno", "Zrušeno"]];
  let tab = "", vybrana = null;
  const vyber = (res) => DT.filtrU(DT.stav.U, { q: $("uq").value.trim(), rok: $("uro").value, rozpocet: $("udo").value, res });

  function radek(u) {
    const [n, tr] = RES[u.res], o = DT.odstup(u);
    return DT.radek("ru", adresa("ucasti", u.id), u.id === vybrana, [
      `<span>${dat(u.datum) || DT.nic("neznámo")}</span>`,
      `<span style="min-width:0"><b class="o">${esc(u.title)}</b><small class="o"><span class="st ${tr}">${n}</span>${[u.res === "prohra" && u.win && "vítěz " + esc(u.win), o != null && "my " + pct(o), u.pr.some((p) => p.r) && '<b class="roz">rozpočet</b>', u.rucne && "zadáno ručně"].filter(Boolean).join(", ")}</small></span>`,
      `<span class="p num">${u.wcena ? mil(u.wcena) : DT.nic(u.res === "ceka" ? "čeká" : u.res === "zruseno" ? "zrušeno" : "neuvedena")}</span>`, `<span class="p num">${DT.poctyNabidek(u)}</span>`,
    ]);
  }

  function detail(u) {
    const o = DT.odstup(u);
    return `${DT.zpet}<h2>${esc(u.title)}</h2><p class="kdo">${esc(u.authority)}</p>
      <div class="fakta">${fakt("Výsledek", RES[u.res][0], u.res === "prohra" ? esc(u.win) : "")}${fakt("Vítězná cena bez DPH", u.wcena && kc(u.wcena), u.wcena && u.value ? `${cs(u.wcena / u.value * 100, 0)} % předpokládané hodnoty` : "")}${fakt("Naše nabídka", u.my && kc(u.my), [o != null && pct(o) + " proti vítězi", u.rucne && "zadáno ručně"].filter(Boolean).join(", "))}</div>
      <div class="odk">${u.res === "prohra" ? DT.tlRozpocet(u) + DT.cenyFirmy(u.wico) : ""}${DT.tlZdroj(u)}${DT.ven(u.reg, "Smlouva v registru")}</div>${DT.poznZdroj(u)}${DT.smlouvaPozn(u)}${DT.nabidky(u)}${DT.prilohy(u)}`;
  }

  function nabidniRoky(rok) {
    const roky = [...new Set(DT.stav.U.map((u) => u.datum.slice(0, 4)))].filter(Boolean).sort().reverse();
    $("uro").innerHTML = '<option value="">Všechny</option>' + roky.map((r) => `<option${r === rok ? " selected" : ""}>${esc(r)}</option>`).join("");
  }

  function kresli() {
    nabidniRoky($("uro").value);
    const s = DT.serad(vyber(tab), "ucasti"), v = vyber("vyhra"), roz = v.length + vyber("prohra").length;
    if (!s.some((u) => u.id === vybrana)) vybrana = s[0]?.id ?? null;
    $("ust").innerHTML = DT.zalozky(ZAL.map(([k, n]) => [k, n, vyber(k).length]), tab, "ut");
    $("upo").textContent = roz ? `Úspěšnost ${Math.round(v.length / roz * 100)} %, vyhráno za ${mil(v.reduce((x, u) => x + (u.wcena || 0), 0))} Kč` : "Žádné rozhodnuté řízení";
    DT.hlavicka("ucasti");
    $("use").innerHTML = s.map(radek).join("") || `<p class="prazdno">${DT.stav.U.length ? "Nic neodpovídá výběru. Zkuste jiný rok nebo záložku." : "Ve veřejných datech zatím není žádné řízení s naší nabídkou."}</p>`;
    const u = DT.stav.U.find((x) => x.id === vybrana);
    $("ude").innerHTML = u ? detail(u) : '<p class="prazdno">Vyberte řízení ze seznamu.</p>';
  }

  DT.stranky.ucasti = {
    nazev: "Moje účasti", kresli, filtry: ["uq", "uro", "udo"],
    otevri(id, q) {
      if (id) {
        const u = DT.stav.U.find((x) => x.id === id);
        if (!u) { DT.neniVDatech("ucasti", "Toto řízení už v datech není."); return; }
        vybrana = id; if (!vyber(tab).includes(u)) { tab = ""; for (const i of ["uq", "uro", "udo"]) $(i).value = ""; }
      } else if (q.rok || q.res) { tab = q.res ?? ""; $("uq").value = ""; nabidniRoky(q.rok ?? ""); $("udo").value = q.rozpocet ?? ""; vybrana = null; }
    },
    klik(d) { if ("ut" in d) { tab = d.ut; vybrana = null; DT.nastavAdresu("ucasti"); kresli(); } },
  };
})(globalThis.DT ??= {});
