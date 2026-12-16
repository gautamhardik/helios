"""Limit 3: a blind run on data that did not exist when the rules were fixed.

Run from the project root:  python robustness/blind.py

Inputs: data/blind/omni2_2025.dat and omni2_2026.dat (NASA SPDF hourly OMNI2,
see data/blind/manifest.csv). Solar wind comes from the same words the
notebooks use; Dst is OMNI2 word 41, which equalled the project's Kyoto Dst
for every hour of 2019 and 2024.

Nothing is fitted or tuned here. The four detectors are rebuilt exactly as in
notebooks 04/05 (training hours 2010-2015, seed 42) and the frozen thresholds
of docs/protocol_v2.json are applied. Storm and matching rules are the frozen
ones. The period ends at the last full day with solar-wind data.

Writes robustness/out/blind.csv, blind_alerts.csv and blind_storms.csv.
"""
from io import StringIO
from pathlib import Path
import json
import sys
import warnings

import numpy as np
import pandas as pd
from numpy.lib.stride_tricks import sliding_window_view
from sklearn.ensemble import IsolationForest

sys.path.insert(0, str(Path(__file__).resolve().parent))
from robustness import ROOT, OUT, H, episodes, leads, hours, null_hits  # noqa: E402

SCHEMA = {25: ("speed_kms", 9999), 24: ("density_cm3", 999.9), 23: ("temperature_K", 9999999),
          9: ("field_nT", 999.9), 17: ("bz_gsm_nT", 999.9)}


def load(path, year):
    t = pd.read_csv(path, sep=r"\s+", header=None)
    assert t.shape[1] == 55
    index = pd.date_range(str(year), str(year + 1), freq="h", inclusive="left", tz="UTC", name="utc")
    assert np.array_equal(t.iloc[:, :3].values, np.c_[index.year, index.dayofyear, index.hour])
    out = pd.DataFrame({name: t[word - 1].mask(t[word - 1].eq(fill)) for word, (name, fill) in SCHEMA.items()})
    out["dst_nT"] = t[40].mask(t[40].ge(99999))
    out["kp"] = t[38].mask(t[38].ge(99)) / 10
    out.index = index
    return out


def robust_z(series):
    past = sliding_window_view(np.pad(series.to_numpy(dtype=float), (168, 0), constant_values=np.nan), 168)[:-1]
    enough = np.isfinite(past).sum(axis=1) >= 135
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        center = np.nanmedian(past, axis=1)
        scale = 1.4826 * np.nanmedian(np.abs(past - center[:, None]), axis=1)
    return (series - center) / np.where(enough & (scale > 0), scale, np.nan), enough, enough & (scale == 0)


def rounded(frame):
    return pd.read_csv(StringIO(frame.to_csv(float_format="%.12g")), index_col=0, parse_dates=True)


def runs(values, threshold):
    flags = (values >= threshold).to_numpy(dtype=int)
    edges = np.diff(np.r_[0, flags, 0])
    start, stop = np.flatnonzero(edges == 1), np.flatnonzero(edges == -1)
    return pd.DataFrame(dict(start=values.index[start], end=values.index[stop - 1] + H, duration_h=stop - start))


