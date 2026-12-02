import type { AppState, Role, Tenant } from "@wedom/shared";
import type { ApiProfile } from "@/lib/api-client";

/**
 * The CRM starts from the signed-in company and empty collections. Nothing is copied from
 * the website sample: a newly registered company sees zeros until it enters its own data.
 */
export function createLiveBase(profile: ApiProfile): AppState {
  const tenant: Tenant = {
    id: profile.tenant?.id ?? "",
    name: profile.tenant?.name ?? "Компания",
    inn: profile.tenant?.inn ?? "",
    city: profile.tenant?.city ?? "",
    baseCurrency: "TJS",
    secondaryCurrency: "USD",
    tariffPerUnit: profile.tenant?.tariffPerUnit ?? 0,
    minAnnualFee: profile.tenant?.minAnnualFee ?? 0,
    status: "active",
  };
  const employee = profile.employee;
  return {
    today: new Date().toLocaleDateString("en-CA"),
    role: profile.role as Role,
    sessionUserId: profile.id,
    portalClientId: null,
    tenant,
    modules: profile.modules ?? {},
    projects: [],
    blocks: [],
    units: [],
    employees: employee
      ? [
          {
            id: employee.id,
            fullName: profile.name,
            position: employee.position,
            department: employee.department,
            phone: employee.phone,
            salaryTjs: 0,
            salesPercent: 0,
            status: "active",
          },
        ]
      : [],
    users: [
      {
        id: profile.id,
        employeeId: employee?.id ?? "",
        email: profile.email,
        phone: employee?.phone ?? "",
        role: profile.role as Role,
        active: true,
      },
    ],
    clients: [],
    leads: [],
    contracts: [],
    scheduleItems: [],
    payments: [],
    accounts: [],
    categories: [],
    counterparties: [],
    cashTx: [],
    rates: [],
    stocks: [],
    invoices: [],
    requisitions: [],
    tasks: [],
    notifications: [],
    construction: [],
    assets: [],
    payroll: [],
    housingCharges: [],
    housingRequests: [],
    rules: [],
    smsTemplates: [],
    audit: [],
    portalSessions: [],
  };
}

/** A state with no company and no rows: the frame before data arrives, and the base of the buyer cabinet. */
export function emptyState(): AppState {
  return {
    today: new Date().toLocaleDateString("en-CA"),
    role: "director",
    sessionUserId: null,
    portalClientId: null,
    tenant: {
      id: "",
      name: "",
      inn: "",
      city: "",
      baseCurrency: "TJS",
      secondaryCurrency: "USD",
      tariffPerUnit: 0,
      minAnnualFee: 0,
      status: "active",
    },
    modules: {},
    projects: [], blocks: [], units: [], employees: [], users: [], clients: [], leads: [], contracts: [],
    scheduleItems: [], payments: [], accounts: [], categories: [], counterparties: [], cashTx: [], rates: [],
    stocks: [], invoices: [], requisitions: [], tasks: [], notifications: [], construction: [], assets: [], payroll: [],
    housingCharges: [], housingRequests: [], rules: [], smsTemplates: [], audit: [], portalSessions: [],
  };
}
