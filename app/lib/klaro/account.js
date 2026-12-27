import { useSyncExternalStore } from "react";

import { supabase } from "../supabase.client";
import {
  clearLocal,
  load,
  replaceState,
  setPillPhoto,
  setChangeListener,
} from "./store";

const TABLE = "klaro_patient_state";
const PHOTO_BUCKET = "klaro-pill-photos";
const CACHE_USER_KEY = "klaro-dok:user:v1";
const MIN_PASSWORD_LENGTH = 6;

let view = {
  status: "loading",
  syncFailed: false,
  realtimeFailed: false,
  conflict: null,
};
let activeUser = null;
let revision = 0;
let dirtyVersion = 0;
let syncedVersion = 0;
let saveTimer;
let saveQueue = Promise.resolve();
let pendingRegistration = null;
let realtimeChannel = null;
let authSubscription = null;
const listeners = new Set();

function setView(next) {
  view = { ...view, ...next };
  listeners.forEach((listener) => listener());
}

export function useAccount() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => view,
    () => view,
  );
}

function normalizePhone(raw) {
  const cleaned = raw.replace(/[\s()-]/g, "");
  if (!/^\+?\d{7,15}$/.test(cleaned)) return null;
  if (/^09\d{9}$/.test(cleaned)) return `+63${cleaned.slice(1)}`;
  if (/^639\d{9}$/.test(cleaned)) return `+${cleaned}`;
  return cleaned.startsWith("+") ? cleaned : `+${cleaned}`;
}

function authErrorCode(error) {
  const message = error?.message?.toLowerCase() ?? "";
  if (
    message.includes("already registered") ||
    message.includes("already been registered")
  )
    return "phone_taken";
  if (
    message.includes("token") &&
    (message.includes("expired") || message.includes("invalid"))
  )
    return "verification_expired";
  if (
    message.includes("phone") &&
    (message.includes("disabled") || message.includes("not configured"))
  )
    return "phone_unconfigured";
  if (
    message.includes("invalid login credentials") ||
    message.includes("invalid credentials")
  )
    return "wrong_login";
  if (
    message.includes("phone") &&
    (message.includes("invalid") || message.includes("format"))
  )
    return "phone_invalid";
  if (message.includes("password") && message.includes("least"))
    return "password_short";
  if (message.includes("rate limit") || message.includes("too many requests"))
    return "rate_limited";
  return "network";
}

function cacheOwner() {
  try {
    return localStorage.getItem(CACHE_USER_KEY);
  } catch {
    return null;
  }
}

function setCacheOwner(userId) {
  try {
    localStorage.setItem(CACHE_USER_KEY, userId);
  } catch {
    setView({ syncFailed: true });
  }
}

function clearCacheOwner() {
  try {
    localStorage.removeItem(CACHE_USER_KEY);
  } catch {
    setView({ syncFailed: true });
  }
}

function stopRealtime() {
  if (!realtimeChannel) return;
  void supabase.removeChannel(realtimeChannel);
  realtimeChannel = null;
}

function stateSnapshot() {
  return JSON.stringify(load());
}

function hasEmbeddedPhotos(state) {
  return state.medicines?.some(
    (medicine) =>
      typeof medicine.pillPhoto === "string" &&
      medicine.pillPhoto.startsWith("data:"),
  );
}

async function uploadEmbeddedPhotos(userId, state) {
  const uploaded = [];
  const results = await Promise.allSettled(
    (state.medicines ?? []).map(async (medicine) => {
      if (
        typeof medicine.pillPhoto !== "string" ||
        !medicine.pillPhoto.startsWith("data:")
      ) {
        return medicine;
      }

      const response = await fetch(medicine.pillPhoto);
      if (!response.ok) throw new Error("photo_read_failed");
      const file = await response.blob();
      const path = `${userId}/${medicine.id}.jpg`;
      const { error } = await supabase.storage
        .from(PHOTO_BUCKET)
        .upload(path, file, {
          contentType: "image/jpeg",
          upsert: true,
        });
      if (error) throw error;
      uploaded.push(path);
      return { ...medicine, pillPhoto: path };
    }),
  );
  const failed = results.find((result) => result.status === "rejected");
  if (failed) {
    if (uploaded.length) {
      const { error: cleanupError } = await supabase.storage
        .from(PHOTO_BUCKET)
        .remove(uploaded);
      if (cleanupError) throw cleanupError;
    }
    throw failed.reason;
  }
  return {
    state: {
      ...state,
      medicines: results.map((result) => result.value),
    },
    uploaded,
  };
}

