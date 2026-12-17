import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { TetTemplate, ToolCategory } from '../../types';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  handleFirestoreError,
  isPermissionDeniedError,
  OperationType,
} from './firebase';
import {
  AUTHOR_NAME_MAX_LEN,
  compressStickerForCloud,
  compressThumbnailForCloud,
  createTemplateDocId,
  decodeFromFirestore,
  isValidStickerCode,
  normalizeStickerCode,
  prepareFabricDocForCloud,
  REJECTION_REASON_MAX_LEN,
  STICKER_NAME_MAX_LEN,
  TEMPLATE_NAME_MAX_LEN,
} from './sanitize';

export type ModerationStatus = 'pending' | 'approved' | 'rejected';

export interface PublicStickerRecord {
  code: string;
  name: string;
  imageDataUrl: string;
  width: number;
  height: number;
  hasTransparentBg: boolean;
  authorName: string;
  status: ModerationStatus;
  rejectionReason?: string;
  submittedBy: string;
  reviewedBy?: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface PublicTemplateRecord {
  id: string;
  name: string;
  nameEn: string;
  category: ToolCategory;
  canvasWidth: number;
  canvasHeight: number;
  thumbnailDataUrl: string;
  fabricJson: Record<string, unknown>;
  source: 'community' | 'admin';
  authorName: string;
  status: ModerationStatus;
  featured: boolean;
  trending: boolean;
  rejectionReason?: string;
  submittedBy: string;
  reviewedBy?: string;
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

function mapStickerDoc(data: Record<string, unknown>, fallbackCode: string): PublicStickerRecord {
  return {
    code: typeof data.code === 'string' ? data.code : fallbackCode,
    name: typeof data.name === 'string' ? data.name : fallbackCode,
    imageDataUrl: typeof data.imageDataUrl === 'string' ? data.imageDataUrl : '',
    width: typeof data.width === 'number' ? data.width : 256,
    height: typeof data.height === 'number' ? data.height : 256,
    hasTransparentBg: Boolean(data.hasTransparentBg),
    authorName: typeof data.authorName === 'string' ? data.authorName : 'Ẩn danh',
    status: (data.status as ModerationStatus) || 'pending',
    rejectionReason: typeof data.rejectionReason === 'string' ? data.rejectionReason : undefined,
    submittedBy: typeof data.submittedBy === 'string' ? data.submittedBy : 'guest',
    reviewedBy: typeof data.reviewedBy === 'string' ? data.reviewedBy : undefined,
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: toMillis(data.updatedAt),
  };
}

function mapTemplateDoc(data: Record<string, unknown>, fallbackId: string): PublicTemplateRecord {
  const rawFabric =
    data.fabricDoc && typeof data.fabricDoc === 'object'
      ? (decodeFromFirestore(data.fabricDoc) as Record<string, unknown>)
      : { objects: [] };
  return {
    id: typeof data.id === 'string' ? data.id : fallbackId,
    name: typeof data.name === 'string' ? data.name : 'Mẫu cộng đồng',
    nameEn: typeof data.nameEn === 'string' ? data.nameEn : 'Community template',
    category: (data.category as ToolCategory) || 'avatar',
    canvasWidth: typeof data.canvasWidth === 'number' ? data.canvasWidth : 1080,
    canvasHeight: typeof data.canvasHeight === 'number' ? data.canvasHeight : 1080,
    thumbnailDataUrl: typeof data.thumbnailDataUrl === 'string' ? data.thumbnailDataUrl : '',
    fabricJson: rawFabric,
    source: data.source === 'admin' ? 'admin' : 'community',
    authorName: typeof data.authorName === 'string' ? data.authorName : 'Ẩn danh',
    status: (data.status as ModerationStatus) || 'pending',
    featured: Boolean(data.featured),
    trending: Boolean(data.trending),
    rejectionReason: typeof data.rejectionReason === 'string' ? data.rejectionReason : undefined,
    submittedBy: typeof data.submittedBy === 'string' ? data.submittedBy : 'guest',
    reviewedBy: typeof data.reviewedBy === 'string' ? data.reviewedBy : undefined,
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: toMillis(data.updatedAt),
  };
}

export function publicTemplateToTetTemplate(rec: PublicTemplateRecord): TetTemplate {
  return {
    id: rec.id,
    name: rec.name,
    nameEn: rec.nameEn,
    category: rec.category,
    canvasWidth: rec.canvasWidth,
    canvasHeight: rec.canvasHeight,
    background: '#FFF9F0',
    elements: [],
    featured: rec.featured,
    trending: rec.trending,
    source: rec.source,
    isCommunity: rec.source === 'community',
    authorName: rec.authorName,
    thumbnailDataUrl: rec.thumbnailDataUrl,
    fabricJson: rec.fabricJson,
    status: rec.status,
  };
}

/** Checks whether the signed-in user is an admin (matches firestore.rules isAdmin). */
export async function checkIsAdmin(
  uid: string,
  email: string | null | undefined,
  emailVerified: boolean | undefined
): Promise<boolean> {
  if (!emailVerified) return false;
  if (email && email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
    return true;
  }
  const path = `admins/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch (error) {
    if (isPermissionDeniedError(error)) return false;
    handleFirestoreError(error, OperationType.GET, path);
  }
}

/** Checks exact sticker code availability & status via the lightweight registry. */
export async function lookupStickerCode(rawCode: string): Promise<{
  code: string;
  valid: boolean;
  exists: boolean;
  status?: ModerationStatus;
}> {
  const code = normalizeStickerCode(rawCode);
  if (!isValidStickerCode(code)) {
    return { code, valid: false, exists: false };
  }
  const path = `stickerCodes/${code}`;
  try {
    const snap = await getDoc(doc(db, 'stickerCodes', code));
    if (!snap.exists()) {
      return { code, valid: true, exists: false };
    }
    const data = snap.data();
    return {
      code,
      valid: true,
      exists: true,
      status: (data.status as ModerationStatus) || 'pending',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

/** Fetches a single approved sticker (or any status if admin) by exact code. */
export async function getPublicStickerByCode(
  rawCode: string
): Promise<PublicStickerRecord | null> {
  const code = normalizeStickerCode(rawCode);
  if (!isValidStickerCode(code)) return null;
  const path = `publicStickers/${code}`;
  try {
    const snap = await getDoc(doc(db, 'publicStickers', code));
    if (!snap.exists()) return null;
    return mapStickerDoc(snap.data() as Record<string, unknown>, snap.id);
  } catch (error) {
    if (isPermissionDeniedError(error)) return null;
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function listApprovedStickers(maxCount = 80): Promise<PublicStickerRecord[]> {
  const path = 'publicStickers';
  try {
    const q = query(
      collection(db, 'publicStickers'),
      where('status', '==', 'approved'),
      limit(maxCount)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapStickerDoc(d.data() as Record<string, unknown>, d.id))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listAllStickersAdmin(maxCount = 200): Promise<PublicStickerRecord[]> {
  const path = 'publicStickers';
  try {
    const q = query(collection(db, 'publicStickers'), limit(maxCount));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapStickerDoc(d.data() as Record<string, unknown>, d.id))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface SubmitStickerInput {
  rawCode: string;
  name: string;
  imageSrc: string;
  hasTransparentBg: boolean;
  authorName?: string;
  publishImmediately?: boolean;
}

/** Atomically reserves `stickerCodes/{code}` and creates `publicStickers/{code}`. */
export async function submitPublicSticker(
  input: SubmitStickerInput
): Promise<{ code: string; status: ModerationStatus }> {
  const code = normalizeStickerCode(input.rawCode);
  if (!isValidStickerCode(code)) {
    throw new Error('INVALID_CODE');
  }

  const name = input.name.trim().slice(0, STICKER_NAME_MAX_LEN) || 'Sticker Tết';
  const authorName =
    (input.authorName ?? '').trim().slice(0, AUTHOR_NAME_MAX_LEN) || 'Ẩn danh';

  // Fast pre-check so users get immediate feedback before compressing/writing
  const check = await lookupStickerCode(code);
  if (check.exists) {
    throw new Error('DUPLICATE_CODE');
  }

  const compressed = await compressStickerForCloud(input.imageSrc);
  const status: ModerationStatus = input.publishImmediately ? 'approved' : 'pending';
  const uid = auth.currentUser?.uid;
  const submittedBy = uid ?? 'guest';

  const batch = writeBatch(db);
  const codeRef = doc(db, 'stickerCodes', code);
  const stickerRef = doc(db, 'publicStickers', code);

  batch.set(codeRef, {
    status,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const stickerPayload: Record<string, unknown> = {
    code,
    name,
    imageDataUrl: compressed.dataUrl,
    width: compressed.width,
    height: compressed.height,
    hasTransparentBg: Boolean(input.hasTransparentBg),
    authorName,
    status,
    submittedBy,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.publishImmediately && uid) {
    stickerPayload.reviewedBy = uid;
  }

  batch.set(stickerRef, stickerPayload);

  try {
    await batch.commit();
    return { code, status };
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      // Re-check if another visitor grabbed the code concurrently
      const after = await lookupStickerCode(code).catch(() => null);
      if (after?.exists) {
        throw new Error('DUPLICATE_CODE');
      }
    }
    handleFirestoreError(error, OperationType.WRITE, `publicStickers/${code}`);
  }
}

export async function moderateSticker(
  code: string,
  status: ModerationStatus,
  rejectionReason = ''
): Promise<void> {
  const uid = auth.currentUser?.uid ?? '';
  const codeRef = doc(db, 'stickerCodes', code);
  const stickerRef = doc(db, 'publicStickers', code);
  const codeSnap = await getDoc(codeRef).catch(() => null);

  const batch = writeBatch(db);
  batch.update(stickerRef, {
    status,
    rejectionReason:
      status === 'rejected' ? rejectionReason.trim().slice(0, REJECTION_REASON_MAX_LEN) : '',
    reviewedBy: uid,
    updatedAt: serverTimestamp(),
  });
  if (codeSnap && !codeSnap.exists()) {
    batch.set(codeRef, {
      status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.update(codeRef, {
      status,
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `publicStickers/${code}`);
  }
}

export async function updatePublicStickerAdmin(
  code: string,
  patch: { name?: string; authorName?: string }
): Promise<void> {
  const uid = auth.currentUser?.uid ?? '';
  const updatePayload: Record<string, unknown> = {
    reviewedBy: uid,
    updatedAt: serverTimestamp(),
  };
  if (patch.name !== undefined) {
    updatePayload.name = patch.name.trim().slice(0, STICKER_NAME_MAX_LEN) || 'Sticker Tết';
  }
  if (patch.authorName !== undefined) {
    updatePayload.authorName = patch.authorName.trim().slice(0, AUTHOR_NAME_MAX_LEN) || 'Ẩn danh';
  }
  const path = `publicStickers/${code}`;
  try {
    await updateDoc(doc(db, 'publicStickers', code), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteStickerAndReleaseCode(code: string): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'publicStickers', code));
  batch.delete(doc(db, 'stickerCodes', code));
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `publicStickers/${code}`);
  }
}

// --- Public Templates ---

export async function listApprovedTemplates(maxCount = 80): Promise<PublicTemplateRecord[]> {
  const path = 'publicTemplates';
  try {
    const q = query(
      collection(db, 'publicTemplates'),
      where('status', '==', 'approved'),
      limit(maxCount)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapTemplateDoc(d.data() as Record<string, unknown>, d.id))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listAllTemplatesAdmin(maxCount = 200): Promise<PublicTemplateRecord[]> {
  const path = 'publicTemplates';
  try {
    const q = query(collection(db, 'publicTemplates'), limit(maxCount));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapTemplateDoc(d.data() as Record<string, unknown>, d.id))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function getPublicTemplateById(id: string): Promise<PublicTemplateRecord | null> {
  const path = `publicTemplates/${id}`;
  try {
    const snap = await getDoc(doc(db, 'publicTemplates', id));
    if (!snap.exists()) return null;
    return mapTemplateDoc(snap.data() as Record<string, unknown>, snap.id);
  } catch (error) {
    if (isPermissionDeniedError(error)) return null;
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export interface SubmitTemplateInput {
  name: string;
  nameEn?: string;
  category: ToolCategory;
  canvasWidth: number;
  canvasHeight: number;
  thumbnailSrc: string;
  fabricJson: Record<string, unknown>;
  authorName?: string;
  source?: 'community' | 'admin';
  publishImmediately?: boolean;
  featured?: boolean;
  trending?: boolean;
}

export async function submitPublicTemplate(
  input: SubmitTemplateInput
): Promise<{ id: string; status: ModerationStatus }> {
  const name = input.name.trim().slice(0, TEMPLATE_NAME_MAX_LEN) || 'Mẫu Tết mới';
  const nameEn = (input.nameEn ?? '').trim().slice(0, TEMPLATE_NAME_MAX_LEN) || name;
  const authorName =
    (input.authorName ?? '').trim().slice(0, AUTHOR_NAME_MAX_LEN) ||
    (input.source === 'admin' ? 'Admin' : 'Ẩn danh');

  const thumbnailDataUrl = await compressThumbnailForCloud(input.thumbnailSrc);
  const fabricDoc = await prepareFabricDocForCloud(input.fabricJson);

  const id = createTemplateDocId(name);
  const uid = auth.currentUser?.uid;
  const isAdminPublish = Boolean(input.publishImmediately && uid);
  const status: ModerationStatus = isAdminPublish ? 'approved' : 'pending';
  const source: 'community' | 'admin' =
    uid && input.source === 'admin' ? 'admin' : 'community';

  const payload: Record<string, unknown> = {
    id,
    name,
    nameEn,
    category: input.category,
    canvasWidth: Math.min(4096, Math.max(200, Math.round(input.canvasWidth))),
    canvasHeight: Math.min(4096, Math.max(200, Math.round(input.canvasHeight))),
    thumbnailDataUrl,
    fabricDoc,
    source,
    authorName,
    status,
    featured: Boolean(isAdminPublish && input.featured),
    trending: Boolean(isAdminPublish && input.trending),
    submittedBy: uid ?? 'guest',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (isAdminPublish && uid) {
    payload.reviewedBy = uid;
  }

  const path = `publicTemplates/${id}`;
  try {
    await setDoc(doc(db, 'publicTemplates', id), payload);
    return { id, status };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updatePublicTemplateAdmin(
  id: string,
  patch: {
    name?: string;
    nameEn?: string;
    category?: ToolCategory;
    canvasWidth?: number;
    canvasHeight?: number;
    thumbnailSrc?: string;
    fabricJson?: Record<string, unknown>;
    source?: 'community' | 'admin';
    authorName?: string;
    status?: ModerationStatus;
    featured?: boolean;
    trending?: boolean;
    rejectionReason?: string;
  }
): Promise<void> {
  const uid = auth.currentUser?.uid ?? '';
  const updatePayload: Record<string, unknown> = {
    reviewedBy: uid,
    updatedAt: serverTimestamp(),
  };
  if (patch.name !== undefined) {
    updatePayload.name = patch.name.trim().slice(0, TEMPLATE_NAME_MAX_LEN) || 'Mẫu Tết';
  }
  if (patch.nameEn !== undefined) {
    updatePayload.nameEn = patch.nameEn.trim().slice(0, TEMPLATE_NAME_MAX_LEN) || 'Tet template';
  }
  if (patch.category !== undefined) updatePayload.category = patch.category;
  if (patch.canvasWidth !== undefined) {
    updatePayload.canvasWidth = Math.min(4096, Math.max(200, Math.round(patch.canvasWidth)));
  }
  if (patch.canvasHeight !== undefined) {
    updatePayload.canvasHeight = Math.min(4096, Math.max(200, Math.round(patch.canvasHeight)));
  }
  if (patch.thumbnailSrc !== undefined) {
    updatePayload.thumbnailDataUrl = await compressThumbnailForCloud(patch.thumbnailSrc);
  }
  if (patch.fabricJson !== undefined) {
    updatePayload.fabricDoc = await prepareFabricDocForCloud(patch.fabricJson);
  }
  if (patch.source !== undefined) updatePayload.source = patch.source;
  if (patch.authorName !== undefined) {
    updatePayload.authorName = patch.authorName.trim().slice(0, AUTHOR_NAME_MAX_LEN) || 'Ẩn danh';
  }
  if (patch.status !== undefined) updatePayload.status = patch.status;
  if (patch.featured !== undefined) updatePayload.featured = Boolean(patch.featured);
  if (patch.trending !== undefined) updatePayload.trending = Boolean(patch.trending);
  if (patch.rejectionReason !== undefined) {
    updatePayload.rejectionReason = patch.rejectionReason
      .trim()
      .slice(0, REJECTION_REASON_MAX_LEN);
  }

  const path = `publicTemplates/${id}`;
  try {
    await updateDoc(doc(db, 'publicTemplates', id), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePublicTemplateAdmin(id: string): Promise<void> {
  const path = `publicTemplates/${id}`;
  try {
    await deleteDoc(doc(db, 'publicTemplates', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
