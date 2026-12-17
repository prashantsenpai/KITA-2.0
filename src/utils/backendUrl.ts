export const DEFAULT_HOSTED_BACKEND_URL =
  "https://ais-pre-fanaylsp2cszkn2er5uwgn-603667951743.asia-east1.run.app";

const BACKEND_STORAGE_KEY = "kita_backend_url_v1";

export function normalizeBackendOrigin(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, "");
  if (!trimmed) return "";
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return "";
    }
    return parsed.origin;
  } catch {
    return "";
  }
}

export function isStaticFrontendHost(
  loc: { hostname?: string; protocol?: string } | undefined = typeof window !== "undefined"
    ? window.location
    : undefined
): boolean {
  if (!loc) return false;
  const host = (loc.hostname || "").toLowerCase();
  const proto = (loc.protocol || "").toLowerCase();
  return host.endsWith(".github.io") || host === "github.io" || proto === "file:";
}

export function getCustomBackendUrl(): string {
  if (typeof window === "undefined") return "";
  try {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = normalizeBackendOrigin(params.get("backend") || "");
    if (fromQuery) {
      localStorage.setItem(BACKEND_STORAGE_KEY, fromQuery);
      return fromQuery;
    }
  } catch {
    // ignore query parse errors
  }

  try {
    return normalizeBackendOrigin(localStorage.getItem(BACKEND_STORAGE_KEY) || "");
  } catch {
    return "";
  }
}

export function setCustomBackendUrl(rawUrl: string): string {
  const normalized = normalizeBackendOrigin(rawUrl);
  if (typeof window !== "undefined") {
    try {
      if (normalized) {
        localStorage.setItem(BACKEND_STORAGE_KEY, normalized);
      } else {
        localStorage.removeItem(BACKEND_STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }
  return normalized;
}

export function resolveBackendBaseUrl(options?: {
  customUrl?: string;
  envBackendUrl?: string;
  location?: { hostname?: string; protocol?: string; origin?: string };
}): string {
  const custom = normalizeBackendOrigin(options?.customUrl ?? getCustomBackendUrl());
  if (custom) return custom;

  const loc =
    options?.location ?? (typeof window !== "undefined" ? window.location : undefined);

  if (isStaticFrontendHost(loc)) {
    const fromEnv = normalizeBackendOrigin(
      options?.envBackendUrl ??
        ((import.meta as unknown as { env?: Record<string, string | undefined> }).env
          ?.VITE_BACKEND_URL ||
          "")
    );
    return fromEnv || DEFAULT_HOSTED_BACKEND_URL;
  }

  return "";
}

export function apiUrl(path: string): string {
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  const base = resolveBackendBaseUrl();
  return base ? `${base}${cleanPath}` : cleanPath;
}

export function liveWsUrl(
  baseOverride?: string,
  loc: { protocol?: string; host?: string } | undefined = typeof window !== "undefined"
    ? window.location
    : undefined
): string {
  const base = baseOverride !== undefined ? baseOverride : resolveBackendBaseUrl();
  if (base) {
    const wsBase = base.replace(/^https:\/\//i, "wss://").replace(/^http:\/\//i, "ws://");
    return `${wsBase}/ws/live`;
  }
  const wsProto = loc?.protocol === "https:" ? "wss:" : "ws:";
  return `${wsProto}//${loc?.host || "localhost:3000"}/ws/live`;
}
