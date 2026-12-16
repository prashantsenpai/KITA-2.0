import test from "node:test";
import assert from "node:assert/strict";
import {
  classifyDesktopActionRisk,
  formatAgentBaseUrl,
  mergeUniqueMemoryFacts,
  normalizeSafeHttpUrl,
  parseLaunchQueryParams,
} from "./jarvisTools";

test("normalizeSafeHttpUrl normalizes bare domains and rejects unsafe schemes", () => {
  const okRes = normalizeSafeHttpUrl("github.com/openai");
  assert.equal(okRes.ok, true);
  if (okRes.ok) {
    assert.equal(okRes.url, "https://github.com/openai");
  }

  const badJs = normalizeSafeHttpUrl("javascript:alert(1)");
  assert.equal(badJs.ok, false);

  const badFile = normalizeSafeHttpUrl("file:///etc/passwd");
  assert.equal(badFile.ok, false);
});

test("classifyDesktopActionRisk flags delete and sensitive hotkeys", () => {
  const del = classifyDesktopActionRisk("manage_file", { action: "delete", filePath: "a.txt" });
  assert.equal(del.requiresConfirmation, true);

  const hk = classifyDesktopActionRisk("mouse_keyboard", { action: "hotkey", keys: ["Alt", "F4"] });
  assert.equal(hk.requiresConfirmation, true);

  const safe = classifyDesktopActionRisk("open_website", { url: "https://example.com" });
  assert.equal(safe.requiresConfirmation, false);
});

test("mergeUniqueMemoryFacts deduplicates case-insensitively and preserves order", () => {
  const existing = [
    { id: "1", fact: "User likes TypeScript", createdAt: "2026-01-01T00:00:00Z" },
  ];
  const merged = mergeUniqueMemoryFacts(existing, [
    "user likes typescript",
    "Prefers Chrome browser",
  ]);
  assert.equal(merged.length, 2);
  assert.equal(merged[1].fact, "Prefers Chrome browser");
});

test("parseLaunchQueryParams detects corner mode and agent pairing params", () => {
  const parsed = parseLaunchQueryParams(
    "?app=1&corner=1&agentUrl=http://127.0.0.1:8765/&agentToken=abc123"
  );
  assert.equal(parsed.isAppMode, true);
  assert.equal(parsed.isCornerMode, true);
  assert.equal(parsed.agentUrl, "http://127.0.0.1:8765");
  assert.equal(parsed.agentToken, "abc123");
  assert.equal(formatAgentBaseUrl("http://127.0.0.1:8765///"), "http://127.0.0.1:8765");
});
