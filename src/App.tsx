import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Camera,
  CameraOff,
  ChevronDown,
  ChevronUp,
  Download,
  Maximize2,
  MessageCircle,
  Mic,
  MicOff,
  Minimize2,
  Monitor,
  PhoneOff,
  PictureInPicture2,
  RotateCcw,
  ScanEye,
  Settings,
  Smile,
  SwitchCamera,
  X,
} from "lucide-react";
import cuteLogoImg from "./assets/images/kita_cute_logo_1797429980785.jpg";
import { MarinCanvas } from "./avatar/MarinCanvas";
import { ChatDrawer } from "./components/ChatDrawer";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { SettingsModal } from "./components/SettingsModal";
import { ShowcaseLanding } from "./components/ShowcaseLanding";
import {
  getPersonalityPreset,
  isValidCuratedVoiceId,
} from "./constants/companionPresets";
import { useMarinLive } from "./hooks/useMarinLive";
import { usePWAInstall } from "./hooks/usePWAInstall";
import type {
  AvatarEmotion,
  AvatarGesture,
  ChatMessage,
  CompanionSettings,
  MemoryNote,
  ScreenWatchMode,
} from "./types";
import { openFloatingMarinPip, type PipHandle } from "./utils/pipCorner";

interface KitaDesktopBridge {
  isDesktopApp?: boolean;
  platform?: string;
  setCompactMode?: (compact: boolean) => Promise<{ compact: boolean }>;
}

function getDesktopBridge(): KitaDesktopBridge | undefined {
  if (typeof window === "undefined") return undefined;
  return (window as unknown as { kitaDesktop?: KitaDesktopBridge }).kitaDesktop;
}

const SETTINGS_STORAGE_KEY = "kita_marin_settings_v2";
const LEGACY_SETTINGS_KEY = "kita_marin_settings_v1";
const MEMORY_STORAGE_KEY = "kita_marin_memory_v1";
const CHAT_STORAGE_KEY = "kita_marin_chat_v1";

const DEFAULT_SETTINGS: CompanionSettings = {
  userName: "",
  voiceName: "achernar",
  personality: "deredere",
  memoryEnabled: true,
  showSubtitles: true,
  cameraAutoStream: true,
  autoCompactOnScreenShare: true,
  sceneTheme: "bedroom",
  gestureIntensity: 1.0,
};

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function loadSettings(): CompanionSettings {
  const v2 = loadJson<Partial<CompanionSettings> | null>(SETTINGS_STORAGE_KEY, null);
  if (v2) {
    return {
      ...DEFAULT_SETTINGS,
      ...v2,
      voiceName: isValidCuratedVoiceId(v2.voiceName) ? v2.voiceName! : DEFAULT_SETTINGS.voiceName,
      personality: v2.personality || DEFAULT_SETTINGS.personality,
      sceneTheme:
        (v2.sceneTheme as string) === "room" ? "bedroom" : v2.sceneTheme || DEFAULT_SETTINGS.sceneTheme,
    };
  }
  const v1 = loadJson<Partial<CompanionSettings & { sceneTheme: string }> | null>(
    LEGACY_SETTINGS_KEY,
    null
  );
  if (v1) {
    return {
      ...DEFAULT_SETTINGS,
      userName: v1.userName ?? "",
      memoryEnabled: v1.memoryEnabled ?? true,
      showSubtitles: v1.showSubtitles ?? true,
      cameraAutoStream: v1.cameraAutoStream ?? true,
      gestureIntensity: v1.gestureIntensity ?? 1.0,
      voiceName: isValidCuratedVoiceId(v1.voiceName) ? v1.voiceName! : "achernar",
      sceneTheme: "bedroom",
    };
  }
  return DEFAULT_SETTINGS;
}

const EMOTION_OPTIONS: Array<{
  id: AvatarEmotion;
  gesture?: AvatarGesture;
  label: string;
}> = [
  { id: "happy", gesture: "wave", label: "Wave" },
  { id: "happy", gesture: "idle", label: "Smile" },
  { id: "laughing", gesture: "laugh", label: "Laugh" },
  { id: "blushing", gesture: "hide_face", label: "Blush" },
  { id: "curious", gesture: "curious", label: "Curious" },
  { id: "surprised", gesture: "surprised", label: "Surprised" },
  { id: "sad", gesture: "idle", label: "Soft / Sad" },
];

