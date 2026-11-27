import React from 'react';
import {AlertTriangle, Cpu, Download, HardDriveDownload} from 'lucide-react';
import {MODEL_OPTIONS} from '../config/models';
import type {DownloadProgressState} from '../types/chat';

interface ModelStatusBannerProps {
  selectedModelId: string;
  isModelLoaded: boolean;
  loadedModelId: string | null;
  hasWebGPU: boolean | null;
  cachedModels: Record<string, boolean>;
  progressState: DownloadProgressState;
  errorAdvice: {
    title: string;
    message: string;
    suggestedModelId?: string;
  } | null;
  onLoadModel: (modelId: string) => void;
  onSwitchAndLoad: (modelId: string) => void;
  onDismissError: () => void;
}

function formatMB(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0.0';
  return (bytes / (1024 * 1024)).toFixed(1);
}

export const ModelStatusBanner: React.FC<ModelStatusBannerProps> = ({
  selectedModelId,
  isModelLoaded,
  loadedModelId,
  hasWebGPU,
  cachedModels,
  progressState,
  errorAdvice,
  onLoadModel,
  onSwitchAndLoad,
  onDismissError,
}) => {
  const modelMeta =
    MODEL_OPTIONS.find((m) => m.id === selectedModelId) ?? MODEL_OPTIONS[1];
  const isCached = Boolean(cachedModels[selectedModelId]);
  const isBusy =
    progressState.status === 'downloading' || progressState.status === 'loading';

  // Error banner takes priority when present
  if (errorAdvice) {
    const suggestedModel = errorAdvice.suggestedModelId
      ? MODEL_OPTIONS.find((m) => m.id === errorAdvice.suggestedModelId)
      : undefined;

    return (
      <div
        role="alert"
        className="mx-auto mt-3 w-full max-w-3xl px-3 sm:px-6"
      >
        <div className="rounded-xl border border-rose-300 bg-rose-50 p-4 text-rose-950 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-100">
          <div className="flex items-start gap-3">
            <AlertTriangle
              className="mt-0.5 h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400"
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1">
              <h3 className="font-display text-sm font-semibold">
                {errorAdvice.title}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-rose-800 dark:text-rose-200 sm:text-sm">
                {errorAdvice.message}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {suggestedModel && (
                  <button
                    type="button"
                    onClick={() => onSwitchAndLoad(suggestedModel.id)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-rose-700 px-3 text-xs font-medium text-white hover:bg-rose-800 dark:bg-rose-500 dark:text-slate-950 dark:hover:bg-rose-400"
                  >
                    Switch to {suggestedModel.shortLabel} ({suggestedModel.sizeLabel})
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onLoadModel(selectedModelId)}
                  className="inline-flex h-9 items-center rounded-lg border border-rose-300 bg-white px-3 text-xs font-medium text-rose-900 hover:bg-rose-100 dark:border-rose-700 dark:bg-slate-900 dark:text-rose-100 dark:hover:bg-slate-800"
                >
                  Retry
                </button>
                <button
                  type="button"
                  onClick={onDismissError}
                  className="inline-flex h-9 items-center rounded-lg px-2.5 text-xs font-medium text-rose-700 hover:bg-rose-100 dark:text-rose-300 dark:hover:bg-rose-900/50"
                >
                  Dismiss
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Hide banner once selected model is loaded and ready
  if (isModelLoaded && loadedModelId === selectedModelId && !isBusy) {
    return null;
  }

  // Progress bar during first-time download or WASM/WebGPU initialization
  if (isBusy) {
    const pct = Math.max(2, Math.min(100, progressState.progress));
    const hasBytes =
      typeof progressState.totalBytes === 'number' && progressState.totalBytes > 0;

    return (
      <div
        role="status"
        aria-live="polite"
        className="mx-auto mt-3 w-full max-w-3xl px-3 sm:px-6"
      >
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="font-display text-sm font-semibold text-slate-900 dark:text-white truncate">
                {progressState.message || `Preparing ${modelMeta.shortLabel}…`}
              </p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {isCached
                  ? 'Loading model from local browser cache…'
                  : 'Downloading once and caching locally for offline use.'}
              </p>
            </div>
            <span className="font-mono text-sm font-semibold tabular-nums text-teal-700 dark:text-teal-400 shrink-0">
              {pct}%
            </span>
          </div>

          <div
            aria-label="Model download progress"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
            role="progressbar"
            className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"
          >
            <div
              className="h-full rounded-full bg-teal-600 transition-[width] duration-200 dark:bg-teal-400"
              style={{width: `${pct}%`}}
            />
          </div>

          {hasBytes && (
            <p className="mt-2 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
              {formatMB(progressState.loadedBytes)} MB / {formatMB(progressState.totalBytes)} MB
            </p>
          )}
        </div>
      </div>
    );
  }

  // Idle first-launch prompt before model is loaded into memory
  return (
    <div className="mx-auto mt-3 w-full max-w-3xl px-3 sm:px-6">
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            {isCached ? (
              <HardDriveDownload
                className="h-4 w-4 shrink-0 text-teal-700 dark:text-teal-400"
                aria-hidden="true"
              />
            ) : (
              <Download
                className="h-4 w-4 shrink-0 text-teal-700 dark:text-teal-400"
                aria-hidden="true"
              />
            )}
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              {isCached
                ? `${modelMeta.shortLabel} is cached offline`
                : `First-time setup: ${modelMeta.shortLabel} (${modelMeta.sizeLabel})`}
            </h2>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            {isCached
              ? 'Stored locally in Cache Storage. Click Load Model or send a message to start offline.'
              : `${modelMeta.summary} Downloads once and stays saved on this device.`}
          </p>
          {hasWebGPU === false && (
            <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-300">
              <Cpu className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                WebGPU not detected on this browser — using WASM/CPU fallback automatically.
              </span>
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={() => onLoadModel(selectedModelId)}
          className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 text-sm font-medium text-white transition-colors hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-teal-600 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400 whitespace-nowrap"
        >
          {isCached ? 'Load Cached Model' : `Download (${modelMeta.sizeLabel})`}
        </button>
      </div>
    </div>
  );
};
