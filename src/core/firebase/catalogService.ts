import {
  collection,
  deleteDoc,
  deleteField,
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
import { TET_DECORATIONS } from '../../data/decorations/tetDecorations';
import { TET_STICKERS } from '../../data/stickers/tetStickers';
import type { TemplateBackground, VectorAsset } from '../../types';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  CATALOG_NAME_MAX_LEN,
  CATALOG_SORT_MAX,
  compressStickerForCloud,
  isValidCatalogId,
  isValidHexColor,
  normalizeHexColor,
  sanitizeSvgMarkup,
  STICKER_IMAGE_MAX_LEN,
} from './sanitize';

export type CatalogColorKind = 'solid' | 'gradient';
export type CatalogColorScope = 'background' | 'swatch' | 'qr-border';
export type CatalogAssetKind = 'sticker' | 'decoration';
export type CatalogAssetFormat = 'svg' | 'image';
export type CatalogAssetGroup = VectorAsset['group'];

export interface GradientStop {
  offset: number;
  color: string;
}

export interface CatalogMeta {
  colorsSeeded: boolean;
  assetsSeeded: boolean;
  updatedAtMs: number;
}

export interface CatalogColorRecord {
  id: string;
  name: string;
  nameEn: string;
  kind: CatalogColorKind;
  scopes: CatalogColorScope[];
  hex?: string;
  angle?: number;
  stops?: GradientStop[];
  sortOrder: number;
  active: boolean;
  createdAtMs: number;
  updatedAtMs: number;
  updatedBy: string;
}

export interface CatalogAssetRecord {
  id: string;
  kind: CatalogAssetKind;
  name: string;
  nameEn: string;
  group: CatalogAssetGroup;
  format: CatalogAssetFormat;
  svg?: string;
  imageDataUrl?: string;
  defaultWidth: number;
  defaultHeight: number;
  sortOrder: number;
  active: boolean;
  createdAtMs: number;
  updatedAtMs: number;
  updatedBy: string;
}

export const CATALOG_ASSET_GROUPS: Array<{
  id: CatalogAssetGroup;
  labelVi: string;
  labelEn: string;
}> = [
  { id: 'flower', labelVi: 'Hoa Tết', labelEn: 'Flowers' },
  { id: 'luck', labelVi: 'Tài lộc', labelEn: 'Lucky' },
  { id: 'food', labelVi: 'Ẩm thực', labelEn: 'Food' },
  { id: 'calligraphy', labelVi: 'Thư pháp', labelEn: 'Calligraphy' },
  { id: 'frame', labelVi: 'Khung viền', labelEn: 'Frames' },
  { id: 'corner', labelVi: 'Góc & mây', labelEn: 'Corners & clouds' },
  { id: 'badge', labelVi: 'Huy hiệu & dải', labelEn: 'Badges & ribbons' },
  { id: 'meme', labelVi: 'Meme', labelEn: 'Meme' },
];

