#!/usr/bin/env python3
"""Generate the JockShock print-ready instruction card.

Outputs (paths relative to the repo root unless overridden):
  docs/assets/jockshock-instruction-card.pdf             full-color 3.5 x 5 in, one page
  docs/assets/jockshock-instruction-card-print-4up.pdf   ink-friendly 4-up on US Letter, trim marks
  public/images/jockshock-6oz-v4.webp                    front-bottle crop of the approved V4 mockup

Usage:
  python3 scripts/generate-instruction-card.py --assets /path/to/approved-art

The --assets directory must contain:
  v4-mockup.png, BebasNeue-Regular.ttf, Inter-Variable.ttf

Requires only Pillow and reportlab.
"""

import argparse
import os
import sys

from PIL import Image
from reportlab import rl_config
from reportlab.graphics import renderPDF
from reportlab.graphics.barcode.qr import QrCodeWidget
from reportlab.graphics.shapes import Drawing
from reportlab.lib.colors import HexColor, black, white
from reportlab.lib.pagesizes import letter
from reportlab.lib.units import inch
from reportlab.lib.utils import ImageReader, simpleSplit
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas as pdfcanvas

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), os.pardir))

# ---------------------------------------------------------------------------
# Content (exact copy — do not edit without approval)
# ---------------------------------------------------------------------------
QR_URL = (
    "https://www.jockshockspray.com/label?utm_source=updn&utm_medium=qr"
    "&utm_campaign=camp-2026&utm_content=instruction-card"
)
QR_FALLBACK = "JockShockSpray.com/label"
QR_LABEL = "SCAN FOR HOW TO USE"
HEADLINE = ("YOUR GEAR.", "MINUS THE FUNK.")
TAGLINE = "EQUIPMENT DEODORIZER"
DIRECTIONS = [
    ("1", "SPRAY", "Hold 6–8 inches from gear."),
    ("2", "SHOCK", "Mist evenly after every use."),
    ("3", "PLAY", "Let gear dry before use."),
]
SAFETY = [
    "Avoid eye contact.",
    "Rinse with water if exposed.",
    "Do not mix with cleaning products.",
    "Protect from direct sunlight.",
]

# ---------------------------------------------------------------------------
# Geometry / brand
# ---------------------------------------------------------------------------
CARD_W = 3.5 * inch
CARD_H = 5.0 * inch
MARGIN_X = 16.0          # safe area left/right (pt)
MARGIN_TOP = 14.0
MARGIN_BOTTOM = 13.0

QR_MIN_SYMBOL = 1.35 * inch      # symbol (excluding quiet zone) must be >= this
QR_TARGET_SYMBOL = 1.36 * inch   # small headroom over the minimum
QR_QUIET_MODULES = 4
QR_LEVEL = "M"

GRAPHITE = HexColor("#0A0A0A")
YELLOW = HexColor("#FFE500")
YELLOW_RGB = (0xFF, 0xE5, 0x00)
OFFWHITE = HexColor("#F2F2F2")
CARBON = HexColor("#0A0A0A")  # label brand carbon — default print text color

PALETTES = {
    "color": {
        "bg": GRAPHITE,
        "text": white,
        "accent": YELLOW,
        "body": OFFWHITE,
        "rule": YELLOW,
        "num_fill": YELLOW,
        "num_stroke": None,
        "num_text": GRAPHITE,
        "url": white,
    },
    "ink": {
        "bg": None,
        "text": CARBON,
        "accent": CARBON,
        "body": CARBON,
        "rule": CARBON,
        "num_fill": None,
        "num_stroke": CARBON,
        "num_text": CARBON,
        "url": CARBON,
    },
}

HEAD_FONT = "BebasNeue"
BEBAS_CAP = 0.70  # Bebas Neue cap height / em


def fail(msg):
    print("ERROR: " + msg, file=sys.stderr)
    sys.exit(1)


