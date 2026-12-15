import {
  routines, dateKey, parseDate, sessionKey, readData, storeData, isDataChange,
  exercisePool, chosenExerciseIDs, normaliseExerciseName, customExerciseID,
  newDraft, readDraft, writeDraft, clearDraft, parseSet, previousSets, decodeBackup,
} from "./workouts.js";

const main = document.querySelector("#main");
const notice = document.querySelector("#notice");
const dateLabel = new Intl.DateTimeFormat("en-NZ", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const shortDate = new Intl.DateTimeFormat("en-NZ", { day: "numeric", month: "short" });
const monthLabel = new Intl.DateTimeFormat("en-NZ", { month: "long", year: "numeric" });
const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

let workouts = {};
let customExercises = {};
let removedExercises = {};
let view = "today";
let today = dateKey();
let selectedDay = today;
let month = parseDate(today.slice(0, 7) + "-01");
let selectedRoutine = "push";
let editor;
let noticeTimer;

function refreshData() {
  try {
    ({ workouts, customExercises, removedExercises } = readData());
  } catch {
    notify("Setlog couldn’t read your workouts on this device.");
  }
}

function notify(message, sticky = false) {
  clearTimeout(noticeTimer);
  notice.hidden = false;
  notice.textContent = message;
  if (!sticky) noticeTimer = setTimeout(() => { notice.hidden = true; }, 6000);
}

function entriesOn(day) {
  return Object.values(workouts).filter((entry) => entry.date === day);
}

function setSummary(sets) {
  return sets.map(({ weight, reps }) => weight + " kg × " + reps).join(" · ");
}

function escapeHTML(text) {
  const entities = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return text.replace(/[&<>"']/g, (character) => entities[character]);
}

function calendarMarkup(shownMonth, activeDay, controls) {
  const first = (shownMonth.getDay() + 6) % 7;
  const monthEnd = new Date(shownMonth);
  monthEnd.setMonth(monthEnd.getMonth() + 1, 0);
  const last = monthEnd.getDate();
  const heading = controls ? "h2" : "h3";
  const workoutDays = new Map();
  for (const workout of Object.values(workouts)) {
    if (!workoutDays.has(workout.date)) workoutDays.set(workout.date, []);
    workoutDays.get(workout.date).push(workout.routine);
  }
  const days = Array.from({ length: last }, (_, i) => {
    const date = new Date(shownMonth);
    date.setDate(i + 1);
    const day = dateKey(date);
    const logged = workoutDays.get(day) ?? [];
    const label = dateLabel.format(date) + (logged.length ? ", " + logged.map((key) => routines[key].title).join(", ") : "");
    return '<button type="button" class="day ' + (day === today ? "today" : "") +
      '" data-action="choose-day" data-day="' + day + '" aria-label="' + label + '"' +
      (day === today ? ' aria-current="date"' : '') +
      (controls ? ' aria-pressed="' + (day === activeDay) + '"' : "") + '>' +
      '<span>' + (i + 1) + '</span><span class="day-marks" aria-hidden="true">' +
      logged.map((key) => '<i class="' + key + '"></i>').join("") + '</span></button>';
  }).join("");
  return '<div class="calendar-heading"><' + heading + '>' + monthLabel.format(shownMonth) + '</' + heading + '>' +
    (controls ? '<button type="button" class="icon-button" data-action="previous-month" aria-label="Previous month"><span class="chevron left" aria-hidden="true"></span></button>' +
      '<button type="button" class="icon-button" data-action="next-month" aria-label="Next month"><span class="chevron" aria-hidden="true"></span></button>' : "") +
    '</div><div class="calendar-grid">' + weekdays.map((name) => '<span class="weekday">' + name + '</span>').join("") +
    '<span aria-hidden="true"></span>'.repeat(first) + days + '</div>' +
    '<div class="calendar-legend">' + Object.entries(routines).map(([key, routine]) =>
      '<span class="' + key + '">' + routine.title + '</span>').join("") + '</div>';
}

function routineChoices() {
  return Object.entries(routines).map(([key, routine]) =>
    '<button type="button" class="routine ' + key + '" data-action="select-routine" data-routine="' + key +
    '" aria-pressed="' + (key === selectedRoutine) + '"><span class="routine-icon" aria-hidden="true"></span><strong>' +
    routine.title + '</strong><small>' + routine.muscles + '</small></button>').join("");
}

function todayMarkup() {
  const routine = routines[selectedRoutine];
  const existing = workouts[sessionKey(today, selectedRoutine)];
  const pool = exercisePool(selectedRoutine, customExercises);
  const exerciseIds = chosenExerciseIDs(workouts, today, selectedRoutine, removedExercises);
  const recent = Object.values(workouts).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 4);
  return '<div class="page-heading"><p class="date-label">' + dateLabel.format(parseDate(today)) +
    '</p><h1>Today</h1><p>Choose a routine and log your sets as you go.</p></div>' +
    '<div class="layout"><div class="stack"><section aria-labelledby="choose-heading"><h2 id="choose-heading" class="section-title">Choose a routine</h2><div class="routines">' +
    routineChoices() + '</div></section>' +
    '<section class="panel"><div class="panel-heading"><h2>' + routine.title + ' exercises</h2><span class="meta">' +
    exerciseIds.length + (exerciseIds.length === 1 ? ' exercise' : ' exercises') + '</span></div><ul class="exercise-list">' +
    exerciseIds.map((id) => '<li>' + escapeHTML(pool[id]) + '</li>').join("") + '</ul>' +
    '<button type="button" class="primary wide" data-action="open-editor" data-day="' + today + '" data-routine="' + selectedRoutine +
    '">' + (existing ? "Edit " : "Log ") + routine.title + ' workout</button></section></div>' +
    '<aside class="stack"><section class="panel"><div class="panel-heading"><h2>Training calendar</h2></div>' +
    calendarMarkup(parseDate(today.slice(0, 7) + "-01"), today, false) +
    '</section><section class="panel"><div class="panel-heading"><h2>Recent workouts</h2></div>' +
    (recent.length ? '<div class="recent-list">' + recent.map((entry) =>
      '<button type="button" class="workout-row ' + entry.routine + '" data-action="choose-day" data-day="' + entry.date +
      '"><strong>' + routines[entry.routine].title + '</strong><span class="meta">' + shortDate.format(parseDate(entry.date)) +
      '</span></button>').join("") + '</div>' : '<p class="meta">Your saved workouts will appear here.</p>') +
    '</section></aside></div>';
}

function calendarPage() {
  const entries = entriesOn(selectedDay);
  const missing = Object.keys(routines).filter((key) => !entries.some((entry) => entry.routine === key));
  return '<div class="page-heading"><h1>Calendar</h1><p>Select a day to see your workouts or log a session.</p></div>' +
    '<div class="layout"><section class="panel" aria-label="Workout calendar">' + calendarMarkup(month, selectedDay, true) +
    '</section><div class="stack"><section class="panel"><h2>' + dateLabel.format(parseDate(selectedDay)) + '</h2>' +
    (entries.length ? '<div class="day-workouts">' + entries.map((entry) =>
      '<article><div class="workout-row ' + entry.routine + '"><strong>' + routines[entry.routine].title + '</strong>' +
      '<button type="button" class="ghost" data-action="open-editor" data-day="' + entry.date + '" data-routine="' + entry.routine +
      '" aria-label="Edit ' + routines[entry.routine].title + ' workout">Edit</button></div>' +
      '<ul class="detail-list">' + Object.entries(entry.exercises).map(([exercise, sets]) =>
        '<li><span>' + escapeHTML(exercisePool(entry.routine, customExercises)[exercise]) + '</span><span class="meta">' + setSummary(sets) + '</span></li>').join("") +
      '</ul></article>').join("") + '</div>' : '<p class="meta">No workouts logged for this day.</p>') +
    (missing.length ? '<div class="day-routines">' + missing.map((key) =>
      '<button type="button" class="secondary ' + key + '" data-action="open-editor" data-day="' + selectedDay +
      '" data-routine="' + key + '">Log ' + routines[key].title + '</button>').join("") + '</div>' : '') +
    '</section></div></div>';
}

function setRow(exercise, name, index, values, count) {
  const number = index + 1;
  return '<div class="set-grid" data-exercise="' + exercise + '" data-index="' + index +
    '"><span class="meta set-number">' + number + '</span>' +
    '<label><span>Weight (kg)</span><input type="text" inputmode="decimal" autocomplete="off" data-field="weight"' +
    ' aria-label="' + name + ' set ' + number + ' weight in kilograms" placeholder="0"></label>' +
    '<label><span>Reps</span><input type="text" inputmode="numeric" autocomplete="off" data-field="reps"' +
    ' aria-label="' + name + ' set ' + number + ' reps" placeholder="0"></label>' +
    '<button type="button" class="icon-button remove" data-action="remove-set" aria-label="Remove set ' + number + ' for ' + name +
    '"' + (count === 1 && values.weight === "" && values.reps === "" ? " disabled" : "") + '>×</button></div>';
}

function exerciseCard(exercise, name) {
  const previous = previousSets(workouts, editor.day, exercise);
  const sets = editor.rows[exercise];
  const removed = removedExercises[editor.routine]?.includes(exercise);
  return '<section class="panel exercise-card" data-card="' + exercise + '"><div class="exercise-heading"><div><h2>' + name + '</h2>' +
    (removed ? '<p class="meta">Removed from exercise pool</p>' : '') +
    (previous.length ? '<p class="meta">Last time · ' + setSummary(previous) + '</p>' : '') + '</div></div>' +
    sets.map((values, index) => setRow(exercise, name, index, values, sets.length)).join("") +
    '<button type="button" class="secondary add-set" data-action="add-set" data-exercise="' + exercise +
    '" aria-label="Add set for ' + name + '">+ Add set</button></section>';
}

function exercisePicker(pool) {
  const removed = removedExercises[editor.routine] ?? [];
  const choices = Object.entries(pool).filter(([id]) => !removed.includes(id));
  return '<details class="panel exercise-picker" id="exercise-picker"' + (editor.pickerOpen ? ' open' : '') + '>' +
    '<summary><strong>Choose exercises</strong><span class="meta">' + editor.exerciseIds.length + ' selected</span></summary>' +
    (choices.length ? '<div class="exercise-options">' + choices.map(([id, name]) => {
      const label = escapeHTML(name);
      return '<div class="exercise-option"><label><input type="checkbox" data-exercise-choice="' + id + '"' +
        (editor.exerciseIds.includes(id) ? ' checked' : '') + '><span>' + label + '</span></label>' +
        '<button type="button" class="ghost exercise-delete" data-action="delete-exercise" data-exercise="' + id +
        '" aria-label="Delete ' + label + ' from exercise pool">Delete</button></div>';
    }).join("") + '</div>' : '<p class="meta">Add an exercise to your pool below.</p>') +
    '<form class="exercise-create" id="exercise-create"><label for="exercise-name">Custom exercise</label>' +
    '<div><input id="exercise-name" name="exerciseName" type="text" maxlength="64" required autocomplete="off" placeholder="Exercise name">' +
    '<button type="submit" class="secondary">Add exercise</button></div></form></details>';
}

function editorMarkup() {
  const routine = routines[editor.routine];
  const pool = exercisePool(editor.routine, customExercises);
  const existing = workouts[sessionKey(editor.day, editor.routine)];
  return '<div class="editor"><button type="button" class="ghost back" data-action="back">Back to ' +
    (editor.from === "today" ? "Today" : "Calendar") + '</button><div class="page-heading"><p class="date-label">' +
    dateLabel.format(parseDate(editor.day)) + '</p><h1>' + routine.title + ' workout</h1>' +
    '<p>Choose your exercises and enter the sets you completed. Use 0 kg for bodyweight.</p></div>' +
    exercisePicker(pool) +
    '<form class="stack" id="workout-form" novalidate>' +
    editor.exerciseIds.map((id) => exerciseCard(id, escapeHTML(pool[id]))).join("") +
    '<p id="form-error" class="form-error" role="alert" tabindex="-1" hidden></p><div class="editor-footer">' +
    (existing ? '<button type="button" class="ghost danger" data-action="delete-workout">Delete workout</button>' : "") +
    '<button type="submit" class="primary">' + (existing ? "Save changes" : "Save workout") + '</button></div></form></div>';
}

function backupPage() {
  const count = Object.keys(workouts).length;
  return '<div class="backup-page"><div class="page-heading"><h1>Backup</h1><p>Setlog stores workouts on this device. Use a backup to keep a copy or move to another device.</p></div>' +
    '<div class="stack"><section class="panel"><h2>Export workouts</h2><p class="meta">' + count +
    (count === 1 ? " saved workout" : " saved workouts") + '. Save your workout history and custom exercises to Files.</p>' +
    '<button type="button" class="primary" data-action="export-backup">Download backup</button></section>' +
    '<section class="panel"><h2>Restore workouts</h2><p class="meta">Import a Setlog backup. Workouts already on this device take priority.</p>' +
    '<button type="button" class="secondary" data-action="import-backup">Choose backup file</button>' +
    '<input id="backup-file" type="file" accept=".json,application/json" hidden></section></div></div>';
}

function fillSetInputs(root) {
  for (const input of root.querySelectorAll("[data-field]")) {
    const { exercise, index } = input.closest(".set-grid").dataset;
    input.value = editor.rows[exercise][index][input.dataset.field];
  }
}

function render({ navigate = false, focus } = {}) {
  today = dateKey();
  const pages = { today: todayMarkup, calendar: calendarPage, editor: editorMarkup, backup: backupPage };
  main.innerHTML = pages[view]();
  for (const button of document.querySelectorAll(".nav-button")) {
    const active = view === "editor" ? editor.from : view;
    if (button.dataset.action === active) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  }
  if (view === "editor") fillSetInputs(main);
  if (navigate) {
    window.scrollTo(0, 0);
    main.focus({ preventScroll: true });
  }
  if (focus) main.querySelector(focus)?.focus({ preventScroll: true });
}

function navigateTo(next) {
  editor = null;
  view = next;
  refreshData();
  render({ navigate: true });
}

function openEditor(day, routine) {
  let draft;
  try {
    draft = readDraft(day, routine);
  } catch {
    notify("Draft storage is unavailable. Keep this screen open until you save.");
  }
  editor = { day, routine, from: view, ...(draft ?? newDraft(workouts, day, routine, removedExercises)) };
  if (!workouts[sessionKey(day, routine)]) {
    editor.exerciseIds = editor.exerciseIds.filter((id) =>
      !removedExercises[routine]?.includes(id) || hasEnteredSets(id));
  }
  editor.pickerOpen = !editor.exerciseIds.length;
  view = "editor";
  render({ navigate: true });
}

function persistDraft() {
  try {
    writeDraft(editor.day, editor.routine, { exerciseIds: editor.exerciseIds, rows: editor.rows });
  } catch {
    if (!editor.reportedStorageError) {
      notify("Setlog couldn’t save the draft. Keep this screen open until you save.", true);
      editor.reportedStorageError = true;
    }
  }
}

function changeExercise(id, selected) {
  if (selected && !editor.exerciseIds.includes(id)) {
    editor.exerciseIds.push(id);
    editor.rows[id] ??= [{ weight: "", reps: "" }];
  } else if (!selected) {
    editor.exerciseIds = editor.exerciseIds.filter((exercise) => exercise !== id);
  }
  editor.pickerOpen = true;
  persistDraft();
  render({ focus: '[data-exercise-choice="' + id + '"]' });
}

function hasEnteredSets(id) {
  return editor.rows[id]?.some(({ weight, reps }) => weight.trim() || reps.trim()) ?? false;
}

function deleteExercise(id) {
  const { routine } = editor;
  const name = exercisePool(routine, customExercises)[id];
  try {
    const data = readData();
    data.removedExercises[routine] = [...new Set([...(data.removedExercises[routine] ?? []), id])];
    storeData(data);
    ({ workouts, customExercises, removedExercises } = data);
  } catch {
    notify("Setlog couldn’t delete this exercise from the pool.");
    return;
  }
  if (!hasEnteredSets(id)) {
    editor.exerciseIds = editor.exerciseIds.filter((exercise) => exercise !== id);
    persistDraft();
  }
  editor.pickerOpen = true;
  render({ focus: "#exercise-picker summary" });
  notify(name + " removed from the exercise pool.");
}

function addCustomExercise(event) {
  event.preventDefault();
  const input = event.target.elements.exerciseName;
  const name = normaliseExerciseName(input.value);
  if (!name || name.length > 64) {
    input.setCustomValidity("Enter an exercise name up to 64 characters.");
    input.reportValidity();
    return;
  }
  const { routine } = editor;
  let id;
  try {
    const data = readData();
    const match = Object.entries(exercisePool(routine, data.customExercises))
      .find(([, existing]) => existing.toLowerCase() === name.toLowerCase());
    id = match?.[0] ?? customExerciseID(name);
    if (!match) {
      (data.customExercises[routine] ??= {})[id] = name;
      storeData(data);
    } else if (data.removedExercises[routine]?.includes(id)) {
      data.removedExercises[routine] = data.removedExercises[routine].filter((removed) => removed !== id);
      storeData(data);
    }
    ({ workouts, customExercises, removedExercises } = data);
  } catch {
    notify("Setlog couldn’t save this exercise on your device.");
    return;
  }
  changeExercise(id, true);
}

function updateSetCount(exercise, removedIndex) {
  const sets = editor.rows[exercise];
  const adding = removedIndex === undefined;
  if (adding) sets.push({ weight: "", reps: "" });
  else if (sets.length > 1) sets.splice(removedIndex, 1);
  else sets[0] = { weight: "", reps: "" };
  const entry = main.querySelector('[data-card="' + exercise + '"]');
  entry.outerHTML = exerciseCard(exercise, escapeHTML(exercisePool(editor.routine, customExercises)[exercise]));
  const newCard = main.querySelector('[data-card="' + exercise + '"]');
  fillSetInputs(newCard);
  const next = adding ? sets.length - 1 : Math.min(removedIndex, sets.length - 1);
  newCard.querySelector('[data-index="' + next + '"] [data-field="weight"]').focus();
  persistDraft();
}

function displayFormError(message, firstInvalid) {
  const error = main.querySelector("#form-error");
  error.textContent = message;
  error.hidden = false;
  if (firstInvalid) firstInvalid.focus();
  else error.focus();
}

function saveWorkout(event) {
  event.preventDefault();
  const exercises = {};
  let firstInvalid;
  for (const row of main.querySelectorAll(".set-grid")) {
    const { exercise, index } = row.dataset;
    const fields = [...row.querySelectorAll("[data-field]")];
    for (const field of fields) field.removeAttribute("aria-invalid");
    const set = parseSet(editor.rows[exercise][index]);
    if (!set) continue;
    if (set.validWeight && set.validReps) {
      (exercises[exercise] ??= []).push({ weight: set.weight, reps: set.reps });
    } else {
      for (const field of fields) {
        const valid = field.dataset.field === "weight" ? set.validWeight : set.validReps;
        if (!valid) {
          field.setAttribute("aria-invalid", "true");
          firstInvalid ??= field;
        }
      }
    }
  }
  if (firstInvalid) {
    displayFormError("Fill in a weight of 0 kg or more and a whole number of reps above 0 for each set you log.", firstInvalid);
    return;
  }
  if (!Object.keys(exercises).length) {
    if (!editor.exerciseIds.length) {
      displayFormError("Choose at least one exercise and enter a set before saving.", main.querySelector("#exercise-picker summary"));
    } else {
      displayFormError("Enter at least one set before saving.", main.querySelector("[data-field]"));
    }
    return;
  }
  finishWorkout(exercises);
}

function finishWorkout(exercises) {
  const { day, routine } = editor;
  const key = sessionKey(day, routine);
  try {
    const data = readData();
    if (exercises) data.workouts[key] = { date: day, routine, exerciseIds: editor.exerciseIds, exercises };
    else delete data.workouts[key];
    storeData(data);
  } catch {
    displayFormError("Setlog couldn’t finish updating device storage. Free some space or check Safari’s storage settings, then try again.");
    return;
  }
  let draftCleared = true;
  try {
    clearDraft(day, routine);
  } catch {
    draftCleared = false;
  }
  selectedDay = day;
  month = parseDate(day.slice(0, 7) + "-01");
  navigateTo("calendar");
  const message = exercises ? "Workout saved." : "Workout deleted.";
  notify(message + (draftCleared ? "" : " Setlog couldn’t clear the old draft."));
}

function exportBackup() {
  let latest;
  try {
    latest = readData();
  } catch {
    notify("Setlog couldn’t read your workouts to create the backup.");
    return;
  }
  const contents = JSON.stringify({
    format: "setlog", version: 2, workouts: Object.values(latest.workouts),
    customExercises: latest.customExercises, removedExercises: latest.removedExercises,
  }, null, 2);
  const url = URL.createObjectURL(new Blob([contents], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "setlog-backup-" + dateKey() + ".json";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

async function importBackup(file) {
  let incoming;
  try {
    incoming = decodeBackup(await file.text());
  } catch {
    notify("Setlog couldn’t read this file. Choose a valid Setlog JSON backup.");
    return;
  }
  try {
    const latest = readData();
    const newEntries = Object.entries(incoming.workouts).filter(([key]) => !Object.hasOwn(latest.workouts, key));
    const mergedExercises = { ...latest.customExercises };
    const mergedRemoved = { ...latest.removedExercises };
    for (const [routine, exercises] of Object.entries(incoming.customExercises)) {
      mergedExercises[routine] = { ...exercises, ...mergedExercises[routine] };
    }
    for (const [routine, ids] of Object.entries(incoming.removedExercises)) {
      mergedRemoved[routine] = [...new Set([...(mergedRemoved[routine] ?? []), ...ids])];
    }
    storeData({
      workouts: { ...latest.workouts, ...Object.fromEntries(newEntries) },
      customExercises: mergedExercises,
      removedExercises: mergedRemoved,
    });
    refreshData();
    if (view === "backup") render({ focus: '[data-action="import-backup"]' });
    const count = newEntries.length;
    const skipped = Object.keys(incoming.workouts).length - count;
    notify("Restored " + count + (count === 1 ? " workout." : " workouts.") +
      (skipped ? " Already on this device: " + skipped + "." : ""));
  } catch {
    notify("Setlog couldn’t save the restored workouts on this device.");
  }
}

document.addEventListener("click", (event) => {
  const target = event.target.closest("[data-action]");
  if (!target) return;
  const { action, day, routine, exercise } = target.dataset;
  switch (action) {
    case "today":
    case "calendar":
    case "backup":
      navigateTo(action);
      break;
    case "select-routine":
      selectedRoutine = routine;
      render({ focus: '[data-action="select-routine"][data-routine="' + routine + '"]' });
      break;
    case "choose-day": {
      const fromCalendar = view === "calendar";
      selectedDay = day;
      month = parseDate(day.slice(0, 7) + "-01");
      view = "calendar";
      render({ navigate: !fromCalendar, focus: '[data-action="choose-day"][data-day="' + day + '"]' });
      break;
    }
    case "previous-month":
    case "next-month":
      month.setMonth(month.getMonth() + (action === "next-month" ? 1 : -1));
      selectedDay = dateKey(month);
      render({ focus: '[data-action="' + action + '"]' });
      break;
    case "open-editor":
      openEditor(day, routine);
      break;
    case "back":
      navigateTo(editor.from);
      break;
    case "add-set":
      updateSetCount(exercise);
      break;
    case "remove-set": {
      const row = target.closest(".set-grid");
      updateSetCount(row.dataset.exercise, Number(row.dataset.index));
      break;
    }
    case "delete-exercise":
      deleteExercise(exercise);
      break;
    case "delete-workout":
      if (window.confirm("Delete this " + routines[editor.routine].title + " workout?")) finishWorkout(null);
      break;
    case "export-backup":
      exportBackup();
      break;
    case "import-backup":
      main.querySelector("#backup-file").click();
      break;
  }
});

main.addEventListener("submit", (event) => {
  if (event.target.id === "workout-form") saveWorkout(event);
  if (event.target.id === "exercise-create") addCustomExercise(event);
});

main.addEventListener("input", (event) => {
  if (event.target.id === "exercise-name") event.target.setCustomValidity("");
  if (!event.target.matches("[data-field]")) return;
  const row = event.target.closest(".set-grid");
  const { exercise, index } = row.dataset;
  editor.rows[exercise][index][event.target.dataset.field] = event.target.value;
  event.target.removeAttribute("aria-invalid");
  const sets = editor.rows[exercise];
  row.querySelector(".remove").disabled = sets.length === 1 && !sets[0].weight && !sets[0].reps;
  persistDraft();
});

main.addEventListener("change", (event) => {
  if (event.target.matches("[data-exercise-choice]")) {
    changeExercise(event.target.dataset.exerciseChoice, event.target.checked);
  }
  if (event.target.id === "backup-file" && event.target.files[0]) {
    const file = event.target.files[0];
    event.target.value = "";
    void importBackup(file);
  }
});

window.addEventListener("storage", (event) => {
  if (!isDataChange(event.key)) return;
  refreshData();
  if (view !== "editor") render();
});

document.addEventListener("visibilitychange", () => {
  if (!document.hidden && view !== "editor" && today !== dateKey()) render();
});

refreshData();
render();
if ("serviceWorker" in navigator && window.isSecureContext) {
  navigator.serviceWorker.register("./sw.js").catch(() => {
    notify("Offline setup didn’t finish. Open Setlog again when you’re online.");
  });
}
