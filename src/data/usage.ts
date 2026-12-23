/**
 * Canonical JockShock usage copy — shared by /label, the homepage routine,
 * and the PDP routine so the three directions never drift apart.
 *
 * Keep these strings EXACT. No fixed dry times, no bottle-lifetime promises,
 * no microbial/medical efficacy claims.
 */
export const ROUTINE_STEPS = [
  { number: "1", title: "SPRAY", text: "Hold 6–8 inches from gear." },
  { number: "2", title: "SHOCK", text: "Mist evenly after every use." },
  { number: "3", title: "PLAY", text: "Let gear dry before use." },
] as const;

export const SAFETY_INSTRUCTIONS = [
  "Avoid eye contact.",
  "Rinse with water if exposed.",
  "Do not mix with cleaning products.",
  "Protect from direct sunlight.",
] as const;

/**
 * /label entry context, from the QR query string.
 *   camp    — utm_campaign=camp-2026 or utm_content=instruction-card (wins over
 *             any size param)
 *   6oz     — utm_content=6oz-sleeve
 *   32oz    — utm_content=product-label or utm_source=label (legacy bottle QR)
 *   generic — anything else, incl. the bare printed fallback /label
 * camp and generic are instruction-only: no size, no ad tags, no email forms.
 */
export type QrContext = "camp" | "6oz" | "32oz" | "generic";

export function getQrContext(params: URLSearchParams): QrContext {
  const campaign = params.get("utm_campaign");
  const content = params.get("utm_content");
  if (campaign === "camp-2026" || content === "instruction-card") return "camp";
  if (content === "6oz-sleeve") return "6oz";
  if (content === "product-label" || params.get("utm_source") === "label") {
    return "32oz";
  }
  return "generic";
}

/** Keep shared instructions on the public site, including when sent from a preview. */
export function getTeamShareUrl(context: QrContext): string {
  const params = new URLSearchParams({
    utm_source: context === "camp" ? "updn" : "team",
    utm_medium: "share",
    utm_campaign: context === "camp" ? "camp-2026" : "jockshock-gear-care",
    utm_content: "digital-card",
  });
  return `https://www.jockshockspray.com/label?${params}`;
}