async function createPatientState(user, initialState) {
  activeUser = user;
  setCacheOwner(user.id);
  const { state, uploaded } = await uploadEmbeddedPhotos(user.id, initialState);
  const { data, error } = await supabase
    .from(TABLE)
    .insert({ user_id: user.id, state, revision: 1 })
    .select("revision")
    .single();
  if (error) {
    if (uploaded.length) {
      const { error: cleanupError } = await supabase.storage
        .from(PHOTO_BUCKET)
        .remove(uploaded);
      if (cleanupError) throw cleanupError;
    }
    throw error;
  }

  replaceState(state);
  revision = Number(data.revision);
  dirtyVersion = 0;
  syncedVersion = 0;
  setView({
    status: "signedIn",
    syncFailed: false,
    realtimeFailed: false,
    conflict: null,
  });
  subscribeToPatientState(user.id);
}

async function fetchPatientState(userId) {
  const { data, error } = await supabase
    .from(TABLE)
    .select("state, revision")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

function subscribeToPatientState(userId) {
  stopRealtime();
  realtimeChannel = supabase
    .channel(`klaro-patient-state-${userId}`)
    .on(
      "postgres_changes",
      {
        event: "UPDATE",
        schema: "public",
        table: TABLE,
        filter: `user_id=eq.${userId}`,
      },
      (payload) => {
        const remote = payload.new;
        const remoteStateJson = JSON.stringify(remote.state);
        const localStateJson = stateSnapshot();
        if (remoteStateJson === localStateJson) {
          revision = Number(remote.revision);
          syncedVersion = dirtyVersion;
          setView({ syncFailed: false, conflict: null });
          return;
        }
        if (dirtyVersion !== syncedVersion || saveTimer) {
          setView({
            syncFailed: true,
            conflict: {
              state: remote.state,
              revision: Number(remote.revision),
            },
          });
          return;
        }
        replaceState(remote.state);
        revision = Number(remote.revision);
        syncedVersion = dirtyVersion;
        setView({ syncFailed: false, conflict: null });
      },
    )
    .subscribe((status) => {
      setView({
        realtimeFailed: status === "CHANNEL_ERROR" || status === "TIMED_OUT",
      });
    });
}

async function persistQueuedState() {
  if (!activeUser || view.status !== "signedIn" || view.conflict) return false;
  if (dirtyVersion === syncedVersion) return true;
  const user = activeUser;
  const state = load();
  if (!state.profile || hasEmbeddedPhotos(state)) {
    setView({ syncFailed: true });
    return false;
  }
  const writeVersion = dirtyVersion;
  const nextRevision = revision + 1;
  const result =
    revision === 0
      ? await supabase
          .from(TABLE)
          .insert({
            user_id: user.id,
            state,
            revision: nextRevision,
          })
          .select("revision")
          .maybeSingle()
      : await supabase
          .from(TABLE)
          .update({
            state,
            revision: nextRevision,
            updated_at: new Date().toISOString(),
          })
          .eq("user_id", user.id)
          .eq("revision", revision)
          .select("revision")
          .maybeSingle();

  if (result.error) {
    setView({ syncFailed: true });
    return false;
  }
  if (!result.data) {
    try {
      const remote = await fetchPatientState(user.id);
      if (remote) {
        setView({
          syncFailed: true,
          conflict: {
            state: remote.state,
            revision: Number(remote.revision),
          },
        });
      } else {
        setView({ syncFailed: true });
      }
    } catch {
      setView({ syncFailed: true });
    }
    return false;
  }

  revision = Number(result.data.revision);
  syncedVersion = writeVersion;
  setView({ syncFailed: false });
  if (dirtyVersion !== writeVersion) scheduleSave();
  return true;
}

function saveNow() {
  clearTimeout(saveTimer);
  const task = saveQueue.then(persistQueuedState).catch(() => {
    setView({ syncFailed: true });
    return false;
  });
  saveQueue = task;
  return task;
}

function scheduleSave() {
  if (!activeUser || view.status !== "signedIn" || view.conflict) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    void saveNow();
  }, 800);
}

