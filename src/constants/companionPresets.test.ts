import test from "node:test";
import assert from "node:assert/strict";
import {
  ANIME_PERSONALITIES,
  CURATED_VOICES,
  SPECIAL_MOMMY_ASMR_VOICE_ID,
  getPersonalityPreset,
  getVoicePreset,
  isValidCuratedVoiceId,
} from "./companionPresets";

test("curated voices contain exactly 10 anime voices plus 1 Special Mommy ASMR voice", () => {
  const regular = CURATED_VOICES.filter((v) => !v.isSpecial);
  const special = CURATED_VOICES.filter((v) => v.isSpecial);
  assert.equal(regular.length, 10);
  assert.equal(special.length, 1);
  assert.equal(special[0].id, SPECIAL_MOMMY_ASMR_VOICE_ID);
  assert.equal(isValidCuratedVoiceId("achernar"), true);
  assert.equal(isValidCuratedVoiceId("en-us-techagent-12"), false);
});

test("personalities contain 10 anime archetypes plus 1 Special Mommy ASMR personality", () => {
  const regular = ANIME_PERSONALITIES.filter((p) => !p.isSpecial);
  const special = ANIME_PERSONALITIES.filter((p) => p.isSpecial);
  assert.equal(regular.length, 10);
  assert.equal(special.length, 1);
  assert.equal(special[0].id, "mommy_asmr");
  assert.equal(special[0].recommendedVoiceId, SPECIAL_MOMMY_ASMR_VOICE_ID);

  const ids = new Set(ANIME_PERSONALITIES.map((p) => p.id));
  for (const req of ["deredere", "tsundere", "yandere", "dandere", "kuudere", "mommy_asmr"]) {
    assert.equal(ids.has(req as never), true);
  }
  for (const p of ANIME_PERSONALITIES) {
    assert.ok(isValidCuratedVoiceId(p.recommendedVoiceId), `${p.id} uses curated voice`);
    assert.ok(p.promptGuidance.length > 40);
  }

  assert.equal(getPersonalityPreset("unknown").id, "deredere");
  assert.equal(getVoicePreset("unknown").id, "achernar");
});
