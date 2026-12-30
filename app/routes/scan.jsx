import { useActionMutation } from "@agent-native/core/client/hooks";
import { IconCamera, IconPhoto, IconPlus } from "@tabler/icons-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router";

import { Confirmation } from "@/components/klaro/Shell";
import {
  Big,
  Card,
  Field,
  Modal,
  Title,
  buttonClass,
  inputClass,
  useT,
} from "@/components/klaro/ui";
import {
  confirmByDoctor,
  isDraftComplete,
  isDemoMode,
  newId,
  update,
  useKlaro,
} from "@/lib/klaro/store";
import { supabase } from "@/lib/supabase.client";
import { cn } from "@/lib/utils";

export function meta() {
  return [{ title: "Klaro, Dok! · Scan" }];
}

const MAX_IMAGE_BASE64_CHARS = 2_900_000;

function photoError(code) {
  return new Error(code);
}

async function openPhoto(file) {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file);
      return { image: bitmap, dispose: () => bitmap.close() };
    } catch {
      // Fall back to the browser's image element decoder for mobile formats.
    }
  }

  const url = URL.createObjectURL(file);
  const image = new Image();
  try {
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(photoError("photo_decode_failed"));
      image.src = url;
    });
    return { image, dispose: () => URL.revokeObjectURL(url) };
  } catch {
    URL.revokeObjectURL(url);
    throw photoError("photo_decode_failed");
  }
}

function renderJpeg(image, maxDimension, quality) {
  const scale = Math.min(1, maxDimension / Math.max(image.width, image.height));
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { alpha: false });
  if (!context) throw photoError("photo_prepare_failed");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, width, height);
  context.drawImage(image, 0, 0, width, height);
  const photo = canvas.toDataURL("image/jpeg", quality);
  if (!photo.startsWith("data:image/jpeg;base64,")) {
    throw photoError("photo_prepare_failed");
  }
  return photo;
}

async function shrink(file) {
  const decoded = await openPhoto(file);
  try {
    const { image } = decoded;
    if (!image.width || !image.height) {
      throw photoError("photo_decode_failed");
    }

    let maxDimension = Math.min(2200, Math.max(image.width, image.height));
    const minDimension = Math.min(900, maxDimension);
    while (true) {
      for (const quality of [0.92, 0.86, 0.8, 0.74]) {
        const photo = renderJpeg(image, maxDimension, quality);
        if (photo.length <= MAX_IMAGE_BASE64_CHARS) return photo;
      }
      if (maxDimension === minDimension) {
        throw photoError("photo_too_large");
      }
      maxDimension = Math.max(minDimension, Math.floor(maxDimension * 0.8));
    }
  } finally {
    decoded.dispose();
  }
}

const blank = () => ({
  id: newId(),
  name: "",
  details: "",
  quantity: "",
  dosage: "",
  times: [""],
  unclear: [],
});

const sample = () => ({
  stage: "review",
  sample: true,
  patientName: "Nena Santos",
  date: new Date().toLocaleDateString("en-PH", { dateStyle: "long" }),
  unclear: [],
  medicines: [
    {
      ...blank(),
      name: "Amlodipine 5 mg",
      details: "Tablet, for blood pressure",
      quantity: "30 tablets",
      dosage: "1 tablet",
      times: ["08:00"],
    },
    {
      ...blank(),
      name: "Metformin 500 mg",
      details: "Tablet, after meals",
      dosage: "1 tablet",
      times: ["08:00", "20:00"],
      unclear: ["quantity", "times"],
    },
  ],
});

const setDraft = (change) =>
  update((s) => ({ draft: s.draft && { ...s.draft, ...change } }));

const toTop = () => document.getElementById("klaro-main")?.scrollTo(0, 0);

const flagged = "rounded-2xl bg-sun p-3 text-sun-foreground";
const fileButton = "focus-within:outline-4 focus-within:outline-ring";