setChangeListener(() => {
  dirtyVersion += 1;
  scheduleSave();
});

export async function checkSession() {
  setView({ status: "loading" });
  if (!authSubscription) {
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        stopRealtime();
        activeUser = null;
        revision = 0;
        dirtyVersion = 0;
        syncedVersion = 0;
        clearLocal();
        clearCacheOwner();
        setView({
          status: "signedOut",
          syncFailed: false,
          realtimeFailed: false,
          conflict: null,
        });
      }
    });
    authSubscription = data.subscription;
    window.addEventListener("online", scheduleSave);
  }

  const { data, error } = await supabase.auth.getSession();
  if (error) {
    setView({ status: "unavailable" });
    return;
  }
  const user = data.session?.user;
  if (!user) {
    stopRealtime();
    activeUser = null;
    revision = 0;
    dirtyVersion = 0;
    syncedVersion = 0;
    if (cacheOwner()) {
      clearLocal();
      clearCacheOwner();
    }
    setView({
      status: "signedOut",
      syncFailed: false,
      realtimeFailed: false,
      conflict: null,
    });
    return;
  }

  activeUser = user;
  try {
    const remote = await fetchPatientState(user.id);
    if (remote) {
      setCacheOwner(user.id);
      replaceState(remote.state);
      revision = Number(remote.revision);
      dirtyVersion = 0;
      syncedVersion = 0;
      setView({
        status: "signedIn",
        syncFailed: false,
        realtimeFailed: false,
        conflict: null,
      });
      subscribeToPatientState(user.id);
      return;
    }

    if (cacheOwner() === user.id && load().profile) {
      try {
        await createPatientState(user, load());
      } catch {
        setView({
          status: "signedIn",
          syncFailed: true,
          realtimeFailed: true,
        });
      }
      return;
    }

    stopRealtime();
    activeUser = user;
    revision = 0;
    clearLocal();
    setCacheOwner(user.id);
    setView({ status: "profileRequired", syncFailed: false });
  } catch {
    if (cacheOwner() === user.id && load().profile) {
      setView({
        status: "signedIn",
        syncFailed: true,
        realtimeFailed: true,
      });
    } else {
      setView({ status: "unavailable" });
    }
  }
}

export async function register(phone, password, profile) {
  const normalizedPhone = normalizePhone(phone);
  if (!normalizedPhone) return "phone_invalid";
  if (password.length < MIN_PASSWORD_LENGTH) return "password_short";

  const next = { ...load(), profile };
  const { data, error } = await supabase.auth.signUp({
    phone: normalizedPhone,
    password,
  });
  if (error) return authErrorCode(error);

  pendingRegistration = { phone: normalizedPhone, state: next };
  if (!data.session || !data.user) {
    setView({ status: "verificationRequired" });
    return "verification";
  }
  try {
    await createPatientState(data.user, next);
    pendingRegistration = null;
    return null;
  } catch {
    replaceState(next);
    setView({ status: "profileRequired", syncFailed: true });
    return "sync";
  }
}

