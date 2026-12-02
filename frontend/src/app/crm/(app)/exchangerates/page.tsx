import type { Metadata } from "next";
import Screen from "@/screens/exchangerates";
import { CrmScreenGuard } from "../crm-guard";

export const metadata: Metadata = { title: "Курс валют" };

/** Экран CRM отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmExchangeratesScreen() {
  return (
    <CrmScreenGuard moduleKey="exchangerates">
      <Screen />
    </CrmScreenGuard>
  );
}
