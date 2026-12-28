import { beforeEach, describe, expect, it } from "vitest";

import {
  createEmptyState,
  isDemoMode,
  load,
  replaceState,
  resetDemoState,
  setChangeListener,
  setDemoMode,
  update,
} from "./store";

const values = new Map();
const storage = {
  getItem(key) {
    return values.get(key) ?? null;
  },
  setItem(key, value) {
    values.set(key, String(value));
  },
  removeItem(key) {
    values.delete(key);
  },
  clear() {
    values.clear();
  },
};

describe("demo patient state isolation", () => {
  beforeEach(() => {
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: storage,
    });
    setChangeListener(null);
    setDemoMode(false);
    storage.clear();
    replaceState(createEmptyState());
  });

  it("keeps demo edits separate from the signed-in patient's local cache", () => {
    replaceState({
      ...createEmptyState(),
      profile: { name: "Private account" },
    });
    const patientCopy = localStorage.getItem("klaro-dok:v1");

    setDemoMode(true);
    expect(isDemoMode()).toBe(true);
    expect(load().profile.name).toBe("Nena Santos");
    update(() => ({ fastDemo: true }));

    expect(localStorage.getItem("klaro-dok:v1")).toBe(patientCopy);
    expect(JSON.parse(localStorage.getItem("klaro-dok:demo:v1")).fastDemo).toBe(
      true,
    );

    setDemoMode(false);
    expect(load().profile.name).toBe("Private account");
  });

  it("restores fictional sample records when the demo is reset", () => {
    setDemoMode(true);
    update(() => ({ profile: { name: "Changed in demo" }, medicines: [] }));

    expect(resetDemoState()).toBe(true);
    expect(load().profile.name).toBe("Nena Santos");
    expect(load().medicines).toHaveLength(1);
  });
});