# ---------------------------------------------------------------------------
# Fonts
# ---------------------------------------------------------------------------
def register_fonts(assets, body_choice):
    bebas = os.path.join(assets, "BebasNeue-Regular.ttf")
    pdfmetrics.registerFont(TTFont(HEAD_FONT, bebas))

    body, body_bold = "Helvetica", "Helvetica-Bold"
    if body_choice in ("auto", "inter"):
        inter = os.path.join(assets, "Inter-Variable.ttf")
        try:
            pdfmetrics.registerFont(TTFont("Inter", inter))
            # Exercise metrics, including the en dash used in the directions.
            pdfmetrics.stringWidth("Hold 6–8 inches from gear.", "Inter", 10)
            body = body_bold = "Inter"
        except Exception as exc:  # variable font unsupported by this reportlab
            if body_choice == "inter":
                fail("Inter variable font could not be loaded: %s" % exc)
            print("note: Inter-Variable.ttf unsupported (%s); using Helvetica for body" % exc)
    return {"body": body, "bold": body_bold}


def sw(text, font, size):
    return pdfmetrics.stringWidth(text, font, size)


# ---------------------------------------------------------------------------
# Logo (existing asset; alpha preserved, recolored to a single ink)
# ---------------------------------------------------------------------------
def load_logo_mask(path, max_px):
    im = Image.open(path)
    im.load()
    rgba = im.convert("RGBA")
    alpha = rgba.getchannel("A")
    hist = alpha.histogram()
    total = float(sum(hist))
    transparent_share = sum(hist[:250]) / total

    if transparent_share > 0.01:
        # Real transparency: opaque logo pixels become ink, alpha preserved.
        mask = alpha
    else:
        # Fully opaque file (e.g. black on white): darkness becomes ink coverage,
        # white background drops out.
        mask = rgba.convert("RGB").convert("L").point(lambda v: 255 - v)

    bbox = mask.point(lambda v: 255 if v > 8 else 0).getbbox()
    if not bbox:
        fail("logo appears empty: %s" % path)
    mask = mask.crop(bbox)
    if mask.width > max_px:
        h = max(1, round(mask.height * max_px / float(mask.width)))
        mask = mask.resize((max_px, h), Image.LANCZOS)
    return mask


def tint(mask, rgb):
    img = Image.new("RGBA", mask.size, rgb + (255,))
    img.putalpha(mask)
    return img


# ---------------------------------------------------------------------------
# QR (vector, ReportLab QrCodeWidget)
# ---------------------------------------------------------------------------
def qr_module_count(widget, value):
    widget.getBounds()  # forces the widget to encode
    qr = getattr(widget, "qr", None)
    if qr is not None and hasattr(qr, "getModuleCount"):
        return qr.getModuleCount()
    from reportlab.graphics.barcode import qrencoder

    q = qrencoder.QRCode(None, getattr(qrencoder.QRErrorCorrectLevel, QR_LEVEL))
    q.addData(value)
    q.make()
    return q.getModuleCount()


def build_qr():
    probe = QrCodeWidget(QR_URL, barLevel=QR_LEVEL, barBorder=QR_QUIET_MODULES)
    probe.barWidth = probe.barHeight = 100.0
    n = qr_module_count(probe, QR_URL)

    module = QR_TARGET_SYMBOL / n
    total = module * (n + 2 * QR_QUIET_MODULES)

    widget = QrCodeWidget(QR_URL, barLevel=QR_LEVEL, barBorder=QR_QUIET_MODULES)
    widget.x = widget.y = 0
    widget.barWidth = widget.barHeight = total
    drawing = Drawing(total, total)
    drawing.add(widget)

    # Verify actual drawn bounds sit inside the square and leave the quiet zone.
    x0, y0, x1, y1 = drawing.getBounds()
    tol = 0.01
    if x0 < -tol or y0 < -tol or x1 > total + tol or y1 > total + tol:
        fail("QR drawn bounds %r exceed expected square %.2fpt" % ((x0, y0, x1, y1), total))
    quiet = QR_QUIET_MODULES * module
    if x0 > tol or y0 > tol:  # bounds are the dark modules themselves
        for edge, val in (("left", x0), ("bottom", y0), ("right", total - x1), ("top", total - y1)):
            if val < quiet - module * 0.5:
                fail("QR quiet zone on %s is %.2fpt (< %d modules)" % (edge, val, QR_QUIET_MODULES))

    symbol = n * module
    if symbol + 1e-6 < QR_MIN_SYMBOL:
        fail("QR symbol %.3fin is below minimum" % (symbol / inch))
    return {"drawing": drawing, "size": total, "module": module, "n": n, "symbol": symbol}


