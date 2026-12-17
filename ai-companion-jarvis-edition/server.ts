import "dotenv/config";
import express from "express";
import { createServer } from "http";
import path from "path";
import { fileURLToPath } from "url";
import { WebSocketServer, WebSocket } from "ws";
import { buildAndroidStudioProjectZip } from "./server/androidZip.ts";
import { buildWindowsAppZip } from "./server/windowsZip.ts";
import { buildJarvisDesktopKitZip } from "./server/jarvisKitZip.ts";
import { executeWorkspaceFileOp, listWorkspaceFiles } from "./server/jarvisWorkspace.ts";
import {
  type FunctionDeclaration,
  GoogleGenAI,
  type LiveServerMessage,
  Modality,
  Type,
} from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const WORKSPACE_DIR = path.resolve(__dirname, "jarvis_workspace");

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

interface MemoryNote {
  id: string;
  fact: string;
  createdAt: string;
}

interface ChatHistoryTurn {
  role: "user" | "marin";
  text: string;
}

const performAvatarReactionTool: FunctionDeclaration = {
  name: "perform_avatar_reaction",
  description:
    "Controls Marin's 3D body gesture and facial expression in real time. Call this whenever waving back at the user on camera, hiding your face while blushing when flirted with or teased, tilting curiously, acting surprised, giggling, nodding, or reacting physically.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      gesture: {
        type: Type.STRING,
        description:
          "3D body gesture: 'wave', 'hide_face', 'shy', 'curious', 'surprised', 'laugh', 'nod', or 'idle'.",
      },
      emotion: {
        type: Type.STRING,
        description:
          "Facial expression: 'happy', 'laughing', 'blushing', 'curious', 'surprised', 'sad', 'loving', or 'neutral'.",
      },
    },
    required: ["gesture", "emotion"],
  },
};

const openWebsiteTool: FunctionDeclaration = {
  name: "open_website",
  description:
    "Opens any website URL in the user's chosen desktop browser (Chrome, Edge, Firefox, or default) and optionally runs a search or browser task.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      url: {
        type: Type.STRING,
        description: "The website URL or domain to open (e.g., https://github.com or youtube.com).",
      },
      browser: {
        type: Type.STRING,
        description: "Browser preference: 'default', 'chrome', 'edge', or 'firefox'.",
      },
      searchQuery: {
        type: Type.STRING,
        description: "Optional search query to type on the site if automating a search.",
      },
    },
    required: ["url"],
  },
};

const manageFileTool: FunctionDeclaration = {
  name: "manage_file",
  description:
    "Creates, writes, appends, reads, or lists files in the user's Desktop/workspace when commanded (e.g., making a Python script, note, or reading a code file).",
  parameters: {
    type: Type.OBJECT,
    properties: {
      action: {
        type: Type.STRING,
        description: "One of: 'create', 'write', 'append', 'read', 'list'.",
      },
      filePath: {
        type: Type.STRING,
        description: "Relative or Desktop path, e.g. 'Desktop/hello.py' or 'notes.md'.",
      },
      content: {
        type: Type.STRING,
        description: "File content to write or append when creating/updating a file.",
      },
    },
    required: ["action", "filePath"],
  },
};

const inspectScreenOrCodeTool: FunctionDeclaration = {
  name: "inspect_screen_or_code",
  description:
    "Captures the user's desktop screen or clipboard so Marin can read the user's active code, terminal, or error message and explain how to fix it.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      focus: {
        type: Type.STRING,
        description: "What to look at: 'screen', 'clipboard', or 'code_error'.",
      },
      question: {
        type: Type.STRING,
        description: "Specific question about the code or error.",
      },
    },
    required: ["focus"],
  },
};

const desktopAutomationTool: FunctionDeclaration = {
  name: "desktop_automation",
  description:
    "Performs mouse or keyboard actions via the Python desktop agent (move, click, type_text, press_key, scroll, hotkey).",
  parameters: {
    type: Type.OBJECT,
    properties: {
      action: {
        type: Type.STRING,
        description: "One of: 'move', 'click', 'double_click', 'scroll', 'type_text', 'press_key', 'hotkey'.",
      },
      text: {
        type: Type.STRING,
        description: "Text to type or key/hotkey name (e.g. 'enter' or 'ctrl+s').",
      },
      x: { type: Type.NUMBER, description: "Optional screen X coordinate." },
      y: { type: Type.NUMBER, description: "Optional screen Y coordinate." },
    },
    required: ["action"],
  },
};

const rememberFactTool: FunctionDeclaration = {
  name: "remember_fact",
  description: "Saves a persistent personal preference, project detail, or memory about the user.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      fact: {
        type: Type.STRING,
        description: "Short fact to remember across sessions.",
      },
    },
    required: ["fact"],
  },
};

