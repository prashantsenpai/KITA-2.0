import test from "node:test";
import assert from "node:assert/strict";
import {
  buildScreenAnalysisPrompt,
  clampScreenCaptureSize,
  computeFrameDeltaRatio,
  shouldTriggerPassiveScreenCheck,
} from "./screenContext.ts";

test("clampScreenCaptureSize preserves aspect ratio up to 1280px", () => {
  assert.deepEqual(clampScreenCaptureSize(2560, 1440, 1280), {
    width: 1280,
    height: 720,
  });
  assert.deepEqual(clampScreenCaptureSize(900, 600, 1280), {
    width: 900,
    height: 600,
  });
  assert.deepEqual(clampScreenCaptureSize(0, 400, 1280), {
    width: 0,
    height: 0,
  });
});

test("computeFrameDeltaRatio detects unchanged vs changed frames", () => {
  const frameA = new Uint8ClampedArray([10, 10, 10, 255, 20, 20, 20, 255]);
  const frameSame = new Uint8ClampedArray([12, 11, 10, 255, 21, 20, 20, 255]);
  const frameDiff = new Uint8ClampedArray([200, 200, 200, 255, 20, 20, 20, 255]);

  assert.equal(computeFrameDeltaRatio(null, frameA), 1);
  assert.equal(computeFrameDeltaRatio(frameA, frameSame), 0);
  assert.equal(computeFrameDeltaRatio(frameA, frameDiff), 0.5);
});

test("shouldTriggerPassiveScreenCheck respects cooldown and motion thresholds", () => {
  assert.equal(
    shouldTriggerPassiveScreenCheck({
      lastCheckAt: 10000,
      now: 15000,
      deltaRatio: 0.4,
      mode: "coding",
    }),
    false
  );
  assert.equal(
    shouldTriggerPassiveScreenCheck({
      lastCheckAt: 10000,
      now: 22000,
      deltaRatio: 0.03,
      mode: "coding",
    }),
    true
  );
  assert.equal(
    shouldTriggerPassiveScreenCheck({
      lastCheckAt: 10000,
      now: 22000,
      deltaRatio: 0.03,
      mode: "watching",
    }),
    false
  );
  assert.equal(
    shouldTriggerPassiveScreenCheck({
      lastCheckAt: 10000,
      now: 24000,
      deltaRatio: 0.12,
      mode: "watching",
    }),
    true
  );
});

test("buildScreenAnalysisPrompt adapts instructions for coding and watching modes", () => {
  const codingPrompt = buildScreenAnalysisPrompt("coding", "manual_check");
  assert.match(codingPrompt, /bug|mistake|error/i);

  const watchingPrompt = buildScreenAnalysisPrompt("watching", "screen_changed");
  assert.match(watchingPrompt, /video|movie|anime/i);
  assert.match(watchingPrompt, /updateExpression=true/);
});
