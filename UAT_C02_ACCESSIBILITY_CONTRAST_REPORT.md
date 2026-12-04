# UAT Correction 02 (B1) — Light (`bright`) Theme WCAG 2.2 AA Contrast Report

Measured live in Chromium (`COMBINED_M5_6_UAT_C02_EVIDENCE/combined_verification_summary.json`) under `html[data-theme="bright"]`:

| Foreground / Background Pair | Measured Ratio | WCAG 2.2 AA Threshold | Result |
|---|---:|---:|---|
| Primary text (`#1A130E`) on page (`#F5EFE6`) | 16.07 : 1 | >= 4.5 : 1 | PASS |
| Primary text (`#1A130E`) on surface (`#FFFFFF`) | 18.37 : 1 | >= 4.5 : 1 | PASS |
| Muted text (`#524337`) on surface (`#FFFFFF`) | 9.47 : 1 | >= 4.5 : 1 | PASS |
| Accent text (`#9A4406`) on surface (`#FFFFFF`) | 6.56 : 1 | >= 4.5 : 1 | PASS |
| Accent button text (`#1A130E`) on accent (`#F28B1D`) | 7.42 : 1 | >= 4.5 : 1 | PASS |
| Success text (`#14532D`) on surface (`#FFFFFF`) | 9.11 : 1 | >= 4.5 : 1 | PASS |
| Info text (`#075985`) on surface (`#FFFFFF`) | 7.56 : 1 | >= 4.5 : 1 | PASS |
| Danger text (`#991B1B`) on surface (`#FFFFFF`) | 8.31 : 1 | >= 4.5 : 1 | PASS |
| Disabled text (`#594B3F`) on disabled (`#E6DDD0`) | 6.24 : 1 | >= 4.5 : 1 | PASS |

Dark and Medium themes were preserved without visual regressions.