export const DEFAULT_CATALOG_COLORS: CatalogColorRecord[] = [
  {
    id: 'col-cream',
    name: 'Kem Tết',
    nameEn: 'Tet cream',
    kind: 'solid',
    scopes: ['background', 'swatch'],
    hex: '#FFF9F0',
    sortOrder: 10,
    active: true,
    createdAtMs: 0,
    updatedAtMs: 0,
    updatedBy: 'default',
  },
  {
    id: 'col-red',
    name: 'Đỏ son',
    nameEn: 'Vermilion red',
    kind: 'solid',
    scopes: ['background', 'swatch', 'qr-border'],
    hex: '#D92D32',
    sortOrder: 20,
    active: true,
    createdAtMs: 0,
    updatedAtMs: 0,
    updatedBy: 'default',
  },
  {
    id: 'col-deep',
    name: 'Đỏ đô',
    nameEn: 'Deep crimson',
    kind: 'solid',
    scopes: ['background', 'swatch', 'qr-border'],
    hex: '#9F1D25',
    sortOrder: 30,
    active: true,
    createdAtMs: 0,
    updatedAtMs: 0,
    updatedBy: 'default',
  },
  {
    id: 'col-burgundy',
    name: 'Đỏ rượu',
    nameEn: 'Burgundy',
    kind: 'solid',
    scopes: ['background'],
    hex: '#6E141B',
    sortOrder: 40,
    active: true,
    createdAtMs: 0,
    updatedAtMs: 0,
    updatedBy: 'default',
  },
  {
    id: 'col-gold',
    name: 'Vàng hoàng kim',
    nameEn: 'Royal gold',
    kind: 'solid',
    scopes: ['swatch', 'qr-border'],
    hex: '#E7B84B',
    sortOrder: 50,
    active: true,
    createdAtMs: 0,
    updatedAtMs: 0,
    updatedBy: 'default',
  },
  {
    id: 'col-gold-soft',
    name: 'Vàng nhạt',
    nameEn: 'Soft gold',
    kind: 'solid',
    scopes: ['background'],
    hex: '#FDF3D7',
    sortOrder: 60,
    active: true,
    createdAtMs: 0,
    updatedAtMs: 0,
    updatedBy: 'default',
  },
  {
    id: 'col-blush',
    name: 'Hồng đào',
    nameEn: 'Peach blush',
    kind: 'solid',
    scopes: ['background'],
    hex: '#FCE8EA',
    sortOrder: 70,
    active: true,
    createdAtMs: 0,
    updatedAtMs: 0,
    updatedBy: 'default',
  },
  {
    id: 'col-rose',
    name: 'Hồng sen',
    nameEn: 'Lotus pink',
    kind: 'solid',
    scopes: ['swatch'],
    hex: '#F6829B',
    sortOrder: 80,
    active: true,
    createdAtMs: 0,
    updatedAtMs: 0,
    updatedBy: 'default',
  },
  {
    id: 'col-jade',
    name: 'Xanh ngọc bích',
    nameEn: 'Jade green',
    kind: 'solid',
    scopes: ['background', 'swatch', 'qr-border'],
    hex: '#174A43',
    sortOrder: 90,
    active: true,
    createdAtMs: 0,
    updatedAtMs: 0,
    updatedBy: 'default',
  },
  {
    id: 'col-navy',
    name: 'Xanh lam trầm',
    nameEn: 'Deep navy',
    kind: 'solid',
    scopes: ['background'],
    hex: '#1B2A4A',
    sortOrder: 100,
    active: true,
    createdAtMs: 0,
    updatedAtMs: 0,
    updatedBy: 'default',
  },
  {
    id: 'col-charcoal',
    name: 'Than đậm',
    nameEn: 'Charcoal',
    kind: 'solid',
    scopes: ['background', 'swatch', 'qr-border'],
    hex: '#252525',
    sortOrder: 110,
    active: true,
    createdAtMs: 0,
    updatedAtMs: 0,
    updatedBy: 'default',
  },
  {
    id: 'col-white',
    name: 'Trắng tinh',
    nameEn: 'Pure white',
    kind: 'solid',
    scopes: ['background', 'swatch', 'qr-border'],
    hex: '#FFFFFF',
    sortOrder: 120,
    active: true,
    createdAtMs: 0,
    updatedAtMs: 0,
    updatedBy: 'default',
  },
  {
    id: 'grad-crimson',
    name: 'Đỏ hoàng kim',
    nameEn: 'Royal crimson',
    kind: 'gradient',
    scopes: ['background'],
    angle: 135,
    stops: [
      { offset: 0, color: '#D92D32' },
      { offset: 1, color: '#84161D' },
    ],
    sortOrder: 200,
    active: true,
    createdAtMs: 0,
    updatedAtMs: 0,
    updatedBy: 'default',
  },
  {
    id: 'grad-lantern',
    name: 'Đèn lồng ấm',
    nameEn: 'Warm lantern',
    kind: 'gradient',
    scopes: ['background'],
    angle: 180,
    stops: [
      { offset: 0, color: '#B81F26' },
      { offset: 0.6, color: '#D92D32' },
      { offset: 1, color: '#7A131A' },
    ],
    sortOrder: 210,
    active: true,
    createdAtMs: 0,
    updatedAtMs: 0,
    updatedBy: 'default',
  },
  {
    id: 'grad-ivory-gold',
    name: 'Giấy dó ánh vàng',
    nameEn: 'Ivory gold',
    kind: 'gradient',
    scopes: ['background'],
    angle: 160,
    stops: [
      { offset: 0, color: '#FFFDF8' },
      { offset: 1, color: '#F6E4BE' },
    ],
    sortOrder: 220,
    active: true,
    createdAtMs: 0,
    updatedAtMs: 0,
    updatedBy: 'default',
  },
  {
    id: 'grad-peach',
    name: 'Sắc hoa đào',
    nameEn: 'Peach blossom',
    kind: 'gradient',
    scopes: ['background'],
    angle: 145,
    stops: [
      { offset: 0, color: '#FFF5F6' },
      { offset: 1, color: '#F9D1D7' },
    ],
    sortOrder: 230,
    active: true,
    createdAtMs: 0,
    updatedAtMs: 0,
    updatedBy: 'default',
  },
  {
    id: 'grad-jade',
    name: 'Bánh chưng xuân',
    nameEn: 'Spring jade',
    kind: 'gradient',
    scopes: ['background'],
    angle: 135,
    stops: [
      { offset: 0, color: '#1F5C52' },
      { offset: 1, color: '#0F332E' },
    ],
    sortOrder: 240,
    active: true,
    createdAtMs: 0,
    updatedAtMs: 0,
    updatedBy: 'default',
  },
  {
    id: 'grad-sunrise',
    name: 'Bình minh mùng 1',
    nameEn: 'New Year dawn',
    kind: 'gradient',
    scopes: ['background'],
    angle: 160,
    stops: [
      { offset: 0, color: '#D92D32' },
      { offset: 1, color: '#E8833A' },
    ],
    sortOrder: 250,
    active: true,
    createdAtMs: 0,
    updatedAtMs: 0,
    updatedBy: 'default',
  },
];

