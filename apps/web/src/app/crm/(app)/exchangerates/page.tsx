import type { Metadata } from "next";
import Screen from "@/app/app/exchangerates/page";
import { CrmScreenGuard } from "../crm-guard";

export const metadata: Metadata = { title: "Курс валют" };

/** Экран живой CRM: те же экраны, что в демо, но отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmExchangeratesScreen() {
  return (
    <CrmScreenGuard moduleKey="exchangerates">
      <Screen />
    </CrmScreenGuard>
  );
}