export default function ScanRoute() {
  const state = useKlaro();
  const { t } = useT();
  const navigate = useNavigate();
  const read = useActionMutation("read-prescription");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(null);
  const [previewPhoto, setPreviewPhoto] = useState(null);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (!state?.draft?.photo) return;
    const { photo: _photo, ...draftWithoutPhoto } = state.draft;
    update(() => ({ draft: draftWithoutPhoto }));
  }, [state?.draft]);
  if (!state?.profile) return null;
  const draft = state.draft;

  const onPhoto = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setProblem(null);
    setBusy(true);
    try {
      let photo;
      try {
        photo = await shrink(file);
      } catch (error) {
        setProblem(
          error?.message === "photo_too_large"
            ? "photoTooLarge"
            : error?.message === "photo_prepare_failed"
              ? "photoPrepareFail"
              : "photoFormatFail",
        );
        return;
      }

      let result;
      try {
        const { data } = await supabase.auth.getSession();
        result = await read.mutateAsync({
          accessToken: data.session?.access_token ?? "",
          demo: isDemoMode(),
          image: photo.slice("data:image/jpeg;base64,".length),
        });
      } catch (error) {
        setProblem(
          error?.errorCode === "prescription_unreadable"
            ? "readFail"
            : error?.errorCode === "demo_scan_rate_limited"
              ? "demoScanLimit"
              : error?.errorCode === "demo_scan_unavailable"
                ? "demoScanUnavailable"
                : "readerUnavailable",
        );
        return;
      }
      if (!result.isPrescription || !result.medicines.length) {
        setProblem("notRx");
        return;
      }
      const medicines = result.medicines.map((m) => ({
        ...m,
        id: newId(),
        unclear: [
          ...new Set([
            ...m.unclear,
            ...["name", "dosage"].filter((k) => !m[k].trim()),
            ...(m.times.length ? [] : ["times"]),
          ]),
        ],
        times: m.times.length ? m.times : [""],
      }));
      const kept = update(() => ({
        draft: {
          stage: "review",
          sample: false,
          patientName: result.patientName,
          date: result.date,
          unclear: result.unclear,
          medicines,
        },
      }));
      if (!kept) setProblem("saveFail");
      else setPreviewPhoto(photo);
    } finally {
      setBusy(false);
    }
  };

  if (saved)
    return (
      <div className="space-y-5 pt-8">
        <Confirmation text={t("saved")} />
        <p className="text-center">{t("savedHelp")}</p>
        <Big onClick={() => navigate("/medicines")}>{t("seeMeds")}</Big>
      </div>
    );

  if (busy)
    return (
      <div role="status" className="space-y-6 pt-16 text-center">
        <span className="mx-auto block size-20 animate-spin rounded-full border-8 border-secondary border-t-primary" />
        <p className="text-2xl font-bold">{t("reading")}</p>
      </div>
    );

  if (!draft)
    return (
      <>
        <Title>{t("scanRx")}</Title>
        <p className="text-xl">{t("scanHelp")}</p>
        {problem && (
          <p role="alert" className={cn(flagged, "text-xl font-bold")}>
            {t(problem)}
          </p>
        )}
        <label className={cn(buttonClass(), fileButton, "min-h-32 flex-col")}>
          <IconCamera size={48} aria-hidden /> {t("takePhoto")}
          <input
            type="file"
            accept="image/*"
            capture="environment"
            onChange={onPhoto}
            className="sr-only"
          />
        </label>
        <label className={cn(buttonClass("secondary"), fileButton)}>
          <IconPhoto aria-hidden /> {t("uploadPhoto")}
          <input
            type="file"
            accept="image/*"
            onChange={onPhoto}
            className="sr-only"
          />
        </label>
        <p className="rounded-2xl bg-secondary p-4 text-lg">{t("aiNotice")}</p>
        <Big
          variant="quiet"
          onClick={() => {
            setPreviewPhoto(null);
            const base = sample();
            const empty = { name: "", details: "", quantity: "", dosage: "" };
            update(() => ({
              draft: {
                ...base,
                sample: false,
                patientName: state.profile?.name ?? "",
                date: "",
                unclear: [],
                medicines: [
                  { ...base.medicines[0], ...empty, times: [""], unclear: [] },
                ],
              },
            }));
          }}
        >
          {t("typeIt")}
        </Big>
      </>
    );

  if (draft.stage === "review")
    return (
      <Review
        draft={draft}
        photo={previewPhoto}
        onDiscard={() => setPreviewPhoto(null)}
      />
    );

  if (draft.stage === "waiting")
    return (
      <>
        <Title>{t("waiting")}</Title>
        <p className={cn(flagged, "text-xl font-bold")}>{t("waitingHelp")}</p>
        <Big onClick={() => setDraft({ stage: "doctor" })}>
          {t("doctorHere")}
        </Big>
        <Big variant="secondary" onClick={() => setDraft({ stage: "review" })}>
          {t("edit")}
        </Big>
      </>
    );

  return (
    <Doctor
      draft={draft}
      photo={previewPhoto}
      onSaved={() => {
        setPreviewPhoto(null);
        setSaved(true);
        toTop();
      }}
    />
  );
}

