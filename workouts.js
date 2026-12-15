export const routines = {
  push: {
    title: "Push",
    muscles: "Chest, shoulders, triceps",
    exercises: {
      "bench-press": "Bench press",
      "incline-dumbbell-press": "Incline dumbbell press",
      "shoulder-press": "Dumbbell shoulder press",
      "lateral-raise": "Lateral raise",
      "triceps-pushdown": "Triceps pushdown",
    },
  },
  pull: {
    title: "Pull",
    muscles: "Back, rear delts, biceps",
    exercises: {
      "lat-pulldown": "Lat pulldown",
      "seated-cable-row": "Seated cable row",
      "dumbbell-row": "One-arm dumbbell row",
      "face-pull": "Face pull",
      "dumbbell-curl": "Dumbbell curl",
    },
  },
  legs: {
    title: "Legs",
    muscles: "Quads, glutes, hamstrings, calves",
    exercises: {
      squat: "Squat",
      "romanian-deadlift": "Romanian deadlift",
      "leg-press": "Leg press",
      "leg-curl": "Leg curl",
      "calf-raise": "Calf raise",
    },
  },
};

export function dateKey(date = new Date()) {
  const year = String(date.getFullYear()).padStart(4, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function parseDate(day) {
  const [year, month, date] = day.split("-").map(Number);
  const local = new Date(2000, 0, 1, 12);
  local.setFullYear(year, month - 1, date);
  return local;
}

const storageKey = "setlog.workouts.v1";
const draftPrefix = "setlog.draft.v1.";
export const sessionKey = (day, routine) => `${day}.${routine}`;

export function readWorkouts() {
  const workouts = JSON.parse(localStorage.getItem(storageKey) || "{}");
  if (!workouts || typeof workouts !== "object" || Array.isArray(workouts)) {
    throw new Error("Workout storage is invalid.");
  }
  return workouts;
}

export function storeWorkouts(workouts) {
  localStorage.setItem(storageKey, JSON.stringify(workouts));
}

export function writeDraft(day, routine, exercises) {
  localStorage.setItem(draftPrefix + sessionKey(day, routine), JSON.stringify(exercises));
}

export function clearDraft(day, routine) {
  localStorage.removeItem(draftPrefix + sessionKey(day, routine));
}

export function draftRows(day, routine, workout) {
  const stored = JSON.parse(localStorage.getItem(draftPrefix + sessionKey(day, routine)) || "null");
  return Object.fromEntries(Object.keys(routines[routine].exercises).map((exercise) => {
    const rows = stored?.[exercise] ?? workout?.exercises[exercise];
    return [exercise, rows?.length
      ? rows.map(({ weight, reps }) => ({ weight: String(weight), reps: String(reps) }))
      : [{ weight: "", reps: "" }]];
  }));
}

export function parseSet({ weight, reps }) {
  const weightText = weight.trim();
  const repsText = reps.trim();
  if (weightText === "" && repsText === "") return null;
  const weightValue = Number(weightText.replace(",", "."));
  const repsValue = Number(repsText);
  const validWeight = /^(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[+-]?\d+)?$/i.test(weightText) && Number.isFinite(weightValue);
  const validReps = /^\d+$/.test(repsText) && Number.isSafeInteger(repsValue) && repsValue > 0;
  return { weight: weightValue, reps: repsValue, validWeight, validReps };
}

export function previousSets(workouts, day, exercise) {
  return Object.values(workouts).filter((workout) => workout.date < day && workout.exercises[exercise]?.length)
    .sort((a, b) => b.date.localeCompare(a.date))[0]?.exercises[exercise] ?? [];
}

export function decodeBackup(source) {
  const backup = JSON.parse(source);
  if (backup?.format !== "setlog" || backup.version !== 1 || !Array.isArray(backup.workouts)) {
    throw new Error("Choose a Setlog backup file.");
  }
  const result = {};
  for (const workout of backup.workouts) {
    if (!workout || typeof workout.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(workout.date)
      || dateKey(parseDate(workout.date)) !== workout.date || !Object.hasOwn(routines, workout.routine)
      || !workout.exercises || typeof workout.exercises !== "object" || Array.isArray(workout.exercises)) {
      throw new Error("This backup contains an invalid workout.");
    }
    const exercises = {};
    for (const [exercise, sets] of Object.entries(workout.exercises)) {
      if (!Object.hasOwn(routines[workout.routine].exercises, exercise) || !Array.isArray(sets) || !sets.length
        || sets.some((set) => !set || !Number.isFinite(set.weight) || set.weight < 0
          || !Number.isSafeInteger(set.reps) || set.reps < 1)) {
        throw new Error("This backup contains an invalid set.");
      }
      exercises[exercise] = sets.map(({ weight, reps }) => ({ weight, reps }));
    }
    const key = sessionKey(workout.date, workout.routine);
    if (!Object.keys(exercises).length || Object.hasOwn(result, key)) {
      throw new Error("This backup contains an empty or duplicate workout.");
    }
    result[key] = { date: workout.date, routine: workout.routine, exercises };
  }
  return result;
}
