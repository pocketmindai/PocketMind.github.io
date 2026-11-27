/// <reference lib="webworker" />
import {
  env,
  InterruptableStoppingCriteria,
  pipeline,
  TextStreamer,
  type TextGenerationPipeline,
} from '@huggingface/transformers';
import {classifyRuntimeError} from '../config/models';
import type {ActiveBackend, BackendPreference} from '../types/chat';

// Keep all WASM runtime binaries local (no runtime CDN dependency)
env.allowLocalModels = false;
env.useBrowserCache = true;
if (env.backends?.onnx?.wasm) {
  const baseUrl = import.meta.env.BASE_URL || '/';
  env.backends.onnx.wasm.wasmPaths = new URL(
    `${baseUrl.replace(/\/$/, '')}/ort/`,
    self.location.origin,
  ).href;
}

export type WorkerRequest =
  | {type: 'check-capabilities'}
  | {
      type: 'load-model';
      modelId: string;
      backendPreference: BackendPreference;
    }
  | {
      type: 'generate';
      requestId: string;
      messages: Array<{role: 'system' | 'user' | 'assistant'; content: string}>;
      temperature: number;
      maxTokens: number;
    }
  | {type: 'stop'}
  | {type: 'check-cached-models'; modelIds: string[]}
  | {type: 'clear-model-cache'};

export type WorkerResponse =
  | {
      type: 'capabilities';
      hasWebGPU: boolean;
      cachedModels: Record<string, boolean>;
    }
  | {
      type: 'cached-models';
      cachedModels: Record<string, boolean>;
    }
  | {
      type: 'load-progress';
      modelId: string;
      progress: number;
      file?: string;
      loadedBytes?: number;
      totalBytes?: number;
      statusText: string;
    }
  | {
      type: 'model-ready';
      modelId: string;
      backend: ActiveBackend;
    }
  | {
      type: 'token';
      requestId: string;
      text: string;
    }
  | {
      type: 'generation-complete';
      requestId: string;
      stopped: boolean;
    }
  | {
      type: 'error';
      requestId?: string;
      title: string;
      message: string;
      suggestedModelId?: string;
    }
  | {type: 'cache-cleared'};

let activeGenerator: TextGenerationPipeline | null = null;
let loadedModelId: string | null = null;
let loadedBackend: ActiveBackend = null;
const stoppingCriteria = new InterruptableStoppingCriteria();

async function detectWebGPU(): Promise<boolean> {
  try {
    const gpu = (navigator as unknown as {gpu?: {requestAdapter: () => Promise<unknown>}}).gpu;
    if (!gpu) return false;
    const adapter = await gpu.requestAdapter();
    return Boolean(adapter);
  } catch {
    return false;
  }
}

async function inspectCachedModels(modelIds: string[]): Promise<Record<string, boolean>> {
  const result: Record<string, boolean> = {};
  for (const id of modelIds) {
    result[id] = false;
  }
  try {
    if (typeof caches === 'undefined') return result;
    const cache = await caches.open('transformers-cache');
    const keys = await cache.keys();
    for (const id of modelIds) {
      result[id] = keys.some(
        (req) => req.url.includes(id) && req.url.includes('.onnx'),
      );
    }
  } catch {
    // Ignore Cache API read errors
  }
  return result;
}

async function createPipelineForBackend(
  modelId: string,
  backend: 'webgpu' | 'wasm',
  onProgress: (info: Record<string, unknown>) => void,
): Promise<TextGenerationPipeline> {
  const dtype = backend === 'webgpu' ? 'q4f16' : 'int8';
  // Use generic options object cleanly typed for Transformers.js v3
  const pipe = await pipeline('text-generation', modelId, {
    device: backend,
    dtype,
    progress_callback: onProgress,
  });
  return pipe as TextGenerationPipeline;
}

