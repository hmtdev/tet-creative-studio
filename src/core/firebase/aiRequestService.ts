import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  Timestamp,
  writeBatch,
} from 'firebase/firestore';
import type { ToolCategory } from '../../types';
import { getOrCreateAnonymousId } from '../storage/anonymousId';
import { auth, db, handleFirestoreError, isPermissionDeniedError, OperationType } from './firebase';
import {
  AI_REQUEST_ADMIN_NOTE_MAX_LEN,
  AI_REQUEST_MAX_IMAGES,
  AI_REQUEST_MAX_STYLES,
  AI_REQUEST_NOTE_MAX_LEN,
  AI_REQUEST_PROMPT_MAX_LEN,
  AI_REQUEST_STYLE_MAX_LEN,
  AI_REQUEST_TITLE_MAX_LEN,
  AUTHOR_NAME_MAX_LEN,
  compressReferenceImageForCloud,
  createAiRequestId,
  isValidAiRequestId,
  isValidStickerCode,
  normalizeStickerCode,
} from './sanitize';

export type AiRequestKind = 'template' | 'sticker';
export type AiRequestStatusValue = 'pending' | 'in_progress' | 'completed' | 'rejected';
export type AiRequestAspectRatio = '1:1' | '4:5' | '3:4' | '9:16' | '4:3' | '16:9';

export interface AiRequestRecord {
  id: string;
  kind: AiRequestKind;
  title: string;
  prompt: string;
  category?: ToolCategory;
  aspectRatio?: AiRequestAspectRatio;
  desiredStickerCode?: string;
  styles: string[];
  referenceImages: string[];
  authorName: string;
  userNote?: string;
  status: AiRequestStatusValue;
  adminNote?: string;
  resultTemplateId?: string;
  resultStickerCode?: string;
  submittedBy: string;
  deviceId: string;
  reviewedBy?: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface AiRequestStatusRecord {
  id: string;
  status: AiRequestStatusValue;
  kind: AiRequestKind;
  title: string;
  category?: ToolCategory;
  adminNote?: string;
  resultTemplateId?: string;
  resultStickerCode?: string;
  createdAtMs: number;
  updatedAtMs: number;
}

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (val && typeof val === 'object' && 'seconds' in val && typeof val.seconds === 'number') {
    return val.seconds * 1000;
  }
  return 0;
}

function mapAiRequest(data: Record<string, unknown>, fallbackId: string): AiRequestRecord {
  return {
    id: typeof data.id === 'string' ? data.id : fallbackId,
    kind: data.kind === 'sticker' ? 'sticker' : 'template',
    title: typeof data.title === 'string' ? data.title : 'Yêu cầu AI',
    prompt: typeof data.prompt === 'string' ? data.prompt : '',
    category: typeof data.category === 'string' ? (data.category as ToolCategory) : undefined,
    aspectRatio:
      typeof data.aspectRatio === 'string'
        ? (data.aspectRatio as AiRequestAspectRatio)
        : undefined,
    desiredStickerCode:
      typeof data.desiredStickerCode === 'string' && data.desiredStickerCode
        ? data.desiredStickerCode
        : undefined,
    styles: Array.isArray(data.styles)
      ? data.styles.filter((s): s is string => typeof s === 'string')
      : [],
    referenceImages: Array.isArray(data.referenceImages)
      ? data.referenceImages.filter((s): s is string => typeof s === 'string')
      : [],
    authorName: typeof data.authorName === 'string' ? data.authorName : 'Ẩn danh',
    userNote: typeof data.userNote === 'string' && data.userNote ? data.userNote : undefined,
    status: (data.status as AiRequestStatusValue) || 'pending',
    adminNote: typeof data.adminNote === 'string' && data.adminNote ? data.adminNote : undefined,
    resultTemplateId:
      typeof data.resultTemplateId === 'string' && data.resultTemplateId
        ? data.resultTemplateId
        : undefined,
    resultStickerCode:
      typeof data.resultStickerCode === 'string' && data.resultStickerCode
        ? data.resultStickerCode
        : undefined,
    submittedBy: typeof data.submittedBy === 'string' ? data.submittedBy : 'guest',
    deviceId: typeof data.deviceId === 'string' ? data.deviceId : '',
    reviewedBy: typeof data.reviewedBy === 'string' ? data.reviewedBy : undefined,
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: toMillis(data.updatedAt),
  };
}

