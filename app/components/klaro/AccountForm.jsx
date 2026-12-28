import { useEffect, useState } from "react";

import {
  completeProfile,
  logIn,
  register,
  resendRegistrationCode,
  verifyRegistration,
} from "@/lib/klaro/account";

import { Big, Field, useT } from "./ui";

const ERRORS = {
  phone_invalid: "errPhoneInvalid",
  password_short: "errPasswordShort",
  phone_taken: "errPhoneTaken",
  wrong_login: "errWrongLogin",
  network: "errNetwork",
  rate_limited: "errRateLimited",
  verification_expired: "errVerificationExpired",
  phone_unconfigured: "phoneUnconfigured",
  phone_sms_failed: "phoneSmsFailed",
  sync: "errSync",
};

export function AccountForm({ profileOnly = false }) {
  const { t } = useT();
  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [familyName, setFamilyName] = useState("");
  const [familyNumber, setFamilyNumber] = useState("");
  const [alert, setAlert] = useState(false);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [canPickContact, setCanPickContact] = useState(false);

  useEffect(() => {
    setCanPickContact("contacts" in navigator && "ContactsManager" in window);
  }, []);

  useEffect(() => {
    if (profileOnly && mode === "verification") {
      setMode("register");
    }
  }, [profileOnly, mode]);

  const showVerification = !profileOnly && mode === "verification";

  const hasFamilyNumber = familyNumber.trim() !== "";
  const alertOn = alert && hasFamilyNumber;

  const pickContact = async () => {
    try {
      const [contact] = await navigator.contacts.select(["name", "tel"], {
        multiple: false,
      });
      if (contact?.name?.[0]) setFamilyName(contact.name[0]);
      if (contact?.tel?.[0]) setFamilyNumber(contact.tel[0]);
    } catch {
      // The contact picker was cancelled or is not allowed here; the fields stay as they were.
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      let problem;
      if (mode === "verification") {
        problem = await verifyRegistration(code.trim());
      } else {
        if ((profileOnly || mode === "register") && !name.trim()) {
          setError("nameNeeded");
          return;
        }
        if (!profileOnly && !phone.trim()) {
          setError("errPhoneNeeded");
          return;
        }
        if (!profileOnly && !password) {
          setError("errPasswordNeeded");
          return;
        }
        const profile = {
          name: name.trim(),
          familyName: familyName.trim(),
          familyContact: familyNumber.trim(),
          familyAlert: alertOn,
        };
        problem = profileOnly
          ? await completeProfile(profile)
          : mode === "register"
            ? await register(phone.trim(), password, profile)
            : await logIn(phone.trim(), password);
        if (problem === "verification") {
          setMode("verification");
          setCode("");
          return;
        }
      }
      if (problem) setError(ERRORS[problem] ?? "errServer");
    } catch {
      setError("errNetwork");
    } finally {
      setBusy(false);
    }
  };

  const switchMode = () => {
    if (profileOnly || showVerification) return;
    setMode(mode === "register" ? "login" : "register");
    setError(null);
  };

  const resendCode = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const problem = await resendRegistrationCode();
      if (problem) setError(ERRORS[problem] ?? "errServer");
    } catch {
      setError("errNetwork");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-6 p-6">
      <h1 className="text-2xl">
        {profileOnly
          ? t("finishProfile")
          : showVerification
            ? t("verifyPhone")
            : mode === "register"
              ? t("welcome")
              : t("logIn")}
      </h1>

      {showVerification ? (
        <>
          <p className="text-base">{t("verifyPhoneHelp")}</p>
          <Field
            label={t("verificationCode")}
            name="verificationCode"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
          />
        </>
      ) : (
        <>
          {(profileOnly || mode === "register") && (
            <Field
              label={t("yourName")}
              name="name"
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          )}
          {!profileOnly && (
            <Field
              label={t("phoneNumber")}
              name="phone"
              type="tel"
              autoComplete="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          )}
          {!profileOnly && (
            <Field
              label={t("password")}
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete={
                mode === "register" ? "new-password" : "current-password"
              }
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          )}
          {!profileOnly && (
            <Big variant="secondary" onClick={() => setShowPassword((v) => !v)}>
              {showPassword ? t("hidePassword") : t("showPassword")}
            </Big>
          )}

          {(profileOnly || mode === "register") && (
            <>
              <div className="space-y-3 rounded-3xl border bg-card p-5">
                <Field
                  label={t("familyMemberName")}
                  name="familyName"
                  autoComplete="off"
                  value={familyName}
                  onChange={(e) => setFamilyName(e.target.value)}
                />
                <Field
                  label={t("familyNumber")}
                  name="family"
                  type="tel"
                  autoComplete="off"
                  value={familyNumber}
                  onChange={(e) => setFamilyNumber(e.target.value)}
                />
                {canPickContact && (
                  <>
                    <Big variant="secondary" onClick={pickContact}>
                      {t("chooseContact")}
                    </Big>
                    <p className="text-base">{t("chooseContactHelp")}</p>
                  </>
                )}
                <label className="flex items-start gap-3 text-lg font-bold">
                  <input
                    type="checkbox"
                    name="alert"
                    checked={alertOn}
                    disabled={!hasFamilyNumber}
                    onChange={(e) => setAlert(e.target.checked)}
                    className="mt-1 size-6 shrink-0 accent-primary"
                  />
                  <span>
                    {t("alertAsk")}
                    <span className="block text-base font-normal">
                      {hasFamilyNumber
                        ? t("alertAskHelp")
                        : t("alertNeedsNumber")}
                    </span>
                  </span>
                </label>
              </div>
            </>
          )}
        </>
      )}

      {error && (
        <p role="alert" className="text-lg font-bold text-destructive">
          {t(error)}
        </p>
      )}
      <Big type="submit" disabled={busy}>
        {showVerification
          ? busy
            ? t("checkingCode")
            : t("verifyPhone")
          : profileOnly
            ? t("saveProfile")
            : mode === "register"
              ? t("createAccount")
              : t("logIn")}
      </Big>
      {showVerification ? (
        <Big variant="quiet" onClick={resendCode} disabled={busy}>
          {t("resendCode")}
        </Big>
      ) : (
        !profileOnly && (
          <Big variant="quiet" onClick={switchMode}>
            {mode === "register" ? t("haveAccount") : t("newAccount")}
          </Big>
        )
      )}
    </form>
  );
}
