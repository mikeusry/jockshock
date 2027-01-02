import { readFileSync } from "node:fs";
import { expect, it, vi } from "vitest";
import { captureAttribution, getAttributionAttributes } from "../src/utils/attribution";

it("keeps first-party events without Facebook scripts, image beacons or event calls", () => {
  for (const file of ["layouts/BaseLayout.astro", "components/JockShockPDP.svelte", "components/CartDrawer.svelte"]) {
    const source = readFileSync("src/" + file, "utf8");
    expect(source).not.toMatch(/facebook\.net|facebook\.com\/tr|fbq|trackMeta|fbevents/i);
    expect(source).toContain("pdPixel");
  }
});

it("does not copy new or saved Facebook IDs to Shopify", () => {
  const data = new Map(["_pd_attribution", "_pd_first_touch"].map(k => [k, JSON.stringify({fbp:"old", fbc:"old", fbclid:"old", utm_medium:"test"})]));
  try {
    vi.stubGlobal("window", {location:{href:"https://example.org/?fbclid=new&gclid=allowed&oppref=test"}});
    vi.stubGlobal("localStorage", {getItem:(k:string)=>data.get(k), setItem:(k:string,v:string)=>data.set(k,v)});
    captureAttribution();
    const attrs = getAttributionAttributes();
    expect(attrs.some(a => /fbp|fbc/.test(a.key))).toBe(false);
    expect(attrs).toContainEqual({key:"_pd_gclid",value:"allowed"});
    expect(attrs).toContainEqual({key:"_pd_brand",value:"jockshock"});
  } finally { vi.unstubAllGlobals(); }
});
