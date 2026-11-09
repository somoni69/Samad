"use client";

import dynamic from "next/dynamic";
import { PageHeader } from "@wedom/ui";

// three.js is heavy: the scene loads only on this page and only in the browser.
const Twin3D = dynamic(() => import("@/features/twin/twin-3d"), {
  ssr: false,
  loading: () => (
    <div
      className="grid place-items-center border border-line bg-surface text-[13px] text-secondary animate-pulse"
      style={{ borderRadius: "var(--r-ctl)", height: "min(78vh, 800px)", minHeight: 480 }}
    >
      Загружаем 3D-макет Paradise Hall…
    </div>
  ),
});

export default function TwinPage() {
  return (
    <div>
      <PageHeader
        title="3D-карта · Paradise Hall"
        description="Цифровой макет жилого комплекса (г. Душанбе, ул. Каххорова, 133): выберите блок, этаж или торговую витрину подиума, чтобы открыть планировки и статусы помещений."
      />
      <Twin3D />
    </div>
  );
}
