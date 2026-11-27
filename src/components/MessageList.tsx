import React, {useEffect, useRef, useState} from 'react';
import {Check, Copy, FileText, Sparkles} from 'lucide-react';
import {MODEL_OPTIONS, SYSTEM_PROMPT_PRESETS} from '../config/models';
import type {ChatMessage, FontSizeOption} from '../types/chat';
import {MarkdownRenderer} from './MarkdownRenderer';

interface MessageListProps {
  messages: ChatMessage[];
  isGenerating: boolean;
  fontSize: FontSizeOption;
  selectedPresetId: string;
  selectedModelId: string;
  onUseStarterPrompt: (prompt: string) => void;
}

const STARTER_PROMPTS_BY_PRESET: Record<string, string[]> = {
  general: [
    'Summarize the key steps to back up a laptop safely.',
    'Write a polite follow-up email asking about an invoice.',
    'Explain how HTTP caching and Service Workers keep apps offline.',
  ],
  study: [
    'Explain how photosynthesis works step-by-step with a quick quiz.',
    'Teach me Big-O notation using everyday real-world examples.',
    'Give me 3 flashcards on Newton’s laws of motion.',
  ],
  'tech-repair': [
    'My laptop turns on, fans spin, but the screen stays black. What should I check first?',
    'Wi-Fi keeps dropping every 10 minutes on Windows. Walk me through diagnostics.',
    'How do I test if a USB-C charger or battery is failing?',
  ],
  'gov-forms': [
    'Explain what documents are typically needed to renew a passport.',
    'What does "notarized affidavit" mean in plain English?',
    'Create a checklist before submitting a tax or residency application.',
  ],
};

export const MessageList: React.FC<MessageListProps> = ({
  messages,
  isGenerating,
  fontSize,
  selectedPresetId,
  selectedModelId,
  onUseStarterPrompt,
}) => {
  const bottomRef = useRef<HTMLDivElement>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({behavior: 'smooth', block: 'end'});
  }, [messages.length, isGenerating, messages[messages.length - 1]?.content]);

  const fontClass =
    fontSize === 'small'
      ? 'text-sm'
      : fontSize === 'large'
        ? 'text-[17px]'
        : 'text-[15px]';

  const handleCopy = async (id: string, content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  if (messages.length === 0) {
    const activePreset =
      SYSTEM_PROMPT_PRESETS.find((p) => p.id === selectedPresetId) ??
      SYSTEM_PROMPT_PRESETS[0];
    const activeModel =
      MODEL_OPTIONS.find((m) => m.id === selectedModelId) ?? MODEL_OPTIONS[1];
    const starters =
      STARTER_PROMPTS_BY_PRESET[activePreset.id] ??
      STARTER_PROMPTS_BY_PRESET.general;

    return (
      <div className="flex flex-1 flex-col items-center justify-center px-4 py-8">
        <div className="w-full max-w-2xl text-center">
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl text-balance">
            Private AI that stays on your device
          </h1>
          <p className="mx-auto mt-2.5 max-w-xl text-sm leading-relaxed text-slate-600 dark:text-slate-300 text-balance">
            Running {activeModel.shortLabel} locally with zero servers or API keys.
            Active mode: <span className="font-medium text-slate-900 dark:text-white">{activePreset.name}</span>.
          </p>

          <div className="mt-7 grid gap-2.5 text-left sm:grid-cols-3">
            {starters.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => onUseStarterPrompt(prompt)}
                className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-3.5 text-left text-xs leading-relaxed text-slate-700 transition-colors hover:border-teal-600/50 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-teal-500/50 dark:hover:bg-slate-800/80 sm:text-sm"
              >
                <span>{prompt}</span>
                <span className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-teal-700 dark:text-teal-400">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Ask locally</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      role="log"
      aria-label="Chat messages"
      aria-live="polite"
      className="flex-1 overflow-y-auto px-3 py-5 sm:px-6"
    >
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
        {messages.map((msg, idx) => {
          const isUser = msg.role === 'user';
          const isLastAssistant =
            !isUser && idx === messages.length - 1 && isGenerating;

          return (
            <article
              key={msg.id}
              className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
            >
              <div className="mb-1 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {isUser ? 'You' : 'PocketMind'}
                </span>
                <span aria-hidden="true">·</span>
                <time className="tabular-nums">
                  {new Date(msg.createdAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </time>
              </div>

              {isUser ? (
                <div
                  className={`max-w-[88%] rounded-2xl bg-teal-700 px-4 py-3 text-white shadow-xs dark:bg-teal-600 dark:text-white sm:max-w-[78%] ${fontClass}`}
                >
                  <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                </div>
              ) : (
                <div className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3.5 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:px-5 sm:py-4">
                  {msg.content ? (
                    <MarkdownRenderer content={msg.content} fontSizeClass={fontClass} />
                  ) : (
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      Thinking locally…
                    </p>
                  )}

                  {isLastAssistant && msg.content && (
                    <span
                      aria-label="Generating response"
                      className="ml-1 inline-block h-4 w-1.5 animate-pulse rounded-xs bg-teal-600 align-middle dark:bg-teal-400"
                    />
                  )}

                  {msg.matchedSources && msg.matchedSources.length > 0 && (
                    <div className="mt-3 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                      <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                        <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          Matched local excerpts:{' '}
                          {Array.from(
                            new Set(msg.matchedSources.map((s) => s.docName)),
                          ).join(', ')}
                        </span>
                      </p>
                    </div>
                  )}

                  {msg.content && (
                    <div className="mt-3 flex items-center justify-end border-t border-slate-100 pt-2 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => void handleCopy(msg.id, msg.content)}
                        aria-label="Copy assistant reply"
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                      >
                        {copiedId === msg.id ? (
                          <>
                            <Check
                              className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400"
                              aria-hidden="true"
                            />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </article>
          );
        })}
        <div ref={bottomRef} />
      </div>
    </div>
  );
};