# ---------------------------------------------------------------------------
# Card
# ---------------------------------------------------------------------------
def draw_card(c, ox, oy, mode, R):
    P = PALETTES[mode]
    F = R["fonts"]
    inner = CARD_W - 2 * MARGIN_X

    c.saveState()
    c.translate(ox, oy)

    if P["bg"] is not None:
        c.setFillColor(P["bg"])
        c.rect(0, 0, CARD_W, CARD_H, stroke=0, fill=1)

    y = CARD_H - MARGIN_TOP

    # Logo
    logo_reader, (lpx_w, lpx_h) = R["logo"][mode]
    lw = min(inner, 200.0)
    lh = lw * lpx_h / float(lpx_w)
    c.drawImage(logo_reader, (CARD_W - lw) / 2.0, y - lh, lw, lh, mask="auto")
    y -= lh + 9

    # Headline: YOUR GEAR. MINUS THE FUNK.
    head = HEADLINE[0] + " " + HEADLINE[1]
    hs = min(24.0, inner / sw(head, HEAD_FONT, 1))
    y -= BEBAS_CAP * hs
    x = (CARD_W - sw(head, HEAD_FONT, hs)) / 2.0
    c.setFont(HEAD_FONT, hs)
    c.setFillColor(P["text"])
    part1 = HEADLINE[0] + " "
    c.drawString(x, y, part1)
    c.setFillColor(P["accent"])
    c.drawString(x + sw(part1, HEAD_FONT, hs), y, HEADLINE[1])

    # Tagline
    ts, cs = 12.0, 1.6
    y -= 6 + BEBAS_CAP * ts
    tw = sw(TAGLINE, HEAD_FONT, ts) + cs * (len(TAGLINE) - 1)
    c.setFont(HEAD_FONT, ts)
    c.setFillColor(P["accent"])
    c.drawString((CARD_W - tw) / 2.0, y, TAGLINE, charSpace=cs)

    # Rule
    y -= 8
    c.setStrokeColor(P["rule"])
    c.setLineWidth(0.75)
    c.line(MARGIN_X, y, CARD_W - MARGIN_X, y)
    y -= 9

    # Directions
    box, pitch, num_size, title_size = 26.0, 36.0, 20.0, 20.0
    text_x = MARGIN_X + box + 9
    text_w = CARD_W - MARGIN_X - text_x
    directions_bottom = y
    for num, title, text in DIRECTIONS:
        top = y
        if P["num_fill"] is not None:
            c.setFillColor(P["num_fill"])
            c.rect(MARGIN_X, top - box, box, box, stroke=0, fill=1)
        if P["num_stroke"] is not None:
            c.setStrokeColor(P["num_stroke"])
            c.setLineWidth(1.25)
            c.rect(MARGIN_X + 0.625, top - box + 0.625, box - 1.25, box - 1.25, stroke=1, fill=0)
        c.setFillColor(P["num_text"])
        c.setFont(HEAD_FONT, num_size)
        c.drawString(
            MARGIN_X + (box - sw(num, HEAD_FONT, num_size)) / 2.0,
            top - box + (box - BEBAS_CAP * num_size) / 2.0,
            num,
        )

        c.setFillColor(P["text"])
        c.setFont(HEAD_FONT, title_size)
        c.drawString(text_x, top - BEBAS_CAP * title_size, title)

        bs = min(10.0, text_w / sw(text, F["body"], 1))
        c.setFillColor(P["body"])
        c.setFont(F["body"], bs)
        c.drawString(text_x, top - BEBAS_CAP * title_size - 13, text)

        directions_bottom = top - BEBAS_CAP * title_size - 13 - 0.25 * bs
        y -= pitch

    # QR block (bottom-left) with fallback URL beneath
    qr = R["qr"]
    T = qr["size"]
    url_base = MARGIN_BOTTOM + 2
    qr_x = MARGIN_X
    qr_y = url_base + 11
    if qr_y + T > directions_bottom - 4:
        fail("layout overflow: QR block (top %.1fpt) collides with directions (bottom %.1fpt)"
             % (qr_y + T, directions_bottom))

    # "SCAN FOR HOW TO USE" label in the whitespace above the QR, centered on
    # it, kept outside the white quiet-zone square. Shrinks to fit the gap.
    label_base = qr_y + T + 3
    ls = None
    for size in (10.0, 9.5, 9.0, 8.5, 8.0, 7.5, 7.0):
        if label_base + BEBAS_CAP * size <= directions_bottom - 3:
            ls = size
            break
    if ls is None:
        fail("layout overflow: no room for '%s' between QR (top %.1fpt) and directions (bottom %.1fpt)"
             % (QR_LABEL, qr_y + T, directions_bottom))
    lcs = 0.8
    ls = min(ls, (T - lcs * (len(QR_LABEL) - 1)) / sw(QR_LABEL, HEAD_FONT, 1))
    lw_ = sw(QR_LABEL, HEAD_FONT, ls) + lcs * (len(QR_LABEL) - 1)
    c.setFillColor(P["accent"])
    c.setFont(HEAD_FONT, ls)
    c.drawString(qr_x + (T - lw_) / 2.0, label_base, QR_LABEL, charSpace=lcs)

    c.setFillColor(white)
    c.rect(qr_x, qr_y, T, T, stroke=0, fill=1)  # quiet zone always white
    renderPDF.draw(qr["drawing"], c, qr_x, qr_y)

    us = min(9.5, (T + 8) / sw(QR_FALLBACK, F["bold"], 1))
    c.setFillColor(P["url"])
    c.setFont(F["bold"], us)
    c.drawString(qr_x, url_base, QR_FALLBACK)

    # Safety column (right of QR)
    sx = qr_x + T + 10
    sw_ = CARD_W - MARGIN_X - sx
    hs2 = 15.0
    head_base = qr_y + T - BEBAS_CAP * hs2
    c.setFillColor(P["accent"])
    c.setFont(HEAD_FONT, hs2)
    c.drawString(sx, head_base, "SAFETY")

    chosen = None
    for size in (10.0, 9.75, 9.5, 9.25, 9.0, 8.75, 8.5):
        lead = size * 1.18
        gap = 2.5
        paras = [simpleSplit(s, F["body"], size, sw_) for s in SAFETY]
        nlines = sum(len(p) for p in paras)
        first = head_base - 5 - size
        last = first - (nlines - 1) * lead - (len(paras) - 1) * gap
        if last - 0.25 * size >= MARGIN_BOTTOM - 1:
            chosen = (size, lead, gap, paras, first)
            break
    if chosen is None:
        fail("layout overflow: safety text does not fit beside QR")
    size, lead, gap, paras, by = chosen
    c.setFillColor(P["body"])
    c.setFont(F["body"], size)
    for p in paras:
        for line in p:
            c.drawString(sx, by, line)
            by -= lead
        by -= gap

    c.restoreState()
    return size


