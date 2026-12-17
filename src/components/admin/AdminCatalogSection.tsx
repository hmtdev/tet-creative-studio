import {
  Check,
  Copy,
  Database,
  Eye,
  EyeOff,
  Loader2,
  Pencil,
  Plus,
  Scissors,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '../../app/providers/I18nProvider';
import { useToast } from '../../app/providers/ToastProvider';
import {
  CATALOG_ASSET_GROUPS,
  catalogColorToCss,
  DEFAULT_CATALOG_ASSETS,
  DEFAULT_CATALOG_COLORS,
  deleteCatalogAsset,
  deleteCatalogColor,
  getCatalogMeta,
  listAllCatalogAssetsAdmin,
  listAllCatalogColorsAdmin,
  seedDefaultCatalog,
  toggleCatalogAssetActive,
  toggleCatalogColorActive,
  upsertCatalogAsset,
  upsertCatalogColor,
  type CatalogAssetFormat,
  type CatalogAssetGroup,
  type CatalogAssetKind,
  type CatalogAssetRecord,
  type CatalogColorKind,
  type CatalogColorRecord,
  type CatalogColorScope,
  type CatalogMeta,
  type GradientStop,
} from '../../core/firebase/catalogService';
import { formatFirestoreError } from '../../core/firebase/errorMessages';
import {
  CATALOG_NAME_MAX_LEN,
  createCatalogId,
  isValidCatalogId,
  isValidHexColor,
  normalizeHexColor,
  sanitizeSvgMarkup,
} from '../../core/firebase/sanitize';
import { fileToDataUrl } from '../../core/image-processing/imageUtils';
import { svgToDataUrl } from '../../data/decorations/tetDecorations';
import { StickerStudioModal } from '../sticker/StickerStudioModal';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../ui/dialog';
import { Input, Textarea } from '../ui/input';

interface AdminCatalogSectionProps {
  reloadToken?: number;
  onCatalogChanged: () => void;
}

type CatalogSubTab = 'colors' | 'stickers' | 'decorations';

interface ColorFormState {
  isNew: boolean;
  id: string;
  idTouched: boolean;
  name: string;
  nameEn: string;
  kind: CatalogColorKind;
  scopes: CatalogColorScope[];
  hex: string;
  angle: number;
  stops: GradientStop[];
  sortOrder: number;
  active: boolean;
}

interface AssetFormState {
  isNew: boolean;
  id: string;
  idTouched: boolean;
  kind: CatalogAssetKind;
  name: string;
  nameEn: string;
  group: CatalogAssetGroup;
  format: CatalogAssetFormat;
  svg: string;
  imageSrc: string;
  defaultWidth: number;
  defaultHeight: number;
  sortOrder: number;
  active: boolean;
}

const SCOPE_OPTIONS: Array<{ id: CatalogColorScope; labelVi: string; labelEn: string }> = [
  { id: 'background', labelVi: 'Màu nền', labelEn: 'Background' },
  { id: 'swatch', labelVi: 'Chữ & hình', labelEn: 'Text & shapes' },
  { id: 'qr-border', labelVi: 'Viền QR', labelEn: 'QR border' },
];

function buildNewColorForm(nextSort: number): ColorFormState {
  return {
    isNew: true,
    id: createCatalogId('col', 'mau'),
    idTouched: false,
    name: '',
    nameEn: '',
    kind: 'solid',
    scopes: ['background', 'swatch'],
    hex: '#D92D32',
    angle: 135,
    stops: [
      { offset: 0, color: '#D92D32' },
      { offset: 1, color: '#84161D' },
    ],
    sortOrder: nextSort,
    active: true,
  };
}

function buildEditColorForm(rec: CatalogColorRecord): ColorFormState {
  return {
    isNew: false,
    id: rec.id,
    idTouched: true,
    name: rec.name,
    nameEn: rec.nameEn,
    kind: rec.kind,
    scopes: rec.kind === 'gradient' ? ['background'] : [...rec.scopes],
    hex: rec.hex ?? '#D92D32',
    angle: rec.angle ?? 135,
    stops:
      rec.stops && rec.stops.length >= 2
        ? rec.stops.map((s) => ({ ...s }))
        : [
            { offset: 0, color: '#D92D32' },
            { offset: 1, color: '#84161D' },
          ],
    sortOrder: rec.sortOrder,
    active: rec.active,
  };
}

function buildNewAssetForm(
  kind: CatalogAssetKind,
  nextSort: number,
  prefill?: { name?: string; imageSrc?: string; width?: number; height?: number }
): AssetFormState {
  const prefix = kind === 'sticker' ? 'stk' : 'dec';
  const name = prefill?.name?.trim().slice(0, CATALOG_NAME_MAX_LEN) ?? '';
  return {
    isNew: true,
    id: createCatalogId(prefix, name || kind),
    idTouched: false,
    kind,
    name,
    nameEn: name,
    group: kind === 'sticker' ? 'luck' : 'frame',
    format: 'image',
    svg: '',
    imageSrc: prefill?.imageSrc ?? '',
    defaultWidth: prefill?.width ? Math.min(480, Math.max(80, prefill.width)) : 180,
    defaultHeight: prefill?.height ? Math.min(480, Math.max(80, prefill.height)) : 180,
    sortOrder: nextSort,
    active: true,
  };
}

function buildEditAssetForm(rec: CatalogAssetRecord): AssetFormState {
  return {
    isNew: false,
    id: rec.id,
    idTouched: true,
    kind: rec.kind,
    name: rec.name,
    nameEn: rec.nameEn,
    group: rec.group,
    format: rec.format,
    svg: rec.svg ?? '',
    imageSrc: rec.imageDataUrl ?? '',
    defaultWidth: rec.defaultWidth,
    defaultHeight: rec.defaultHeight,
    sortOrder: rec.sortOrder,
    active: rec.active,
  };
}

function getAssetPreviewSrc(rec: CatalogAssetRecord): string {
  if (rec.format === 'image' && rec.imageDataUrl) return rec.imageDataUrl;
  return rec.svg ? svgToDataUrl(rec.svg) : '';
}

function mapCatalogError(err: unknown, vi: boolean): string {
  const code = err instanceof Error ? err.message : '';
  if (code === 'ADMIN_AUTH_REQUIRED') {
    return vi ? 'Cần đăng nhập tài khoản Admin.' : 'Admin sign-in is required.';
  }
  if (code === 'INVALID_CATALOG_ID') {
    return vi
      ? 'ID chỉ được gồm chữ không dấu, số, dấu gạch ngang/dưới (dài 4–64 ký tự).'
      : 'ID must use letters, digits, hyphens or underscores (4–64 chars).';
  }
  if (code === 'DUPLICATE_ID') {
    return vi ? 'ID này đã tồn tại trong database. Hãy chọn ID khác.' : 'This ID already exists.';
  }
  if (code === 'NAME_REQUIRED') {
    return vi ? 'Vui lòng nhập tên hiển thị.' : 'Please enter a display name.';
  }
  if (code === 'SCOPE_REQUIRED') {
    return vi ? 'Chọn ít nhất 1 vị trí hiển thị cho mã màu.' : 'Select at least one picker scope.';
  }
  if (code === 'INVALID_HEX') {
    return vi ? 'Mã màu phải đúng dạng #RRGGBB (vd: #D92D32).' : 'Hex must be #RRGGBB (e.g. #D92D32).';
  }
  if (code === 'INVALID_GRADIENT') {
    return vi
      ? 'Gradient cần 2–4 điểm màu hợp lệ (#RRGGBB) và vị trí từ 0% đến 100%.'
      : 'Gradient needs 2–4 valid #RRGGBB stops between 0% and 100%.';
  }
  if (code === 'INVALID_SVG') {
    return vi
      ? 'Mã SVG không hợp lệ, rỗng hoặc vượt quá 60 KB sau khi lọc an toàn.'
      : 'SVG is invalid, empty, or exceeds 60 KB after sanitization.';
  }
  if (code === 'IMAGE_REQUIRED') {
    return vi ? 'Vui lòng tải ảnh PNG/WebP lên hoặc tách nền từ Studio.' : 'Please upload a PNG/WebP image.';
  }
  if (code === 'STICKER_TOO_LARGE') {
    return vi
      ? 'Ảnh quá nặng sau khi nén. Hãy cắt gọn hơn rồi thử lại.'
      : 'Image is still too large after compression.';
  }
  return formatFirestoreError(
    err,
    vi ? 'Không thể lưu thay đổi lúc này. Vui lòng thử lại.' : 'Could not save changes right now.',
    vi
  );
}

export function AdminCatalogSection({ reloadToken = 0, onCatalogChanged }: AdminCatalogSectionProps) {
  const { lang } = useI18n();
  const vi = lang === 'vi';
  const { notify } = useToast();

  const [subTab, setSubTab] = useState<CatalogSubTab>('colors');
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [meta, setMeta] = useState<CatalogMeta>({
    colorsSeeded: false,
    assetsSeeded: false,
    updatedAtMs: 0,
  });
  const [colors, setColors] = useState<CatalogColorRecord[]>([]);
  const [assets, setAssets] = useState<CatalogAssetRecord[]>([]);

  const [search, setSearch] = useState('');
  const [colorFilter, setColorFilter] = useState<'all' | 'solid' | 'gradient' | 'hidden'>('all');
  const [groupFilter, setGroupFilter] = useState<'all' | CatalogAssetGroup>('all');
  const [assetStatusFilter, setAssetStatusFilter] = useState<'all' | 'active' | 'hidden'>('all');

  const [colorForm, setColorForm] = useState<ColorFormState | null>(null);
  const [colorError, setColorError] = useState<string | null>(null);
  const [savingColor, setSavingColor] = useState(false);

  const [assetForm, setAssetForm] = useState<AssetFormState | null>(null);
  const [assetError, setAssetError] = useState<string | null>(null);
  const [savingAsset, setSavingAsset] = useState(false);

  const [studioOpen, setStudioOpen] = useState(false);
  const [studioTargetKind, setStudioTargetKind] = useState<CatalogAssetKind>('sticker');
  const [studioInitialSrc, setStudioInitialSrc] = useState<string | null>(null);

  const imgInputRef = useRef<HTMLInputElement | null>(null);
  const svgInputRef = useRef<HTMLInputElement | null>(null);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    try {
      const [m, c, a] = await Promise.all([
        getCatalogMeta(),
        listAllCatalogColorsAdmin(300),
        listAllCatalogAssetsAdmin(300),
      ]);
      setMeta(m);
      setColors(c);
      setAssets(a);
    } catch (err) {
      notify(
        formatFirestoreError(
          err,
          vi ? 'Không thể tải kho tài nguyên từ database.' : 'Failed to load catalog from database.',
          vi
        ),
        'error'
      );
    } finally {
      setLoading(false);
    }
  }, [notify, vi]);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog, reloadToken]);

  const colorIdSet = useMemo(() => new Set(colors.map((c) => c.id)), [colors]);
  const assetIdSet = useMemo(() => new Set(assets.map((a) => a.id)), [assets]);

  const missingColorsCount = useMemo(
    () => DEFAULT_CATALOG_COLORS.filter((c) => !colorIdSet.has(c.id)).length,
    [colorIdSet]
  );
  const missingAssetsCount = useMemo(
    () => DEFAULT_CATALOG_ASSETS.filter((a) => !assetIdSet.has(a.id)).length,
    [assetIdSet]
  );
  const missingTotal = missingColorsCount + missingAssetsCount;

  const stickerAssets = useMemo(() => assets.filter((a) => a.kind === 'sticker'), [assets]);
  const decorationAssets = useMemo(() => assets.filter((a) => a.kind === 'decoration'), [assets]);

  const groupLabelMap = useMemo(() => {
    const map = new Map<CatalogAssetGroup, string>();
    for (const g of CATALOG_ASSET_GROUPS) {
      map.set(g.id, vi ? g.labelVi : g.labelEn);
    }
    return map;
  }, [vi]);

  const scopeLabelMap = useMemo(() => {
    const map = new Map<CatalogColorScope, string>();
    for (const s of SCOPE_OPTIONS) {
      map.set(s.id, vi ? s.labelVi : s.labelEn);
    }
    return map;
  }, [vi]);

  const normalizedSearch = search.trim().toLowerCase();

  const filteredColors = useMemo(() => {
    return colors.filter((c) => {
      if (colorFilter === 'solid' && c.kind !== 'solid') return false;
      if (colorFilter === 'gradient' && c.kind !== 'gradient') return false;
      if (colorFilter === 'hidden' && c.active) return false;
      if (!normalizedSearch) return true;
      return (
        c.name.toLowerCase().includes(normalizedSearch) ||
        c.nameEn.toLowerCase().includes(normalizedSearch) ||
        c.id.toLowerCase().includes(normalizedSearch) ||
        (c.hex ?? '').toLowerCase().includes(normalizedSearch)
      );
    });
  }, [colorFilter, colors, normalizedSearch]);

  const activeAssetKind: CatalogAssetKind = subTab === 'decorations' ? 'decoration' : 'sticker';

  const filteredAssets = useMemo(() => {
    const list = activeAssetKind === 'decoration' ? decorationAssets : stickerAssets;
    return list.filter((a) => {
      if (groupFilter !== 'all' && a.group !== groupFilter) return false;
      if (assetStatusFilter === 'active' && !a.active) return false;
      if (assetStatusFilter === 'hidden' && a.active) return false;
      if (!normalizedSearch) return true;
      return (
        a.name.toLowerCase().includes(normalizedSearch) ||
        a.nameEn.toLowerCase().includes(normalizedSearch) ||
        a.id.toLowerCase().includes(normalizedSearch)
      );
    });
  }, [activeAssetKind, assetStatusFilter, decorationAssets, groupFilter, normalizedSearch, stickerAssets]);

  const nextColorSort = useMemo(
    () => colors.reduce((max, c) => Math.max(max, c.sortOrder), 0) + 10,
    [colors]
  );

  const nextAssetSort = useCallback(
    (kind: CatalogAssetKind) => {
      const list = kind === 'decoration' ? decorationAssets : stickerAssets;
      return list.reduce((max, a) => Math.max(max, a.sortOrder), 0) + 10;
    },
    [decorationAssets, stickerAssets]
  );

  const sanitizedSvgPreview = useMemo(() => {
    if (!assetForm || assetForm.format !== 'svg' || !assetForm.svg.trim()) return null;
    return sanitizeSvgMarkup(assetForm.svg);
  }, [assetForm]);

  const handleSeedDefaults = async () => {
    setSeeding(true);
    try {
      const res = await seedDefaultCatalog(colorIdSet, assetIdSet);
      await loadCatalog();
      onCatalogChanged();
      notify(
        vi
          ? `Đã đồng bộ ${res.addedColors} mã màu và ${res.addedAssets} sticker/trang trí lên database!`
          : `Synced ${res.addedColors} colors and ${res.addedAssets} assets to the database!`,
        'success'
      );
    } catch (err) {
      notify(mapCatalogError(err, vi), 'error');
    } finally {
      setSeeding(false);
    }
  };

  const handleCopyHex = async (hex: string, id: string) => {
    try {
      await navigator.clipboard.writeText(hex);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1500);
    } catch {
      // clipboard unavailable
    }
  };

  const handleSaveColor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!colorForm) return;
    setColorError(null);
    setSavingColor(true);
    try {
      await upsertCatalogColor({
        id: colorForm.id,
        isNew: colorForm.isNew,
        name: colorForm.name,
        nameEn: colorForm.nameEn,
        kind: colorForm.kind,
        scopes: colorForm.scopes,
        hex: colorForm.hex,
        angle: colorForm.angle,
        stops: colorForm.stops,
        sortOrder: colorForm.sortOrder,
        active: colorForm.active,
      });
      notify(
        colorForm.isNew
          ? vi
            ? 'Đã thêm mã màu vào database!'
            : 'Added color to database!'
          : vi
            ? 'Đã cập nhật mã màu!'
            : 'Updated color!',
        'success'
      );
      setColorForm(null);
      await loadCatalog();
      onCatalogChanged();
    } catch (err) {
      setColorError(mapCatalogError(err, vi));
    } finally {
      setSavingColor(false);
    }
  };

  const handleToggleColor = async (rec: CatalogColorRecord) => {
    setBusyId(`col:${rec.id}`);
    try {
      await toggleCatalogColorActive(rec.id, !rec.active);
      setColors((prev) => prev.map((c) => (c.id === rec.id ? { ...c, active: !rec.active } : c)));
      onCatalogChanged();
      notify(
        !rec.active
          ? vi
            ? `Đã hiện "${rec.name}".`
            : `Shown "${rec.name}".`
          : vi
            ? `Đã ẩn "${rec.name}".`
            : `Hidden "${rec.name}".`,
        'info'
      );
    } catch (err) {
      notify(mapCatalogError(err, vi), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteColor = async (rec: CatalogColorRecord) => {
    setBusyId(`col:${rec.id}`);
    try {
      await deleteCatalogColor(rec.id);
      setColors((prev) => prev.filter((c) => c.id !== rec.id));
      setConfirmDeleteId(null);
      onCatalogChanged();
      notify(vi ? `Đã xóa "${rec.name}".` : `Deleted "${rec.name}".`, 'success');
    } catch (err) {
      notify(mapCatalogError(err, vi), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleUploadAssetImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAssetError(null);
    try {
      const res = await fileToDataUrl(file);
      setAssetForm((prev) => {
        if (!prev) return prev;
        const baseName = file.name.replace(/\.[^.]+$/, '').slice(0, CATALOG_NAME_MAX_LEN);
        const nextName = prev.name || baseName;
        const prefix = prev.kind === 'sticker' ? 'stk' : 'dec';
        return {
          ...prev,
          format: 'image',
          imageSrc: res.dataUrl,
          name: nextName,
          nameEn: prev.nameEn || nextName,
          id: prev.isNew && !prev.idTouched ? createCatalogId(prefix, nextName) : prev.id,
          defaultWidth: res.width ? Math.min(480, Math.max(80, Math.round(res.width / 2))) : prev.defaultWidth,
          defaultHeight: res.height ? Math.min(480, Math.max(80, Math.round(res.height / 2))) : prev.defaultHeight,
        };
      });
    } catch (err) {
      setAssetError(
        err instanceof Error ? err.message : vi ? 'Không thể đọc tệp ảnh.' : 'Failed to read image.'
      );
    }
  };

  const handleUploadSvgFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAssetError(null);
    try {
      const text = await file.text();
      setAssetForm((prev) => {
        if (!prev) return prev;
        const baseName = file.name.replace(/\.[^.]+$/, '').slice(0, CATALOG_NAME_MAX_LEN);
        const nextName = prev.name || baseName;
        const prefix = prev.kind === 'sticker' ? 'stk' : 'dec';
        return {
          ...prev,
          format: 'svg',
          svg: text,
          name: nextName,
          nameEn: prev.nameEn || nextName,
          id: prev.isNew && !prev.idTouched ? createCatalogId(prefix, nextName) : prev.id,
        };
      });
    } catch {
      setAssetError(vi ? 'Không thể đọc tệp SVG.' : 'Failed to read SVG file.');
    }
  };

  const handleSaveAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assetForm) return;
    setAssetError(null);
    setSavingAsset(true);
    try {
      await upsertCatalogAsset({
        id: assetForm.id,
        isNew: assetForm.isNew,
        kind: assetForm.kind,
        name: assetForm.name,
        nameEn: assetForm.nameEn,
        group: assetForm.group,
        format: assetForm.format,
        svg: assetForm.svg,
        imageSrc: assetForm.imageSrc,
        defaultWidth: assetForm.defaultWidth,
        defaultHeight: assetForm.defaultHeight,
        sortOrder: assetForm.sortOrder,
        active: assetForm.active,
      });
      notify(
        assetForm.isNew
          ? vi
            ? 'Đã thêm tài nguyên vào database!'
            : 'Added asset to database!'
          : vi
            ? 'Đã cập nhật tài nguyên!'
            : 'Updated asset!',
        'success'
      );
      setAssetForm(null);
      await loadCatalog();
      onCatalogChanged();
    } catch (err) {
      setAssetError(mapCatalogError(err, vi));
    } finally {
      setSavingAsset(false);
    }
  };

  const handleToggleAsset = async (rec: CatalogAssetRecord) => {
    setBusyId(`ast:${rec.id}`);
    try {
      await toggleCatalogAssetActive(rec.id, !rec.active);
      setAssets((prev) => prev.map((a) => (a.id === rec.id ? { ...a, active: !rec.active } : a)));
      onCatalogChanged();
      notify(
        !rec.active
          ? vi
            ? `Đã hiện "${rec.name}".`
            : `Shown "${rec.name}".`
          : vi
            ? `Đã ẩn "${rec.name}".`
            : `Hidden "${rec.name}".`,
        'info'
      );
    } catch (err) {
      notify(mapCatalogError(err, vi), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteAsset = async (rec: CatalogAssetRecord) => {
    setBusyId(`ast:${rec.id}`);
    try {
      await deleteCatalogAsset(rec.id);
      setAssets((prev) => prev.filter((a) => a.id !== rec.id));
      setConfirmDeleteId(null);
      onCatalogChanged();
      notify(vi ? `Đã xóa "${rec.name}".` : `Deleted "${rec.name}".`, 'success');
    } catch (err) {
      notify(mapCatalogError(err, vi), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const colorFormPreviewCss = useMemo(() => {
    if (!colorForm) return '#D92D32';
    if (colorForm.kind === 'solid') {
      const norm = normalizeHexColor(colorForm.hex);
      return isValidHexColor(norm) ? norm : '#D92D32';
    }
    const stops = colorForm.stops
      .map((s) => {
        const norm = normalizeHexColor(s.color);
        const safe = isValidHexColor(norm) ? norm : '#D92D32';
        return `${safe} ${Math.round(Math.max(0, Math.min(1, s.offset)) * 100)}%`;
      })
      .join(', ');
    return `linear-gradient(${Math.round(colorForm.angle)}deg, ${stops})`;
  }, [colorForm]);

  const needsSeed = !meta.colorsSeeded || !meta.assetsSeeded;

  return (
    <div className="mt-6 space-y-5">
      {/* One-time default sync banner */}
      {!loading && needsSeed && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E7B84B]/70 bg-[#FFF8E6] px-5 py-4">
          <div className="max-w-2xl space-y-1">
            <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#2B211E]">
              <Database className="h-4 w-4 text-[#9F1D25]" />
              {vi
                ? 'Chuyển dữ liệu mặc định lên Database'
                : 'Move built-in defaults into the Database'}
            </p>
            <p className="text-xs leading-relaxed text-[#6E5D55]">
              {vi
                ? `Hiện có ${DEFAULT_CATALOG_COLORS.length} mã màu/gradient và ${DEFAULT_CATALOG_ASSETS.length} sticker/trang trí mặc định đang đọc từ mã nguồn. Bấm đồng bộ 1 lần để lưu toàn bộ vào Firestore — sau đó bạn có thể sửa, sắp xếp, ẩn hoặc xóa ngay tại đây mà không cần viết lại code (không ghi đè mục bạn đã tạo).`
                : `There are ${DEFAULT_CATALOG_COLORS.length} default colors/gradients and ${DEFAULT_CATALOG_ASSETS.length} default stickers/decorations loaded from code. Sync once to store them in Firestore so you can edit, reorder, hide, or delete them anytime without editing code.`}
            </p>
          </div>
          <Button onClick={() => void handleSeedDefaults()} disabled={seeding}>
            {seeding ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Database className="h-4 w-4" />
            )}
            {seeding
              ? vi
                ? 'Đang đồng bộ...'
                : 'Syncing...'
              : vi
                ? `Đồng bộ mặc định (${missingTotal})`
                : `Sync defaults (${missingTotal})`}
          </Button>
        </div>
      )}

      {/* Sub-tabs & toolbar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-[#FFF2E4] p-1 text-xs font-medium">
          {(
            [
              { id: 'colors', label: `${vi ? 'Mã màu & Gradient' : 'Colors & Gradients'} (${colors.length})` },
              { id: 'stickers', label: `Sticker (${stickerAssets.length})` },
              { id: 'decorations', label: `${vi ? 'Trang trí' : 'Decorations'} (${decorationAssets.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setSubTab(tab.id);
                setConfirmDeleteId(null);
                setSearch('');
              }}
              className={`rounded-lg px-3.5 py-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                subTab === tab.id
                  ? 'bg-white font-semibold text-[#2B211E] shadow-xs'
                  : 'text-[#6E5D55] hover:text-[#2B211E]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!needsSeed && missingTotal > 0 && (
            <Button
              variant="outline"
              size="sm"
              disabled={seeding}
              onClick={() => void handleSeedDefaults()}
              className="bg-white"
            >
              {seeding ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Database className="h-3.5 w-3.5" />}
              {vi ? `Bổ sung mặc định thiếu (${missingTotal})` : `Restore missing (${missingTotal})`}
            </Button>
          )}

          {subTab === 'colors' ? (
            <Button
              size="sm"
              onClick={() => {
                setColorError(null);
                setColorForm(buildNewColorForm(nextColorSort));
              }}
            >
              <Plus className="h-4 w-4" />
              {vi ? 'Thêm mã màu' : 'Add color'}
            </Button>
          ) : (
            <>
              <Button
                variant="outline"
                size="sm"
                className="bg-white"
                onClick={() => {
                  setStudioTargetKind(activeAssetKind);
                  setStudioInitialSrc(null);
                  setStudioOpen(true);
                }}
              >
                <Scissors className="h-3.5 w-3.5" />
                {vi ? 'Cắt ảnh Studio' : 'Cutout Studio'}
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  setAssetError(null);
                  setAssetForm(buildNewAssetForm(activeAssetKind, nextAssetSort(activeAssetKind)));
                }}
              >
                <Plus className="h-4 w-4" />
                {activeAssetKind === 'decoration'
                  ? vi
                    ? 'Thêm trang trí'
                    : 'Add decoration'
                  : vi
                    ? 'Thêm sticker'
                    : 'Add sticker'}
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Filters & search */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {subTab === 'colors' ? (
            <select
              value={colorFilter}
              onChange={(e) => setColorFilter(e.target.value as typeof colorFilter)}
              aria-label={vi ? 'Lọc loại màu' : 'Filter color kind'}
              className="h-9 rounded-lg border border-[#EAE0D2] bg-white px-2.5 text-xs font-medium text-[#252525] focus:border-[#D92D32] focus:outline-none"
            >
              <option value="all">{vi ? 'Tất cả màu' : 'All colors'}</option>
              <option value="solid">{vi ? 'Chỉ màu đơn' : 'Solid only'}</option>
              <option value="gradient">{vi ? 'Chỉ gradient' : 'Gradient only'}</option>
              <option value="hidden">{vi ? 'Đang ẩn' : 'Hidden'}</option>
            </select>
          ) : (
            <>
              <select
                value={groupFilter}
                onChange={(e) => setGroupFilter(e.target.value as typeof groupFilter)}
                aria-label={vi ? 'Lọc nhóm' : 'Filter group'}
                className="h-9 rounded-lg border border-[#EAE0D2] bg-white px-2.5 text-xs font-medium text-[#252525] focus:border-[#D92D32] focus:outline-none"
              >
                <option value="all">{vi ? 'Mọi nhóm' : 'All groups'}</option>
                {CATALOG_ASSET_GROUPS.map((g) => (
                  <option key={g.id} value={g.id}>
                    {vi ? g.labelVi : g.labelEn}
                  </option>
                ))}
              </select>
              <select
                value={assetStatusFilter}
                onChange={(e) => setAssetStatusFilter(e.target.value as typeof assetStatusFilter)}
                aria-label={vi ? 'Lọc trạng thái' : 'Filter status'}
                className="h-9 rounded-lg border border-[#EAE0D2] bg-white px-2.5 text-xs font-medium text-[#252525] focus:border-[#D92D32] focus:outline-none"
              >
                <option value="all">{vi ? 'Mọi trạng thái' : 'All statuses'}</option>
                <option value="active">{vi ? 'Đang hiện' : 'Visible'}</option>
                <option value="hidden">{vi ? 'Đang ẩn' : 'Hidden'}</option>
              </select>
            </>
          )}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E5D55]" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              subTab === 'colors'
                ? vi
                  ? 'Tìm tên màu, mã #hex, ID...'
                  : 'Search name, #hex, ID...'
                : vi
                  ? 'Tìm tên, ID...'
                  : 'Search name or ID...'
            }
            className="bg-white pl-9"
          />
        </div>
      </div>

      {/* Main list */}
      {loading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-[#D92D32]" />
        </div>
      ) : subTab === 'colors' ? (
        filteredColors.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-[#F0DCC7] bg-white px-6 py-14 text-center text-sm text-[#6E5D55]">
            <p>
              {colors.length === 0
                ? vi
                  ? 'Chưa có mã màu nào trong database. Hãy đồng bộ dữ liệu mặc định hoặc thêm mã màu mới.'
                  : 'No colors in the database yet. Sync defaults or add a new color.'
                : vi
                  ? 'Không có mã màu nào khớp bộ lọc.'
                  : 'No colors match your filter.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {filteredColors.map((rec) => {
              const isBusy = busyId === `col:${rec.id}`;
              const confirming = confirmDeleteId === `col:${rec.id}`;
              const scopeText = rec.scopes.map((s) => scopeLabelMap.get(s) ?? s).join(', ');
              return (
                <div
                  key={rec.id}
                  className={`flex flex-col justify-between gap-3 rounded-2xl border border-[#F0DCC7] bg-white p-4 transition-opacity ${
                    rec.active ? '' : 'opacity-65'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div
                      className="h-12 w-12 shrink-0 rounded-xl border border-[#D7CBB9]"
                      style={{ background: catalogColorToCss(rec) }}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-[#2B211E]">
                        {vi ? rec.name : rec.nameEn}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-[#6E5D55]">
                        {rec.kind === 'solid' && rec.hex ? (
                          <button
                            type="button"
                            onClick={() => void handleCopyHex(rec.hex!, rec.id)}
                            className="inline-flex items-center gap-1 font-mono font-medium text-[#9F1D25] hover:underline cursor-pointer"
                          >
                            {rec.hex}
                            {copiedId === rec.id ? (
                              <Check className="h-3 w-3 text-emerald-700" />
                            ) : (
                              <Copy className="h-3 w-3 opacity-60" />
                            )}
                          </button>
                        ) : (
                          <span>
                            Gradient · {rec.stops?.length ?? 2} {vi ? 'điểm' : 'stops'} ·{' '}
                            {Math.round(rec.angle ?? 135)}°
                          </span>
                        )}
                      </p>
                      <p className="mt-1 truncate text-[11px] text-[#7A685F]">
                        {scopeText} · #{rec.sortOrder} ·{' '}
                        <span className={rec.active ? 'font-medium text-emerald-700' : 'font-medium text-amber-700'}>
                          {rec.active ? (vi ? 'Đang hiện' : 'Visible') : vi ? 'Đang ẩn' : 'Hidden'}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-1.5 border-t border-[#F4EAE0] pt-2.5">
                    {confirming ? (
                      <>
                        <Button
                          variant="danger"
                          size="sm"
                          disabled={isBusy}
                          onClick={() => void handleDeleteColor(rec)}
                        >
                          {vi ? 'Xác nhận xóa' : 'Confirm'}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setConfirmDeleteId(null)}
                        >
                          {vi ? 'Hủy' : 'Cancel'}
                        </Button>
                      </>
                    ) : (
                      <>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setColorError(null);
                            setColorForm(buildEditColorForm(rec));
                          }}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          {vi ? 'Sửa' : 'Edit'}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={isBusy}
                          onClick={() => void handleToggleColor(rec)}
                        >
                          {rec.active ? (
                            <EyeOff className="h-3.5 w-3.5" />
                          ) : (
                            <Eye className="h-3.5 w-3.5" />
                          )}
                          {rec.active ? (vi ? 'Ẩn' : 'Hide') : vi ? 'Hiện' : 'Show'}
                        </Button>
                        <Button
                          variant="ghost"
                          size="iconSm"
                          disabled={isBusy}
                          aria-label={vi ? 'Xóa mã màu' : 'Delete color'}
                          onClick={() => setConfirmDeleteId(`col:${rec.id}`)}
                          className="text-[#6E5D55] hover:text-[#D92D32]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : filteredAssets.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-[#F0DCC7] bg-white px-6 py-14 text-center text-sm text-[#6E5D55]">
          <p>
            {(activeAssetKind === 'decoration' ? decorationAssets : stickerAssets).length === 0
              ? vi
                ? 'Chưa có mục nào trong database. Hãy đồng bộ dữ liệu mặc định hoặc thêm mới.'
                : 'No items in the database yet. Sync defaults or add a new item.'
              : vi
                ? 'Không có mục nào khớp bộ lọc.'
                : 'No items match your filter.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {filteredAssets.map((rec) => {
            const isBusy = busyId === `ast:${rec.id}`;
            const confirming = confirmDeleteId === `ast:${rec.id}`;
            return (
              <div
                key={rec.id}
                className={`flex flex-col rounded-2xl border border-[#F0DCC7] bg-white p-3 transition-opacity ${
                  rec.active ? '' : 'opacity-65'
                }`}
              >
                <div className="checkerboard-bg flex aspect-square w-full items-center justify-center overflow-hidden rounded-xl border border-[#EAE0D2]/80 p-2">
                  <img
                    src={getAssetPreviewSrc(rec)}
                    alt={vi ? rec.name : rec.nameEn}
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
                <p className="mt-2 truncate text-xs font-semibold text-[#2B211E]">
                  {vi ? rec.name : rec.nameEn}
                </p>
                <p className="truncate font-mono text-[10px] text-[#7A685F]">{rec.id}</p>
                <p className="mt-0.5 truncate text-[10px] text-[#7A685F]">
                  {groupLabelMap.get(rec.group) ?? rec.group} ·{' '}
                  {rec.format === 'svg' ? 'SVG' : 'PNG'} · #{rec.sortOrder} ·{' '}
                  <span className={rec.active ? 'font-medium text-emerald-700' : 'font-medium text-amber-700'}>
                    {rec.active ? (vi ? 'Hiện' : 'On') : vi ? 'Ẩn' : 'Off'}
                  </span>
                </p>

                <div className="mt-2 flex items-center justify-between gap-1 border-t border-[#F4EAE0] pt-2">
                  {confirming ? (
                    <div className="flex w-full items-center justify-between gap-1">
                      <Button
                        variant="danger"
                        size="sm"
                        disabled={isBusy}
                        onClick={() => void handleDeleteAsset(rec)}
                        className="h-7 flex-1 px-2 text-[11px]"
                      >
                        {vi ? 'Xóa' : 'Delete'}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setConfirmDeleteId(null)}
                        className="h-7 px-2 text-[11px]"
                      >
                        {vi ? 'Hủy' : 'No'}
                      </Button>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setAssetError(null);
                          setAssetForm(buildEditAssetForm(rec));
                        }}
                        className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-medium text-[#2B211E] hover:bg-[#FFF5E8] cursor-pointer"
                      >
                        <Pencil className="h-3 w-3" />
                        {vi ? 'Sửa' : 'Edit'}
                      </button>
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleToggleAsset(rec)}
                          title={rec.active ? (vi ? 'Ẩn' : 'Hide') : vi ? 'Hiện' : 'Show'}
                          aria-label={rec.active ? (vi ? 'Ẩn' : 'Hide') : vi ? 'Hiện' : 'Show'}
                          className="rounded-md p-1 text-[#6E5D55] hover:bg-[#FFF5E8] hover:text-[#2B211E] cursor-pointer"
                        >
                          {rec.active ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmDeleteId(`ast:${rec.id}`)}
                          title={vi ? 'Xóa' : 'Delete'}
                          aria-label={vi ? 'Xóa' : 'Delete'}
                          className="rounded-md p-1 text-[#6E5D55] hover:bg-[#FFF5E8] hover:text-[#D92D32] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Color Add/Edit Dialog */}
      <Dialog
        open={Boolean(colorForm)}
        onOpenChange={(open) => {
          if (!open) setColorForm(null);
        }}
      >
        <DialogContent className="max-w-lg">
          {colorForm && (
            <>
              <DialogHeader>
                <DialogTitle>
                  {colorForm.isNew
                    ? vi
                      ? 'Thêm mã màu mới'
                      : 'Add new color'
                    : vi
                      ? 'Chỉnh sửa mã màu'
                      : 'Edit color'}
                </DialogTitle>
                <DialogDescription>
                  {vi
                    ? 'Lưu trực tiếp vào database. Người dùng sẽ thấy ngay trong trình chỉnh sửa.'
                    : 'Saved directly to the database and immediately available in the editor.'}
                </DialogDescription>
              </DialogHeader>

              <form
                onSubmit={(e) => void handleSaveColor(e)}
                className="editor-scroll max-h-[76vh] space-y-4 overflow-y-auto p-6"
              >
                <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#FFF2E4] p-1 text-xs font-semibold">
                  {(
                    [
                      { id: 'solid', label: vi ? 'Màu đơn (#HEX)' : 'Solid (#HEX)' },
                      { id: 'gradient', label: vi ? 'Gradient nền' : 'Gradient' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        setColorForm((prev) =>
                          prev
                            ? {
                                ...prev,
                                kind: opt.id,
                                scopes:
                                  opt.id === 'gradient'
                                    ? ['background']
                                    : prev.scopes.length > 0
                                      ? prev.scopes
                                      : ['background', 'swatch'],
                                id:
                                  prev.isNew && !prev.idTouched
                                    ? createCatalogId(
                                        opt.id === 'gradient' ? 'grad' : 'col',
                                        prev.name || opt.id
                                      )
                                    : prev.id,
                              }
                            : prev
                        )
                      }
                      className={`rounded-lg py-2 transition-colors cursor-pointer ${
                        colorForm.kind === opt.id
                          ? 'bg-white text-[#2B211E] shadow-xs'
                          : 'text-[#6E5D55] hover:text-[#2B211E]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div
                  className="h-14 w-full rounded-xl border border-[#D7CBB9]"
                  style={{ background: colorFormPreviewCss }}
                />

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#252525]">
                      {vi ? 'Tên tiếng Việt *' : 'Vietnamese name *'}
                    </label>
                    <Input
                      value={colorForm.name}
                      maxLength={CATALOG_NAME_MAX_LEN}
                      required
                      placeholder={vi ? 'Đỏ may mắn' : 'Lucky red'}
                      onChange={(e) => {
                        const val = e.target.value;
                        setColorForm((prev) =>
                          prev
                            ? {
                                ...prev,
                                name: val,
                                id:
                                  prev.isNew && !prev.idTouched
                                    ? createCatalogId(prev.kind === 'gradient' ? 'grad' : 'col', val)
                                    : prev.id,
                              }
                            : prev
                        );
                      }}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#252525]">
                      {vi ? 'Tên tiếng Anh' : 'English name'}
                    </label>
                    <Input
                      value={colorForm.nameEn}
                      maxLength={CATALOG_NAME_MAX_LEN}
                      placeholder="Lucky red"
                      onChange={(e) =>
                        setColorForm((prev) => (prev ? { ...prev, nameEn: e.target.value } : prev))
                      }
                    />
                  </div>
                </div>

                {colorForm.kind === 'solid' ? (
                  <>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-[#252525]">
                        {vi ? 'Mã màu HEX *' : 'HEX code *'}
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={
                            isValidHexColor(normalizeHexColor(colorForm.hex))
                              ? normalizeHexColor(colorForm.hex)
                              : '#D92D32'
                          }
                          onChange={(e) =>
                            setColorForm((prev) =>
                              prev ? { ...prev, hex: e.target.value.toUpperCase() } : prev
                            )
                          }
                          className="h-10 w-14 shrink-0 cursor-pointer rounded-lg border border-[#EAE0D2] bg-white p-0.5"
                        />
                        <Input
                          value={colorForm.hex}
                          maxLength={7}
                          onChange={(e) =>
                            setColorForm((prev) =>
                              prev ? { ...prev, hex: e.target.value.toUpperCase() } : prev
                            )
                          }
                          placeholder="#D92D32"
                          className="font-mono"
                          required
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <span className="text-xs font-semibold text-[#252525]">
                        {vi ? 'Hiển thị tại các bảng màu *' : 'Show in pickers *'}
                      </span>
                      <div className="flex flex-wrap gap-4 pt-1">
                        {SCOPE_OPTIONS.map((opt) => {
                          const checked = colorForm.scopes.includes(opt.id);
                          return (
                            <label
                              key={opt.id}
                              className="inline-flex items-center gap-2 text-xs text-[#252525] cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  const on = e.target.checked;
                                  setColorForm((prev) => {
                                    if (!prev) return prev;
                                    const next = on
                                      ? Array.from(new Set([...prev.scopes, opt.id]))
                                      : prev.scopes.filter((s) => s !== opt.id);
                                    return { ...prev, scopes: next };
                                  });
                                }}
                                className="h-4 w-4 accent-[#D92D32]"
                              />
                              {vi ? opt.labelVi : opt.labelEn}
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <label className="text-xs font-semibold text-[#252525]">
                        {vi ? 'Góc chuyển màu (0–360°)' : 'Angle (0–360°)'}
                      </label>
                      <Input
                        type="number"
                        min={0}
                        max={360}
                        value={colorForm.angle}
                        onChange={(e) =>
                          setColorForm((prev) =>
                            prev ? { ...prev, angle: Number(e.target.value) || 0 } : prev
                          )
                        }
                        className="w-24 text-right tabular-nums"
                      />
                    </div>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#252525]">
                          {vi ? 'Các điểm màu (2–4)' : 'Color stops (2–4)'}
                        </span>
                        {colorForm.stops.length < 4 && (
                          <button
                            type="button"
                            onClick={() =>
                              setColorForm((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      stops: [...prev.stops, { offset: 0.5, color: '#E7B84B' }],
                                    }
                                  : prev
                              )
                            }
                            className="text-xs font-semibold text-[#9F1D25] hover:underline cursor-pointer"
                          >
                            + {vi ? 'Thêm điểm màu' : 'Add stop'}
                          </button>
                        )}
                      </div>
                      {colorForm.stops.map((stop, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <input
                            type="color"
                            value={
                              isValidHexColor(normalizeHexColor(stop.color))
                                ? normalizeHexColor(stop.color)
                                : '#D92D32'
                            }
                            onChange={(e) => {
                              const val = e.target.value.toUpperCase();
                              setColorForm((prev) => {
                                if (!prev) return prev;
                                const next = prev.stops.map((s, i) =>
                                  i === idx ? { ...s, color: val } : s
                                );
                                return { ...prev, stops: next };
                              });
                            }}
                            className="h-9 w-11 shrink-0 cursor-pointer rounded border border-[#EAE0D2] bg-white p-0.5"
                          />
                          <Input
                            value={stop.color}
                            maxLength={7}
                            onChange={(e) => {
                              const val = e.target.value.toUpperCase();
                              setColorForm((prev) => {
                                if (!prev) return prev;
                                const next = prev.stops.map((s, i) =>
                                  i === idx ? { ...s, color: val } : s
                                );
                                return { ...prev, stops: next };
                              });
                            }}
                            className="font-mono text-xs"
                          />
                          <Input
                            type="number"
                            min={0}
                            max={100}
                            value={Math.round(stop.offset * 100)}
                            onChange={(e) => {
                              const pct = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                              setColorForm((prev) => {
                                if (!prev) return prev;
                                const next = prev.stops.map((s, i) =>
                                  i === idx ? { ...s, offset: pct / 100 } : s
                                );
                                return { ...prev, stops: next };
                              });
                            }}
                            className="w-20 text-right tabular-nums text-xs"
                            aria-label="Offset %"
                          />
                          <span className="text-xs text-[#6E5D55]">%</span>
                          {colorForm.stops.length > 2 && (
                            <Button
                              variant="ghost"
                              size="iconSm"
                              onClick={() =>
                                setColorForm((prev) =>
                                  prev
                                    ? { ...prev, stops: prev.stops.filter((_, i) => i !== idx) }
                                    : prev
                                )
                              }
                            >
                              <Trash2 className="h-3.5 w-3.5 text-[#D92D32]" />
                            </Button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#252525]">ID *</label>
                    <Input
                      value={colorForm.id}
                      disabled={!colorForm.isNew}
                      maxLength={64}
                      required
                      onChange={(e) =>
                        setColorForm((prev) =>
                          prev ? { ...prev, id: e.target.value, idTouched: true } : prev
                        )
                      }
                      className="font-mono text-xs"
                    />
                    {colorForm.isNew && colorForm.id && !isValidCatalogId(colorForm.id) && (
                      <p className="text-[11px] text-[#D92D32]">
                        {vi ? '4–64 ký tự: chữ không dấu, số, - hoặc _' : '4–64 chars: letters, digits, - or _'}
                      </p>
                    )}
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#252525]">
                      {vi ? 'Thứ tự hiển thị' : 'Sort order'}
                    </label>
                    <Input
                      type="number"
                      min={0}
                      max={10000}
                      value={colorForm.sortOrder}
                      onChange={(e) =>
                        setColorForm((prev) =>
                          prev ? { ...prev, sortOrder: Number(e.target.value) || 0 } : prev
                        )
                      }
                      className="tabular-nums"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs font-medium text-[#252525] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={colorForm.active}
                    onChange={(e) =>
                      setColorForm((prev) => (prev ? { ...prev, active: e.target.checked } : prev))
                    }
                    className="h-4 w-4 accent-[#D92D32]"
                  />
                  {vi ? 'Hiển thị trong trình chỉnh sửa' : 'Visible in editor'}
                </label>

                {colorError && <p className="text-xs font-medium text-[#D92D32]">{colorError}</p>}

                <div className="flex justify-end gap-2 border-t border-[#EAE0D2] pt-4">
                  <Button variant="outline" onClick={() => setColorForm(null)}>
                    {vi ? 'Hủy' : 'Cancel'}
                  </Button>
                  <Button type="submit" disabled={savingColor}>
                    {savingColor && <Loader2 className="h-4 w-4 animate-spin" />}
                    {vi ? 'Lưu mã màu' : 'Save color'}
                  </Button>
                </div>
              </form>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Asset Add/Edit Dialog */}
      <Dialog
        open={Boolean(assetForm)}
        onOpenChange={(open) => {
          if (!open) setAssetForm(null);
        }}
      >
        <DialogContent className="max-w-lg">
          {assetForm && (
            <>
              <DialogHeader>
                <DialogTitle>
                  {assetForm.isNew
                    ? assetForm.kind === 'decoration'
                      ? vi
                        ? 'Thêm trang trí mới'
                        : 'Add new decoration'
                      : vi
                        ? 'Thêm sticker mới'
                        : 'Add new sticker'
                    : vi
                      ? 'Chỉnh sửa tài nguyên'
                      : 'Edit asset'}
                </DialogTitle>
                <DialogDescription>
                  {vi
                    ? 'Hỗ trợ ảnh PNG/WebP nền trong suốt hoặc mã SVG vector. Tự động lọc an toàn trước khi lưu.'
                    : 'Supports transparent PNG/WebP images or sanitized vector SVG markup.'}
                </DialogDescription>
              </DialogHeader>

              <form
                onSubmit={(e) => void handleSaveAsset(e)}
                className="editor-scroll max-h-[76vh] space-y-4 overflow-y-auto p-6"
              >
                <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#FFF2E4] p-1 text-xs font-semibold">
                  {(
                    [
                      { id: 'image', label: vi ? 'Ảnh PNG / WebP' : 'PNG / WebP image' },
                      { id: 'svg', label: vi ? 'Mã SVG vector' : 'SVG vector' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        setAssetForm((prev) => (prev ? { ...prev, format: opt.id } : prev))
                      }
                      className={`rounded-lg py-2 transition-colors cursor-pointer ${
                        assetForm.format === opt.id
                          ? 'bg-white text-[#2B211E] shadow-xs'
                          : 'text-[#6E5D55] hover:text-[#2B211E]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {assetForm.format === 'image' ? (
                  <div className="space-y-2.5">
                    <input
                      ref={imgInputRef}
                      type="file"
                      accept="image/png,image/webp,image/jpeg"
                      className="hidden"
                      onChange={(e) => void handleUploadAssetImage(e)}
                    />
                    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#EAE0D2] bg-[#FFF9F0] p-3">
                      <div className="checkerboard-bg flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#EAE0D2] p-1">
                        {assetForm.imageSrc ? (
                          <img
                            src={assetForm.imageSrc}
                            alt={assetForm.name || 'Preview'}
                            referrerPolicy="no-referrer"
                            className="max-h-full max-w-full object-contain"
                          />
                        ) : (
                          <span className="text-[10px] text-[#8E7B71]">PNG</span>
                        )}
                      </div>
                      <div className="flex flex-1 flex-wrap gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          className="bg-white"
                          onClick={() => imgInputRef.current?.click()}
                        >
                          <Upload className="h-3.5 w-3.5" />
                          {vi ? 'Chọn ảnh' : 'Upload image'}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="bg-white"
                          onClick={() => {
                            setStudioTargetKind(assetForm.kind);
                            setStudioInitialSrc(assetForm.imageSrc || null);
                            setStudioOpen(true);
                          }}
                        >
                          <Scissors className="h-3.5 w-3.5" />
                          {vi ? 'Tách nền Studio' : 'Cutout Studio'}
                        </Button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <input
                      ref={svgInputRef}
                      type="file"
                      accept=".svg,image/svg+xml"
                      className="hidden"
                      onChange={(e) => void handleUploadSvgFile(e)}
                    />
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold text-[#252525]">
                        {vi ? 'Mã SVG *' : 'SVG markup *'}
                      </label>
                      <button
                        type="button"
                        onClick={() => svgInputRef.current?.click()}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#9F1D25] hover:underline cursor-pointer"
                      >
                        <Upload className="h-3 w-3" />
                        {vi ? 'Tải tệp .svg' : 'Load .svg file'}
                      </button>
                    </div>
                    <Textarea
                      value={assetForm.svg}
                      onChange={(e) =>
                        setAssetForm((prev) => (prev ? { ...prev, svg: e.target.value } : prev))
                      }
                      rows={5}
                      placeholder='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">...</svg>'
                      className="font-mono text-[11px]"
                    />
                    {assetForm.svg.trim() && (
                      <div className="flex items-center gap-3 rounded-xl border border-[#EAE0D2] bg-[#FFF9F0] p-2.5">
                        {sanitizedSvgPreview ? (
                          <>
                            <div className="checkerboard-bg flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border border-[#EAE0D2] p-1">
                              <img
                                src={svgToDataUrl(sanitizedSvgPreview)}
                                alt="SVG preview"
                                referrerPolicy="no-referrer"
                                className="max-h-full max-w-full object-contain"
                              />
                            </div>
                            <span className="text-xs text-emerald-700">
                              {vi ? 'SVG hợp lệ & đã lọc an toàn.' : 'Valid & sanitized SVG.'}
                            </span>
                          </>
                        ) : (
                          <span className="text-xs font-medium text-[#D92D32]">
                            {vi ? 'SVG không hợp lệ hoặc quá lớn (> 60 KB).' : 'Invalid or oversized SVG.'}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#252525]">
                      {vi ? 'Tên tiếng Việt *' : 'Vietnamese name *'}
                    </label>
                    <Input
                      value={assetForm.name}
                      maxLength={CATALOG_NAME_MAX_LEN}
                      required
                      onChange={(e) => {
                        const val = e.target.value;
                        setAssetForm((prev) =>
                          prev
                            ? {
                                ...prev,
                                name: val,
                                id:
                                  prev.isNew && !prev.idTouched
                                    ? createCatalogId(prev.kind === 'sticker' ? 'stk' : 'dec', val)
                                    : prev.id,
                              }
                            : prev
                        );
                      }}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#252525]">
                      {vi ? 'Tên tiếng Anh' : 'English name'}
                    </label>
                    <Input
                      value={assetForm.nameEn}
                      maxLength={CATALOG_NAME_MAX_LEN}
                      onChange={(e) =>
                        setAssetForm((prev) => (prev ? { ...prev, nameEn: e.target.value } : prev))
                      }
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#252525]">
                      {vi ? 'Danh mục' : 'Type'}
                    </label>
                    <select
                      value={assetForm.kind}
                      onChange={(e) => {
                        const nextKind = e.target.value as CatalogAssetKind;
                        setAssetForm((prev) =>
                          prev
                            ? {
                                ...prev,
                                kind: nextKind,
                                id:
                                  prev.isNew && !prev.idTouched
                                    ? createCatalogId(
                                        nextKind === 'sticker' ? 'stk' : 'dec',
                                        prev.name || nextKind
                                      )
                                    : prev.id,
                              }
                            : prev
                        );
                      }}
                      className="h-10 w-full rounded-lg border border-[#EAE0D2] bg-white px-2.5 text-sm text-[#252525]"
                    >
                      <option value="sticker">Sticker</option>
                      <option value="decoration">{vi ? 'Trang trí' : 'Decoration'}</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#252525]">
                      {vi ? 'Nhóm' : 'Group'}
                    </label>
                    <select
                      value={assetForm.group}
                      onChange={(e) =>
                        setAssetForm((prev) =>
                          prev ? { ...prev, group: e.target.value as CatalogAssetGroup } : prev
                        )
                      }
                      className="h-10 w-full rounded-lg border border-[#EAE0D2] bg-white px-2.5 text-sm text-[#252525]"
                    >
                      {CATALOG_ASSET_GROUPS.map((g) => (
                        <option key={g.id} value={g.id}>
                          {vi ? g.labelVi : g.labelEn}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#252525]">
                      {vi ? 'Rộng (px)' : 'Width (px)'}
                    </label>
                    <Input
                      type="number"
                      min={16}
                      max={2048}
                      value={assetForm.defaultWidth}
                      onChange={(e) =>
                        setAssetForm((prev) =>
                          prev ? { ...prev, defaultWidth: Number(e.target.value) || 180 } : prev
                        )
                      }
                      className="tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#252525]">
                      {vi ? 'Cao (px)' : 'Height (px)'}
                    </label>
                    <Input
                      type="number"
                      min={16}
                      max={2048}
                      value={assetForm.defaultHeight}
                      onChange={(e) =>
                        setAssetForm((prev) =>
                          prev ? { ...prev, defaultHeight: Number(e.target.value) || 180 } : prev
                        )
                      }
                      className="tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#252525]">
                      {vi ? 'Thứ tự' : 'Order'}
                    </label>
                    <Input
                      type="number"
                      min={0}
                      max={10000}
                      value={assetForm.sortOrder}
                      onChange={(e) =>
                        setAssetForm((prev) =>
                          prev ? { ...prev, sortOrder: Number(e.target.value) || 0 } : prev
                        )
                      }
                      className="tabular-nums"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#252525]">ID *</label>
                  <Input
                    value={assetForm.id}
                    disabled={!assetForm.isNew}
                    maxLength={64}
                    required
                    onChange={(e) =>
                      setAssetForm((prev) =>
                        prev ? { ...prev, id: e.target.value, idTouched: true } : prev
                      )
                    }
                    className="font-mono text-xs"
                  />
                </div>

                <label className="flex items-center gap-2 text-xs font-medium text-[#252525] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={assetForm.active}
                    onChange={(e) =>
                      setAssetForm((prev) => (prev ? { ...prev, active: e.target.checked } : prev))
                    }
                    className="h-4 w-4 accent-[#D92D32]"
                  />
                  {vi ? 'Hiển thị trong trình chỉnh sửa' : 'Visible in editor'}
                </label>

                {assetError && <p className="text-xs font-medium text-[#D92D32]">{assetError}</p>}

                <div className="flex justify-end gap-2 border-t border-[#EAE0D2] pt-4">
                  <Button variant="outline" onClick={() => setAssetForm(null)}>
                    {vi ? 'Hủy' : 'Cancel'}
                  </Button>
                  <Button type="submit" disabled={savingAsset}>
                    {savingAsset && <Loader2 className="h-4 w-4 animate-spin" />}
                    {vi ? 'Lưu tài nguyên' : 'Save asset'}
                  </Button>
                </div>
              </form>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Cutout studio helper */}
      <StickerStudioModal
        open={studioOpen}
        onOpenChange={setStudioOpen}
        initialImageUrl={studioInitialSrc}
        onInsertSticker={(stk) => {
          setStudioOpen(false);
          setAssetError(null);
          setAssetForm((prev) =>
            prev
              ? { ...prev, format: 'image', imageSrc: stk.dataUrl }
              : buildNewAssetForm(studioTargetKind, nextAssetSort(studioTargetKind), {
                  name: stk.name,
                  imageSrc: stk.dataUrl,
                  width: stk.width,
                  height: stk.height,
                })
          );
        }}
        onPublishSticker={(stk) => {
          setStudioOpen(false);
          setAssetError(null);
          setAssetForm((prev) =>
            prev
              ? { ...prev, format: 'image', imageSrc: stk.dataUrl }
              : buildNewAssetForm(studioTargetKind, nextAssetSort(studioTargetKind), {
                  name: stk.name,
                  imageSrc: stk.dataUrl,
                  width: stk.width,
                  height: stk.height,
                })
          );
        }}
      />
    </div>
  );
}
