/**
 * /api/google-shopping-feed.xml — JockShock's own Google Shopping feed.
 *
 * WHY (T-904): JockShock needs its OWN Merchant Center account claimed to
 * jockshockspray.com so its PMax feed links + asset-group final URL all share
 * the jockshockspray.com domain (Google rejects a cross-domain mismatch:
 * "Final url and shopping merchant url does not have the same domain"). The
 * Southland Nexus feed links to southlandorganics.com — wrong brand surface for
 * an athlete buyer. This feed is served FROM jockshockspray.com, links TO
 * jockshockspray.com, and is what the new JockShock MC fetches.
 *
 * The 3 packs are sellable variants of one Shopify product (handle "jockshock"),
 * but they are different offers (price, weight, ship rate) — not apparel
 * color/size. Each offer gets its own item_group_id (= SKU). Sharing one group
 * made Meta treat all three as a single product, which blocks catalog ads
 * ("collection ad needs at least 4 unique item groups"). Titles and
 * product_type still come from Shopify Storefront so GMC and ChatGPT cannot
 * drift. Variant titles stay as PDP picker labels.
 *
 * Claims-clean: deodorizer framing only. No kill-microbe/sanitize/disinfect/
 * antimicrobial/EPA/24-hour/staph/MRSA. "Kill the funk" (odor) is Mike-approved.
 *
 * Point the JockShock Merchant Center scheduled fetch at:
 *   https://www.jockshockspray.com/api/google-shopping-feed.xml
 */
import { meetsShippingThreshold } from "../../utils/packs";
import type { APIRoute } from "astro";
import { config } from "../../utils/config";

const SITE = "https://www.jockshockspray.com";
const PRODUCT_HANDLE = "jockshock";
const BRAND = "JockShock";

// Cloudinary product shots per variant SKU (the feed image_link).
const VARIANT_IMAGES: Record<string, string> = {
  "JOCKSHOCK-32oz":
    "https://res.cloudinary.com/southland-organics/image/upload/c_pad,b_white,w_1200,h_1200,f_auto,q_auto/JockShock/jockshock-32oz-single-2026.png",
  "JOCKSHOCK-3x32oz-Pack":
    "https://res.cloudinary.com/southland-organics/image/upload/c_pad,b_white,w_1200,h_1200,f_auto,q_auto/JockShock/jockshock-3pack-athlete-2026.png",
  "JOCKSHOCK-6x32oz-Pack":
    "https://res.cloudinary.com/southland-organics/image/upload/c_pad,b_white,w_1200,h_1200,f_auto,q_auto/JockShock/jockshock-6pack-team-2026.png",
};

// Shipping weight per pack (lb). GMC flags items missing shipping_weight.
//
// A filled 32oz bottle ships at 3.0 lb: 946 g of water-density liquid + the
// 454 g empty trigger bottle (Southland SKU BOTTLE-32oz-Adjustable). That lands
// on the same 1361 g both Alpet D2 quarts are declared at, which is the closest
// comparable in the catalog. Corrected 2026-07-29 from an estimated 2.25 lb/bottle.
//
// Packs are straight multiples with no packaging allowance — Southland's own
// convention (Alpet's 4x1 Quart case = 5443 g vs 4 x 1361 = 5444 g), so JockShock
// stays consistent with the rest of the feed.
//
// These MUST stay in step with the Shopify variant weights, which were corrected
// to 1361/4082/8165 g on the same date. Two independent tables feed Google and the
// checkout carrier rate; if they drift, the rate a customer is quoted stops matching
// the delivered price Google grades on the store-quality scorecard.
const VARIANT_SHIPPING_LB: Record<string, number> = {
  "JOCKSHOCK-32oz": 3.0,
  "JOCKSHOCK-3x32oz-Pack": 9.0,
  "JOCKSHOCK-6x32oz-Pack": 18.0,
};

