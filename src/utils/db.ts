import {DEFAULT_SETTINGS} from '../config/models';
import type {AppSettings, ChatSession} from '../types/chat';

const DB_NAME = 'pocketmind-db';
const DB_VERSION = 1;
const CHATS_STORE = 'chats';
const SETTINGS_STORE = 'settings';
const SETTINGS_KEY = 'app-settings';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not supported in this browser.'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(CHATS_STORE)) {
        const store = db.createObjectStore(CHATS_STORE, {keyPath: 'id'});
        store.createIndex('updatedAt', 'updatedAt', {unique: false});
      }
      if (!db.objectStoreNames.contains(SETTINGS_STORE)) {
        db.createObjectStore(SETTINGS_STORE);
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB.'));
  });
}

export async function getAllChats(): Promise<ChatSession[]> {
  try {
    const db = await openDatabase();
    return await new Promise<ChatSession[]>((resolve, reject) => {
      const tx = db.transaction(CHATS_STORE, 'readonly');
      const store = tx.objectStore(CHATS_STORE);
      const req = store.getAll();
      req.onsuccess = () => {
        const chats = (req.result as ChatSession[]) || [];
        chats.sort((a, b) => b.updatedAt - a.updatedAt);
        resolve(chats);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function saveChat(chat: ChatSession): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(CHATS_STORE, 'readwrite');
      const store = tx.objectStore(CHATS_STORE);
      store.put(chat);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Gracefully ignore if storage quota or private mode blocks writes
  }
}

export async function deleteChatById(chatId: string): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(CHATS_STORE, 'readwrite');
      tx.objectStore(CHATS_STORE).delete(chatId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore storage error
  }
}

export async function loadSettings(): Promise<AppSettings> {
  try {
    const db = await openDatabase();
    const stored = await new Promise<Partial<AppSettings> | undefined>((resolve, reject) => {
      const tx = db.transaction(SETTINGS_STORE, 'readonly');
      const req = tx.objectStore(SETTINGS_STORE).get(SETTINGS_KEY);
      req.onsuccess = () => resolve(req.result as Partial<AppSettings> | undefined);
      req.onerror = () => reject(req.error);
    });
    return {...DEFAULT_SETTINGS, ...(stored ?? {})};
  } catch {
    return {...DEFAULT_SETTINGS};
  }
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(SETTINGS_STORE, 'readwrite');
      tx.objectStore(SETTINGS_STORE).put(settings, SETTINGS_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore storage error
  }
}