def main():
    read = lambda n: pd.read_csv(ROOT / "data/processed" / n, index_col="utc", parse_dates=True, float_precision="round_trip")
    old = read("hourly_v2.csv")
    new = pd.concat([load(ROOT / f"data/blind/omni2_{y}.dat", y) for y in (2025, 2026)])
    wind_ok = new.iloc[:, :5].notna().all(axis=1)
    last = wind_ok[wind_ok].index[-1].floor("D") - H            # last full day with solar wind
    new = new.loc[:last]
    assert new.dst_nT.notna().all(), "Dst missing inside the blind period"

    # the same Dst column agrees with the project's Kyoto values where they overlap
    check = load(ROOT / "data/extension/omni2_2024.dat", 2024)
    assert (check.dst_nT == old.loc["2024", "dst_nT"]).all()

    cols = list(old.columns[:5])
    wind = pd.concat([old.loc["2024-12-01":, cols], new[cols]])
    complete = wind.notna().all(axis=1)
    history = complete.rolling(7).sum().eq(7)
    temporal = pd.concat([wind.diff(1).add_suffix("_d1"), wind.diff(6).add_suffix("_d6"),
                          wind.rolling(6).std().add_suffix("_sd6")], axis=1)
    temporal.loc[~history] = np.nan
    physics = pd.DataFrame(index=wind.index)
    physics["south_nT"] = (-wind.bz_gsm_nT).clip(lower=0)
    physics["electric_mVm"] = wind.speed_kms * physics.south_nT / 1000
    physics["pressure_nPa"] = 1.6726e-6 * wind.density_cm3 * wind.speed_kms ** 2
    features = pd.concat([wind, temporal, physics], axis=1)
    z = pd.DataFrame(index=wind.index)
    enough = np.ones(len(wind), dtype=bool)
    zero = np.zeros(len(wind), dtype=bool)
    for name in wind:
        z[name], valid, flat = robust_z(wind[name])
        enough &= valid
        zero |= flat
    eligible = (history & enough & ~zero).loc["2025":]
    features, z = rounded(features), rounded(z)

    train = read("features.csv").loc[:"2015"]
    train = train[train.notna().all(axis=1) & read("robust_z.csv").loc[:"2015"].notna().all(axis=1)]
    assert features.columns.equals(train.columns)
    protocol = json.loads((ROOT / "docs/protocol.json").read_text())
    fixed = json.loads((ROOT / "docs/protocol_v2.json").read_text())["fixed"]
    scores = pd.DataFrame(index=new.index)
    scores["A"] = z.loc[eligible.index[eligible]].abs().max(axis=1)
    sealed = read("scores_v2.csv")
    for m, w in protocol["widths"].items():
        forest = IsolationForest(**protocol["forest"], random_state=42, n_jobs=2).fit(train.iloc[:, :w])
        scores.loc[eligible, m] = -forest.score_samples(features.loc[eligible.index[eligible]].iloc[:, :w])
        # the rebuilt forest must be the one that produced the sealed 2021-2024 scores
        probe = sealed[m].dropna().loc["2024-06"]
        old_features = read("hourly_v2.csv") if w == 5 else None
        if old_features is not None:
            again = -forest.score_samples(old_features.loc[probe.index, cols])
            assert np.abs(again - probe.to_numpy()).max() < 1e-12
    scores.to_csv(OUT / "blind_scores.csv", float_format="%.12g")

    dst, origin = new.dst_nT, new.index[0]
    storms = episodes(dst[dst <= -50].index)
    on = hours(storms, origin)
    kon = hours(episodes(new.kp[new.kp >= 5].index), origin)
    months = len(new) / (24 * 30.4375)
    rows, alert_rows = [], []
    storm_table = pd.DataFrame(dict(onset=storms))
    storm_table["minimum"] = [dst.loc[s: s + 71 * H].min() for s in storms]
    for m in "ABCD":
        a = runs(scores[m], fixed[m])
        x = hours(a.start, origin)
        lead = leads(x, on)
        hit = np.isfinite(lead)
        null = null_hits(x, on, new.index, "year")
        local = null_hits(x, on, new.index, "local")
        klead = leads(x, kon)
        knull = null_hits(x, kon, new.index, "year")
        late2 = leads(x + 2, on)
        rows.append(dict(
            model=m, start=str(new.index[0])[:10], end=str(new.index[-1])[:10], hours=len(new), eligible_h=int(eligible.sum()),
            alerts=len(a), alerts_per_month=len(a) / months, alert_hours=int(a.duration_h.sum()),
            storms=len(on), hits=int(hit.sum()), before_onset=int((lead[hit] > 0).sum()),
            median_lead_h=float(np.median(lead[hit])) if hit.any() else np.nan,
            null_mean=null.mean(), null_p95=float(np.quantile(null, 0.95)), null_max=int(null.max()),
            p=(1 + (null >= hit.sum()).sum()) / (len(null) + 1),
            local_null_mean=local.mean(), local_null_max=int(local.max()),
            before_onset_2h_late=int((late2[np.isfinite(late2)] > 0).sum()),
            kp_storms=len(kon), kp_hits=int(np.isfinite(klead).sum()), kp_null_mean=knull.mean()))
        storm_table["lead_" + m] = lead
        alert_rows.append(a.assign(model=m, peak=[scores[m].loc[s: e - H].max() for s, e in zip(a.start, a.end)]))
    pd.DataFrame(rows).to_csv(OUT / "blind.csv", index=False, float_format="%.6g")
    pd.concat(alert_rows).to_csv(OUT / "blind_alerts.csv", index=False, float_format="%.6g")
    storm_table.to_csv(OUT / "blind_storms.csv", index=False, float_format="%.6g")
    pd.set_option("display.width", 250)
    print(pd.DataFrame(rows).T.to_string())
    print(storm_table.sort_values("minimum").head(8).to_string(index=False))


if __name__ == "__main__":
    main()
