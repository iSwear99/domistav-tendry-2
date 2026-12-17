const { test } = require("node:test"), { deepEqual: eq } = require("node:assert/strict");
require("../js/format.js"); const DT = globalThis.DT;
test("texty a čísla", () => {
  eq(DT.esc(`<a href="x">'&`), "&lt;a href=&quot;x&quot;&gt;&#39;&amp;"); eq(DT.esc(null), "");
  eq(DT.sklon(1, "den", "dny", "dnů"), "den"); eq(DT.sklon(3, "den", "dny", "dnů"), "dny"); eq(DT.sklon(0, "den", "dny", "dnů"), "dnů");
  eq(DT.median([3, 1, 2]), 2); eq(DT.median([1, 2, 3, 4]), 2.5); eq(DT.median([]), null);
  eq(DT.norm("Školní  č.p. 326 – část A"), "skolni c p 326 cast a");
  eq(DT.pct(-4.25).replace(/\s/g, " "), "−4,3 %"); eq(DT.dat("2026-12-07T10:00"), "7. 12. 2026");
});
test("dny", () => {
  eq(DT.dnu("2026-12-23T10:00:00", "2026-12-17"), 6); eq(DT.dnu(null, "2026-12-17"), null); eq(DT.dnu("2026-03-30", "2026-03-28"), 2);
  eq(DT.posunDny("2026-12-30", 3), "2027-01-02"); eq(DT.posunMesice("2026-12-17", -12), "2025-12-17"); eq(DT.posunMesice("2026-03-31", -1), "2026-02-28");
});
test("odkazy", () => {
  eq(DT.url("https://zakazky.trutnov.cz/profile_display_2.html/contract_display_1881.html"), "https://zakazky.trutnov.cz/contract_display_1881.html");
  eq(DT.url("javascript:alert(1)"), ""); eq(DT.url("https://nen.nipez.cz/"), ""); eq(DT.url(null), "");
  for (const u of ["https://www.tenderarena.cz/profily/hradeckralove", "https://www.egordion.cz/nabidkaGORDION/profilFNHK", "https://zakazky.cenakhk.cz/profile_display_2.html", "https://zakazky.spravazeleznic.cz"]) eq(DT.jenProfil(u), true, u);
  for (const u of ["", "https://zakazky.cenakhk.cz/contract_display_13352.html", "https://www.e-zakazky.cz/profil-zadavatele/4f59/zakazka/P26V1", "https://nen.nipez.cz/verejne-zakazky/detail-zakazky/N006-26-V1"]) eq(DT.jenProfil(u), false, u);
});
