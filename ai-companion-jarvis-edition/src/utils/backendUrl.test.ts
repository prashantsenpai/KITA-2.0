import test from "node:test";
import assert from "node:assert/strict";
import {
  apiUrl,
  liveWsUrl,
  resolveJarvisSubpathPrefix,
} from "./backendUrl.ts";

test("resolveJarvisSubpathPrefix detects /jarvis subpath cleanly", () => {
  assert.equal(resolveJarvisSubpathPrefix("/jarvis/"), "/jarvis");
  assert.equal(resolveJarvisSubpathPrefix("/jarvis"), "/jarvis");
  assert.equal(resolveJarvisSubpathPrefix("/KITA-2.0/jarvis/"), "/jarvis");
  assert.equal(resolveJarvisSubpathPrefix("/KITA-2.0/jarvis"), "/jarvis");
  assert.equal(resolveJarvisSubpathPrefix("/"), "");
  assert.equal(resolveJarvisSubpathPrefix("/KITA-2.0/"), "");
});

test("apiUrl preserves /jarvis prefix when hosted under /jarvis/", () => {
  assert.equal(apiUrl("/api/chat", "/jarvis/"), "/jarvis/api/chat");
  assert.equal(apiUrl("/jarvis/api/chat", "/jarvis/"), "/jarvis/api/chat");
  assert.equal(apiUrl("/api/chat", "/"), "/api/chat");
});

test("liveWsUrl resolves /jarvis/ws/live when hosted under /jarvis/", () => {
  assert.equal(
    liveWsUrl("https://ais-pre-fanaylsp2cszkn2er5uwgn-603667951743.asia-east1.run.app", {
      pathname: "/jarvis/",
    }),
    "wss://ais-pre-fanaylsp2cszkn2er5uwgn-603667951743.asia-east1.run.app/jarvis/ws/live"
  );
  assert.equal(
    liveWsUrl("", { protocol: "https:", host: "example.run.app", pathname: "/jarvis/" }),
    "wss://example.run.app/jarvis/ws/live"
  );
  assert.equal(
    liveWsUrl("", { protocol: "http:", host: "localhost:3000", pathname: "/" }),
    "ws://localhost:3000/ws/live"
  );
});
