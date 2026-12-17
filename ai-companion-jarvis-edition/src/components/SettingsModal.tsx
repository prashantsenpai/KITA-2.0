import React, { useEffect, useRef, useState } from "react";
import { Cpu, Download, RotateCcw, Trash2, Upload, Volume2, X } from "lucide-react";
import type {
  BrowserChoice,
  CompanionSettings,
  MemoryNote,
  SceneTheme,
  VoiceOption,
} from "../types";
import cuteLogoImg from "../assets/images/kita_cute_logo_1797429980785.jpg";
import {
  apiUrl,
  DEFAULT_HOSTED_BACKEND_URL,
  getCustomBackendUrl,
  isStaticFrontendHost,
  resolveBackendBaseUrl,
  setCustomBackendUrl,
} from "../utils/backendUrl";

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  settings: CompanionSettings;
  onUpdateSettings: (patch: Partial<CompanionSettings>) => void;
  memoryNotes: MemoryNote[];
  onClearMemory: () => void;
  onDeleteMemoryNote: (id: string) => void;
  onClearChat: () => void;
  customModelName: string | null;
  onUploadModelFile: (file: File) => void;
  onResetDefaultModel: () => void;
  agentConnected: boolean;
  onTestAgentConnection: () => Promise<boolean>;
}