export const DEFAULT_CATALOG_ASSETS: CatalogAssetRecord[] = [
  ...TET_STICKERS.map((asset, idx) => ({
    id: asset.id,
    kind: 'sticker' as const,
    name: asset.name,
    nameEn: asset.nameEn,
    group: asset.group,
    format: 'svg' as const,
    svg: asset.svg.trim(),
    defaultWidth: asset.defaultWidth,
    defaultHeight: asset.defaultHeight,
    sortOrder: (idx + 1) * 10,
    active: true,
    createdAtMs: 0,
    updatedAtMs: 0,
    updatedBy: 'default',
  })),
  ...TET_DECORATIONS.map((asset, idx) => ({
    id: asset.id,
    kind: 'decoration' as const,
    name: asset.name,
    nameEn: asset.nameEn,
    group: asset.group,
    format: 'svg' as const,
    svg: asset.svg.trim(),
    defaultWidth: asset.defaultWidth,
    defaultHeight: asset.defaultHeight,
    sortOrder: (idx + 1) * 10,
    active: true,
    createdAtMs: 0,
    updatedAtMs: 0,
    updatedBy: 'default',
  })),
];

const VALID_SCOPES = new Set<CatalogColorScope>(['background', 'swatch', 'qr-border']);
const VALID_GROUPS = new Set<CatalogAssetGroup>(CATALOG_ASSET_GROUPS.map((g) => g.id));

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (val && typeof val === 'object' && 'seconds' in val && typeof val.seconds === 'number') {
    return val.seconds * 1000;
  }
  return 0;
}

function sortByOrder<T extends { sortOrder: number; name: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'vi'));
}

function mapColorDoc(data: Record<string, unknown>, id: string): CatalogColorRecord | null {
  const kind: CatalogColorKind = data.kind === 'gradient' ? 'gradient' : 'solid';
  const rawScopes = Array.isArray(data.scopes) ? data.scopes : ['background'];
  const scopes = rawScopes.filter(
    (s): s is CatalogColorScope => typeof s === 'string' && VALID_SCOPES.has(s as CatalogColorScope)
  );
  if (scopes.length === 0) scopes.push('background');

  const name = typeof data.name === 'string' && data.name.trim() ? data.name.trim() : id;
  const nameEn = typeof data.nameEn === 'string' && data.nameEn.trim() ? data.nameEn.trim() : name;

  if (kind === 'solid') {
    const hex = typeof data.hex === 'string' ? normalizeHexColor(data.hex) : '';
    if (!isValidHexColor(hex)) return null;
    return {
      id: typeof data.id === 'string' ? data.id : id,
      name,
      nameEn,
      kind: 'solid',
      scopes,
      hex,
      sortOrder: typeof data.sortOrder === 'number' ? data.sortOrder : 100,
      active: data.active !== false,
      createdAtMs: toMillis(data.createdAt),
      updatedAtMs: toMillis(data.updatedAt),
      updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : '',
    };
  }

  const rawStops = Array.isArray(data.stops) ? data.stops : [];
  const stops: GradientStop[] = rawStops
    .slice(0, 4)
    .map((s) => {
      if (!s || typeof s !== 'object') return null;
      const rec = s as Record<string, unknown>;
      const color = typeof rec.color === 'string' ? normalizeHexColor(rec.color) : '';
      const offset = typeof rec.offset === 'number' ? Math.max(0, Math.min(1, rec.offset)) : 0;
      if (!isValidHexColor(color)) return null;
      return { offset, color };
    })
    .filter((s): s is GradientStop => Boolean(s));

  if (stops.length < 2) return null;

  return {
    id: typeof data.id === 'string' ? data.id : id,
    name,
    nameEn,
    kind: 'gradient',
    scopes: ['background'],
    angle: typeof data.angle === 'number' ? Math.max(0, Math.min(360, data.angle)) : 135,
    stops,
    sortOrder: typeof data.sortOrder === 'number' ? data.sortOrder : 200,
    active: data.active !== false,
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: toMillis(data.updatedAt),
    updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : '',
  };
}

