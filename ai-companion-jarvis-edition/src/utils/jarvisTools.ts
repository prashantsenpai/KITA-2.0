import type { MemoryNote } from "../types";

export function normalizeSafeHttpUrl(
  rawUrl: string
): { ok: true; url: string } | { ok: false; error: string } {
  const trimmed = (rawUrl || "").trim();
  if (!trimmed) {
    return { ok: false, error: "URL cannot be empty." };
  }

  const candidate =
    !/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) && trimmed.includes(".")
      ? `https://${trimmed}`
      : trimmed;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return {
        ok: false,
        error: `Blocked protocol '${parsed.protocol}'. Only http and https are allowed.`,
      };
    }
    if (!parsed.hostname) {
      return { ok: false, error: "URL must include a hostname." };
    }
    return { ok: true, url: parsed.toString() };
  } catch {
    return { ok: false, error: "Invalid URL format." };
  }
}

const SENSITIVE_HOTKEYS = new Set([
  "alt+f4",
  "ctrl+alt+del",
  "ctrl+alt+delete",
  "win+l",
  "cmd+q",
]);

export function classifyDesktopActionRisk(
  actionType: string,
  params: Record<string, unknown> = {}
): { requiresConfirmation: boolean; reason: string } {
  const kind = (actionType || "").trim().toLowerCase();

  if (kind === "manage_file" && String(params.action || "").toLowerCase() === "delete") {
    return {
      requiresConfirmation: true,
      reason: "Deleting a file requires your explicit confirmation.",
    };
  }

  if (kind === "mouse_keyboard") {
    const sub = String(params.action || "").toLowerCase();
    const rawKeys = Array.isArray(params.keys)
      ? params.keys.map((k) => String(k).toLowerCase()).join("+")
      : String(params.text || params.hotkey || "").toLowerCase();
    if (sub === "hotkey" && SENSITIVE_HOTKEYS.has(rawKeys)) {
      return {
        requiresConfirmation: true,
        reason: `Hotkey '${rawKeys}' can close or lock apps and requires confirmation.`,
      };
    }
  }

  return { requiresConfirmation: false, reason: "" };
}

export function mergeUniqueMemoryFacts(
  existing: MemoryNote[],
  incomingFacts: string[],
  maxCount = 40
): MemoryNote[] {
  const seen = new Set(existing.map((n) => n.fact.trim().toLowerCase()));
  const additions: MemoryNote[] = [];

  for (const raw of incomingFacts) {
    const clean = raw.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    additions.push({
      id: `mem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      fact: clean,
      createdAt: new Date().toISOString(),
    });
  }

  return [...existing, ...additions].slice(-maxCount);
}

export function formatAgentBaseUrl(rawUrl: string): string {
  const clean = (rawUrl || "http://127.0.0.1:8765").trim().replace(/\/+$/, "");
  return clean || "http://127.0.0.1:8765";
}

export function parseLaunchQueryParams(search: string): {
  isAppMode: boolean;
  isCornerMode: boolean;
  agentUrl: string | null;
  agentToken: string | null;
} {
  const params = new URLSearchParams(search);
  const agentUrl = params.get("agentUrl");
  const agentToken = params.get("agentToken");
  return {
    isAppMode: params.get("app") === "1" || params.get("corner") === "1",
    isCornerMode: params.get("corner") === "1",
    agentUrl: agentUrl ? formatAgentBaseUrl(agentUrl) : null,
    agentToken: agentToken ? agentToken.trim() : null,
  };
}