function Photo({ draft, photo }) {
  const { t } = useT();
  return photo ? (
    <img
      src={photo}
      alt={t("viewPhoto")}
      className="w-full rounded-2xl border"
    />
  ) : (
    <p className="rounded-2xl border-2 border-dashed p-4 text-center font-bold">
      {t(draft.sample ? "samplePaper" : "photoNotSaved")}
    </p>
  );
}

function Flag({ show, canAccept, onAccept }) {
  const { t } = useT();
  if (!show) return null;
  return (
    <div className="space-y-2">
      <p className="font-bold">⚠ {t("unclear")}</p>
      {canAccept && (
        <Big variant="secondary" onClick={onAccept}>
          {t("checked")}
        </Big>
      )}
    </div>
  );
}

function Review({ draft, photo, onDiscard }) {
  const { t, lang } = useT();
  const [discarding, setDiscarding] = useState(false);

  // Typing does not clear a flag: the highlight stays until the patient says so.
  const change = (id, values) =>
    setDraft({
      medicines: draft.medicines.map((m) =>
        m.id === id ? { ...m, ...values } : m,
      ),
    });
  const accept = (m, field) =>
    change(m.id, { unclear: m.unclear.filter((f) => f !== field) });

  return (
    <>
      <Title>{t("review")}</Title>
      <p className="text-xl">{t("reviewHelp")}</p>
      <Photo draft={draft} photo={photo} />

      {["patientName", "date"].map((key) => (
        <div
          key={key}
          className={cn("space-y-2", draft.unclear.includes(key) && flagged)}
        >
          <Field
            label={t(key === "date" ? "rxDate" : "patientName")}
            value={draft[key]}
            onChange={(e) => setDraft({ [key]: e.target.value })}
          />
          <Flag
            show={draft.unclear.includes(key)}
            canAccept={key === "date" || draft[key].trim() !== ""}
            onAccept={() =>
              setDraft({ unclear: draft.unclear.filter((f) => f !== key) })
            }
          />
        </div>
      ))}

      {draft.medicines.map((m) => (
        <Card key={m.id}>
          <h2 className="border-b-2 pb-2 text-2xl font-bold">
            {lang === "fil" ? "Gamot" : "Medicine"}
          </h2>
          <div className="grid grid-cols-2 items-end gap-3">
            {[
              ["name", t("medName"), true],
              ["strength", lang === "fil" ? "Lakas (mg)" : "Strength (mg)"],
              ["form", lang === "fil" ? "Uri (tableta, syrup)" : "Form"],
              ["frequency", lang === "fil" ? "Gaano kadalas" : "Frequency"],
              ["dosage", t("dosage")],
              ["days", lang === "fil" ? "Ilang araw" : "For how many days"],
              ["quantity", t("quantity")],
              ["details", t("details"), true],
              [
                "instructions",
                lang === "fil" ? "Espesyal na bilin" : "Special instructions",
                true,
              ],
            ].map(([key, label, wide]) => (
              <div
                key={key}
                className={cn(
                  "min-w-0 space-y-2",
                  wide && "col-span-2",
                  m.unclear.includes(key) && flagged,
                )}
              >
                <Field
                  label={label}
                  value={m[key] ?? ""}
                  onChange={(e) => change(m.id, { [key]: e.target.value })}
                />
                <Flag
                  show={m.unclear.includes(key)}
                  canAccept={
                    key === "details" || key === "quantity" || !!m[key]?.trim()
                  }
                  onAccept={() => accept(m, key)}
                />
              </div>
            ))}
          </div>
          <fieldset
            className={cn("space-y-2", m.unclear.includes("times") && flagged)}
          >
            <legend className="font-bold">{t("times")}</legend>
            {m.times.map((value, i) => (
              <div key={i} className="flex gap-2">
                <input
                  type="time"
                  aria-label={`${t("times")} ${i + 1}`}
                  className={inputClass}
                  value={value}
                  onChange={(e) =>
                    change(m.id, {
                      times: m.times.map((x, j) =>
                        j === i ? e.target.value : x,
                      ),
                    })
                  }
                />
                {m.times.length > 1 && (
                  <button
                    type="button"
                    className="px-2 font-bold underline"
                    onClick={() =>
                      change(m.id, {
                        times: m.times.filter((_, j) => j !== i),
                      })
                    }
                  >
                    {t("remove")}
                  </button>
                )}
              </div>
            ))}
            <Big
              variant="quiet"
              onClick={() => change(m.id, { times: [...m.times, ""] })}
            >
              <IconPlus aria-hidden /> {t("addTime")}
            </Big>
            <Flag
              show={m.unclear.includes("times")}
              canAccept={m.times.every(Boolean)}
              onAccept={() => accept(m, "times")}
            />
          </fieldset>
          <Big
            variant="quiet"
            onClick={() =>
              setDraft({
                medicines: draft.medicines.filter((x) => x.id !== m.id),
              })
            }
          >
            {t("remove")}
          </Big>
        </Card>
      ))}

      <Big
        variant="secondary"
        onClick={() => setDraft({ medicines: [...draft.medicines, blank()] })}
      >
        <IconPlus aria-hidden /> {t("addMed")}
      </Big>
      {!isDraftComplete(draft) && (
        <p
          role="alert"
          className="rounded-2xl bg-destructive p-4 text-xl font-bold text-white"
        >
          {t("finishFirst")}
        </p>
      )}
      <Big
        disabled={!isDraftComplete(draft)}
        className="disabled:opacity-40"
        onClick={() => {
          setDraft({ stage: "doctor" });
          toTop();
        }}
      >
        {t("showDoctor")}
      </Big>
      <Big variant="quiet" onClick={() => setDiscarding(true)}>
        {t("discard")}
      </Big>
      {discarding && (
        <Modal>
          <p className="text-2xl font-bold">{t("removeAsk")}</p>
          <Big onClick={() => setDiscarding(false)}>{t("cancel")}</Big>
          <Big
            variant="secondary"
            onClick={() => {
              onDiscard();
              update(() => ({ draft: null }));
            }}
          >
            {t("yesRemove")}
          </Big>
        </Modal>
      )}
    </>
  );
}

