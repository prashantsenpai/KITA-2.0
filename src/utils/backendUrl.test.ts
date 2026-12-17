import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_HOSTED_BACKEND_URL,
  isStaticFrontendHost,
  liveWsUrl,
  normalizeBackendOrigin,
  resolveBackendBaseUrl,
} from "./backendUrl.ts";

test("normalizeBackendOrigin accepts http/https origins and rejects invalid schemes", () => {
  assert.equal(
    normalizeBackendOrigin("https://example.run.app/path/?a=1"),
    "https://example.run.app"
  );
  assert.equal(normalizeBackendOrigin("http://localhost:3000/"), "http://localhost:3000");
  assert.equal(normalizeBackendOrigin("javascript:alert(1)"), "");
  assert.equal(normalizeBackendOrigin("not-a-url"), "");
});

test("isStaticFrontendHost identifies github.io and file protocols", () => {
  assert.equal(isStaticFrontendHost({ hostname: "prashantsenpai.github.io", protocol: "https:" }), true);
  assert.equal(isStaticFrontendHost({ hostname: "localhost", protocol: "http:" }), false);
  assert.equal(isStaticFrontendHost({ hostname: "", protocol: "file:" }), true);
});

test("resolveBackendBaseUrl routes github.io to hosted backend and keeps Cloud Run/localhost same-origin", () => {
  assert.equal(
    resolveBackendBaseUrl({
      customUrl: "",
      envBackendUrl: "",
      location: { hostname: "prashantsenpai.github.io", protocol: "https:", origin: "https://prashantsenpai.github.io" },
    }),
    DEFAULT_HOSTED_BACKEND_URL
  );
  assert.equal(
    resolveBackendBaseUrl({
      customUrl: "",
      envBackendUrl: "",
      location: { hostname: "ais-dev-demo.asia-east1.run.app", protocol: "https:", origin: "https://ais-dev-demo.asia-east1.run.app" },
    }),
    ""
  );
  assert.equal(
    resolveBackendBaseUrl({
      customUrl: "https://my-custom-server.example.com/foo",
      envBackendUrl: "",
      location: { hostname: "prashantsenpai.github.io", protocol: "https:" },
    }),
    "https://my-custom-server.example.com"
  );
});

test("liveWsUrl upgrades https backend URLs to wss and uses location host for same-origin", () => {
  assert.equal(
    liveWsUrl("https://ais-pre-fanaylsp2cszkn2er5uwgn-603667951743.asia-east1.run.app"),
    "wss://ais-pre-fanaylsp2cszkn2er5uwgn-603667951743.asia-east1.run.app/ws/live"
  );
  assert.equal(
    liveWsUrl("", { protocol: "https:", host: "ais-pre-demo.run.app" }),
    "wss://ais-pre-demo.run.app/ws/live"
  );
  assert.equal(
    liveWsUrl("", { protocol: "http:", host: "localhost:3000" }),
    "ws://localhost:3000/ws/live"
  );
});
