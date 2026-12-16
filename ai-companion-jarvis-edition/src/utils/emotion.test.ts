import test from "node:test";
import assert from "node:assert/strict";
import { detectEmotionFromText, detectGestureFromText } from "./emotion";

test("detectEmotionFromText identifies shy blushing and happy tones", () => {
  assert.equal(detectEmotionFromText("W-wait, stooop you are making me blush!"), "blushing");
  assert.equal(detectEmotionFromText("Hehe that was hilarious!"), "laughing");
  assert.equal(detectEmotionFromText("Yay that cosplay looks awesome!"), "happy");
});

test("detectGestureFromText triggers hide_face on compliments and wave on greetings", () => {
  assert.equal(detectGestureFromText("You look so cute today!", "user"), "hide_face");
  assert.equal(detectGestureFromText("Heyy Marin!", "user"), "wave");
});
