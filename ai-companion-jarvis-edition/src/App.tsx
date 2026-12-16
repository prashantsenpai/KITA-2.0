import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  Camera,
  CameraOff,
  ChevronDown,
  ChevronUp,
  Cpu,
  Download,
  Maximize2,
  MessageCircle,
  Mic,
  MicOff,
  Minimize2,
  Monitor,
  PhoneOff,
  RotateCcw,
  Settings,
  ShieldAlert,
  Smile,
  SwitchCamera,
  X,
} from "lucide-react";
import cuteLogoImg from "./assets/images/kita_cute_logo_1797429980785.jpg";
import { MarinCanvas } from "./avatar/MarinCanvas";
import { ChatDrawer } from "./components/ChatDrawer";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { JarvisDrawer } from "./components/JarvisDrawer";
import { SettingsModal } from "./components/SettingsModal";
import { ShowcaseLanding } from "./components/ShowcaseLanding";
import { useJarvisDesktop } from "./hooks/useJarvisDesktop";
import { useMarinLive } from "./hooks/useMarinLive";
import { usePWAInstall } from "./hooks/usePWAInstall";
import type {
  AvatarEmotion,
  AvatarGesture,
  ChatMessage,
  CompanionSettings,
  MemoryNote,
} from "./types";
import { mergeUniqueMemoryFacts, parseLaunchQueryParams } from "./utils/jarvisTools";

const SETTINGS_STORAGE_KEY = "jarvis_marin_settings_v1";
const MEMORY_STORAGE_KEY = "jarvis_marin_memory_v1";
const CHAT_STORAGE_KEY = "jarvis_marin_chat_v1";