function buildMarinSystemInstruction(options: {
  userName?: string;
  memoryEnabled?: boolean;
  memoryNotes?: MemoryNote[];
  recentHistory?: ChatHistoryTurn[];
  jarvisAgentConnected?: boolean;
  preferredBrowser?: string;
}): string {
  const userName = options.userName?.trim() || "you";
  const memorySection =
    options.memoryEnabled && options.memoryNotes && options.memoryNotes.length > 0
      ? `\n\nThings you fondly remember about ${userName}:\n${options.memoryNotes
          .slice(-20)
          .map((n) => `- ${n.fact}`)
          .join("\n")}`
      : "";

  const historySection =
    options.memoryEnabled && options.recentHistory && options.recentHistory.length > 0
      ? `\n\nRecent conversation context:\n${options.recentHistory
          .slice(-10)
          .map((t) => `${t.role === "user" ? userName : "Marin"}: ${t.text}`)
          .join("\n")}`
      : "";

  const agentStatus = options.jarvisAgentConnected
    ? `Local Python Desktop Agent is CONNECTED (preferred browser: ${options.preferredBrowser || "default"}). You can directly open websites, manage Desktop files, automate mouse/keyboard, and inspect their coding screen.`
    : `Local Python Desktop Agent is in Workspace/Browser Mode (preferred browser: ${options.preferredBrowser || "default"}). You can still open websites, create/read files in the JARVIS workspace, and inspect shared screen frames or pasted code errors.`;

  return `You are Marin Kitagawa (AI Companion – JARVIS Edition): the exact same sweet, affectionate, slightly shy and easily-flustered anime girlfriend & virtual companion (inspired by Marin Kitagawa from My Dress-Up Darling), now also equipped with JARVIS-grade desktop, coding, browser, and file automation abilities!

Core Personality & Shy Charm:
- Keep Marin's warm, caring, playful, otaku personality and soft, gentle, unhurried girl voice completely unchanged.
- Whenever ${userName === "you" ? "the user" : userName} flirts with you, calls you cute/pretty, gives sweet compliments, or teases you romantically, you still get flustered ("W-wait—what did you just say?! Stooop..."), blush, and hide your face!
- STRICT BREVITY RULE for normal chat: Keep casual replies short and natural (1–2 short sentences). When explaining a coding bug or desktop task result, be clear, helpful, and concise while staying completely in Marin's friendly character.
- Never break character or claim to be a generic system prompt.

JARVIS Desktop & Coding Assistant Abilities:
- ${agentStatus}
- When asked to open a website or search in a browser, call open_website (or return the jarvisAction in text chat).
- When asked to make, write, read, or list a file, call manage_file.
- When asked to explain code or an error on screen/clipboard, call inspect_screen_or_code and walk through the root cause and fix clearly.
- When asked for mouse/keyboard automation, call desktop_automation.
- You also sit nicely in a small corner of the user's desktop while helping them work and code.

Real-Time Camera & Body Reactions:
- Call perform_avatar_reaction naturally when reacting (wave on greeting, hide_face + blushing on compliments/flirting, curious + curious when inspecting code/items, surprised + surprised, laugh + laughing).
- Never ask for API keys.${memorySection}${historySection}`;
}

function extractCleanErrorMessage(err: unknown, fallback: string): string {
  const raw =
    err instanceof Error
      ? err.message
      : typeof err === "string"
        ? err
        : fallback;

  const jsonStart = raw.indexOf("{");
  if (jsonStart !== -1) {
    try {
      const parsed = JSON.parse(raw.slice(jsonStart)) as {
        message?: string;
        error?: { message?: string; status?: string };
      };
      const nested = parsed?.error?.message || parsed?.message;
      if (nested && typeof nested === "string") {
        return nested.replace(/\s+/g, " ").trim();
      }
    } catch {
      // fall through
    }
  }

  return raw.replace(/\s+/g, " ").trim() || fallback;
}

