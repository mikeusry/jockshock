// Keep cart, Shopping feed and storefront aligned with Nexus carrier-service.ts.
// The campaign aliases below always refer to the original 32 oz product.
export const FREE_SHIPPING_MIN_SUBTOTAL = 59.99;

export function meetsShippingThreshold(subtotal: number) {
  return subtotal >= FREE_SHIPPING_MIN_SUBTOTAL;
}

const aliases = new Map([
  ["single", "JOCKSHOCK-32oz"],
  ["athlete", "JOCKSHOCK-3x32oz-Pack"],
  ["team", "JOCKSHOCK-6x32oz-Pack"],
]);

// Campaign links use aliases, structured data uses SKUs and Shopping uses numeric IDs.
export function initialPack(
  variants: ReadonlyArray<{ id: string; sku: string }>,
  query: string | null,
) {
  const value = query?.trim() ?? "";
  const sku = aliases.get(value.toLowerCase()) ?? value;
  const match = variants.find(
    (v) =>
      v.sku.toLowerCase() === sku.toLowerCase() ||
      v.id === value ||
      v.id === `gid://shopify/ProductVariant/${value}`,
  );
  return match?.sku ?? "JOCKSHOCK-3x32oz-Pack";
}

const eligibleSkus = new Set(
  [...aliases.values()].map((sku) => sku.toUpperCase()),
);

export function showShippingProgress(
  lines: ReadonlyArray<{ merchandise: { sku?: string | null } }>,
) {
  return (
    lines.length > 0 &&
    lines.every(({ merchandise }) =>
      eligibleSkus.has(merchandise.sku?.toUpperCase() ?? ""),
    )
  );
}
