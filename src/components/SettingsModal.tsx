import React, {useState} from 'react';
import {Trash2, X} from 'lucide-react';
import {SYSTEM_PROMPT_PRESETS} from '../config/models';
import type {AppSettings, BackendPreference, FontSizeOption} from '../types/chat';

interface SettingsModalProps {
  isOpen: boolean;
  settings: AppSettings;
  hasWebGPU: boolean | null;
  onClose: () => void;
  onUpdateSettings: (partial: Partial<AppSettings>) => void;
  onClearModelCache: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  settings,
  hasWebGPU,
  onClose,
  onUpdateSettings,
  onClearModelCache,
}) => {
  const [activeTab, setActiveTab] = useState<'assistant' | 'offline'>('assistant');
  const [confirmClear, setConfirmClear] = useState(false);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-xs sm:p-4"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <h2
            id="settings-modal-title"
            className="font-display text-lg font-semibold text-slate-900 dark:text-white"
          >
            Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Segmented tabs */}
        <div className="border-b border-slate-200 px-5 py-2.5 dark:border-slate-800">
          <div className="inline-flex rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setActiveTab('assistant')}
              className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                activeTab === 'assistant'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              Assistant &amp; Model
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('offline')}
              className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                activeTab === 'offline'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              GitHub Pages &amp; Offline Test
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {activeTab === 'assistant' ? (
            <>
              {/* System Prompt Presets */}
              <section>
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  Role Preset
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Choose a preset or customize the system prompt below to set role, tone, and language.
                </p>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {SYSTEM_PROMPT_PRESETS.map((preset) => {
                    const isSelected = settings.selectedPresetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() =>
                          onUpdateSettings({
                            selectedPresetId: preset.id,
                            systemPrompt: preset.prompt,
                          })
                        }
                        className={`rounded-xl border p-3 text-left transition-colors ${
                          isSelected
                            ? 'border-teal-600 bg-teal-50/70 dark:border-teal-400 dark:bg-teal-950/40'
                            : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800/70'
                        }`}
                      >
                        <div className="text-sm font-medium text-slate-900 dark:text-white">
                          {preset.name}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {preset.description}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Editable System Prompt */}
              <section>
                <label
                  htmlFor="system-prompt-textarea"
                  className="block font-display text-sm font-semibold text-slate-900 dark:text-white"
                >
                  System Prompt
                </label>
                <textarea
                  id="system-prompt-textarea"
                  rows={4}
                  value={settings.systemPrompt}
                  onChange={(e) =>
                    onUpdateSettings({
                      systemPrompt: e.target.value,
                      selectedPresetId: 'custom',
                    })
                  }
                  className="mt-2 w-full rounded-xl border border-slate-300 bg-slate-50 p-3 text-sm leading-relaxed text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus:border-teal-400"
                />
              </section>

              {/* Temperature & Max Tokens */}
              <section className="grid gap-5 sm:grid-cols-2">
                <div>
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="temperature-range"
                      className="text-sm font-medium text-slate-900 dark:text-white"
                    >
                      Temperature
                    </label>
                    <span className="font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                      {settings.temperature.toFixed(1)}
                    </span>
                  </div>
                  <input
                    id="temperature-range"
                    type="range"
                    min={0}
                    max={1.2}
                    step={0.1}
                    value={settings.temperature}
                    onChange={(e) =>
                      onUpdateSettings({temperature: parseFloat(e.target.value)})
                    }
                    className="mt-2 w-full accent-teal-700 dark:accent-teal-400"
                  />
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Lower values (0.2–0.5) are more factual; higher values are more creative.
                  </p>
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="max-tokens-range"
                      className="text-sm font-medium text-slate-900 dark:text-white"
                    >
                      Max Tokens
                    </label>
                    <span className="font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                      {settings.maxTokens}
                    </span>
                  </div>
                  <input
                    id="max-tokens-range"
                    type="range"
                    min={128}
                    max={2048}
                    step={64}
                    value={settings.maxTokens}
                    onChange={(e) =>
                      onUpdateSettings({maxTokens: parseInt(e.target.value, 10)})
                    }
                    className="mt-2 w-full accent-teal-700 dark:accent-teal-400"
                  />
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Maximum reply length per message. Lower values finish faster on CPU.
                  </p>
                </div>
              </section>

              {/* Font size & Theme */}
              <section className="grid gap-5 sm:grid-cols-2">
                <div>
                  <span className="block text-sm font-medium text-slate-900 dark:text-white">
                    Font Size
                  </span>
                  <div className="mt-2 grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
                    {(['small', 'medium', 'large'] as FontSizeOption[]).map((size) => (
                      <button
                        key={size}
                        type="button"
                        onClick={() => onUpdateSettings({fontSize: size})}
                        className={`rounded-md py-1.5 text-xs font-medium capitalize transition-colors ${
                          settings.fontSize === size
                            ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                            : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                        }`}
                      >
                        {size}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="block text-sm font-medium text-slate-900 dark:text-white">
                    Appearance
                  </span>
                  <div className="mt-2 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
                    {(['light', 'dark'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => onUpdateSettings({theme: mode})}
                        className={`rounded-md py-1.5 text-xs font-medium capitalize transition-colors ${
                          settings.theme === mode
                            ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                            : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                        }`}
                      >
                        {mode}
                      </button>
                    ))}
                  </div>
                </div>
              </section>

              {/* Compute backend & Cache reset */}
              <section className="grid gap-5 border-t border-slate-200 pt-5 dark:border-slate-800 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="backend-select"
                    className="block text-sm font-medium text-slate-900 dark:text-white"
                  >
                    Hardware Acceleration
                  </label>
                  <select
                    id="backend-select"
                    value={settings.backendPreference}
                    onChange={(e) =>
                      onUpdateSettings({
                        backendPreference: e.target.value as BackendPreference,
                      })
                    }
                    className="mt-2 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    <option value="auto">
                      Auto ({hasWebGPU ? 'WebGPU available' : 'WASM/CPU fallback'})
                    </option>
                    <option value="webgpu">Prefer WebGPU</option>
                    <option value="wasm">Force WASM / CPU Fallback</option>
                  </select>
                </div>

                <div className="flex flex-col justify-end">
                  {confirmClear ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onClearModelCache();
                          setConfirmClear(false);
                        }}
                        className="h-10 flex-1 rounded-lg bg-rose-600 px-3 text-xs font-medium text-white hover:bg-rose-700"
                      >
                        Confirm Clear Cache
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClear(false)}
                        className="h-10 rounded-lg border border-slate-300 px-3 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmClear(true)}
                      className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      <Trash2 className="h-4 w-4 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                      <span>Clear Cached Model Files</span>
                    </button>
                  )}
                </div>
              </section>
            </>
          ) : (
            <div className="space-y-5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
              <section>
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Host for Free on GitHub Pages
                </h3>
                <ol className="mt-2.5 list-decimal space-y-2 pl-5">
                  <li>
                    Push this project to a GitHub repository. If deploying to a project
                    subpath like <code className="font-mono text-xs">username.github.io/pocketmind/</code>,
                    set <code className="font-mono text-xs">base: &apos;/pocketmind/&apos;</code> in{' '}
                    <code className="font-mono text-xs">vite.config.ts</code>.
                  </li>
                  <li>
                    Run <code className="font-mono text-xs">npm install &amp;&amp; npm run build</code> to
                    generate the static <code className="font-mono text-xs">dist/</code> folder containing{' '}
                    <code className="font-mono text-xs">index.html</code>,{' '}
                    <code className="font-mono text-xs">sw.js</code>,{' '}
                    <code className="font-mono text-xs">manifest.json</code>, and all local WASM files.
                  </li>
                  <li>
                    Publish <code className="font-mono text-xs">dist/</code> via GitHub Actions
                    (<code className="font-mono text-xs">actions/deploy-pages</code>) or push{' '}
                    <code className="font-mono text-xs">dist/</code> to a{' '}
                    <code className="font-mono text-xs">gh-pages</code> branch and enable GitHub Pages in
                    repository Settings (HTTPS is automatic).
                  </li>
                </ol>
              </section>

              <section className="border-t border-slate-200 pt-4 dark:border-slate-800">
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Test 100% Offline Mode
                </h3>
                <ol className="mt-2.5 list-decimal space-y-2 pl-5">
                  <li>Open the hosted HTTPS URL once while online and click Download to cache your chosen model.</li>
                  <li>Verify the top bar shows the model as <code className="font-mono text-xs">Cached</code>.</li>
                  <li>Turn off Wi-Fi or toggle Airplane Mode (or DevTools Network &rarr; Offline).</li>
                  <li>Reload the page or launch the installed PWA from your Home Screen — the badge switches to <strong>Offline</strong>, and the app + AI model run with zero internet connection.</li>
                </ol>
              </section>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex justify-end border-t border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-lg bg-slate-900 px-5 text-sm font-medium text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-200"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
