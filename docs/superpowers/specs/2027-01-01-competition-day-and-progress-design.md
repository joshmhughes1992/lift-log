# Competition day screen and progress chart: design for approval

Status: **planned, not built.** Mockups are in `docs/mockups/` and use example numbers.

## Why
Take the arithmetic out of competition day, and show whether training is moving the three lifts.

## 1. Competition day screen (build after week 4, ready by 31 January)
Mockups: `competition-attempts.png`, `competition-warmups.png`

- Attempts: three per lift. You type them; the app never picks them.
- Mark each one good lift or no lift. After a miss the next attempt starts at the same weight.
- Running total of the best good lift in each discipline.
- Warm-ups worked out from the opener, timed as minutes before the first attempt, not clock times,
  because sessions often run early or late.
- Loading uses competition kit (25 kg plates, 2.5 kg collars), not the home plate counts.
  Warm-up room loading assumes a 20 kg bar, 25 kg plates and no collars.
- Works offline. Stored on the phone only.

Approaches: (A) one screen in the app, chosen: offline and reuses the plate drawing.
(B) a printed sheet: never runs out of battery, but cannot adjust when an attempt changes.
Keep a written copy of openers as a fallback either way.

To confirm before building: federation (collar weight, rules on changing attempts),
and how many warm-ups you like.

## 2. Progress chart (after the competition)
Mockup: `progress-chart.png`

- One lift at a time: heaviest set each week, a goal line, tap a point for weight and reps,
  and the same figures as a table.
- Known limit: during a fixed programme the line mostly repeats the plan. It becomes useful
  across two or more programmes.

Approaches: (A) heaviest set, chosen: exactly what was lifted.
(B) estimated one-rep max: smoother, but prescribed sets are not taken to failure, so it would read low.

## 3. Also planned
A deadlift-focused programme after the competition. It needs no new screen.

## Not planned
Timer alert while the phone is locked: a web app cannot do this reliably.
