import { useSyncExternalStore } from "react";

import { clearLocal, load, replaceState, setChangeListener } from "./store";

let view = { status: "loading", syncFailed: false };
const listeners = new Set();

function setView(next) {
  view = { ...view, ...next };
  listeners.forEach((l) => l());
}

export function useAccount() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => view,
    () => view,
  );
}

let saveTimer;

async function saveNow() {
  const state = load();
  if (!state.profile) return;
  try {
    const res = await fetch("/api/klaro/data", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ state }),
    });
    if (res.status === 401) return setView({ status: "signedOut" });
    setView({ syncFailed: !res.ok });
  } catch {
    setView({ syncFailed: true });
  }
}

function scheduleSave() {
  if (view.status !== "signedIn") return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 800);
}

setChangeListener(scheduleSave);

async function post(path, body) {
  const res = await fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  return data.error ?? null;
}

async function loadAccountData() {
  const res = await fetch("/api/klaro/data");
  if (!res.ok) throw new Error("data");
  const { state } = await res.json();
  if (state) replaceState(state);
  setView({ status: "signedIn", syncFailed: false });
  if (!state) scheduleSave();
}

export async function checkSession() {
  setView({ status: "loading" });
  try {
    const res = await fetch("/api/klaro/me");
    if (res.status === 401) return setView({ status: "signedOut" });
    if (!res.ok) throw new Error("me");
    await loadAccountData();
  } catch {
    setView({ status: "unavailable" });
  }
}

/** Returns an error code, or null when the account was created. */
export async function register(phone, password, profile) {
  const next = { ...load(), profile };
  try {
    const error = await post("/api/klaro/register", {
      phone,
      password,
      state: next,
    });
    if (error) return error;
    replaceState(next);
    setView({ status: "signedIn", syncFailed: false });
    return null;
  } catch {
    return "network";
  }
}

/** Returns an error code, or null when logged in. */
export async function logIn(phone, password) {
  try {
    const error = await post("/api/klaro/login", { phone, password });
    if (error) return error;
    await loadAccountData();
    return null;
  } catch {
    return "network";
  }
}

export async function signOut() {
  clearTimeout(saveTimer);
  try {
    await post("/api/klaro/logout", {});
  } finally {
    clearLocal();
    setView({ status: "signedOut", syncFailed: false });
  }
}
