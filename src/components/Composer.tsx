import React, {useRef, useState} from 'react';
import {FileText, Paperclip, Send, Square, X} from 'lucide-react';
import type {AttachedDocument} from '../types/chat';

interface ComposerProps {
  documents: AttachedDocument[];
  isGenerating: boolean;
  isLoadingModel: boolean;
  onSendMessage: (text: string) => void;
  onStopGenerating: () => void;
  onAttachFile: (file: File) => Promise<void>;
  onRemoveDocument: (docId: string) => void;
}

export const Composer: React.FC<ComposerProps> = ({
  documents,
  isGenerating,
  isLoadingModel,
  onSendMessage,
  onStopGenerating,
  onAttachFile,
  onRemoveDocument,
}) => {
  const [input, setInput] = useState('');
  const [isParsingFile, setIsParsingFile] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const handleSubmit = () => {
    const trimmed = input.trim();
    if (!trimmed || isGenerating) return;
    onSendMessage(trimmed);
    setInput('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileError(null);
    setIsParsingFile(true);
    try {
      await onAttachFile(file);
    } catch (err) {
      setFileError(
        err instanceof Error ? err.message : 'Unable to read that document.',
      );
    } finally {
      setIsParsingFile(false);
      e.target.value = '';
    }
  };

  return (
    <div className="shrink-0 border-t border-slate-200 bg-white/95 px-3 py-3 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95 sm:px-6">
      <div className="mx-auto w-full max-w-3xl">
        {/* Local attached documents for Q&A */}
        {documents.length > 0 && (
          <div className="mb-2.5 flex flex-wrap items-center gap-2">
            {documents.map((doc) => (
              <div
                key={doc.id}
                className="inline-flex max-w-full items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <FileText
                  className="h-3.5 w-3.5 shrink-0 text-teal-700 dark:text-teal-400"
                  aria-hidden="true"
                />
                <span className="truncate font-medium max-w-[160px]">{doc.name}</span>
                <span className="tabular-nums text-slate-500 dark:text-slate-400">
                  {doc.chunks.length} chunk{doc.chunks.length === 1 ? '' : 's'}
                </span>
                <button
                  type="button"
                  onClick={() => onRemoveDocument(doc.id)}
                  aria-label={`Remove attached document ${doc.name}`}
                  className="inline-flex h-5 w-5 items-center justify-center rounded text-slate-500 hover:bg-slate-200 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-white"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        )}

        {fileError && (
          <p role="alert" className="mb-2 text-xs text-rose-600 dark:text-rose-400">
            {fileError}
          </p>
        )}

        <div className="flex items-end gap-2 rounded-2xl border border-slate-300 bg-slate-50 p-2 transition-colors focus-within:border-teal-600 focus-within:bg-white dark:border-slate-700 dark:bg-slate-800/80 dark:focus-within:border-teal-400 dark:focus-within:bg-slate-800">
          <button
            type="button"
            disabled={isParsingFile}
            onClick={() => fileInputRef.current?.click()}
            aria-label="Attach .txt or .pdf document for local Q&A"
            title="Attach .txt or .pdf file"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-200/70 hover:text-slate-900 disabled:opacity-50 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
          >
            <Paperclip className="h-4.5 w-4.5" aria-hidden="true" />
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".txt,.md,.pdf,text/plain,application/pdf"
            className="hidden"
            onChange={(e) => void handleFileChange(e)}
          />

          <label htmlFor="chat-composer" className="sr-only">
            Message PocketMind
          </label>
          <textarea
            id="chat-composer"
            ref={textareaRef}
            rows={1}
            value={input}
            placeholder={
              isParsingFile
                ? 'Reading document locally…'
                : documents.length > 0
                  ? 'Ask about your attached document…'
                  : 'Ask anything offline…'
            }
            onChange={(e) => {
              setInput(e.target.value);
              e.target.style.height = 'auto';
              e.target.style.height = `${Math.min(e.target.scrollHeight, 160)}px`;
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSubmit();
              }
            }}
            className="max-h-40 min-h-[44px] flex-1 resize-none bg-transparent py-2.5 text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none dark:text-white dark:placeholder:text-slate-400 sm:text-[15px]"
          />

          {isGenerating ? (
            <button
              type="button"
              onClick={onStopGenerating}
              aria-label="Stop generating"
              className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 text-sm font-medium text-white transition-colors hover:bg-rose-700 dark:bg-rose-500 dark:text-slate-950 dark:hover:bg-rose-400"
            >
              <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              <span>Stop</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSubmit}
              disabled={!input.trim() || isLoadingModel}
              aria-label="Send message"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-700 text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
            >
              <Send className="h-4.5 w-4.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
