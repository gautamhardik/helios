"""Export detectors B, C and D (the three Isolation Forests) for the in-browser lab.

Run from the project root:  python observatory/export_model.py [reference.json]

Refits each forest exactly as notebooks 04 and 05 do (2010-2015 eligible hours,
300 trees, 256 samples, seed 42), checks that each reproduces the saved scores,
and writes observatory/model.js. Thresholds are stored rounded DOWN to float32:
scikit-learn compares float32 inputs with float64 thresholds, and for a float32
x the tests `x <= t` and `x <= floor32(t)` are identical, so nothing is lost.
"""
from pathlib import Path
import base64
import json
import sys

import numpy as np
import pandas as pd
from sklearn.ensemble import IsolationForest

ROOT = Path(__file__).resolve().parent.parent
P = ROOT / "data/processed"
NAMES = ["speed_kms", "density_cm3", "temperature_K", "field_nT", "bz_gsm_nT"]


def read(name):
    return pd.read_csv(P / name, index_col="utc", parse_dates=True, float_precision="round_trip")


def b64(array):
    return base64.b64encode(np.ascontiguousarray(array).tobytes()).decode()


def main():
    protocol = json.loads((ROOT / "docs/protocol.json").read_text())
    fixed = json.loads((ROOT / "docs/protocol_v2.json").read_text())["fixed"]
    features, z = read("features.csv"), read("robust_z.csv")
    train = features.loc[:"2015"]
    train = train[train.notna().all(axis=1) & z.loc[:"2015"].notna().all(axis=1)]
    assert list(train.columns[:5]) == NAMES and protocol["widths"]["B"] == 5
    hourly = pd.concat([read("hourly.csv"), read("hourly_v2.csv")])
    saved = pd.concat([read("scores_42.csv"), read("scores_v2.csv")]).loc["2018":]
    view = hourly.loc["2018":]
    assert len(view) == len(saved) == 61368
    ok = saved.B.notna().to_numpy()

    def pack(forest):
        off, feat, thr, right, ns = [0], [], [], [], []
        for est in forest.estimators_:
            t = est.tree_
            leaf = t.children_left == -1
            # depth-first numbering: the left child is always the next node
            assert np.array_equal(t.children_left[~leaf], np.flatnonzero(~leaf) + 1)
            f32 = t.threshold.astype(np.float32)
            high = f32.astype(np.float64) > t.threshold
            f32[high] = np.nextafter(f32[high], np.float32(-np.inf))
            assert (f32.astype(np.float64) <= t.threshold).all()
            feat.append(np.where(leaf, -1, t.feature).astype(np.int8))
            thr.append(np.where(leaf, 0, f32).astype(np.float32))
            right.append(np.where(leaf, 0, t.children_right).astype(np.uint16))
            ns.append(t.n_node_samples.astype(np.uint16))
            off.append(off[-1] + t.node_count)
        return dict(trees=len(forest.estimators_), psi=int(forest.max_samples_), nodes=off[-1],
                    off=b64(np.array(off, dtype=np.uint32)), feat=b64(np.concatenate(feat)),
                    thr=b64(np.concatenate(thr)), right=b64(np.concatenate(right)), ns=b64(np.concatenate(ns)))

    packed, gaps = {}, {}
    for name, width in protocol["widths"].items():
        forest = IsolationForest(**protocol["forest"], random_state=42, n_jobs=2).fit(train.iloc[:, :width])
        packed[name] = pack(forest)
        if name == "B":
            mine = -forest.score_samples(view.loc[ok, NAMES])
            gaps[name] = float(np.abs(mine - saved.B.to_numpy()[ok]).max())
        else:
            # v1 hours can be rechecked from the saved feature table
            part = read("features.csv").loc["2018":].iloc[:, :width]
            keep = saved.loc[part.index, name].notna().to_numpy()
            mine = -forest.score_samples(part[keep])
            gaps[name] = float(np.abs(mine - saved.loc[part.index, name].to_numpy()[keep]).max())
        assert gaps[name] < 1e-12, (name, gaps[name])
    gap = max(gaps.values())

    pre = hourly.loc["2017-12-23 16:00":"2017-12-31 23:00", NAMES]
    assert len(pre) == 200
    sample = np.flatnonzero(ok)[::97]
    model = dict(
        train_hours=len(train), eligible_hours=int(ok.sum()), python_gap=gap, inputs=list(features.columns),
        thrA=fixed["A"], thrB=fixed["B"], thrC=fixed["C"], thrD=fixed["D"],
        C=packed["C"], D=packed["D"], **packed["B"],
        pre={k: [None if pd.isna(v) else float(v) for v in pre[c]] for k, c in zip("VNTBZ", NAMES)},
        ref=[[int(i)] + [float(saved[m].iloc[i]) for m in "ABCD"] for i in sample],
    )
    text = "window.HELIOS_MODEL=" + json.dumps(model, separators=(",", ":")) + ";\n"
    (ROOT / "observatory/model.js").write_text(text, encoding="utf-8")
    print(f"model.js  {len(text)/1e6:.2f} MB  {model['trees']} trees  {model['nodes']} nodes  "
          f"refit vs saved scores: max difference {gap:.1e}  {len(model['ref'])} reference hours")
    if len(sys.argv) > 1:
        full = {m: [None if pd.isna(v) else float(v) for v in saved[m]] for m in "ABCD"}
        Path(sys.argv[1]).write_text(json.dumps(full))
        print("full reference written for testing")


if __name__ == "__main__":
    main()