self.addEventListener('message', async (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data;

  if (msg.type === 'check-capabilities') {
    const hasWebGPU = await detectWebGPU();
    self.postMessage({
      type: 'capabilities',
      hasWebGPU,
      cachedModels: {},
    } satisfies WorkerResponse);
    return;
  }

  if (msg.type === 'check-cached-models') {
    const cachedModels = await inspectCachedModels(msg.modelIds);
    self.postMessage({
      type: 'cached-models',
      cachedModels,
    } satisfies WorkerResponse);
    return;
  }

  if (msg.type === 'clear-model-cache') {
    try {
      if (typeof caches !== 'undefined') {
        await caches.delete('transformers-cache');
        await caches.delete('pocketmind-model-weights');
      }
      activeGenerator = null;
      loadedModelId = null;
      loadedBackend = null;
      self.postMessage({type: 'cache-cleared'} satisfies WorkerResponse);
    } catch (err) {
      self.postMessage({
        type: 'error',
        title: 'Failed to clear cache',
        message: err instanceof Error ? err.message : String(err),
      } satisfies WorkerResponse);
    }
    return;
  }

  if (msg.type === 'stop') {
    stoppingCriteria.interrupt();
    return;
  }

  if (msg.type === 'load-model') {
    const hasWebGPU = await detectWebGPU();
    let targetBackend: 'webgpu' | 'wasm' =
      msg.backendPreference === 'wasm'
        ? 'wasm'
        : msg.backendPreference === 'webgpu'
          ? 'webgpu'
          : hasWebGPU
            ? 'webgpu'
            : 'wasm';

    if (
      activeGenerator &&
      loadedModelId === msg.modelId &&
      loadedBackend === targetBackend
    ) {
      self.postMessage({
        type: 'model-ready',
        modelId: msg.modelId,
        backend: targetBackend,
      } satisfies WorkerResponse);
      return;
    }

    // Dispose previous pipeline before loading a new model to free GPU/WASM RAM
    if (activeGenerator && typeof activeGenerator.dispose === 'function') {
      try {
        await activeGenerator.dispose();
      } catch {
        // Ignore disposal errors
      }
      activeGenerator = null;
      loadedModelId = null;
      loadedBackend = null;
    }

    const fileProgressMap = new Map<string, {loaded: number; total: number}>();

    const handleProgress = (info: Record<string, unknown>) => {
      const status = String(info.status ?? '');
      const file = typeof info.file === 'string' ? info.file : undefined;
      if (status === 'progress' && file) {
        const loaded = typeof info.loaded === 'number' ? info.loaded : 0;
        const total = typeof info.total === 'number' ? info.total : 0;
        fileProgressMap.set(file, {loaded, total});
        let sumLoaded = 0;
        let sumTotal = 0;
        for (const entry of fileProgressMap.values()) {
          sumLoaded += entry.loaded;
          sumTotal += entry.total;
        }
        const pct =
          sumTotal > 0
            ? Math.min(99, Math.round((sumLoaded / sumTotal) * 100))
            : typeof info.progress === 'number'
              ? Math.round(info.progress)
              : 0;
        self.postMessage({
          type: 'load-progress',
          modelId: msg.modelId,
          progress: pct,
          file,
          loadedBytes: sumLoaded,
          totalBytes: sumTotal,
          statusText: `Downloading ${file.split('/').pop() ?? 'model'}`,
        } satisfies WorkerResponse);
      } else if (status === 'initiate' && file) {
        self.postMessage({
          type: 'load-progress',
          modelId: msg.modelId,
          progress: 2,
          file,
          statusText: `Preparing ${file.split('/').pop() ?? 'model files'}…`,
        } satisfies WorkerResponse);
      } else if (status === 'ready') {
        self.postMessage({
          type: 'load-progress',
          modelId: msg.modelId,
          progress: 100,
          statusText: 'Initializing inference runtime…',
        } satisfies WorkerResponse);
      }
    };

    try {
      try {
        activeGenerator = await createPipelineForBackend(
          msg.modelId,
          targetBackend,
          handleProgress,
        );
      } catch (primaryErr) {
        // Automatic fallback from WebGPU to WASM/CPU if user chose 'auto'
        if (targetBackend === 'webgpu' && msg.backendPreference === 'auto') {
          targetBackend = 'wasm';
          self.postMessage({
            type: 'load-progress',
            modelId: msg.modelId,
            progress: 15,
            statusText: 'WebGPU failed, falling back to WASM/CPU…',
          } satisfies WorkerResponse);
          activeGenerator = await createPipelineForBackend(
            msg.modelId,
            'wasm',
            handleProgress,
          );
        } else {
          throw primaryErr;
        }
      }

      loadedModelId = msg.modelId;
      loadedBackend = targetBackend;

      self.postMessage({
        type: 'model-ready',
        modelId: msg.modelId,
        backend: targetBackend,
      } satisfies WorkerResponse);
    } catch (err) {
      const advice = classifyRuntimeError(err, msg.modelId, hasWebGPU);
      self.postMessage({
        type: 'error',
        title: advice.title,
        message: advice.message,
        suggestedModelId: advice.suggestedModelId,
      } satisfies WorkerResponse);
    }
    return;
  }

  if (msg.type === 'generate') {
    if (!activeGenerator) {
      self.postMessage({
        type: 'error',
        requestId: msg.requestId,
        title: 'No model loaded',
        message: 'Download and initialize a model before sending a message.',
      } satisfies WorkerResponse);
      return;
    }

    stoppingCriteria.reset();
    let accumulated = '';

    try {
      const streamer = new TextStreamer(activeGenerator.tokenizer, {
        skip_prompt: true,
        skip_special_tokens: true,
        callback_function: (chunkText: string) => {
          accumulated += chunkText;
          self.postMessage({
            type: 'token',
            requestId: msg.requestId,
            text: accumulated,
          } satisfies WorkerResponse);
        },
      });

      await activeGenerator(msg.messages, {
        max_new_tokens: msg.maxTokens,
        temperature: msg.temperature,
        do_sample: msg.temperature > 0.05,
        top_p: 0.92,
        repetition_penalty: 1.08,
        streamer,
        stopping_criteria: [stoppingCriteria],
      });

      self.postMessage({
        type: 'generation-complete',
        requestId: msg.requestId,
        stopped: stoppingCriteria.interrupted,
      } satisfies WorkerResponse);
    } catch (err) {
      const hasWebGPU = await detectWebGPU();
      const advice = classifyRuntimeError(
        err,
        loadedModelId ?? 'unknown',
        hasWebGPU,
      );
      self.postMessage({
        type: 'error',
        requestId: msg.requestId,
        title: advice.title,
        message: advice.message,
        suggestedModelId: advice.suggestedModelId,
      } satisfies WorkerResponse);
    }
  }
});