const WATCH_MODE_OPTIONS: Array<{ id: ScreenWatchMode; label: string }> = [
  { id: "auto", label: "Auto" },
  { id: "coding", label: "Coding" },
  { id: "watching", label: "Video" },
];

interface CompanionExperienceProps {
  initialPreset?: { emotion?: AvatarEmotion; gesture?: AvatarGesture } | null;
  onClearPreset?: () => void;
  onBackToShowcase: () => void;
}

function CompanionExperience({
  initialPreset,
  onClearPreset,
  onBackToShowcase,
}: CompanionExperienceProps) {
  const { isInstallable, isInstalled, install } = usePWAInstall();
  const [settings, setSettings] = useState<CompanionSettings>(() => loadSettings());

  const [memoryNotes, setMemoryNotes] = useState<MemoryNote[]>(() =>
    loadJson<MemoryNote[]>(MEMORY_STORAGE_KEY, [])
  );

  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    const saved = loadJson<ChatMessage[]>(CHAT_STORAGE_KEY, []);
    if (saved.length > 0) return saved;
    return [
      {
        id: "welcome-1",
        role: "marin",
        text: "Heyyy! I'm so happy you're here~ Share your desktop or open tabs so I can watch videos with you or help spot bugs in your code!",
        timestamp: Date.now(),
        emotion: "happy",
      },
    ];
  });

  const [chatOpen, setChatOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [moodBarOpen, setMoodBarOpen] = useState(false);
  const [hudHidden, setHudHidden] = useState(false);
  const [isCompactCorner, setIsCompactCorner] = useState(false);
  const [isPipFloating, setIsPipFloating] = useState(false);
  const [modelUrl, setModelUrl] = useState("models/marin_kitagawa.vrm");
  const [customModelName, setCustomModelName] = useState<string | null>(null);
  const [resetCameraSignal, setResetCameraSignal] = useState(0);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const pipHandleRef = useRef<PipHandle | null>(null);

  const canFloatPip =
    typeof window !== "undefined" &&
    ("documentPictureInPicture" in window ||
      typeof HTMLVideoElement !== "undefined");

  const handleUploadModelFile = useCallback((file: File) => {
    const objectUrl = URL.createObjectURL(file);
    setModelUrl((prev) => {
      if (prev.startsWith("blob:")) URL.revokeObjectURL(prev);
      return objectUrl;
    });
    setCustomModelName(file.name);
  }, []);

  const handleResetDefaultModel = useCallback(() => {
    setModelUrl((prev) => {
      if (prev.startsWith("blob:")) URL.revokeObjectURL(prev);
      return "models/marin_kitagawa.vrm";
    });
    setCustomModelName(null);
  }, []);

  useEffect(() => {
    return () => {
      if (modelUrl.startsWith("blob:")) {
        URL.revokeObjectURL(modelUrl);
      }
    };
  }, [modelUrl]);

  useEffect(() => {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    localStorage.setItem(MEMORY_STORAGE_KEY, JSON.stringify(memoryNotes));
  }, [memoryNotes]);

  useEffect(() => {
    if (settings.memoryEnabled) {
      localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(messages.slice(-60)));
    }
  }, [messages, settings.memoryEnabled]);

  const handleUpdateSettings = useCallback((patch: Partial<CompanionSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleAddMessage = useCallback((msg: ChatMessage) => {
    setMessages((prev) => [...prev.slice(-79), msg]);
  }, []);

  const handleAddMemoryFacts = useCallback((facts: string[]) => {
    setMemoryNotes((prev) => {
      const existing = new Set(prev.map((n) => n.fact.toLowerCase()));
      const additions: MemoryNote[] = [];
      for (const f of facts) {
        const clean = f.trim();
        if (clean && !existing.has(clean.toLowerCase())) {
          existing.add(clean.toLowerCase());
          additions.push({
            id: `mem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            fact: clean,
            createdAt: new Date().toISOString(),
          });
        }
      }
      return [...prev, ...additions].slice(-30);
    });
  }, []);

  const handleScreenShareStarted = useCallback(() => {
    if (settings.autoCompactOnScreenShare) {
      setIsCompactCorner(true);
      void getDesktopBridge()?.setCompactMode?.(true);
    }
  }, [settings.autoCompactOnScreenShare]);

  const {
    connectionState,
    micActive,
    cameraActive,
    screenShareActive,
    screenWatchMode,
    setScreenWatchMode,
    isAnalyzingScreen,
    facingMode,
    isSpeaking,
    isTypingReply,
    emotion,
    gesture,
    triggerGesture,
    liveSubtitle,
    errorMessage,
    setErrorMessage,
    mouthOpenRef,
    vowelWeightsRef,
    faceLookTargetRef,
    videoRef,
    connectLive,
    disconnectLive,
    toggleMicMute,
    toggleCamera,
    toggleScreenShare,
    analyzeScreenNow,
    flipCamera,
    sendTextMessage,
  } = useMarinLive({
    settings,
    memoryNotes,
    messages,
    onAddMessage: handleAddMessage,
    onAddMemoryFacts: handleAddMemoryFacts,
    onScreenShareStarted: handleScreenShareStarted,
  });

  const analyzeScreenRef = useRef(analyzeScreenNow);
  analyzeScreenRef.current = analyzeScreenNow;

  const handleEnterCompactCorner = useCallback(() => {
    setIsCompactCorner(true);
    setHudHidden(false);
    void getDesktopBridge()?.setCompactMode?.(true);
  }, []);

  const handleMaximizeWindow = useCallback(() => {
    if (pipHandleRef.current) {
      pipHandleRef.current.close();
      pipHandleRef.current = null;
    }
    setIsPipFloating(false);
    setIsCompactCorner(false);
    void getDesktopBridge()?.setCompactMode?.(false);
  }, []);

  const handleToggleFloatPip = useCallback(async () => {
    if (isPipFloating && pipHandleRef.current) {
      pipHandleRef.current.close();
      pipHandleRef.current = null;
      setIsPipFloating(false);
      return;
    }

    const canvas = stageRef.current?.querySelector("canvas");
    if (!canvas) {
      handleEnterCompactCorner();
      return;
    }

    const statusLabel =
      screenShareActive
        ? `Watching (${screenWatchMode})`
        : isSpeaking
        ? "Speaking"
        : "Marin Kitagawa";

    const handle = await openFloatingMarinPip({
      sourceCanvas: canvas,
      initialSubtitle: settings.showSubtitles ? liveSubtitle : "",
      initialStatus: statusLabel,
      onAnalyzeNow: () => {
        void analyzeScreenRef.current("manual_check");
      },
      onMaximize: handleMaximizeWindow,
      onClosed: () => {
        pipHandleRef.current = null;
        setIsPipFloating(false);
      },
    });

    if (handle) {
      pipHandleRef.current = handle;
      setIsPipFloating(true);
      setIsCompactCorner(true);
    } else {
      handleEnterCompactCorner();
    }
  }, [
    handleEnterCompactCorner,
    handleMaximizeWindow,
    isPipFloating,
    isSpeaking,
    liveSubtitle,
    screenShareActive,
    screenWatchMode,
    settings.showSubtitles,
  ]);

  // Apply gesture preset when launched from the showcase expression stage
  useEffect(() => {
    if (!initialPreset) return;
    const timer = window.setTimeout(() => {
      if (initialPreset.gesture && initialPreset.gesture !== "idle") {
        triggerGesture(initialPreset.gesture, initialPreset.emotion, 4200);
      } else if (initialPreset.emotion) {
        triggerGesture("idle", initialPreset.emotion);
      }
      onClearPreset?.();
    }, 600);
    return () => window.clearTimeout(timer);
  }, [initialPreset, onClearPreset, triggerGesture]);

  // Keyboard shortcut 'H' for Zen mode toggle (when not typing in an input)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.key.toLowerCase() === "h") {
        setHudHidden((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Clean up Floating PiP / desktop compact window on unmount
  useEffect(() => {
    return () => {
      if (pipHandleRef.current) {
        pipHandleRef.current.close();
        pipHandleRef.current = null;
      }
      void getDesktopBridge()?.setCompactMode?.(false);
    };
  }, []);

  const isLiveConnected = connectionState === "connected";
  const isConnecting = connectionState === "connecting";

  const statusText = isConnecting
    ? "Connecting voice"
    : isLiveConnected
    ? isSpeaking
      ? "Speaking"
      : micActive
      ? "Listening"
      : "Muted"
    : isAnalyzingScreen
    ? "Reading screen"
    : screenShareActive
    ? "Watching screen"
    : "Ready";

  // Keep floating Document PiP status & subtitle in sync
  useEffect(() => {
    pipHandleRef.current?.updateSubtitle(settings.showSubtitles ? liveSubtitle : "");
  }, [liveSubtitle, settings.showSubtitles]);

  useEffect(() => {
    pipHandleRef.current?.updateStatus(`Kita · ${statusText}`);
  }, [statusText]);

  return (
    <div className="relative w-full h-[100dvh] overflow-hidden bg-[#0D0A14]">
      {/* Subtle Desktop Companion Workspace Backdrop when docked to corner */}
      {isCompactCorner && (
        <div className="absolute inset-0 z-0 flex items-center justify-start p-6 sm:p-10 pointer-events-auto">
          <div className="max-w-md space-y-4 text-left">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-rose-300 tracking-wide uppercase">
              <Monitor className="w-4 h-4" />
              <span>
                {isPipFloating ? "Floating Picture-in-Picture" : "Compact Corner Dock"}
              </span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white leading-tight">
              Marin is watching beside your workspace
            </h1>
            <p className="text-sm text-stone-300 leading-relaxed">
              Switch to your code editor, browser tab, or movie window. Use{" "}
              <span className="text-white font-medium">Float Window</span> in Chrome/Edge to keep
              Marin hovering over other apps, or maximize her anytime.
            </p>
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleMaximizeWindow}
                className="min-h-[44px] px-4 py-2 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-medium flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
              >
                <Maximize2 className="w-4 h-4" />
                <span>Maximize Marin</span>
              </button>
              {canFloatPip && (
                <button
                  type="button"
                  onClick={() => void handleToggleFloatPip()}
                  className="min-h-[44px] px-4 py-2 rounded-2xl bg-white/10 hover:bg-white/15 text-stone-100 text-sm font-medium flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
                >
                  <PictureInPicture2 className="w-4 h-4" />
                  <span>{isPipFloating ? "Close Float Window" : "Float Window"}</span>
                </button>
              )}
              {screenShareActive && (
                <button
                  type="button"
                  onClick={() => void analyzeScreenNow("manual_check")}
                  disabled={isAnalyzingScreen}
                  className="min-h-[44px] px-4 py-2 rounded-2xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-stone-950 text-sm font-semibold flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
                >
                  <ScanEye className="w-4 h-4" />
                  <span>{isAnalyzingScreen ? "Reading..." : "Read Screen"}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Main 3D Stage (Full-Viewport OR Compact Corner Card) */}
      <div
        ref={stageRef}
        className={
          isCompactCorner
            ? "fixed bottom-4 right-4 z-10 w-[min(360px,calc(100vw-1.5rem))] h-[min(480px,calc(100dvh-1.5rem))] rounded-3xl overflow-hidden bg-[#100D1A] border border-white/15 shadow-2xl transition-all duration-300"
            : "relative w-full h-full overflow-hidden bg-[#100D1A] transition-all duration-300"
        }
      >
        <MarinCanvas
          modelUrl={modelUrl}
          emotion={emotion}
          gesture={gesture}
          mouthOpenRef={mouthOpenRef}
          vowelWeightsRef={vowelWeightsRef}
          faceLookTargetRef={faceLookTargetRef}
          isSpeaking={isSpeaking}
          isListening={isLiveConnected && micActive && !isSpeaking}
          gestureIntensity={settings.gestureIntensity}
          theme={settings.sceneTheme}
          resetCameraSignal={resetCameraSignal}
        />

        {/* Top Bar (Compact single-row, solid/rgba backing without backdrop-blur over WebGL) */}
        <header
          className={`absolute top-0 inset-x-0 z-20 flex items-center justify-between gap-2 pointer-events-none ${
            isCompactCorner ? "px-2.5 py-2" : "px-3 sm:px-4 py-2.5"
          }`}
        >
          <div
            className={`pointer-events-auto flex items-center gap-2 bg-[#1B1822]/90 text-[#FAF7F2] rounded-2xl shadow-lg border border-white/10 min-w-0 ${
              isCompactCorner ? "px-2.5 py-1.5" : "px-3 sm:px-3.5 py-1.5 sm:gap-2.5"
            }`}
          >
            <img
              src={cuteLogoImg}
              alt="Kita"
              className="w-7 h-7 rounded-xl object-cover border border-rose-300/60 shrink-0"
            />
            <div className="flex items-center gap-1.5 sm:gap-2 text-xs whitespace-nowrap truncate">
              <span className="font-display font-bold tracking-tight text-sm text-white">
                Kita
              </span>
              {!isCompactCorner && (
                <>
                  <span className="hidden sm:inline text-white/35" aria-hidden="true">
                    ·
                  </span>
                  <span className="hidden sm:inline text-stone-200 font-medium">
                    {getPersonalityPreset(settings.personality).name}
                  </span>
                </>
              )}
              <span className="text-white/35" aria-hidden="true">
                ·
              </span>
              <span className="text-rose-300 truncate">{statusText}</span>
            </div>
          </div>

          <div className="pointer-events-auto flex items-center gap-1.5 shrink-0">
            {!isCompactCorner && !isInstalled && isInstallable && (
              <button
                type="button"
                onClick={() => void install()}
                className="min-w-[40px] sm:min-w-[44px] min-h-[40px] sm:min-h-[44px] px-2.5 sm:px-3 rounded-2xl bg-rose-600/92 text-white hover:bg-rose-500 border border-rose-400/30 shadow-lg flex items-center justify-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
                aria-label="Install app"
                title="Install Kita App"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Install</span>
              </button>
            )}
            {!isCompactCorner && (
              <button
                type="button"
                onClick={onBackToShowcase}
                className="min-w-[40px] sm:min-w-[44px] min-h-[40px] sm:min-h-[44px] px-2.5 sm:px-3 rounded-2xl bg-[#1B1822]/90 text-stone-200 hover:text-white border border-white/10 shadow-lg flex items-center justify-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
                aria-label="Back to website"
                title="Website & Desktop App"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Website</span>
              </button>
            )}
            {canFloatPip && (
              <button
                type="button"
                onClick={() => void handleToggleFloatPip()}
                className={`min-h-[40px] sm:min-h-[42px] px-2.5 sm:px-3 rounded-2xl border shadow-lg items-center justify-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  isCompactCorner ? "flex" : "hidden sm:flex"
                } ${
                  isPipFloating
                    ? "bg-rose-600 text-white border-rose-400/40"
                    : "bg-[#1B1822]/90 text-stone-200 hover:text-white border-white/10"
                }`}
                aria-label="Pop out floating corner window"
                title="Float Always-On-Top Window"
              >
                <PictureInPicture2 className="w-4 h-4 shrink-0" />
                {!isCompactCorner && <span className="hidden md:inline">Float</span>}
              </button>
            )}
            <button
              type="button"
              onClick={
                isCompactCorner ? handleMaximizeWindow : handleEnterCompactCorner
              }
              className="min-w-[40px] min-h-[40px] sm:min-h-[42px] px-2.5 sm:px-3 rounded-2xl bg-[#1B1822]/90 text-stone-200 hover:text-white border border-white/10 shadow-lg flex items-center justify-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
              aria-label={isCompactCorner ? "Maximize Marin" : "Corner mode"}
              title={
                isCompactCorner
                  ? "Maximize to full window"
                  : "Dock Marin to small desktop corner"
              }
            >
              {isCompactCorner ? (
                <Maximize2 className="w-4 h-4 shrink-0" />
              ) : (
                <Minimize2 className="w-4 h-4 shrink-0" />
              )}
              <span className={isCompactCorner ? "inline" : "hidden sm:inline"}>
                {isCompactCorner ? "Maximize" : "Corner"}
              </span>
            </button>
            {!isCompactCorner && (
              <button
                type="button"
                onClick={() => setResetCameraSignal((n) => n + 1)}
                className="min-w-[40px] sm:min-w-[44px] min-h-[40px] sm:min-h-[44px] px-2.5 sm:px-3 rounded-2xl bg-[#1B1822]/90 text-stone-200 hover:text-white border border-white/10 shadow-lg flex items-center justify-center gap-1.5 text-xs font-medium shrink-0 transition-colors"
                aria-label="Reset camera view"
                title="Reset camera view"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}
            {!isCompactCorner && (
              <button
                type="button"
                onClick={() => setHudHidden((prev) => !prev)}
                className="min-w-[40px] sm:min-w-[44px] min-h-[40px] sm:min-h-[44px] px-2.5 sm:px-3 rounded-2xl bg-[#1B1822]/90 text-stone-200 hover:text-white border border-white/10 shadow-lg flex items-center justify-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
                aria-label={hudHidden ? "Show controls" : "Hide controls"}
                title={hudHidden ? "Show controls (H)" : "Hide controls (H)"}
              >
                {hudHidden ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
                <span className="hidden sm:inline">
                  {hudHidden ? "Controls" : "Hide"}
                </span>
              </button>
            )}
          </div>
        </header>

        {/* Camera Preview PiP (Only shown when camera permission granted and enabled) */}
        {cameraActive && (
          <div
            className={`absolute right-3 z-20 rounded-2xl overflow-hidden bg-stone-900 border border-white/20 shadow-xl ${
              isCompactCorner
                ? "top-14 w-20 h-26"
                : "top-16 right-4 w-28 h-36 sm:w-36 sm:h-48"
            }`}
          >
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              className={`w-full h-full object-cover ${
                facingMode === "user" ? "-scale-x-100" : ""
              }`}
            />
            <div className="absolute bottom-1.5 right-1.5 flex items-center gap-1">
              <button
                type="button"
                onClick={flipCamera}
                className="min-w-[34px] min-h-[34px] rounded-xl bg-black/65 text-white flex items-center justify-center hover:bg-black/80 transition-colors"
                aria-label="Flip camera"
                title="Switch front/back camera"
              >
                <SwitchCamera className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Error Toast */}
        {errorMessage && (
          <div className="absolute top-16 left-3 right-3 sm:left-1/2 sm:-translate-x-1/2 sm:max-w-md z-30 flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl bg-[#2B171D] text-rose-100 border border-rose-400/30 shadow-xl text-xs">
            <span>{errorMessage}</span>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg hover:bg-white/10 shrink-0"
              aria-label="Dismiss error"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Bottom Dock & Live Subtitles */}
        <div
          className={`absolute inset-x-0 bottom-0 z-20 flex flex-col items-center px-2.5 transition-transform duration-300 ease-out pointer-events-none ${
            isCompactCorner ? "pb-2.5" : "pb-[max(1rem,env(safe-area-inset-bottom))]"
          } ${hudHidden ? "translate-y-[120%]" : "translate-y-0"}`}
        >
          {/* Live Captions */}
          {settings.showSubtitles && liveSubtitle && (
            <div
              className={`pointer-events-auto mb-2.5 max-w-lg w-full rounded-2xl bg-[#1B1822]/92 text-[#FAF7F2] leading-relaxed text-center shadow-lg border border-white/10 ${
                isCompactCorner ? "px-3 py-2 text-xs" : "px-4 py-2.5 text-sm"
              }`}
            >
              {liveSubtitle}
            </div>
          )}

          {/* Screen / Tab Watch Mode Bar (Visible when Screen Sharing is Active) */}
          {screenShareActive && (
            <div className="pointer-events-auto mb-2 flex items-center gap-1 p-1 rounded-2xl bg-[#1B1822]/92 border border-emerald-400/25 shadow-xl max-w-full overflow-x-auto">
              <div className="flex items-center gap-1">
                {WATCH_MODE_OPTIONS.map((opt) => {
                  const active = screenWatchMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setScreenWatchMode(opt.id)}
                      className={`min-h-[34px] px-2.5 py-1 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                        active
                          ? "bg-white text-stone-900"
                          : "text-stone-300 hover:text-white hover:bg-white/10"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
              <div className="w-px h-5 bg-white/15 mx-0.5 shrink-0" aria-hidden="true" />
              <button
                type="button"
                onClick={() => void analyzeScreenNow("manual_check")}
                disabled={isAnalyzingScreen}
                className="min-h-[34px] px-3 py-1 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-stone-950 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                aria-label="Read current screen"
              >
                <ScanEye className="w-3.5 h-3.5 shrink-0" />
                <span>{isAnalyzingScreen ? "Reading..." : "Read Screen"}</span>
              </button>
            </div>
          )}

          {/* Mood / Expression Quick Bar */}
          {moodBarOpen && (
            <div className="pointer-events-auto mb-2.5 flex items-center gap-1 p-1.5 rounded-2xl bg-[#1B1822]/92 border border-white/12 shadow-xl overflow-x-auto max-w-full">
              {EMOTION_OPTIONS.map((item) => {
                const active =
                  emotion === item.id &&
                  (item.gesture ? gesture === item.gesture : true);
                return (
                  <button
                    key={`${item.id}-${item.label}`}
                    type="button"
                    onClick={() => {
                      if (item.gesture && item.gesture !== "idle") {
                        triggerGesture(item.gesture, item.id, 3800);
                      } else {
                        triggerGesture("idle", item.id);
                      }
                    }}
                    className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                      active
                        ? "bg-rose-600 text-white"
                        : "text-stone-300 hover:text-white hover:bg-white/10"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Unified Bottom Control Dock */}
          <div
            className={`pointer-events-auto flex items-center rounded-3xl bg-[#1B1822]/92 border border-white/12 shadow-2xl max-w-full overflow-x-auto ${
              isCompactCorner ? "gap-1 p-1.5" : "gap-1 sm:gap-2 p-1.5 sm:p-2"
            }`}
          >
            {/* Voice Call / Mic Control */}
            {!isLiveConnected ? (
              <button
                type="button"
                onClick={connectLive}
                disabled={isConnecting}
                className={`min-h-[42px] sm:min-h-[44px] rounded-2xl bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white font-medium text-sm flex items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap shrink-0 transition-colors ${
                  isCompactCorner ? "min-w-[42px] px-3" : "px-3 sm:px-5"
                }`}
                aria-label="Talk to Marin"
                title="Talk to Marin"
              >
                <Mic className="w-4 h-4 shrink-0" />
                {!isCompactCorner && (
                  <>
                    <span className="sm:hidden">
                      {isConnecting ? "..." : "Talk"}
                    </span>
                    <span className="hidden sm:inline">
                      {isConnecting ? "Connecting..." : "Talk to Marin"}
                    </span>
                  </>
                )}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={toggleMicMute}
                  className={`min-w-[42px] sm:min-w-[44px] min-h-[42px] sm:min-h-[44px] px-2.5 sm:px-3 rounded-2xl font-medium text-sm flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
                    micActive
                      ? "bg-rose-600 text-white hover:bg-rose-500"
                      : "bg-stone-700 text-stone-200 hover:bg-stone-600"
                  }`}
                  aria-label={micActive ? "Mute microphone" : "Unmute microphone"}
                >
                  {micActive ? (
                    <Mic className="w-4 h-4 shrink-0" />
                  ) : (
                    <MicOff className="w-4 h-4 shrink-0" />
                  )}
                  {!isCompactCorner && (
                    <span className="hidden sm:inline">
                      {micActive ? "Mic On" : "Muted"}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={disconnectLive}
                  className="min-w-[42px] sm:min-w-[44px] min-h-[42px] sm:min-h-[44px] px-2.5 sm:px-3 rounded-2xl bg-stone-800 text-rose-300 hover:bg-rose-950 hover:text-rose-200 flex items-center justify-center transition-colors shrink-0"
                  aria-label="End voice call"
                  title="End voice call"
                >
                  <PhoneOff className="w-4 h-4" />
                </button>
              </>
            )}

            {/* Desktop / Browser Tab Share Toggle */}
            <button
              type="button"
              onClick={() => void toggleScreenShare()}
              className={`min-w-[42px] sm:min-w-[44px] min-h-[42px] sm:min-h-[44px] px-2.5 sm:px-3 rounded-2xl text-sm font-medium flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
                screenShareActive
                  ? "bg-emerald-500 text-stone-950 hover:bg-emerald-400"
                  : "bg-white/10 text-stone-200 hover:bg-white/15 hover:text-white"
              }`}
              aria-label={
                screenShareActive
                  ? "Stop reading desktop or tab"
                  : "Share desktop or browser tab"
              }
              title="Share desktop window, code editor, or browser tab with Marin"
            >
              <Monitor className="w-4 h-4 shrink-0" />
              {!isCompactCorner && (
                <span className="hidden sm:inline">
                  {screenShareActive ? "Screen On" : "Screen"}
                </span>
              )}
            </button>

            {/* Camera Vision Toggle */}
            <button
              type="button"
              onClick={toggleCamera}
              className={`min-w-[42px] sm:min-w-[44px] min-h-[42px] sm:min-h-[44px] px-2.5 sm:px-3 rounded-2xl text-sm font-medium flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
                cameraActive
                  ? "bg-amber-500 text-stone-950 hover:bg-amber-400"
                  : "bg-white/10 text-stone-200 hover:bg-white/15 hover:text-white"
              }`}
              aria-label={cameraActive ? "Turn camera off" : "Turn camera on"}
              title="Share camera"
            >
              {cameraActive ? (
                <Camera className="w-4 h-4 shrink-0" />
              ) : (
                <CameraOff className="w-4 h-4 shrink-0" />
              )}
              {!isCompactCorner && (
                <span className="hidden sm:inline">
                  {cameraActive ? "Camera On" : "Camera"}
                </span>
              )}
            </button>

            {/* Expressions / Mood Toggle */}
            <button
              type="button"
              onClick={() => setMoodBarOpen((prev) => !prev)}
              className={`min-w-[42px] sm:min-w-[44px] min-h-[42px] sm:min-h-[44px] px-2.5 sm:px-3 rounded-2xl flex items-center justify-center transition-colors shrink-0 ${
                moodBarOpen
                  ? "bg-white text-stone-900"
                  : "bg-white/10 text-stone-200 hover:bg-white/15 hover:text-white"
              }`}
              aria-label="Toggle expressions"
              title="Expressions & Poses"
            >
              <Smile className="w-4 h-4" />
            </button>

            {/* Chat Drawer Toggle */}
            <button
              type="button"
              onClick={() => setChatOpen((prev) => !prev)}
              className={`min-w-[42px] sm:min-w-[44px] min-h-[42px] sm:min-h-[44px] px-2.5 sm:px-3 rounded-2xl text-sm font-medium flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
                chatOpen
                  ? "bg-white text-stone-900"
                  : "bg-white/10 text-stone-200 hover:bg-white/15 hover:text-white"
              }`}
              aria-label="Open chat"
            >
              <MessageCircle className="w-4 h-4 shrink-0" />
              {!isCompactCorner && <span className="hidden sm:inline">Chat</span>}
            </button>

            {/* Settings Toggle */}
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="min-w-[42px] sm:min-w-[44px] min-h-[42px] sm:min-h-[44px] px-2.5 sm:px-3 rounded-2xl bg-white/10 text-stone-200 hover:bg-white/15 hover:text-white flex items-center justify-center transition-colors shrink-0"
              aria-label="Open settings"
              title="Settings"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Chat Drawer */}
      <ChatDrawer
        open={chatOpen}
        onClose={() => setChatOpen(false)}
        messages={messages}
        isTypingReply={isTypingReply}
        isLiveConnected={isLiveConnected}
        cameraActive={cameraActive}
        screenShareActive={screenShareActive}
        onSendMessage={sendTextMessage}
      />

      {/* Settings Modal */}
      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        onUpdateSettings={handleUpdateSettings}
        memoryNotes={memoryNotes}
        onClearMemory={() => setMemoryNotes([])}
        onDeleteMemoryNote={(id) =>
          setMemoryNotes((prev) => prev.filter((n) => n.id !== id))
        }
        onClearChat={() => setMessages([])}
        customModelName={customModelName}
        onUploadModelFile={handleUploadModelFile}
        onResetDefaultModel={handleResetDefaultModel}
      />
    </div>
  );
}

function getInitialViewMode(): "showcase" | "companion" {
  if (typeof window === "undefined") return "showcase";
  const params = new URLSearchParams(window.location.search);
  const isStandalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;
  if (
    params.get("app") === "1" ||
    window.location.hash === "#companion" ||
    isStandalone
  ) {
    return "companion";
  }
  return "showcase";
}

function KitaApp() {
  const [viewMode, setViewMode] = useState<"showcase" | "companion">(() =>
    getInitialViewMode()
  );
  const [launchPreset, setLaunchPreset] = useState<{
    emotion?: AvatarEmotion;
    gesture?: AvatarGesture;
  } | null>(null);

  const handleLaunchCompanion = useCallback(
    (preset?: { emotion?: AvatarEmotion; gesture?: AvatarGesture }) => {
      if (preset) setLaunchPreset(preset);
      setViewMode("companion");
      if (typeof window !== "undefined") {
        const url = new URL(window.location.href);
        url.searchParams.set("app", "1");
        window.history.replaceState(null, "", url.toString());
        window.scrollTo({ top: 0 });
      }
    },
    []
  );

  const handleBackToShowcase = useCallback(() => {
    setViewMode("showcase");
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.delete("app");
      window.history.replaceState(null, "", url.toString());
      window.scrollTo({ top: 0 });
    }
  }, []);

  const handleClearPreset = useCallback(() => {
    setLaunchPreset(null);
  }, []);

  if (viewMode === "companion") {
    return (
      <CompanionExperience
        initialPreset={launchPreset}
        onClearPreset={handleClearPreset}
        onBackToShowcase={handleBackToShowcase}
      />
    );
  }

  return <ShowcaseLanding onLaunchApp={handleLaunchCompanion} />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <KitaApp />
    </ErrorBoundary>
  );
}

