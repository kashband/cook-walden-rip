/**
 * Client for the small PHP API in public/api/ (served from the same host).
 * Paths are relative so the site works at any mount point.
 */
import type { PlotRecord, RecordMap } from "./plots";

const API = "api/";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(API + path, { credentials: "same-origin", ...init });
  const type = res.headers.get("content-type") ?? "";
  // No PHP behind us (Vite dev without dev:api, GitHub Pages): treat as offline.
  if (!type.includes("application/json")) {
    throw new ApiError("The records server is not available here.", 0);
  }
  const body = (await res.json()) as Record<string, unknown>;
  if (!res.ok) {
    throw new ApiError(String(body.error ?? `Request failed (${res.status})`), res.status, body);
  }
  return body as T;
}

export interface RecordsResponse {
  updated: string | null;
  records: RecordMap;
}

export const fetchRecords = () => call<RecordsResponse>("records.php", { cache: "no-store" });

export interface AuthStatus {
  admin: boolean;
  configured: boolean;
  csrf: string;
}

export const getAuth = () => call<AuthStatus>("auth.php", { cache: "no-store" });

function post<T>(path: string, csrf: string, body: unknown): Promise<T> {
  return call<T>(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
    body: JSON.stringify(body),
  });
}

export const postAuth = (
  csrf: string,
  action: "login" | "logout" | "setup",
  password?: string,
) => post<AuthStatus>("auth.php", csrf, { action, password });

export const saveRecord = (
  csrf: string,
  id: string,
  record: PlotRecord,
  expected: PlotRecord,
) => post<{ record: PlotRecord; updated: string }>("save.php", csrf, { id, record, expected });
