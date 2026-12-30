type Attribute = { key: string; value: string };
const session = "_pd_session_id";
const user = "_pd_user_id";
const identity = (a: Attribute) => a.key === session || a.key === user;
const valid = (s: unknown): s is string =>
  typeof s === "string" &&
  /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(s);

// Follow the loaded point.dog pixel's consent defaults. Read the tab's
// existing session directly. getSessionId() would create or extend one.
export function currentIdentity(): Attribute[] {
  try {
    const pixel = (window as unknown as { pdPixel?: { getUserId(): string } })
      .pdPixel;
    const consent = JSON.parse(
      localStorage.getItem("pd_consent") ??
        '{"analytics":true,"marketing":true}',
    );
    if (
      consent.analytics !== true ||
      consent.marketing !== true ||
      (navigator as Navigator & { globalPrivacyControl?: boolean })
        .globalPrivacyControl ||
      navigator.doNotTrack === "1"
    )
      return [];
    const data = JSON.parse(sessionStorage.getItem("pd_session") ?? "null");
    const age = Date.now() - data.lastActivity;
    if (
      !valid(data.id) ||
      !Number.isFinite(data.lastActivity) ||
      age < 0 ||
      age >= 1800000
    )
      return [];
    const uid = pixel?.getUserId();
    if (!valid(uid)) return [];
    return [
      { key: session, value: data.id },
      { key: user, value: uid },
    ];
  } catch {
    return [];
  }
}

// Never evict another attribute or attach identity to a different brand.
// With just one slot left the session is sufficient for the visit join.
export function withIdentity(attrs: Attribute[], ids = currentIdentity()) {
  const brands = attrs.filter((a) => a.key === "_pd_brand");
  if (brands.length !== 1 || brands[0].value !== "jockshock") return attrs;
  const keep = attrs.filter((a) => !identity(a));
  return [...keep, ...ids.slice(0, Math.max(0, 25 - keep.length))];
}

type Request = (
  query: string,
  variables: Record<string, unknown>,
  signal: AbortSignal,
) => Promise<any>;

export async function refreshIdentity(
  id: string,
  request: Request,
  timeout = 1500,
) {
  const controller = new AbortController();
  const { signal } = controller;
  async function refresh() {
    const { cart } = await request(
      "query IdentityCart($id: ID!) { cart(id: $id) { id attributes { key value } } }",
      { id },
      signal,
    );
    if (signal.aborted || cart?.id !== id || !Array.isArray(cart.attributes))
      return;
    const attrs: Attribute[] = cart.attributes;
    const next = withIdentity(attrs);
    if (
      next === attrs ||
      JSON.stringify(next.filter(identity)) ===
        JSON.stringify(attrs.filter(identity))
    )
      return;
    const { cartAttributesUpdate } = await request(
      "mutation RefreshIdentity($id: ID!, $attributes: [AttributeInput!]!) { cartAttributesUpdate(cartId: $id, attributes: $attributes) { cart { id } userErrors { code } } }",
      { id, attributes: next },
      signal,
    );
    if (
      cartAttributesUpdate?.cart?.id !== id ||
      cartAttributesUpdate.userErrors.length
    )
      throw new Error("Cart identity refresh declined");
  }
  // A blocked request or timeout must never strand someone at checkout.
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      refresh(),
      new Promise<void>((resolve) => {
        timer = setTimeout(() => {
          controller.abort();
          resolve();
        }, timeout);
      }),
    ]);
  } catch {
    // Do not log private cart keys or Shopify responses.
  } finally {
    clearTimeout(timer);
  }
}
