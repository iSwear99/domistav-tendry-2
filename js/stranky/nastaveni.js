"use strict";
/* Okno Nastavení: vzhled, záloha rozhodnutí a převzetí voleb z původní aplikace. */
((DT) => {
  const { esc, $ } = DT, okno = () => $("okno");
  const vysledek = (i, html) => { $(i).innerHTML = html; $(i).hidden = false; };
  const chyba = (i, e) => vysledek(i, `<p><b>${esc(e.message)}</b></p>`);
  let kObnove = null;

  function kresli() {
    const n = Object.keys(DT.stav.R).length, tmavy = document.documentElement.dataset.t === "dark";
    okno().innerHTML = `<h2 id="oknoh">Nastavení</h2>
      <h3>Vzhled</h3><div class="radek"><button class="tl" data-tema>${tmavy ? "Přepnout na světlý" : "Přepnout na tmavý"}</button></div>
      <h3>Záloha vašich rozhodnutí</h3><p>Co zvažujete, podali nebo skryli, ví jen tento prohlížeč. Počet uložených rozhodnutí: ${n}.</p>
      <div class="radek"><button class="tl" data-zaloha${n ? "" : " disabled"}>Uložit zálohu do souboru</button><div class="pole"><label for="obnova">Obnovit ze zálohy</label><input type="file" id="obnova" accept=".json,application/json"></div></div><div class="vysl" id="ob" role="status" hidden></div>
      <h3>Převzít volby z původní aplikace</h3><p>Přečteme hvězdičky, skryté zakázky a podané nabídky z vašeho soukromého úložiště na GitHubu. Nic v něm neměníme a token neukládáme.</p>
      <ol><li>V původní aplikaci musí být zapnutá synchronizace (tlačítko ⇅).</li><li>Vložte stejný token, který používáte tam.</li></ol>
      <div class="radek"><div class="pole"><label for="token">Token GitHubu</label><input type="password" id="token" autocomplete="off"></div><button class="tl" data-prevzit>Načíst volby</button></div><div class="vysl" id="pr" role="status" hidden></div>
      <form method="dialog" class="konec"><button class="tl">Zavřít</button></form>`;
  }

  // existující rozhodnutí se při převzetí nepřepisují, při obnově platí novější
  function nabidni(i, R, prepisovat, uvod) {
    const ted = DT.sklad.nacti(), nove = prepisovat ? R : Object.fromEntries(Object.entries(R).filter(([id]) => !ted[id])), { pridano, zmeneno } = DT.slouci(ted, nove);
    kObnove = nove;
    vysledek(i, `<p>${uvod}Nových rozhodnutí: ${pridano}, změněných: ${zmeneno}. Nic se nesmaže.</p>${pridano + zmeneno ? '<div class="radek"><button class="tl hl" data-potvrdit>Uložit do tohoto prohlížeče</button></div>' : ""}`);
  }

  function ulozZalohu() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([DT.zalohaText(DT.sklad.nacti())], { type: "application/json" }));
    a.download = `domistav-tendry-zaloha-${DT.stav.dnes}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1e4);
  }

  async function prevezmi() {
    const token = $("token").value.trim();
    if (!token) { chyba("pr", new Error("Nejdřív vložte token.")); return; }
    vysledek("pr", "<p>Načítám…</p>");
    try {
      const { R, pocty } = DT.zGistu(await DT.ctiGist(token, (...a) => fetch(...a)), DT.stav.T);
      $("token").value = "";
      nabidni("pr", R, false, `Našli jsme: zvažované ${pocty.zvazuji}, podané ${pocty.podano}, skryté ${pocty.skryte}. `);
    } catch (e) { chyba("pr", e instanceof TypeError ? new Error("GitHub se nepodařilo otevřít. Zkontrolujte připojení.") : e); }
  }

  DT.nastaveni = {
    otevri() { kObnove = null; kresli(); okno().showModal(); },
    async soubor(f) { try { nabidni("ob", DT.ctiZalohu(await f.text()), true, ""); } catch (e) { chyba("ob", e); } },
    klik(d) {
      if ("tema" in d) { DT.tema(document.documentElement.dataset.t === "dark" ? "light" : "dark"); kresli(); DT.$$("[data-tema]")[0].focus(); }
      else if ("zaloha" in d) ulozZalohu();
      else if ("prevzit" in d) prevezmi();
      else if ("potvrdit" in d && kObnove) {
        const ok = DT.sklad.slouci(kObnove); kObnove = null; DT.uloz(ok); DT.prekresli(); okno().close();
        if (ok) DT.hlaska("Rozhodnutí jsou uložená.");
      }
    },
  };
})(globalThis.DT ??= {});
