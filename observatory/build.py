"""Build the Helios Observatory site data and the single-file page.

Run from the project root:  python observatory/build.py
Reads only the project's result tables. Writes observatory/data.js and
Helios-Observatory.html (everything inlined, works offline). model.js, the
exported forest for the lab, comes from export_model.py; run that first if
it is missing.
"""
from pathlib import Path
import base64
import json
import re

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT / "observatory"
H = pd.Timedelta(hours=1)
T0 = pd.Timestamp("2018-01-01", tz="UTC")
MODELS = "ABCD"


def hours(series):
    return ((pd.to_datetime(series, utc=True) - T0) / H).astype(int)


def clean(values, digits):
    out = []
    for v in values:
        if v is None or (isinstance(v, float) and np.isnan(v)):
            out.append(None)
        else:
            out.append(int(v) if digits == 0 else round(float(v), digits))
    return out


def build_data():
    hourly = pd.concat(
        [pd.read_csv(ROOT / "data/processed" / f, index_col="utc", parse_dates=True)
         for f in ["hourly.csv", "hourly_v2.csv"]]
    )
    total_hours = len(hourly)
    training = hourly.loc[:"2015"]
    h = hourly.loc["2018":]
    assert h.index[0] == T0 and len(h) == 61368

    alerts = pd.read_csv(ROOT / "results/all_alerts.csv")
    types = ["catalogued ICME", "shock", "ICME-like", "SIR/CIR", "high-speed stream", "unclassified"]
    a = alerts.assign(s=hours(alerts.start), e=hours(alerts.end)).sort_values(["s", "model"])
    alert_rows = [
        [int(r.s), int(r.e), MODELS.index(r.model), 0 if r.policy == "fixed" else 1,
         types.index(r.type), 1 if r.geoeffective == "yes" else 0, int(r.minimum_dst_nT),
         int(r.max_speed_kms), round(float(r.max_density_cm3), 1), int(round(r.max_temperature_K / 1000)),
         round(float(r.max_field_nT), 1), round(float(r.min_bz), 1)]
        for r in a.itertuples()
    ]

    ep = pd.read_csv(ROOT / "results/storm_episodes.csv")
    storms = []
    for onset, g in ep.groupby("onset", sort=True):
        first = g.iloc[0]
        masks, leads = [], []
        for policy in ["fixed", "adaptive"]:
            sub = g[g.policy == policy].set_index("model")
            masks.append(sum(1 << i for i, m in enumerate(MODELS) if bool(sub.loc[m, "hit"])))
            leads.append([None if pd.isna(sub.loc[m, "lead_h"]) else int(sub.loc[m, "lead_h"]) for m in MODELS])
        storms.append([int(hours(pd.Series([onset]))[0]), int(hours(pd.Series([first.end]))[0]),
                       int(first.minimum), int(hours(pd.Series([first.trough]))[0]), masks[0], masks[1], leads[0]])

    audit = pd.read_csv(ROOT / "results/catalogue_audit.csv")
    icmes = []
    for _, g in audit.groupby("id", sort=False):
        first = g.iloc[0]
        masks = [sum(1 << MODELS.index(m) for m in g[(g.policy == p) & g.hit].model) for p in ["fixed", "adaptive"]]
        icmes.append([int(hours(pd.Series([first.start]))[0]), int(hours(pd.Series([first.end]))[0]), *masks])
    icmes.sort()

    summary = pd.read_csv(ROOT / "results/storm_summary.csv").set_index(["split", "policy", "model"])
    quiet = pd.read_csv(ROOT / "results/quiet_start.csv").set_index(["split", "model"])
    paired = pd.read_csv(ROOT / "results/paired_v2.csv").set_index(["endpoint", "contrast"])
    kinds = pd.read_csv(ROOT / "results/classification.csv")
    checks = pd.read_csv(ROOT / "results/structure_checks.csv")

    S = {"hours_total": total_hours, "hours_view": len(h)}
    for split in ["v1", "v2"]:
        block = {"storms": int(summary.loc[(split, "fixed", "B"), "storms"]),
                 "base": float(summary.loc[(split, "fixed", "B"), "base_rate"]),
                 "icmes": int(summary.loc[(split, "fixed", "B"), "icme_eligible"])}
        for m in MODELS:
            r, q = summary.loc[(split, "fixed", m)], quiet.loc[(split, m)]
            ad = summary.loc[(split, "adaptive", m)]
            block[m] = dict(
                alerts=int(r.alerts), hours=int(r.hours), hits=int(r.hits), early=int(r.early),
                lead=float(r.median_lead_h), after=float(r.after_rate), lift=float(r.lift),
                chance=float(r.null_mean), p95=float(r.null_p95), icme=int(r.icme_hits),
                quiet_rate=float(q.rate), quiet_base=float(q.base_rate), quiet_ratio=float(q.ratio),
                quiet_n=int(q.quiet_alerts), quiet_hits=int(q.new_onsets),
                ad_hits=int(ad.hits), ad_hours=int(ad.hours),
            )
        S[split] = block
    S["gain"] = {
        m: [round(-100 * float(paired.loc[("storm", "A minus " + m), k]), 1) for k in ["difference", "high", "low"]]
        for m in "BCD"
    }
    k2 = kinds[(kinds.split == "v2") & (kinds.policy == "fixed")].set_index("type").reindex(types)
    S["kinds"] = [[t, int(k2.loc[t, "alerts"]), int(k2.loc[t, "geo"])] for t in types]
    S["labelled"] = int(k2.alerts.sum() - k2.loc["unclassified", "alerts"])
    S["alerts_v2"] = int(k2.alerts.sum())
    S["checks"] = [[r.label, round(float(r.precision), 3), round(float(r.recall), 3)] for r in checks.itertuples()]
    S["median"] = {k: float(training[c].median()) for k, c in
                   [("V", "speed_kms"), ("N", "density_cm3"), ("T", "temperature_K"), ("B", "field_nT")]}
    S["catalogue"] = len(alerts)

    # post-hoc robustness checks (robustness/robustness.py and shocks.py)
    rb = ROOT / "robustness/out"
    pick = lambda name, **where: pd.read_csv(rb / name).query(" and ".join(f"{k}=={v!r}" for k, v in where.items())).iloc[0]
    late = pd.read_csv(rb / "latency.csv").query("split=='v2' and model=='B'").set_index("delay_h")
    kpr = pick("kp.csv", split="v2", model="B", kp_level=5)
    loc = pick("nulls.csv", split="v2", model="B", scheme="local")
    clu = pick("clusters.csv", split="v2", model="B")
    ejt = pd.read_csv(rb / "ejections.csv").query("split=='v2' and model=='B'").set_index("group")
    sha = pd.read_csv(rb / "shock_alerts.csv").query("split=='v2' and group=='labelled shock'")
    assert late.loc[0, "before_onset"] == S["v2"]["B"]["early"]
    blind_all = pd.read_csv(rb / "blind.csv").set_index("model")
    bl = blind_all.loc["B"]
    bs = pd.read_csv(rb / "blind_storms.csv", parse_dates=["onset"])
    t0b = pd.Timestamp("2025-01-01", tz="UTC")
    blind_strip = [[int((r.onset - t0b) / pd.Timedelta(hours=1)), int(r.minimum), int(pd.notna(r.lead_B)), r.onset.strftime("%d %b %Y %H:%M")] for r in bs.itertuples()]
    assert sum(s[2] for s in blind_strip) == int(bl.hits) and len(blind_strip) == int(bl.storms)
    S["rb"] = dict(
        late2_hits=int(late.loc[2, "hits"]), late1=int(late.loc[1, "before_onset"]), late2=int(late.loc[2, "before_onset"]), late3=int(late.loc[3, "before_onset"]),
        kp_hits=int(kpr.hits), kp_storms=int(kpr.kp_storms), kp_chance=float(kpr.null_mean),
        local_mean=float(loc.null_mean), local_max=int(loc.null_max),
        groups_hit=int(clu.groups_matched), groups=int(clu.storm_groups),
        ej_storm=int(ejt.loc["storm-producing ejections caught", "ejections"]),
        ej_storm_hit=int(ejt.loc["storm-producing ejections caught", "with_storm"]),
        ej_field_miss=float(ejt.loc["missed", "median_max_field"]), ej_field_hit=float(ejt.loc["caught", "median_max_field"]),
        shock_ok=int(sha.with_catalogue_shock.sum()), shock_n=int(sha.alerts.sum()),
        models=[[r.model, r["name"].replace(" (statistics)", ""), int(r.hits_at_825_hours), int(r.hits), int(r.alert_hours)] for _, r in pd.read_csv(rb / "models.csv").iterrows()], blind_by=[[int(blind_all.loc[m, "hits"]), float(blind_all.loc[m, "null_mean"])] for m in "ABCD"], blind_span=int(blind_all.loc["B", "hours"]), blind_strip=blind_strip, blind_hits=int(bl.hits), blind_storms=int(bl.storms), blind_chance=float(bl.null_mean), blind_max=int(bl.null_max),
    )

    # The page states these numbers in prose. Stop if the tables ever disagree.
    b = S["v2"]["B"]
    assert (b["hits"], S["v2"]["storms"], b["early"], b["icme"]) == (58, 93, 50, 35), b
    assert round(b["chance"], 1) == 12.9 and round(b["lift"], 1) == 4.6 and round(b["quiet_ratio"], 1) == 5.6
    assert total_hours == 131496 and S["catalogue"] == 2252 and len(storms) == 114 and len(icmes) == 102

    data = dict(
        t0=int(T0.timestamp() // 3600), n=len(h),
        V=clean(h.speed_kms.tolist(), 0), N=clean(h.density_cm3.tolist(), 1),
        T=clean(h.temperature_K.tolist(), 0), B=clean(h.field_nT.tolist(), 1),
        Z=clean(h.bz_gsm_nT.tolist(), 1), D=clean(h.dst_nT.tolist(), 0),
        alerts=alert_rows, types=types, storms=storms, icmes=icmes, S=S,
    )
    text = "window.HELIOS=" + json.dumps(data, separators=(",", ":")) + ";\n"
    (SITE / "data.js").write_text(text, encoding="utf-8")
    print(f"data.js  {len(text)/1e6:.2f} MB  ·  {len(alert_rows)} alerts  ·  {len(storms)} storms  ·  {len(icmes)} ICMEs")


def build_single():
    html = (SITE / "index.html").read_text(encoding="utf-8")
    css = (SITE / "style.css").read_text(encoding="utf-8")

    def font(match):
        raw = (SITE / "assets" / match.group(1)).read_bytes()
        return "url(data:font/woff2;base64," + base64.b64encode(raw).decode() + ")"

    css = re.sub(r"url\(assets/([\w-]+\.woff2)\)", font, css)
    html = html.replace('<link rel="stylesheet" href="style.css">', "<style>" + css + "</style>")

    def script(match):
        body = (SITE / match.group(1)).read_text(encoding="utf-8")
        if match.group(1).endswith("three.js"):
            body = re.sub(r"\Aconsole\.warn\([^\n]*deprecated[^\n]*\),\n", "void 0,\n", body)
        return "<script>" + body.replace("</script", "<\\/script") + "</script>"

    music = SITE / "assets" / "liminal-rest.mp3"
    if music.exists():
        tag = '<script src="sound.js"></script>'
        assert html.count(tag) == 1
        embed = "window.HELIOS_MUSIC='data:audio/mpeg;base64," + base64.b64encode(music.read_bytes()).decode() + "';"
        html = html.replace(tag, "<script>" + embed + "</script>\n" + tag)
    else:
        print("note: observatory/assets/liminal-rest.mp3 not found; building without the sound button")
        html = re.sub(r'\s*<button id="sound"[^>]*>.*?</button>', "", html, count=1, flags=re.S)
    html = re.sub(r'<script src="([\w./-]+)"></script>', script, html)
    html = html.replace('href="../docs/', 'href="docs/').replace('href="../results/', 'href="results/')
    out = ROOT / "Helios-Observatory.html"
    out.write_text(html, encoding="utf-8")
    print(f"{out.name}  {out.stat().st_size/1e6:.2f} MB")


if __name__ == "__main__":
    build_data()
    if (SITE / "index.html").exists():
        build_single()
