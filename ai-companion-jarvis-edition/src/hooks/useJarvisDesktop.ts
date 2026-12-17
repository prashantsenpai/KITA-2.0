import { useCallback, useEffect, useRef, useState } from "react";
import type {
  AvatarEmotion,
  AvatarGesture,
  CompanionSettings,
  JarvisActionRequest,
  JarvisAgentCapabilities,
  JarvisCodeExplanation,
  JarvisPendingConfirmation,
  JarvisTaskLogItem,
  JarvisWorkspaceFile,
} from "../types";
import {
  classifyDesktopActionRisk,
  formatAgentBaseUrl,
  normalizeSafeHttpUrl,
} from "../utils/jarvisTools";
import { apiUrl } from "../utils/backendUrl";

const TASK_LOG_STORAGE_KEY = "jarvis_marin_task_logs_v1";
const AGENT_OPT_IN_STORAGE_KEY = "jarvis_agent_paired_v1";

interface UseJarvisDesktopOptions {
  settings: CompanionSettings;
  onMarinSpeakText?: (text: string, emotion?: AvatarEmotion, gesture?: AvatarGesture) => void;
}

export function useJarvisDesktop({
  settings,
  onMarinSpeakText,
}: UseJarvisDesktopOptions) {
  const [agentConnected, setAgentConnected] = useState(false);
  const [agentCapabilities, setAgentCapabilities] = useState<JarvisAgentCapabilities | null>(null);
  const [checkingAgent, setCheckingAgent] = useState(false);
  const [screenShareActive, setScreenShareActive] = useState(false);
  const [isPlanning, setIsPlanning] = useState(false);
  const [isExplaining, setIsExplaining] = useState(false);
  const [workspaceFiles, setWorkspaceFiles] = useState<JarvisWorkspaceFile[]>([]);
  const [codeExplanation, setCodeExplanation] = useState<JarvisCodeExplanation | null>(null);
  const [pendingConfirmation, setPendingConfirmation] =
    useState<JarvisPendingConfirmation | null>(null);

  const [taskLogs, setTaskLogs] = useState<JarvisTaskLogItem[]>(() => {
    try {
      const raw = localStorage.getItem(TASK_LOG_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as JarvisTaskLogItem[]) : [];
    } catch {
      return [];
    }
  });

  const screenVideoRef = useRef<HTMLVideoElement | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const screenCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const agentConnectedRef = useRef(agentConnected);
  agentConnectedRef.current = agentConnected;
  const onMarinSpeakTextRef = useRef(onMarinSpeakText);
  onMarinSpeakTextRef.current = onMarinSpeakText;

  useEffect(() => {
    try {
      localStorage.setItem(TASK_LOG_STORAGE_KEY, JSON.stringify(taskLogs.slice(0, 30)));
    } catch {
      // ignore storage quota
    }
  }, [taskLogs]);

  const appendTaskLog = useCallback(
    (entry: Omit<JarvisTaskLogItem, "id" | "timestamp">) => {
      const item: JarvisTaskLogItem = {
        ...entry,
        id: `jtask-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: Date.now(),
      };
      setTaskLogs((prev) => [item, ...prev.slice(0, 29)]);
      return item;
    },
    []
  );

  const checkAgentHealth = useCallback(async () => {
    const baseUrl = formatAgentBaseUrl(settingsRef.current.jarvisAgentUrl);
    setCheckingAgent(true);
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 1600);
      const res = await fetch(`${baseUrl}/health`, { signal: controller.signal });
      window.clearTimeout(timer);
      if (!res.ok) {
        setAgentConnected(false);
        setAgentCapabilities(null);
        return false;
      }
      const data = (await res.json()) as {
        ok?: boolean;
        capabilities?: JarvisAgentCapabilities;
      };
      const ok = Boolean(data.ok);
      setAgentConnected(ok);
      setAgentCapabilities(data.capabilities ?? null);
      if (ok) {
        try {
          localStorage.setItem(AGENT_OPT_IN_STORAGE_KEY, "true");
        } catch {
          // ignore
        }
      }
      return ok;
    } catch {
      setAgentConnected(false);
      setAgentCapabilities(null);
      return false;
    } finally {
      setCheckingAgent(false);
    }
  }, []);

  const refreshWorkspaceFiles = useCallback(async () => {
    try {
      const res = await fetch(apiUrl("/api/jarvis/workspace/files"));
      if (!res.ok) return;
      const data = (await res.json()) as { files?: JarvisWorkspaceFile[] };
      if (Array.isArray(data.files)) {
        setWorkspaceFiles(data.files);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    const params = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
    const hasPairingParam = Boolean(params?.get("agentToken") || params?.get("agentUrl"));
    let optedIn = false;
    try {
      optedIn = localStorage.getItem(AGENT_OPT_IN_STORAGE_KEY) === "true";
    } catch {
      optedIn = false;
    }
    if (hasPairingParam || optedIn || Boolean(settingsRef.current.jarvisAgentToken?.trim())) {
      void checkAgentHealth();
    }
    void refreshWorkspaceFiles();
  }, [checkAgentHealth, refreshWorkspaceFiles]);

  const stopScreenShare = useCallback(() => {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }
    if (screenVideoRef.current) {
      screenVideoRef.current.srcObject = null;
    }
    setScreenShareActive(false);
  }, []);

  const startScreenShare = useCallback(async () => {
    try {
      if (!navigator.mediaDevices?.getDisplayMedia) {
        appendTaskLog({
          title: "Screen Share",
          actionType: "capture_screen",
          status: "failed",
          summary: "Browser screen capture is unavailable here. Use the Python Desktop Agent for native screen capture.",
          source: "browser",
        });
        return false;
      }
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
      screenStreamRef.current = stream;
      const [track] = stream.getVideoTracks();
      if (track) {
        track.onended = () => {
          stopScreenShare();
        };
      }
      if (!screenVideoRef.current) {
        const video = document.createElement("video");
        video.muted = true;
        video.playsInline = true;
        screenVideoRef.current = video;
      }
      screenVideoRef.current.srcObject = stream;
      await screenVideoRef.current.play().catch(() => {});
      setScreenShareActive(true);
      appendTaskLog({
        title: "Screen Watch Active",
        actionType: "capture_screen",
        status: "completed",
        summary: "Marin can now inspect your shared coding window or browser.",
        source: "browser",
      });
      return true;
    } catch {
      return false;
    }
  }, [appendTaskLog, stopScreenShare]);

  const toggleScreenShare = useCallback(() => {
    if (screenShareActive) {
      stopScreenShare();
    } else {
      void startScreenShare();
    }
  }, [screenShareActive, startScreenShare, stopScreenShare]);

  const captureBrowserScreenBase64 = useCallback((): string | null => {
    const video = screenVideoRef.current;
    if (!video || video.readyState < 2 || video.videoWidth === 0) return null;
    if (!screenCanvasRef.current) {
      screenCanvasRef.current = document.createElement("canvas");
    }
    const canvas = screenCanvasRef.current;
    const maxW = 1280;
    const scale = Math.min(1, maxW / video.videoWidth);
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.78);
    return dataUrl.split(",")[1] || null;
  }, []);

  const explainCodeOrScreen = useCallback(
    async (options: { codeOrError?: string; question?: string; captureScreen?: boolean }) => {
      setIsExplaining(true);
      try {
        let imageBase64: string | undefined;

        if (options.captureScreen) {
          const browserFrame = captureBrowserScreenBase64();
          if (browserFrame) {
            imageBase64 = browserFrame;
          } else if (agentConnectedRef.current && settingsRef.current.jarvisAgentToken) {
            const baseUrl = formatAgentBaseUrl(settingsRef.current.jarvisAgentUrl);
            const agentRes = await fetch(`${baseUrl}/screen`, {
              headers: { "X-Jarvis-Token": settingsRef.current.jarvisAgentToken },
            });
            if (agentRes.ok) {
              const screenData = (await agentRes.json()) as { ok?: boolean; imageBase64?: string };
              if (screenData.ok && screenData.imageBase64) {
                imageBase64 = screenData.imageBase64;
              }
            }
          }
        }

        const res = await fetch(apiUrl("/api/jarvis/explain-code"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            codeOrError: options.codeOrError || "",
            question: options.question || "",
            imageBase64,
            userName: settingsRef.current.userName,
          }),
        });

        const data = (await res.json()) as JarvisCodeExplanation & { ok?: boolean; error?: string };
        if (!res.ok) {
          throw new Error(data.error || "Could not analyze code or error.");
        }

        setCodeExplanation(data);
        onMarinSpeakTextRef.current?.(
          data.summary,
          data.emotion || "curious",
          data.gesture || "curious"
        );
        appendTaskLog({
          title: "Code & Error Analysis",
          actionType: "explain_code",
          status: "completed",
          summary: data.summary,
          source: imageBase64 && !captureBrowserScreenBase64() ? "python-agent" : "workspace",
        });
        return { ok: true, explanation: data };
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Failed to explain code.";
        appendTaskLog({
          title: "Code Analysis",
          actionType: "explain_code",
          status: "failed",
          summary: msg,
          source: "workspace",
        });
        return { ok: false, error: msg };
      } finally {
        setIsExplaining(false);
      }
    },
    [appendTaskLog, captureBrowserScreenBase64]
  );

  const executeJarvisAction = useCallback(
    async (request: JarvisActionRequest, confirmed = false): Promise<Record<string, unknown>> => {
      const { actionType, params, goal } = request;
      const risk = classifyDesktopActionRisk(actionType, params);

      if (risk.requiresConfirmation && !confirmed) {
        const pending: JarvisPendingConfirmation = {
          id: `confirm-${Date.now()}`,
          reason: risk.reason,
          request,
        };
        setPendingConfirmation(pending);
        appendTaskLog({
          title: goal || actionType,
          actionType,
          status: "awaiting_confirmation",
          summary: risk.reason,
          source: agentConnectedRef.current ? "python-agent" : "workspace",
        });
        return { ok: false, awaitingConfirmation: true, reason: risk.reason };
      }

      // 1. Try paired Local Python Desktop Agent first when available
      if (agentConnectedRef.current && settingsRef.current.jarvisAgentToken) {
        try {
          const baseUrl = formatAgentBaseUrl(settingsRef.current.jarvisAgentUrl);
          const mergedParams = {
            browser: settingsRef.current.preferredBrowser,
            ...params,
          };

          if (actionType === "explain_code" || actionType === "capture_screen") {
            return await explainCodeOrScreen({
              codeOrError: String(params.codeOrError || ""),
              question: String(params.question || ""),
              captureScreen: true,
            });
          }

          const res = await fetch(`${baseUrl}/execute`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-Jarvis-Token": settingsRef.current.jarvisAgentToken,
            },
            body: JSON.stringify({
              actionType,
              params: mergedParams,
              confirmed,
              goal: goal || actionType,
            }),
          });
          const data = (await res.json()) as Record<string, unknown>;
          if (data.requiresConfirmation && !confirmed) {
            setPendingConfirmation({
              id: `confirm-${Date.now()}`,
              reason: String(data.reason || "Desktop action needs confirmation."),
              request,
            });
            return data;
          }

          appendTaskLog({
            title: goal || actionType,
            actionType,
            status: data.ok ? "completed" : "failed",
            summary: String(data.summary || data.error || "Executed via Python Desktop Agent"),
            source: "python-agent",
          });
          return data;
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Python agent unreachable.";
          appendTaskLog({
            title: goal || actionType,
            actionType,
            status: "failed",
            summary: msg,
            source: "python-agent",
          });
        }
      }

      // 2. Fallback / Browser & Sandboxed Workspace Mode
      if (actionType === "open_website" || actionType === "browser_task") {
        const check = normalizeSafeHttpUrl(String(params.url || ""));
        if (!check.ok) {
          appendTaskLog({
            title: "Open Website",
            actionType,
            status: "failed",
            summary: check.error,
            source: "browser",
          });
          return { ok: false, error: check.error };
        }
        const anchor = document.createElement("a");
        anchor.href = check.url;
        anchor.target = "_blank";
        anchor.rel = "noopener noreferrer";
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();

        const summary = `Opened ${check.url} (${settingsRef.current.preferredBrowser} / browser tab).`;
        appendTaskLog({
          title: `Open ${new URL(check.url).hostname}`,
          actionType,
          status: "completed",
          summary,
          source: "browser",
        });
        return { ok: true, url: check.url, summary };
      }

      if (actionType === "manage_file") {
        const act = String(params.action || "read");
        const filePath = String(params.filePath || "").replace(/^Desktop[/\\]/i, "");
        const content = String(params.content || "");
        if (act === "list") {
          await refreshWorkspaceFiles();
          const summary = `Listed workspace files.`;
          appendTaskLog({
            title: "List Workspace Files",
            actionType,
            status: "completed",
            summary,
            source: "workspace",
          });
          return { ok: true, summary };
        }
        const res = await fetch(apiUrl("/api/jarvis/workspace/file"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: act, filePath, content }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          path?: string;
          content?: string;
          error?: string;
        };
        await refreshWorkspaceFiles();
        const summary = data.ok
          ? `${act === "read" ? "Read" : act === "delete" ? "Deleted" : "Saved"} ${data.path || filePath} in workspace.`
          : data.error || "File action failed.";
        appendTaskLog({
          title: `File: ${filePath || "workspace"}`,
          actionType,
          status: data.ok ? "completed" : "failed",
          summary,
          source: "workspace",
        });
        return { ...data, summary };
      }

      if (actionType === "explain_code" || actionType === "capture_screen") {
        return await explainCodeOrScreen({
          codeOrError: String(params.codeOrError || ""),
          question: String(params.question || ""),
          captureScreen: true,
        });
      }

      const fallbackMsg =
        "Mouse/keyboard automation requires the local Python Desktop Agent running on 127.0.0.1:8765. Download the JARVIS Desktop Kit from Settings or the Showcase page.";
      appendTaskLog({
        title: goal || actionType,
        actionType,
        status: "failed",
        summary: fallbackMsg,
        source: "browser",
      });
      return { ok: false, error: fallbackMsg };
    },
    [appendTaskLog, explainCodeOrScreen, refreshWorkspaceFiles]
  );

  const confirmPendingAction = useCallback(async () => {
    if (!pendingConfirmation) return;
    const req = pendingConfirmation.request;
    setPendingConfirmation(null);
    await executeJarvisAction(req, true);
  }, [executeJarvisAction, pendingConfirmation]);

  const cancelPendingAction = useCallback(() => {
    if (!pendingConfirmation) return;
    appendTaskLog({
      title: pendingConfirmation.request.goal || pendingConfirmation.request.actionType,
      actionType: pendingConfirmation.request.actionType,
      status: "failed",
      summary: "Cancelled by user.",
      source: "browser",
    });
    setPendingConfirmation(null);
  }, [appendTaskLog, pendingConfirmation]);

  const runAutonomousGoal = useCallback(
    async (goal: string) => {
      const cleanGoal = goal.trim();
      if (!cleanGoal) return null;
      setIsPlanning(true);
      try {
        const res = await fetch(apiUrl("/api/jarvis/plan-task"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            goal: cleanGoal,
            preferredBrowser: settingsRef.current.preferredBrowser,
            agentConnected: agentConnectedRef.current,
          }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          marinReply?: string;
          steps?: Array<{
            id: string;
            title: string;
            actionType: JarvisActionRequest["actionType"];
            params: Record<string, unknown>;
            requiresConfirmation: boolean;
          }>;
          error?: string;
        };

        if (!res.ok) {
          throw new Error(data.error || "Could not plan task.");
        }

        if (data.marinReply) {
          onMarinSpeakTextRef.current?.(data.marinReply, "happy", "nod");
        }

        for (const step of data.steps ?? []) {
          const result = await executeJarvisAction({
            actionType: step.actionType,
            params: step.params,
            goal: step.title,
          });
          if (result.awaitingConfirmation) {
            break;
          }
        }
        return data;
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Task execution failed.";
        appendTaskLog({
          title: cleanGoal,
          actionType: "autonomous_task",
          status: "failed",
          summary: msg,
          source: "browser",
        });
        return null;
      } finally {
        setIsPlanning(false);
      }
    },
    [appendTaskLog, executeJarvisAction]
  );

  useEffect(() => {
    return () => {
      stopScreenShare();
    };
  }, [stopScreenShare]);

  return {
    agentConnected,
    agentCapabilities,
    checkingAgent,
    checkAgentHealth,
    screenShareActive,
    toggleScreenShare,
    captureBrowserScreenBase64,
    isPlanning,
    isExplaining,
    taskLogs,
    clearTaskLogs: () => setTaskLogs([]),
    workspaceFiles,
    refreshWorkspaceFiles,
    codeExplanation,
    explainCodeOrScreen,
    executeJarvisAction,
    runAutonomousGoal,
    pendingConfirmation,
    confirmPendingAction,
    cancelPendingAction,
  };
}
