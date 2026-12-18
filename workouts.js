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
    alternatives: {
      "incline-bench-press": "Incline barbell bench press",
      "machine-chest-press": "Machine chest press",
      "cable-fly": "Cable fly",
      dips: "Dips",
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
    alternatives: {
      "pull-up": "Pull-up",
      "barbell-row": "Barbell row",
      "rear-delt-fly": "Rear delt fly",
      "hammer-curl": "Hammer curl",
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
    alternatives: {
      "front-squat": "Front squat",
      "leg-extension": "Leg extension",
      "split-squat": "Bulgarian split squat",
      "hip-thrust": "Hip thrust",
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

const legacyStorageKey = "setlog.workouts.v1";
const storageKey = "setlog.data.v2";
const draftPrefix = "setlog.draft.v1.";
export const sessionKey = (day, routine) => `${day}.${routine}`;

function isRecord(value) {
  return value && typeof value === "object" && !Array.isArray(value);
}

export function readData() {
  const stored = localStorage.getItem(storageKey);
  const data = stored === null
    ? { workouts: JSON.parse(localStorage.getItem(legacyStorageKey) ?? "{}"), customExercises: {} }
    : JSON.parse(stored);
  if (!isRecord(data?.workouts) || !isRecord(data?.customExercises)) {
    throw new Error("Workout storage is invalid.");
  }
  data.removedExercises ??= {};
  return data;
}

export function storeData(data) {
  localStorage.setItem(storageKey, JSON.stringify(data));
}

export function isDataChange(key) {
  return key === storageKey || key === legacyStorageKey || key === null;
}

export function exercisePool(routine, customExercises) {
  return { ...routines[routine].exercises, ...routines[routine].alternatives, ...customExercises[routine] };
}

export function normaliseExerciseName(value) {
  return value.trim().replace(/\s+/gu, " ").normalize("NFC");
}

export function customExerciseID(name) {
  const bytes = new TextEncoder().encode(name.toLowerCase());
  return "custom-" + Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function workoutTemplate(workouts, day, routine, removedExercises = {}) {
  const saved = workouts[sessionKey(day, routine)];
  const workout = saved ?? Object.values(workouts)
    .filter((entry) => entry.routine === routine && entry.date < day)
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  const exerciseIds = workout?.exerciseIds ?? Object.keys(workout?.exercises ?? routines[routine].exercises);
  return {
    workout,
    saved: Boolean(saved),
    exerciseIds: saved ? exerciseIds : exerciseIds.filter((id) => !removedExercises[routine]?.includes(id)),
  };
}

export function chosenExerciseIDs(workouts, day, routine, removedExercises) {
  return workoutTemplate(workouts, day, routine, removedExercises).exerciseIds;
}

export function writeDraft(day, routine, draft) {
  localStorage.setItem(draftPrefix + sessionKey(day, routine), JSON.stringify(draft));
}

export function clearDraft(day, routine) {
  localStorage.removeItem(draftPrefix + sessionKey(day, routine));
}

export function readDraft(day, routine) {
  const stored = JSON.parse(localStorage.getItem(draftPrefix + sessionKey(day, routine)) || "null");
  if (!stored) return null;
  return stored.exerciseIds ? stored : { exerciseIds: Object.keys(stored), rows: stored };
}

export function newDraft(workouts, day, routine, removedExercises) {
  const { workout, saved, exerciseIds } = workoutTemplate(workouts, day, routine, removedExercises);
  const rows = Object.fromEntries(exerciseIds.map((exercise) => {
    const sets = workout?.exercises[exercise];
    const draftSets = saved && sets?.length
      ? sets.map(({ weight, reps }) => ({ weight: String(weight), reps: String(reps) }))
      : Array.from({ length: sets?.length || 1 }, () => ({ weight: "", reps: "" }));
    return [exercise, draftSets];
  }));
  return { exerciseIds: [...exerciseIds], rows };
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
  if (backup?.format !== "setlog" || ![1, 2].includes(backup.version) || !Array.isArray(backup.workouts)) {
    throw new Error("Choose a Setlog backup file.");
  }
  const customExercises = {};
  if (backup.version === 2) {
    if (!isRecord(backup.customExercises)) throw new Error("This backup contains an invalid exercise pool.");
    for (const [routine, exercises] of Object.entries(backup.customExercises)) {
      if (!Object.hasOwn(routines, routine) || !isRecord(exercises)) {
        throw new Error("This backup contains an invalid exercise pool.");
      }
      customExercises[routine] = {};
      for (const [id, name] of Object.entries(exercises)) {
        if (typeof name !== "string" || !name.length || name.length > 64 || normaliseExerciseName(name) !== name
          || customExerciseID(name) !== id) {
          throw new Error("This backup contains an invalid exercise name.");
        }
        customExercises[routine][id] = name;
      }
    }
  }
  const removedExercises = {};
  if (backup.version === 2 && backup.removedExercises !== undefined) {
    if (!isRecord(backup.removedExercises)) throw new Error("This backup contains an invalid exercise pool.");
    for (const [routine, ids] of Object.entries(backup.removedExercises)) {
      if (!Object.hasOwn(routines, routine) || !Array.isArray(ids)) {
        throw new Error("This backup contains an invalid exercise pool.");
      }
      const pool = exercisePool(routine, customExercises);
      if (ids.some((id) => typeof id !== "string" || !Object.hasOwn(pool, id))) {
        throw new Error("This backup contains an invalid removed exercise.");
      }
      removedExercises[routine] = [...new Set(ids)];
    }
  }
  const workouts = {};
  for (const workout of backup.workouts) {
    if (!workout || typeof workout.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(workout.date)
      || dateKey(parseDate(workout.date)) !== workout.date || !Object.hasOwn(routines, workout.routine)
      || !isRecord(workout.exercises)) {
      throw new Error("This backup contains an invalid workout.");
    }
    const exercises = {};
    const pool = exercisePool(workout.routine, customExercises);
    for (const [exercise, sets] of Object.entries(workout.exercises)) {
      if (!Object.hasOwn(pool, exercise) || !Array.isArray(sets) || !sets.length
        || sets.some((set) => !set || !Number.isFinite(set.weight) || set.weight < 0
          || !Number.isSafeInteger(set.reps) || set.reps < 1)) {
        throw new Error("This backup contains an invalid set.");
      }
      exercises[exercise] = sets.map(({ weight, reps }) => ({ weight, reps }));
    }
    const logged = Object.keys(exercises);
    const exerciseIds = workout.exerciseIds ?? logged;
    if (!Array.isArray(exerciseIds) || new Set(exerciseIds).size !== exerciseIds.length
      || exerciseIds.some((id) => typeof id !== "string" || !Object.hasOwn(pool, id))
      || logged.some((id) => !exerciseIds.includes(id))) {
      throw new Error("This backup contains an invalid exercise selection.");
    }
    const key = sessionKey(workout.date, workout.routine);
    if (!logged.length || Object.hasOwn(workouts, key)) {
      throw new Error("This backup contains an empty or duplicate workout.");
    }
    workouts[key] = { date: workout.date, routine: workout.routine, exerciseIds, exercises };
  }
  return { workouts, customExercises, removedExercises };
}