function mapAiRequestStatus(
  data: Record<string, unknown>,
  id: string
): AiRequestStatusRecord {
  return {
    id,
    status: (data.status as AiRequestStatusValue) || 'pending',
    kind: data.kind === 'sticker' ? 'sticker' : 'template',
    title: typeof data.title === 'string' ? data.title : 'Yêu cầu AI',
    category: typeof data.category === 'string' ? (data.category as ToolCategory) : undefined,
    adminNote: typeof data.adminNote === 'string' && data.adminNote ? data.adminNote : undefined,
    resultTemplateId:
      typeof data.resultTemplateId === 'string' && data.resultTemplateId
        ? data.resultTemplateId
        : undefined,
    resultStickerCode:
      typeof data.resultStickerCode === 'string' && data.resultStickerCode
        ? data.resultStickerCode
        : undefined,
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: toMillis(data.updatedAt),
  };
}

export interface SubmitAiRequestInput {
  kind: AiRequestKind;
  title: string;
  prompt: string;
  category?: ToolCategory;
  aspectRatio?: AiRequestAspectRatio;
  desiredStickerCode?: string;
  styles?: string[];
  referenceImages?: string[];
  authorName?: string;
  userNote?: string;
  deviceId?: string;
}

/** Atomically creates `aiRequests/{id}` (admin-only) and `aiRequestStatus/{id}` (exact-ID lookup). */
export async function submitAiRequest(
  input: SubmitAiRequestInput
): Promise<{ id: string; title: string; status: 'pending'; createdAtMs: number }> {
  const title = input.title.trim().slice(0, AI_REQUEST_TITLE_MAX_LEN);
  const prompt = input.prompt.trim().slice(0, AI_REQUEST_PROMPT_MAX_LEN);
  if (!title) throw new Error('TITLE_REQUIRED');
  if (prompt.length < 5) throw new Error('PROMPT_TOO_SHORT');

  const rawCode = (input.desiredStickerCode ?? '').trim();
  const normalizedCode = rawCode ? normalizeStickerCode(rawCode) : '';
  if (rawCode && !isValidStickerCode(normalizedCode)) {
    throw new Error('INVALID_DESIRED_CODE');
  }

  const styles = (input.styles ?? [])
    .map((s) => s.trim().slice(0, AI_REQUEST_STYLE_MAX_LEN))
    .filter(Boolean)
    .slice(0, AI_REQUEST_MAX_STYLES);

  const rawImages = (input.referenceImages ?? []).slice(0, AI_REQUEST_MAX_IMAGES);
  const referenceImages: string[] = [];
  for (const src of rawImages) {
    referenceImages.push(await compressReferenceImageForCloud(src));
  }

  const authorName =
    (input.authorName ?? '').trim().slice(0, AUTHOR_NAME_MAX_LEN) || 'Ẩn danh';
  const userNote = (input.userNote ?? '').trim().slice(0, AI_REQUEST_NOTE_MAX_LEN);
  const deviceId = input.deviceId ?? getOrCreateAnonymousId();
  const submittedBy = auth.currentUser?.uid ?? 'guest';
  const id = createAiRequestId();
  const category = input.kind === 'template' ? (input.category ?? 'avatar') : undefined;

  const statusPayload: Record<string, unknown> = {
    status: 'pending',
    kind: input.kind,
    title,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (category) statusPayload.category = category;

  const requestPayload: Record<string, unknown> = {
    id,
    kind: input.kind,
    title,
    prompt,
    styles,
    referenceImages,
    authorName,
    status: 'pending',
    submittedBy,
    deviceId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (category) requestPayload.category = category;
  if (input.kind === 'template' && input.aspectRatio) {
    requestPayload.aspectRatio = input.aspectRatio;
  }
  if (input.kind === 'sticker' && normalizedCode) {
    requestPayload.desiredStickerCode = normalizedCode;
  }
  if (userNote) requestPayload.userNote = userNote;

  const batch = writeBatch(db);
  batch.set(doc(db, 'aiRequestStatus', id), statusPayload);
  batch.set(doc(db, 'aiRequests', id), requestPayload);

  try {
    await batch.commit();
    return { id, title, status: 'pending', createdAtMs: Date.now() };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `aiRequests/${id}`);
  }
}

export async function lookupAiRequestStatus(
  rawId: string
): Promise<AiRequestStatusRecord | null> {
  const id = rawId.trim().toLowerCase();
  if (!isValidAiRequestId(id)) return null;
  const path = `aiRequestStatus/${id}`;
  try {
    const snap = await getDoc(doc(db, 'aiRequestStatus', id));
    if (!snap.exists()) return null;
    return mapAiRequestStatus(snap.data() as Record<string, unknown>, snap.id);
  } catch (error) {
    if (isPermissionDeniedError(error)) return null;
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function listAllAiRequestsAdmin(maxCount = 150): Promise<AiRequestRecord[]> {
  const path = 'aiRequests';
  try {
    const q = query(collection(db, 'aiRequests'), limit(maxCount));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapAiRequest(d.data() as Record<string, unknown>, d.id))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function getAiRequestByIdAdmin(id: string): Promise<AiRequestRecord | null> {
  const cleanId = id.trim().toLowerCase();
  if (!isValidAiRequestId(cleanId)) return null;
  const path = `aiRequests/${cleanId}`;
  try {
    const snap = await getDoc(doc(db, 'aiRequests', cleanId));
    if (!snap.exists()) return null;
    return mapAiRequest(snap.data() as Record<string, unknown>, snap.id);
  } catch (error) {
    if (isPermissionDeniedError(error)) return null;
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function updateAiRequestAdmin(
  id: string,
  patch: {
    status: AiRequestStatusValue;
    adminNote?: string;
    resultTemplateId?: string;
    resultStickerCode?: string;
  },
  meta: {
    kind: AiRequestKind;
    title: string;
    category?: ToolCategory;
  }
): Promise<void> {
  const uid = auth.currentUser?.uid ?? '';
  const reqRef = doc(db, 'aiRequests', id);
  const statusRef = doc(db, 'aiRequestStatus', id);
  const statusSnap = await getDoc(statusRef).catch(() => null);

  const cleanNote = (patch.adminNote ?? '').trim().slice(0, AI_REQUEST_ADMIN_NOTE_MAX_LEN);
  const cleanTemplateId = (patch.resultTemplateId ?? '').trim();
  const cleanStickerCode = (patch.resultStickerCode ?? '').trim().toLowerCase();

  const reqUpdate: Record<string, unknown> = {
    status: patch.status,
    reviewedBy: uid,
    updatedAt: serverTimestamp(),
  };
  if (patch.adminNote !== undefined) reqUpdate.adminNote = cleanNote;
  if (patch.resultTemplateId !== undefined) reqUpdate.resultTemplateId = cleanTemplateId;
  if (patch.resultStickerCode !== undefined) reqUpdate.resultStickerCode = cleanStickerCode;

  const batch = writeBatch(db);
  batch.update(reqRef, reqUpdate);

  if (statusSnap && !statusSnap.exists()) {
    const freshStatus: Record<string, unknown> = {
      status: patch.status,
      kind: meta.kind,
      title: meta.title.trim().slice(0, AI_REQUEST_TITLE_MAX_LEN) || 'Yêu cầu AI',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (meta.category) freshStatus.category = meta.category;
    if (cleanNote) freshStatus.adminNote = cleanNote;
    if (cleanTemplateId) freshStatus.resultTemplateId = cleanTemplateId;
    if (cleanStickerCode) freshStatus.resultStickerCode = cleanStickerCode;
    batch.set(statusRef, freshStatus);
  } else {
    const statusUpdate: Record<string, unknown> = {
      status: patch.status,
      updatedAt: serverTimestamp(),
    };
    if (meta.category) statusUpdate.category = meta.category;
    if (patch.adminNote !== undefined) statusUpdate.adminNote = cleanNote;
    if (patch.resultTemplateId !== undefined) statusUpdate.resultTemplateId = cleanTemplateId;
    if (patch.resultStickerCode !== undefined) statusUpdate.resultStickerCode = cleanStickerCode;
    batch.update(statusRef, statusUpdate);
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `aiRequests/${id}`);
  }
}

export async function deleteAiRequestAdmin(id: string): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'aiRequests', id));
  batch.delete(doc(db, 'aiRequestStatus', id));
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `aiRequests/${id}`);
  }
}
