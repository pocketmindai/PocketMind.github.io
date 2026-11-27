import React, {useRef, useState} from 'react';
import {
  Check,
  Download,
  MessageSquarePlus,
  Pencil,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {ChatSession} from '../types/chat';

interface SidebarProps {
  isOpen: boolean;
  chats: ChatSession[];
  activeChatId: string;
  onCloseMobile: () => void;
  onSelectChat: (chatId: string) => void;
  onNewChat: () => void;
  onRenameChat: (chatId: string, newTitle: string) => void;
  onDeleteChat: (chatId: string) => void;
  onExportChat: (chatId: string, format: 'txt' | 'json') => void;
  onImportChatFile: (file: File) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  isOpen,
  chats,
  activeChatId,
  onCloseMobile,
  onSelectChat,
  onNewChat,
  onRenameChat,
  onDeleteChat,
  onExportChat,
  onImportChatFile,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [exportMenuId, setExportMenuId] = useState<string | null>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  const startRename = (chat: ChatSession) => {
    setEditingId(chat.id);
    setDraftTitle(chat.title);
    setExportMenuId(null);
  };

  const commitRename = (chatId: string) => {
    const trimmed = draftTitle.trim();
    if (trimmed) {
      onRenameChat(chatId, trimmed);
    }
    setEditingId(null);
  };

  const formatShortDate = (ts: number) => {
    const d = new Date(ts);
    const now = new Date();
    if (d.toDateString() === now.toDateString()) {
      return d.toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'});
    }
    return d.toLocaleDateString([], {month: 'short', day: 'numeric'});
  };

  return (
    <>
      {/* Mobile backdrop */}
      {isOpen && (
        <div
          aria-hidden="true"
          onClick={onCloseMobile}
          className="fixed inset-0 z-30 bg-slate-950/45 backdrop-blur-xs lg:hidden"
        />
      )}

      <aside
        aria-label="Chat history"
        className={`fixed inset-y-0 left-0 z-40 flex w-72 flex-col border-r border-slate-200 bg-slate-50 transition-transform duration-200 ease-out dark:border-slate-800 dark:bg-slate-900 lg:static lg:z-auto ${
          isOpen
            ? 'translate-x-0'
            : '-translate-x-full lg:hidden'
        }`}
      >
        {/* Sidebar header actions */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 p-3 dark:border-slate-800">
          <button
            type="button"
            onClick={() => {
              onNewChat();
              onCloseMobile();
            }}
            className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-teal-700 px-3.5 text-sm font-medium text-white transition-colors hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-teal-600 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400 whitespace-nowrap"
          >
            <MessageSquarePlus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>New Chat</span>
          </button>

          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            aria-label="Import chat from .json or .txt file"
            title="Import chat (.json / .txt)"
            className="inline-flex h-11 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            <span>Import</span>
          </button>

          <input
            ref={importInputRef}
            type="file"
            accept=".json,.txt,application/json,text/plain"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                onImportChatFile(file);
                e.target.value = '';
              }
            }}
          />

          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close sidebar"
            className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:bg-slate-800 lg:hidden"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Chat list */}
        <nav aria-label="Saved conversations" className="flex-1 overflow-y-auto p-2.5 space-y-1">
          {chats.length === 0 ? (
            <p className="px-3 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
              No saved chats yet. Start a conversation to save it offline.
            </p>
          ) : (
            chats.map((chat) => {
              const isActive = chat.id === activeChatId;
              const isEditing = editingId === chat.id;
              const showExport = exportMenuId === chat.id;

              return (
                <div
                  key={chat.id}
                  className={`group rounded-xl border transition-colors ${
                    isActive
                      ? 'border-teal-600/30 bg-white shadow-xs dark:border-teal-500/30 dark:bg-slate-800'
                      : 'border-transparent hover:bg-slate-200/50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  {isEditing ? (
                    <div className="flex items-center gap-1.5 p-2">
                      <label htmlFor={`rename-${chat.id}`} className="sr-only">
                        Rename chat
                      </label>
                      <input
                        id={`rename-${chat.id}`}
                        type="text"
                        value={draftTitle}
                        autoFocus
                        onChange={(e) => setDraftTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitRename(chat.id);
                          if (e.key === 'Escape') setEditingId(null);
                        }}
                        className="h-9 min-w-0 flex-1 rounded-md border border-teal-600 bg-white px-2.5 text-sm text-slate-900 focus:outline-none dark:bg-slate-900 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() => commitRename(chat.id)}
                        aria-label={`Save title for ${chat.title}`}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-md bg-teal-700 text-white hover:bg-teal-800 dark:bg-teal-500 dark:text-slate-950"
                      >
                        <Check className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        aria-label="Cancel rename"
                        className="inline-flex h-9 w-9 items-center justify-center rounded-md text-slate-500 hover:bg-slate-200 dark:text-slate-400 dark:hover:bg-slate-700"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1 p-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectChat(chat.id);
                          onCloseMobile();
                        }}
                        className="flex min-w-0 flex-1 flex-col items-start rounded-lg px-2 py-1.5 text-left"
                      >
                        <span
                          className={`w-full truncate text-sm font-medium ${
                            isActive
                              ? 'text-slate-900 dark:text-white'
                              : 'text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          {chat.title}
                        </span>
                        <span className="mt-0.5 text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                          {chat.messages.length} msg{chat.messages.length === 1 ? '' : 's'} ·{' '}
                          {formatShortDate(chat.updatedAt)}
                        </span>
                      </button>

                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => startRename(chat)}
                          aria-label={`Rename "${chat.title}"`}
                          title="Rename"
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-200/80 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-white"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setExportMenuId(showExport ? null : chat.id)
                          }
                          aria-label={`Export "${chat.title}"`}
                          aria-expanded={showExport}
                          title="Export (.txt / .json)"
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-200/80 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-white"
                        >
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteChat(chat.id)}
                          aria-label={`Delete "${chat.title}"`}
                          title="Delete"
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-rose-100 hover:text-rose-700 dark:text-slate-400 dark:hover:bg-rose-950/60 dark:hover:text-rose-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  )}

                  {showExport && !isEditing && (
                    <div className="flex items-center gap-2 border-t border-slate-200/70 px-3 py-2 dark:border-slate-700/70">
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Export:
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          onExportChat(chat.id, 'txt');
                          setExportMenuId(null);
                        }}
                        className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-700"
                      >
                        .txt
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onExportChat(chat.id, 'json');
                          setExportMenuId(null);
                        }}
                        className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-700"
                      >
                        .json
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </nav>

        {/* Quiet offline storage footer */}
        <div className="border-t border-slate-200 px-4 py-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
          Stored locally in IndexedDB · Zero server calls
        </div>
      </aside>
    </>
  );
};
