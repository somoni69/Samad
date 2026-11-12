import Screen from "@/app/app/categories/page";
import { CrmScreenGuard } from "../crm-guard";

/** Экран живой CRM: те же экраны, что в демо, но отдельным маршрутом, чтобы браузер грузил только его код. */
export default function CrmCategoriesScreen() {
  return (
    <CrmScreenGuard moduleKey="categories">
      <Screen />
    </CrmScreenGuard>
  );
}
