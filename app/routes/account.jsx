import { useEffect } from "react";
import { useNavigate } from "react-router";

import { AccountForm } from "@/components/klaro/AccountForm";
import { useAccount } from "@/lib/klaro/account";

export function meta() {
  return [{ title: "Klaro, Dok! · Patient account" }];
}

export default function AccountRoute() {
  const account = useAccount();
  const navigate = useNavigate();

  useEffect(() => {
    if (account.status === "signedIn") {
      navigate("/", { replace: true });
    }
  }, [account.status, navigate]);

  if (account.status === "loading" || account.status === "signedIn")
    return null;

  return <AccountForm profileOnly={account.status === "profileRequired"} />;
}
