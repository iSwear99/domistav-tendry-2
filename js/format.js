"use strict";
((DT) => {
  const ZNAKY = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  DT.esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ZNAKY[c]);
  DT.cs = (n, d = 1) => n.toLocaleString("cs-CZ", { maximumFractionDigits: d });
  DT.kc = (n) => DT.cs(n, 0) + " Kč";
  DT.mil = (n) => DT.cs(n / 1e6, Math.abs(n) < 1e7 ? 1 : 0) + " mil.";
  DT.milKc = (n) => DT.cs(n / 1e6, n < 1e8 ? 1 : 0) + " mil. Kč";
  DT.pct = (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + DT.cs(Math.abs(v)) + " %";
  DT.sklon = (n, a, b, c) => n === 1 ? a : n >= 2 && n <= 4 ? b : c;
  DT.median = (p) => { if (!p.length) return null; const a = [...p].sort((x, y) => x - y), m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
  DT.bez = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  DT.norm = (s) => DT.bez(s).replace(/[^\p{L}\p{N}]+/gu, " ").trim();

  // datum je všude text RRRR-MM-DD, dny se počítají přes UTC, aby je neposunul letní čas
  const dny = (s) => { const [r, m, d] = s.slice(0, 10).split("-").map(Number); return Date.UTC(r, m - 1, d) / 864e5; };
  const zDnu = (n) => new Date(n * 864e5).toISOString().slice(0, 10);
  DT.jeDatum = (s) => /^\d{4}-\d\d-\d\d/.test(s ?? "");
  DT.dat = (s) => DT.jeDatum(s) ? s.slice(0, 10).split("-").map(Number).reverse().join(". ") : "";
  DT.cas = (s) => DT.jeDatum(s) && s.length > 15 && s.slice(11, 16) !== "00:00" ? s.slice(11, 16) : "";
  DT.hod = (s) => DT.jeDatum(s) ? [DT.dat(s), DT.cas(s)].filter(Boolean).join(" ") : DT.esc(s);
  DT.dnu = (s, dnes) => DT.jeDatum(s) ? dny(s) - dny(dnes) : null;
  DT.posunDny = (dnes, n) => zDnu(dny(dnes) + n);
  DT.posunMesice = (dnes, n) => {
    const [r, m, d] = dnes.split("-").map(Number), prvni = new Date(Date.UTC(r, m - 1 + n, 1));
    const posledni = new Date(Date.UTC(prvni.getUTCFullYear(), prvni.getUTCMonth() + 1, 0)).getUTCDate();
    return prvni.toISOString().slice(0, 8) + String(Math.min(d, posledni)).padStart(2, "0");
  };

  // jen http(s); zdroj občas složí adresu E-ZAK špatně (…/profile_display_2.html/contract_display_1.html)
  DT.url = (u) => {
    const s = String(u ?? "").replace(/\/profile_display_\d+\.html\/(contract_display_)/, "/$1");
    return /^https?:\/\//.test(s) && s.replace(/\/+$/, "") !== "https://nen.nipez.cz" ? s : "";
  };
  const PROFIL = /seznam-profilu|nabidkaGORDION|profile_(display|cent)|\/profil(y|-zadavatele)?\/[^/]+(\/\d+)?\/?$|^https?:\/\/[^/]+\/?$/;
  DT.jenProfil = (u) => Boolean(u) && PROFIL.test(u) && !u.includes("/zakazka/");
})(globalThis.DT ??= {});
