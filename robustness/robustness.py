"""Post-hoc robustness checks for the Helios limits.

Run from the project root:  python robustness/robustness.py

Everything here was added AFTER the frozen 2018-2024 evaluation. It reads the
saved alerts, scores and inputs, changes none of them, and writes tables to
robustness/out/. No threshold or rule is altered.

  latency.csv        limit 1: storm matches if each alert is issued 0-3 h late
  kp.csv             limit 2: the same storm test against Kp instead of Dst
  nulls.csv          limit 5: the original chance test and a stricter local one
  clusters.csv       limit 5: counts after merging clustered alerts and storms
  ejections.csv      limit 6: what separates caught from missed ejections
  ejection_rows.csv  limit 6: one row per catalogued ejection
"""
from pathlib import Path
import json

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "robustness" / "out"
H = pd.Timedelta(hours=1)
SPLITS = {"v1": ("2018", "2020"), "v2": ("2021", "2024")}
MODELS = "ABCD"


def read(name):
    return pd.read_csv(ROOT / "data/processed" / name, index_col="utc", parse_dates=True)


def episodes(low_index):
    """Group flagged hours into episodes; a gap of 12 h or more starts a new one."""
    s = low_index.to_series()
    return [g.index[0] for _, g in s.groupby(s.diff().ge(12 * H).cumsum())]


def leads(starts, onsets):
    """Earliest start in the inclusive [-24, +6] h window around each onset; NaN if none."""
    s = np.sort(np.asarray(starts, dtype=float))
    o = np.asarray(onsets, dtype=float)
    x = o - np.r_[s, np.inf][np.searchsorted(s, o - 24)]
    return np.where(x >= -6, x, np.nan)


def hours(times, origin):
    return ((pd.DatetimeIndex(times) - origin) / H).to_numpy()


def year_blocks(index):
    out = []
    for year in index.year.unique():
        yr = index[index.year == year]
        out.append(((yr[0] - index[0]) / H, len(yr)))
    return out