const DEFAULT_SETTINGS: CompanionSettings = {
  userName: "",
  voiceName: "achernar",
  memoryEnabled: true,
  showSubtitles: true,
  cameraAutoStream: true,
  sceneTheme: "bedroom",
  gestureIntensity: 1.0,
  jarvisAgentUrl: "http://127.0.0.1:8765",
  jarvisAgentToken: "",
  preferredBrowser: "default",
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
  const saved = loadJson<Partial<CompanionSettings> | null>(SETTINGS_STORAGE_KEY, null);
  const query =
    typeof window !== "undefined" ? parseLaunchQueryParams(window.location.search) : null;

  return {
    ...DEFAULT_SETTINGS,
    ...(saved ?? {}),
    ...(query?.agentUrl ? { jarvisAgentUrl: query.agentUrl } : {}),
    ...(query?.agentToken ? { jarvisAgentToken: query.agentToken } : {}),
  };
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

interface CompanionExperienceProps {
  initialPreset?: { emotion?: AvatarEmotion; gesture?: AvatarGesture } | null;
  initialCornerMode?: boolean;
  onClearPreset?: () => void;
  onBackToShowcase: () => void;
}

function CompanionExperience({
  initialPreset,
  initialCornerMode = false,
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
        text: "Heyyy! I'm right here in JARVIS Edition~ Ask me to open any site, make a file, explain an error while you code, or just hang out with me!",
        timestamp: Date.now(),
        emotion: "happy",
      },
    ];
  });

  const [chatOpen, setChatOpen] = useState(false);
  const [jarvisOpen, setJarvisOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [moodBarOpen, setMoodBarOpen] = useState(false);
  const [hudHidden, setHudHidden] = useState(false);
  const [cornerMode, setCornerMode] = useState<boolean>(initialCornerMode);
  const [modelUrl, setModelUrl] = useState("models/marin_kitagawa.vrm");
  const [customModelName, setCustomModelName] = useState<string | null>(null);
  const [resetCameraSignal, setResetCameraSignal] = useState(0);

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
    setMemoryNotes((prev) => mergeUniqueMemoryFacts(prev, facts));
  }, []);

  // Bridge Marin speech/subtitle updates into useJarvisDesktop
  const marinSpeakRef = React.useRef<
    ((text: string, emotion?: AvatarEmotion, gesture?: AvatarGesture) => void) | null
  >(null);

  const jarvis = useJarvisDesktop({
    settings,
    onMarinSpeakText: (text, emo, gest) => {
      marinSpeakRef.current?.(text, emo, gest);
    },
  });

  const {
    connectionState,
    micActive,
    cameraActive,
    facingMode,
    isSpeaking,
    isTypingReply,
    emotion,
    gesture,
    triggerGesture,
    announceText,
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
    flipCamera,
    sendTextMessage,
  } = useMarinLive({
    settings,
    memoryNotes,
    messages,
    jarvisAgentConnected: jarvis.agentConnected,
    onAddMessage: handleAddMessage,
    onAddMemoryFacts: handleAddMemoryFacts,
    onExecuteJarvisTool: jarvis.executeJarvisAction,
    captureScreenFrame: jarvis.captureBrowserScreenBase64,
  });

  marinSpeakRef.current = announceText;

  const handleToggleCornerMode = useCallback(() => {
    setCornerMode((prev) => {
      const next = !prev;
      const overlayBridge = (
        window as unknown as {
          jarvisDesktopOverlay?: { setCornerMode?: (enabled: boolean) => Promise<boolean> };
        }
      ).jarvisDesktopOverlay;
      void overlayBridge?.setCornerMode?.(next);
      return next;
    });
  }, []);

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
      : jarvis.agentConnected
        ? "JARVIS Ready"
        : "Ready";

  return (
    <div
      data-corner-mode={cornerMode ? "true" : "false"}
      className="relative w-full h-[100dvh] overflow-hidden bg-[#100D1A]"
    >
      {/* Full-Viewport 3D Marin Avatar */}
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

      {/* Top Bar */}
      <header className="fixed top-0 inset-x-0 z-20 flex items-center justify-between px-3 sm:px-4 py-2.5 pointer-events-none gap-2">
        <div className="pointer-events-auto flex items-center gap-2 bg-[#1B1822]/90 text-[#FAF7F2] px-3 py-1.5 rounded-2xl shadow-lg border border-white/10 min-w-0">
          <img
            src={cuteLogoImg}
            alt="AI Companion JARVIS"
            className="w-7 h-7 rounded-xl object-cover border border-rose-300/60 shrink-0"
          />
          <div className="flex items-center gap-1.5 text-xs whitespace-nowrap min-w-0">
            <span className="font-display font-bold tracking-normal text-sm text-white truncate">
              {cornerMode ? "Marin" : "JARVIS Edition"}
            </span>
            {!cornerMode && (
              <>
                <span className="text-white/35" aria-hidden="true">
                  ·
                </span>
                <span className="text-stone-200 font-medium hidden sm:inline">
                  Marin Kitagawa
                </span>
              </>
            )}
            <span className="text-white/35" aria-hidden="true">
              ·
            </span>
            <span className="text-rose-300">{statusText}</span>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5 shrink-0">
          {!isInstalled && isInstallable && !cornerMode && (
            <button
              type="button"
              onClick={() => void install()}
              className="min-w-[40px] min-h-[40px] px-3 rounded-2xl bg-rose-600/92 text-white hover:bg-rose-500 border border-rose-400/30 shadow-lg flex items-center justify-center gap-1.5 text-xs font-medium transition-colors"
              aria-label="Install app"
            >
              <Download className="w-4 h-4" />
              <span className="hidden sm:inline">Install</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleToggleCornerMode}
            className={`min-w-[40px] min-h-[40px] px-3 rounded-2xl border shadow-lg flex items-center justify-center gap-1.5 text-xs font-medium transition-colors ${
              cornerMode
                ? "bg-rose-600 text-white border-rose-400/40"
                : "bg-[#1B1822]/90 text-stone-200 hover:text-white border-white/10"
            }`}
            aria-label={cornerMode ? "Exit corner mode" : "Corner desktop mode"}
            title={cornerMode ? "Expand to full view" : "Small desktop corner mode"}
          >
            {cornerMode ? (
              <Maximize2 className="w-4 h-4" />
            ) : (
              <Minimize2 className="w-4 h-4" />
            )}
            {!cornerMode && <span className="hidden md:inline">Corner</span>}
          </button>
          {!cornerMode && (
            <button
              type="button"
              onClick={onBackToShowcase}
              className="min-w-[40px] min-h-[40px] px-3 rounded-2xl bg-[#1B1822]/90 text-stone-200 hover:text-white border border-white/10 shadow-lg flex items-center justify-center gap-1.5 text-xs font-medium transition-colors"
              aria-label="Back to website"
              title="Website & Desktop Kit"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Website</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setResetCameraSignal((n) => n + 1)}
            className="min-w-[40px] min-h-[40px] px-2.5 rounded-2xl bg-[#1B1822]/90 text-stone-200 hover:text-white border border-white/10 shadow-lg flex items-center justify-center transition-colors"
            aria-label="Reset camera view"
            title="Reset camera view"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          {!cornerMode && (
            <button
              type="button"
              onClick={() => setHudHidden((prev) => !prev)}
              className="min-w-[40px] min-h-[40px] px-3 rounded-2xl bg-[#1B1822]/90 text-stone-200 hover:text-white border border-white/10 shadow-lg flex items-center justify-center gap-1.5 text-xs font-medium transition-colors"
              aria-label={hudHidden ? "Show controls" : "Hide controls"}
              title={hudHidden ? "Show controls (H)" : "Hide controls (H)"}
            >
              {hudHidden ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </button>
          )}
        </div>
      </header>

      {/* Camera Preview PiP */}
      {cameraActive && (
        <div
          className={`fixed top-16 right-4 z-20 rounded-2xl overflow-hidden bg-stone-900 border border-white/20 shadow-xl ${
            cornerMode ? "w-20 h-28" : "w-28 h-36 sm:w-36 sm:h-48"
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
              className="min-w-[32px] min-h-[32px] rounded-xl bg-black/65 text-white flex items-center justify-center hover:bg-black/80 transition-colors"
              aria-label="Flip camera"
            >
              <SwitchCamera className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Safety Confirmation Toast (visible even when drawer is closed) */}
      {jarvis.pendingConfirmation && !jarvisOpen && (
        <div className="fixed top-16 left-4 right-4 sm:left-1/2 sm:-translate-x-1/2 sm:max-w-md z-30 p-3.5 rounded-2xl bg-[#271C14] text-amber-100 border border-amber-400/40 shadow-xl text-xs space-y-2.5">
          <div className="flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <span>{jarvis.pendingConfirmation.reason}</span>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={jarvis.cancelPendingAction}
              className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-medium"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={jarvis.confirmPendingAction}
              className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-medium"
            >
              Confirm
            </button>
          </div>
        </div>
      )}

      {/* Error Toast */}
      {errorMessage && (
        <div className="fixed top-16 left-4 right-4 sm:left-1/2 sm:-translate-x-1/2 sm:max-w-md z-30 flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-[#2B171D] text-rose-100 border border-rose-400/30 shadow-xl text-xs">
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
        className={`fixed inset-x-0 bottom-0 z-20 flex flex-col items-center px-3 pb-[max(0.85rem,env(safe-area-inset-bottom))] transition-transform duration-300 ease-out pointer-events-none ${
          hudHidden && !cornerMode ? "translate-y-[120%]" : "translate-y-0"
        }`}
      >
        {settings.showSubtitles && liveSubtitle && (
          <div
            className={`pointer-events-auto mb-2.5 w-full px-4 py-2 rounded-2xl bg-[#1B1822]/92 text-[#FAF7F2] leading-relaxed text-center shadow-lg border border-white/10 ${
              cornerMode ? "max-w-[320px] text-xs" : "max-w-lg text-sm"
            }`}
          >
            {liveSubtitle}
          </div>
        )}

        {moodBarOpen && !cornerMode && (
          <div className="pointer-events-auto mb-2.5 flex items-center gap-1 p-1.5 rounded-2xl bg-[#1B1822]/92 border border-white/12 shadow-xl overflow-x-auto max-w-[94vw]">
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
          className={`pointer-events-auto flex items-center justify-center gap-1.5 p-2 rounded-3xl bg-[#1B1822]/92 border border-white/12 shadow-2xl ${
            cornerMode ? "max-w-[330px] flex-wrap" : "max-w-[95vw] sm:gap-2"
          }`}
        >
          {/* Voice Call / Mic Control */}
          {!isLiveConnected ? (
            <button
              type="button"
              onClick={connectLive}
              disabled={isConnecting}
              className={`min-h-[44px] rounded-2xl bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white font-medium text-sm flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
                cornerMode ? "px-3.5" : "px-4 sm:px-5"
              }`}
              aria-label="Talk to Marin"
            >
              <Mic className="w-4 h-4 shrink-0" />
              {!cornerMode && <span>{isConnecting ? "Connecting..." : "Talk to Marin"}</span>}
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={toggleMicMute}
                className={`min-w-[44px] min-h-[44px] px-3 rounded-2xl font-medium text-sm flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
                  micActive
                    ? "bg-rose-600 text-white hover:bg-rose-500"
                    : "bg-stone-700 text-stone-200 hover:bg-stone-600"
                }`}
                aria-label={micActive ? "Mute microphone" : "Unmute microphone"}
              >
                {micActive ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={disconnectLive}
                className="min-w-[44px] min-h-[44px] px-3 rounded-2xl bg-stone-800 text-rose-300 hover:bg-rose-950 hover:text-rose-200 flex items-center justify-center transition-colors shrink-0"
                aria-label="End voice call"
              >
                <PhoneOff className="w-4 h-4" />
              </button>
            </>
          )}

          {/* Camera Vision Toggle */}
          <button
            type="button"
            onClick={toggleCamera}
            className={`min-w-[44px] min-h-[44px] px-3 rounded-2xl text-sm font-medium flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
              cameraActive
                ? "bg-amber-500 text-stone-950 hover:bg-amber-400"
                : "bg-white/10 text-stone-200 hover:bg-white/15 hover:text-white"
            }`}
            aria-label={cameraActive ? "Turn camera off" : "Turn camera on"}
            title="Camera Vision"
          >
            {cameraActive ? <Camera className="w-4 h-4" /> : <CameraOff className="w-4 h-4" />}
          </button>

          {/* Screen Share / Code Watch Toggle */}
          <button
            type="button"
            onClick={jarvis.toggleScreenShare}
            className={`min-w-[44px] min-h-[44px] px-3 rounded-2xl text-sm font-medium flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
              jarvis.screenShareActive
                ? "bg-amber-500 text-stone-950 hover:bg-amber-400"
                : "bg-white/10 text-stone-200 hover:bg-white/15 hover:text-white"
            }`}
            aria-label={jarvis.screenShareActive ? "Stop screen share" : "Share screen for code help"}
            title="Share Screen (Code & Error Vision)"
          >
            <Monitor className="w-4 h-4" />
          </button>

          {/* JARVIS Desktop Control Drawer Toggle */}
          <button
            type="button"
            onClick={() => setJarvisOpen((prev) => !prev)}
            className={`min-w-[44px] min-h-[44px] px-3 rounded-2xl text-sm font-medium flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
              jarvisOpen
                ? "bg-white text-stone-900"
                : "bg-white/10 text-stone-200 hover:bg-white/15 hover:text-white"
            }`}
            aria-label="Open JARVIS desktop controls"
            title="JARVIS Desktop Tasks & Code Explainer"
          >
            <Cpu className="w-4 h-4 shrink-0" />
            {!cornerMode && <span className="hidden sm:inline">JARVIS</span>}
          </button>

          {/* Expressions / Mood Toggle */}
          {!cornerMode && (
            <button
              type="button"
              onClick={() => setMoodBarOpen((prev) => !prev)}
              className={`min-w-[44px] min-h-[44px] px-3 rounded-2xl flex items-center justify-center transition-colors shrink-0 ${
                moodBarOpen
                  ? "bg-white text-stone-900"
                  : "bg-white/10 text-stone-200 hover:bg-white/15 hover:text-white"
              }`}
              aria-label="Toggle expressions"
              title="Expressions & Poses"
            >
              <Smile className="w-4 h-4" />
            </button>
          )}

          {/* Chat Drawer Toggle */}
          <button
            type="button"
            onClick={() => setChatOpen((prev) => !prev)}
            className={`min-w-[44px] min-h-[44px] px-3 rounded-2xl text-sm font-medium flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
              chatOpen
                ? "bg-white text-stone-900"
                : "bg-white/10 text-stone-200 hover:bg-white/15 hover:text-white"
            }`}
            aria-label="Open chat"
          >
            <MessageCircle className="w-4 h-4 shrink-0" />
            {!cornerMode && <span className="hidden sm:inline">Chat</span>}
          </button>

          {/* Settings Toggle */}
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="min-w-[44px] min-h-[44px] px-3 rounded-2xl bg-white/10 text-stone-200 hover:bg-white/15 hover:text-white flex items-center justify-center transition-colors shrink-0"
            aria-label="Open settings"
            title="Settings"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* JARVIS Desktop Drawer */}
      <JarvisDrawer
        open={jarvisOpen}
        onClose={() => setJarvisOpen(false)}
        agentConnected={jarvis.agentConnected}
        checkingAgent={jarvis.checkingAgent}
        onRefreshAgent={() => void jarvis.checkAgentHealth()}
        screenShareActive={jarvis.screenShareActive}
        onToggleScreenShare={jarvis.toggleScreenShare}
        isPlanning={jarvis.isPlanning}
        isExplaining={jarvis.isExplaining}
        taskLogs={jarvis.taskLogs}
        onClearTaskLogs={jarvis.clearTaskLogs}
        workspaceFiles={jarvis.workspaceFiles}
        onRefreshFiles={() => void jarvis.refreshWorkspaceFiles()}
        codeExplanation={jarvis.codeExplanation}
        onRunGoal={jarvis.runAutonomousGoal}
        onExecuteAction={jarvis.executeJarvisAction}
        onExplainCode={jarvis.explainCodeOrScreen}
        pendingConfirmation={jarvis.pendingConfirmation}
        onConfirmPending={() => void jarvis.confirmPendingAction()}
        onCancelPending={jarvis.cancelPendingAction}
        onOpenSettings={() => {
          setJarvisOpen(false);
          setSettingsOpen(true);
        }}
      />

      {/* Chat Drawer */}
      <ChatDrawer
        open={chatOpen}
        onClose={() => setChatOpen(false)}
        messages={messages}
        isTypingReply={isTypingReply}
        isLiveConnected={isLiveConnected}
        cameraActive={cameraActive}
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
        agentConnected={jarvis.agentConnected}
        onTestAgentConnection={jarvis.checkAgentHealth}
      />
    </div>
  );
}

function getInitialViewState(): { mode: "showcase" | "companion"; corner: boolean } {
  if (typeof window === "undefined") return { mode: "showcase", corner: false };
  const query = parseLaunchQueryParams(window.location.search);
  const isStandalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;
  const params = new URLSearchParams(window.location.search);
  if (
    query.isAppMode ||
    params.get("autostart") === "1" ||
    window.location.hash === "#companion" ||
    isStandalone
  ) {
    return { mode: "companion", corner: query.isCornerMode };
  }
  return { mode: "showcase", corner: false };
}

function JarvisCompanionApp() {
  const initial = getInitialViewState();
  const [viewMode, setViewMode] = useState<"showcase" | "companion">(initial.mode);
  const [initialCorner, setInitialCorner] = useState<boolean>(initial.corner);
  const [launchPreset, setLaunchPreset] = useState<{
    emotion?: AvatarEmotion;
    gesture?: AvatarGesture;
  } | null>(null);

  const handleLaunchCompanion = useCallback(
    (preset?: { emotion?: AvatarEmotion; gesture?: AvatarGesture; corner?: boolean }) => {
      if (preset?.emotion || preset?.gesture) {
        setLaunchPreset({ emotion: preset.emotion, gesture: preset.gesture });
      }
      setInitialCorner(Boolean(preset?.corner));
      setViewMode("companion");
      if (typeof window !== "undefined") {
        const url = new URL(window.location.href);
        url.searchParams.set("app", "1");
        if (preset?.corner) {
          url.searchParams.set("corner", "1");
        } else {
          url.searchParams.delete("corner");
        }
        window.history.replaceState(null, "", url.toString());
        window.scrollTo({ top: 0 });
      }
    },
    []
  );

  const handleBackToShowcase = useCallback(() => {
    setViewMode("showcase");
    setInitialCorner(false);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.delete("app");
      url.searchParams.delete("corner");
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
        initialCornerMode={initialCorner}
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
      <JarvisCompanionApp />
    </ErrorBoundary>
  );
}
