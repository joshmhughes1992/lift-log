# Brief for designing a programme for the Lift Log app

Paste this whole file into a Claude chat, add your own details in the "About me"
section, and ask for the programme. Claude's answer is a single block of text
that you paste into Lift Log under Settings, Programme.

## About me (fill in before sending)

- Current best lifts or recent working weights for squat, bench and deadlift:
- Training days per week:
- Programme length in weeks:
- Goal (for example: build strength, peak for a test day):
- Injuries or movements to avoid:

## Equipment (fixed)

- Power rack, adjustable exercise bench, 20 kg barbell.
- Free weight plates up to a total bar weight of 220 kg. Smallest plate is
  1.25 kg, so every barbell weight must be 20 kg plus a multiple of 2.5 kg.
- Dumbbells up to 40 kg each.
- No machines, cables, or other equipment. Bodyweight movements are fine.

## Session rules

- Each session focuses on exactly one main lift: squat, bench or deadlift.
  A second competition lift may follow as an accessory, tagged with `lift`.
- The main lift comes first, followed by accessory lifts using only the
  equipment above.
- Every set must state its exact weight in kg for that week. The app does not
  calculate increases; the week-to-week progression is written into the file.

## Output format

Reply with one JSON block only, in exactly this shape:

```json
{
  "formatVersion": 1,
  "name": "Name of the programme",
  "barWeightKg": 20,
  "weeks": [
    {
      "label": "Optional short label, for example Deload",
      "sessions": [
        {
          "name": "Squat day",
          "focus": "squat",
          "exercises": [
            {
              "name": "Back squat",
              "type": "main",
              "equipment": "barbell",
              "restSec": 180,
              "notes": "Optional short cue",
              "sets": [
                { "kind": "warmup", "reps": 5, "weightKg": 40 },
                { "count": 3, "reps": 5, "weightKg": 80 },
                { "reps": 5, "weightKg": 80, "amrap": true }
              ]
            }
          ]
        }
      ]
    }
  ]
}
```

Field rules:

| Field | Rule |
|---|---|
| `formatVersion` | Always `1`. |
| `weeks` | In order. Sessions inside a week are done in the order listed. |
| `focus` | `squat`, `bench` or `deadlift`. |
| `type` | `main` for the session's main lift, `accessory` for everything else. |
| `equipment` | `barbell`, `dumbbell` or `bodyweight`. |
| `lift` | Optional: `squat`, `bench` or `deadlift`. Marks a competition lift that is not the session's main lift, so History tracks it. |
| `keepInShort` | Optional `true`: keeps an accessory in the "Short" version of a session. |
| `restSec` | Optional rest after each set, in seconds. Warm-ups rest at most 90 seconds, except the last one before the work sets. |
| `kind` | `warmup` or `work`. Leave out for work sets. |
| `count` | Optional. Repeats the same set that many times (1 to 20). |
| `reps` | Whole number above 0. |
| `weightKg` | Barbell: total bar weight. Dumbbell: weight of one dumbbell. Bodyweight: leave out. |
| `amrap` | Optional `true` when the set is "as many reps as possible"; `reps` is then the minimum. |

The app refuses a file that breaks the shape above, and warns about any weight
that is over the equipment limits or cannot be loaded with the plates available.
