import { appPath } from "@agent-native/core/client/api-path";
import {
  IconCalendar,
  IconCheck,
  IconHome,
  IconLanguage,
  IconPill,
  IconScan,
  IconUsers,
} from "@tabler/icons-react";
import { useEffect, useState } from "react";
import { NavLink, useLocation } from "react-router";

import {
  checkSession,
  resolveSyncConflict,
  retrySync,
  signOut,
  useAccount,
} from "@/lib/klaro/account";
import { locale } from "@/lib/klaro/i18n";
import {
  at,
  canAlert,
  dayKey,
  doseKey,
  markTaken,
  showReminder,
  todaysDoses,
  update,
  upcomingAppointments,
  useKlaro,
  waitMs,
} from "@/lib/klaro/store";
import { cn } from "@/lib/utils";

import { AccountForm } from "./AccountForm";
import { PillPhoto } from "./PillPhoto";
import { Big, Modal, Title, useT } from "./ui";

const HOUR = 3_600_000;

function nextPopup(s) {
  const now = Date.now();
  const wait = waitMs(s);
  for (const d of todaysDoses(s)) {
    if (d.taken) continue;
    const key = doseKey(d.medicine.id, d.date, d.time);
    const due = at(d.date, d.time);
    const dose = { medicineId: d.medicine.id, date: d.date, time: d.time };
    const snoozed = s.reminded[key];
    // 0 means already shown and waiting for an answer.
    const ready = snoozed === undefined || (snoozed > 0 && snoozed <= now);
    const f = s.followUps[key];
    if (!f) {
      if (ready && now >= due && now <= due + HOUR)
        return [key, { type: "dose", ...dose }];
      continue;
    }
    if (!f.again) {
      if (now >= f.shownAt + wait)
        return [key, { type: "dose", ...dose, again: true }];
      if (ready) return [key, { type: "dose", ...dose }];
      continue;
    }
    if (!f.alertedAt && now >= f.again + wait && canAlert(s))
      return [key, { type: "family", ...dose }];
    if (ready) return [key, { type: "dose", ...dose, again: true }];
  }
  for (const a of upcomingAppointments(s)) {
    const left = at(a.date, a.time) - now;
    if (left > 24 * HOUR) continue;
    const when = left <= HOUR / 2 ? "soon" : "day";
    const key = `${a.id}|${when}`;
    if (!(key in s.reminded))
      return [key, { type: "appointment", id: a.id, when }];
  }
  return null;
}

function useReminders(state) {
  useEffect(() => {
    if (!state?.profile) return;
    const check = () => {
      if (state.popup) return;
      const next = nextPopup(state);
      if (next) showReminder(next[0], next[1]);
    };
    check();
    const timer = setInterval(check, 5_000);
    return () => clearInterval(timer);
  }, [state]);
}

export function Confirmation({ text }) {
  return (
    <div role="status" className="space-y-4 text-center">
      <span className="mx-auto flex size-24 items-center justify-center rounded-full bg-primary text-primary-foreground">
        <IconCheck size={60} stroke={3} aria-hidden />
      </span>
      <p className="font-display text-3xl text-primary">{text}</p>
    </div>
  );
}

export function FamilyNotice({ contact }) {
  const { t } = useT();
  return (
    <a
      href={`sms:${String(contact ?? "").replace(/[^\d+]/g, "")}`}
      className="flex min-h-14 items-center justify-center rounded-2xl bg-primary px-4 text-xl font-bold text-primary-foreground"
    >
      {t("textFamily")}
    </a>
  );
}

