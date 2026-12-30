import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  currentIdentity,
  refreshIdentity,
  withIdentity,
} from "../src/utils/cart-identity";
import { getAttributionAttributes } from "../src/utils/attribution";

const sid = "aaaaaaaa-1111-4111-8111-111111111111";
const uid = "bbbbbbbb-2222-4222-8222-222222222222";
const brand = { key: "_pd_brand", value: "jockshock" };
const click = { key: "_pd_gclid", value: "test-click" };
const fields = [
  { key: "_pd_session_id", value: sid },
  { key: "_pd_user_id", value: uid },
];
const old = { key: "_pd_session_id", value: "old" };
const read = (attributes: typeof fields) => ({
  cart: { id: "cart", attributes },
});
beforeEach(() => {
  vi.stubGlobal("window", { pdPixel: { getUserId: () => uid } });
  vi.stubGlobal("navigator", {});
  vi.stubGlobal("localStorage", {
    getItem: (k: string) =>
      k === "_pd_attribution" ? '{"gclid":"test-click"}' : null,
  });
  vi.stubGlobal("sessionStorage", {
    getItem: () => JSON.stringify({ id: sid, lastActivity: Date.now() }),
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
});
test("new cart uses the active tab and retains brand and click", () => {
  expect(getAttributionAttributes()).toEqual([brand, click, ...fields]);
});
test("existing cart refreshes identity without rewriting attribution", async () => {
  const request = vi
    .fn()
    .mockResolvedValueOnce(read([brand, click, old]))
    .mockResolvedValueOnce({
      cartAttributesUpdate: { cart: { id: "cart" }, userErrors: [] },
    });
  await refreshIdentity("cart", request);
  expect(request.mock.calls[1][1]).toEqual({
    id: "cart",
    attributes: [brand, click, ...fields],
  });
});
test("denied consent strips stale identity", async () => {
  vi.stubGlobal("localStorage", {
    getItem: () => '{"analytics":false,"marketing":true}',
  });
  const request = vi
    .fn()
    .mockResolvedValueOnce(read([brand, click, ...fields]));
  await refreshIdentity("cart", request);
  expect(request.mock.calls[1][1].attributes).toEqual([brand, click]);
});
test("privacy, invalid storage, missing pixel and stale tab fail closed", () => {
  vi.stubGlobal("navigator", { globalPrivacyControl: true });
  expect(currentIdentity()).toEqual([]);
  vi.stubGlobal("navigator", {});
  vi.stubGlobal("window", {});
  expect(currentIdentity()).toEqual([]);
  vi.stubGlobal("window", { pdPixel: { getUserId: () => uid } });
  vi.stubGlobal("sessionStorage", {
    getItem: () =>
      JSON.stringify({ id: sid, lastActivity: Date.now() - 1800001 }),
  });
  expect(currentIdentity()).toEqual([]);
  vi.stubGlobal("sessionStorage", {
    getItem: () => {
      throw Error();
    },
  });
  expect(currentIdentity()).toEqual([]);
});
test("does not touch a foreign, ambiguous, or already current cart", async () => {
  for (const attrs of [
    [{ ...brand, value: "southland" }],
    [brand, brand],
    [],
    [brand, ...fields],
  ]) {
    const request = vi.fn().mockResolvedValue(read(attrs));
    await refreshIdentity("cart", request);
    expect(request).toHaveBeenCalledTimes(1);
  }
  const full = [
    brand,
    ...Array.from({ length: 24 }, (_, i) => ({ key: String(i), value: "x" })),
  ];
  expect(withIdentity(full)).toEqual(full);
});
test("timeout and service failures do not block checkout", async () => {
  const pending = vi.fn(() => new Promise(() => {}));
  await refreshIdentity("cart", pending, 3);
  expect(pending).toHaveBeenCalledTimes(1);
  await refreshIdentity("cart", async () => {
    throw Error();
  });
});
