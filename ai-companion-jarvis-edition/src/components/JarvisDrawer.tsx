import React, { useState } from "react";
import {
  Code2,
  Cpu,
  Download,
  FilePlus2,
  FolderOpen,
  Globe,
  Monitor,
  Play,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type {
  JarvisActionRequest,
  JarvisCodeExplanation,
  JarvisPendingConfirmation,
  JarvisTaskLogItem,
  JarvisWorkspaceFile,
} from "../types";
import { apiUrl } from "../utils/backendUrl";

interface JarvisDrawerProps {
  open: boolean;
  onClose: () => void;
  agentConnected: boolean;
  checkingAgent: boolean;
  onRefreshAgent: () => void;
  screenShareActive: boolean;
  onToggleScreenShare: () => void;
  isPlanning: boolean;
  isExplaining: boolean;
  taskLogs: JarvisTaskLogItem[];
  onClearTaskLogs: () => void;
  workspaceFiles: JarvisWorkspaceFile[];
  onRefreshFiles: () => void;
  codeExplanation: JarvisCodeExplanation | null;
  onRunGoal: (goal: string) => Promise<unknown>;
  onExecuteAction: (req: JarvisActionRequest) => Promise<Record<string, unknown>>;
  onExplainCode: (opts: {
    codeOrError?: string;
    question?: string;
    captureScreen?: boolean;
  }) => Promise<unknown>;
  pendingConfirmation: JarvisPendingConfirmation | null;
  onConfirmPending: () => void;
  onCancelPending: () => void;
  onOpenSettings: () => void;
}

export const JarvisDrawer: React.FC<JarvisDrawerProps> = ({
  open,
  onClose,
  agentConnected,
  checkingAgent,
  onRefreshAgent,
  screenShareActive,
  onToggleScreenShare,
  isPlanning,
  isExplaining,
  taskLogs,
  onClearTaskLogs,
  workspaceFiles,
  onRefreshFiles,
  codeExplanation,
  onRunGoal,
  onExecuteAction,
  onExplainCode,
  pendingConfirmation,
  onConfirmPending,
  onCancelPending,
  onOpenSettings,
}) => {
  const [tab, setTab] = useState<"tasks" | "code" | "files">("tasks");
  const [goalInput, setGoalInput] = useState("");
  const [quickUrl, setQuickUrl] = useState("https://github.com");
  const [codeText, setCodeText] = useState("");
  const [codeQuestion, setCodeQuestion] = useState("");
  const [filePath, setFilePath] = useState("hello_marin.py");
  const [fileContent, setFileContent] = useState("print('Hello from AI Companion - JARVIS Edition!')\n");
  const [readFilePreview, setReadFilePreview] = useState<{ path: string; content: string } | null>(null);

  if (!open) return null;

  const handleGoalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!goalInput.trim() || isPlanning) return;
    const text = goalInput;
    setGoalInput("");
    await onRunGoal(text);
  };

  const handleCreateFile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!filePath.trim()) return;
    await onExecuteAction({
      actionType: "manage_file",
      params: {
        action: "create",
        filePath: filePath.trim(),
        content: fileContent,
      },
      goal: `Create ${filePath.trim()}`,
    });
  };

  const handleReadFile = async (targetPath: string) => {
    const res = await onExecuteAction({
      actionType: "manage_file",
      params: { action: "read", filePath: targetPath },
      goal: `Read ${targetPath}`,
    });
    if (typeof res.content === "string") {
      setReadFilePreview({ path: targetPath, content: res.content });
    }
  };

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-30 flex flex-col bg-[#FAF7F2] border-t border-stone-200 shadow-2xl rounded-t-3xl h-[76dvh] md:inset-y-4 md:left-4 md:right-auto md:w-[430px] md:h-auto md:rounded-2xl md:border"
      role="dialog"
      aria-label="JARVIS Desktop Command Center"
    >
      <div className="md:hidden w-10 h-1 rounded-full bg-stone-300 mx-auto mt-2.5 mb-1 shrink-0" />

      {/* Header */}
      <div className="flex items-center justify-between px-5 py-3.5 border-b border-stone-200/80 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-stone-900 text-rose-400 flex items-center justify-center shrink-0">
            <Cpu className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-sm font-bold text-stone-900 truncate">
              JARVIS Desktop Control
            </h2>
            <p className="text-[11px] text-stone-500 truncate">
              {agentConnected
                ? "Python Desktop Agent connected"
                : "Workspace & Browser mode"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onRefreshAgent}
            disabled={checkingAgent}
            className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl text-stone-500 hover:text-stone-900 hover:bg-stone-100 transition-colors"
            aria-label="Check Python desktop agent"
            title="Check Python Desktop Agent"
          >
            <RefreshCw className={`w-4 h-4 ${checkingAgent ? "animate-spin" : ""}`} />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-stone-500 hover:text-stone-900 hover:bg-stone-100 transition-colors"
            aria-label="Close JARVIS panel"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Pending Safety Confirmation Banner */}
      {pendingConfirmation && (
        <div className="mx-4 mt-3 p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-xs space-y-2 shrink-0">
          <div className="flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Confirm desktop action</p>
              <p className="text-amber-800 mt-0.5">{pendingConfirmation.reason}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 justify-end">
            <button
              type="button"
              onClick={onCancelPending}
              className="px-3 py-1.5 rounded-lg border border-amber-300 bg-white text-stone-700 font-medium hover:bg-stone-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onConfirmPending}
              className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-medium hover:bg-rose-700"
            >
              Allow Action
            </button>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="JARVIS sections"
        className="mx-4 mt-3 grid grid-cols-3 gap-1 p-1 rounded-xl bg-stone-200/70 shrink-0"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === "tasks"}
          onClick={() => setTab("tasks")}
          className={`min-h-[36px] px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
            tab === "tasks" ? "bg-white text-stone-900 shadow-xs" : "text-stone-600 hover:text-stone-900"
          }`}
        >
          <Globe className="w-3.5 h-3.5 shrink-0" />
          <span>Tasks</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "code"}
          onClick={() => setTab("code")}
          className={`min-h-[36px] px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
            tab === "code" ? "bg-white text-stone-900 shadow-xs" : "text-stone-600 hover:text-stone-900"
          }`}
        >
          <Code2 className="w-3.5 h-3.5 shrink-0" />
          <span className="sm:hidden">Code</span>
          <span className="hidden sm:inline">Code &amp; Screen</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "files"}
          onClick={() => setTab("files")}
          className={`min-h-[36px] px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
            tab === "files" ? "bg-white text-stone-900 shadow-xs" : "text-stone-600 hover:text-stone-900"
          }`}
        >
          <FolderOpen className="w-3.5 h-3.5 shrink-0" />
          <span>Files</span>
        </button>
      </div>

      {/* Tab Body */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {tab === "tasks" && (
          <>
            {!agentConnected && (
              <div className="p-3.5 rounded-2xl bg-white border border-stone-200 text-xs text-stone-600 space-y-2">
                <p className="font-semibold text-stone-900">
                  Local Python Desktop Agent (Optional)
                </p>
                <p className="leading-relaxed">
                  Download &amp; run the Python agent to give Marin full desktop browser, Desktop file, mouse/keyboard, and screen capture control while docked in a corner window.
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <a
                    href={apiUrl("/api/download/jarvis-desktop-kit.zip")}
                    download="AI-Companion-JARVIS-Desktop-Kit.zip"
                    className="min-h-[36px] px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-medium inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Desktop Kit (.zip)</span>
                  </a>
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    className="min-h-[36px] px-3 py-1.5 rounded-xl border border-stone-200 hover:bg-stone-100 text-stone-700 font-medium"
                  >
                    Pair Token
                  </button>
                </div>
              </div>
            )}

            {/* Autonomous Command Input */}
            <form onSubmit={handleGoalSubmit} className="space-y-2">
              <label
                htmlFor="jarvis-goal-input"
                className="block text-xs font-semibold text-stone-800"
              >
                Command Marin to execute a task
              </label>
              <div className="flex gap-2">
                <input
                  id="jarvis-goal-input"
                  type="text"
                  value={goalInput}
                  onChange={(e) => setGoalInput(e.target.value)}
                  placeholder="e.g. Open YouTube in Chrome or make notes.py"
                  className="flex-1 min-h-[42px] px-3 rounded-xl bg-white border border-stone-200 text-xs text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-rose-500/40"
                />
                <button
                  type="submit"
                  disabled={!goalInput.trim() || isPlanning}
                  className="min-w-[42px] min-h-[42px] px-3.5 rounded-xl bg-stone-900 hover:bg-stone-800 disabled:opacity-40 text-white text-xs font-semibold flex items-center gap-1.5 shrink-0"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>{isPlanning ? "..." : "Run"}</span>
                </button>
              </div>
            </form>

            {/* Quick Open Website */}
            <div className="p-3.5 rounded-2xl bg-white border border-stone-200 space-y-2.5">
              <span className="block text-xs font-semibold text-stone-800">
                Quick Open Website
              </span>
              <div className="flex gap-2">
                <input
                  type="text"
                  aria-label="Website URL to open"
                  value={quickUrl}
                  onChange={(e) => setQuickUrl(e.target.value)}
                  className="flex-1 min-h-[38px] px-3 rounded-xl bg-stone-100 text-xs text-stone-900 focus:outline-none focus:ring-2 focus:ring-rose-500/40"
                />
                <button
                  type="button"
                  onClick={() =>
                    void onExecuteAction({
                      actionType: "open_website",
                      params: { url: quickUrl },
                      goal: `Open ${quickUrl}`,
                    })
                  }
                  className="min-h-[38px] px-3.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shrink-0"
                >
                  Open
                </button>
              </div>
            </div>

            {/* Execution History */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-stone-700">
                  Recent Actions ({taskLogs.length})
                </span>
                {taskLogs.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearTaskLogs}
                    className="text-[11px] text-rose-600 hover:text-rose-700 font-medium inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Clear</span>
                  </button>
                )}
              </div>

              {taskLogs.length === 0 ? (
                <p className="text-xs text-stone-500 py-4 text-center bg-white rounded-2xl border border-stone-200/80">
                  Ask Marin by voice, chat, or above to open websites, create files, or explain errors.
                </p>
              ) : (
                <div className="space-y-2">
                  {taskLogs.map((item) => (
                    <div
                      key={item.id}
                      className="p-3 rounded-xl bg-white border border-stone-200/80 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-stone-900 truncate">
                          {item.title}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-medium shrink-0 ${
                            item.status === "completed"
                              ? "bg-emerald-50 text-emerald-700"
                              : item.status === "failed"
                                ? "bg-rose-50 text-rose-700"
                                : "bg-amber-50 text-amber-700"
                          }`}
                        >
                          {item.status}
                        </span>
                      </div>
                      <p className="text-stone-600 leading-relaxed">{item.summary}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        {tab === "code" && (
          <div className="space-y-3.5">
            <div className="p-3.5 rounded-2xl bg-white border border-stone-200 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-stone-900">
                  Screen &amp; IDE Watch
                </span>
                <button
                  type="button"
                  onClick={onToggleScreenShare}
                  className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                    screenShareActive
                      ? "bg-amber-500 text-stone-950"
                      : "bg-stone-100 text-stone-800 hover:bg-stone-200"
                  }`}
                >
                  <Monitor className="w-3.5 h-3.5" />
                  <span>{screenShareActive ? "Sharing Screen" : "Share Screen"}</span>
                </button>
              </div>
              <p className="text-[11px] text-stone-500 leading-relaxed">
                Share your coding window (or use the Python Agent) so Marin can see compiler errors and explain fixes right from her desktop corner.
              </p>
              <button
                type="button"
                disabled={isExplaining}
                onClick={() =>
                  void onExplainCode({
                    codeOrError: codeText,
                    question: codeQuestion || "Look at my screen or error and explain how to fix it.",
                    captureScreen: true,
                  })
                }
                className="w-full min-h-[40px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{isExplaining ? "Marin is inspecting..." : "Inspect Screen & Explain Error"}</span>
              </button>
            </div>

            <div className="space-y-2">
              <label
                htmlFor="jarvis-code-input"
                className="block text-xs font-semibold text-stone-800"
              >
                Or paste code / error traceback
              </label>
              <textarea
                id="jarvis-code-input"
                rows={4}
                value={codeText}
                onChange={(e) => setCodeText(e.target.value)}
                placeholder="Paste TypeError, stack trace, or code snippet..."
                className="w-full p-3 rounded-xl bg-white border border-stone-200 font-mono-tabular text-xs text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-rose-500/40"
              />
              <input
                type="text"
                aria-label="Question about code"
                value={codeQuestion}
                onChange={(e) => setCodeQuestion(e.target.value)}
                placeholder="Optional question (e.g. Why is useEffect looping?)"
                className="w-full min-h-[38px] px-3 rounded-xl bg-white border border-stone-200 text-xs text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-rose-500/40"
              />
              <button
                type="button"
                disabled={isExplaining || !codeText.trim()}
                onClick={() =>
                  void onExplainCode({
                    codeOrError: codeText,
                    question: codeQuestion,
                    captureScreen: false,
                  })
                }
                className="w-full min-h-[40px] px-4 rounded-xl bg-stone-900 hover:bg-stone-800 disabled:opacity-40 text-white text-xs font-semibold"
              >
                Explain Pasted Code / Error
              </button>
            </div>

            {codeExplanation && (
              <div className="p-4 rounded-2xl bg-white border border-rose-200 space-y-2.5 text-xs">
                <p className="font-semibold text-rose-700">{codeExplanation.summary}</p>
                <div>
                  <span className="font-semibold text-stone-800">Root cause: </span>
                  <span className="text-stone-600">{codeExplanation.rootCause}</span>
                </div>
                {codeExplanation.fixSteps?.length > 0 && (
                  <ul className="list-disc pl-4 space-y-1 text-stone-700">
                    {codeExplanation.fixSteps.map((step, i) => (
                      <li key={i}>{step}</li>
                    ))}
                  </ul>
                )}
                {codeExplanation.fixedCode && (
                  <pre className="p-2.5 rounded-xl bg-stone-900 text-stone-100 font-mono-tabular text-[11px] overflow-x-auto">
                    {codeExplanation.fixedCode}
                  </pre>
                )}
              </div>
            )}
          </div>
        )}

        {tab === "files" && (
          <div className="space-y-4">
            <form onSubmit={handleCreateFile} className="p-3.5 rounded-2xl bg-white border border-stone-200 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-stone-900">
                <FilePlus2 className="w-4 h-4 text-rose-600" />
                <span>Create / Write File</span>
              </div>
              <input
                type="text"
                aria-label="File path"
                value={filePath}
                onChange={(e) => setFilePath(e.target.value)}
                placeholder={agentConnected ? "Desktop/notes.py" : "notes.py"}
                className="w-full min-h-[38px] px-3 rounded-xl bg-stone-100 text-xs font-mono-tabular text-stone-900 focus:outline-none focus:ring-2 focus:ring-rose-500/40"
              />
              <textarea
                aria-label="File contents"
                rows={3}
                value={fileContent}
                onChange={(e) => setFileContent(e.target.value)}
                className="w-full p-2.5 rounded-xl bg-stone-100 font-mono-tabular text-xs text-stone-900 focus:outline-none focus:ring-2 focus:ring-rose-500/40"
              />
              <button
                type="submit"
                disabled={!filePath.trim()}
                className="w-full min-h-[38px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white text-xs font-semibold"
              >
                Save File
              </button>
            </form>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-stone-700">
                  Workspace Files ({workspaceFiles.length})
                </span>
                <button
                  type="button"
                  onClick={onRefreshFiles}
                  className="text-[11px] text-stone-600 hover:text-stone-900 font-medium"
                >
                  Refresh
                </button>
              </div>
              {workspaceFiles.length === 0 ? (
                <p className="text-xs text-stone-500 p-4 text-center bg-white rounded-2xl border border-stone-200/80">
                  No files in JARVIS workspace yet. Create one above or ask Marin!
                </p>
              ) : (
                <div className="space-y-1.5">
                  {workspaceFiles.map((f) => (
                    <div
                      key={f.path}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white border border-stone-200 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => void handleReadFile(f.path)}
                        className="text-left font-mono-tabular text-stone-800 hover:text-rose-600 truncate flex-1"
                      >
                        {f.path}
                      </button>
                      <span className="text-[11px] text-stone-400 shrink-0">
                        {f.size} B
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {readFilePreview && (
              <div className="p-3 rounded-2xl bg-stone-900 text-stone-100 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono-tabular text-rose-300 truncate">
                    {readFilePreview.path}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setCodeText(readFilePreview.content);
                      setTab("code");
                    }}
                    className="text-[11px] px-2.5 py-1 rounded-lg bg-rose-600 text-white font-medium"
                  >
                    Explain Code
                  </button>
                </div>
                <pre className="font-mono-tabular text-[11px] overflow-x-auto max-h-40">
                  {readFilePreview.content}
                </pre>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