function mapAssetDoc(data: Record<string, unknown>, id: string): CatalogAssetRecord | null {
  const kind: CatalogAssetKind = data.kind === 'decoration' ? 'decoration' : 'sticker';
  const format: CatalogAssetFormat = data.format === 'image' ? 'image' : 'svg';
  const group: CatalogAssetGroup =
    typeof data.group === 'string' && VALID_GROUPS.has(data.group as CatalogAssetGroup)
      ? (data.group as CatalogAssetGroup)
      : kind === 'sticker'
        ? 'luck'
        : 'frame';
  const name = typeof data.name === 'string' && data.name.trim() ? data.name.trim() : id;
  const nameEn = typeof data.nameEn === 'string' && data.nameEn.trim() ? data.nameEn.trim() : name;

  if (format === 'image') {
    const img = typeof data.imageDataUrl === 'string' ? data.imageDataUrl : '';
    if (
      !img.startsWith('data:image/png;base64,') &&
      !img.startsWith('data:image/webp;base64,')
    ) {
      return null;
    }
    return {
      id: typeof data.id === 'string' ? data.id : id,
      kind,
      name,
      nameEn,
      group,
      format: 'image',
      imageDataUrl: img,
      defaultWidth: typeof data.defaultWidth === 'number' ? data.defaultWidth : 180,
      defaultHeight: typeof data.defaultHeight === 'number' ? data.defaultHeight : 180,
      sortOrder: typeof data.sortOrder === 'number' ? data.sortOrder : 100,
      active: data.active !== false,
      createdAtMs: toMillis(data.createdAt),
      updatedAtMs: toMillis(data.updatedAt),
      updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : '',
    };
  }

  const rawSvg = typeof data.svg === 'string' ? data.svg : '';
  const safeSvg = sanitizeSvgMarkup(rawSvg);
  if (!safeSvg) return null;

  return {
    id: typeof data.id === 'string' ? data.id : id,
    kind,
    name,
    nameEn,
    group,
    format: 'svg',
    svg: safeSvg,
    defaultWidth: typeof data.defaultWidth === 'number' ? data.defaultWidth : 180,
    defaultHeight: typeof data.defaultHeight === 'number' ? data.defaultHeight : 180,
    sortOrder: typeof data.sortOrder === 'number' ? data.sortOrder : 100,
    active: data.active !== false,
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: toMillis(data.updatedAt),
    updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : '',
  };
}

export function catalogAssetToVectorAsset(rec: CatalogAssetRecord): VectorAsset {
  return {
    id: rec.id,
    name: rec.name,
    nameEn: rec.nameEn,
    group: rec.group,
    svg: rec.svg ?? '',
    imageDataUrl: rec.format === 'image' ? rec.imageDataUrl : undefined,
    defaultWidth: rec.defaultWidth,
    defaultHeight: rec.defaultHeight,
  };
}

export function catalogColorToBackground(rec: CatalogColorRecord): TemplateBackground {
  if (rec.kind === 'gradient' && rec.stops && rec.stops.length >= 2) {
    return {
      type: 'linear',
      angle: rec.angle ?? 135,
      stops: rec.stops,
    };
  }
  return rec.hex ?? '#FFF9F0';
}

export function catalogColorToCss(rec: CatalogColorRecord): string {
  if (rec.kind === 'gradient' && rec.stops && rec.stops.length >= 2) {
    const stops = rec.stops.map((s) => `${s.color} ${Math.round(s.offset * 100)}%`).join(', ');
    return `linear-gradient(${Math.round(rec.angle ?? 135)}deg, ${stops})`;
  }
  return rec.hex ?? '#FFF9F0';
}

