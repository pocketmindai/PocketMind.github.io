import {useCallback, useEffect, useRef, useState} from 'react';
import {Composer} from './components/Composer';
import {MessageList} from './components/MessageList';
import {ModelStatusBanner} from './components/ModelStatusBanner';
import {SettingsModal} from './components/SettingsModal';
import {Sidebar} from './components/Sidebar';
import {TopBar} from './components/TopBar';
import {DEFAULT_MODEL_ID, DEFAULT_SETTINGS, MODEL_OPTIONS} from './config/models';
import {useOnlineStatus} from './hooks/useOnlineStatus';
import type {
  ActiveBackend,
  AppSettings,
  ChatMessage,
  ChatSession,
  DownloadProgressState,
} from './types/chat';
import {
  deleteChatById,
  getAllChats,
  loadSettings,
  saveChat,
  saveSettings,
} from './utils/db';
import {
  exportChatAsJson,
  exportChatAsTxt,
  parseImportedChat,
} from './utils/exportImport';
import {extractDocumentFromFile} from './utils/pdfExtractor';
import {buildAugmentedPrompt, retrieveRelevantChunks} from './utils/rag';
import type {WorkerRequest, WorkerResponse} from './workers/llm.worker';

function createEmptyChat(modelId: string): ChatSession {
  const now = Date.now();
  return {
    id: `chat-${now}-${Math.random().toString(36).slice(2, 6)}`,
    title: 'New Conversation',
    createdAt: now,
    updatedAt: now,
    modelId,
    messages: [],
    documents: [],
  };
}

function triggerFileDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], {type: mimeType});
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export default function App() {
  const isOnline = useOnlineStatus();

  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [chats, setChats] = useState<ChatSession[]>([]);
  const [activeChatId, setActiveChatId] = useState<string>('');
  const [isStorageReady, setIsStorageReady] = useState(false);

  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true,
  );

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const handleChange = (e: MediaQueryListEvent) => {
      setIsSidebarOpen(e.matches);
    };
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [importNotice, setImportNotice] = useState<string | null>(null);

  // Worker & inference state
  const workerRef = useRef<Worker | null>(null);
  const [hasWebGPU, setHasWebGPU] = useState<boolean | null>(null);
  const [cachedModels, setCachedModels] = useState<Record<string, boolean>>({});
  const [loadedModelId, setLoadedModelId] = useState<string | null>(null);
  const [activeBackend, setActiveBackend] = useState<ActiveBackend>(null);
  const [progressState, setProgressState] = useState<DownloadProgressState>({
    status: 'idle',
    progress: 0,
  });
  const [errorAdvice, setErrorAdvice] = useState<{
    title: string;
    message: string;
    suggestedModelId?: string;
  } | null>(null);

  const [isGenerating, setIsGenerating] = useState(false);

  // Refs for latest closures inside worker callbacks
  const activeGenerationRef = useRef<{
    chatId: string;
    assistantMsgId: string;
    requestId: string;
  } | null>(null);
  const pendingPromptRef = useRef<{chatId: string; text: string} | null>(null);
  const chatsRef = useRef<ChatSession[]>(chats);
  const settingsRef = useRef<AppSettings>(settings);

  useEffect(() => {
    chatsRef.current = chats;
  }, [chats]);

  useEffect(() => {
    settingsRef.current = settings;
    document.documentElement.classList.toggle('dark', settings.theme === 'dark');
  }, [settings]);

  // Load persisted IndexedDB chats & settings on startup
  useEffect(() => {
    let cancelled = false;
    async function hydrate() {
      const [loadedSettings, loadedChats] = await Promise.all([
        loadSettings(),
        getAllChats(),
      ]);
      if (cancelled) return;
      setSettings(loadedSettings);

      if (loadedChats.length > 0) {
        setChats(loadedChats);
        setActiveChatId(loadedChats[0].id);
      } else {
        const initial = createEmptyChat(loadedSettings.selectedModelId);
        setChats([initial]);
        setActiveChatId(initial.id);
        await saveChat(initial);
      }
      setIsStorageReady(true);
    }
    void hydrate();
    return () => {
      cancelled = true;
    };
  }, []);

  const postToWorker = useCallback((msg: WorkerRequest) => {
    workerRef.current?.postMessage(msg);
  }, []);

  const dispatchGeneration = useCallback(
    (chatId: string, userText: string) => {
      const targetChat = chatsRef.current.find((c) => c.id === chatId);
      if (!targetChat) return;

      const currentSettings = settingsRef.current;
      const now = Date.now();
      const userMsgId = `msg-u-${now}`;
      const assistantMsgId = `msg-a-${now + 1}`;
      const requestId = `req-${now}`;

      // Retrieve local document chunks if files are attached to this chat
      const matched =
        targetChat.documents.length > 0
          ? retrieveRelevantChunks(userText, targetChat.documents, 3)
          : [];

      const augmentedPrompt = buildAugmentedPrompt(userText, matched);

      const userMsg: ChatMessage = {
        id: userMsgId,
        role: 'user',
        content: userText,
        createdAt: now,
      };

      const assistantPlaceholder: ChatMessage = {
        id: assistantMsgId,
        role: 'assistant',
        content: '',
        createdAt: now + 1,
        matchedSources:
          matched.length > 0
            ? matched.map(({chunk, score}) => ({
                docName: chunk.docName,
                excerpt: chunk.text.slice(0, 120),
                score,
              }))
            : undefined,
      };

      const shouldAutoTitle =
        targetChat.messages.length === 0 &&
        targetChat.title === 'New Conversation';
      const nextTitle = shouldAutoTitle
        ? userText.slice(0, 42) + (userText.length > 42 ? '…' : '')
        : targetChat.title;

      const updatedChat: ChatSession = {
        ...targetChat,
        title: nextTitle,
        updatedAt: now,
        modelId: currentSettings.selectedModelId,
        messages: [...targetChat.messages, userMsg, assistantPlaceholder],
      };

      setChats((prev) =>
        [updatedChat, ...prev.filter((c) => c.id !== chatId)].sort(
          (a, b) => b.updatedAt - a.updatedAt,
        ),
      );
      void saveChat(updatedChat);

      // Build conversation payload (keep last 8 turns to fit small model context window cleanly)
      const recentHistory = targetChat.messages.slice(-8).map((m) => ({
        role: m.role,
        content: m.content,
      }));

      const apiMessages: Array<{
        role: 'system' | 'user' | 'assistant';
        content: string;
      }> = [
        {role: 'system', content: currentSettings.systemPrompt},
        ...recentHistory,
        {role: 'user', content: augmentedPrompt},
      ];

      activeGenerationRef.current = {chatId, assistantMsgId, requestId};
      setIsGenerating(true);
      setErrorAdvice(null);

      postToWorker({
        type: 'generate',
        requestId,
        messages: apiMessages,
        temperature: currentSettings.temperature,
        maxTokens: currentSettings.maxTokens,
      });
    },
    [postToWorker],
  );

  // Initialize Web Worker
  useEffect(() => {
    const worker = new Worker(
      new URL('./workers/llm.worker.ts', import.meta.url),
      {type: 'module'},
    );
    workerRef.current = worker;

    worker.addEventListener('message', (event: MessageEvent<WorkerResponse>) => {
      const msg = event.data;

      if (msg.type === 'capabilities') {
        setHasWebGPU(msg.hasWebGPU);
        postToWorker({
          type: 'check-cached-models',
          modelIds: MODEL_OPTIONS.map((m) => m.id),
        });
        return;
      }

      if (msg.type === 'cached-models') {
        setCachedModels(msg.cachedModels);
        return;
      }

      if (msg.type === 'load-progress') {
        setProgressState({
          status: msg.progress >= 99 ? 'loading' : 'downloading',
          progress: msg.progress,
          file: msg.file,
          loadedBytes: msg.loadedBytes,
          totalBytes: msg.totalBytes,
          message: msg.statusText,
        });
        return;
      }

      if (msg.type === 'model-ready') {
        setLoadedModelId(msg.modelId);
        setActiveBackend(msg.backend);
        setProgressState({status: 'ready', progress: 100});
        setErrorAdvice(null);
        setCachedModels((prev) => ({...prev, [msg.modelId]: true}));

        if (pendingPromptRef.current) {
          const queued = pendingPromptRef.current;
          pendingPromptRef.current = null;
          dispatchGeneration(queued.chatId, queued.text);
        }
        return;
      }

      if (msg.type === 'token') {
        const active = activeGenerationRef.current;
        if (!active || active.requestId !== msg.requestId) return;

        setChats((prev) =>
          prev.map((chat) => {
            if (chat.id !== active.chatId) return chat;
            return {
              ...chat,
              messages: chat.messages.map((m) =>
                m.id === active.assistantMsgId ? {...m, content: msg.text} : m,
              ),
            };
          }),
        );
        return;
      }

      if (msg.type === 'generation-complete') {
        const active = activeGenerationRef.current;
        if (!active || active.requestId !== msg.requestId) return;
        activeGenerationRef.current = null;
        setIsGenerating(false);

        const finishedChat = chatsRef.current.find((c) => c.id === active.chatId);
        if (finishedChat) {
          const stamped: ChatSession = {...finishedChat, updatedAt: Date.now()};
          void saveChat(stamped);
        }
        return;
      }

      if (msg.type === 'cache-cleared') {
        setLoadedModelId(null);
        setActiveBackend(null);
        setProgressState({status: 'idle', progress: 0});
        const emptyCache: Record<string, boolean> = {};
        for (const m of MODEL_OPTIONS) emptyCache[m.id] = false;
        setCachedModels(emptyCache);
        return;
      }

      if (msg.type === 'error') {
        setIsGenerating(false);
        activeGenerationRef.current = null;
        pendingPromptRef.current = null;
        setProgressState((prev) =>
          prev.status === 'downloading' || prev.status === 'loading'
            ? {status: 'error', progress: 0}
            : prev,
        );
        setErrorAdvice({
          title: msg.title,
          message: msg.message,
          suggestedModelId: msg.suggestedModelId,
        });
      }
    });

    worker.postMessage({type: 'check-capabilities'} satisfies WorkerRequest);

    return () => {
      worker.terminate();
      workerRef.current = null;
    };
  }, [dispatchGeneration, postToWorker]);

  // Auto-load model from cache if already downloaded offline
  const hasAutoLoadedRef = useRef(false);
  useEffect(() => {
    if (
      !hasAutoLoadedRef.current &&
      isStorageReady &&
      cachedModels[settings.selectedModelId] &&
      loadedModelId !== settings.selectedModelId &&
      progressState.status === 'idle'
    ) {
      hasAutoLoadedRef.current = true;
      setProgressState({
        status: 'loading',
        progress: 60,
        message: 'Loading cached model…',
      });
      postToWorker({
        type: 'load-model',
        modelId: settings.selectedModelId,
        backendPreference: settings.backendPreference,
      });
    }
  }, [
    isStorageReady,
    cachedModels,
    settings.selectedModelId,
    settings.backendPreference,
    loadedModelId,
    progressState.status,
    postToWorker,
  ]);

  const handleLoadModel = (modelId: string) => {
    setErrorAdvice(null);
    setProgressState({
      status: 'downloading',
      progress: 2,
      message: `Preparing ${
        MODEL_OPTIONS.find((m) => m.id === modelId)?.shortLabel ?? 'model'
      }…`,
    });
    postToWorker({
      type: 'load-model',
      modelId,
      backendPreference: settings.backendPreference,
    });
  };

  const handleUpdateSettings = (partial: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = {...prev, ...partial};
      void saveSettings(next);
      return next;
    });
  };

  const handleSelectModel = (modelId: string) => {
    handleUpdateSettings({selectedModelId: modelId});
    setErrorAdvice(null);
    if (loadedModelId !== modelId) {
      setProgressState({status: 'idle', progress: 0});
    }
  };

  const handleSwitchAndLoad = (modelId: string) => {
    handleUpdateSettings({selectedModelId: modelId});
    handleLoadModel(modelId);
  };

  const activeChat =
    chats.find((c) => c.id === activeChatId) ??
    chats[0] ??
    createEmptyChat(settings.selectedModelId || DEFAULT_MODEL_ID);

  const handleSendMessage = (text: string) => {
    if (isGenerating) return;

    // If model is not loaded yet, trigger download/load and queue prompt
    if (loadedModelId !== settings.selectedModelId) {
      pendingPromptRef.current = {chatId: activeChat.id, text};
      handleLoadModel(settings.selectedModelId);
      return;
    }

    dispatchGeneration(activeChat.id, text);
  };

  const handleStopGenerating = () => {
    postToWorker({type: 'stop'});
  };

  const handleNewChat = () => {
    const fresh = createEmptyChat(settings.selectedModelId);
    setChats((prev) => [fresh, ...prev]);
    setActiveChatId(fresh.id);
    void saveChat(fresh);
  };

  const handleRenameChat = (chatId: string, newTitle: string) => {
    setChats((prev) =>
      prev.map((c) => {
        if (c.id !== chatId) return c;
        const updated = {...c, title: newTitle, updatedAt: Date.now()};
        void saveChat(updated);
        return updated;
      }),
    );
  };

  const handleDeleteChat = (chatId: string) => {
    void deleteChatById(chatId);
    setChats((prev) => {
      const remaining = prev.filter((c) => c.id !== chatId);
      if (remaining.length === 0) {
        const fresh = createEmptyChat(settings.selectedModelId);
        void saveChat(fresh);
        setActiveChatId(fresh.id);
        return [fresh];
      }
      if (activeChatId === chatId) {
        setActiveChatId(remaining[0].id);
      }
      return remaining;
    });
  };

  const handleExportChat = (chatId: string, format: 'txt' | 'json') => {
    const target = chats.find((c) => c.id === chatId);
    if (!target) return;
    const safeSlug =
      target.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'pocketmind-chat';

    if (format === 'json') {
      triggerFileDownload(
        `${safeSlug}.json`,
        exportChatAsJson(target),
        'application/json',
      );
    } else {
      triggerFileDownload(
        `${safeSlug}.txt`,
        exportChatAsTxt(target),
        'text/plain;charset=utf-8',
      );
    }
  };

  const handleImportChatFile = async (file: File) => {
    setImportNotice(null);
    try {
      const text = await file.text();
      const imported = parseImportedChat(text, file.name);
      setChats((prev) => [imported, ...prev]);
      setActiveChatId(imported.id);
      await saveChat(imported);
    } catch (err) {
      setImportNotice(
        err instanceof Error ? err.message : 'Unable to import that chat file.',
      );
    }
  };

  const handleAttachFile = async (file: File) => {
    const doc = await extractDocumentFromFile(file);
    setChats((prev) =>
      prev.map((c) => {
        if (c.id !== activeChat.id) return c;
        const updated = {
          ...c,
          documents: [...c.documents, doc],
          updatedAt: Date.now(),
        };
        void saveChat(updated);
        return updated;
      }),
    );
  };

  const handleRemoveDocument = (docId: string) => {
    setChats((prev) =>
      prev.map((c) => {
        if (c.id !== activeChat.id) return c;
        const updated = {
          ...c,
          documents: c.documents.filter((d) => d.id !== docId),
          updatedAt: Date.now(),
        };
        void saveChat(updated);
        return updated;
      }),
    );
  };

  const isLoadingModel =
    progressState.status === 'downloading' || progressState.status === 'loading';

  return (
    <div className="flex h-dvh w-full flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <TopBar
        isOnline={isOnline}
        theme={settings.theme}
        selectedModelId={settings.selectedModelId}
        cachedModels={cachedModels}
        activeBackend={activeBackend}
        isLoadingModel={isLoadingModel}
        onToggleSidebar={() => setIsSidebarOpen((v) => !v)}
        onSelectModel={handleSelectModel}
        onToggleTheme={() =>
          handleUpdateSettings({
            theme: settings.theme === 'dark' ? 'light' : 'dark',
          })
        }
        onOpenSettings={() => setIsSettingsOpen(true)}
      />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <Sidebar
          isOpen={isSidebarOpen}
          chats={chats}
          activeChatId={activeChat.id}
          onCloseMobile={() => {
            if (window.innerWidth < 1024) setIsSidebarOpen(false);
          }}
          onSelectChat={(id) => setActiveChatId(id)}
          onNewChat={handleNewChat}
          onRenameChat={handleRenameChat}
          onDeleteChat={handleDeleteChat}
          onExportChat={handleExportChat}
          onImportChatFile={(file) => void handleImportChatFile(file)}
        />

        <main className="flex min-w-0 flex-1 flex-col overflow-hidden bg-slate-50 dark:bg-slate-950">
          {importNotice && (
            <div
              role="alert"
              className="mx-auto mt-3 flex w-full max-w-3xl items-center justify-between gap-3 px-3 sm:px-6"
            >
              <div className="flex w-full items-center justify-between rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
                <span>{importNotice}</span>
                <button
                  type="button"
                  onClick={() => setImportNotice(null)}
                  className="font-medium underline"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}

          <ModelStatusBanner
            selectedModelId={settings.selectedModelId}
            isModelLoaded={loadedModelId === settings.selectedModelId}
            loadedModelId={loadedModelId}
            hasWebGPU={hasWebGPU}
            cachedModels={cachedModels}
            progressState={progressState}
            errorAdvice={errorAdvice}
            onLoadModel={handleLoadModel}
            onSwitchAndLoad={handleSwitchAndLoad}
            onDismissError={() => setErrorAdvice(null)}
          />

          <MessageList
            messages={activeChat.messages}
            isGenerating={isGenerating}
            fontSize={settings.fontSize}
            selectedPresetId={settings.selectedPresetId}
            selectedModelId={settings.selectedModelId}
            onUseStarterPrompt={handleSendMessage}
          />

          <Composer
            documents={activeChat.documents}
            isGenerating={isGenerating}
            isLoadingModel={isLoadingModel}
            onSendMessage={handleSendMessage}
            onStopGenerating={handleStopGenerating}
            onAttachFile={handleAttachFile}
            onRemoveDocument={handleRemoveDocument}
          />
        </main>
      </div>

      <SettingsModal
        isOpen={isSettingsOpen}
        settings={settings}
        hasWebGPU={hasWebGPU}
        onClose={() => setIsSettingsOpen(false)}
        onUpdateSettings={handleUpdateSettings}
        onClearModelCache={() => postToWorker({type: 'clear-model-cache'})}
      />
    </div>
  );
}