function Reminder({ state }) {
  const { t, time, day } = useT();
  const [done, setDone] = useState(false);
  const popup = state.popup;

  if (done)
    return (
      <Modal key="done">
        <Confirmation text={t("medTaken")} />
        <Big onClick={() => setDone(false)}>{t("ok")}</Big>
      </Modal>
    );
  if (!popup) return null;
  const close = () => update(() => ({ popup: null }));

  if (popup.type === "dose") {
    const m = state.medicines.find((x) => x.id === popup.medicineId);
    if (!m) return null;
    return (
      <Modal key="dose">
        <IconPill size={64} className="mx-auto text-primary" aria-hidden />
        <Title>{t(popup.again ? "againTitle" : "timeForMed")}</Title>
        <PillPhoto photo={m.pillPhoto} />
        <p className="text-2xl font-bold">{m.name}</p>
        <p className="rounded-2xl bg-sun p-4 text-2xl font-bold text-sun-foreground">
          {m.dosage} · {time(popup.time)}
        </p>
        <Big
          onClick={() => {
            markTaken(m.id, popup.date, popup.time);
            setDone(true);
          }}
        >
          <IconCheck aria-hidden /> {t("iTookIt")}
        </Big>
        <Big
          variant="secondary"
          onClick={() =>
            update((s) => ({
              popup: null,
              reminded: {
                ...s.reminded,
                [doseKey(m.id, popup.date, popup.time)]:
                  Date.now() + waitMs(s, HOUR / 6),
              },
            }))
          }
        >
          {t("later")}
        </Big>
      </Modal>
    );
  }

  if (popup.type === "family") {
    const m = state.medicines.find((x) => x.id === popup.medicineId);
    if (!m) return null;
    return (
      <Modal key="family">
        <IconUsers size={64} className="mx-auto text-primary" aria-hidden />
        <Title>{t("textFamily")}</Title>
        <p className="text-xl">{t("alertBody")}</p>
        <p className="text-xl font-bold">
          {m.name} · {time(popup.time)}
        </p>
        <p className="text-lg">
          {t("alertTo")} {state.profile?.familyContact}
        </p>
        <a
          href={`sms:${String(state.profile?.familyContact ?? "").replace(/[^\d+]/g, "")}`}
          className="flex min-h-14 items-center justify-center rounded-2xl bg-primary px-4 text-xl font-bold text-primary-foreground"
        >
          {t("textFamily")}
        </a>
        <Big onClick={close}>{t("ok")}</Big>
      </Modal>
    );
  }

  const a = state.appointments.find((x) => x.id === popup.id);
  if (!a) return null;
  return (
    <Modal key="appointment">
      <IconCalendar size={64} className="mx-auto text-primary" aria-hidden />
      <Title>{t(popup.when === "soon" ? "apptSoon" : "apptTomorrow")}</Title>
      <p className="text-2xl font-bold">{a.doctor}</p>
      <p className="text-xl">
        {a.location}
        <br />
        {day(a.date)} · {time(a.time)}
      </p>
      {state.profile?.familyContact && (
        <FamilyNotice contact={state.profile.familyContact} />
      )}
      <Big onClick={close}>{t("ok")}</Big>
    </Modal>
  );
}

function LanguageButton() {
  const { t, lang } = useT();
  return (
    <button
      type="button"
      onClick={() => update(() => ({ lang: lang === "en" ? "fil" : "en" }))}
      className="group flex min-h-12 min-w-12 items-center justify-center rounded-full border-2 bg-card px-3 text-lg font-bold"
      aria-label={t("otherLang")}
    >
      <IconLanguage aria-hidden />
      <span className="max-w-0 overflow-hidden whitespace-nowrap transition-all group-hover:ml-2 group-hover:max-w-32 group-focus:ml-2 group-focus:max-w-32">
        {t("otherLang")}
      </span>
    </button>
  );
}

function SignOutButton() {
  const { t } = useT();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await signOut();
        setBusy(false);
      }}
      className="flex min-h-12 items-center rounded-full border-2 bg-card px-4 text-lg font-bold"
    >
      {busy ? t("saving") : t("signOut")}
    </button>
  );
}

const tabs = [
  { to: "/", word: "home", icon: IconHome },
  { to: "/appointments", word: "appointments", icon: IconCalendar },
  { to: "/scan", word: "scan", icon: IconScan },
  { to: "/medicines", word: "medicines", icon: IconPill },
];