function Doctor({ draft, photo, onSaved }) {
  const { t, time } = useT();
  const [failed, setFailed] = useState(false);
  return (
    <>
      <p className={cn(flagged, "text-2xl font-bold")}>{t("handOver")}</p>
      <Title>{t("doctorAsk")}</Title>
      <p>
        <b>{t("patientName")}:</b> {draft.patientName}
        <br />
        <b>{t("rxDate")}:</b> {draft.date || "—"}
      </p>
      {draft.medicines.map((m) => (
        <Card key={m.id}>
          <p className="text-2xl font-bold text-primary">{m.name}</p>
          <p>{m.details}</p>
          <p>
            <b>{t("dosage")}:</b> {m.dosage}
          </p>
          <p>
            <b>{t("quantity")}:</b> {m.quantity || "—"}
          </p>
          <p>
            <b>{t("times")}:</b> {m.times.map(time).join(", ")}
          </p>
        </Card>
      ))}
      <Photo draft={draft} photo={photo} />
      {failed && (
        <p role="alert" className="font-bold text-destructive">
          {t("saveFail")}
        </p>
      )}
      <Big onClick={() => (confirmByDoctor() ? onSaved() : setFailed(true))}>
        {t("confirm")}
      </Big>
      <Big variant="secondary" onClick={() => setDraft({ stage: "review" })}>
        {t("needsChanges")}
      </Big>
      <Big variant="quiet" onClick={() => setDraft({ stage: "waiting" })}>
        {t("noDoctor")}
      </Big>
    </>
  );
}
