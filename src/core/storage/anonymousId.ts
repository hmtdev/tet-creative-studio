import type { ToolCategory } from '../../types';

export const ANONYMOUS_ID_STORAGE_KEY = 'tet_studio_anonymous_id';
const DEVICE_CREATED_AT_KEY = 'tet_studio_device_created_at';
const ANONYMOUS_ID_REGEX = /^anon-[a-z0-9-]{8,64}$/;
const MAX_HISTORY_ITEMS = 30;

export interface LocalSubmittedSticker {
  code: string;
  name: string;
  status: 'pending' | 'approved' | 'rejected';
  submittedAt: number;
}

export interface LocalSubmittedTemplate {
  id: string;
  name: string;
  status: 'pending' | 'approved' | 'rejected';
  submittedAt: number;
}

export interface LocalSubmittedAiRequest {
  id: string;
  kind: 'template' | 'sticker';
  title: string;
  category?: ToolCategory;
  status: 'pending' | 'in_progress' | 'completed' | 'rejected';
  adminNote?: string;
  resultTemplateId?: string;
  resultStickerCode?: string;
  submittedAt: number;
  updatedAt: number;
}

export interface DeviceLocalProfile {
  anonymousId: string;
  createdAt: number;
  lastAuthorName: string;
  submittedStickers: LocalSubmittedSticker[];
  submittedTemplates: LocalSubmittedTemplate[];
  submittedAiRequests: LocalSubmittedAiRequest[];
}

let cachedAnonymousId: string | null = null;

function generateUuidLike(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().toLowerCase();
  }
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function isValidAnonymousId(val: unknown): val is string {
  return typeof val === 'string' && ANONYMOUS_ID_REGEX.test(val);
}

/**
 * Returns the persistent per-device anonymous ID stored in localStorage,
 * generating a new one on the very first visit.
 */
export function getOrCreateAnonymousId(): string {
  if (cachedAnonymousId) return cachedAnonymousId;

  try {
    const existing = window.localStorage.getItem(ANONYMOUS_ID_STORAGE_KEY)?.trim().toLowerCase();
    if (isValidAnonymousId(existing)) {
      cachedAnonymousId = existing;
      return existing;
    }
  } catch {
    // localStorage unavailable (restricted iframe/private mode)
  }

  const created = `anon-${generateUuidLike()}`;
  cachedAnonymousId = created;

  try {
    window.localStorage.setItem(ANONYMOUS_ID_STORAGE_KEY, created);
    if (!window.localStorage.getItem(DEVICE_CREATED_AT_KEY)) {
      window.localStorage.setItem(DEVICE_CREATED_AT_KEY, String(Date.now()));
    }
  } catch {
    // keep in-memory fallback for this session
  }

  return created;
}

export function getDeviceCreatedAt(): number {
  try {
    const raw = window.localStorage.getItem(DEVICE_CREATED_AT_KEY);
    const parsed = raw ? Number(raw) : NaN;
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  } catch {
    // ignore
  }
  return Date.now();
}

export function getScopedStorageKey(key: string, anonymousId = getOrCreateAnonymousId()): string {
  return `tet_studio:${anonymousId}:${key}`;
}

export function readScopedJson<T>(
  key: string,
  fallback: T,
  anonymousId = getOrCreateAnonymousId()
): T {
  try {
    const raw = window.localStorage.getItem(getScopedStorageKey(key, anonymousId));
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeScopedJson<T>(
  key: string,
  value: T,
  anonymousId = getOrCreateAnonymousId()
): void {
  try {
    window.localStorage.setItem(getScopedStorageKey(key, anonymousId), JSON.stringify(value));
  } catch {
    // ignore quota/privacy errors
  }
}

export function formatShortAnonymousId(id: string): string {
  if (id.length <= 14) return id;
  return `${id.slice(0, 13)}…`;
}

export function readDeviceProfile(anonymousId = getOrCreateAnonymousId()): DeviceLocalProfile {
  const saved = readScopedJson<Partial<DeviceLocalProfile> | null>('profile', null, anonymousId);
  return {
    anonymousId,
    createdAt:
      typeof saved?.createdAt === 'number' && Number.isFinite(saved.createdAt)
        ? saved.createdAt
        : getDeviceCreatedAt(),
    lastAuthorName: typeof saved?.lastAuthorName === 'string' ? saved.lastAuthorName : '',
    submittedStickers: Array.isArray(saved?.submittedStickers) ? saved.submittedStickers : [],
    submittedTemplates: Array.isArray(saved?.submittedTemplates) ? saved.submittedTemplates : [],
    submittedAiRequests: Array.isArray(saved?.submittedAiRequests)
      ? saved.submittedAiRequests
      : [],
  };
}

export function writeDeviceProfile(profile: DeviceLocalProfile): DeviceLocalProfile {
  writeScopedJson('profile', profile, profile.anonymousId);
  return profile;
}

export function upsertDeviceSticker(
  profile: DeviceLocalProfile,
  entry: Omit<LocalSubmittedSticker, 'submittedAt'>
): DeviceLocalProfile {
  const nextItem: LocalSubmittedSticker = { ...entry, submittedAt: Date.now() };
  const rest = profile.submittedStickers.filter((item) => item.code !== entry.code);
  return writeDeviceProfile({
    ...profile,
    submittedStickers: [nextItem, ...rest].slice(0, MAX_HISTORY_ITEMS),
  });
}

export function upsertDeviceTemplate(
  profile: DeviceLocalProfile,
  entry: Omit<LocalSubmittedTemplate, 'submittedAt'>
): DeviceLocalProfile {
  const nextItem: LocalSubmittedTemplate = { ...entry, submittedAt: Date.now() };
  const rest = profile.submittedTemplates.filter((item) => item.id !== entry.id);
  return writeDeviceProfile({
    ...profile,
    submittedTemplates: [nextItem, ...rest].slice(0, MAX_HISTORY_ITEMS),
  });
}

export function upsertDeviceAiRequest(
  profile: DeviceLocalProfile,
  entry: LocalSubmittedAiRequest
): DeviceLocalProfile {
  const rest = profile.submittedAiRequests.filter((item) => item.id !== entry.id);
  return writeDeviceProfile({
    ...profile,
    submittedAiRequests: [entry, ...rest].slice(0, MAX_HISTORY_ITEMS),
  });
}

export function patchDeviceAiRequest(
  profile: DeviceLocalProfile,
  id: string,
  patch: Partial<
    Pick<
      LocalSubmittedAiRequest,
      'status' | 'adminNote' | 'resultTemplateId' | 'resultStickerCode' | 'category' | 'title' | 'updatedAt'
    >
  >
): DeviceLocalProfile {
  let changed = false;
  const next = profile.submittedAiRequests.map((item) => {
    if (item.id !== id) return item;
    changed = true;
    return { ...item, ...patch, updatedAt: patch.updatedAt ?? Date.now() };
  });
  if (!changed) return profile;
  return writeDeviceProfile({ ...profile, submittedAiRequests: next });
}
