# Helios Observatory

The project's interactive site. `../Helios-Observatory.html` is the built page:
one file, no server, works offline.

## What runs in the page

| Part | What it does |
|---|---|
| Storm replay, evidence, explorer | Show the results the notebooks produced (`results/*.csv`). |
| Lab 6.1 Dial an hour | Scores one hour with detector B as you move five sliders. |
| Lab 6.2 Reproduce | Scores all 61,368 hours of 2018-2024 with all four detectors in the browser and compares every fixed-threshold alert interval with `results/all_alerts.csv`. |
| Lab 6.3 Move the threshold | Recomputes storm matches for the held-out years at any threshold. Exploration only; reported numbers use the frozen setting. |
| Lab 6.4 Your own data | Scores any hourly CSV with the frozen detectors, on the device. |

Adaptive-threshold alerts are shown from the tables; the page rebuilds the fixed-threshold ones.

## Files

| File | Role |
|---|---|
| `index.html`, `style.css`, `app.js`, `scene.js` | Page, styles, behaviour, 3D scene |
| `engine.js` | Detectors A, B, C and D in JavaScript |
| `lab.js` | The lab |
| `export_model.py` | Refits detectors B, C and D as the notebooks do, checks each against the saved scores, writes `model.js` |
| `build.py` | Writes `data.js` from the result tables and builds the single file |
| `test_engine.js` | Compares `engine.js` with the Python scores for every hour |

## Rebuild and check

Run from the project root.

```
python observatory/export_model.py reference.json
node observatory/test_engine.js reference.json
python observatory/build.py
```

The test passes when all 59,497 scored hours agree with Python for every detector
and the 259 (A), 243 (B), 253 (C) and 248 (D) alert intervals rebuilt in
JavaScript equal the saved ones.
`reference.json` is a scratch file and can be deleted afterwards.

Third-party parts are listed in `LICENSES.txt`.
