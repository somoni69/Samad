"use client";

import { useEffect } from "react";
import { BuyerCabinet } from "@/features/portal/buyer-cabinet";
import { PortalLogin } from "@/features/portal/portal-login";
import { portalRestore, usePortalView } from "@/lib/portal-session";
import { useDemo } from "@/lib/use-demo";

export default function LkPage() {
  const state = useDemo();
  const portal = usePortalView();
  useEffect(() => {
    void portalRestore();
  }, []);
  if (portal) return <BuyerCabinet clientId={portal.clientId} portalState={portal.state} />;
  if (state.portalClientId === null) return <PortalLogin />;
  return <BuyerCabinet clientId={state.portalClientId} />;
}
