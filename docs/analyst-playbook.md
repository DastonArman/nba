# Analyst playbook for stats answers (draft, Dec 18 2026)

How the connector and the website chat should use `query_stats` and `get_evidence` when an answer uses numbers.
It is derived from how the Analytics Gold analysts (Ben Taylor, Tom Haberstroh) treat stats, with the analytics
Experts at half weight (Kostya Medvedovsky checked so far). Evidence, with a quote for every claim:
https://claude.ai/artifact/Fg3eM1wdoRqbeYUZEqU1fH

Checked nightly by `src/kbplaybook.ts`. Rules are deterministic and cost $0. Results are in `playbook_checks` and `kb_report playbook:latest`.

| Rule | What the answer does | Check |
|---|---|---|
| P1 | Name the model, source and as-of date for every number. Never average or blend models. TB BPM is not B-Ref BPM. | PB_MODEL, PB_DATE, PB_BLEND |
| P2 | A one-number metric is context with its rank, never the verdict. Pair it with another stat or an analyst quote. | PB_ONENUM |
| P3 | On/off, net-on-court and plus-minus come with minutes or games and a noise note. Under ~2,000 min, that number is noisy. | PB_ONOFF |
| P4 | Sample flags depend on stat type. Usage, drive rate and shot mix are fine after ~1 game. Team net rating needs ~10 games. Team 3P% needs ~58 games. Player shooting % is "small sample" until about a season. | PB_SAMPLE |
| P5 | Report scoring as points per 75 (or 100) plus TS relative to league, not PPG alone. | PB_SCORING |
| P6 | Call out hot shooting as possible luck or regression. Early team ratings mention schedule. | PB_LUCK |
| P7 | Frame individual defensive impact numbers in team context, or say they are a muddy signal. | PB_DEFENSE |
| P8 | The regular season is the base. Label playoff splits as small samples. | PB_PLAYOFF |
| P9 | When `query_stats` returns several sources, show them side by side. | PB_SPREAD |
| P10 | Label every number with a stats source, or with the analyst who said it. | PB_LABEL |

Calibration: `npm run test:playbook` runs 9 clean answers, which must pass every rule, and 18 planted violations, which it must catch at 90% or better. Current result: 9/9 clean and 18/18 caught. The plants were written by the same author as the rules, so this is an in-sample check. A wider set should come from the weekly replay answers.