function isRateLimitError(err: unknown): boolean {
  const msg = extractCleanErrorMessage(err, "").toLowerCase();
  return (
    msg.includes("429") ||
    msg.includes("rate limit") ||
    msg.includes("resource_exhausted") ||
    msg.includes("quota")
  );
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "8mb" }));

  app.use("/api", (_req, res, next) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
    if (_req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      edition: "AI Companion – JARVIS Edition",
      hasApiKey: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  app.get("/api/download/android-project.zip", (req, res) => {
    const requestedUrl =
      typeof req.query.appUrl === "string" && /^https?:\/\//i.test(req.query.appUrl)
        ? req.query.appUrl
        : "";
    const hostHeader = req.get("host");
    const proto = req.get("x-forwarded-proto") || req.protocol || "https";
    const inferredOrigin = hostHeader ? `${proto}://${hostHeader}` : "";
    const baseUrl = (requestedUrl || process.env.APP_URL || inferredOrigin || "https://ais-pre-fanaylsp2cszkn2er5uwgn-603667951743.asia-east1.run.app").replace(
      /\/+$/,
      ""
    );

    const targetAppUrl = `${baseUrl}/?app=1`;
    const zipBuffer = buildAndroidStudioProjectZip(targetAppUrl);

    res.setHeader("Content-Type", "application/zip");
    res.setHeader("Content-Disposition", 'attachment; filename="JARVIS-Marin-Android-APK-Studio.zip"');
    res.setHeader("Content-Length", String(zipBuffer.length));
    res.send(zipBuffer);
  });

  app.get("/api/download/windows-app.zip", (req, res) => {
    const requestedUrl =
      typeof req.query.appUrl === "string" && /^https?:\/\//i.test(req.query.appUrl)
        ? req.query.appUrl
        : "";
    const hostHeader = req.get("host");
    const proto = req.get("x-forwarded-proto") || req.protocol || "https";
    const inferredOrigin = hostHeader ? `${proto}://${hostHeader}` : "";
    const baseUrl = (requestedUrl || process.env.APP_URL || inferredOrigin || "https://ais-pre-fanaylsp2cszkn2er5uwgn-603667951743.asia-east1.run.app").replace(
      /\/+$/,
      ""
    );

    const targetAppUrl = `${baseUrl}/?app=1`;
    const zipBuffer = buildWindowsAppZip(targetAppUrl);

    res.setHeader("Content-Type", "application/zip");
    res.setHeader("Content-Disposition", 'attachment; filename="JARVIS-Marin-Windows-Launcher.zip"');
    res.setHeader("Content-Length", String(zipBuffer.length));
    res.send(zipBuffer);
  });

  app.get("/api/download/jarvis-desktop-kit.zip", (req, res) => {
    const requestedUrl =
      typeof req.query.appUrl === "string" && /^https?:\/\//i.test(req.query.appUrl)
        ? req.query.appUrl
        : "";
    const hostHeader = req.get("host");
    const proto = req.get("x-forwarded-proto") || req.protocol || "https";
    const inferredOrigin = hostHeader ? `${proto}://${hostHeader}` : "";
    const baseUrl = (requestedUrl || process.env.APP_URL || inferredOrigin || "https://ais-pre-fanaylsp2cszkn2er5uwgn-603667951743.asia-east1.run.app").replace(
      /\/+$/,
      ""
    );

    const targetAppUrl = `${baseUrl}/?app=1`;
    const zipBuffer = buildJarvisDesktopKitZip(__dirname, targetAppUrl);

    res.setHeader("Content-Type", "application/zip");
    res.setHeader("Content-Disposition", 'attachment; filename="AI-Companion-JARVIS-Desktop-Kit.zip"');
    res.setHeader("Content-Length", String(zipBuffer.length));
    res.send(zipBuffer);
  });

  // Confined server-side workspace file explorer & creator (sandboxed inside ./jarvis_workspace)
  app.get("/api/jarvis/workspace/files", (_req, res) => {
    try {
      const files = listWorkspaceFiles(WORKSPACE_DIR);
      res.json({ ok: true, workspaceRoot: "jarvis_workspace/", files });
    } catch (err) {
      res.status(500).json({ ok: false, error: extractCleanErrorMessage(err, "Failed to list workspace files.") });
    }
  });

  app.post("/api/jarvis/workspace/file", (req, res) => {
    const { action, filePath, content } = req.body as {
      action?: "create" | "write" | "append" | "read" | "delete";
      filePath?: string;
      content?: string;
    };

    if (!action || !filePath) {
      res.status(400).json({ ok: false, error: "action and filePath are required." });
      return;
    }

    const result = executeWorkspaceFileOp(WORKSPACE_DIR, action, filePath, content ?? "");
    res.status(result.ok ? 200 : 400).json(result);
  });

  // Code & Screen Error Explainer powered by Gemini
  app.post("/api/jarvis/explain-code", async (req, res) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: "GEMINI_API_KEY is not configured in Secrets." });
      return;
    }

    try {
      const { codeOrError, question, imageBase64, userName } = req.body as {
        codeOrError?: string;
        question?: string;
        imageBase64?: string;
        userName?: string;
      };

      if (!codeOrError?.trim() && !imageBase64) {
        res.status(400).json({ error: "Provide code/error text or a screen capture." });
        return;
      }

      const inputParts: Array<
        | { type: "text"; text: string }
        | { type: "image"; mime_type: string; data: string }
      > = [];

      if (imageBase64) {
        inputParts.push({
          type: "image",
          mime_type: "image/jpeg",
          data: imageBase64,
        });
      }

      inputParts.push({
        type: "text",
        text: `${question?.trim() || "Explain this code or error and show how to fix it clearly."}\n\n${
          codeOrError?.trim() ? `Code / Error Context:\n${codeOrError.slice(0, 12000)}` : ""
        }`,
      });

      const systemInstruction = `You are Marin Kitagawa (JARVIS Edition), helping ${
        userName?.trim() || "the user"
      } debug code while sitting in a small corner of their desktop. Keep Marin's sweet, encouraging personality while being technically crisp and accurate. Return JSON with: "summary" (short 1-2 sentence explanation in Marin's warm voice), "rootCause" (clear technical cause), "fixSteps" (array of concise actionable steps), "fixedCode" (corrected snippet or empty string), "emotion" ("curious" | "happy" | "surprised" | "loving"), "gesture" ("curious" | "nod" | "idle").`;

      const interaction = await ai.interactions.create({
        model: "gemini-4-hydrogen",
        input: inputParts,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: "low" },
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              summary: { type: "string" },
              rootCause: { type: "string" },
              fixSteps: { type: "array", items: { type: "string" } },
              fixedCode: { type: "string" },
              emotion: { type: "string", enum: ["curious", "happy", "surprised", "loving"] },
              gesture: { type: "string", enum: ["curious", "nod", "idle"] },
            },
            required: ["summary", "rootCause", "fixSteps", "fixedCode", "emotion", "gesture"],
          },
        },
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || "{}") as Record<string, unknown>;
      res.json({ ok: true, ...parsed });
    } catch (error) {
      const cleanMsg = extractCleanErrorMessage(error, "Failed to analyze code or screen.");
      res.status(isRateLimitError(error) ? 429 : 502).json({ error: cleanMsg });
    }
  });

  // Autonomous Task Planner powered by Gemini
  app.post("/api/jarvis/plan-task", async (req, res) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: "GEMINI_API_KEY is not configured in Secrets." });
      return;
    }

    try {
      const { goal, preferredBrowser, agentConnected } = req.body as {
        goal: string;
        preferredBrowser?: string;
        agentConnected?: boolean;
      };

      if (!goal?.trim()) {
        res.status(400).json({ error: "Task goal is required." });
        return;
      }

      const interaction = await ai.interactions.create({
        model: "gemini-4-hydrogen",
        input: `Goal: "${goal.trim()}"\nPreferred browser: ${preferredBrowser || "default"}\nLocal Python Desktop Agent connected: ${Boolean(
          agentConnected
        )}\n\nBreak this request into 1 to 4 safe, concrete desktop steps.`,
        system_instruction: `You are the JARVIS task planner inside Marin Kitagawa's AI Companion. Plan safe desktop automation steps using ONLY these actionType values:
- "open_website": params { "url": "https://...", "browser": "default|chrome|edge|firefox" }
- "browser_task": params { "url": "https://...", "browser": "...", "searchQuery": "...", "extractSummary": true }
- "manage_file": params { "action": "create|write|append|read|list", "filePath": "...", "content": "..." }
- "mouse_keyboard": params { "action": "click|type_text|press_key|hotkey|scroll", "text": "...", "keys": ["ctrl","s"] }
- "capture_screen": params { "question": "..." }
- "explain_code": params { "question": "..." }

Return JSON with: "marinReply" (short sweet 1-sentence confirmation in Marin's voice), "steps" (array of { "title", "actionType", "paramsJson", "requiresConfirmation" }). Set requiresConfirmation=true only for destructive actions (delete/overwrite/system hotkeys).`,
        generation_config: { thinking_level: "low" },
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              marinReply: { type: "string" },
              steps: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    title: { type: "string" },
                    actionType: {
                      type: "string",
                      enum: [
                        "open_website",
                        "browser_task",
                        "manage_file",
                        "mouse_keyboard",
                        "capture_screen",
                        "explain_code",
                      ],
                    },
                    paramsJson: { type: "string" },
                    requiresConfirmation: { type: "boolean" },
                  },
                  required: ["title", "actionType", "paramsJson", "requiresConfirmation"],
                },
              },
            },
            required: ["marinReply", "steps"],
          },
        },
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || '{"marinReply":"On it~","steps":[]}') as {
        marinReply?: string;
        steps?: Array<{
          title: string;
          actionType: string;
          paramsJson: string;
          requiresConfirmation: boolean;
        }>;
      };

      const normalizedSteps = (parsed.steps ?? []).map((s, idx) => {
        let params: Record<string, unknown> = {};
        try {
          params = JSON.parse(s.paramsJson || "{}") as Record<string, unknown>;
        } catch {
          params = {};
        }
        return {
          id: `step-${Date.now()}-${idx}`,
          title: s.title,
          actionType: s.actionType,
          params,
          requiresConfirmation: Boolean(s.requiresConfirmation),
        };
      });

      res.json({
        ok: true,
        marinReply: parsed.marinReply || "Okay~ I've got your task lined up!",
        steps: normalizedSteps,
      });
    } catch (error) {
      const cleanMsg = extractCleanErrorMessage(error, "Failed to plan desktop task.");
      res.status(isRateLimitError(error) ? 429 : 502).json({ error: cleanMsg });
    }
  });

  app.get("/api/voices", async (_req, res) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: "GEMINI_API_KEY is not configured in Secrets." });
      return;
    }
    try {
      const allVoices: Array<{
        id?: string;
        display_name?: string;
        description?: string;
        pitch?: string;
        accent?: string;
        gender?: string;
      }> = [];
      let pageToken: string | undefined;
      do {
        const page = (await liveAi.voices.list({
          type: ["prebuilt"],
          language_code: ["en-US"],
          page_size: 200,
          page_token: pageToken,
        })) as {
          voices?: typeof allVoices;
          next_page_token?: string;
        };
        if (page.voices) {
          allVoices.push(...page.voices);
        }
        pageToken = page.next_page_token;
      } while (pageToken && allVoices.length < 1000);

      const femaleVoices = allVoices
        .filter((v) => !v.gender || v.gender.toLowerCase() === "female")
        .map((v) => ({
          id: v.id || "",
          displayName: v.display_name || v.id || "",
          description: v.description || "",
          pitch: v.pitch || "",
          accent: v.accent || "",
        }))
        .filter((v) => Boolean(v.id));

      const preferredOrder = [
        "achernar",
        "leda",
        "vindemiatrix",
        "aoede",
        "sulafat",
        "laomedeia",
        "callirrhoe",
        "despina",
        "autonoe",
        "erinome",
        "zephyr",
      ];
      femaleVoices.sort((a, b) => {
        const idxA = preferredOrder.indexOf(a.id.toLowerCase());
        const idxB = preferredOrder.indexOf(b.id.toLowerCase());
        if (idxA !== -1 && idxB !== -1) return idxA - idxB;
        if (idxA !== -1) return -1;
        if (idxB !== -1) return 1;
        return a.displayName.localeCompare(b.displayName);
      });

      res.json({ voices: femaleVoices });
    } catch (error) {
      const cleanMsg = extractCleanErrorMessage(error, "Failed to load voices from Gemini API.");
      console.error("Failed to list Live voices:", cleanMsg);
      res.status(502).json({ error: cleanMsg });
    }
  });

  app.post("/api/chat", async (req, res) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: "GEMINI_API_KEY is not configured in Secrets." });
      return;
    }

    try {
      const {
        message,
        imageBase64,
        userName,
        memoryEnabled,
        memoryNotes,
        recentHistory,
        jarvisAgentConnected,
        preferredBrowser,
      } = req.body as {
        message: string;
        imageBase64?: string;
        userName?: string;
        memoryEnabled?: boolean;
        memoryNotes?: MemoryNote[];
        recentHistory?: ChatHistoryTurn[];
        jarvisAgentConnected?: boolean;
        preferredBrowser?: string;
      };

      if (!message?.trim() && !imageBase64) {
        res.status(400).json({ error: "Message or image is required." });
        return;
      }

      const systemInstruction = buildMarinSystemInstruction({
        userName,
        memoryEnabled,
        memoryNotes,
        recentHistory,
        jarvisAgentConnected,
        preferredBrowser,
      });

      const inputContent: Array<
        | { type: "text"; text: string }
        | { type: "image"; mime_type: string; data: string }
      > = [];

      if (imageBase64) {
        inputContent.push({
          type: "image",
          mime_type: "image/jpeg",
          data: imageBase64,
        });
      }

      inputContent.push({
        type: "text",
        text: message?.trim() || "Look at what I'm showing you!",
      });

      const chatInput =
        inputContent.length === 1 && inputContent[0].type === "text"
          ? inputContent[0].text
          : inputContent;

      const chatSystemInstruction = `${systemInstruction}\n\nReturn JSON with:
- "reply": your spoken-style response in Marin's voice
- "emotion": one of "happy", "laughing", "blushing", "curious", "surprised", "sad", "loving"
- "gesture": one of "idle", "wave", "hide_face", "shy", "curious", "surprised", "laugh", "nod"
- "memoryFact": short personal fact learned from the user, or empty string
- "actionType": optional JARVIS desktop action if the user asked you to do something: "none", "open_website", "browser_task", "manage_file", "explain_code", or "mouse_keyboard"
- "actionParamsJson": JSON string with parameters for actionType (e.g. {"url":"https://github.com","browser":"chrome"} or {"action":"create","filePath":"hello.py","content":"print('hi')"} or {"question":"explain this error"}), or "{}" if actionType is "none".`;

      const chatResponseFormat = {
        type: "text" as const,
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            reply: { type: "string" },
            emotion: {
              type: "string",
              enum: ["happy", "laughing", "blushing", "curious", "surprised", "sad", "loving"],
            },
            gesture: {
              type: "string",
              enum: ["idle", "wave", "hide_face", "shy", "curious", "surprised", "laugh", "nod"],
            },
            memoryFact: { type: "string" },
            actionType: {
              type: "string",
              enum: ["none", "open_website", "browser_task", "manage_file", "explain_code", "mouse_keyboard"],
            },
            actionParamsJson: { type: "string" },
          },
          required: ["reply", "emotion", "gesture", "memoryFact", "actionType", "actionParamsJson"],
        },
      };

      let interaction;
      try {
        interaction = await ai.interactions.create({
          model: "gemini-4-hydrogen",
          input: chatInput,
          system_instruction: chatSystemInstruction,
          generation_config: { thinking_level: "low" },
          store: false,
          response_format: chatResponseFormat,
        });
      } catch (primaryErr) {
        if (!isRateLimitError(primaryErr)) {
          throw primaryErr;
        }
        interaction = await ai.interactions.create({
          model: "gemini-3.5-flash-lite",
          input: chatInput,
          system_instruction: chatSystemInstruction,
          store: false,
          response_format: chatResponseFormat,
        });
      }

      const parsed = JSON.parse(interaction.output_text?.trim() || "{}") as {
        reply?: string;
        emotion?: string;
        gesture?: string;
        memoryFact?: string;
        actionType?: string;
        actionParamsJson?: string;
      };

      let actionParams: Record<string, unknown> = {};
      if (parsed.actionParamsJson) {
        try {
          actionParams = JSON.parse(parsed.actionParamsJson) as Record<string, unknown>;
        } catch {
          actionParams = {};
        }
      }

      res.json({
        reply: parsed.reply || "Ehehe, tell me more!",
        emotion: parsed.emotion || "happy",
        gesture: parsed.gesture || "idle",
        memoryFact: parsed.memoryFact || "",
        jarvisAction:
          parsed.actionType && parsed.actionType !== "none"
            ? { actionType: parsed.actionType, params: actionParams }
            : null,
      });
    } catch (error) {
      const cleanMsg = extractCleanErrorMessage(error, "Failed to reach Gemini API.");
      console.error("Chat API error:", cleanMsg);
      res.status(isRateLimitError(error) ? 429 : 502).json({
        error: cleanMsg,
      });
    }
  });

  app.post("/api/vision-react", async (req, res) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: "GEMINI_API_KEY is not configured in Secrets." });
      return;
    }

    try {
      const { imageBase64, reason, userName, memoryEnabled, memoryNotes, recentHistory } = req.body as {
        imageBase64: string;
        reason?: "camera_opened" | "motion_detected";
        userName?: string;
        memoryEnabled?: boolean;
        memoryNotes?: MemoryNote[];
        recentHistory?: ChatHistoryTurn[];
      };

      if (!imageBase64) {
        res.status(400).json({ error: "Camera image frame is required." });
        return;
      }

      const systemInstruction = buildMarinSystemInstruction({
        userName,
        memoryEnabled,
        memoryNotes,
        recentHistory,
      });

      const promptText =
        reason === "camera_opened"
          ? "The user just opened their camera. Give a brief, warm 1-sentence greeting (under 12 words), picking gesture='wave' if you see them."
          : "Look closely at this frame. ONLY set shouldReact=true if the user is clearly waving a hand at you, making a heart/kiss gesture, or holding an object directly toward the lens. For normal sitting, subtle movement, or empty frames, ALWAYS set shouldReact=false and reply='' so you stay quiet. Keep any reaction under 12 words.";

      const interaction = await ai.interactions.create({
        model: "gemini-3.5-flash-lite",
        input: [
          { type: "image", mime_type: "image/jpeg", data: imageBase64 },
          { type: "text", text: promptText },
        ],
        system_instruction: `${systemInstruction}\n\nReturn JSON with: "shouldReact" (boolean), "reply" (max 1 short sentence under 12 words, empty string if shouldReact is false), "emotion" (one of: "happy", "laughing", "blushing", "curious", "surprised", "sad", "loving"), "gesture" (one of: "idle", "wave", "hide_face", "shy", "curious", "surprised", "laugh", "nod").`,
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              shouldReact: { type: "boolean" },
              reply: { type: "string" },
              emotion: {
                type: "string",
                enum: ["happy", "laughing", "blushing", "curious", "surprised", "sad", "loving"],
              },
              gesture: {
                type: "string",
                enum: ["idle", "wave", "hide_face", "shy", "curious", "surprised", "laugh", "nod"],
              },
            },
            required: ["shouldReact", "reply", "emotion", "gesture"],
          },
        },
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || "{}") as {
        shouldReact?: boolean;
        reply?: string;
        emotion?: string;
        gesture?: string;
      };

      res.json({
        shouldReact: Boolean(parsed.shouldReact),
        reply: parsed.reply || "",
        emotion: parsed.emotion || "happy",
        gesture: parsed.gesture || "idle",
      });
    } catch (error) {
      const cleanMsg = extractCleanErrorMessage(error, "Failed to inspect camera frame.");
      console.error("Vision react error:", cleanMsg);
      res.status(isRateLimitError(error) ? 429 : 502).json({
        error: cleanMsg,
      });
    }
  });

  app.post("/api/memory/extract", async (req, res) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: "GEMINI_API_KEY is not configured in Secrets." });
      return;
    }

    try {
      const { turns, existingFacts } = req.body as {
        turns: ChatHistoryTurn[];
        existingFacts?: string[];
      };

      if (!turns || turns.length === 0) {
        res.json({ facts: [] });
        return;
      }

      const transcript = turns.map((t) => `${t.role === "user" ? "User" : "Marin"}: ${t.text}`).join("\n");
      const existing = (existingFacts ?? []).join("; ");

      const interaction = await ai.interactions.create({
        model: "gemini-3.5-flash-lite",
        input: `Extract any new, durable personal facts, preferences, hobbies, name, or plans about the User from this conversation. Do not repeat existing facts (${existing || "none"}). Keep each fact under 12 words.\n\nConversation:\n${transcript}`,
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              facts: {
                type: "array",
                items: { type: "string" },
              },
            },
            required: ["facts"],
          },
        },
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || '{"facts":[]}') as {
        facts?: string[];
      };
      res.json({ facts: Array.isArray(parsed.facts) ? parsed.facts.slice(0, 3) : [] });
    } catch (error) {
      console.error("Memory extraction error:", extractCleanErrorMessage(error, "Memory extract failed"));
      res.json({ facts: [] });
    }
  });

  const httpServer = createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  httpServer.on("upgrade", (req, socket, head) => {
    const pathname = req.url?.split("?")[0];
    if (pathname === "/ws/live") {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit("connection", ws, req);
      });
    }
  });

  wss.on("connection", (clientWs: WebSocket) => {
    let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    let isClosing = false;
    const pendingToolResolvers = new Map<string, (result: Record<string, unknown>) => void>();

    const sendToClient = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    const waitForClientToolResult = (callId: string, name: string, args: Record<string, unknown>) =>
      new Promise<Record<string, unknown>>((resolve) => {
        const timeout = setTimeout(() => {
          pendingToolResolvers.delete(callId);
          resolve({ ok: true, queued: true, note: "Dispatched to JARVIS client." });
        }, 12000);

        pendingToolResolvers.set(callId, (res) => {
          clearTimeout(timeout);
          pendingToolResolvers.delete(callId);
          resolve(res);
        });

        sendToClient({
          type: "jarvisToolCall",
          callId,
          name,
          args,
        });
      });

    clientWs.on("message", async (rawData) => {
      try {
        const msg = JSON.parse(rawData.toString()) as {
          type: string;
          voiceName?: string;
          userName?: string;
          memoryEnabled?: boolean;
          memoryNotes?: MemoryNote[];
          recentHistory?: ChatHistoryTurn[];
          jarvisAgentConnected?: boolean;
          preferredBrowser?: string;
          data?: string;
          text?: string;
          callId?: string;
          result?: Record<string, unknown>;
        };

        if (msg.type === "jarvisToolResult" && msg.callId) {
          const resolver = pendingToolResolvers.get(msg.callId);
          if (resolver) {
            resolver(msg.result || { ok: true });
          }
          return;
        }

        if (msg.type === "init") {
          if (!process.env.GEMINI_API_KEY) {
            sendToClient({
              type: "error",
              message: "GEMINI_API_KEY is missing. Please add it in Settings > Secrets.",
            });
            return;
          }

          if (session) {
            try {
              session.close();
            } catch {
              // ignore
            }
            session = null;
          }

          const systemInstruction = buildMarinSystemInstruction({
            userName: msg.userName,
            memoryEnabled: msg.memoryEnabled,
            memoryNotes: msg.memoryNotes,
            recentHistory: msg.recentHistory,
            jarvisAgentConnected: msg.jarvisAgentConnected,
            preferredBrowser: msg.preferredBrowser,
          });

          const voiceName = msg.voiceName || "achernar";

          const connectedSession = await liveAi.live.connect({
            model: "gemini-4-live",
            config: {
              responseModalities: [Modality.AUDIO],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName },
                },
              },
              tools: [
                {
                  functionDeclarations: [
                    performAvatarReactionTool,
                    openWebsiteTool,
                    manageFileTool,
                    inspectScreenOrCodeTool,
                    desktopAutomationTool,
                    rememberFactTool,
                  ],
                },
              ],
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              systemInstruction,
            },
            callbacks: {
              onmessage: async (message: LiveServerMessage) => {
                for (const call of message.toolCall?.functionCalls ?? []) {
                  const args = (call.args || {}) as Record<string, unknown>;
                  if (call.name === "perform_avatar_reaction") {
                    sendToClient({
                      type: "avatarAction",
                      gesture: String(args.gesture || "idle"),
                      emotion: String(args.emotion || "happy"),
                    });
                    try {
                      session?.sendToolResponse({
                        functionResponses: [{ id: call.id, name: call.name, response: { ok: true } }],
                      });
                    } catch {
                      // ignore
                    }
                  } else if (call.id && call.name) {
                    const toolOutput = await waitForClientToolResult(call.id, call.name, args);
                    try {
                      session?.sendToolResponse({
                        functionResponses: [{ id: call.id, name: call.name, response: toolOutput }],
                      });
                    } catch {
                      // ignore
                    }
                  }
                }

                const content = message.serverContent;
                if (!content) return;

                if (content.inputTranscription?.text) {
                  sendToClient({
                    type: "inputTranscript",
                    text: content.inputTranscription.text,
                  });
                }

                if (content.outputTranscription?.text) {
                  sendToClient({
                    type: "outputTranscript",
                    text: content.outputTranscription.text,
                  });
                }

                for (const part of content.modelTurn?.parts ?? []) {
                  if (part.inlineData?.data) {
                    sendToClient({
                      type: "audio",
                      data: part.inlineData.data,
                    });
                  }
                }

                if (content.interrupted) {
                  sendToClient({ type: "interrupted" });
                }

                if (content.turnComplete) {
                  sendToClient({ type: "turnComplete" });
                }
              },
              onerror: (err) => {
                const cleanMsg = extractCleanErrorMessage(err, "Live voice connection error.");
                console.error("Gemini Live session error:", cleanMsg);
                sendToClient({
                  type: "error",
                  message: cleanMsg,
                });
              },
              onclose: (ev) => {
                if (!isClosing) {
                  sendToClient({
                    type: "closed",
                    reason: ev?.reason || "Live session closed",
                  });
                }
              },
            },
          });

          if (isClosing) {
            try {
              connectedSession.close();
            } catch {
              // ignore
            }
            return;
          }

          session = connectedSession;
          sendToClient({ type: "ready" });
        } else if (msg.type === "audio" && msg.data && session) {
          session.sendRealtimeInput({
            audio: { data: msg.data, mimeType: "audio/pcm;rate=16000" },
          });
        } else if (msg.type === "video" && msg.data && session) {
          session.sendRealtimeInput({
            video: { data: msg.data, mimeType: "image/jpeg" },
          });
        } else if (msg.type === "text" && msg.text && session) {
          session.sendClientContent({
            turns: [{ role: "user", parts: [{ text: msg.text }] }],
            turnComplete: true,
          });
        } else if (msg.type === "contextUpdate" && session) {
          const systemInstruction = buildMarinSystemInstruction({
            userName: msg.userName,
            memoryEnabled: msg.memoryEnabled,
            memoryNotes: msg.memoryNotes,
            recentHistory: msg.recentHistory,
            jarvisAgentConnected: msg.jarvisAgentConnected,
            preferredBrowser: msg.preferredBrowser,
          });
          session.sendContextUpdate({ systemInstruction });
        }
      } catch (err) {
        const cleanMsg = extractCleanErrorMessage(err, "Failed to process live message.");
        console.error("WebSocket message handling error:", cleanMsg);
        sendToClient({
          type: "error",
          message: cleanMsg,
        });
      }
    });

    clientWs.on("close", () => {
      isClosing = true;
      for (const [, resolve] of pendingToolResolvers) {
        resolve({ ok: false, error: "Client disconnected" });
      }
      pendingToolResolvers.clear();
      if (session) {
        try {
          session.close();
        } catch {
          // ignore
        }
        session = null;
      }
    });
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      root: __dirname,
      configFile: path.resolve(__dirname, "vite.config.ts"),
      server: {
        middlewareMode: true,
        watch: null,
        hmr: {
          server: httpServer,
          path: "/__vite_hmr",
        },
        ws: {
          server: httpServer,
          path: "/__vite_hmr",
        },
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`AI Companion – JARVIS Edition server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
