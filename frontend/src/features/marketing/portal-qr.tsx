"use client";

import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";

export function PortalQr() {
  const [href, setHref] = useState("/lk");

  useEffect(() => {
    setHref(`${window.location.origin}/lk`);
  }, []);

  // QR — тёмным по светлому «листку»: так его надёжно читают камеры телефонов и на тёмной странице.
  return (
    <figure className="w-fit">
      <div className="bg-[var(--d-slip)] p-3">
        <QRCodeSVG value={href} size={120} bgColor="#F2EEE6" fgColor="#1E1B18" level="M" title="Кабинет покупателя Samad" />
      </div>
      <figcaption className="mt-2 max-w-[144px] text-[12px] leading-4 text-muted">QR открывает /lk этого стенда</figcaption>
    </figure>
  );
}
