import Screen from "@/app/app/payroll/page";
import { CrmScreenGuard } from "../crm-guard";

/** Экран живой CRM: те же экраны, что в демо, но отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmPayrollScreen() {
  return (
    <CrmScreenGuard moduleKey="payroll">
      <Screen />
    </CrmScreenGuard>
  );
}
