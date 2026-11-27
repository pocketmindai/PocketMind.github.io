import React from 'react';
import {Menu, Moon, Settings, Sun, Wifi, WifiOff} from 'lucide-react';
import {MODEL_OPTIONS} from '../config/models';
import type {ActiveBackend, ThemeMode} from '../types/chat';
import {PWAInstallButton} from './PWAInstallButton';

interface TopBarProps {
  isOnline: boolean;
  theme: ThemeMode;
  selectedModelId: string;
  cachedModels: Record<string, boolean>;
  activeBackend: ActiveBackend;
  isLoadingModel: boolean;
  onToggleSidebar: () => void;
  onSelectModel: (modelId: string) => void;
  onToggleTheme: () => void;
  onOpenSettings: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  isOnline,
  theme,
  selectedModelId,
  cachedModels,
  activeBackend,
  isLoadingModel,
  onToggleSidebar,
  onSelectModel,
  onToggleTheme,
  onOpenSettings,
}) => {
  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-1.5 border-b border-slate-200 bg-white/95 px-2 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95 sm:gap-4 sm:px-5">
      {/* Left zone: Sidebar toggle + Brand wordmark */}
      <div className="flex items-center gap-1 shrink-0 sm:gap-2">
        <button
          type="button"
          onClick={onToggleSidebar}
          aria-label="Toggle chat history sidebar"
          className="inline-flex h-10 w-9 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-teal-600 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white sm:w-10"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>

        <span className="font-display text-[15px] font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 sm:text-lg">
          PocketMind
        </span>
      </div>

      {/* Center zone: Model selector dropdown with download sizes */}
      <div className="flex min-w-0 flex-1 items-center justify-center sm:justify-start">
        <label htmlFor="model-selector" className="sr-only">
          Select local AI model
        </label>
        <select
          id="model-selector"
          value={selectedModelId}
          disabled={isLoadingModel}
          onChange={(e) => onSelectModel(e.target.value)}
          className="h-9 w-full min-w-[92px] max-w-[180px] truncate rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs font-medium text-slate-800 transition-colors hover:border-slate-300 focus:border-teal-600 focus:outline-none disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 sm:h-10 sm:max-w-[300px] sm:px-3 sm:text-sm"
        >
          {MODEL_OPTIONS.map((model) => {
            const isCached = cachedModels[model.id];
            return (
              <option key={model.id} value={model.id}>
                {model.shortLabel} ({model.sizeLabel})
                {isCached ? ' · Cached' : ''}
              </option>
            );
          })}
        </select>

        {activeBackend && (
          <span className="ml-2.5 hidden text-xs text-slate-500 dark:text-slate-400 md:inline whitespace-nowrap shrink-0">
            {activeBackend === 'webgpu' ? 'WebGPU' : 'WASM/CPU'}
          </span>
        )}
      </div>

      {/* Right zone: Online/Offline status + PWA install + Theme + Settings */}
      <div className="flex items-center gap-1 shrink-0 sm:gap-2">
        <div
          role="status"
          aria-live="polite"
          aria-label={isOnline ? 'Connection status: Online' : 'Connection status: Offline'}
          className={`inline-flex h-9 items-center gap-1 rounded-lg border px-1.5 text-[11px] font-medium whitespace-nowrap shrink-0 sm:gap-1.5 sm:px-2.5 sm:text-xs ${
            isOnline
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/60 dark:text-emerald-300'
              : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/60 dark:text-amber-300'
          }`}
        >
          {isOnline ? (
            <Wifi className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          )}
          <span>{isOnline ? 'Online' : 'Offline'}</span>
        </div>

        <PWAInstallButton />

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          className="inline-flex h-10 w-9 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-teal-600 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white sm:w-10"
        >
          {theme === 'dark' ? (
            <Sun className="h-4.5 w-4.5" aria-hidden="true" />
          ) : (
            <Moon className="h-4.5 w-4.5" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Open settings"
          className="inline-flex h-10 w-9 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-teal-600 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white sm:w-10"
        >
          <Settings className="h-4.5 w-4.5" aria-hidden="true" />
        </button>
      </div>
    </header>
  );
};
