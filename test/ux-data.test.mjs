import { test } from "node:test";
import assert from "node:assert/strict";
import { readPages } from "../lib/supabase-pages.ts";
import { contrast, textOnAccent } from "../lib/palette.ts";

test("balances leen todas las filas aunque el API limite cada página a menos de 500", async () => {
  const all = Array.from({ length: 1207 }, (_, id) => ({ id, amount: 1 }));
  const offsets = [];
  const rows = await readPages(async (from, to) => {
    offsets.push(from);
    return {
      data: all.slice(from, Math.min(to + 1, from + 100)),
      error: null,
      count: all.length,
    };
  });
  assert.equal(rows.length, 1207);
  assert.equal(new Set(rows.map((r) => r.id)).size, 1207);
  assert.equal(
    rows.reduce((sum, r) => sum + r.amount, 0),
    1207,
  );
  assert.deepEqual(offsets.slice(0, 3), [0, 100, 200]);
});
test("un fallo de página rechaza el balance entero en vez de publicar un subtotal", async () => {
  await assert.rejects(
    readPages(async (from) =>
      from === 0
        ? { data: [{ id: 1 }], error: null, count: 2 }
        : { data: null, error: new Error("Sin conexión"), count: null },
    ),
    /Sin conexión/,
  );
});
test("un resultado truncado inesperadamente se comunica como error", async () => {
  await assert.rejects(
    readPages(async () => ({ data: [], error: null, count: 3 })),
    /Incomplete result/,
  );
});
test("texto automático sobre el acento alcanza contraste legible en los colores probados", () => {
  for (const color of [
    "#000000",
    "#ffffff",
    "#5d55e7",
    "#aaaaaa",
    "#b9435b",
    "#287a54",
    "#a8660b",
    "#3399cc",
  ])
    assert.ok(contrast(color, textOnAccent(color)) >= 4.5, color);
  assert.equal(contrast("#ffffff", "#ffffff"), 1);
  assert.equal(contrast("#ffffff", "#000000"), 21);
});

test("tema guardado se restaura antes de hidratar y el almacenamiento inaccesible no rompe la página", async () => {
  const { runInNewContext } = await import("node:vm");
  const { themeBootstrap } = await import("../app/theme-bootstrap.ts");
  const root = { dataset: {}, style: { setProperty() {} } };
  runInNewContext(themeBootstrap, {
    document: { documentElement: root },
    localStorage: { getItem: () => "rose" },
  });
  assert.equal(root.dataset.osTheme, "rose");
  assert.doesNotThrow(() =>
    runInNewContext(themeBootstrap, {
      document: { documentElement: root },
      localStorage: {
        getItem() {
          throw new Error("Denied");
        },
      },
    }),
  );
});
