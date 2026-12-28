import { useSyncExternalStore } from "react";

const PATIENT_KEY = "klaro-dok:v1";
const DEMO_KEY = "klaro-dok:demo:v1";
const empty = {
  lang: "en",
  profile: null,
  appointments: [],
  medicines: [],
  draft: null,
  taken: {},
  reminded: {},
  followUps: {},
  fastDemo: false,
  popup: null,
  textSize: "normal",
};

let state = null;
let demoMode = false;
const listeners = new Set();

export function createEmptyState() {
  return {
    ...empty,
    appointments: [],
    medicines: [],
    taken: {},
    reminded: {},
    followUps: {},
  };
}

function storageKey() {
  return demoMode ? DEMO_KEY : PATIENT_KEY;
}

function demoState() {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  return {
    ...empty,
    profile: {
      name: "Nena Santos",
      familyName: "Mia",
      familyContact: "",
      familyAlert: false,
      allergies: "None listed (sample)",
      conditions: "High blood pressure (sample)",
    },
    appointments: [
      {
        id: "demo-appointment",
        doctor: "Dr. Reyes",
        location: "Sample Clinic",
        date: dayKey(tomorrow),
        time: "09:30",
      },
    ],
    medicines: [
      {
        id: "demo-amlodipine",
        name: "Amlodipine 5 mg",
        details: "Tablet, for blood pressure",
        quantity: "30 tablets",
        dosage: "1 tablet",
        times: ["08:00"],
        prescriptionDate: dayKey(),
        confirmedAt: Date.now() - 24 * 60 * 60 * 1000,
      },
    ],
  };
}

export function setDemoMode(enabled) {
  if (demoMode === enabled) return;
  demoMode = enabled;
  state = null;
  listeners.forEach((listener) => listener());
}

export function isDemoMode() {
  return demoMode;
}

export function load() {
  if (!state) {
    try {
      const saved = localStorage.getItem(storageKey());
      state = saved
        ? { ...empty, ...JSON.parse(saved) }
        : demoMode
          ? demoState()
          : { ...empty };
    } catch {
      state = demoMode ? demoState() : { ...empty };
    }
  }
  return state;
}

let onLocalChange = null;
export function setChangeListener(listener) {
  onLocalChange = listener;
}

/** Returns false when the phone could not keep the change. */
export function update(change) {
  state = { ...load(), ...change(load()) };
  let saved = true;
  try {
    localStorage.setItem(storageKey(), JSON.stringify(state));
  } catch {
    saved = false;
  }
  listeners.forEach((l) => l());
  onLocalChange?.();
  return saved;
}

/** Replaces the phone copy with data loaded from the account, without sending it back. */
export function replaceState(next) {
  state = next;
  try {
    localStorage.setItem(storageKey(), JSON.stringify(state));
  } catch {
    // The account copy is still the source of truth; the phone copy is only a cache.
  }
  listeners.forEach((l) => l());
}

export function clearLocal() {
  state = empty;
  try {
    localStorage.removeItem(storageKey());
  } catch {
    // Nothing to clear when the phone blocks storage.
  }
  listeners.forEach((l) => l());
}

export function resetDemoState() {
  if (!demoMode) return false;
  state = demoState();
  let saved = true;
  try {
    localStorage.setItem(DEMO_KEY, JSON.stringify(state));
  } catch {
    saved = false;
  }
  listeners.forEach((listener) => listener());
  return saved;
}

/** null until the browser has loaded the saved data. */
export function useKlaro() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    load,
    () => null,
  );
}

/** Returns false, and keeps the previous medicine, when the phone could not save the change. */
function editMedicine(id, change) {
  const before = load();
  const saved = update((s) => ({
    medicines: s.medicines.map((m) => (m.id === id ? change(m) : m)),
  }));
  if (!saved) {
    state = before;
    listeners.forEach((l) => l());
  }
  return saved;
}

export function setPillPhoto(id, pillPhoto) {
  return editMedicine(id, ({ pillPhoto: _, ...m }) =>
    pillPhoto ? { ...m, pillPhoto } : m,
  );
}

export const newId = () => Math.random().toString(36).slice(2, 10);

export function dayKey(d = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
export const at = (date, time) => new Date(`${date}T${time}:00`).getTime();
export const doseKey = (id, date, time) => `${id}|${date}|${time}`;

/** Today's doses, leaving out those that passed before the doctor confirmed. */
export function todaysDoses(s) {
  const date = dayKey();
  return s.medicines
    .flatMap((medicine) =>
      medicine.times.map((time) => ({
        medicine,
        date,
        time,
        taken: s.taken[doseKey(medicine.id, date, time)],
      })),
    )
    .filter((d) => d.taken || at(d.date, d.time) >= d.medicine.confirmedAt)
    .sort((a, b) => a.time.localeCompare(b.time));
}

export function upcomingAppointments(s) {
  return s.appointments
    .filter((a) => at(a.date, a.time) >= Date.now())
    .sort((a, b) => at(a.date, a.time) - at(b.date, b.time));
}

export const UNDO_MS = 10 * 60 * 1000;
export const canUndo = (takenAt, now = Date.now()) => now - takenAt < UNDO_MS;

export const FAST_MS = 10_000;
export const FOLLOW_UP_MS = 15 * 60_000;
export const waitMs = (s, normal = FOLLOW_UP_MS) =>
  s.fastDemo ? FAST_MS : normal;
export const canAlert = (s) =>
  !!s.profile?.familyAlert && !!s.profile.familyContact;

export function markTaken(id, date, time) {
  const key = doseKey(id, date, time);
  if (load().taken[key]) return;
  update((s) => ({
    taken: { ...s.taken, [key]: Date.now() },
    popup: null,
  }));
}

export function undoTaken(id, date, time) {
  const key = doseKey(id, date, time);
  const takenAt = load().taken[key];
  if (!takenAt || !canUndo(takenAt)) return;
  update((s) => {
    const { [key]: _, ...taken } = s.taken;
    return { taken };
  });
}

/** Opens a reminder and records when it first appeared, so follow-up timing starts there. */
export function showReminder(key, popup) {
  update((s) => {
    const now = Date.now();
    if (popup.type === "appointment")
      return { popup, reminded: { ...s.reminded, [key]: 0 } };
    const f = s.followUps[key] ?? { shownAt: now };
    if (popup.type === "family")
      return {
        popup,
        followUps: { ...s.followUps, [key]: { ...f, alertedAt: now } },
      };
    return {
      popup,
      reminded: { ...s.reminded, [key]: 0 },
      followUps: {
        ...s.followUps,
        [key]: popup.again ? { ...f, again: f.again ?? now } : f,
      },
    };
  });
}

export function isDraftComplete(d) {
  return (
    d.unclear.length === 0 &&
    d.patientName.trim() !== "" &&
    d.medicines.length > 0 &&
    d.medicines.every(
      (m) =>
        m.unclear.length === 0 &&
        m.name.trim() &&
        m.dosage.trim() &&
        m.times.length > 0 &&
        m.times.every(Boolean),
    )
  );
}

/** The only way a medicine reaches the tracker. */
export function confirmByDoctor() {
  const draft = load().draft;
  if (draft?.stage !== "doctor" || !isDraftComplete(draft)) return false;
  return update((s) => ({
    draft: null,
    medicines: [
      ...s.medicines,
      ...draft.medicines.map(({ unclear: _, ...m }) => ({
        ...m,
        times: [...new Set(m.times)].sort(),
        patientName: draft.patientName,
        prescriptionDate: draft.date,
        confirmedAt: Date.now(),
      })),
    ],
  }));
}
