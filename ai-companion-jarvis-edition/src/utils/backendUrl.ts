export const DEFAULT_HOSTED_BACKEND_URL =
  "https://ais-pre-fanaylsp2cszkn2er5uwgn-603667951743.asia-east1.run.app";

const BACKEND_STORAGE_KEY = "jarvis_backend_url_v1";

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
    // ignore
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
      // ignore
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

export function resolveJarvisSubpathPrefix(pathname?: string): string {
  const target =
    pathname ??
    (typeof window !== "undefined" ? window.location.pathname : "");
  return /(^|\/)jarvis(\/|$)/i.test(target) ? "/jarvis" : "";
}

export function getJarvisRoutePrefix(): string {
  return resolveJarvisSubpathPrefix();
}

export function apiUrl(path: string, pathname?: string): string {
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  const base = resolveBackendBaseUrl();
  const prefix = resolveJarvisSubpathPrefix(pathname);
  const effectivePath =
    prefix && !cleanPath.startsWith(`${prefix}/`) ? `${prefix}${cleanPath}` : cleanPath;
  return base ? `${base}${effectivePath}` : effectivePath;
}

export function liveWsUrl(
  baseOverride?: string,
  loc: { protocol?: string; host?: string; pathname?: string } | undefined =
    typeof window !== "undefined" ? window.location : undefined
): string {
  const base = baseOverride !== undefined ? baseOverride : resolveBackendBaseUrl();
  const prefix = resolveJarvisSubpathPrefix(loc?.pathname);
  if (base) {
    const wsBase = base.replace(/^https:\/\//i, "wss://").replace(/^http:\/\//i, "ws://");
    return `${wsBase}${prefix}/ws/live`;
  }
  const wsProto = loc?.protocol === "https:" ? "wss:" : "ws:";
  return `${wsProto}//${loc?.host || "localhost:3000"}${prefix}/ws/live`;
}
