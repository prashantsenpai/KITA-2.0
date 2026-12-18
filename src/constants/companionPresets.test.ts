import test from "node:test";
import assert from "node:assert/strict";
import {
  ANIME_PERSONALITIES,
  CURATED_VOICES,
  SPECIAL_MOMMY_ASMR_VOICE_ID,
  getPersonalityPreset,
  getVoiceAudioProfile,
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

test("every anime personality maps to a unique matching curated voice and voice acting direction", () => {
  const regular = ANIME_PERSONALITIES.filter((p) => !p.isSpecial);
  const special = ANIME_PERSONALITIES.filter((p) => p.isSpecial);
  assert.equal(regular.length, 10);
  assert.equal(special.length, 1);
  assert.equal(special[0].id, "mommy_asmr");
  assert.equal(special[0].recommendedVoiceId, SPECIAL_MOMMY_ASMR_VOICE_ID);

  const ids = new Set(ANIME_PERSONALITIES.map((p) => p.id));
  for (const req of [
    "deredere",
    "tsundere",
    "yandere",
    "dandere",
    "kuudere",
    "genki",
    "oneesan",
    "gyaru",
    "ojousama",
    "sleepy",
    "mommy_asmr",
  ]) {
    assert.equal(ids.has(req as never), true);
  }

  const assignedVoices = new Set<string>();
  for (const p of ANIME_PERSONALITIES) {
    assert.ok(isValidCuratedVoiceId(p.recommendedVoiceId), `${p.id} uses curated voice`);
    assert.equal(assignedVoices.has(p.recommendedVoiceId), false, `${p.id} voice is unique`);
    assignedVoices.add(p.recommendedVoiceId);
    assert.ok(p.promptGuidance.length > 40);
    assert.ok(p.voiceDirection.length > 30);
    assert.ok(p.voiceLabel.length > 4);
  }

  const oneesan = getPersonalityPreset("oneesan");
  assert.equal(oneesan.recommendedVoiceId, "leda");
  assert.match(oneesan.voiceDirection.toLowerCase(), /childlike|cute/);

  const yandere = getPersonalityPreset("yandere");
  assert.equal(yandere.recommendedVoiceId, "kore");
  assert.match(yandere.voiceDirection.toLowerCase(), /possessive/);

  assert.equal(getPersonalityPreset("unknown").id, "deredere");
  assert.equal(getVoicePreset("unknown").id, "achernar");
});

test("voice audio profiles distinguish bright/cute, possessive, and ASMR warmth", () => {
  const oneesanEq = getVoiceAudioProfile("oneesan", "leda");
  const asmrEq = getVoiceAudioProfile("mommy_asmr", SPECIAL_MOMMY_ASMR_VOICE_ID);
  const yandereEq = getVoiceAudioProfile("yandere", "kore");

  assert.ok(oneesanEq.highGainDb > 0);
  assert.ok(asmrEq.lowGainDb > yandereEq.lowGainDb);
  assert.ok(asmrEq.highGainDb < 0);
});
