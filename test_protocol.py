"""Regression checks against the actual Helios notebook code and saved tables."""
import ast
import csv
import json
import unittest
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.optimize import linear_sum_assignment

ROOT = Path(__file__).resolve().parent


def notebook_functions(number, *names):
    """Load only named definitions. Never run training or download cells."""
    path = next((ROOT / "notebooks").glob(f"{number:02}_*.ipynb"))
    ns = {"H": pd.Timedelta(hours=1), "hour": pd.Timedelta(hours=1)}
    for cell in json.loads(path.read_text(encoding="utf8"))["cells"]:
        if cell["cell_type"] != "code":
            continue
        for node in ast.parse("".join(cell["source"])).body:
            if isinstance(node, ast.FunctionDef) and node.name in names:
                exec(compile(ast.Module([node], []), str(path), "exec"), ns)
            elif isinstance(node, (ast.Import, ast.ImportFrom)):
                exec(compile(ast.Module([node], []), str(path), "exec"), ns)
    return [ns[name] for name in names]


class ProtocolTests(unittest.TestCase):
    def test_duplicate_hour(self):
        from tempfile import TemporaryDirectory
        acquire, = notebook_functions(1, "acquire")
        grid = pd.date_range("2010-01-01", periods=2, freq="h", tz="UTC")
        with TemporaryDirectory() as tmp:
            acquire.__globals__["raw"] = Path(tmp)
            (Path(tmp) / "dst.csv").write_text("2010-01-01 00:00,5\n" * 2)
            with self.assertRaisesRegex(ValueError, "Unexpected timestamps"):
                acquire("dst.csv", None, grid, True)

    def test_fills_and_extremes(self):
        hourly = pd.read_csv(ROOT / "data/processed/hourly.csv")
        raw = np.vstack([np.loadtxt(f, usecols=(24,23,22,8,16))
                         for f in sorted((ROOT / "data/raw").glob("omni2_*.dat"))])
        fills = raw == [9999,999.9,9999999,999.9,999.9]
        self.assertTrue(fills.any(axis=0).all())
        raw[fills] = np.nan
        np.testing.assert_array_equal(raw, hourly.iloc[:,1:6].to_numpy())

    def test_flat_and_short_windows(self):
        z, = notebook_functions(2, "robust_z")
        values, enough, flat = z(pd.Series([3.] * 168 + [100.]))
        self.assertTrue(flat[-1] and np.isnan(values.iloc[-1]))
        self.assertFalse(enough[134])
        self.assertTrue(enough[135])

    def test_gaps(self):
        runs, = notebook_functions(4, "runs")
        series = pd.Series([2., np.nan, 2., 0., 2.],
                           index=pd.date_range("2018", periods=5, freq="h", tz="UTC"))
        self.assertEqual(runs(series, 2, "bridge").duration_h.tolist(), [1,3])
        self.assertTrue(runs(series, 2, "two").empty)
        wind = pd.read_csv(ROOT / "data/processed/hourly.csv").iloc[:,1:6]
        valid = wind.notna().all(axis=1).rolling(7).sum().eq(7)
        features = pd.read_csv(ROOT / "data/processed/features.csv")
        self.assertTrue(features.iloc[:,6:21].notna().all(axis=1).equals(valid))

    def test_boundary_and_assignment(self):
        assign, = notebook_functions(4, "assign")
        for start, expected in [(2,0), (1.5,0), (1,1)]:
            i, _, _ = assign(*map(np.array, ([0],[2],[start],[3])))
            self.assertEqual(len(i), expected)
        i, j, overlap = assign(*map(np.array, ([0,4],[4,9],[0,2],[2,9])))
        self.assertEqual(overlap[i,j].sum(), 7)

    def test_report(self):
        def table(name):
            with (ROOT / "results" / (name + ".csv")).open() as stream:
                return list(csv.DictReader(stream))
        primary = [r for r in table("metrics") if r["period"]=="test" and
                   r["budget"]=="4" and r["seed"]=="42" and r["rule"]=="consecutive"]
        def values(rows, *fields):
            return [tuple(float(r[k]) for k in fields) for r in sorted(rows,key=lambda r:r["model"])]
        self.assertEqual(values(primary,"hits","alerts","hours","median_offset_h"),
                         [(4,83,402,7),(3,29,72,12),(2,44,133,.5),(4,45,119,1.5)])
        self.assertEqual(values([r for r in table("validation_metrics") if r["budget"]=="4"],
                                "hits","alerts"), [(7,96),(10,96),(7,96),(8,96)])
        self.assertEqual(values(table("timing_controls"),"disturbance_hits"), [(0,)]*4)
        self.assertTrue(all(float(r["low"])<=0<=float(r["high"]) for r in table("paired_recall")))
        self.assertEqual(values([r for r in table("dst_summary") if r["sample"]=="all"],
                                "paired_after","paired"), [(-11.5,80),(-16,27),(-10.5,42),(-13,40)])
        self.assertEqual(values([r for r in table("wind_hss_validation") if r["shift_h"]=="0"],
                                "hits","eligible"), [(36,68),(39,68),(45,68),(41,68)])


    def test_sensitivity_and_years(self):
        metrics = pd.read_csv(ROOT / "results/metrics.csv")
        test = metrics.query("period == 'test' and rule == 'consecutive'")
        expected = {
            2: [(1,140),(1,25),(1,65),(2,33)],
            4: [(4,402),(3,72),(2,133),(4,119)],
            8: [(8,1219),(4,249),(5,448),(7,389)]
        }
        for budget, pairs in expected.items():
            subset = test.query("seed == 42 and budget == @budget").sort_values("model")
            self.assertEqual(list(zip(subset.hits,subset.hours)),pairs)
        limits = test.query("budget == 4").groupby("model").hits.agg(["min","max"])
        self.assertEqual(limits.values.tolist(),[[4,4],[3,4],[2,3],[2,4]])
        audit = pd.read_csv(ROOT / "results/icme_audit.csv")
        self.assertEqual(audit.groupby([audit.start.str[:4],"model"]).hit.sum().unstack().values.tolist(),
                         [[1,1,0,2],[1,1,1,1],[2,1,1,1]])
        self.assertEqual(audit.groupby("id").hit.all().sum(),2)
        self.assertEqual(audit.groupby("id").hit.any().sum(),6)
        self.assertEqual(audit.groupby(audit.start.str[:4]).id.nunique().tolist(),[8,7,4])

    def test_storm_boundaries(self):
        episodes, leads, adaptive = notebook_functions(5, "episodes", "leads", "adaptive")
        idx = pd.date_range("2017", periods=4400, freq="h", tz="UTC")
        series = pd.Series(0., index=idx)
        series.iloc[[0, 11, 23]] = -50
        self.assertEqual(episodes(series).onset.tolist(), list(idx[[0, 23]]))
        np.testing.assert_allclose(leads([0, 56], [24, 50, 81]), [24, -6, np.nan])
        old = adaptive(series, .98).iloc[-1]
        series.iloc[-1] = 1e9
        self.assertEqual(old, adaptive(series, .98).iloc[-1])

    def test_storm_tables(self):
        r = ROOT / "results"
        alerts = pd.read_csv(r/"all_alerts.csv",parse_dates=["start","end"])
        episodes = pd.read_csv(r/"storm_episodes.csv",parse_dates=["onset"])
        for row in pd.read_csv(r/"storm_summary.csv").itertuples():
            def subset(frame):
                return frame[(frame.model==row.model) & (frame.policy==row.policy) & (frame.split==row.split)]
            a, ep = subset(alerts), subset(episodes)
            self.assertEqual(len(a), row.alerts)
            self.assertEqual(len(ep), row.storms)
            self.assertEqual(a.duration_h.sum(), row.hours)
            self.assertEqual((a.within_split_h==24).sum(), row.complete)
            self.assertEqual(((a.within_split_h==24)&(a.after_24h_nT<=-50)).sum(),row.after_hits)
            self.assertEqual(ep.hit.sum(),row.hits)
            self.assertEqual((ep.lead_h>0).sum(),row.early)
            for event in ep.itertuples():
                delta=(event.onset-a.start)/pd.Timedelta(hours=1)
                first=delta[delta.between(-6,24)].max()
                self.assertTrue((pd.isna(first) and not event.hit) or first==event.lead_h)
        may=episodes[(episodes.minimum==-406)&(episodes.policy=="fixed")]
        self.assertEqual(may.lead_h.tolist(),[2]*4)

    def test_sealed_intervals(self):
        s = pd.read_csv(ROOT/"data/processed/scores_v2.csv",index_col=0,parse_dates=True,float_precision="round_trip")
        t = pd.read_csv(ROOT/"data/processed/adaptive_thresholds.csv",index_col=0,parse_dates=True,float_precision="round_trip")
        fixed=json.loads((ROOT/"docs/protocol_v2.json").read_text())["fixed"]
        alerts=pd.read_csv(ROOT/"results/all_alerts.csv",parse_dates=["start","end"])
        for (m,policy),a in alerts.query("split=='v2'").groupby(["model","policy"]):
            threshold=fixed[m] if policy=="fixed" else t.loc[s.index,m]
            active=s[m]>=threshold
            self.assertEqual(list(s.index[active & ~active.shift(fill_value=False)]),a.start.tolist())
            self.assertEqual(list(s.index[active & ~active.shift(-1,fill_value=False)]+pd.Timedelta(hours=1)),a.end.tolist())

    def test_case_studies(self):
        events = pd.read_csv(ROOT / "results/events.csv").set_index("event_id")
        b = events.loc["B-20180826T01"]
        self.assertEqual((b.offset_h,b.min_bz,b.during),(13,-16.8,-176))
        self.assertEqual(events.loc["D-20180826T11","offset_h"],23)
        c = events.loc["C-20180420T17"]
        self.assertEqual((c.max_temperature_K,c.min_bz,c.baseline,c.after),(447372,.6,-51,-55))
        audit = pd.read_csv(ROOT / "results/icme_audit.csv")
        may = audit.query("id == 'RC-20180513T0600'").set_index("model")
        self.assertEqual(may.available_h.tolist(),[8]*4)
        self.assertFalse(may.hit.any())
        self.assertEqual(tuple(may.loc["B",["peak_score","threshold"]].astype(float).round(3)),(.449,.617))
        lag = pd.Timestamp(events.loc["A-20180513T15","start"]) - pd.Timestamp(may.loc["A","end"])
        self.assertEqual(lag,pd.Timedelta(hours=1))


if __name__ == "__main__":
    unittest.main(verbosity=2)
