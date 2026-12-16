"""Builds the README graphics in docs/media/ as self-contained SVG files.

Colours and fonts are the site's own (observatory/style.css, observatory/assets).
Fonts are embedded as data URIs so the images render the same on GitHub.
Numbers are the published v2 results (README, results/storm_summary.csv).
Run from the project root:  python -I docs/media/build_svg.py
"""
import base64
import math
import random
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "docs" / "media"
ASSETS = ROOT / "observatory" / "assets"

BG, INK, EMBER, WARM = "#0a0908", "#ece6da", "#e2643a", "#efc7a0"
DIM = "rgba(236,230,218,.62)"
COL = {"A": "#c9a36a", "B": "#e2643a", "C": "#8fa58a", "D": "#7f95b2"}


def font(name, family, style="normal"):
    data = base64.b64encode((ASSETS / name).read_bytes()).decode()
    return f"@font-face{{font-family:{family};font-style:{style};src:url(data:font/woff2;base64,{data}) format('woff2')}}"


def fonts(serif=True, italic=False, sans=True):
    parts = []
    if serif:
        parts.append(font("serif.woff2", "HS"))
    if italic:
        parts.append(font("serif-italic.woff2", "HS", "italic"))
    if sans:
        parts.append(font("sans.woff2", "HN"))
    return "".join(parts)


def svg(w, h, body, style="", title=""):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}" role="img">'
            f"<title>{title}</title><style>{style}"
            ".s{font-family:HS,'Iowan Old Style',Georgia,serif}.n{font-family:HN,'Segoe UI',system-ui,sans-serif}"
            f"</style>{body}</svg>")


def card_bg(w, h, r=22, glow=(0.5, 0.0), gid="g"):
    gx, gy = glow
    return (f'<defs><radialGradient id="{gid}" cx="{gx}" cy="{gy}" r="0.9">'
            f'<stop offset="0" stop-color="{EMBER}" stop-opacity=".22"/><stop offset="1" stop-color="{EMBER}" stop-opacity="0"/></radialGradient></defs>'
            f'<rect width="{w}" height="{h}" rx="{r}" fill="{BG}"/>'
            f'<rect width="{w}" height="{h}" rx="{r}" fill="url(#{gid})"/>'
            f'<rect x=".5" y=".5" width="{w-1}" height="{h-1}" rx="{r}" fill="none" stroke="rgba(236,230,218,.14)"/>')


