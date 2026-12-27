import { useState } from "react";

import { update } from "@/lib/klaro/store";
import { cn } from "@/lib/utils";

import { Big, Card, inputClass, useT } from "./ui";

export function EmergencyCard({ profile }) {
  const { t } = useT();
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState(false);

  const shown = (value) => value?.trim() || t("ecNotEntered");

  const submit = (e) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const saved = update((s) => ({
      profile: s.profile && {
        ...s.profile,
        allergies: String(data.get("allergies")).trim(),
        conditions: String(data.get("conditions")).trim(),
      },
    }));
    setError(!saved);
    if (saved) setEditing(false);
  };

  return (
    <Card className="border-2 border-foreground">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-2xl font-bold">{t("ecTitle")}</h2>
        {!editing && (
          <Big
            variant="secondary"
            className="w-auto"
            onClick={() => setEditing(true)}
          >
            {t("ecEdit")}
          </Big>
        )}
      </div>

      {editing ? (
        <form onSubmit={submit} className="space-y-4">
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
          <p className="text-lg">{t("ecHelp")}</p>
          <dl className="space-y-4">
            <div>
              <dt className="text-xl font-bold">{t("ecName")}</dt>
              <dd className="text-2xl">{profile.name}</dd>
            </div>
            <div>
              <dt className="text-xl font-bold">{t("ecFamily")}</dt>
              <dd className="text-2xl">
                {profile.familyName ? `${profile.familyName} · ` : ""}
                {shown(profile.familyContact)}
              </dd>
              <dd className="text-lg">{t("ecFamilyHint")}</dd>
            </div>
            <div>
              <dt className="text-xl font-bold">{t("ecAllergies")}</dt>
              <dd className="whitespace-pre-line text-2xl">
                {shown(profile.allergies)}
              </dd>
            </div>
            <div>
              <dt className="text-xl font-bold">{t("ecConditions")}</dt>
              <dd className="whitespace-pre-line text-2xl">
                {shown(profile.conditions)}
              </dd>
            </div>
          </dl>
        </div>
      )}
    </Card>
  );
}
