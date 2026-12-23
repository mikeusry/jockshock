import { describe, expect, it } from "vitest";
import { getQrContext, getTeamShareUrl } from "../src/data/usage";

const ctx = (qs: string) => getQrContext(new URLSearchParams(qs));

describe("getQrContext", () => {
  it("bare /label is generic (no size assumed)", () => {
    expect(ctx("")).toBe("generic");
  });

  it("standard legacy 32oz bottle label QR", () => {
    expect(
      ctx(
        "utm_source=label&utm_medium=qr&utm_campaign=jockshock-label&utm_content=product-label",
      ),
    ).toBe("32oz");
    expect(ctx("utm_source=label")).toBe("32oz");
    expect(ctx("utm_content=product-label")).toBe("32oz");
  });

  it("standard 6oz sleeve QR", () => {
    expect(
      ctx(
        "utm_source=label&utm_medium=qr&utm_campaign=jockshock-label&utm_content=6oz-sleeve",
      ),
    ).toBe("6oz");
  });

  it("explicit camp instruction card", () => {
    expect(
      ctx(
        "utm_source=updn&utm_medium=qr&utm_campaign=camp-2026&utm_content=instruction-card",
      ),
    ).toBe("camp");
    expect(ctx("utm_content=instruction-card")).toBe("camp");
  });

  it("camp campaign wins over a conflicting size param", () => {
    expect(ctx("utm_source=label&utm_campaign=camp-2026&utm_content=6oz-sleeve")).toBe("camp");
    expect(ctx("utm_source=label&utm_campaign=camp-2026&utm_content=product-label")).toBe("camp");
  });

  it("unrelated UTMs fall back to generic", () => {
    expect(ctx("utm_source=newsletter&utm_content=footer")).toBe("generic");
  });
});


describe("getTeamShareUrl", () => {
  it("shares camp instructions on the production domain with camp attribution", () => {
    const url = new URL(getTeamShareUrl("camp"));
    expect(url.origin).toBe("https://www.jockshockspray.com");
    expect(url.pathname).toBe("/label");
    expect(url.searchParams.get("utm_source")).toBe("updn");
    expect(url.searchParams.get("utm_medium")).toBe("share");
    expect(getQrContext(url.searchParams)).toBe("camp");
  });

  it.each(["generic", "32oz", "6oz"] as const)("shares generic instructions from %s", (context) => {
    const url = new URL(getTeamShareUrl(context));
    expect(url.origin).toBe("https://www.jockshockspray.com");
    expect(url.searchParams.get("utm_source")).toBe("team");
    expect(getQrContext(url.searchParams)).toBe("generic");
  });
});
