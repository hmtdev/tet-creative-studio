import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { SavedProject, SessionSticker, SessionUpload } from '../../types';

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
}

const DB_NAME = 'tet-creative-studio-db';
const DB_VERSION = 1;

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
      },
    });
  }
  return dbPromise;
}

export async function saveProject(project: SavedProject): Promise<void> {
  const db = await getDb();
  await db.put('projects', project);
}

export async function getProject(id: string): Promise<SavedProject | undefined> {
  const db = await getDb();
  return db.get('projects', id);
}

export async function listProjects(): Promise<SavedProject[]> {
  const db = await getDb();
  const all = await db.getAllFromIndex('projects', 'by-updated');
  return all.reverse();
}

export async function deleteProject(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('projects', id);
}

export async function saveSessionSticker(sticker: SessionSticker): Promise<void> {
  const db = await getDb();
  await db.put('stickers', sticker);
}

export async function listSessionStickers(): Promise<SessionSticker[]> {
  const db = await getDb();
  const items = await db.getAll('stickers');
  return items.sort((a, b) => b.createdAt - a.createdAt);
}

export async function deleteSessionSticker(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('stickers', id);
}

export async function saveSessionUpload(upload: SessionUpload): Promise<void> {
  const db = await getDb();
  await db.put('uploads', upload);
}

export async function listSessionUploads(): Promise<SessionUpload[]> {
  const db = await getDb();
  const items = await db.getAll('uploads');
  return items.sort((a, b) => b.createdAt - a.createdAt);
}

export async function deleteSessionUpload(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('uploads', id);
}
