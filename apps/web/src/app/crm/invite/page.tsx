"use client";

import { Suspense } from "react";
import { AuthFallback } from "@/features/crm/auth/auth-shell";
import { InviteScreen } from "@/features/crm/auth/invite-form";

export default function CrmInvitePage() {
  return (
    <Suspense fallback={<AuthFallback width="md" />}>
      <InviteScreen />
    </Suspense>
  );
}