/** Merges Firestore records with built-in defaults before the admin has seeded defaults. */
export function resolveCatalogColors(
  remoteActive: CatalogColorRecord[],
  meta: CatalogMeta
): CatalogColorRecord[] {
  if (meta.colorsSeeded) {
    return sortByOrder(remoteActive);
  }
  const map = new Map<string, CatalogColorRecord>(DEFAULT_CATALOG_COLORS.map((c) => [c.id, c]));
  for (const item of remoteActive) {
    map.set(item.id, item);
  }
  return sortByOrder(Array.from(map.values()));
}

export function resolveCatalogAssets(
  remoteActive: CatalogAssetRecord[],
  meta: CatalogMeta
): CatalogAssetRecord[] {
  if (meta.assetsSeeded) {
    return sortByOrder(remoteActive);
  }
  const map = new Map<string, CatalogAssetRecord>(DEFAULT_CATALOG_ASSETS.map((a) => [a.id, a]));
  for (const item of remoteActive) {
    map.set(item.id, item);
  }
  return sortByOrder(Array.from(map.values()));
}

export async function getCatalogMeta(): Promise<CatalogMeta> {
  const path = 'catalogMeta/state';
  try {
    const snap = await getDoc(doc(db, 'catalogMeta', 'state'));
    if (!snap.exists()) {
      return { colorsSeeded: false, assetsSeeded: false, updatedAtMs: 0 };
    }
    const data = snap.data() as Record<string, unknown>;
    return {
      colorsSeeded: data.colorsSeeded === true,
      assetsSeeded: data.assetsSeeded === true,
      updatedAtMs: toMillis(data.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function listActiveCatalogColors(maxCount = 200): Promise<CatalogColorRecord[]> {
  const path = 'catalogColors';
  try {
    const q = query(
      collection(db, 'catalogColors'),
      where('active', '==', true),
      limit(maxCount)
    );
    const snap = await getDocs(q);
    const items = snap.docs
      .map((d) => mapColorDoc(d.data() as Record<string, unknown>, d.id))
      .filter((x): x is CatalogColorRecord => Boolean(x));
    return sortByOrder(items);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listAllCatalogColorsAdmin(maxCount = 300): Promise<CatalogColorRecord[]> {
  const path = 'catalogColors';
  try {
    const q = query(collection(db, 'catalogColors'), limit(maxCount));
    const snap = await getDocs(q);
    const items = snap.docs
      .map((d) => mapColorDoc(d.data() as Record<string, unknown>, d.id))
      .filter((x): x is CatalogColorRecord => Boolean(x));
    return sortByOrder(items);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listActiveCatalogAssets(maxCount = 200): Promise<CatalogAssetRecord[]> {
  const path = 'catalogAssets';
  try {
    const q = query(
      collection(db, 'catalogAssets'),
      where('active', '==', true),
      limit(maxCount)
    );
    const snap = await getDocs(q);
    const items = snap.docs
      .map((d) => mapAssetDoc(d.data() as Record<string, unknown>, d.id))
      .filter((x): x is CatalogAssetRecord => Boolean(x));
    return sortByOrder(items);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listAllCatalogAssetsAdmin(maxCount = 300): Promise<CatalogAssetRecord[]> {
  const path = 'catalogAssets';
  try {
    const q = query(collection(db, 'catalogAssets'), limit(maxCount));
    const snap = await getDocs(q);
    const items = snap.docs
      .map((d) => mapAssetDoc(d.data() as Record<string, unknown>, d.id))
      .filter((x): x is CatalogAssetRecord => Boolean(x));
    return sortByOrder(items);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface UpsertCatalogColorInput {
  id: string;
  isNew: boolean;
  name: string;
  nameEn?: string;
  kind: CatalogColorKind;
  scopes: CatalogColorScope[];
  hex?: string;
  angle?: number;
  stops?: GradientStop[];
  sortOrder: number;
  active: boolean;
}

export async function upsertCatalogColor(input: UpsertCatalogColorInput): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('ADMIN_AUTH_REQUIRED');

  const id = input.id.trim();
  if (!isValidCatalogId(id)) throw new Error('INVALID_CATALOG_ID');

  const name = input.name.trim().slice(0, CATALOG_NAME_MAX_LEN);
  if (!name) throw new Error('NAME_REQUIRED');
  const nameEn = (input.nameEn?.trim() || name).slice(0, CATALOG_NAME_MAX_LEN);
  const sortOrder = Math.max(0, Math.min(CATALOG_SORT_MAX, Math.round(input.sortOrder || 0)));
  const scopes: CatalogColorScope[] =
    input.kind === 'gradient'
      ? ['background']
      : Array.from(new Set(input.scopes.filter((s) => VALID_SCOPES.has(s)))).slice(0, 3);
  if (scopes.length === 0) throw new Error('SCOPE_REQUIRED');

  const base: Record<string, unknown> = {
    name,
    nameEn,
    kind: input.kind,
    scopes,
    sortOrder,
    active: Boolean(input.active),
    updatedAt: serverTimestamp(),
    updatedBy: uid,
  };

  if (input.kind === 'solid') {
    const hex = normalizeHexColor(input.hex ?? '');
    if (!isValidHexColor(hex)) throw new Error('INVALID_HEX');
    base.hex = hex;
    if (!input.isNew) {
      base.angle = deleteField();
      base.stops = deleteField();
    }
  } else {
    const angle = Math.max(0, Math.min(360, Math.round(input.angle ?? 135)));
    const stops = (input.stops ?? []).slice(0, 4).map((s) => ({
      offset: Math.max(0, Math.min(1, Number(s.offset))),
      color: normalizeHexColor(s.color),
    }));
    if (stops.length < 2 || stops.some((s) => !isValidHexColor(s.color) || !Number.isFinite(s.offset))) {
      throw new Error('INVALID_GRADIENT');
    }
    base.angle = angle;
    base.stops = stops;
    if (!input.isNew) {
      base.hex = deleteField();
    }
  }

  const ref = doc(db, 'catalogColors', id);
  const path = `catalogColors/${id}`;
  try {
    if (input.isNew) {
      const existing = await getDoc(ref);
      if (existing.exists()) throw new Error('DUPLICATE_ID');
      await setDoc(ref, { ...base, id, createdAt: serverTimestamp() });
    } else {
      await updateDoc(ref, base);
    }
  } catch (error) {
    if (error instanceof Error && error.message === 'DUPLICATE_ID') throw error;
    handleFirestoreError(error, input.isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function toggleCatalogColorActive(id: string, active: boolean): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('ADMIN_AUTH_REQUIRED');
  const path = `catalogColors/${id}`;
  try {
    await updateDoc(doc(db, 'catalogColors', id), {
      active,
      updatedAt: serverTimestamp(),
      updatedBy: uid,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCatalogColor(id: string): Promise<void> {
  const path = `catalogColors/${id}`;
  try {
    await deleteDoc(doc(db, 'catalogColors', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface UpsertCatalogAssetInput {
  id: string;
  isNew: boolean;
  kind: CatalogAssetKind;
  name: string;
  nameEn?: string;
  group: CatalogAssetGroup;
  format: CatalogAssetFormat;
  svg?: string;
  imageSrc?: string;
  defaultWidth: number;
  defaultHeight: number;
  sortOrder: number;
  active: boolean;
}

export async function upsertCatalogAsset(input: UpsertCatalogAssetInput): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('ADMIN_AUTH_REQUIRED');

  const id = input.id.trim();
  if (!isValidCatalogId(id)) throw new Error('INVALID_CATALOG_ID');

  const name = input.name.trim().slice(0, CATALOG_NAME_MAX_LEN);
  if (!name) throw new Error('NAME_REQUIRED');
  const nameEn = (input.nameEn?.trim() || name).slice(0, CATALOG_NAME_MAX_LEN);
  const group: CatalogAssetGroup = VALID_GROUPS.has(input.group) ? input.group : 'luck';
  const defaultWidth = Math.max(16, Math.min(2048, Math.round(input.defaultWidth || 180)));
  const defaultHeight = Math.max(16, Math.min(2048, Math.round(input.defaultHeight || 180)));
  const sortOrder = Math.max(0, Math.min(CATALOG_SORT_MAX, Math.round(input.sortOrder || 0)));

  const base: Record<string, unknown> = {
    kind: input.kind,
    name,
    nameEn,
    group,
    format: input.format,
    defaultWidth,
    defaultHeight,
    sortOrder,
    active: Boolean(input.active),
    updatedAt: serverTimestamp(),
    updatedBy: uid,
  };

  if (input.format === 'svg') {
    const clean = sanitizeSvgMarkup(input.svg ?? '');
    if (!clean) throw new Error('INVALID_SVG');
    base.svg = clean;
    if (!input.isNew) {
      base.imageDataUrl = deleteField();
    }
  } else {
    const rawImg = (input.imageSrc ?? '').trim();
    if (!rawImg) throw new Error('IMAGE_REQUIRED');
    if (
      (rawImg.startsWith('data:image/png;base64,') ||
        rawImg.startsWith('data:image/webp;base64,')) &&
      rawImg.length <= STICKER_IMAGE_MAX_LEN
    ) {
      base.imageDataUrl = rawImg;
    } else {
      const compressed = await compressStickerForCloud(rawImg);
      base.imageDataUrl = compressed.dataUrl;
    }
    if (!input.isNew) {
      base.svg = deleteField();
    }
  }

  const ref = doc(db, 'catalogAssets', id);
  const path = `catalogAssets/${id}`;
  try {
    if (input.isNew) {
      const existing = await getDoc(ref);
      if (existing.exists()) throw new Error('DUPLICATE_ID');
      await setDoc(ref, { ...base, id, createdAt: serverTimestamp() });
    } else {
      await updateDoc(ref, base);
    }
  } catch (error) {
    if (error instanceof Error && error.message === 'DUPLICATE_ID') throw error;
    handleFirestoreError(error, input.isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function toggleCatalogAssetActive(id: string, active: boolean): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('ADMIN_AUTH_REQUIRED');
  const path = `catalogAssets/${id}`;
  try {
    await updateDoc(doc(db, 'catalogAssets', id), {
      active,
      updatedAt: serverTimestamp(),
      updatedBy: uid,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCatalogAsset(id: string): Promise<void> {
  const path = `catalogAssets/${id}`;
  try {
    await deleteDoc(doc(db, 'catalogAssets', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * One-time admin-triggered migration copying missing built-in default colors,
 * stickers, and decorations into Firestore without overwriting existing edits.
 */
export async function seedDefaultCatalog(
  existingColorIds: Set<string>,
  existingAssetIds: Set<string>
): Promise<{ addedColors: number; addedAssets: number }> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('ADMIN_AUTH_REQUIRED');

  const ops: Array<{ ref: ReturnType<typeof doc>; data: Record<string, unknown> }> = [];
  let addedColors = 0;
  let addedAssets = 0;

  for (const col of DEFAULT_CATALOG_COLORS) {
    if (existingColorIds.has(col.id)) continue;
    const payload: Record<string, unknown> = {
      id: col.id,
      name: col.name,
      nameEn: col.nameEn,
      kind: col.kind,
      scopes: col.scopes,
      sortOrder: col.sortOrder,
      active: col.active,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      updatedBy: uid,
    };
    if (col.kind === 'solid') {
      payload.hex = col.hex;
    } else {
      payload.angle = col.angle;
      payload.stops = col.stops;
    }
    ops.push({ ref: doc(db, 'catalogColors', col.id), data: payload });
    addedColors += 1;
  }

  for (const asset of DEFAULT_CATALOG_ASSETS) {
    if (existingAssetIds.has(asset.id)) continue;
    const cleanSvg = sanitizeSvgMarkup(asset.svg ?? '');
    if (!cleanSvg) continue;
    ops.push({
      ref: doc(db, 'catalogAssets', asset.id),
      data: {
        id: asset.id,
        kind: asset.kind,
        name: asset.name,
        nameEn: asset.nameEn,
        group: asset.group,
        format: 'svg',
        svg: cleanSvg,
        defaultWidth: asset.defaultWidth,
        defaultHeight: asset.defaultHeight,
        sortOrder: asset.sortOrder,
        active: asset.active,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        updatedBy: uid,
      },
    });
    addedAssets += 1;
  }

  const CHUNK_SIZE = 20;
  try {
    for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
      const batch = writeBatch(db);
      for (const op of ops.slice(i, i + CHUNK_SIZE)) {
        batch.set(op.ref, op.data);
      }
      await batch.commit();
    }

    await setDoc(doc(db, 'catalogMeta', 'state'), {
      id: 'state',
      colorsSeeded: true,
      assetsSeeded: true,
      updatedAt: serverTimestamp(),
      updatedBy: uid,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'catalogMeta/state');
  }

  return { addedColors, addedAssets };
}
