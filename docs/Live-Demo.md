# Helios | Three-minute demo

Start with 58 storm matches versus 12.9 on average after random shifts. The 95th percentile was 19. Kyoto Dst is provisional for v2 and counts may change.

Open Helios-Observatory.html and play the May 10, 2024 storm in the Storm replay chapter. All four fixed detectors started two hours before onset. This retrospective measure ignores telemetry delay.

Compare the random-hour baseline in both periods on briefing slide 5, including the stricter quiet-start check (5.6× for B, added after scoring). On slide 6, show that all three forests beat the rolling MAD baseline on storms. Show fixed and adaptive B side by side on slide 10. End with coverage on slide 8. We labelled 553 of 802 fixed v2 alerts, leaving 249 (31%) unclassified. All inferred types are candidates. Of the 60 shock candidates, 26 are confirmed by the CfA Wind shock list, which is incomplete.

Then go to the Lab. Press "Run the detectors": the page rescored 2018–2024 in a few seconds and rebuilt every fixed alert interval in the Python table. Drop in data/processed/hourly_v2.csv to show it scoring a file.

Close on slide 12. The six limits were tested after scoring, and three other model families were compared: at equal alert hours the forest matched 58 storms, a Mahalanobis distance 49, a One-Class SVM 41 and Local Outlier Factor 32. On blind 2025–2026 data B matched 38 of 60 storms against 12.1 by chance. Say the two weak points plainly: with a two-hour delivery delay B warns ahead of 34 storms, not 50, and in the blind run it raised 8.1 alerts a month against 4 planned.
