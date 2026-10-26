import { notFound } from "next/navigation";
import { CrmScreenGuard } from "./crm-guard";
import AccountsPage from "@/app/app/accounts/page";
import AssetsPage from "@/app/app/assets/page";
import AssistantPage from "@/app/app/assistant/page";
import CashboxPage from "@/app/app/cashbox/page";
import CategoriesPage from "@/app/app/categories/page";
import ChessPage from "@/app/app/chess/page";
import ClientPortalPage from "@/app/app/client-portal/page";
import ClientsPage from "@/app/app/clients/page";
import ContractsPage from "@/app/app/contracts/page";
import CounterpartiesPage from "@/app/app/counterparties/page";
import DebtsPage from "@/app/app/debts/page";
import EmployeesPage from "@/app/app/employees/page";
import ExchangeRatesPage from "@/app/app/exchangerates/page";
import ExpensesPage from "@/app/app/expenses/page";
import HousingPage from "@/app/app/housing/page";
import IncomePage from "@/app/app/income/page";
import InvoicesPage from "@/app/app/invoices/page";
import LeadsPage from "@/app/app/leads/page";
import ModulesPage from "@/app/app/modules/page";
import NotificationsPage from "@/app/app/notifications/page";
import PayablesPage from "@/app/app/payables/page";
import PayrollPage from "@/app/app/payroll/page";
import ProjectsPage from "@/app/app/projects/page";
import ReceiptsPage from "@/app/app/receipts/page";
import ReportsPage from "@/app/app/reports/page";
import RequisitionsPage from "@/app/app/requisitions/page";
import RulesPage from "@/app/app/rules/page";
import SchedulePage from "@/app/app/schedule/page";
import SmsPage from "@/app/app/sms/page";
import TodayPage from "@/app/app/today/page";
import TwinPage from "@/app/app/twin/page";
import UsersPage from "@/app/app/users/page";
import WarehousePage from "@/app/app/warehouse/page";

/** The CRM reuses the demo screens unchanged; the live data source is supplied by the layout. */
const SCREENS = {
  accounts: AccountsPage,
  assets: AssetsPage,
  assistant: AssistantPage,
  cashbox: CashboxPage,
  categories: CategoriesPage,
  chess: ChessPage,
  "client-portal": ClientPortalPage,
  clients: ClientsPage,
  contracts: ContractsPage,
  counterparties: CounterpartiesPage,
  debts: DebtsPage,
  employees: EmployeesPage,
  exchangerates: ExchangeRatesPage,
  expenses: ExpensesPage,
  housing: HousingPage,
  income: IncomePage,
  invoices: InvoicesPage,
  leads: LeadsPage,
  modules: ModulesPage,
  notifications: NotificationsPage,
  payables: PayablesPage,
  payroll: PayrollPage,
  projects: ProjectsPage,
  receipts: ReceiptsPage,
  reports: ReportsPage,
  requisitions: RequisitionsPage,
  rules: RulesPage,
  schedule: SchedulePage,
  sms: SmsPage,
  today: TodayPage,
  twin: TwinPage,
  users: UsersPage,
  warehouse: WarehousePage,
} as const;

export function generateStaticParams() {
  return Object.keys(SCREENS).map((slug) => ({ slug: [slug] }));
}

export default async function CrmScreen({ params }: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await params;
  if (slug.length !== 1) notFound();
  const Screen = SCREENS[slug[0] as keyof typeof SCREENS];
  if (!Screen) notFound();
  return (
    <CrmScreenGuard moduleKey={slug[0] === "twin" ? "chess" : slug[0]}>
      <Screen />
    </CrmScreenGuard>
  );
}
