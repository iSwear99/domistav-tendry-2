const { test } = require("node:test"), { deepEqual: eq } = require("node:assert/strict");
for (const f of ["format", "prevod", "stav", "vypocty", "ui"]) require(`../js/${f}.js`);
const DT = globalThis.DT, ids = (a) => DT.serad(a, "zakazky").map((x) => x.id);
test("zakázky od nejdelší lhůty, bez lhůty podle odhadu z vyhlášení", () => {
  const T = [{ id: "bezUdaju", deadline: null, published: "" }, { id: "brzy", deadline: "2026-12-22T10:00" }, { id: "stara", deadline: null, published: "2026-08-01" }, { id: "pozde", deadline: "2027-02-04" }, { id: "cerstva", deadline: null, published: "2026-12-18" }, { id: "leden", deadline: "2027-01-10" }];
  eq(ids(T), ["pozde", "cerstva", "leden", "brzy", "stara", "bezUdaju"]);
  DT.prerad("zakazky", "lhuta"); eq(ids(T).slice(0, 3), ["brzy", "leden", "pozde"]);
  DT.prerad("zakazky", "nazev"); DT.prerad("zakazky", "lhuta"); eq(ids(T)[0], "pozde");
});
