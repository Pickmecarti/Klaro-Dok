import { IconCamera, IconPhoto, IconTrash } from "@tabler/icons-react";
import { useEffect, useState } from "react";

import { removePillPhoto, savePillPhoto } from "@/lib/klaro/account";
import { isDemoMode } from "@/lib/klaro/store";
import { supabase } from "@/lib/supabase.client";
import { cn } from "@/lib/utils";

import { Big, Modal, buttonClass, useT } from "./ui";

async function shrink(file) {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, 600 / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return canvas.toDataURL("image/jpeg", 0.7);
}

const fileButton = "focus-within:outline-4 focus-within:outline-ring";

export function PillPhoto({ photo }) {
  const { t } = useT();
  const [source, setSource] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let objectUrl;
    setSource(null);
    setFailed(false);
    if (!photo) return undefined;
    if (photo.startsWith("data:")) {
      setSource(photo);
      return undefined;
    }

    supabase.storage
      .from("klaro-pill-photos")
      .download(photo)
      .then(({ data, error }) => {
        if (error) throw error;
        objectUrl = URL.createObjectURL(data);
        if (active) setSource(objectUrl);
        else URL.revokeObjectURL(objectUrl);
      })
      .catch(() => {
        if (active) setFailed(true);
      });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [photo]);

  return photo ? (
    source ? (
      <img
        src={source}
        alt={t("pillPhoto")}
        className="h-72 w-full rounded-2xl border bg-card object-contain"
      />
    ) : (
      <p
        role={failed ? "alert" : "status"}
        className="flex h-72 w-full items-center justify-center rounded-2xl border p-4 text-center font-bold"
      >
        {t(failed ? "photoReadFail" : "photoLoading")}
      </p>
    )
  ) : (
    <p className="flex h-72 w-full items-center justify-center rounded-2xl border-2 border-dashed p-4 text-center font-bold">
      {t("noPillPhoto")}
    </p>
  );
}

export function PillPhotoEditor({ medicine }) {
  const { t } = useT();
  const demo = isDemoMode();
  const [pending, setPending] = useState(null);
  const [problem, setProblem] = useState(null);
  const [removing, setRemoving] = useState(false);
  const [busy, setBusy] = useState(false);

  const choose = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setProblem(null);
    try {
      setPending(await shrink(file));
    } catch {
      setProblem("photoReadFail");
    }
  };

  const store = async (photo) => {
    if (busy) return;
    setBusy(true);
    try {
      if (photo) await savePillPhoto(medicine.id, photo);
      else if (!(await removePillPhoto(medicine.id))) {
        setProblem("photoSaveFail");
        return;
      }
      setPending(null);
      setRemoving(false);
      setProblem(null);
    } catch {
      setProblem("photoSaveFail");
    } finally {
      setBusy(false);
    }
  };

  const note = problem && (
    <p
      role="alert"
      className="rounded-2xl bg-sun p-3 font-bold text-sun-foreground"
    >
      {t(problem)}
    </p>
  );

  if (demo) {
    return (
      <div className="space-y-3">
        <PillPhoto photo={medicine.pillPhoto} />
        <p className="text-base">{t("demoPhotoHelp")}</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <PillPhoto photo={medicine.pillPhoto} />
      <p className="text-base">{t("pillPhotoHelp")}</p>
      {!pending && !removing && note}
      <label className={cn(buttonClass("secondary"), fileButton)}>
        <IconCamera aria-hidden /> {t("takePhoto")}
        <input
          type="file"
          accept="image/*"
          capture="environment"
          onChange={choose}
          className="sr-only"
        />
      </label>
      <label className={cn(buttonClass("secondary"), fileButton)}>
        <IconPhoto aria-hidden /> {t("uploadPhoto")}
        <input
          type="file"
          accept="image/*"
          onChange={choose}
          className="sr-only"
        />
      </label>
      {medicine.pillPhoto && (
        <Big variant="quiet" onClick={() => setRemoving(true)}>
          <IconTrash aria-hidden /> {t("removePhoto")}
        </Big>
      )}
      {pending && (
        <Modal>
          <p className="rounded-xl bg-muted p-3 text-center text-lg font-bold">
            {t("checkPhoto")}
          </p>
          <img
            src={pending}
            alt=""
            className="h-72 w-full rounded-2xl border object-contain"
          />
          <p className="text-2xl font-bold text-primary">{medicine.name}</p>
          <p className="text-xl">{medicine.dosage}</p>
          {note}
          <Big disabled={busy} onClick={() => store(pending)}>
            {busy ? t("saving") : t("savePhoto")}
          </Big>
          <Big variant="secondary" onClick={() => setPending(null)}>
            {t("retakePhoto")}
          </Big>
        </Modal>
      )}
      {removing && (
        <Modal>
          <p className="text-2xl font-bold">{t("removePhotoAsk")}</p>
          {note}
          <Big onClick={() => setRemoving(false)}>{t("cancel")}</Big>
          <Big variant="secondary" disabled={busy} onClick={() => store(null)}>
            {t("yesRemove")}
          </Big>
        </Modal>
      )}
    </div>
  );
}