# ---------------------------------------------------------------------------
# Sheets
# ---------------------------------------------------------------------------
def set_meta(c, title):
    c.setTitle(title)
    c.setAuthor("JockShock")
    c.setSubject("JockShock equipment deodorizer instruction card")
    c.setCreator("scripts/generate-instruction-card.py")


def build_single(path, R):
    c = pdfcanvas.Canvas(path, pagesize=(CARD_W, CARD_H))
    set_meta(c, "JockShock Instruction Card")
    safety_size = draw_card(c, 0, 0, "color", R)
    c.showPage()
    c.save()
    return safety_size


def build_4up(path, R):
    pw, ph = letter
    cols, rows = 2, 2
    x0 = (pw - cols * CARD_W) / 2.0   # 0.75 in
    y0 = (ph - rows * CARD_H) / 2.0   # 0.50 in
    c = pdfcanvas.Canvas(path, pagesize=letter)
    set_meta(c, "JockShock Instruction Card - 4-up print sheet")

    for r in range(rows):
        for col in range(cols):
            draw_card(c, x0 + col * CARD_W, y0 + r * CARD_H, "ink", R)

    # Trim marks in the outer margins on every cut line (cards abut; guillotine cuts).
    off, length = 0.0625 * inch, 0.1875 * inch
    c.setStrokeColor(black)
    c.setLineWidth(0.25)
    xs = [x0 + i * CARD_W for i in range(cols + 1)]
    ys = [y0 + j * CARD_H for j in range(rows + 1)]
    top, bottom = ys[-1], ys[0]
    left, right = xs[0], xs[-1]
    for x in xs:
        c.line(x, bottom - off, x, bottom - off - length)
        c.line(x, top + off, x, top + off + length)
    for y in ys:
        c.line(left - off, y, left - off - length, y)
        c.line(right + off, y, right + off + length, y)

    c.setFillColor(HexColor("#666666"))
    c.setFont("Helvetica", 6.5)
    c.drawString(x0 + 0.25 * inch, 0.30 * inch,
                 "JockShock instruction card - 3.5 x 5 in trim - print at 100% / actual size")
    c.showPage()
    c.save()