const FALLBACK_VOICES: VoiceOption[] = [
  { id: "achernar", displayName: "Achernar", description: "Soft, calm, soothing, higher pitch" },
  { id: "leda", displayName: "Leda", description: "Youthful, cute, bubbly, higher pitch" },
  { id: "vindemiatrix", displayName: "Vindemiatrix", description: "Gentle, mild, sweet, calming" },
  { id: "aoede", displayName: "Aoede", description: "Breezy, light, warm & relaxed" },
  { id: "sulafat", displayName: "Sulafat", description: "Warm, inviting, comforting" },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  onClose,
  settings,
  onUpdateSettings,
  memoryNotes,
  onClearMemory,
  onDeleteMemoryNote,
  onClearChat,
  customModelName,
  onUploadModelFile,
  onResetDefaultModel,
  agentConnected,
  onTestAgentConnection,
}) => {
  const [voices, setVoices] = useState<VoiceOption[]>(FALLBACK_VOICES);
  const [loadingVoices, setLoadingVoices] = useState(false);
  const [agentTestStatus, setAgentTestStatus] = useState<string | null>(null);
  const [backendInput, setBackendInput] = useState<string>(
    () => getCustomBackendUrl() || resolveBackendBaseUrl() || ""
  );
  const [backendTestMsg, setBackendTestMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setBackendInput(getCustomBackendUrl() || resolveBackendBaseUrl() || "");
    setBackendTestMsg(null);
    let cancelled = false;
    setLoadingVoices(true);
    fetch(apiUrl("/api/voices"))
      .then((res) => (res.ok ? res.json() : {}))
      .then((data: { voices?: VoiceOption[] }) => {
        if (!cancelled && Array.isArray(data.voices) && data.voices.length > 0) {
          setVoices(data.voices);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingVoices(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open]);

  if (!open) return null;

  const themes: Array<{ id: SceneTheme; label: string }> = [
    { id: "bedroom", label: "Dark Bedroom" },
    { id: "park", label: "Sunlit Park" },
    { id: "sunset", label: "Golden Hour" },
  ];

  const browsers: Array<{ id: BrowserChoice; label: string }> = [
    { id: "default", label: "System Default" },
    { id: "chrome", label: "Chrome" },
    { id: "edge", label: "Edge" },
    { id: "firefox", label: "Firefox" },
  ];

  return (
    <div
      className="fixed inset-0 z-40 flex items-end md:items-center justify-center bg-black/55 p-0 md:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Companion Settings"
    >
      <div className="w-full md:max-w-xl max-h-[90dvh] bg-[#FAF7F2] rounded-t-3xl md:rounded-2xl shadow-2xl border border-stone-200 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-stone-200 shrink-0">
          <div className="flex items-center gap-3">
            <img
              src={cuteLogoImg}
              alt="AI Companion JARVIS Logo"
              className="w-9 h-9 rounded-xl object-cover border border-rose-200 shrink-0"
            />
            <div>
              <h2 className="font-display text-lg font-bold text-stone-900">
                Companion Settings
              </h2>
              <p className="text-xs text-stone-500">
                AI Companion – JARVIS Edition · Marin Kitagawa
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-stone-500 hover:text-stone-900 hover:bg-stone-100 transition-colors"
            aria-label="Close settings"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-7">
          {/* Visual Reference & 3D Avatar Card */}
          <section className="p-4 rounded-2xl bg-white border border-stone-200/80 space-y-3">
            <div className="flex items-center gap-4">
              <img
                src="assets/aistudio/WhatsApp_Image_2026-12-15_at_11.21.12_PM_dede53a9.jpeg"
                alt="Marin Kitagawa character reference"
                className="w-20 h-20 rounded-xl object-cover shrink-0 border border-rose-200"
              />
              <div className="min-w-0">
                <h3 className="font-display text-sm font-bold text-stone-900">
                  Marin Kitagawa
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-stone-600">
                  Active 3D model:{" "}
                  <span className="font-medium text-stone-800">
                    {customModelName || "Marin Kitagawa (VRM Anime Rig)"}
                  </span>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <input
                ref={fileInputRef}
                type="file"
                accept=".vrm,.glb,.gltf"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onUploadModelFile(file);
                  e.target.value = "";
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-medium flex items-center gap-1.5 transition-colors"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Load custom .VRM / .GLB</span>
              </button>
              {customModelName && (
                <button
                  type="button"
                  onClick={onResetDefaultModel}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl border border-stone-200 hover:bg-stone-100 text-stone-600 text-xs font-medium flex items-center gap-1.5 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset default Marin</span>
                </button>
              )}
            </div>
          </section>

          {/* JARVIS Desktop Agent Pairing */}
          <section className="p-4 rounded-2xl bg-white border border-stone-200/80 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Cpu className="w-4 h-4 text-rose-600" />
                <h3 className="font-display text-sm font-semibold text-stone-900">
                  JARVIS Python Desktop Agent
                </h3>
              </div>
              <span
                className={`px-2 py-0.5 rounded-md text-[11px] font-medium ${
                  agentConnected
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-stone-100 text-stone-600"
                }`}
              >
                {agentConnected ? "Connected" : "Offline"}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="jarvis-agent-url"
                  className="block text-xs font-medium text-stone-600 mb-1"
                >
                  Local Agent URL
                </label>
                <input
                  id="jarvis-agent-url"
                  type="text"
                  value={settings.jarvisAgentUrl}
                  onChange={(e) => onUpdateSettings({ jarvisAgentUrl: e.target.value })}
                  className="w-full min-h-[40px] px-3 rounded-xl bg-stone-50 border border-stone-200 font-mono-tabular text-xs text-stone-900"
                />
              </div>
              <div>
                <label
                  htmlFor="jarvis-agent-token"
                  className="block text-xs font-medium text-stone-600 mb-1"
                >
                  Pairing Token
                </label>
                <input
                  id="jarvis-agent-token"
                  type="password"
                  value={settings.jarvisAgentToken}
                  onChange={(e) => onUpdateSettings({ jarvisAgentToken: e.target.value })}
                  placeholder="Paste token from Python agent"
                  className="w-full min-h-[40px] px-3 rounded-xl bg-stone-50 border border-stone-200 font-mono-tabular text-xs text-stone-900"
                />
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-stone-600 mb-1.5">
                Preferred Browser
              </span>
              <div className="grid grid-cols-4 gap-1.5 p-1 bg-stone-100 rounded-xl">
                {browsers.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => onUpdateSettings({ preferredBrowser: b.id })}
                    className={`min-h-[34px] px-2 rounded-lg text-xs font-medium transition-colors ${
                      settings.preferredBrowser === b.id
                        ? "bg-white text-stone-900 shadow-xs"
                        : "text-stone-600 hover:text-stone-900"
                    }`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={async () => {
                  const ok = await onTestAgentConnection();
                  setAgentTestStatus(
                    ok
                      ? "Connected to local Python Desktop Agent!"
                      : "Could not reach 127.0.0.1:8765. Start launch_corner_companion.py first."
                  );
                }}
                className="min-h-[38px] px-3.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-medium"
              >
                Test Connection
              </button>
              <a
                href={apiUrl("/api/download/jarvis-desktop-kit.zip")}
                download="AI-Companion-JARVIS-Desktop-Kit.zip"
                className="min-h-[38px] px-3.5 rounded-xl border border-stone-200 hover:bg-stone-100 text-stone-800 text-xs font-medium inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5 text-rose-600" />
                <span>Download Desktop Kit (.zip)</span>
              </a>
            </div>
            {agentTestStatus && (
              <p className="text-xs text-stone-600">{agentTestStatus}</p>
            )}
          </section>

          {/* Personalization */}
          <section className="space-y-3">
            <h3 className="font-display text-sm font-semibold text-stone-900">
              Personalization
            </h3>
            <div>
              <label
                htmlFor="user-name-input"
                className="block text-xs font-medium text-stone-600 mb-1.5"
              >
                What should Marin call you?
              </label>
              <input
                id="user-name-input"
                type="text"
                value={settings.userName}
                onChange={(e) => onUpdateSettings({ userName: e.target.value })}
                placeholder="Your name or nickname"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-white border border-stone-200 text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-rose-500/40"
              />
            </div>
          </section>

          {/* Voice Selection */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-stone-900">
                Voice Persona
              </h3>
              <span className="text-xs text-stone-500">
                {loadingVoices ? "Loading voices..." : `${voices.length} voices`}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-52 overflow-y-auto pr-1">
              {voices.slice(0, 14).map((v) => {
                const active = settings.voiceName === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => onUpdateSettings({ voiceName: v.id })}
                    className={`min-h-[48px] text-left px-3.5 py-2.5 rounded-xl border transition-colors flex items-start gap-2.5 ${
                      active
                        ? "bg-rose-50 border-rose-500 text-stone-900"
                        : "bg-white border-stone-200 text-stone-700 hover:border-stone-300"
                    }`}
                  >
                    <Volume2
                      className={`w-4 h-4 mt-0.5 shrink-0 ${
                        active ? "text-rose-600" : "text-stone-400"
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-medium truncate">
                        {v.displayName}
                      </div>
                      {(v.description || v.pitch) && (
                        <div className="text-[11px] text-stone-500 truncate">
                          {v.description || v.pitch}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-stone-500">
              Voice changes take effect on the next live voice call.
            </p>
          </section>

          {/* Scene & Avatar Controls */}
          <section className="space-y-4">
            <h3 className="font-display text-sm font-semibold text-stone-900">
              3D Scene &amp; Behavior
            </h3>

            <div>
              <span className="block text-xs font-medium text-stone-600 mb-2">
                Atmosphere
              </span>
              <div className="grid grid-cols-3 gap-2 p-1 bg-stone-200/70 rounded-xl">
                {themes.map((t) => {
                  const active = settings.sceneTheme === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onUpdateSettings({ sceneTheme: t.id })}
                      className={`min-h-[40px] px-3 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                        active
                          ? "bg-white text-stone-900 shadow-xs"
                          : "text-stone-600 hover:text-stone-900"
                      }`}
                    >
                      {t.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-medium text-stone-600">
                  Gesture &amp; Expression Intensity
                </span>
                <span className="text-xs font-mono-tabular text-stone-500">
                  {Math.round(settings.gestureIntensity * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.3}
                max={1.4}
                step={0.1}
                value={settings.gestureIntensity}
                onChange={(e) =>
                  onUpdateSettings({ gestureIntensity: Number(e.target.value) })
                }
                className="w-full accent-rose-600 h-2 bg-stone-200 rounded-lg cursor-pointer"
              />
            </div>

            <div className="space-y-2.5 pt-1">
              <label className="flex items-center justify-between min-h-[44px] cursor-pointer">
                <div>
                  <span className="text-sm font-medium text-stone-800 block">
                    Show live captions
                  </span>
                  <span className="text-xs text-stone-500">
                    Display Marin&apos;s spoken words on screen
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={settings.showSubtitles}
                  onChange={(e) =>
                    onUpdateSettings({ showSubtitles: e.target.checked })
                  }
                  className="w-5 h-5 accent-rose-600 rounded"
                />
              </label>

              <label className="flex items-center justify-between min-h-[44px] cursor-pointer">
                <div>
                  <span className="text-sm font-medium text-stone-800 block">
                    Stream camera to Marin
                  </span>
                  <span className="text-xs text-stone-500">
                    Let Marin see your surroundings when camera is active
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={settings.cameraAutoStream}
                  onChange={(e) =>
                    onUpdateSettings({ cameraAutoStream: e.target.checked })
                  }
                  className="w-5 h-5 accent-rose-600 rounded"
                />
              </label>
            </div>
          </section>

          {/* Memory Management */}
          <section className="space-y-3 pt-1 border-t border-stone-200">
            <label className="flex items-center justify-between min-h-[44px] cursor-pointer pt-2">
              <div>
                <span className="text-sm font-medium text-stone-800 block">
                  Conversation memory
                </span>
                <span className="text-xs text-stone-500">
                  Remember your preferences and past chats across sessions
                </span>
              </div>
              <input
                type="checkbox"
                checked={settings.memoryEnabled}
                onChange={(e) =>
                  onUpdateSettings({ memoryEnabled: e.target.checked })
                }
                className="w-5 h-5 accent-rose-600 rounded"
              />
            </label>

            {memoryNotes.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-stone-600">
                    Remembered about you ({memoryNotes.length})
                  </span>
                  <button
                    type="button"
                    onClick={onClearMemory}
                    className="text-xs text-rose-600 hover:text-rose-700 font-medium py-1 px-2"
                  >
                    Clear memories
                  </button>
                </div>
                <div className="space-y-1.5 max-h-36 overflow-y-auto">
                  {memoryNotes.map((note) => (
                    <div
                      key={note.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white border border-stone-200 text-xs text-stone-700"
                    >
                      <span className="truncate">{note.fact}</span>
                      <button
                        type="button"
                        onClick={() => onDeleteMemoryNote(note.id)}
                        className="p-1 text-stone-400 hover:text-rose-600 shrink-0"
                        aria-label="Remove memory"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* AI Server URL (for GitHub Pages / downloaded apps) */}
            <div className="pt-2 space-y-2 border-t border-stone-200/80">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-stone-700">
                  AI Server URL {isStaticFrontendHost() ? "(GitHub Pages Bridge)" : "(Optional)"}
                </span>
                {getCustomBackendUrl() && (
                  <button
                    type="button"
                    onClick={() => {
                      setCustomBackendUrl("");
                      const next = resolveBackendBaseUrl();
                      setBackendInput(next);
                      setBackendTestMsg("Reset to default server.");
                    }}
                    className="text-xs text-stone-500 hover:text-stone-800"
                  >
                    Reset
                  </button>
                )}
              </div>
              <div className="flex gap-2">
                <input
                  type="url"
                  value={backendInput}
                  onChange={(e) => setBackendInput(e.target.value)}
                  placeholder={DEFAULT_HOSTED_BACKEND_URL}
                  className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-white border border-stone-300 text-xs text-stone-800 focus:outline-none focus:ring-2 focus:ring-rose-400"
                  aria-label="AI Server URL"
                />
                <button
                  type="button"
                  onClick={async () => {
                    const saved = setCustomBackendUrl(backendInput);
                    setBackendInput(saved || resolveBackendBaseUrl());
                    setBackendTestMsg("Checking...");
                    try {
                      const res = await fetch(apiUrl("/api/health"));
                      if (res.ok) {
                        setBackendTestMsg("Connected to Marin AI server!");
                      } else {
                        setBackendTestMsg(`Server responded HTTP ${res.status} (make sure AI Studio app is Published).`);
                      }
                    } catch {
                      setBackendTestMsg("Unreachable. Publish the AI Studio app or check the URL.");
                    }
                  }}
                  className="px-3 py-2 rounded-xl bg-stone-900 text-white text-xs font-medium hover:bg-stone-800 shrink-0"
                >
                  Save &amp; Test
                </button>
              </div>
              {backendTestMsg && (
                <p className="text-[11px] text-stone-600">{backendTestMsg}</p>
              )}
            </div>

            <div className="pt-2 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={onClearChat}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-stone-300 text-xs font-medium text-stone-700 hover:bg-stone-100 transition-colors"
              >
                Clear chat history
              </button>
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-stone-200 bg-white flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-6 py-2 rounded-xl bg-stone-900 text-white text-sm font-medium hover:bg-stone-800 transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
