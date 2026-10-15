"use client";

import { BuyerCabinet } from "@/features/portal/buyer-cabinet";
import { PortalLogin } from "@/features/portal/portal-login";
import { useDemo } from "@/lib/use-demo";

export default function LkPage() {
  const state = useDemo();
  if (state.portalClientId === null) return <PortalLogin />;
  return <BuyerCabinet clientId={state.portalClientId} />;
}
