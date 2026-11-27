export type ThemeMode = 'light' | 'dark';
export type FontSizeOption = 'small' | 'medium' | 'large';
export type BackendPreference = 'auto' | 'webgpu' | 'wasm';
export type ActiveBackend = 'webgpu' | 'wasm' | null;

export interface ModelOption {
  id: string;
  label: string;
  shortLabel: string;
  sizeTier: 'Small' | 'Default' | 'Medium';
  approxSizeMB: number;
  sizeLabel: string;
  paramsLabel: string;
  summary: string;
  recommendedFor: string;
}

export interface SystemPromptPreset {
  id: string;
  name: string;
  description: string;
  prompt: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
  /** Optional document snippets matched during local Q&A */
  matchedSources?: Array<{
    docName: string;
    excerpt: string;
    score: number;
  }>;
}

export interface DocumentChunk {
  id: string;
  docId: string;
  docName: string;
  index: number;
  text: string;
}

export interface AttachedDocument {
  id: string;
  name: string;
  sizeBytes: number;
  charCount: number;
  chunks: DocumentChunk[];
  addedAt: number;
}

export interface ChatSession {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  modelId: string;
  messages: ChatMessage[];
  documents: AttachedDocument[];
}

export interface AppSettings {
  theme: ThemeMode;
  fontSize: FontSizeOption;
  temperature: number;
  maxTokens: number;
  systemPrompt: string;
  selectedPresetId: string;
  selectedModelId: string;
  backendPreference: BackendPreference;
}

export interface DownloadProgressState {
  status: 'idle' | 'downloading' | 'loading' | 'ready' | 'error';
  progress: number; // 0 to 100
  file?: string;
  loadedBytes?: number;
  totalBytes?: number;
  message?: string;
}
