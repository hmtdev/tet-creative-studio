import {
  ActiveSelection,
  Canvas,
  FabricImage,
  FabricObject,
  Gradient,
  Textbox,
  cache,
  type TPointerEventInfo,
} from 'fabric';
import {
  CUSTOM_FABRIC_PROPS,
  type ElementRole,
  type LayerItem,
  type PersonEntry,
  type QrMeta,
  type SelectedObjectProps,
  type TemplateBackground,
  type TetTemplate,
} from '../../types';
import { clamp, createId } from '../../utils/id';
import { exportCanvasToDataUrl, type ExportOptions } from '../export-engine/exportEngine';
import {
  buildFabricBackground,
  createCoverReplacedImage,
  createQrFabricObject,
  createVectorAssetFabricObject,
  instantiateTemplateElement,
  renderQrCardDataUrl,
  tagObject,
  type TaggedFabricObject,
} from '../template-engine/templateEngine';

// Ensure Fabric v7 serializes all custom studio metadata automatically
FabricObject.customProperties = [...CUSTOM_FABRIC_PROPS];

export interface EditorSnapshotState {
  canvasWidth: number;
  canvasHeight: number;
  zoom: number;
  canUndo: boolean;
  canRedo: boolean;
  selected: SelectedObjectProps | null;
  layers: LayerItem[];
  people: PersonEntry[];
  hasQr: boolean;
  revision: number;
}

export type ResizeMode = 'fit' | 'center';

interface HistorySnapshot {
  json: string;
  width: number;
  height: number;
}

const MAX_HISTORY = 35;
const VI_FONT_SAMPLE = 'Tết Chúc Mừng Năm Mới ếấộươđĐ 0123';

export class CanvasController {
  public canvas: Canvas;
  public canvasWidth = 1080;
  public canvasHeight = 1080;
  private zoom = 0.5;
  private history: HistorySnapshot[] = [];
  private historyIndex = -1;
  private historyTimer: number | null = null;
  private revision = 0;
  private suppressHistory = false;
  private disposed = false;
  private onStateChange: (state: EditorSnapshotState) => void;
  private onDirty?: () => void;
  private readonly handleFontsLoaded = (): void => {
    this.refreshTextFonts();
  };

  constructor(
    el: HTMLCanvasElement,
    onStateChange: (state: EditorSnapshotState) => void,
    onDirty?: () => void
  ) {
    this.onStateChange = onStateChange;
    this.onDirty = onDirty;

    this.canvas = new Canvas(el, {
      width: 540,
      height: 540,
      backgroundColor: '#FFF9F0',
      backgroundVpt: true,
      preserveObjectStacking: true,
      selection: true,
      uniformScaling: true,
      controlsAboveOverlay: true,
    });

    this.configureDefaultControls();
    this.bindEvents();
    if (typeof document !== 'undefined' && 'fonts' in document) {
      document.fonts.addEventListener?.('loadingdone', this.handleFontsLoaded);
    }
    this.watchWebFonts();
  }

  private refreshTextFonts(fontFamily?: string): void {
    if (this.disposed) return;
    if (fontFamily) {
      cache.clearFontCache(fontFamily);
    } else {
      cache.clearFontCache();
    }
    for (const obj of this.canvas.getObjects()) {
      if (obj instanceof Textbox && (!fontFamily || obj.fontFamily === fontFamily)) {
        obj.set({ dirty: true });
        obj.initDimensions();
      }
    }
    this.canvas.requestRenderAll();
  }

