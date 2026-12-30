import { IconFirstAidKit } from "@tabler/icons-react";
import { useState } from "react";

import { update } from "@/lib/klaro/store";
import { cn } from "@/lib/utils";

import { Big, Card, inputClass, useT } from "./ui";

export function EmergencyCard({ profile }) {
  const { t, lang } = useT();
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState(false);

  const shown = (value) => value?.trim() || t("ecNotEntered");

  const extra = [
    ["birthdate", "Birthdate", "Kaarawan", "date"],
    ["sex", "Sex", "Kasarian"],
    ["bloodType", "Blood type", "Uri ng dugo"],
    ["address", "Address", "Tirahan"],
    ["familyName", "Emergency contact", "Tatawagan"],
    ["relationship", "Relationship", "Kaugnayan"],
  ];

  const submit = (e) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const saved = update((s) => ({
      profile: s.profile && {
        ...s.profile,
        ...Object.fromEntries(
          extra.map(([k]) => [k, String(data.get(k)).trim()]),
        ),
        allergies: String(data.get("allergies")).trim(),
        conditions: String(data.get("conditions")).trim(),
      },
    }));
    setError(!saved);
    if (saved) setEditing(false);
  };

  return (
    <Card className="border-2 border-primary/40">
      <div className="flex items-center justify-between gap-3 border-b border-border pb-3">
        <div className="flex items-center gap-2.5">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
            <IconFirstAidKit size={24} aria-hidden />
          </span>
          <h2 className="text-2xl font-bold text-foreground">{t("ecTitle")}</h2>
        </div>
        {!editing && (
          <Big
            variant="secondary"
            className="w-auto min-h-12 px-4 py-2 text-lg"
            onClick={() => setEditing(true)}
          >
            {t("ecEdit")}
          </Big>
        )}
      </div>

      {editing ? (
        <form onSubmit={submit} className="space-y-4">
          {extra.map(([k, en, fil, type = "text"]) => (
            <label key={k} className="block space-y-1 text-xl font-bold">
              <span>{lang === "fil" ? fil : en}</span>
              <input
                name={k}
                type={type}
                defaultValue={profile[k] ?? ""}
                className={cn(inputClass, "font-normal")}
              />
            </label>
          ))}
          <label className="block space-y-1 text-xl font-bold">
            <span>{t("ecAllergies")}</span>
            <textarea
              name="allergies"
              rows={2}
              defaultValue={profile.allergies ?? ""}
              className={cn(inputClass, "py-3 font-normal")}
            />
          </label>
          <label className="block space-y-1 text-xl font-bold">
            <span>{t("ecConditions")}</span>
            <textarea
              name="conditions"
              rows={2}
              defaultValue={profile.conditions ?? ""}
              className={cn(inputClass, "py-3 font-normal")}
            />
          </label>
          {error && (
            <p role="alert" className="text-lg font-bold text-destructive">
              {t("saveFail")}
            </p>
          )}
          <Big type="submit">{t("save")}</Big>
          <Big
            variant="secondary"
            onClick={() => {
              setError(false);
              setEditing(false);
            }}
          >
            {t("cancel")}
          </Big>
        </form>
      ) : (
        <div className="space-y-4">
          <p className="text-base text-muted-foreground">{t("ecHelp")}</p>
          <dl className="space-y-3">
            <div className="rounded-2xl bg-muted/60 p-3">
              <dt className="text-sm font-bold tracking-wide text-muted-foreground uppercase">
                {t("ecName")}
              </dt>
              <dd className="text-2xl font-bold">{profile.name}</dd>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {extra
                .filter(([k]) => ["birthdate", "sex", "bloodType", "relationship"].includes(k))
                .map(([k, en, fil]) => (
                  <div key={k} className="rounded-2xl border border-border/70 bg-background p-3">
                    <dt className="text-xs font-bold tracking-wide text-muted-foreground uppercase">
                      {lang === "fil" ? fil : en}
                    </dt>
                    <dd className="mt-0.5 text-lg font-bold">{shown(profile[k])}</dd>
                  </div>
                ))}
            </div>
            <div className="rounded-2xl border border-border/70 bg-background p-3">
              <dt className="text-xs font-bold tracking-wide text-muted-foreground uppercase">
                {lang === "fil" ? "Tirahan" : "Address"}
              </dt>
              <dd className="mt-0.5 text-lg">{shown(profile.address)}</dd>
            </div>
            <div className="rounded-2xl border border-border/70 bg-background p-3">
              <dt className="text-xs font-bold tracking-wide text-muted-foreground uppercase">
                {t("ecFamily")}
              </dt>
              <dd className="mt-0.5 text-xl font-bold">
                {profile.familyName ? `${profile.familyName} · ` : ""}
                {shown(profile.familyContact)}
              </dd>
              <dd className="text-sm text-muted-foreground">{t("ecFamilyHint")}</dd>
            </div>
            <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-3">
              <dt className="text-sm font-bold tracking-wide text-destructive uppercase">
                {t("ecAllergies")}
              </dt>
              <dd className="mt-0.5 whitespace-pre-line text-xl font-bold">
                {shown(profile.allergies)}
              </dd>
            </div>
            <div className="rounded-2xl border border-border/70 bg-muted/50 p-3">
              <dt className="text-sm font-bold tracking-wide text-muted-foreground uppercase">
                {t("ecConditions")}
              </dt>
              <dd className="mt-0.5 whitespace-pre-line text-xl font-bold">
                {shown(profile.conditions)}
              </dd>
            </div>
          </dl>
        </div>
      )}
    </Card>
  );
}
