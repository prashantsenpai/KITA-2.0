export type AvatarEmotion =
  | "neutral"
  | "happy"
  | "laughing"
  | "blushing"
  | "curious"
  | "surprised"
  | "sad"
  | "loving";

export type AvatarGesture =
  | "idle"
  | "wave"
  | "hide_face"
  | "shy"
  | "curious"
  | "surprised"
  | "laugh"
  | "nod";

export type SceneTheme = "bedroom" | "park" | "sunset";

export type BrowserChoice = "default" | "chrome" | "edge" | "firefox";

export interface VoiceOption {
  id: string;
  displayName: string;
  description: string;
  pitch?: string;
  accent?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "marin";
  text: string;
  timestamp: number;
  emotion?: AvatarEmotion;
  hasImage?: boolean;
  jarvisActionLabel?: string;
  jarvisActionUrl?: string;
}

export interface MemoryNote {
  id: string;
  fact: string;
  createdAt: string;
}

export interface CompanionSettings {
  userName: string;
  voiceName: string;
  memoryEnabled: boolean;
  showSubtitles: boolean;
  cameraAutoStream: boolean;
  sceneTheme: SceneTheme;
  gestureIntensity: number;
  jarvisAgentUrl: string;
  jarvisAgentToken: string;
  preferredBrowser: BrowserChoice;
}

export type LiveConnectionState =
  | "idle"
  | "connecting"
  | "connected"
  | "error";

export type JarvisActionType =
  | "open_website"
  | "browser_task"
  | "manage_file"
  | "mouse_keyboard"
  | "capture_screen"
  | "explain_code";

export interface JarvisActionRequest {
  actionType: JarvisActionType;
  params: Record<string, unknown>;
  goal?: string;
}

export interface JarvisTaskLogItem {
  id: string;
  title: string;
  actionType: string;
  status: "running" | "completed" | "failed" | "awaiting_confirmation";
  summary: string;
  timestamp: number;
  source: "python-agent" | "workspace" | "browser";
}

export interface JarvisAgentCapabilities {
  platform?: string;
  desktopPath?: string;
  mouseKeyboard?: boolean;
  screenCapture?: boolean;
  clipboard?: boolean;
  playwrightBrowser?: boolean;
  browserOpen?: boolean;
  fileManagement?: boolean;
}

export interface JarvisWorkspaceFile {
  path: string;
  size: number;
  updatedAt: number;
}

export interface JarvisCodeExplanation {
  summary: string;
  rootCause: string;
  fixSteps: string[];
  fixedCode: string;
  emotion?: AvatarEmotion;
  gesture?: AvatarGesture;
}

export interface JarvisPendingConfirmation {
  id: string;
  reason: string;
  request: JarvisActionRequest;
}
