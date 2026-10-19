"use client";

import { Suspense } from "react";
import { AuthFallback } from "@/features/crm/auth/auth-shell";
import { RegisterScreen } from "@/features/crm/auth/register-form";

export default function CrmRegisterPage() {
  return (
    <Suspense fallback={<AuthFallback width="md" />}>
      <RegisterScreen />
    </Suspense>
  );
}