def null_hits(x, on, index, mode, n=1000, seed=42):
    """Chance storm matches. mode 'year': one circular shift per calendar year by
    whole days (the frozen protocol). mode 'local': shifts of 3 to 15 days either
    way, so alerts stay inside the same active weeks."""
    rng = np.random.default_rng(seed)
    parts = []
    for offset, length in year_blocks(index):
        block = x[(x >= offset) & (x < offset + length)]
        if mode == "year":
            shift = 24 * rng.integers(length // 24, size=(n, 1))
        else:
            shift = 24 * rng.integers(3, 16, size=(n, 1)) * rng.choice([-1, 1], size=(n, 1))
        parts.append(offset + (block - offset + shift) % length)
    return np.array([np.isfinite(leads(t, on)).sum() for t in np.hstack(parts)])


def omni(year):
    folder = "raw" if year <= 2020 else "extension"
    return pd.read_csv(ROOT / "data" / folder / f"omni2_{year}.dat", sep=r"\s+", header=None)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    hourly = pd.concat([read("hourly.csv"), read("hourly_v2.csv")]).loc["2018":]
    alerts = pd.read_csv(ROOT / "results/all_alerts.csv", parse_dates=["start", "end"])
    alerts = alerts[alerts.policy == "fixed"]
    summary = pd.read_csv(ROOT / "results/storm_summary.csv").set_index(["split", "policy", "model"])
    kp = pd.Series(np.concatenate([omni(y)[38].to_numpy() for y in range(2018, 2025)]) / 10, index=hourly.index)
    assert kp.max() <= 9

    latency, kp_rows, nulls, clusters = [], [], [], []
    for split, (lo, hi) in SPLITS.items():
        dst = hourly.loc[lo:hi, "dst_nT"]
        origin = dst.index[0]
        on = hours(episodes(dst[dst <= -50].index), origin)
        for m in MODELS:
            a = alerts[(alerts.split == split) & (alerts.model == m)]
            x = hours(a.start, origin)
            ref = summary.loc[(split, "fixed", m)]

            # limit 1: the alert is issued `delay` hours after the flagged hour begins
            for delay in range(4):
                lead = leads(x + delay, on)
                hit = np.isfinite(lead)
                latency.append(dict(split=split, model=m, delay_h=delay, storms=len(on), hits=int(hit.sum()),
                                    before_onset=int((lead[hit] > 0).sum()),
                                    median_lead_h=float(np.median(lead[hit])) if hit.any() else np.nan))
            assert latency[-4]["hits"] == ref.hits and latency[-4]["before_onset"] == ref.early

            # limit 5: original and stricter chance tests
            hits = int(np.isfinite(leads(x, on)).sum())
            for mode in ["year", "local"]:
                null = null_hits(x, on, dst.index, mode)
                nulls.append(dict(split=split, model=m, scheme=mode, storms=len(on), hits=hits,
                                  null_mean=null.mean(), null_p95=float(np.quantile(null, 0.95)),
                                  null_max=int(null.max()), p=(1 + (null >= hits).sum()) / (len(null) + 1)))
            assert abs(nulls[-2]["null_mean"] - ref.null_mean) < 1e-9

            # limit 5: merge alerts closer than 24 h, and storms closer than 72 h
            order = a.sort_values("start")
            gap = (order.start - order.end.shift()).ge(24 * H) | order.end.shift().isna()
            first = hours(order.start[gap], origin)
            group = np.r_[True, np.diff(on) >= 72]
            group_on = on[group]
            ids = np.cumsum(group) - 1
            hit_storm = np.isfinite(leads(x, on))
            group_hit = np.array([hit_storm[ids == g].any() for g in range(group.sum())])
            null = null_hits(first, group_on, dst.index, "year")
            c_hits = int(np.isfinite(leads(first, group_on)).sum())
            clusters.append(dict(split=split, model=m, alerts=len(a), alert_clusters=int(gap.sum()),
                                 storms=len(on), storm_groups=int(group.sum()), groups_matched=int(group_hit.sum()),
                                 cluster_start_hits=c_hits, cluster_null_mean=null.mean(),
                                 cluster_null_p95=float(np.quantile(null, 0.95)),
                                 cluster_p=(1 + (null >= c_hits).sum()) / (len(null) + 1)))

            # limit 2: Kp storms (Kp >= 5, NOAA G1 and above) instead of Dst storms
            k = kp.loc[lo:hi]
            for level in [5, 6]:
                kon = hours(episodes(k[k >= level].index), origin)
                lead = leads(x, kon)
                hit = np.isfinite(lead)
                null = null_hits(x, kon, dst.index, "year")
                kp_rows.append(dict(split=split, model=m, kp_level=level, kp_storms=len(kon), hits=int(hit.sum()),
                                    before_onset=int((lead[hit] > 0).sum()), null_mean=null.mean(),
                                    null_p95=float(np.quantile(null, 0.95)),
                                    p=(1 + (null >= hit.sum()).sum()) / (len(null) + 1),
                                    dst_storms=len(on),
                                    dst_storms_with_kp=int(sum(np.abs(kon - o).min() <= 24 for o in on)) if len(kon) else 0))

    pd.DataFrame(latency).to_csv(OUT / "latency.csv", index=False, float_format="%.6g")
    pd.DataFrame(kp_rows).to_csv(OUT / "kp.csv", index=False, float_format="%.6g")
    pd.DataFrame(nulls).to_csv(OUT / "nulls.csv", index=False, float_format="%.6g")
    pd.DataFrame(clusters).to_csv(OUT / "clusters.csv", index=False, float_format="%.6g")

    # limit 6: what the missed ejections look like
    audit = pd.read_csv(ROOT / "results/catalogue_audit.csv", parse_dates=["start", "end"])
    audit = audit[(audit.policy == "fixed") & (audit.available_h > 0)]
    rows = []
    for r in audit[audit.model == "B"].itertuples():
        w = hourly.loc[r.start.ceil("h"): r.end - H]
        after = hourly.loc[r.start.ceil("h"): r.end + 23 * H, "dst_nT"]
        rows.append(dict(id=r.id, split=r.split, start=r.start, duration_h=(r.end - r.start) / H,
                         max_speed=w.speed_kms.max(), max_field=w.field_nT.max(), min_bz=w.bz_gsm_nT.min(),
                         max_density=w.density_cm3.max(), min_dst=after.min(), storm=bool(after.min() <= -50),
                         **{"hit_" + m: bool(audit[(audit.model == m) & (audit.id == r.id)].hit.iloc[0]) for m in MODELS}))
    ej = pd.DataFrame(rows)
    ej.to_csv(OUT / "ejection_rows.csv", index=False, float_format="%.6g")
    table = []
    for split in SPLITS:
        e = ej[ej.split == split]
        for m in MODELS:
            hit = e["hit_" + m]
            for label, sub in [("caught", e[hit]), ("missed", e[~hit])]:
                table.append(dict(split=split, model=m, group=label, ejections=len(sub),
                                  with_storm=int(sub.storm.sum()),
                                  median_max_speed=sub.max_speed.median(), median_max_field=sub.max_field.median(),
                                  median_min_bz=sub.min_bz.median(), median_min_dst=sub.min_dst.median()))
            table.append(dict(split=split, model=m, group="storm-producing ejections caught",
                              ejections=int(e.storm.sum()), with_storm=int((e.storm & hit).sum())))
    pd.DataFrame(table).to_csv(OUT / "ejections.csv", index=False, float_format="%.6g")

    pd.set_option("display.width", 200)
    for name in ["latency", "kp", "nulls", "clusters", "ejections"]:
        t = pd.read_csv(OUT / f"{name}.csv")
        print("\n==", name)
        print(t[(t.split == "v2") & t.model.isin(["A", "B"])].to_string(index=False))


if __name__ == "__main__":
    main()
