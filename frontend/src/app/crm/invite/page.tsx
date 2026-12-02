"use client";

/** Старые ссылки из писем-приглашений: вход теперь по телефону и коду из SMS. */

import { Suspense } from "react";
import { AuthFallback } from "@/features/crm/auth/auth-shell";
import { LoginScreen } from "@/features/crm/auth/login-form";

export default function CrmInvitePage() {
  return (
    <Suspense fallback={<AuthFallback />}>
      <LoginScreen />
    </Suspense>
  );
}
