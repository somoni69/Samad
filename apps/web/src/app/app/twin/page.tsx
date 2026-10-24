"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { PageHeader, Tabs } from "@wedom/ui";
import { FacadeTwin } from "@/features/twin/facade-twin";

// three.js is heavy: the scene loads only on this page and only in the browser.
const Twin3D = dynamic(() => import("@/features/twin/twin-3d"), {
  ssr: false,
  loading: () => (
    <div className="grid place-items-center border border-line bg-canvas text-[13px] text-secondary animate-pulse" style={{ borderRadius: 6, height: "min(76vh, 760px)", minHeight: 420 }}>
      Загружаем 3D-сцену…
    </div>
  ),
});

export default function TwinPage() {
  const [tab, setTab] = useState("map");
  return (
    <div>
      {tab === "map" ? (
        <PageHeader title="3D-карта · Paradise Hall" description="Модель по фото ЖК: нажмите на блок, затем на этаж — откроется план этажа с квартирами и статусами. Статусы - пример." />
      ) : null}
      <Tabs
        tabs={[
          { id: "map", label: "3D карта" },
          { id: "facade", label: "Фасад по фото" },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === "map" ? <Twin3D /> : <FacadeTwin />}
    </div>
  );
}
