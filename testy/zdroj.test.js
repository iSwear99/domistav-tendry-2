const { test } = require("node:test"), { deepEqual: eq, rejects } = require("node:assert/strict");
require("../js/format.js"); require("../js/zdroj.js"); const DT = globalThis.DT;
const sit = (bez = [], volani = []) => Object.assign(async (u, o) => { volani.push([u, o]); const n = u.match(/data\/(\w+)\.json$/)[1]; return bez.includes(n) ? { ok: false, status: 503 } : { ok: true, json: async () => ({ n }) }; }, { volani });
test("stažení dat", async () => {
  await rejects(DT.stahni(sit(["ucasti"])), /ucasti/);
  const f = sit(["ai_filter"]), d = await DT.stahni(f); eq(d.chybi, ["ai_filter"]); eq(d.raw.tenders, { n: "tenders" }); eq(d.raw.ai_filter, null);
  eq(f.volani.every(([u, o]) => u.startsWith("https://iswear99.github.io/domistav-tendry/data/") && o.cache === "no-cache"), true);
  await rejects(DT.stahni(async () => { throw new TypeError("Failed to fetch"); }), /tenders/);
});
test("adresy stránek", () => {
  eq(DT.ctiAdresu(DT.adresa("zakazky", "profil:kr:VZ-1/2", { lhuta: "7" })), { s: "zakazky", id: "profil:kr:VZ-1/2", q: { lhuta: "7" } });
  eq(DT.ctiAdresu("#/zakazky/%E0%A4%A").s, "zakazky"); eq(DT.ctiAdresu("#/zakazky/%E0%A4%A").id, null); for (const a of ["#/nesmysl", "", "#/prehled"]) eq(DT.ctiAdresu(a), { s: "zakazky", id: null, q: {} }); eq(DT.ctiAdresu("#/ucasti"), { s: "ucasti", id: null, q: {} });
});
test("upozornění nad stránkou", () => {
  const z = { dnes: "2026-12-17", chybi: [], kopie: "", neulozeno: false, meta: { updated: "2026-12-16T08:00:00+01:00", errors: [] } };
  eq(DT.upozorneni(z), []); eq(DT.upozorneni({ ...z, meta: { updated: "2026-12-14", errors: [] } }).length, 1);
  eq(DT.upozorneni({ ...z, kopie: "2026-12-15" })[0].text.includes("15. 12. 2026"), true); eq(DT.upozorneni({ ...z, chybi: ["ai_filter"] })[0].text, "Nepodařilo se načíst hodnocení AI.");
  const e = DT.upozorneni({ ...z, meta: { ...z.meta, errors: ["<b>x"] } })[0]; eq(e.vic, ["<b>x"]); eq(DT.upozorneni({ ...z, neulozeno: true }).length, 1);
});
test("upozornění na stará doplněná data", () => {
  const z = { dnes: "2026-12-17", chybi: [], kopie: "", neulozeno: false, meta: { updated: "2026-12-17T08:00:00+01:00", errors: [], doplneno: "2026-12-16" } };
  eq(DT.upozorneni(z), []); eq(DT.upozorneni({ ...z, meta: { ...z.meta, doplneno: "2026-12-13" } })[0].text.includes("13. 12. 2026"), true);
});