// Free shipping at the Athlete Pack price point and up, mirroring the carrier
// rule in Nexus (southland-inventory src/lib/carrier-service.ts). Google grades
// DELIVERED price on the store-quality scorecard, so an offer with no <g:shipping>
// gets an estimated rate — which is what put Shipping Cost at "Low" for July 2026.
// Declaring $0 on the packs is what actually moves that grade.
//
// The single bottle deliberately declares its real rate rather than free: at
// ~$12 freight on a $24.99 item, free shipping there would eat 62% of the margin.
// Paying it is what makes the $59.99 pack the better buy.
const SINGLE_BOTTLE_SHIPPING_USD = "12.00";

const VARIANT_DESCRIPTIONS: Record<string, string> = {
  "JOCKSHOCK-32oz":
    "Pro-grade equipment deodorizer — goes after gear funk at the source, not the surface. Cleats, pads, mouthguard, gym bag. 32 oz. No fragrance, no bleach. Built by D1 athletes. Powered by ZeroPoint Technology. Made in USA. 30-day returns on unused, unopened bottles.",
  "JOCKSHOCK-3x32oz-Pack":
    "JockShock Athlete Pack — three 32 oz bottles of pro-grade gear deodorizer. Treat cleats, pads, mouthguard, and gym bag at the source. No fragrance, no bleach. Powered by ZeroPoint Technology. Made in USA. 30-day returns on unused, unopened bottles.",
  "JOCKSHOCK-6x32oz-Pack":
    "JockShock 6-Pack — six 32 oz spray bottles of pro-grade gear deodorizer. Enough for the whole team. Goes after gear funk at the source. No fragrance, no bleach. Powered by ZeroPoint Technology. Made in USA. 30-day returns on unused, unopened bottles.",
};

// Pack-size suffix only. Parent title is Shopify product.title — ChatGPT Catalog
// reads that field, not this file. Do not put a second full-title table here.
const PACK_TITLE_SUFFIX: Record<string, string> = {
  "JOCKSHOCK-32oz": " – 32 oz",
  "JOCKSHOCK-3x32oz-Pack": " – 32 oz, 3-Pack",
  "JOCKSHOCK-6x32oz-Pack": " – 32 oz, 6-Pack",
};

// Last-resort full titles if Shopify product.title is brand-only ("JockShock")
// and would re-break Google matching (empty-bottle / weapons false-flag from
// titles that led with "Bottles"). Google weights the front of the title most.
const VARIANT_TITLE_FALLBACKS: Record<string, string> = {
  "JOCKSHOCK-32oz":
    "JockShock Shoe & Gear Deodorizer Spray for Athletes – 32 oz",
  "JOCKSHOCK-3x32oz-Pack":
    "JockShock Shoe & Gear Deodorizer Spray for Athletes – 32 oz, 3-Pack",
  "JOCKSHOCK-6x32oz-Pack":
    "JockShock Shoe & Gear Deodorizer Spray for Athletes – 32 oz, 6-Pack",
};

function shopifyTitleIsCatalogReady(title: string): boolean {
  const t = title.toLowerCase();
  return t.includes("deodorizer") || t.includes("spray") || t.includes("gear");
}

function feedItemTitle(
  productTitle: string,
  sku: string,
  variantTitle: string,
): string {
  if (shopifyTitleIsCatalogReady(productTitle)) {
    return `${productTitle}${PACK_TITLE_SUFFIX[sku] ?? ""}`;
  }
  return VARIANT_TITLE_FALLBACKS[sku] || `${BRAND} — ${variantTitle}`;
}

interface ShopifyVariant {
  id: string;
  title: string;
  sku: string | null;
  availableForSale: boolean;
  price: { amount: string; currencyCode: string };
}

const FEED_QUERY = `{
  product(handle: "${PRODUCT_HANDLE}") {
    id
    title
    handle
    productType
    featuredImage { url }
    variants(first: 20) {
      nodes { id title sku availableForSale price { amount currencyCode } }
    }
  }
}`;

const esc = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

