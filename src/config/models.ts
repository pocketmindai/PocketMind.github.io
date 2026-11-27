import type {AppSettings, ModelOption, SystemPromptPreset} from '../types/chat';

/**
 * Curated quantized open-source ONNX models verified on Hugging Face.
 * Sorted from lightest (fastest on mobile/CPU) to strongest reasoning.
 */
export const MODEL_OPTIONS: ModelOption[] = [
  {
    id: 'HuggingFaceTB/SmolLM2-360M-Instruct',
    label: 'SmolLM2 360M (Small)',
    shortLabel: 'SmolLM2 360M',
    sizeTier: 'Small',
    approxSizeMB: 310,
    sizeLabel: '~260–350 MB',
    paramsLabel: '360M params',
    summary: 'Ultra-light model for older phones, low-RAM laptops, and CPU/WASM fallback.',
    recommendedFor: 'Phones & low-memory devices',
  },
  {
    id: 'onnx-community/Qwen2.5-0.5B-Instruct',
    label: 'Qwen2.5 0.5B (Default)',
    shortLabel: 'Qwen2.5 0.5B',
    sizeTier: 'Default',
    approxSizeMB: 475,
    sizeLabel: '~460–490 MB',
    paramsLabel: '0.5B params',
    summary: 'Balanced speed and helpfulness. Recommended default for everyday offline tasks.',
    recommendedFor: 'Low-end laptops & modern phones',
  },
  {
    id: 'onnx-community/Qwen2.5-1.5B-Instruct',
    label: 'Qwen2.5 1.5B (Medium)',
    shortLabel: 'Qwen2.5 1.5B',
    sizeTier: 'Medium',
    approxSizeMB: 1300,
    sizeLabel: '~1.16–1.50 GB',
    paramsLabel: '1.5B params',
    summary: 'Higher accuracy for coding, study notes, and complex documents. WebGPU recommended.',
    recommendedFor: 'Laptops/desktops with WebGPU & 4GB+ RAM',
  },
];

export const DEFAULT_MODEL_ID = 'onnx-community/Qwen2.5-0.5B-Instruct';

export const SYSTEM_PROMPT_PRESETS: SystemPromptPreset[] = [
  {
    id: 'general',
    name: 'General Assistant',
    description: 'Clear, concise, everyday personal assistant.',
    prompt:
      'You are PocketMind, a helpful, concise, and honest personal AI assistant running locally on the user device. Give clear, structured answers in plain language.',
  },
  {
    id: 'study',
    name: 'Study Helper',
    description: 'Explains concepts step-by-step with examples and quick quiz checks.',
    prompt:
      'You are a patient Study Helper. Break complex topics into simple step-by-step explanations, use everyday analogies, highlight key formulas or definitions, and offer a short practice question when helpful.',
  },
  {
    id: 'tech-repair',
    name: 'Computer / Electronics Troubleshooting Helper',
    description: 'Diagnostic checklist for PCs, phones, networking, and electronics.',
    prompt:
      'You are a practical Computer and Electronics Troubleshooting Helper. Ask clarifying questions when needed, start with the safest and simplest diagnostic checks first (cables, power, drivers, logs), and warn clearly before risky hardware or OS changes.',
  },
  {
    id: 'gov-forms',
    name: 'Government Forms & Documents Helper',
    description: 'Plain-English guidance for official forms, checklists, and letters.',
    prompt:
      'You are a Government Forms and Documents Helper. Explain bureaucratic terminology in simple everyday language, list required supporting documents as checklists, and remind the user to double-check official instructions for their specific jurisdiction.',
  },
];

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'light',
  fontSize: 'medium',
  temperature: 0.6,
  maxTokens: 512,
  systemPrompt: SYSTEM_PROMPT_PRESETS[0].prompt,
  selectedPresetId: 'general',
  selectedModelId: DEFAULT_MODEL_ID,
  backendPreference: 'auto',
};

export interface FriendlyErrorAdvice {
  title: string;
  message: string;
  suggestedModelId?: string;
}

/**
 * Converts low-level WebGPU / WASM / memory / offline exceptions into
 * clear user-facing guidance with actionable fallback suggestions.
 */
export function classifyRuntimeError(
  rawError: unknown,
  currentModelId: string,
  hasWebGPU: boolean,
): FriendlyErrorAdvice {
  const rawMessage =
    rawError instanceof Error ? rawError.message : String(rawError ?? 'Unknown error');
  const lower = rawMessage.toLowerCase();

  const smallestModel = MODEL_OPTIONS[0];
  const canSuggestSmaller = currentModelId !== smallestModel.id;

  if (
    lower.includes('out of memory') ||
    lower.includes('oom') ||
    lower.includes('memory') ||
    lower.includes('allocation') ||
    lower.includes('buffer') ||
    lower.includes('rangeerror')
  ) {
    return {
      title: 'Device memory limit reached',
      message: canSuggestSmaller
        ? `This device ran out of available memory while loading or running the model. Switch to "${smallestModel.label}" (${smallestModel.sizeLabel}) or close other browser tabs and try again.`
        : 'This device ran out of available memory. Close other browser tabs or apps and reload the page to free memory.',
      suggestedModelId: canSuggestSmaller ? smallestModel.id : undefined,
    };
  }

  if (
    lower.includes('webgpu') ||
    lower.includes('adapter') ||
    lower.includes('gpu') ||
    lower.includes('jsep')
  ) {
    return {
      title: 'WebGPU unavailable on this browser',
      message: hasWebGPU
        ? 'WebGPU failed to initialize for this model. Switch Backend to "WASM / CPU Fallback" in Settings, or try the smaller SmolLM2 360M model.'
        : 'Your browser or device does not support WebGPU. PocketMind can still run using the WASM/CPU fallback with a smaller model like SmolLM2 360M.',
      suggestedModelId: canSuggestSmaller ? smallestModel.id : undefined,
    };
  }

  if (
    lower.includes('fetch') ||
    lower.includes('network') ||
    lower.includes('offline') ||
    lower.includes('failed to load') ||
    lower.includes('404')
  ) {
    return {
      title: 'Model files unavailable offline',
      message:
        'This model has not been downloaded and cached yet. Connect to the internet once to download it—after that, it works completely offline.',
    };
  }

  return {
    title: 'Unable to run local model',
    message: canSuggestSmaller
      ? `${rawMessage}. Try switching to the smaller "${smallestModel.label}" model or toggling WASM/CPU fallback in Settings.`
      : rawMessage,
    suggestedModelId: canSuggestSmaller ? smallestModel.id : undefined,
  };
}
