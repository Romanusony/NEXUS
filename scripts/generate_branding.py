"""Génère le logo NEXUS (SVG), les PNG et les ICO. Nécessite playwright et Pillow.
Usage : python scripts/generate_branding.py"""
from io import BytesIO
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent / "assets" / "branding"
DARK, LIGHT, INK = "#14171C", "#F4F7FA", "#0E1116"

def symbol(mono=None):
    """N en ruban (repère 512 x 512), symétrique par rotation de 180 degrés."""
    left = "M112 112L192 227.2V360L112 400Z"
    right = "M320 152L400 112V400L320 284.8Z"
    diag = "M112 112H200L400 400H312Z"
    if mono:  # un seul aplat : les trois pans réunis
        return f'<path fill="{mono}" d="{left}{diag}{right}"/>'
    return ('<defs><linearGradient id="nx" x1="0" y1="0" x2="1" y2="1">'
            '<stop offset="0" stop-color="#7DD3FC"/><stop offset="1" stop-color="#06B6D4"/>'
            '</linearGradient></defs>'
            f'<path fill="#1D7FD6" d="{left}"/><path fill="#0E9FCB" d="{right}"/>'
            f'<path fill="url(#nx)" d="{diag}"/>')

def small(color="#22D3EE"):
    """Version simplifiée et épaissie pour 16 à 24 px."""
    return f'<path fill="{color}" d="M64 64H184L328 276V64H448V448H328L184 236V448H64Z"/>'

def wordmark(color, x, y, h):
    """NEXUS tracé en lignes : aucune police à installer."""
    s = h / 100
    letters = ["M0 100V0L60 100V0", "M150 0H95V100H150M95 50H140", "M185 0L250 100M250 0L185 100",
               "M285 0V80L305 100H325L345 80V0", "M440 0H395L380 15V35L395 50H425L440 65V85L425 100H380"]
    return (f'<g transform="translate({x} {y}) scale({s})" fill="none" stroke="{color}" '
            f'stroke-width="12" stroke-linejoin="miter">' + "".join(f'<path d="{d}"/>' for d in letters) + "</g>")

def svg(w, h, body):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}">{body}</svg>\n'

tile = lambda body: svg(512, 512, f'<rect x="16" y="16" width="480" height="480" rx="108" fill="{DARK}"/>{body}')
bg = lambda w, h, c: f'<rect width="{w}" height="{h}" fill="{c}"/>'
sym = lambda x, y, size, mono=None: f'<g transform="translate({x} {y}) scale({size/288}) translate(-112 -112)">{symbol(mono)}</g>'

def main_logo(text, back="", mono=None):
    return svg(640, 520, back + sym(200, 60, 240, mono) + wordmark(text, 100, 370, 72))

def horizontal(text, back="", mono=None):
    return svg(760, 240, back + sym(48, 48, 144, mono) + wordmark(text, 260, 84, 72))

files = {
    "logo/nexus-symbole.svg": svg(512, 512, symbol()),
    "logo/nexus-principal.svg": main_logo(LIGHT),
    "logo/nexus-horizontal.svg": horizontal(LIGHT),
    "logo/nexus-compact.svg": svg(300, 300, sym(70, 38, 160) + wordmark(LIGHT, 65, 236, 38)),
    "variations/nexus-principal-sombre.svg": main_logo(LIGHT, bg(640, 520, DARK)),
    "variations/nexus-principal-clair.svg": main_logo(INK, bg(640, 520, LIGHT)),
    "variations/nexus-horizontal-sombre.svg": horizontal(LIGHT, bg(760, 240, DARK)),
    "variations/nexus-horizontal-clair.svg": horizontal(INK, bg(760, 240, LIGHT)),
    "variations/nexus-mono-blanc.svg": horizontal("#FFFFFF", mono="#FFFFFF"),
    "variations/nexus-mono-noir.svg": horizontal("#000000", mono="#000000"),
    "app-icon/nexus-icone.svg": tile(symbol()),
    "app-icon/nexus-icone-petite.svg": tile(small()),
    "app-icon/nexus-zone-notification.svg": svg(512, 512, small()),
}
for name, content in files.items():
    path = ROOT / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content, encoding="utf-8")

with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page()

    def render(source, w, h):
        page.set_viewport_size({"width": w, "height": h})
        sized = source.replace("<svg ", '<svg style="display:block;width:100vw;height:100vh" ', 1)
        page.set_content(f'<body style="margin:0">{sized}</body>')
        return Image.open(BytesIO(page.screenshot(omit_background=True))).convert("RGBA")

    def export(prefix, sizes, pick, ico_name):
        images = {}
        for n in sizes:
            images[n] = render(files[pick(n)], n, n)
            images[n].save(ROOT / "app-icon" / f"{prefix}-{n}.png")
        ico = sorted((n for n in sizes if n <= 256), reverse=True)
        images[ico[0]].save(ROOT / "app-icon" / ico_name, sizes=[(n, n) for n in ico],
                            append_images=[images[n] for n in ico[1:]])

    export("icone", [16, 20, 24, 32, 40, 48, 64, 128, 256, 512, 1024],
           lambda n: "app-icon/nexus-icone-petite.svg" if n <= 24 else "app-icon/nexus-icone.svg", "nexus.ico")
    export("notification", [16, 20, 24, 32],
           lambda n: "app-icon/nexus-zone-notification.svg", "nexus-notification.ico")

    # Planche de contrôle (aperçu)
    def tag(name, w):
        return files[name].replace('width="', f'style="width:{w}px;height:auto" data-w="', 1)
    import base64
    def img(name, w):
        return f'<img width="{w}" src="data:image/svg+xml;base64,{base64.b64encode(files[name].encode()).decode()}">'
    def png(n, f="icone"):
        data = base64.b64encode((ROOT / "app-icon" / f"{f}-{n}.png").read_bytes()).decode()
        return f'<img src="data:image/png;base64,{data}">'
    row = lambda c, back="#1F242C": f'<div style="display:flex;gap:24px;align-items:center;padding:20px;background:{back}">{c}</div>'
    page.set_viewport_size({"width": 900, "height": 900})
    page.set_content('<body style="margin:0;background:#1F242C">'
        + row(img("app-icon/nexus-icone.svg", 200) + img("logo/nexus-principal.svg", 250) + img("logo/nexus-compact.svg", 170))
        + row(img("variations/nexus-horizontal-sombre.svg", 420) + img("variations/nexus-horizontal-clair.svg", 420))
        + row(img("logo/nexus-horizontal.svg", 420) + img("variations/nexus-mono-blanc.svg", 420))
        + row(img("variations/nexus-mono-noir.svg", 420), "#FFFFFF")
        + row("".join(png(n) for n in (256, 64, 48, 32, 24, 16)) + png(32, "notification") + png(16, "notification"))
        + "</body>")
    page.screenshot(path=str(ROOT.parent.parent / "apercu-logo.png"), full_page=True)
    browser.close()
