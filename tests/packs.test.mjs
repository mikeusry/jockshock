// Run with node --experimental-strip-types --test tests/packs.test.mjs
import assert from "node:assert/strict";
import test from "node:test";
import {
  initialPack,
  showShippingProgress,
  meetsShippingThreshold,
} from "../src/utils/packs.ts";

const [single, athlete, team] = [
  "JOCKSHOCK-32oz",
  "JOCKSHOCK-3x32oz-Pack",
  "JOCKSHOCK-6x32oz-Pack",
].map((sku, index) => ({
  sku,
  id: `gid://shopify/ProductVariant/${101 + index}`,
}));
const variants = [team, single, athlete];

for (const [alias, pack] of Object.entries({ single, athlete, team })) {
  test(`select ${alias} by campaign, structured data and feed identifiers`, () => {
    for (const key of [
      alias,
      pack.sku,
      pack.sku.toUpperCase(),
      pack.id,
      pack.id.split("/").pop(),
    ]) {
      assert.equal(initialPack(variants, key), pack.sku);
    }
  });
}

test("unrecognized or omitted variants leave the Athlete Pack selected", () => {
  for (const key of [null, "", "toString", "1234", "single-extra"]) {
    assert.equal(initialPack(variants, key), athlete.sku);
  }
});

test("only known JockShock packs get a shipping progress meter", () => {
  const lines = variants.map((merchandise) => ({ merchandise }));
  assert.ok(showShippingProgress(lines));
  assert.equal(showShippingProgress([]), false);
  for (const sku of [undefined, null, "OTHER", "JOCKSHOCK-6oz"]) {
    assert.equal(
      showShippingProgress([...lines, { merchandise: { sku } }]),
      false,
    );
  }
});

test("shipping starts at the regular Athlete Pack subtotal", () => {
  for (const subtotal of [24.99, 44.99, 53.99, 59.98]) {
    assert.equal(meetsShippingThreshold(subtotal), false);
  }
  for (const subtotal of [59.99, 99.99]) {
    assert.equal(meetsShippingThreshold(subtotal), true);
  }
});
