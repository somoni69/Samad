/**
 * How many rows the API returns for the two lists that only grow and are only read: the action journal and the
 * notifications. Both are loaded when the CRM opens, so without a limit every sign-in would carry years of history.
 * The screens say when they show the newest part only. Money journals (cash, payments) have no limit: balances and
 * reports are computed from the whole journal.
 */
export const AUDIT_LIST_LIMIT = 2000;
export const NOTIFICATIONS_LIST_LIMIT = 500;
