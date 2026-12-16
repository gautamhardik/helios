"""Check the frozen Helios submission without retraining the models."""
import csv
import hashlib
import json
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent
HOUR = timedelta(hours=1)
parse = datetime.fromisoformat


def rows(name):
    with (ROOT / name).open(encoding="utf-8-sig", newline="") as stream:
        yield from csv.DictReader(stream)


def check(condition, message):
    if not condition:
        raise ValueError(message)


def grid(name, first, stop):
    expected = datetime(first, 1, 1, tzinfo=timezone.utc)
    for row in rows("data/processed/" + name):
        check(parse(row["utc"]) == expected, f"{name}: expected {expected}")
        yield expected, row
        expected += HOUR
    check(expected == datetime(stop, 1, 1, tzinfo=timezone.utc), name + ": wrong end")


def main():
    manifest = list(rows("data/sources.csv"))
    check(len({r["file"] for r in manifest}) == len(manifest) == 24, "Source inventory")
    for r in manifest:
        path = ROOT / "data/raw" / r["file"]
        check(hashlib.sha256(path.read_bytes()).hexdigest() == r["sha256"], path.name)
    for path in sorted((ROOT / "notebooks").glob("*.ipynb")):
        cells = json.loads(path.read_text(encoding="utf-8"))["cells"]
        check(not any(o["output_type"] == "error" for c in cells
                      for o in c.get("outputs", [])), path.name)
    count = sum(1 for _ in grid("hourly.csv", 2010, 2021))
    print(f"24 source hashes verified, {count:,} continuous hourly records")
    ext = ROOT / "data/extension"
    manifest = list(rows("data/extension/manifest.csv"))
    check(len(manifest) == 9, "Extension inventory")
    for r in manifest:
        check(hashlib.sha256((ext/r["file"]).read_bytes()).hexdigest() == r["sha256"], r["file"])
    check(hashlib.sha256((ext/"dst_tail.csv").read_bytes()).hexdigest() ==
          "f2edc63fd77a5baed1ee9f6a50338052dfc056f8a2ced66797557fe1a839624f", "Follow-up")
    check(hashlib.sha256((ROOT/"data/processed/scores_v2.csv").read_bytes()).hexdigest() ==
          "209119205729eb6e0d1ae499f43a2396f1fe839720e0e4c4264161ca660c7b57", "Sealed scores")
    check(hashlib.sha256((ROOT/"docs/protocol_v2.json").read_bytes().replace(b"\r\n", b"\n")).hexdigest() ==
          "34d35fae8f4c27b008a4e0caa5c57e69d5b168ef74f256308c0c9008c03183f2", "Frozen protocol")
    check(sum(1 for _ in grid("hourly_v2.csv", 2021, 2025)) == 35064, "v2 grid")
    dst = {parse(r["utc"]): int(float(r["dst_nT"])) for name in ["hourly", "hourly_v2"]
           for r in rows("data/processed/" + name + ".csv")}
    with (ext/"dst_tail.csv").open() as stream:
        dst.update({parse(t): int(v) for t, v in csv.reader(stream)})
    combined = list(rows("results/all_alerts.csv"))
    check(len(combined) == len({r["event_id"] for r in combined}) == 2252, "Alert inventory")
    for row in combined:
        a, b = parse(row["start"]), parse(row["end"])
        low = min(dst[a+i*HOUR] for i in range(int((b-a)/HOUR)+24))
        check(float(row["minimum_dst_nT"]) == low and row["geoeffective"] ==
              ("yes" if low <= -50 else "no"), row["event_id"])
    print("Verified v2 inputs, sealed scores and all 2,252 alert labels.")
    scores = [(t, r) for t, r in grid("scores_42.csv", 2016, 2021) if t.year >= 2018]
    metrics = [r for r in rows("results/metrics.csv") if r["period"] == "test"
               and r["seed"] == "42" and r["budget"] == "4" and r["rule"] == "consecutive"]
    check(sorted(r["model"] for r in metrics) == list("ABCD"), "Primary metrics")
    events = list(rows("results/events.csv"))
    audit = list(rows("results/icme_audit.csv"))
    recovered = set()
    for m in metrics:
        model = m["model"]
        flags = [t for t, r in scores if r[model] and float(r[model]) >= float(m["threshold"])]
        intervals = []
        for t in flags:
            if intervals and intervals[-1][1] == t:
                intervals[-1][1] += HOUR
            else:
                intervals.append([t, t + HOUR])
        alerts = [r for r in events if r["model"] == model]
        check(intervals == sorted([parse(r["start"]), parse(r["end"])] for r in alerts),
              model + ": alert boundaries")
        check(len(flags) == int(m["hours"]) and len(alerts) == int(m["alerts"]),
              model + ": alert totals")
        refs = {r["id"]: r for r in audit if r["model"] == model}
        check(len(refs) == int(m["catalogue"]) == 19, model + ": catalogue")
        hits = set()
        for r in alerts:
            a, b = parse(r["start"]), parse(r["end"])
            check(b - a == int(r["duration_h"]) * HOUR, r["event_id"])
            key = r["reference"]
            if key == "unresolved":
                continue
            ref = refs[key]
            overlap = min(b, parse(ref["end"])) - max(a, parse(ref["start"]))
            check(key not in hits and overlap >= HOUR and overlap / HOUR == float(r["overlap_h"]),
                  r["event_id"] + ": invalid match")
            hits.add(key)
        check(hits == {k for k, v in refs.items() if v["hit"] == "True"}
              and len(hits) == int(m["hits"]), model + ": audit mismatch")
        recovered.update(hits)
        print(f"{model}: {len(alerts)} alerts, {len(flags)} hours, {len(hits)} matches")
    check(len(recovered) == 6, "Combined recovery differs from README")
    print("Verified 6 distinct recoveries across 19 catalogue events.")


if __name__ == "__main__":
    main()
