import type { ScreenWatchMode } from "../types";

export function clampScreenCaptureSize(
  width: number,
  height: number,
  maxWidth = 1280
): { width: number; height: number } {
  if (width <= 0 || height <= 0) {
    return { width: 0, height: 0 };
  }
  const scale = Math.min(1, maxWidth / width);
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export function computeFrameDeltaRatio(
  prev: Uint8ClampedArray | null,
  curr: Uint8ClampedArray,
  pixelStepThreshold = 20
): number {
  if (!prev || prev.length !== curr.length || curr.length === 0) {
    return 1;
  }
  let changed = 0;
  const totalPixels = curr.length / 4;
  for (let i = 0; i < curr.length; i += 4) {
    const lumaCurr = curr[i] * 0.3 + curr[i + 1] * 0.59 + curr[i + 2] * 0.11;
    const lumaPrev = prev[i] * 0.3 + prev[i + 1] * 0.59 + prev[i + 2] * 0.11;
    if (Math.abs(lumaCurr - lumaPrev) > pixelStepThreshold) {
      changed += 1;
    }
  }
  return totalPixels > 0 ? changed / totalPixels : 0;
}

export function shouldTriggerPassiveScreenCheck(options: {
  lastCheckAt: number;
  now: number;
  deltaRatio: number;
  mode: ScreenWatchMode;
  cooldownMs?: number;
}): boolean {
  const defaultCooldown = options.mode === "coding" ? 11000 : 13000;
  const cooldown = options.cooldownMs ?? defaultCooldown;
  if (options.now - options.lastCheckAt < cooldown) {
    return false;
  }
  const minDelta = options.mode === "watching" ? 0.06 : 0.025;
  return options.deltaRatio >= minDelta;
}

export function buildScreenAnalysisPrompt(
  mode: ScreenWatchMode,
  reason: "screen_started" | "manual_check" | "screen_changed"
): string {
  if (reason === "screen_started") {
    return "The user just shared their desktop screen/tab with you. Glance at what is on their screen (e.g. a code editor, browser tab, or video) and give a warm, natural 1-sentence reaction mentioning what you see.";
  }

  if (mode === "coding") {
    return reason === "manual_check"
      ? "The user asked you to read their code/editor on screen right now. Carefully inspect every visible line, error banner, squiggle, terminal traceback, or logic mistake. Set shouldReact=true, point out the exact bug/mistake (or confirm the code looks clean if there are no errors), and give a clear 1-2 sentence fix in Marin's supportive voice."
      : "Inspect the shared coding screen/terminal. ONLY set shouldReact=true with spoken feedback if you spot an actual syntax error, runtime bug, type mismatch, failing command, or mistake on screen right now. If they are just typing normally with no clear error yet, keep updateExpression=true (curious/nod) and set shouldReact=false with reply=''.";
  }

  if (mode === "watching") {
    return reason === "manual_check"
      ? "The user is watching a video/movie/anime on screen and wants your live reaction. Match your emotion and gesture to the scene (laughing/laugh, surprised, sad, blushing/hide_face, curious, loving) and share a fun 1-sentence companion reaction."
      : "You are watching a video/movie/anime alongside the user. ALWAYS pick the emotion and gesture that fits what is happening right now on screen (funny -> laughing/laugh, dramatic twist -> surprised, emotional/sad -> sad, romantic -> blushing/hide_face, suspense -> curious) with updateExpression=true. Set shouldReact=true ONLY when a notable moment happens that deserves a short 1-sentence remark (under 14 words); otherwise leave reply='' and shouldReact=false so you silently express emotions with them.";
  }

  // auto mode
  return reason === "manual_check"
    ? "Read whatever desktop window, browser tab, code, or video is currently on the user's screen. If it is code/terminal/bugs, point out mistakes and explain the fix concisely (1-2 sentences). If it is a video/movie/article, react naturally in 1-2 short sentences with matching emotion and gesture. Always set shouldReact=true."
    : "Look at what is on the user's shared desktop/browser tab right now. Always update emotion and gesture (updateExpression=true) to match whether they are coding (curious/nod), hit an error (surprised/curious), or watching something fun/dramatic/emotional (happy/laughing/surprised/sad/blushing). ONLY set shouldReact=true with a brief 1-sentence helpful comment if you see an actual code error/bug needing attention or an exciting new scene worth a quick reaction; otherwise set shouldReact=false and reply=''.";
}
