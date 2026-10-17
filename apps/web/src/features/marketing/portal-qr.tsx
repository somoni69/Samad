"use client";

import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";

export function PortalQr() {
  const [href, setHref] = useState("/lk");

  useEffect(() => {
    setHref(`${window.location.origin}/lk`);
  }, []);

  return (
    <figure className="w-fit border border-line bg-surface p-3" style={{ borderRadius: 6 }}>
      <QRCodeSVG value={href} size={112} bgColor="#FFFFFF" fgColor="#111315" level="M" title="Кабинет покупателя WeEstate" />
      <figcaption className="mt-2 max-w-[112px] text-[12px] leading-4 text-secondary">QR открывает /lk этого стенда</figcaption>
    </figure>
  );
}