export async function verifyRegistration(token) {
  if (!pendingRegistration) return "verification_expired";
  const { phone, state } = pendingRegistration;
  const { data, error } = await supabase.auth.verifyOtp({
    phone,
    token,
    type: "sms",
  });
  if (error || !data.user) return error ? authErrorCode(error) : "network";
  try {
    await createPatientState(data.user, state);
    pendingRegistration = null;
    return null;
  } catch {
    replaceState(state);
    setView({ status: "profileRequired", syncFailed: true });
    pendingRegistration = null;
    return "sync";
  }
}

export async function resendRegistrationCode() {
  if (!pendingRegistration) return "verification_expired";
  const { error } = await supabase.auth.resend({
    type: "sms",
    phone: pendingRegistration.phone,
  });
  return error ? authErrorCode(error) : null;
}

export async function completeProfile(profile) {
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session?.user) return "network";
  const state = { ...load(), profile };
  try {
    await createPatientState(data.session.user, state);
    return null;
  } catch {
    replaceState(state);
    setView({ status: "profileRequired", syncFailed: true });
    return "sync";
  }
}

export async function logIn(phone, password) {
  const normalizedPhone = normalizePhone(phone);
  if (!normalizedPhone) return "phone_invalid";
  const { data, error } = await supabase.auth.signInWithPassword({
    phone: normalizedPhone,
    password,
  });
  if (error) return authErrorCode(error);
  activeUser = data.user;
  await checkSession();
  return view.status === "unavailable" ? "network" : null;
}

export async function signOut() {
  const saved = await saveNow();
  if (!saved) return false;
  const { error } = await supabase.auth.signOut();
  if (error) {
    setView({ syncFailed: true });
    return false;
  }
  stopRealtime();
  activeUser = null;
  revision = 0;
  dirtyVersion = 0;
  syncedVersion = 0;
  clearLocal();
  clearCacheOwner();
  setView({
    status: "signedOut",
    syncFailed: false,
    realtimeFailed: false,
    conflict: null,
  });
  return true;
}

export async function retrySync() {
  const saved = await saveNow();
  if (activeUser && view.status === "signedIn") {
    subscribeToPatientState(activeUser.id);
  }
  if (saved) setView({ syncFailed: false });
  return saved;
}

export async function resolveSyncConflict(choice) {
  if (!view.conflict) return false;
  const remote = view.conflict;
  revision = remote.revision;
  if (choice === "cloud") {
    replaceState(remote.state);
    dirtyVersion = syncedVersion;
    setView({ conflict: null, syncFailed: false });
    return true;
  }
  if (choice !== "phone") return false;
  setView({ conflict: null, syncFailed: true });
  return saveNow();
}

export async function savePillPhoto(medicineId, dataUrl) {
  if (!activeUser) throw new Error("signed_out");
  const response = await fetch(dataUrl);
  if (!response.ok) throw new Error("photo_read_failed");
  const file = await response.blob();
  const path = `${activeUser.id}/${medicineId}.jpg`;
  const { error } = await supabase.storage
    .from(PHOTO_BUCKET)
    .upload(path, file, {
      contentType: "image/jpeg",
      upsert: true,
    });
  if (error) throw error;
  if (!setPillPhoto(medicineId, path)) {
    const { error: removeError } = await supabase.storage
      .from(PHOTO_BUCKET)
      .remove([path]);
    if (removeError) throw removeError;
    throw new Error("local_save_failed");
  }
  if (!(await saveNow())) throw new Error("sync_failed");
  return path;
}

export async function removePillPhoto(medicineId) {
  const medicine = load().medicines.find((item) => item.id === medicineId);
  if (!medicine?.pillPhoto) return true;
  const oldPath = medicine.pillPhoto;
  if (!setPillPhoto(medicineId, null)) return false;
  if (!(await saveNow())) {
    setPillPhoto(medicineId, oldPath);
    return false;
  }
  if (oldPath.startsWith("data:")) return true;
  const { error } = await supabase.storage.from(PHOTO_BUCKET).remove([oldPath]);
  if (error) {
    setView({ syncFailed: true });
    throw error;
  }
  return true;
}