export const GET: APIRoute = async () => {
  const { shopifyShop: shop, publicShopifyAccessToken: token, apiVersion } = config;

  let product: {
    id: string;
    title: string;
    handle: string;
    productType: string | null;
    featuredImage: { url: string } | null;
    variants: { nodes: ShopifyVariant[] };
  } | null = null;

  try {
    const res = await fetch(`https://${shop}/api/${apiVersion}/graphql.json`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Shopify-Storefront-Access-Token": token,
      },
      body: JSON.stringify({ query: FEED_QUERY }),
    });
    if (!res.ok) throw new Error(`Shopify ${res.status}`);
    const json = await res.json();
    if (json.errors) throw new Error(JSON.stringify(json.errors));
    product = json.data?.product ?? null;
  } catch (err) {
    return new Response(`Feed generation failed: ${String(err)}`, { status: 500 });
  }

  if (!product) {
    return new Response("JockShock product not found", { status: 404 });
  }

  const link = `${SITE}/products/${product.handle}/`;
  const productType =
    product.productType?.trim() || "Athletic Gear Deodorizer";

  const items = product.variants.nodes
    .filter((v) => v.sku && VARIANT_IMAGES[v.sku]) // only the 3 known sellable packs
    .map((v) => {
      const sku = v.sku as string;
      const price = `${parseFloat(v.price.amount).toFixed(2)} ${v.price.currencyCode}`;
      const title = feedItemTitle(product!.title, sku, v.title);
      const image =
        VARIANT_IMAGES[sku] || product!.featuredImage?.url || "";
      const description = VARIANT_DESCRIPTIONS[sku] || title;
      return [
        `    <item>`,
        `      <g:id>${esc(sku)}</g:id>`,
        `      <g:item_group_id>${esc(sku)}</g:item_group_id>`,
        `      <g:title>${esc(title)}</g:title>`,
        `      <g:description>${esc(description)}</g:description>`,
        `      <g:link>${esc(link)}?variant=${esc(v.id.split("/").pop() || "")}</g:link>`,
        `      <g:image_link>${esc(image)}</g:image_link>`,
        `      <g:availability>${v.availableForSale ? "in_stock" : "out_of_stock"}</g:availability>`,
        `      <g:price>${esc(price)}</g:price>`,
        `      <g:brand>${esc(BRAND)}</g:brand>`,
        `      <g:condition>new</g:condition>`,
        `      <g:mpn>${esc(sku)}</g:mpn>`,
        `      <g:identifier_exists>no</g:identifier_exists>`,
        `      <g:product_type>${esc(productType)}</g:product_type>`,
        // 3049 = Health & Beauty > Personal Care > Foot Care > Foot Odor Removers.
        // The prior value (469 = bare "Health & Beauty") was too broad — Google
        // couldn't place it, fell back to scanning the title, and false-flagged
        // the 6-pack ("Team Pack — 6 Bottles") under a weapons policy. A precise
        // odor-remover category fixes the misclassification.
        `      <g:google_product_category>3049</g:google_product_category>`,
        `      <g:shipping_weight>${esc(((VARIANT_SHIPPING_LB[sku] || 3.0) * 453.592).toFixed(0))} g</g:shipping_weight>`,
        // Declared shipping: $0 at/above the free-shipping line, real rate below.
        // Without this element Google estimates the rate and grades the estimate.
        `      <g:shipping>`,
        `        <g:country>US</g:country>`,
        `        <g:service>Standard</g:service>`,
        `        <g:price>${esc(meetsShippingThreshold(parseFloat(v.price.amount)) ? "0.00" : SINGLE_BOTTLE_SHIPPING_USD)} USD</g:price>`,
        `      </g:shipping>`,
        `    </item>`,
      ].join("\n");
    });

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
  <channel>
    <title>JockShock Product Feed</title>
    <link>${SITE}</link>
    <description>Google Shopping product feed for JockShock</description>
${items.join("\n")}
  </channel>
</rss>`;

  return new Response(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=3600",
    },
  });
};
