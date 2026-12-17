import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { SavedProject, SessionSticker, SessionUpload, TetTemplate } from '../../types';
import { getOrCreateAnonymousId } from './anonymousId';

interface DeviceMetaRecord {
  key: string;
  value: string | number;
  updatedAt: number;
}

export interface SavedAiTemplateRecord {
  id: string;
  anonymousId?: string;
  prompt: string;
  summary: string;
  template: TetTemplate;
  createdAt: number;
}

interface TetStudioDB extends DBSchema {
  projects: {
    key: string;
    value: SavedProject;
    indexes: { 'by-updated': number };
  };
  stickers: {
    key: string;
    value: SessionSticker;
  };
  uploads: {
    key: string;
    value: SessionUpload;
  };
  aiTemplates: {
    key: string;
    value: SavedAiTemplateRecord;
    indexes: { 'by-created': number };
  };
  meta: {
    key: string;
    value: DeviceMetaRecord;
  };
}

const DB_NAME = 'tet-creative-studio-db';
const DB_VERSION = 3;

let dbPromise: Promise<IDBPDatabase<TetStudioDB>> | null = null;

function getDb(): Promise<IDBPDatabase<TetStudioDB>> {
  if (!dbPromise) {
    dbPromise = openDB<TetStudioDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('projects')) {
          const store = db.createObjectStore('projects', { keyPath: 'id' });
          store.createIndex('by-updated', 'updatedAt');
        }
        if (!db.objectStoreNames.contains('stickers')) {
          db.createObjectStore('stickers', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('uploads')) {
          db.createObjectStore('uploads', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('aiTemplates')) {
          const store = db.createObjectStore('aiTemplates', { keyPath: 'id' });
          store.createIndex('by-created', 'createdAt');
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta', { keyPath: 'key' });
        }
      },
    });
  }
  return dbPromise;
}

/**
 * Binds the local IndexedDB database to this device's anonymous ID and
 * seamlessly adopts any legacy local records created before anonymous IDs existed.
 */
export async function initDeviceStorage(anonymousId = getOrCreateAnonymousId()): Promise<void> {
  const db = await getDb();
  const now = Date.now();
  await db.put('meta', { key: 'anonymousId', value: anonymousId, updatedAt: now });

  const stores = ['projects', 'stickers', 'uploads'] as const;
  for (const storeName of stores) {
    const tx = db.transaction(storeName, 'readwrite');
    let cursor = await tx.store.openCursor();
    while (cursor) {
      if (!cursor.value.anonymousId) {
        await cursor.update({ ...cursor.value, anonymousId });
      }
      cursor = await cursor.continue();
    }
    await tx.done;
  }
}

function matchesDevice(ownerId: string | undefined, targetId: string): boolean {
  return !ownerId || ownerId === targetId;
}

export async function saveProject(project: SavedProject): Promise<void> {
  const db = await getDb();
  const anonymousId = project.anonymousId ?? getOrCreateAnonymousId();
  await db.put('projects', { ...project, anonymousId });
}

export async function getProject(
  id: string,
  anonymousId = getOrCreateAnonymousId()
): Promise<SavedProject | undefined> {
  const db = await getDb();
  const item = await db.get('projects', id);
  if (!item || !matchesDevice(item.anonymousId, anonymousId)) return undefined;
  return item;
}

export async function listProjects(
  anonymousId = getOrCreateAnonymousId()
): Promise<SavedProject[]> {
  const db = await getDb();
  const all = await db.getAllFromIndex('projects', 'by-updated');
  return all.filter((item) => matchesDevice(item.anonymousId, anonymousId)).reverse();
}

export async function deleteProject(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('projects', id);
}

export async function saveSessionSticker(sticker: SessionSticker): Promise<void> {
  const db = await getDb();
  const anonymousId = sticker.anonymousId ?? getOrCreateAnonymousId();
  await db.put('stickers', { ...sticker, anonymousId });
}

export async function listSessionStickers(
  anonymousId = getOrCreateAnonymousId()
): Promise<SessionSticker[]> {
  const db = await getDb();
  const items = await db.getAll('stickers');
  return items
    .filter((item) => matchesDevice(item.anonymousId, anonymousId))
    .sort((a, b) => b.createdAt - a.createdAt);
}

export async function deleteSessionSticker(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('stickers', id);
}

export async function saveSessionUpload(upload: SessionUpload): Promise<void> {
  const db = await getDb();
  const anonymousId = upload.anonymousId ?? getOrCreateAnonymousId();
  await db.put('uploads', { ...upload, anonymousId });
}

export async function listSessionUploads(
  anonymousId = getOrCreateAnonymousId()
): Promise<SessionUpload[]> {
  const db = await getDb();
  const items = await db.getAll('uploads');
  return items
    .filter((item) => matchesDevice(item.anonymousId, anonymousId))
    .sort((a, b) => b.createdAt - a.createdAt);
}

export async function deleteSessionUpload(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('uploads', id);
}

export async function saveAiTemplateRecord(record: SavedAiTemplateRecord): Promise<void> {
  const db = await getDb();
  const anonymousId = record.anonymousId ?? getOrCreateAnonymousId();
  await db.put('aiTemplates', { ...record, anonymousId });
}

export async function getAiTemplateRecord(
  id: string,
  anonymousId = getOrCreateAnonymousId()
): Promise<SavedAiTemplateRecord | undefined> {
  const db = await getDb();
  const item = await db.get('aiTemplates', id);
  if (!item || !matchesDevice(item.anonymousId, anonymousId)) return undefined;
  return item;
}

export async function listAiTemplateRecords(
  anonymousId = getOrCreateAnonymousId()
): Promise<SavedAiTemplateRecord[]> {
  const db = await getDb();
  const all = await db.getAllFromIndex('aiTemplates', 'by-created');
  return all.filter((item) => matchesDevice(item.anonymousId, anonymousId)).reverse();
}

export async function deleteAiTemplateRecord(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('aiTemplates', id);
}
