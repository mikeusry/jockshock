# JockShock

## Model declaration
- Codex routine for storefront, Codex complex for checkout/claims/architecture. Claude incumbent for established terminal workflow; focused/complex candidates for approved evaluations. Gemini Review/Strategy, Fast/Multimodal for artwork triage; Grok local reviewer for storefront/PR review. Resolve role to exact model ID using the single global policy and declare actual running model/effort. Do not activate candidate model changes before approval.

Astro 5 + Svelte storefront, Shopify headless integration in `src/utils/shopify.ts`, Vercel server adapter in `astro.config.mjs`. Application routes in `src/pages/`, components and layouts in `src/components/` and `src/layouts/`, cart store in `src/stores/cart.ts`. Existing documentation includes launch, outreach, SEO and research notes under `docs/`; dated plans are historical until verified.

## Commands and checks
- Node 20+ per package manifest. `npm ci`, `npm run dev`, `npm run typecheck`, `npm run build`, `npm run preview`. Build runs `scripts/gen-page-dates.mjs` through prebuild. There is no root test script; inspect relevant existing test fixtures and validate actual behavior before claiming success.
- The README still describes its starter template and is incomplete as a JockShock operational guide. Use current package/config/routes as the source of development and deployment behavior.

## Product and storefront
- Use the JockShock design/voice skill and current approved brand assets. Keep product language substantiated by approved product documentation. Do not invent antimicrobial, safety, duration or efficacy claims, or approve label/compliance wording independently.
- Preserve Shopify cart, checkout and tracking (`src/utils/attribution.ts`, `meta-pixel.ts`, cart store). Verify product variant, inventory and pricing from current source data before quoting or changing them. Coordinate operational Shopify/Nexus contracts with the responsible repo.
- Auth, payment, checkout, regulatory claims, deployment and external outreach need explicit authorization as applicable. Preserve all local work and use the shared Git/Guardian workflow. Verify the actual required Guardian review status before merging rather than assuming bot configuration is sufficient.

Routine low-risk PR merges are permitted only after every required current-head check, independent review and Guardian verdict pass under the approved shared policy. High-risk or uncertain changes require Mike.