def build_webp(mockup, out, crop):
    im = Image.open(mockup)
    im.load()
    if im.size != (1484, 1060):
        print("note: mockup is %dx%d (expected 1484x1060); crop %r applied as-is" % (im.size + (crop,)))
    l, t, r, b = crop
    l, t = max(0, l), max(0, t)
    r, b = min(im.width, r), min(im.height, b)
    if r <= l or b <= t:
        fail("invalid webp crop %r for image %r" % (crop, im.size))
    front = im.convert("RGBA").crop((l, t, r, b))
    if front.getchannel("A").getextrema()[0] == 255:
        front = front.convert("RGB")
    os.makedirs(os.path.dirname(out), exist_ok=True)
    front.save(out, "WEBP", quality=90, method=6)
    return front.size


# ---------------------------------------------------------------------------
def parse_box(s):
    parts = [int(p) for p in s.split(",")]
    if len(parts) != 4:
        raise argparse.ArgumentTypeError("expected left,top,right,bottom")
    return tuple(parts)


def main():
    # Binary compressed streams keep PDF assets out of source-code whitespace checks.
    rl_config.useA85 = False
    ap = argparse.ArgumentParser(description="Generate JockShock instruction card PDFs and V4 webp.")
    ap.add_argument("--assets", required=True,
                    help="directory with v4-mockup.png, BebasNeue-Regular.ttf, Inter-Variable.ttf")
    ap.add_argument("--logo", default=os.path.join(REPO_ROOT, "public", "JockShock_Logo.png"))
    ap.add_argument("--out-dir", default=os.path.join(REPO_ROOT, "docs", "assets"))
    ap.add_argument("--webp-out", default=os.path.join(REPO_ROOT, "public", "images", "jockshock-6oz-v4.webp"))
    # Front bottle only (x 320..657); right edge stops before the back bottle / back QR.
    ap.add_argument("--webp-crop", type=parse_box, default=(320, 0, 657, 1040),
                    help="left,top,right,bottom crop of v4-mockup.png (default 320,0,657,1040)")
    ap.add_argument("--body-font", choices=("auto", "inter", "helvetica"), default="auto")
    ap.add_argument("--skip-webp", action="store_true")
    args = ap.parse_args()

    assets = os.path.abspath(args.assets)
    for name in ("v4-mockup.png", "BebasNeue-Regular.ttf", "Inter-Variable.ttf"):
        if not os.path.isfile(os.path.join(assets, name)):
            if name == "Inter-Variable.ttf" and args.body_font == "helvetica":
                continue
            fail("missing %s in --assets %s" % (name, assets))
    if not os.path.isfile(args.logo):
        fail("logo not found: %s" % args.logo)

    fonts = register_fonts(assets, args.body_font)

    mask = load_logo_mask(args.logo, max_px=1700)  # ~600 dpi at 2.78 in
    logos = {}
    for mode, rgb in (("color", YELLOW_RGB), ("ink", (0, 0, 0))):
        img = tint(mask, rgb)
        logos[mode] = (ImageReader(img), img.size)

    R = {"fonts": fonts, "logo": logos, "qr": build_qr()}

    os.makedirs(args.out_dir, exist_ok=True)
    single = os.path.join(args.out_dir, "jockshock-instruction-card.pdf")
    fourup = os.path.join(args.out_dir, "jockshock-instruction-card-print-4up.pdf")
    safety_size = build_single(single, R)
    build_4up(fourup, R)

    q = R["qr"]
    print("wrote %s (3.5 x 5 in, full color)" % single)
    print("wrote %s (US Letter, 4-up ink-friendly, trim marks)" % fourup)
    print("QR: %d modules, symbol %.3f in, with %d-module quiet zone %.3f in, payload %s"
          % (q["n"], q["symbol"] / inch, QR_QUIET_MODULES, q["size"] / inch, QR_URL))
    print("fonts: headings %s, body %s; safety text %.2f pt" % (HEAD_FONT, fonts["body"], safety_size))

    if not args.skip_webp:
        size = build_webp(os.path.join(assets, "v4-mockup.png"), args.webp_out, args.webp_crop)
        print("wrote %s (%dx%d, front bottle crop %r)" % (args.webp_out, size[0], size[1], args.webp_crop))


if __name__ == "__main__":
    main()
