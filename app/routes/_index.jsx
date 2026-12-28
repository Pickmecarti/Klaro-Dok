import { IconMapPin } from "@tabler/icons-react";
import { useState } from "react";
import { Link } from "react-router";

import { DoseList } from "@/components/klaro/DoseList";
import { EmergencyCard } from "@/components/klaro/EmergencyCard";
import { FamilySettings } from "@/components/klaro/FamilySettings";
import { Big, Card, Modal, buttonClass, useT } from "@/components/klaro/ui";
import { APP_TITLE } from "@/lib/app-config";
import { signOut } from "@/lib/klaro/account";
import {
  dayKey,
  doseKey,
  isDemoMode,
  resetDemoState,
  showReminder,
  update,
  upcomingAppointments,
  useKlaro,
} from "@/lib/klaro/store";

export function meta() {
  return [
    { title: APP_TITLE },
    { name: "description", content: "Leave the clinic ready." },
  ];
}

export default function HomeRoute() {
  const state = useKlaro();
  const { t, lang, day, time } = useT();
  const [erasing, setErasing] = useState(false);
  const [resetFailed, setResetFailed] = useState(false);
  if (!state?.profile) return null;

  const hour = new Date().getHours();
  const greeting = t(
    hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening",
  );
  const upcoming = upcomingAppointments(state);
  const next = upcoming[0];
  const tel = state.profile.familyContact?.replace(/[^\d+]/g, "");

  const demoDose = () => {
    const date = dayKey();
    const dose = state.medicines
      .flatMap((m) => m.times.map((at) => ({ id: m.id, at })))
      .find((d) => !state.taken[doseKey(d.id, date, d.at)]);
    if (dose)
      showReminder(doseKey(dose.id, date, dose.at), {
        type: "dose",
        medicineId: dose.id,
        date,
        time: dose.at,
      });
  };

  return (
    <>
      {isDemoMode() && (
        <Card className="border-sun bg-sun text-sun-foreground">
          <p className="font-bold">{t("demoBanner")}</p>
        </Card>
      )}
      {state.draft ? (
        <Card className="border-sun bg-sun text-sun-foreground">
          <p className="text-2xl font-bold">
            {t(state.draft.stage === "review" ? "review" : "waiting")}
          </p>
          <p>{t("waitingHelp")}</p>
          <Link to="/scan" className={buttonClass()}>
            {t("ok")}
          </Link>
        </Card>
      ) : null}

      <Card className="border-primary bg-primary text-primary-foreground">
        <h2 className="text-xl font-bold">{t("nextAppt")}</h2>
        {next ? (
          upcoming.slice(0, 2).map((a) => (
            <div key={a.id} className="rounded-2xl bg-card p-3 text-foreground">
              <p className="text-xl font-bold">
                {day(a.date)} · {time(a.time)}
              </p>
              <p>{a.doctor}</p>
              <p className="flex items-center gap-2">
                <IconMapPin aria-hidden /> {a.location}
              </p>
            </div>
          ))
        ) : (
          <p>{t("noAppt")}</p>
        )}
      </Card>

      <DoseList state={state} />

      <EmergencyCard profile={state.profile} />
      {tel && (
        <a href={`tel:${tel}`} className={buttonClass("secondary")}>
          {t("callFamily")}
        </a>
      )}

      <FamilySettings profile={state.profile} />

      <details className="rounded-2xl border border-dashed p-4">
        <summary className="cursor-pointer font-bold">{t("demo")}</summary>
        <div className="mt-3 space-y-3">
          <Big
            variant="secondary"
            disabled={!state.medicines.length}
            onClick={demoDose}
          >
            {t("demoDose")}
          </Big>
          <Big
            variant="secondary"
            disabled={!next}
            onClick={() =>
              next &&
              update(() => ({
                popup: { type: "appointment", id: next.id, when: "soon" },
              }))
            }
          >
            {t("demoAppt")}
          </Big>
          <Big
            variant="secondary"
            onClick={() => update((s) => ({ fastDemo: !s.fastDemo }))}
          >
            {state.fastDemo ? t("fastOn") : t("fastOff")}
          </Big>
          <p className="text-base">{t("fastHelp")}</p>
          <Big
            variant="quiet"
            onClick={() => {
              setResetFailed(false);
              setErasing(true);
            }}
          >
            {t("demoReset")}
          </Big>
        </div>
      </details>

      {erasing && (
        <Modal>
          <p className="text-2xl font-bold">{t("demoResetAsk")}</p>
          {resetFailed && (
            <p role="alert" className="font-bold text-destructive">
              {t("saveFail")}
            </p>
          )}
          <Big onClick={() => setErasing(false)}>{t("cancel")}</Big>
          <Big
            variant="secondary"
            onClick={async () => {
              const saved = isDemoMode() ? resetDemoState() : await signOut();
              if (!saved) setResetFailed(true);
              else setErasing(false);
            }}
          >
            {t("erase")}
          </Big>
        </Modal>
      )}
    </>
  );
}
