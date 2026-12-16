"""Other model families on the same test: is the Isolation Forest the right choice?

Run from the project root:  python robustness/models.py

Added AFTER the frozen 2018-2024 evaluation; it changes no frozen number.
Three further detectors are given exactly what detector B gets:

  inputs      the five hourly measurements
  training    eligible hours of 2010-2015
  threshold   set on 2016-2017 so the detector flags exactly as many hours
              there as B does at its frozen threshold, never touched again
  test        2021-2024 storms, frozen storm and matching rules, 1,000 shifts

  M  robust Mahalanobis distance (minimum covariance determinant) - statistics
  L  Local Outlier Factor, 20 neighbours                          - density
  S  One-Class SVM, RBF kernel, nu 0.02, 10,000 training hours    - boundary

Inputs to M, L and S are standardised on the training hours, with density and
temperature on a log scale. Nothing was tuned: each setting is the library
default or stated above, and each model was run once.

The last three columns are descriptive only: each detector is cut to the 825
test hours B flags, which needs a threshold chosen on the test years.

Writes robustness/out/models.csv.
"""
from pathlib import Path
import json
import sys

import numpy as np
import pandas as pd
from sklearn.covariance import MinCovDet
from sklearn.neighbors import LocalOutlierFactor
from sklearn.preprocessing import StandardScaler
from sklearn.svm import OneClassSVM

sys.path.insert(0, str(Path(__file__).resolve().parent))
from robustness import ROOT, OUT, H, episodes, leads, hours, null_hits  # noqa: E402
from blind import runs  # noqa: E402

NAMES = {"A": "Rolling median (statistics)", "B": "Isolation Forest", "C": "Isolation Forest + history",
         "D": "Isolation Forest + physics", "M": "Robust Mahalanobis (statistics)",
         "L": "Local Outlier Factor", "S": "One-Class SVM"}


def shape(frame):
    out = frame.copy()
    for c in ["density_cm3", "temperature_K"]:
        out[c] = np.log10(out[c].clip(lower=1e-3))
    return out


def main():
    read = lambda n: pd.read_csv(ROOT / "data/processed" / n, index_col="utc", parse_dates=True, float_precision="round_trip")
    protocol = json.loads((ROOT / "docs/protocol_v2.json").read_text())
    old_scores, sealed = read("scores_42.csv"), read("scores_v2.csv")
    full = read("features.csv")
    ok = full.notna().all(axis=1) & read("robust_z.csv").reindex(full.index).notna().all(axis=1)
    features = full.iloc[:, :5]
    train = features.loc[:"2015"][ok.loc[:"2015"]]
    calib = features.loc["2016":"2017"][ok.loc["2016":"2017"]]
    v2 = read("hourly_v2.csv")
    test = v2.loc[sealed["B"].notna(), features.columns]

    # alert budget: the hours B flags in the calibration years at its frozen threshold
    budget = int((old_scores["B"].reindex(calib.index) >= protocol["fixed"]["B"]).sum())
    print("calibration hours", len(calib), "budget", budget)

    scaler = StandardScaler().fit(shape(train))
    X = lambda f: scaler.transform(shape(f))
    sample = np.random.default_rng(42).choice(len(train), 10000, replace=False)
    fitted = {
        "M": MinCovDet(random_state=42).fit(X(train)),
        "L": LocalOutlierFactor(n_neighbors=20, novelty=True).fit(X(train)),
        "S": OneClassSVM(kernel="rbf", gamma="scale", nu=0.02).fit(X(train)[np.sort(sample)]),
    }
    score = {"M": lambda m, f: m.mahalanobis(X(f)), "L": lambda m, f: -m.score_samples(X(f)),
             "S": lambda m, f: -m.score_samples(X(f))}

    dst = v2.dst_nT
    origin = dst.index[0]
    on = hours(episodes(dst[dst <= -50].index), origin)
    months = len(v2) / (24 * 30.4375)
    rows = []
    for m in "ABCDMLS":
        if m in "ABCD":
            values, threshold = sealed[m], protocol["fixed"][m]
        else:
            threshold = float(np.sort(score[m](fitted[m], calib))[-budget])
            values = pd.Series(np.nan, index=v2.index)
            values.loc[test.index] = score[m](fitted[m], test)
        a = runs(values, threshold)
        x = hours(a.start, origin)
        lead = leads(x, on)
        hit = np.isfinite(lead)
        null = null_hits(x, on, dst.index, "year")
        late = leads(x + 2, on)
        # descriptive only: every detector cut to B's 825 flagged test hours (a threshold chosen on the test years)
        level = float(np.sort(values.dropna().to_numpy())[-825])
        same = runs(values, level)
        same_x = hours(same.start, origin)
        same_hits = int(np.isfinite(leads(same_x, on)).sum())
        same_null = null_hits(same_x, on, dst.index, "year").mean()
        rows.append(dict(model=m, name=NAMES[m], frozen=m in "ABCD", storms=len(on), hits=int(hit.sum()),
                         before_onset=int((lead[hit] > 0).sum()), before_onset_2h_late=int((late[np.isfinite(late)] > 0).sum()),
                         null_mean=null.mean(), null_p95=float(np.quantile(null, 0.95)),
                         excess=hit.sum() - null.mean(), alerts=len(a), alerts_per_month=len(a) / months,
                         alert_hours=int(a.duration_h.sum()), hits_per_100_alert_hours=100 * hit.sum() / a.duration_h.sum(),
                         hits_at_825_hours=same_hits, null_at_825_hours=same_null, alerts_at_825_hours=len(same)))
    table = pd.DataFrame(rows)
    b = table.set_index("model").loc["B"]
    assert (b.hits, b.before_onset, round(b.null_mean, 1), b.alert_hours) == (58, 50, 12.9, 825)
    table.to_csv(OUT / "models.csv", index=False, float_format="%.6g")
    pd.set_option("display.width", 250)
    print(table.drop(columns="frozen").to_string(index=False))


if __name__ == "__main__":
    main()
