"use client";

import { Suspense } from "react";
import { AuthFallback } from "@/features/crm/auth/auth-shell";
import { LoginScreen } from "@/features/crm/auth/login-form";

export default function CrmLoginPage() {
  return (
    <Suspense fallback={<AuthFallback />}>
      <LoginScreen />
    </Suspense>
  );
}