  private ensureFontLoaded(
    fontFamily?: string,
    fontWeight: string | number = 400,
    fontStyle = 'normal'
  ): void {
    if (!fontFamily || typeof document === 'undefined' || !('fonts' in document)) return;
    const primary = fontFamily.split(',')[0].replace(/^['"]|['"]$/g, '').trim();
    if (!primary) return;
    const style = fontStyle === 'italic' ? 'italic' : 'normal';
    const weight = fontWeight === 'bold' ? '700' : fontWeight === 'normal' ? '400' : String(fontWeight);
    const descriptor = `${style} ${weight} 32px "${primary}"`;
    void document.fonts.load(descriptor, VI_FONT_SAMPLE).then(() => {
      this.refreshTextFonts(fontFamily);
    });
  }

  private watchWebFonts(): void {
    if (typeof document === 'undefined' || !('fonts' in document)) return;
    const seen = new Set<string>();
    for (const obj of this.canvas.getObjects()) {
      if (obj instanceof Textbox) {
        const fam = String(obj.fontFamily ?? 'Be Vietnam Pro');
        const weight = obj.fontWeight ?? 'normal';
        const style = String(obj.fontStyle ?? 'normal');
        const key = `${style}|${weight}|${fam}`;
        if (!seen.has(key)) {
          seen.add(key);
          this.ensureFontLoaded(fam, weight, style);
        }
      }
    }
    void document.fonts.ready.then(() => {
      this.refreshTextFonts();
    });
  }

  private configureDefaultControls(): void {
    FabricObject.ownDefaults.borderColor = '#D92D32';
    FabricObject.ownDefaults.cornerColor = '#FFFFFF';
    FabricObject.ownDefaults.cornerStrokeColor = '#D92D32';
    FabricObject.ownDefaults.cornerSize = 11;
    FabricObject.ownDefaults.cornerStyle = 'circle';
    FabricObject.ownDefaults.transparentCorners = false;
    FabricObject.ownDefaults.borderScaleFactor = 1.5;
    FabricObject.ownDefaults.padding = 4;
    FabricObject.ownDefaults.touchCornerSize = 24;
  }

  private bindEvents(): void {
    const handleMutation = () => {
      if (this.suppressHistory || this.disposed) return;
      this.flushPendingHistory();
      this.syncPeopleCountText();
      this.revision += 1;
      this.pushHistory();
      this.emitState();
      this.onDirty?.();
    };

    const handleSelection = () => {
      if (this.disposed) return;
      this.emitState();
    };

    this.canvas.on('object:modified', handleMutation);
    this.canvas.on('object:scaling', (evt) => {
      const target = evt.target as TaggedFabricObject | undefined;
      if (target && (target.isQr || target.customRole === 'qr')) {
        const s = Math.max(target.scaleX ?? 1, target.scaleY ?? 1);
        target.set({ scaleX: s, scaleY: s });
      }
    });
    this.canvas.on('object:added', () => {
      if (this.suppressHistory || this.disposed) return;
      this.syncPeopleCountText();
      this.emitState();
    });
    this.canvas.on('object:removed', () => {
      if (this.suppressHistory || this.disposed) return;
      this.syncPeopleCountText();
      this.emitState();
    });
    this.canvas.on('text:changed', () => {
      if (this.disposed) return;
      this.revision += 1;
      this.emitState();
      this.onDirty?.();
    });
    this.canvas.on('text:editing:exited', handleMutation);
    this.canvas.on('selection:created', handleSelection);
    this.canvas.on('selection:updated', handleSelection);
    this.canvas.on('selection:cleared', handleSelection);

    // Double click non-text placeholder or keep native textbox editing
    this.canvas.on('mouse:dblclick', (_evt: TPointerEventInfo) => {
      // Native Textbox editing is handled by Fabric
    });
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (typeof document !== 'undefined' && 'fonts' in document) {
      document.fonts.removeEventListener?.('loadingdone', this.handleFontsLoaded);
    }
    if (this.historyTimer !== null) {
      window.clearTimeout(this.historyTimer);
      this.historyTimer = null;
    }
    void this.canvas.dispose();
  }

  public getObjects(): TaggedFabricObject[] {
    return this.canvas.getObjects() as TaggedFabricObject[];
  }

  public setZoom(nextZoom: number): void {
    if (this.disposed) return;
    this.zoom = clamp(Number(nextZoom.toFixed(3)), 0.12, 2.5);
    this.canvas.setDimensions({
      width: Math.round(this.canvasWidth * this.zoom),
      height: Math.round(this.canvasHeight * this.zoom),
    });
    this.canvas.setZoom(this.zoom);
    this.canvas.renderAll();
    this.emitState();
  }

  public getZoom(): number {
    return this.zoom;
  }

  public fitToContainer(containerWidth: number, containerHeight: number, padding = 48): void {
    if (containerWidth <= 0 || containerHeight <= 0) return;
    const availW = Math.max(120, containerWidth - padding * 2);
    const availH = Math.max(120, containerHeight - padding * 2);
    const ratio = Math.min(availW / this.canvasWidth, availH / this.canvasHeight, 1.0);
    this.setZoom(clamp(ratio, 0.15, 1.5));
  }

  private serialize(): HistorySnapshot {
    return {
      json: JSON.stringify(this.canvas.toObject([...CUSTOM_FABRIC_PROPS])),
      width: this.canvasWidth,
      height: this.canvasHeight,
    };
  }

  public toProjectJson(): Record<string, unknown> {
    return this.canvas.toObject([...CUSTOM_FABRIC_PROPS]) as Record<string, unknown>;
  }

  private pushHistory(): void {
    if (this.disposed || this.suppressHistory) return;
    const snap = this.serialize();
    const prev = this.historyIndex >= 0 ? this.history[this.historyIndex] : null;
    if (prev && prev.json === snap.json && prev.width === snap.width && prev.height === snap.height) {
      return;
    }
    this.history = this.history.slice(0, this.historyIndex + 1);
    this.history.push(snap);
    if (this.history.length > MAX_HISTORY) {
      this.history.shift();
    }
    this.historyIndex = this.history.length - 1;
  }

  private flushPendingHistory(): void {
    if (this.historyTimer !== null) {
      window.clearTimeout(this.historyTimer);
      this.historyTimer = null;
      this.pushHistory();
    }
  }

  private commitChange(options?: { debounceHistory?: boolean }): void {
    this.syncPeopleCountText();
    this.revision += 1;
    this.canvas.requestRenderAll();
    if (options?.debounceHistory) {
      if (this.historyTimer !== null) window.clearTimeout(this.historyTimer);
      this.historyTimer = window.setTimeout(() => {
        this.historyTimer = null;
        this.pushHistory();
        this.emitState();
      }, 320);
    } else {
      if (this.historyTimer !== null) {
        window.clearTimeout(this.historyTimer);
        this.historyTimer = null;
      }
      this.pushHistory();
    }
    this.emitState();
    this.onDirty?.();
  }

  public async undo(): Promise<void> {
    this.flushPendingHistory();
    if (this.historyIndex <= 0 || this.disposed) return;
    this.historyIndex -= 1;
    await this.restoreHistorySnapshot(this.history[this.historyIndex]);
  }

  public async redo(): Promise<void> {
    this.flushPendingHistory();
    if (this.historyIndex >= this.history.length - 1 || this.disposed) return;
    this.historyIndex += 1;
    await this.restoreHistorySnapshot(this.history[this.historyIndex]);
  }

  private async restoreHistorySnapshot(snap: HistorySnapshot): Promise<void> {
    this.suppressHistory = true;
    try {
      this.canvasWidth = snap.width;
      this.canvasHeight = snap.height;
      await this.canvas.loadFromJSON(JSON.parse(snap.json));
      this.reapplySpecialConstraints();
      this.syncPeopleCountText();
      this.setZoom(this.zoom);
      this.canvas.renderAll();
      this.revision += 1;
    } finally {
      this.suppressHistory = false;
      this.emitState();
      this.onDirty?.();
    }
  }

  private reapplySpecialConstraints(): void {
    for (const obj of this.getObjects()) {
      if (!obj.customId) obj.customId = createId('obj');
      if (obj.isQr || obj.customRole === 'qr') {
        obj.setControlsVisibility({ mt: false, mb: false, ml: false, mr: false });
      }
      if (obj.lockMovementX) {
        obj.set({ hasControls: false });
      }
    }
  }

  public async loadTemplate(template: TetTemplate): Promise<void> {
    if (this.disposed) return;
    if (template.fabricJson && template.elements.length === 0) {
      await this.loadProjectJson(template.fabricJson, template.canvasWidth, template.canvasHeight);
      return;
    }
    this.suppressHistory = true;
    try {
      this.canvas.clear();
      this.canvasWidth = template.canvasWidth;
      this.canvasHeight = template.canvasHeight;
      this.canvas.backgroundColor = buildFabricBackground(
        template.background,
        this.canvasWidth,
        this.canvasHeight
      );

      for (const el of template.elements) {
        if (this.disposed) return;
        const obj = await instantiateTemplateElement(el);
        if (obj) {
          this.canvas.add(obj);
        }
      }

      this.reapplySpecialConstraints();
      this.syncPeopleCountText();
      this.setZoom(this.zoom);
      this.canvas.discardActiveObject();
      this.canvas.renderAll();
      if (this.historyTimer !== null) {
        window.clearTimeout(this.historyTimer);
        this.historyTimer = null;
      }
      this.history = [this.serialize()];
      this.historyIndex = 0;
      this.revision += 1;
      this.watchWebFonts();
    } finally {
      this.suppressHistory = false;
      this.emitState();
    }
  }

  public async loadProjectJson(
    fabricJson: Record<string, unknown>,
    width: number,
    height: number
  ): Promise<void> {
    if (this.disposed) return;
    this.suppressHistory = true;
    try {
      this.canvas.clear();
      this.canvasWidth = width;
      this.canvasHeight = height;
      await this.canvas.loadFromJSON(fabricJson);
      this.reapplySpecialConstraints();
      this.syncPeopleCountText();
      this.setZoom(this.zoom);
      this.canvas.discardActiveObject();
      this.canvas.renderAll();
      if (this.historyTimer !== null) {
        window.clearTimeout(this.historyTimer);
        this.historyTimer = null;
      }
      this.history = [this.serialize()];
      this.historyIndex = 0;
      this.revision += 1;
      this.watchWebFonts();
    } finally {
      this.suppressHistory = false;
      this.emitState();
    }
  }

  public clearCanvas(background = '#FFF9F0'): void {
    if (this.disposed) return;
    this.suppressHistory = true;
    this.canvas.clear();
    this.canvas.backgroundColor = background;
    this.suppressHistory = false;
    this.commitChange();
  }

  public setBackground(bg: TemplateBackground): void {
    if (this.disposed) return;
    this.canvas.backgroundColor = buildFabricBackground(bg, this.canvasWidth, this.canvasHeight);
    this.commitChange();
  }

  public resizeCanvas(nextWidth: number, nextHeight: number, mode: ResizeMode = 'fit'): void {
    if (this.disposed) return;
    const newW = Math.round(clamp(nextWidth, 200, 4096));
    const newH = Math.round(clamp(nextHeight, 200, 4096));
    const oldW = this.canvasWidth;
    const oldH = this.canvasHeight;
    if (newW === oldW && newH === oldH) return;

    this.flushPendingHistory();
    this.canvas.discardActiveObject();

    const scale = mode === 'fit' ? Math.min(newW / oldW, newH / oldH) : 1;
    const offsetX = (newW - oldW * scale) / 2;
    const offsetY = (newH - oldH * scale) / 2;

    if (
      this.canvas.backgroundColor instanceof Gradient &&
      this.canvas.backgroundColor.type === 'linear' &&
      this.canvas.backgroundColor.gradientUnits !== 'percentage'
    ) {
      const g = this.canvas.backgroundColor;
      const rx = newW / oldW;
      const ry = newH / oldH;
      const coords = g.coords as { x1: number; y1: number; x2: number; y2: number };
      g.coords = {
        x1: coords.x1 * rx,
        y1: coords.y1 * ry,
        x2: coords.x2 * rx,
        y2: coords.y2 * ry,
      };
    }

    for (const obj of this.canvas.getObjects()) {
      const nextLeft = (obj.left ?? 0) * scale + offsetX;
      const nextTop = (obj.top ?? 0) * scale + offsetY;
      if (scale !== 1) {
        if (obj instanceof Textbox && (obj.scaleX ?? 1) === 1 && (obj.scaleY ?? 1) === 1) {
          obj.set({
            left: nextLeft,
            top: nextTop,
            width: Math.max(40, (obj.width ?? 200) * scale),
            fontSize: Math.max(10, Number(obj.fontSize ?? 32) * scale),
            strokeWidth: (obj.strokeWidth ?? 0) * scale,
          });
          obj.initDimensions();
        } else {
          obj.set({
            left: nextLeft,
            top: nextTop,
            scaleX: (obj.scaleX ?? 1) * scale,
            scaleY: (obj.scaleY ?? 1) * scale,
          });
        }
      } else {
        obj.set({ left: nextLeft, top: nextTop });
      }
      obj.setCoords();
    }

    this.canvasWidth = newW;
    this.canvasHeight = newH;
    this.canvas.setDimensions({
      width: Math.round(newW * this.zoom),
      height: Math.round(newH * this.zoom),
    });
    this.commitChange();
  }

  public addText(options: {
    text: string;
    fontSize?: number;
    fontFamily?: string;
    fontWeight?: string | number;
    fill?: string;
    stroke?: string;
    strokeWidth?: number;
    align?: 'left' | 'center' | 'right';
    name?: string;
    role?: ElementRole;
  }): void {
    const width = Math.min(720, Math.round(this.canvasWidth * 0.72));
    const tb = new Textbox(options.text, {
      left: Math.round((this.canvasWidth - width) / 2),
      top: Math.round(this.canvasHeight * 0.42),
      width,
      originX: 'left',
      originY: 'top',
      fontSize: options.fontSize ?? 52,
      fontFamily: options.fontFamily ?? 'Be Vietnam Pro',
      fontWeight: options.fontWeight ?? 'bold',
      fill: options.fill ?? '#9F1D25',
      textAlign: options.align ?? 'center',
      stroke: options.stroke,
      strokeWidth: options.strokeWidth ?? 0,
      paintFirst: 'stroke',
      lineHeight: 1.25,
    });
    tagObject(tb, {
      customId: createId('txt'),
      customName: options.name ?? options.text.slice(0, 22),
      customRole: options.role ?? 'generic',
    });
    this.canvas.add(tb);
    this.canvas.setActiveObject(tb);
    this.ensureFontLoaded(String(tb.fontFamily ?? 'Be Vietnam Pro'), tb.fontWeight ?? 'bold', String(tb.fontStyle ?? 'normal'));
    this.commitChange();
  }

  public async addImageFromUrl(
    src: string,
    opts?: {
      name?: string;
      isPerson?: boolean;
      personName?: string;
      maxRatio?: number;
      replaceSlot?: 'avatar-slot' | 'meme-image';
      x?: number;
      y?: number;
    }
  ): Promise<void> {
    if (this.disposed) return;

    // Optional seamless slot replacement (e.g. avatar or meme photo)
    if (opts?.replaceSlot) {
      const slot = this.getObjects().find((o) => o.customRole === opts.replaceSlot);
      if (slot) {
        const w = slot.getScaledWidth();
        const h = slot.getScaledHeight();
        const left = slot.left ?? 0;
        const top = slot.top ?? 0;
        const idx = this.canvas.getObjects().indexOf(slot);
        const clip = opts.replaceSlot === 'avatar-slot' ? 'circle' : 'none';
        const replacement = await createCoverReplacedImage(src, w, h, clip, 24);
        replacement.set({ left, top });
        tagObject(replacement, {
          customId: slot.customId ?? createId('img'),
          customName: opts.name ?? slot.customName ?? 'Hình ảnh',
          customRole: opts.replaceSlot,
          isPlaceholder: false,
        });
        this.suppressHistory = true;
        this.canvas.remove(slot);
        this.canvas.insertAt(idx, replacement);
        this.canvas.setActiveObject(replacement);
        this.suppressHistory = false;
        this.commitChange();
        return;
      }
    }

    const img = await FabricImage.fromURL(src, { crossOrigin: 'anonymous' });
    const maxRatio = opts?.maxRatio ?? (opts?.isPerson ? 0.34 : 0.52);
    const maxW = this.canvasWidth * maxRatio;
    const maxH = this.canvasHeight * maxRatio;
    const scale = Math.min(maxW / (img.width || 500), maxH / (img.height || 500), 1.4);

    // Slight cascade for added people stickers so they don't completely overlap
    const existingPeople = this.getObjects().filter((o) => o.isPerson).length;
    const offsetX = opts?.isPerson ? ((existingPeople % 3) - 1) * 180 : 0;
    const offsetY = opts?.isPerson ? Math.floor(existingPeople / 3) * 120 - 40 : 0;

    const scaledW = (img.width || 400) * scale;
    const scaledH = (img.height || 400) * scale;

    img.set({
      left: opts?.x ?? clamp((this.canvasWidth - scaledW) / 2 + offsetX, 40, this.canvasWidth - scaledW - 40),
      top: opts?.y ?? clamp((this.canvasHeight - scaledH) / 2 + offsetY, 40, this.canvasHeight - scaledH - 40),
      originX: 'left',
      originY: 'top',
      scaleX: scale,
      scaleY: scale,
    });

    const pName = opts?.personName ?? opts?.name ?? `Thành viên ${existingPeople + 1}`;
    tagObject(img, {
      customId: createId(opts?.isPerson ? 'person' : 'img'),
      customName: opts?.isPerson ? pName : opts?.name ?? 'Hình ảnh',
      customRole: opts?.isPerson ? 'person' : 'generic',
      isPerson: Boolean(opts?.isPerson),
      personName: opts?.isPerson ? pName : undefined,
    });

    this.canvas.add(img);
    this.canvas.setActiveObject(img);
    this.commitChange();
  }

  public async addVectorAsset(assetId: string): Promise<void> {
    if (this.disposed) return;
    const obj = await createVectorAssetFabricObject(
      assetId,
      this.canvasWidth / 2,
      this.canvasHeight / 2
    );
    if (!obj) return;
    this.canvas.add(obj);
    this.canvas.setActiveObject(obj);
    this.commitChange();
  }

  public async upsertQrCode(meta: QrMeta): Promise<void> {
    if (this.disposed) return;
    const existing = this.getObjects().find((o) => o.isQr || o.customRole === 'qr');
    if (existing) {
      const cardUrl = await renderQrCardDataUrl(meta);
      const size = Math.max(existing.getScaledWidth(), existing.getScaledHeight());
      const left = existing.left ?? (this.canvasWidth - size) / 2;
      const top = existing.top ?? (this.canvasHeight - size) / 2;
      const idx = this.canvas.getObjects().indexOf(existing);
      const img = await FabricImage.fromURL(cardUrl, { crossOrigin: 'anonymous' });
      const scale = size / (img.width || 1024);
      img.set({
        left,
        top,
        originX: 'left',
        originY: 'top',
        scaleX: scale,
        scaleY: scale,
        angle: existing.angle ?? 0,
      });
      img.setControlsVisibility({ mt: false, mb: false, ml: false, mr: false });
      tagObject(img, {
        customId: existing.customId,
        customName: existing.customName ?? 'Mã QR Lì Xì',
        customRole: 'qr',
        isQr: true,
        qrMeta: { ...meta },
      });
      this.suppressHistory = true;
      this.canvas.remove(existing);
      this.canvas.insertAt(idx, img);
      this.canvas.setActiveObject(img);
      this.suppressHistory = false;
      this.commitChange();
      return;
    }

    const size = Math.round(Math.min(this.canvasWidth, this.canvasHeight) * 0.48);
    const qrObj = await createQrFabricObject(meta, {
      x: Math.round((this.canvasWidth - size) / 2),
      y: Math.round((this.canvasHeight - size) / 2),
      size,
    });
    this.canvas.add(qrObj);
    this.canvas.setActiveObject(qrObj);
    this.commitChange();
  }

  public getQrMeta(): QrMeta | null {
    const existing = this.getObjects().find((o) => o.isQr || o.customRole === 'qr');
    return existing?.qrMeta ? { ...existing.qrMeta } : null;
  }

  public getRoleText(role: ElementRole): string {
    const obj = this.getObjects().find((o) => o.customRole === role && o instanceof Textbox) as Textbox | undefined;
    return obj?.text ?? '';
  }

  public setRoleText(role: ElementRole, value: string): void {
    const obj = this.getObjects().find((o) => o.customRole === role && o instanceof Textbox) as Textbox | undefined;
    if (!obj) return;
    obj.set({ text: value });
    this.commitChange({ debounceHistory: true });
  }

  public hasRole(role: ElementRole): boolean {
    return this.getObjects().some((o) => o.customRole === role);
  }

  /**
   * Places a transparent cutout sticker at the avatar slot position (removing the
   * sample/placeholder photo underneath) without clipping off the sticker border.
   */
  public async placeCutoutInAvatarSlot(src: string, name: string): Promise<void> {
    if (this.disposed) return;
    const slot = this.getObjects().find((o) => o.customRole === 'avatar-slot');
    if (!slot) {
      await this.addImageFromUrl(src, { name, maxRatio: 0.62 });
      return;
    }
    const slotW = slot.getScaledWidth();
    const slotH = slot.getScaledHeight();
    const slotCenterX = (slot.left ?? 0) + slotW / 2;
    const slotBottomY = (slot.top ?? 0) + slotH;
    const idx = this.canvas.getObjects().indexOf(slot);

    const img = await FabricImage.fromURL(src, { crossOrigin: 'anonymous' });
    const scale = Math.min((slotW * 0.96) / (img.width || 500), (slotH * 1.04) / (img.height || 500));
    const dw = (img.width || 500) * scale;
    const dh = (img.height || 500) * scale;
    img.set({
      left: slotCenterX - dw / 2,
      top: Math.max(20, slotBottomY - dh),
      originX: 'left',
      originY: 'top',
      scaleX: scale,
      scaleY: scale,
    });
    tagObject(img, {
      customId: slot.customId ?? createId('avatar'),
      customName: name || 'Chân dung tách nền',
      customRole: 'avatar-slot',
      isPlaceholder: false,
    });
    this.suppressHistory = true;
    this.canvas.remove(slot);
    this.canvas.insertAt(idx, img);
    this.canvas.setActiveObject(img);
    this.suppressHistory = false;
    this.commitChange();
  }

  public addPersonNameLabel(personId: string): void {
    const person = this.getObjects().find((o) => o.customId === personId);
    if (!person) return;
    const labelText = person.personName || person.customName || 'Thành viên';
    const w = Math.max(180, Math.round(person.getScaledWidth() * 0.95));
    const cx = (person.left ?? 0) + person.getScaledWidth() / 2;
    const top = Math.min(this.canvasHeight - 60, Math.round((person.top ?? 0) + person.getScaledHeight() + 8));
    const tb = new Textbox(labelText, {
      left: Math.round(cx - w / 2),
      top,
      width: w,
      originX: 'left',
      originY: 'top',
      fontSize: 30,
      fontFamily: 'Be Vietnam Pro',
      fontWeight: 'bold',
      fill: '#9F1D25',
      backgroundColor: '#FFF9F0',
      textAlign: 'center',
      padding: 6,
    });
    tagObject(tb, {
      customId: createId('tag'),
      customName: `Tên: ${labelText}`,
      customRole: 'generic',
    });
    this.canvas.add(tb);
    this.canvas.setActiveObject(tb);
    this.commitChange();
  }

  public syncPeopleCountText(): void {
    const peopleCount = this.getObjects().filter((o) => o.isPerson).length;
    for (const obj of this.getObjects()) {
      if (obj.customRole === 'people-count' && obj instanceof Textbox) {
        const tagged = obj as unknown as TaggedFabricObject;
        const prefix = tagged.countPrefix ?? '';
        const suffix = tagged.countSuffix ?? ' người';
        const next = `${prefix}${peopleCount}${suffix}`;
        if (obj.text !== next) {
          obj.set({ text: next });
        }
      }
    }
  }

  public renamePerson(id: string, name: string): void {
    const obj = this.getObjects().find((o) => o.customId === id);
    if (!obj) return;
    obj.personName = name;
    obj.customName = name;
    this.commitChange({ debounceHistory: true });
  }

  public removeObjectById(id: string): void {
    const obj = this.getObjects().find((o) => o.customId === id);
    if (!obj) return;
    this.canvas.remove(obj);
    this.canvas.discardActiveObject();
    this.commitChange();
  }

  public selectObjectById(id: string): void {
    const obj = this.getObjects().find((o) => o.customId === id);
    if (!obj) return;
    if (obj.selectable) {
      this.canvas.setActiveObject(obj);
      this.canvas.renderAll();
    }
    this.emitState();
  }

  public toggleLayerVisibility(id: string): void {
    const obj = this.getObjects().find((o) => o.customId === id);
    if (!obj) return;
    obj.set({ visible: !obj.visible });
    if (!obj.visible && this.canvas.getActiveObject() === obj) {
      this.canvas.discardActiveObject();
    }
    this.commitChange();
  }

  public toggleLayerLock(id: string): void {
    const obj = this.getObjects().find((o) => o.customId === id);
    if (!obj) return;
    const nextLocked = !obj.lockMovementX;
    obj.set({
      lockMovementX: nextLocked,
      lockMovementY: nextLocked,
      lockScalingX: nextLocked,
      lockScalingY: nextLocked,
      lockRotation: nextLocked,
      hasControls: !nextLocked,
    });
    this.commitChange();
  }

  public setAllLayersLocked(locked: boolean): void {
    const objects = this.getObjects();
    if (objects.length === 0) return;
    let changed = false;
    for (const obj of objects) {
      if (Boolean(obj.lockMovementX) === locked) continue;
      obj.set({
        lockMovementX: locked,
        lockMovementY: locked,
        lockScalingX: locked,
        lockScalingY: locked,
        lockRotation: locked,
        hasControls: !locked,
      });
      changed = true;
    }
    if (changed) {
      this.commitChange();
    }
  }

  public updateSelected(patch: {
    x?: number;
    y?: number;
    width?: number;
    height?: number;
    rotation?: number;
    opacity?: number;
    text?: string;
    fontFamily?: string;
    fontSize?: number;
    fontWeight?: string | number;
    fontStyle?: 'normal' | 'italic';
    fill?: string;
    textAlign?: 'left' | 'center' | 'right';
    lineHeight?: number;
    stroke?: string;
    strokeWidth?: number;
    personName?: string;
  }): void {
    const active = this.canvas.getActiveObject() as TaggedFabricObject | undefined;
    if (!active) return;

    if (patch.x !== undefined) active.set({ left: patch.x });
    if (patch.y !== undefined) active.set({ top: patch.y });
    if (patch.rotation !== undefined) active.set({ angle: patch.rotation });
    if (patch.opacity !== undefined) active.set({ opacity: clamp(patch.opacity, 0, 1) });

    const taggedActive = active as TaggedFabricObject;

    if (patch.width !== undefined && patch.width > 4) {
      if (active instanceof Textbox) {
        active.set({ width: patch.width, scaleX: 1 });
      } else if (active.width) {
        const nextScaleX = patch.width / active.width;
        if (taggedActive.isQr) {
          active.set({ scaleX: nextScaleX, scaleY: nextScaleX });
        } else {
          active.set({ scaleX: nextScaleX });
        }
      }
    }

    if (patch.height !== undefined && patch.height > 4) {
      if (!(active instanceof Textbox) && active.height) {
        const nextScaleY = patch.height / active.height;
        if (taggedActive.isQr) {
          active.set({ scaleX: nextScaleY, scaleY: nextScaleY });
        } else {
          active.set({ scaleY: nextScaleY });
        }
      }
    }

    if (active instanceof Textbox) {
      if (patch.text !== undefined) active.set({ text: patch.text });
      if (patch.fontFamily !== undefined) {
        active.set({ fontFamily: patch.fontFamily });
      }
      if (patch.fontSize !== undefined) active.set({ fontSize: clamp(patch.fontSize, 10, 320) });
      if (patch.fontWeight !== undefined) active.set({ fontWeight: patch.fontWeight });
      if (patch.fontStyle !== undefined) active.set({ fontStyle: patch.fontStyle });
      if (
        patch.fontFamily !== undefined ||
        patch.fontWeight !== undefined ||
        patch.fontStyle !== undefined
      ) {
        this.ensureFontLoaded(
          String(active.fontFamily ?? 'Be Vietnam Pro'),
          active.fontWeight ?? 'normal',
          String(active.fontStyle ?? 'normal')
        );
      }
      if (patch.fill !== undefined) active.set({ fill: patch.fill });
      if (patch.textAlign !== undefined) active.set({ textAlign: patch.textAlign });
      if (patch.lineHeight !== undefined) active.set({ lineHeight: patch.lineHeight });
      if (patch.stroke !== undefined) active.set({ stroke: patch.stroke });
      if (patch.strokeWidth !== undefined) active.set({ strokeWidth: patch.strokeWidth });
    } else if (patch.fill !== undefined && !(active instanceof FabricImage)) {
      active.set({ fill: patch.fill });
    }

    if (patch.personName !== undefined && taggedActive.isPerson) {
      taggedActive.personName = patch.personName;
      taggedActive.customName = patch.personName;
    }

    active.setCoords();
    const isContinuous =
      patch.text !== undefined ||
      patch.rotation !== undefined ||
      patch.opacity !== undefined ||
      patch.personName !== undefined ||
      patch.strokeWidth !== undefined ||
      patch.x !== undefined ||
      patch.y !== undefined;
    this.commitChange({ debounceHistory: isContinuous });
  }

  public async updateSelectedQrFrame(patch: Partial<QrMeta>): Promise<void> {
    const active = this.canvas.getActiveObject() as TaggedFabricObject | undefined;
    if (!active || !active.isQr || !active.qrMeta) return;
    await this.upsertQrCode({ ...active.qrMeta, ...patch });
  }

  public reorderSelected(action: 'front' | 'forward' | 'backward' | 'back'): void {
    const active = this.canvas.getActiveObject();
    if (!active) return;
    if (action === 'front') this.canvas.bringObjectToFront(active);
    if (action === 'forward') this.canvas.bringObjectForward(active);
    if (action === 'backward') this.canvas.sendObjectBackwards(active);
    if (action === 'back') this.canvas.sendObjectToBack(active);
    this.commitChange();
  }

  public async duplicateSelected(): Promise<void> {
    const active = this.canvas.getActiveObject() as TaggedFabricObject | undefined;
    if (!active) return;
    const cloned = (await active.clone([...CUSTOM_FABRIC_PROPS])) as TaggedFabricObject;
    cloned.set({
      left: (active.left ?? 0) + 32,
      top: (active.top ?? 0) + 32,
    });
    cloned.customId = createId('obj');
    if (cloned.isPerson) {
      cloned.personName = `${cloned.personName ?? 'Thành viên'} (bản sao)`;
      cloned.customName = cloned.personName;
    } else {
      cloned.customName = `${cloned.customName ?? 'Đối tượng'} (bản sao)`;
    }
    this.canvas.add(cloned);
    this.canvas.setActiveObject(cloned);
    this.commitChange();
  }

  public deleteSelected(): void {
    const actives = this.canvas.getActiveObjects();
    if (actives.length === 0) return;
    for (const obj of actives) {
      this.canvas.remove(obj);
    }
    this.canvas.discardActiveObject();
    this.commitChange();
  }

  public exportDataUrl(options: ExportOptions): string {
    return exportCanvasToDataUrl(this.canvas, this.canvasWidth, this.canvasHeight, options);
  }

  public exportThumbnail(): string {
    const mult = Math.min(0.28, 320 / Math.max(this.canvasWidth, this.canvasHeight));
    const prevZoom = this.canvas.getZoom();
    const prevVpt = this.canvas.viewportTransform ? ([...this.canvas.viewportTransform] as [number, number, number, number, number, number]) : null;
    const prevW = this.canvas.getWidth();
    const prevH = this.canvas.getHeight();
    const prevActive = this.canvas.getActiveObject();
    try {
      this.canvas.discardActiveObject();
      this.canvas.setViewportTransform([1, 0, 0, 1, 0, 0]);
      this.canvas.setDimensions({ width: this.canvasWidth, height: this.canvasHeight });
      this.canvas.renderAll();
      return this.canvas.toDataURL({ format: 'jpeg', quality: 0.72, multiplier: mult });
    } finally {
      this.canvas.setDimensions({ width: prevW, height: prevH });
      if (prevVpt) this.canvas.setViewportTransform(prevVpt);
      else this.canvas.setZoom(prevZoom);
      if (prevActive) this.canvas.setActiveObject(prevActive);
      this.canvas.renderAll();
    }
  }

  public getSnapshot(): EditorSnapshotState {
    const objects = this.getObjects();
    const active = this.canvas.getActiveObject() as TaggedFabricObject | undefined;
    let selected: SelectedObjectProps | null = null;

    if (active && !(active instanceof ActiveSelection)) {
      const isText = active instanceof Textbox;
      const isImage = active instanceof FabricImage;
      selected = {
        id: active.customId ?? '',
        name: active.customName ?? active.type,
        type: active.type,
        role: (active.customRole as ElementRole) ?? 'generic',
        x: Math.round(active.left ?? 0),
        y: Math.round(active.top ?? 0),
        width: Math.round(active.getScaledWidth()),
        height: Math.round(active.getScaledHeight()),
        rotation: Math.round(active.angle ?? 0),
        opacity: Number((active.opacity ?? 1).toFixed(2)),
        locked: Boolean(active.lockMovementX),
        visible: active.visible !== false,
        isText,
        text: isText ? active.text : undefined,
        fontFamily: isText ? String(active.fontFamily ?? 'Be Vietnam Pro') : undefined,
        fontSize: isText ? Math.round(Number(active.fontSize ?? 32)) : undefined,
        fontWeight: isText ? active.fontWeight : undefined,
        fontStyle: isText ? active.fontStyle : undefined,
        fill: isText ? (typeof active.fill === 'string' ? active.fill : '#252525') : undefined,
        textAlign: isText ? (active.textAlign as 'left' | 'center' | 'right') : undefined,
        lineHeight: isText ? Number(active.lineHeight ?? 1.25) : undefined,
        stroke: isText ? (typeof active.stroke === 'string' ? active.stroke : '#000000') : undefined,
        strokeWidth: isText ? Number(active.strokeWidth ?? 0) : undefined,
        isShape: !isText && !isImage,
        shapeFill: !isText && !isImage && typeof active.fill === 'string' ? active.fill : undefined,
        isPerson: Boolean(active.isPerson),
        personName: active.personName,
        isQr: Boolean(active.isQr),
        qrValue: active.qrMeta?.value,
        qrBorderColor: active.qrMeta?.borderColor,
        qrBorderWidth: active.qrMeta?.borderWidth,
        qrShowWhiteBg: active.qrMeta?.showWhiteBg,
      };
    }

    const layers: LayerItem[] = objects
      .map((obj, index) => ({
        id: obj.customId ?? String(index),
        name: obj.customName ?? (obj instanceof Textbox ? obj.text.slice(0, 20) : obj.type),
        type: obj.type,
        role: (obj.customRole as ElementRole) ?? 'generic',
        visible: obj.visible !== false,
        locked: Boolean(obj.lockMovementX),
        index,
        personName: obj.personName,
      }))
      .reverse();

    const people: PersonEntry[] = objects
      .filter((o) => o.isPerson)
      .map((o) => ({
        id: o.customId ?? createId('p'),
        name: o.personName ?? o.customName ?? 'Thành viên',
        previewSrc: o instanceof FabricImage ? o.getSrc() : undefined,
      }));

    return {
      canvasWidth: this.canvasWidth,
      canvasHeight: this.canvasHeight,
      zoom: this.zoom,
      canUndo: this.historyIndex > 0,
      canRedo: this.historyIndex < this.history.length - 1,
      selected,
      layers,
      people,
      hasQr: objects.some((o) => o.isQr || o.customRole === 'qr'),
      revision: this.revision,
    };
  }

  public emitState(): void {
    if (this.disposed) return;
    this.onStateChange(this.getSnapshot());
  }
}