export function Shell({ children }) {
  const state = useKlaro();
  const { t, lang } = useT();
  const { pathname } = useLocation();
  const account = useAccount();
  const signedIn = account.status === "signedIn" && !!state?.profile;
  const demo = account.status === "signedOut" && pathname !== "/account";
  const showApp = signedIn || demo;
  useEffect(() => {
    void checkSession();
  }, []);
  useReminders(state);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  useEffect(() => {
    document.getElementById("klaro-main")?.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="flex h-dvh w-full justify-center bg-muted">
      <div className="flex h-full w-full max-w-md flex-col bg-background text-lg">
        {!state ? (
          <p className="m-auto font-display text-4xl text-primary">
            Klaro, Dok!
          </p>
        ) : (
          <>
            <header className="klaro-header flex flex-wrap items-center justify-between gap-3 px-5 py-3">
              {!showApp ? (
                <div>
                  <p className="font-display text-4xl text-primary">
                    Klaro, Dok!
                  </p>
                  <p className="font-bold text-primary">{t("tagline")}</p>
                </div>
              ) : (
                <div className="flex items-center gap-3">
                  <img
                    src={appPath("/icon-192.png")}
                    alt="Klaro, Dok!"
                    className="size-12 rounded-2xl border border-border/60 shadow-xs"
                  />
                  <div className="leading-tight">
                    <p className="font-display text-2xl text-primary">
                      Klaro, Dok!
                    </p>
                    <p className="text-xs font-bold tracking-wide text-muted-foreground uppercase">
                      {t("tagline")}
                    </p>
                  </div>
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <LanguageButton />
                {signedIn && <SignOutButton />}
              </div>
            </header>
            {showApp && pathname === "/" && (
              <div className="klaro-hero mx-4 mt-3 mb-1 rounded-3xl p-5">
                <span className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold tracking-wider text-white uppercase">
                  <span className="size-2 rounded-full bg-emerald-300" />
                  {lang === "fil" ? "Rekord ng Pasyente" : "Patient Care Chart"}
                </span>
                <h1 className="font-display text-3xl text-primary">
                  {t(
                    new Date().getHours() < 12
                      ? "morning"
                      : new Date().getHours() < 18
                        ? "afternoon"
                        : "evening",
                  )}
                  , {state.profile?.name}!
                </h1>
                <p className="mt-1 text-lg text-white/90">
                  {new Date().toLocaleDateString(locale(lang), {
                    dateStyle: "full",
                  })}
                </p>
              </div>
            )}
            <main
              id="klaro-main"
              key={dayKey()}
              className="flex-1 space-y-5 overflow-y-auto px-5 pb-8"
            >
              {showApp ? (
                <>
                  {signedIn && account.conflict ? (
                    <section
                      role="alert"
                      className="space-y-3 rounded-2xl bg-sun p-4 text-sun-foreground"
                    >
                      <p className="font-bold">{t("syncConflict")}</p>
                      <Big onClick={() => resolveSyncConflict("cloud")}>
                        {t("useCloudCopy")}
                      </Big>
                      <Big
                        variant="secondary"
                        onClick={() => resolveSyncConflict("phone")}
                      >
                        {t("keepPhoneCopy")}
                      </Big>
                    </section>
                  ) : (
                    signedIn &&
                    (account.syncFailed || account.realtimeFailed) && (
                      <div
                        role="alert"
                        className="space-y-3 rounded-2xl bg-sun p-4 text-lg font-bold text-sun-foreground"
                      >
                        {t(
                          account.syncFailed ? "syncFailed" : "realtimeFailed",
                        )}
                        <Big variant="secondary" onClick={retrySync}>
                          {t("retrySync")}
                        </Big>
                      </div>
                    )
                  )}
                  {children}
                </>
              ) : pathname === "/account" ? (
                children
              ) : account.status === "unavailable" ? (
                <>
                  <p
                    role="alert"
                    className="text-lg font-bold text-destructive"
                  >
                    {t("unreachable")}
                  </p>
                  <Big onClick={checkSession}>{t("tryAgain")}</Big>
                </>
              ) : account.status === "signedOut" ||
                account.status === "signedIn" ||
                account.status === "profileRequired" ||
                account.status === "verificationRequired" ? (
                <AccountForm
                  profileOnly={account.status === "profileRequired"}
                />
              ) : null}
            </main>
            {showApp && (
              <nav className="klaro-nav grid grid-cols-4 gap-1 border-t-2 bg-card p-1">
                {tabs.map(({ to, word, icon: Icon }) => (
                  <NavLink
                    key={to}
                    to={to}
                    end
                    className={({ isActive }) =>
                      cn(
                        "flex min-h-18 flex-col items-center justify-center rounded-xl text-base font-bold",
                        isActive && "bg-primary text-primary-foreground",
                      )
                    }
                  >
                    <Icon size={30} aria-hidden />
                    {t(word)}
                  </NavLink>
                ))}
              </nav>
            )}
            {showApp && <Reminder state={state} />}
          </>
        )}
      </div>
    </div>
  );
}
