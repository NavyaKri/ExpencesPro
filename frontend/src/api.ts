/**
 * API client — thin wrapper over fetch with bearer-token auth and typed responses.
 */
import { storage } from "@/src/utils/storage";

const BASE = process.env.EXPO_PUBLIC_BACKEND_URL;
const TOKEN_KEY = "expensepro_session_token";

export async function getToken(): Promise<string | null> {
  return await storage.secureGet<string>(TOKEN_KEY, "");
}

export async function setToken(token: string | null): Promise<void> {
  if (!token) await storage.secureRemove(TOKEN_KEY);
  else await storage.secureSet(TOKEN_KEY, token);
}

async function request<T = any>(
  path: string,
  opts: RequestInit & { auth?: boolean } = {}
): Promise<T> {
  const { auth = true, headers, ...rest } = opts;
  const finalHeaders: Record<string, string> = {
    "Content-Type": "application/json",
    ...(headers as Record<string, string> | undefined),
  };
  if (auth) {
    const t = await getToken();
    if (t) finalHeaders.Authorization = `Bearer ${t}`;
  }
  const res = await fetch(`${BASE}/api${path}`, { ...rest, headers: finalHeaders });
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try {
      const body = await res.json();
      msg = body?.detail || msg;
    } catch {}
    const err = new Error(msg) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const api = {
  get: <T = any>(p: string) => request<T>(p, { method: "GET" }),
  post: <T = any>(p: string, body?: any, opts: { auth?: boolean } = {}) =>
    request<T>(p, { method: "POST", body: JSON.stringify(body ?? {}), auth: opts.auth }),
  put: <T = any>(p: string, body?: any) =>
    request<T>(p, { method: "PUT", body: JSON.stringify(body ?? {}) }),
  del: <T = any>(p: string) => request<T>(p, { method: "DELETE" }),
};

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
export type Role = "employee" | "manager" | "admin";

export interface User {
  user_id: string;
  email: string;
  name: string;
  picture?: string | null;
  role: Role;
  phone?: string | null;
  upi_id?: string | null;
  department_id?: string | null;
  department_name?: string | null;
  manager_id?: string | null;
  manager_name?: string | null;
}

export interface Expense {
  expense_id: string;
  user_id: string;
  employee_name?: string;
  employee_email?: string;
  employee_phone?: string | null;
  employee_upi?: string | null;
  amount: number;
  category: string;
  description: string;
  date: string;
  receipt_base64?: string | null;
  receipt_mime?: string | null;
  status: "pending" | "approved" | "paid" | "rejected";
  approved_by_name?: string;
  rejected_by_name?: string;
  paid_by_name?: string;
  rejection_reason?: string;
  payment_remarks?: string;
  approval_remarks?: string;
}

export interface Department {
  department_id: string;
  name: string;
}

export interface Settings {
  settlement_day: number;
  reminder_days_before: number;
  notify_managers: boolean;
  notify_employees: boolean;
}
