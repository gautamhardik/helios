"""Limit 4: check the rule-based "shock" label against an independent list.

Run from the project root:  python robustness/shocks.py [--download]

Reference: the CfA Interplanetary Shock Database, Wind spacecraft yearly
summaries (https://lweb.cfa.harvard.edu/shocks/wi_data/). Wind sits about
200-260 Earth radii upstream, so a shock reaches the OMNI reference point
roughly 30-70 minutes after Wind sees it. A catalogue shock and a rule hour
are called a match when they fall within MATCH_H hours of each other after a
nominal 1 h propagation delay. The list is not guaranteed complete, so
"not in the list" is weaker evidence than "in the list".

Post-hoc. No rule or threshold is changed. Writes robustness/out/shock_*.csv.
"""
from pathlib import Path
import hashlib
import re
import sys
import urllib.request

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "robustness" / "sources"
OUT = ROOT / "robustness" / "out"
URL = "https://lweb.cfa.harvard.edu/shocks/wi_data/wi_{year}.html"
YEARS = range(2018, 2025)
H = pd.Timedelta(hours=1)
DELAY_H, MATCH_H = 1.0, 2.0


def fetch():
    SRC.mkdir(parents=True, exist_ok=True)
    rows = []
    for year in YEARS:
        req = urllib.request.Request(URL.format(year=year), headers={"User-Agent": "research-script"})
        data = urllib.request.urlopen(req, timeout=60).read()
        (SRC / f"wi_{year}.html").write_bytes(data)
        rows.append(dict(file=f"wi_{year}.html", url=URL.format(year=year), sha256=hashlib.sha256(data).hexdigest()))
    pd.DataFrame(rows).to_csv(SRC / "manifest.csv", index=False)


def catalogue():
    rows = []
    for year in YEARS:
        text = (SRC / f"wi_{year}.html").read_text(encoding="utf-8", errors="replace")
        cells = [re.sub(r"<[^>]+>", "", c).replace("&nbsp;", " ").strip() for c in re.findall(r"<td[^>]*>(.*?)</td>", text, flags=re.S | re.I)]
        for i in range(len(cells) - 9):
            y, mo, d, doy, ut, x, _, _, kind = cells[i:i + 9]
            if y == str(year) and re.fullmatch(r"\d{2}", mo) and re.fullmatch(r"\d{2}", d) and re.fullmatch(r"\d{4}", ut) and re.fullmatch(r"[FSN][FRN]", kind):
                rows.append(dict(time=pd.Timestamp(f"{y}-{mo}-{d} {ut[:2]}:{ut[2:]}", tz="UTC"), x_re=float(x), kind=kind))
    cat = pd.DataFrame(rows).drop_duplicates("time").sort_values("time").reset_index(drop=True)
    assert len(cat) > 50 and cat.time.is_monotonic_increasing
    return cat


def main():
    if "--download" in sys.argv or not (SRC / "wi_2024.html").exists():
        fetch()
    OUT.mkdir(parents=True, exist_ok=True)
    cat = catalogue()
    cat.to_csv(OUT / "shock_catalogue.csv", index=False)
    fast = cat[cat.kind == "FF"]

    hourly = pd.concat([pd.read_csv(ROOT / "data/processed" / f, index_col="utc", parse_dates=True)
                        for f in ["hourly.csv", "hourly_v2.csv"]]).loc["2018":]
    v, n, b = hourly.speed_kms, hourly.density_cm3, hourly.field_nT
    rule = (v.diff() >= 40) & (n >= 1.5 * n.shift()) & (b >= 1.5 * b.shift()) & (n.shift() > 0) & (b.shift() > 0)
    rule_hours = hourly.index[rule]
    arrive = (fast.time + pd.Timedelta(hours=DELAY_H)).to_numpy()

    def near(times, refs, pad):
        refs = np.sort(np.asarray(refs, dtype="datetime64[ns]"))
        t = np.asarray(times, dtype="datetime64[ns]")
        k = np.searchsorted(refs, t)
        gap = np.full(len(t), np.inf)
        for j in (k - 1, k):
            ok = (j >= 0) & (j < len(refs))
            gap[ok] = np.minimum(gap[ok], np.abs((t[ok] - refs[j[ok]]) / np.timedelta64(1, "h")))
        return gap <= pad

    # the hourly value for hour h covers [h, h+1): compare with its midpoint
    mid = (rule_hours + pd.Timedelta(minutes=30)).tz_localize(None)
    arr = pd.DatetimeIndex(arrive).tz_localize(None)
    rows = []
    for split, lo, hi in [("v1", 2018, 2020), ("v2", 2021, 2024), ("all", 2018, 2024)]:
        rm = mid[(mid.year >= lo) & (mid.year <= hi)]
        ca = arr[(arr.year >= lo) & (arr.year <= hi)]
        hit_rule = near(rm, ca, MATCH_H)
        hit_cat = near(ca, rm, MATCH_H)
        rows.append(dict(split=split, rule_hours=len(rm), rule_hours_with_catalogue_shock=int(hit_rule.sum()),
                         precision=hit_rule.mean() if len(rm) else np.nan,
                         catalogue_fast_forward=len(ca), catalogue_found_by_rule=int(hit_cat.sum()),
                         recall=hit_cat.mean() if len(ca) else np.nan))
    pd.DataFrame(rows).to_csv(OUT / "shock_rule.csv", index=False, float_format="%.4g")

    # the alerts that carry a shock label
    alerts = pd.read_csv(ROOT / "results/all_alerts.csv", parse_dates=["start", "end"])
    alerts = alerts[alerts.policy == "fixed"]
    out = []
    for split in ["v1", "v2"]:
        for m in "ABCD":
            a = alerts[(alerts.split == split) & (alerts.model == m)]
            for label, sub in [("labelled shock", a[a.type == "shock"]), ("shock rule fired, any label", a[a.proxy == "shock"]),
                               ("all alerts", a)]:
                s = sub.start.dt.tz_localize(None).to_numpy()
                e = sub.end.dt.tz_localize(None).to_numpy()
                refs = arr.to_numpy()
                inside = np.array([((refs >= s0 - np.timedelta64(int(MATCH_H * 60), "m")) & (refs <= e0 + np.timedelta64(int(MATCH_H * 60), "m"))).any()
                                   for s0, e0 in zip(s, e)], dtype=bool)
                out.append(dict(split=split, model=m, group=label, alerts=len(sub), with_catalogue_shock=int(inside.sum()),
                                share=inside.mean() if len(sub) else np.nan))
    pd.DataFrame(out).to_csv(OUT / "shock_alerts.csv", index=False, float_format="%.4g")

    pd.set_option("display.width", 200)
    print(cat.groupby([cat.time.dt.year, "kind"]).size().unstack(fill_value=0))
    print(pd.read_csv(OUT / "shock_rule.csv").to_string(index=False))
    t = pd.read_csv(OUT / "shock_alerts.csv")
    print(t[(t.split == "v2")].to_string(index=False))


if __name__ == "__main__":
    main()
