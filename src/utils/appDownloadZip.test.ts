import test from "node:test";
import assert from "node:assert/strict";
import {
  buildAndroidPackageEntries,
  buildWindowsPackageEntries,
  createZipUint8Array,
  resolveDownloadTargetUrl,
} from "./appDownloadZip";

test("resolveDownloadTargetUrl preserves GitHub Pages paths and attaches app=1", () => {
  assert.equal(
    resolveDownloadTargetUrl({
      href: "https://prashantsenpai.github.io/KITA-2.0/#download",
    }),
    "https://prashantsenpai.github.io/KITA-2.0/?app=1"
  );

  assert.equal(
    resolveDownloadTargetUrl({
      href: "https://ais-dev-demo.run.app/?foo=bar",
      customBackendUrl: "https://custom.example.com",
    }),
    "https://ais-dev-demo.run.app/?app=1&backend=https%3A%2F%2Fcustom.example.com"
  );
});

test("Windows and Android ZIP generators embed target URL and output valid ZIP headers", () => {
  const target = "https://prashantsenpai.github.io/KITA-2.0/?app=1";

  const winEntries = buildWindowsPackageEntries(target);
  const bat = winEntries.find((e) => e.path.endsWith("Launch-Kita-Windows.bat"));
  assert.ok(bat && bat.content.includes(target));

  const androidEntries = buildAndroidPackageEntries(target);
  const kt = androidEntries.find((e) => e.path.endsWith("MainActivity.kt"));
  assert.ok(kt && kt.content.includes(`webView.loadUrl("${target}")`));

  const winZip = createZipUint8Array(winEntries);
  const view = new DataView(winZip.buffer);
  // Local file header PK\x03\x04
  assert.equal(view.getUint32(0, true), 0x04034b50);
  // EOCD PK\x05\x06 at the end
  assert.equal(view.getUint32(winZip.length - 22, true), 0x06054b50);
  // Entry count matches
  assert.equal(view.getUint16(winZip.length - 12, true), winEntries.length);
});
