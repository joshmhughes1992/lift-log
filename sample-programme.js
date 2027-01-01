// PLACEHOLDER ONLY. This is not a real training programme. It exists so the app
// has something to show until a real programme is loaded from Settings.
window.SAMPLE_PROGRAMME = {
  formatVersion: 1,
  name: "Sample programme (placeholder, not a real plan)",
  barWeightKg: 20,
  weeks: [1, 2].map(function (wk) {
    var up = (wk - 1) * 2.5;
    return {
      week: wk,
      sessions: [
        {
          name: "Squat day", focus: "squat",
          exercises: [
            { name: "Back squat", type: "main", equipment: "barbell", restSec: 180, sets: [
              { kind: "warmup", reps: 5, weightKg: 40 },
              { kind: "warmup", reps: 3, weightKg: 60 },
              { count: 3, reps: 5, weightKg: 80 + up }
            ]},
            { name: "Romanian deadlift", type: "accessory", equipment: "barbell", restSec: 120, sets: [
              { count: 3, reps: 8, weightKg: 60 + up }
            ]},
            { name: "Dumbbell split squat", type: "accessory", equipment: "dumbbell", restSec: 90, notes: "Each leg", sets: [
              { count: 3, reps: 10, weightKg: 12 }
            ]}
          ]
        },
        {
          name: "Bench day", focus: "bench",
          exercises: [
            { name: "Bench press", type: "main", equipment: "barbell", restSec: 180, sets: [
              { kind: "warmup", reps: 5, weightKg: 30 },
              { count: 3, reps: 5, weightKg: 57.5 + up }
            ]},
            { name: "Barbell row", type: "accessory", equipment: "barbell", restSec: 120, sets: [
              { count: 3, reps: 8, weightKg: 50 + up }
            ]},
            { name: "Dumbbell shoulder press", type: "accessory", equipment: "dumbbell", restSec: 90, sets: [
              { count: 3, reps: 10, weightKg: 14 }
            ]}
          ]
        },
        {
          name: "Deadlift day", focus: "deadlift",
          exercises: [
            { name: "Deadlift", type: "main", equipment: "barbell", restSec: 210, sets: [
              { kind: "warmup", reps: 5, weightKg: 60 },
              { kind: "warmup", reps: 3, weightKg: 80 },
              { count: 2, reps: 5, weightKg: 101.25 + up }
            ]},
            { name: "Front squat", type: "accessory", equipment: "barbell", restSec: 120, sets: [
              { count: 3, reps: 6, weightKg: 50 + up }
            ]},
            { name: "Dumbbell row", type: "accessory", equipment: "dumbbell", restSec: 90, notes: "Each arm", sets: [
              { count: 3, reps: 10, weightKg: 20 }
            ]}
          ]
        }
      ]
    };
  })
};
