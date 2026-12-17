"use strict";
((DT) => {
  DT.ZDROJ = "https://iswear99.github.io/domistav-tendry/data/";
  const POVINNE = ["tenders", "competition", "ucasti"];
  const DOPLNKOVE = { smlouvy: "odkazy na smlouvy", ai_filter: "hodnocení AI", changes: "změny lhůt a podmínek", dokumenty: "odkazy na dokumentaci", meta: "údaj o stáří dat" };

  DT.stahni = async (fetch) => {
    const raw = {}, chybi = [];
    await Promise.all([...POVINNE, ...Object.keys(DOPLNKOVE)].map(async (n) => {
      try {
        const o = await fetch(DT.ZDROJ + n + ".json", { cache: "no-cache" });
        if (!o.ok) throw new Error(String(o.status));
        raw[n] = await o.json();
      } catch { raw[n] = null; chybi.push(n); }
    }));
    const nutne = POVINNE.filter((n) => chybi.includes(n));
    if (nutne.length) throw new Error("Nepodařilo se stáhnout: " + nutne.join(", "));
    return { raw, chybi };
  };

  DT.upozorneni = ({ dnes, chybi, kopie, neulozeno, meta }) => {
    const u = [], stari = DT.dnu(meta.updated, dnes);
    if (neulozeno) u.push({ text: "Prohlížeč neuložil poslední rozhodnutí. Uložte si zálohu v Nastavení a uvolněte místo v prohlížeči." });
    if (kopie) u.push({ text: `Aktuální data se nepodařilo stáhnout. Vidíte poslední uloženou kopii z ${DT.dat(kopie)}.`, znovu: true });
    else if (stari != null && stari < -2) u.push({ text: `Data jsou naposledy z ${DT.dat(meta.updated)}, novější zakázky tu chybí.` });
    const dopl = DT.dnu(meta.doplneno, dnes);
    if (dopl != null && dopl < -2) u.push({ text: `Doplněné ceny, místa a rozpočty jsou z ${DT.dat(meta.doplneno)}. Sběr od té doby neproběhl.` });
    if (chybi.length) u.push({ text: `Nepodařilo se načíst ${chybi.map((n) => DOPLNKOVE[n]).join(", ")}.` });
    if (meta.errors.length) u.push({ text: "Některé zdroje dat hlásily chybu.", vic: meta.errors });
    return u;
  };

  const STRANKY = ["prehled", "zakazky", "konkurence", "ucasti", "ceny"];
  DT.adresa = (s, id, q) => `#/${s}${id ? "/" + encodeURIComponent(id) : ""}${q ? "?" + new URLSearchParams(q) : ""}`;
  DT.ctiAdresu = (hash) => {
    const [cesta, q] = hash.replace(/^#\/?/, "").split("?"), [s, kod] = cesta.split("/");
    let id = null;
    try { id = kod ? decodeURIComponent(kod) : null; } catch { /* poškozená adresa: stačí otevřít seznam */ }
    return { s: STRANKY.includes(s) ? s : "prehled", id, q: Object.fromEntries(new URLSearchParams(q ?? "")) };
  };
})(globalThis.DT ??= {});