def write(name, text):
    (OUT / name).write_text(text, encoding="utf-8")
    print(name, len(text) // 1024, "KB")


# ---------------------------------------------------------------- title
def title():
    W, H = 1200, 440
    rnd = random.Random(7)
    pts = [(rnd.uniform(0, W), rnd.uniform(0, H)) for _ in range(400)]
    pts = [p for p in pts if not (p[0] < 720 and 80 < p[1] < 400)][:140]
    stars = "".join(
        f'<circle cx="{px:.0f}" cy="{py:.0f}" r="{rnd.uniform(.5, 1.5):.1f}" fill="{INK}" opacity="{rnd.uniform(.12, .5):.2f}">'
        f'<animate attributeName="opacity" values="{rnd.uniform(.1, .3):.2f};{rnd.uniform(.4, .8):.2f};{rnd.uniform(.1, .3):.2f}" dur="{rnd.uniform(3, 7):.1f}s" repeatCount="indefinite"/></circle>'
        for px, py in pts)
    # solar wind streaks flowing out of the Sun to the left
    sx, sy, sr = 930, 220, 118
    wind = []
    for i in range(46):
        y = sy + rnd.uniform(-170, 170)
        ln = rnd.uniform(40, 170)
        dur = rnd.uniform(2.6, 6.5)
        delay = -rnd.uniform(0, dur)
        c = EMBER if rnd.random() < .55 else WARM
        op = rnd.uniform(.18, .55)
        wind.append(
            f'<line x1="0" y1="{y:.0f}" x2="{ln:.0f}" y2="{y:.0f}" stroke="url(#w{c[1:]})" stroke-width="{rnd.choice([1, 1, 1.5, 2])}" opacity="{op:.2f}">'
            f'<animateTransform attributeName="transform" type="translate" from="{sx - 60} 0" to="{-ln - 40} 0" dur="{dur:.1f}s" begin="{delay:.1f}s" repeatCount="indefinite"/></line>')
    rays = "".join(
        f'<line x1="{sx + (sr + 6) * math.cos(a):.1f}" y1="{sy + (sr + 6) * math.sin(a):.1f}" x2="{sx + (sr + 30 + 40 * rnd.random()) * math.cos(a):.1f}" '
        f'y2="{sy + (sr + 30 + 40 * rnd.random()) * math.sin(a):.1f}" stroke="{WARM}" stroke-width="1.2" opacity="{rnd.uniform(.15, .45):.2f}"/>'
        for a in [i * math.tau / 72 for i in range(72)])
    body = f'''
<defs>
  <linearGradient id="wefc7a0" x1="0" x2="1"><stop offset="0" stop-color="{WARM}"/><stop offset="1" stop-color="{WARM}" stop-opacity="0"/></linearGradient>
  <linearGradient id="we2643a" x1="0" x2="1"><stop offset="0" stop-color="{EMBER}"/><stop offset="1" stop-color="{EMBER}" stop-opacity="0"/></linearGradient>
  <radialGradient id="sun" cx=".42" cy=".4" r=".7">
    <stop offset="0" stop-color="#ffe3b8"/><stop offset=".35" stop-color="#f6a04d"/><stop offset=".75" stop-color="#d9531f"/><stop offset="1" stop-color="#7a1f08"/>
  </radialGradient>
  <radialGradient id="corona" cx=".5" cy=".5" r=".5">
    <stop offset=".45" stop-color="#ffb070" stop-opacity=".55"/><stop offset=".7" stop-color="{EMBER}" stop-opacity=".18"/><stop offset="1" stop-color="{EMBER}" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="bgl" cx=".78" cy=".5" r=".75"><stop offset="0" stop-color="{EMBER}" stop-opacity=".28"/><stop offset="1" stop-color="{EMBER}" stop-opacity="0"/></radialGradient>
  <linearGradient id="rule" x1="0" x2="1"><stop offset="0" stop-color="{EMBER}"/><stop offset=".6" stop-color="#ffd9b0"/><stop offset="1" stop-color="#ffd9b0" stop-opacity="0"/></linearGradient>
  <clipPath id="cl"><rect width="{W}" height="{H}" rx="26"/></clipPath>
  <filter id="soft"><feGaussianBlur stdDeviation="2.2"/></filter>
</defs>
<g clip-path="url(#cl)">
  <rect width="{W}" height="{H}" fill="{BG}"/>
  <rect width="{W}" height="{H}" fill="url(#bgl)"/>
  {stars}
  <g>{''.join(wind)}</g>
  <circle cx="{sx}" cy="{sy}" r="{sr * 2.1}" fill="url(#corona)">
    <animate attributeName="r" values="{sr * 2.0};{sr * 2.25};{sr * 2.0}" dur="6s" repeatCount="indefinite"/>
  </circle>
  <g opacity=".9"><g>{rays}<animateTransform attributeName="transform" type="rotate" from="0 {sx} {sy}" to="360 {sx} {sy}" dur="120s" repeatCount="indefinite"/></g></g>
  <circle cx="{sx}" cy="{sy}" r="{sr}" fill="url(#sun)"/>
  <g opacity=".35" filter="url(#soft)">
    <circle cx="{sx - 38}" cy="{sy - 20}" r="13" fill="#5a1606"/><circle cx="{sx + 30}" cy="{sy + 34}" r="9" fill="#5a1606"/><circle cx="{sx + 52}" cy="{sy - 46}" r="6" fill="#5a1606"/>
  </g>
  <rect width="{W}" height="{H}" fill="none" stroke="rgba(236,230,218,.14)" rx="26"/>
  <g transform="translate(72 0)">
    <circle cx="6" cy="112" r="4" fill="{EMBER}"><animate attributeName="opacity" values="1;.3;1" dur="2.4s" repeatCount="indefinite"/></circle>
    <text x="22" y="118" class="n" font-size="15" letter-spacing="4.5" fill="{EMBER}">SOLAR WIND · 2010 – 2024</text>
    <text x="-6" y="252" class="s" font-size="170" fill="{INK}" letter-spacing="-2">Helios</text>
    <rect x="2" y="282" width="330" height="1.5" fill="url(#rule)"/>
    <text x="0" y="334" class="s" font-size="40" fill="{INK}">The wind from the <tspan font-style="italic" fill="{WARM}">Sun</tspan></text>
    <text x="0" y="378" class="n" font-size="16" fill="{DIM}">Four detectors · 131,496 hours · tested against geomagnetic storms</text>
  </g>
</g>'''
    write("title.svg", svg(W, H, body, fonts(italic=True), "Helios: the wind from the Sun"))


# ---------------------------------------------------------------- headline numbers
def stats():
    W, H = 1200, 250
    items = [
        ("58", "of 93", "storms in 2021–2024 had a", "detector B alert near onset", EMBER),
        ("12.9", "", "matches expected by chance", "95th percentile 19", WARM),
        ("50", "", "of those alerts started", "before the storm began", COL["C"]),
        ("3 h", "", "median lead", "across matched storms", COL["D"]),
    ]
    gap, cw = 20, (W - 60) / 4
    body = []
    for i, (big, small, l1, l2, c) in enumerate(items):
        x = i * (cw + gap)
        body.append(f'''<g transform="translate({x:.1f} 0)">
  <defs><radialGradient id="sg{i}" cx=".2" cy="0" r="1"><stop offset="0" stop-color="{c}" stop-opacity=".2"/><stop offset="1" stop-color="{c}" stop-opacity="0"/></radialGradient></defs>
  <rect width="{cw:.1f}" height="{H}" rx="20" fill="{BG}"/><rect width="{cw:.1f}" height="{H}" rx="20" fill="url(#sg{i})"/>
  <rect x=".5" y=".5" width="{cw - 1:.1f}" height="{H - 1}" rx="20" fill="none" stroke="rgba(236,230,218,.14)"/>
  <rect x="28" y="0" width="56" height="3" fill="{c}"/>
  <text x="28" y="134" class="s" font-size="96" fill="{c}" letter-spacing="-1">{big}<tspan class="s" font-size="34" fill="{INK}" dx="8">{small}</tspan></text>
  <text x="28" y="184" class="n" font-size="18" fill="{INK}">{l1}</text>
  <text x="28" y="210" class="n" font-size="18" fill="{DIM}">{l2}</text>
</g>''')
    write("stats.svg", svg(W, H, "".join(body), fonts(), "58 of 93 storms matched; 12.9 by chance; 50 before onset; 3 h median lead"))


# ---------------------------------------------------------------- detectors
def detectors():
    W, H = 1200, 350
    rows = [
        ("A", "Rolling median", "Largest deviation|from the previous week", 42, 37, "5.5 h", "statistics"),
        ("B", "Isolation Forest", "Five solar-wind channels,|one hour at a time", 58, 50, "3 h", "primary"),
        ("C", "Forest + history", "Adds the recent history|of each channel", 54, 45, "4 h", "machine learning"),
        ("D", "Forest + physics", "Adds physical|solar-wind proxies", 60, 54, "4 h", "machine learning"),
    ]
    gap, cw = 20, (W - 60) / 4
    body = []
    for i, (m, name, desc, hits, early, lead, tag) in enumerate(rows):
        c = COL[m]
        x = i * (cw + gap)
        bw = cw - 56
        primary = m == "B"
        body.append(f'''<g transform="translate({x:.1f} 0)">
  <defs><radialGradient id="dg{i}" cx=".15" cy="0" r="1.1"><stop offset="0" stop-color="{c}" stop-opacity="{.26 if primary else .16}"/><stop offset="1" stop-color="{c}" stop-opacity="0"/></radialGradient></defs>
  <rect width="{cw:.1f}" height="{H}" rx="20" fill="{BG}"/><rect width="{cw:.1f}" height="{H}" rx="20" fill="url(#dg{i})"/>
  <rect x=".5" y=".5" width="{cw - 1:.1f}" height="{H - 1}" rx="20" fill="none" stroke="{c if primary else 'rgba(236,230,218,.14)'}" stroke-opacity="{.7 if primary else 1}"/>
  <text x="28" y="88" class="s" font-size="72" fill="{c}">{m}</text>
  <text x="{cw - 28:.1f}" y="44" class="n" font-size="12" letter-spacing="2.4" fill="{c if primary else DIM}" text-anchor="end">{tag.upper()}</text>
  <text x="28" y="124" class="s" font-size="28" fill="{INK}">{name}</text>
  {''.join(f'<text x="28" y="{150 + k * 20}" class="n" font-size="15" fill="{DIM}">{t}</text>' for k, t in enumerate(desc.split('|')))}
  <text x="28" y="232" class="s" font-size="44" fill="{INK}">{hits}<tspan class="n" font-size="16" fill="{DIM}" dx="6">of 93 storms</tspan></text>
  <rect x="28" y="248" width="{bw:.1f}" height="8" rx="4" fill="rgba(236,230,218,.1)"/>
  <rect x="28" y="248" width="{bw * hits / 93:.1f}" height="8" rx="4" fill="{c}">
    <animate attributeName="width" from="0" to="{bw * hits / 93:.1f}" dur="{1.6 + i * 0.15:.2f}s" begin="0s" fill="freeze" calcMode="spline" keyTimes="0;1" keySplines=".2 .8 .2 1"/>
  </rect>
  <text x="28" y="296" class="n" font-size="16" fill="{INK}">{early} before onset</text>
  <text x="28" y="320" class="n" font-size="16" fill="{DIM}">median lead {lead}</text>
</g>''')
    write("detectors.svg", svg(W, H, "".join(body), fonts(), "Detectors A to D: storms matched in 2021-2024"))


# ---------------------------------------------------------------- pipeline
def pipeline():
    W, H = 1200, 270
    steps = [
        ("01", "Solar wind", ["NASA OMNI2, hourly", "speed · density · temperature", "field · Bz"], WARM),
        ("02", "Four detectors", ["A rolling median", "B · C · D Isolation Forests", "thresholds frozen 2016–17"], EMBER),
        ("03", "Alerts", ["2,252 intervals", "fixed and adaptive", "both test periods"], COL["C"]),
        ("04", "Storms", ["Kyoto Dst ≤ −50 nT", "93 storms, 2021–2024", "vs 1,000 random shifts"], COL["D"]),
    ]
    bw, gap = 252, (W - 4 * 252) / 3
    body = [f'<defs><marker id="ar" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="{EMBER}"/></marker></defs>']
    for i, (n, head, lines, c) in enumerate(steps):
        x = i * (bw + gap)
        body.append(f'''<g transform="translate({x:.1f} 20)">
  <defs><radialGradient id="pg{i}" cx=".2" cy="0" r="1"><stop offset="0" stop-color="{c}" stop-opacity=".2"/><stop offset="1" stop-color="{c}" stop-opacity="0"/></radialGradient></defs>
  <rect width="{bw}" height="230" rx="20" fill="{BG}"/><rect width="{bw}" height="230" rx="20" fill="url(#pg{i})"/>
  <rect x=".5" y=".5" width="{bw - 1}" height="229" rx="20" fill="none" stroke="rgba(236,230,218,.14)"/>
  <text x="26" y="44" class="n" font-size="13" letter-spacing="3" fill="{c}">{n}</text>
  <rect x="58" y="38" width="28" height="1.5" fill="{c}"/>
  <text x="26" y="96" class="s" font-size="36" fill="{INK}">{head}</text>
  {''.join(f'<text x="26" y="{140 + j * 26}" class="n" font-size="16" fill="{INK if j == 0 else DIM}">{t}</text>' for j, t in enumerate(lines))}
</g>''')
        if i < 3:
            ax = x + bw + 10
            body.append(f'<path d="M{ax:.1f} 135 H{ax + gap - 20:.1f}" stroke="{EMBER}" stroke-width="2" stroke-dasharray="5 6" marker-end="url(#ar)">'
                        f'<animate attributeName="stroke-dashoffset" from="22" to="0" dur="1s" repeatCount="indefinite"/></path>')
    write("pipeline.svg", svg(W, H, "".join(body), fonts(), "Solar wind to four detectors to alerts to storms"))


# ---------------------------------------------------------------- section titles
SECTIONS = [
    ("site", "01", "The interactive site", "Runs in your browser"),
    ("start", "02", "Quick start", "See it · check it · rebuild it"),
    ("how", "03", "How it works", "From the wind to the storm"),
    ("results", "04", "Results", "Held-out years 2021–2024"),
    ("stress", "05", "Stress tests", "Six ways we tried to break it"),
    ("repro", "06", "Reproduction", "38 of 38 outputs identical"),
    ("outputs", "07", "Reading the outputs", "Columns, rules and caveats"),
    ("layout", "08", "Repository layout", "Where everything lives"),
    ("credits", "09", "Data and credits", "Sources and borrowed parts"),
]


def headings():
    W, H = 1200, 96
    for key, n, head, sub in SECTIONS:
        body = f'''<defs><linearGradient id="r" x1="0" x2="1"><stop offset="0" stop-color="{EMBER}"/><stop offset=".45" stop-color="#ffd9b0" stop-opacity=".7"/><stop offset="1" stop-color="{EMBER}" stop-opacity="0"/></linearGradient></defs>
<text x="2" y="58" class="n" font-size="15" letter-spacing="3" fill="{EMBER}">{n}</text>
<text x="44" y="62" class="s" font-size="46" fill="{INK}">{head}</text>
<text x="{W - 2}" y="60" class="n" font-size="13" letter-spacing="2.6" fill="{WARM}" fill-opacity=".8" text-anchor="end">{sub.upper()}</text>
<rect x="2" y="84" width="{W - 4}" height="1.5" fill="url(#r)"/>'''
        write(f"h-{key}.svg", svg(W, H, body, fonts(), head))


if __name__ == "__main__":
    title()
    stats()
    detectors()
    pipeline()
    headings()
