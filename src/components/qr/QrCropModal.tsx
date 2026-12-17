import { AlertCircle, CheckCircle2, Crop, Maximize2, ScanSearch } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useI18n } from '../../app/providers/I18nProvider';
import {
  cropImageRectDataUrl,
  loadImageElement,
  type PixelCropRect,
} from '../../core/image-processing/imageUtils';
import {
  detectQrRegionFromImage,
  validateQrInImageRect,
} from '../../core/qr-generator/qrService';
import { Button } from '../ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';

interface QrCropModalProps {
  open: boolean;
  imageSrc: string | null;
  initialRect?: PixelCropRect | null;
  onOpenChange: (open: boolean) => void;
  onConfirmCrop: (result: {
    dataUrl: string;
    rect: PixelCropRect;
    validation: { state: 'idle' | 'ok' | 'fail'; data?: string };
  }) => void;
  onUseOriginal: (imageSrc: string) => void;
}

type HandleKind = 'move' | 'draw' | 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'e' | 'w';

interface StageTransform {
  offsetX: number;
  offsetY: number;
  scale: number;
  drawW: number;
  drawH: number;
}

interface DragState {
  handle: HandleKind;
  startImgX: number;
  startImgY: number;
  startRect: PixelCropRect;
  moved: boolean;
}

const STAGE_PADDING = 20;
const CORNER_HIT_RADIUS = 18;
const EDGE_HIT_HALF = 11;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function getMinCropSize(natW: number, natH: number): number {
  return Math.min(64, Math.max(16, Math.min(natW, natH)));
}

function getDefaultRect(natW: number, natH: number): PixelCropRect {
  const aspect = Math.max(natW, natH) / Math.max(1, Math.min(natW, natH));
  // If already close to square (e.g., an exported QR image), select the whole square area.
  if (aspect <= 1.15) {
    const side = Math.min(natW, natH);
    return {
      x: Math.round((natW - side) / 2),
      y: Math.round((natH - side) / 2),
      width: Math.round(side),
      height: Math.round(side),
    };
  }
  // For tall/wide screenshots, start with a generous centered square.
  const side = Math.round(Math.min(natW, natH) * 0.72);
  return {
    x: Math.round((natW - side) / 2),
    y: Math.round((natH - side) / 2),
    width: side,
    height: side,
  };
}

function clampRectToImage(rect: PixelCropRect, natW: number, natH: number): PixelCropRect {
  const minS = getMinCropSize(natW, natH);
  const width = clamp(Math.round(rect.width), minS, natW);
  const height = clamp(Math.round(rect.height), minS, natH);
  const x = clamp(Math.round(rect.x), 0, natW - width);
  const y = clamp(Math.round(rect.y), 0, natH - height);
  return { x, y, width, height };
}

function convertToSquare(rect: PixelCropRect, natW: number, natH: number): PixelCropRect {
  const minS = getMinCropSize(natW, natH);
  const maxS = Math.min(natW, natH);
  const side = clamp(Math.round(Math.max(rect.width, rect.height)), minS, maxS);
  const cx = rect.x + rect.width / 2;
  const cy = rect.y + rect.height / 2;
  return {
    x: clamp(Math.round(cx - side / 2), 0, natW - side),
    y: clamp(Math.round(cy - side / 2), 0, natH - side),
    width: side,
    height: side,
  };
}

function cursorForHandle(handle: HandleKind | null): string {
  switch (handle) {
    case 'move':
      return 'cursor-move';
    case 'nw':
    case 'se':
      return 'cursor-nwse-resize';
    case 'ne':
    case 'sw':
      return 'cursor-nesw-resize';
    case 'n':
    case 's':
      return 'cursor-ns-resize';
    case 'e':
    case 'w':
      return 'cursor-ew-resize';
    case 'draw':
    default:
      return 'cursor-crosshair';
  }
}

export function QrCropModal({
  open,
  imageSrc,
  initialRect,
  onOpenChange,
  onConfirmCrop,
  onUseOriginal,
}: QrCropModalProps) {
  const { t } = useI18n();
  const c = t.editor.qrPanel.crop;

  const [stageEl, setStageEl] = useState<HTMLDivElement | null>(null);
  const stageCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const transformRef = useRef<StageTransform>({
    offsetX: 0,
    offsetY: 0,
    scale: 1,
    drawW: 0,
    drawH: 0,
  });
  const dragRef = useRef<DragState | null>(null);
  const isDraggingRef = useRef(false);

  const [stageSize, setStageSize] = useState({ width: 0, height: 0 });
  const [imgDims, setImgDims] = useState({ width: 0, height: 0 });
  const [rect, setRect] = useState<PixelCropRect | null>(null);
  const [lockSquare, setLockSquare] = useState(true);
  const [cursorClass, setCursorClass] = useState('cursor-crosshair');
  const [detectHint, setDetectHint] = useState<'found' | 'not-found' | null>(null);
  const [scanState, setScanState] = useState<{
    status: 'checking' | 'ok' | 'fail';
    data?: string;
  }>({ status: 'checking' });
  const [applying, setApplying] = useState(false);

  // Observe stage container dimensions once mounted inside the Radix Dialog portal.
  useEffect(() => {
    if (!open || !stageEl) return;

    const update = () => {
      const box = stageEl.getBoundingClientRect();
      if (box.width > 0 && box.height > 0) {
        setStageSize({ width: Math.floor(box.width), height: Math.floor(box.height) });
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(stageEl);
    return () => ro.disconnect();
  }, [open, stageEl]);

  // Load image and initialize crop frame (restore initialRect or auto-detect QR).
  useEffect(() => {
    if (!open || !imageSrc) return;
    let cancelled = false;
    setDetectHint(null);
    setScanState({ status: 'checking' });
    setRect(null);
    setImgDims({ width: 0, height: 0 });
    imgRef.current = null;

    loadImageElement(imageSrc)
      .then((img) => {
        if (cancelled) return;
        imgRef.current = img;
        const natW = img.naturalWidth;
        const natH = img.naturalHeight;
        setImgDims({ width: natW, height: natH });

        if (initialRect && initialRect.width >= 16 && initialRect.height >= 16) {
          const restored = clampRectToImage(initialRect, natW, natH);
          const isNearlySquare = Math.abs(restored.width - restored.height) <= 2;
          setLockSquare(isNearlySquare);
          setRect(restored);
          return;
        }

        setLockSquare(true);
        // Set default quickly, then try auto-detecting QR region on the next frame so the dialog opens smoothly.
        const fallback = getDefaultRect(natW, natH);
        setRect(fallback);

        window.setTimeout(() => {
          if (cancelled || imgRef.current !== img) return;
          const detected = detectQrRegionFromImage(img);
          if (detected.found && detected.rect) {
            setRect(detected.rect);
            setScanState({ status: 'ok', data: detected.data });
            setDetectHint('found');
          }
        }, 40);
      })
      .catch(() => {
        if (!cancelled) onOpenChange(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, imageSrc, initialRect, onOpenChange]);

  // Draw the interactive crop stage (HiDPI canvas, zero inline styles).
  const drawStage = useCallback(() => {
    const canvas = stageCanvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img || !rect || stageSize.width <= 0 || stageSize.height <= 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = stageSize.width;
    const ch = stageSize.height;
    if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
      canvas.width = Math.round(cw * dpr);
      canvas.height = Math.round(ch * dpr);
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Subtle dark charcoal studio backdrop
    ctx.fillStyle = '#1E1B18';
    ctx.fillRect(0, 0, cw, ch);

    const availW = Math.max(40, cw - STAGE_PADDING * 2);
    const availH = Math.max(40, ch - STAGE_PADDING * 2);
    const scale = Math.min(availW / img.naturalWidth, availH / img.naturalHeight);
    const drawW = img.naturalWidth * scale;
    const drawH = img.naturalHeight * scale;
    const offsetX = (cw - drawW) / 2;
    const offsetY = (ch - drawH) / 2;
    transformRef.current = { offsetX, offsetY, scale, drawW, drawH };

    // Draw full screenshot
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, offsetX, offsetY, drawW, drawH);

    // Compute crop box in CSS pixels
    const bx = offsetX + rect.x * scale;
    const by = offsetY + rect.y * scale;
    const bw = rect.width * scale;
    const bh = rect.height * scale;

    // 4 scrim rectangles outside the selected crop region
    ctx.fillStyle = 'rgba(18, 15, 13, 0.62)';
    ctx.fillRect(offsetX, offsetY, drawW, Math.max(0, by - offsetY));
    ctx.fillRect(offsetX, by + bh, drawW, Math.max(0, offsetY + drawH - (by + bh)));
    ctx.fillRect(offsetX, by, Math.max(0, bx - offsetX), bh);
    ctx.fillRect(bx + bw, by, Math.max(0, offsetX + drawW - (bx + bw)), bh);

    // Subtle hairline grid while actively dragging
    if (isDraggingRef.current && bw > 36 && bh > 36) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.lineWidth = 1;
      for (let i = 1; i <= 2; i++) {
        const gx = Math.round(bx + (bw * i) / 3) + 0.5;
        const gy = Math.round(by + (bh * i) / 3) + 0.5;
        ctx.beginPath();
        ctx.moveTo(gx, by);
        ctx.lineTo(gx, by + bh);
        ctx.moveTo(bx, gy);
        ctx.lineTo(bx + bw, gy);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Crisp outer frame
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bx + 0.75, by + 0.75, Math.max(1, bw - 1.5), Math.max(1, bh - 1.5));

    // Warm gold viewfinder corner brackets
    const arm = Math.max(10, Math.min(20, Math.min(bw, bh) * 0.28));
    ctx.strokeStyle = '#E7B84B';
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'square';
    ctx.beginPath();
    // Top-left
    ctx.moveTo(bx, by + arm);
    ctx.lineTo(bx, by);
    ctx.lineTo(bx + arm, by);
    // Top-right
    ctx.moveTo(bx + bw - arm, by);
    ctx.lineTo(bx + bw, by);
    ctx.lineTo(bx + bw, by + arm);
    // Bottom-left
    ctx.moveTo(bx, by + bh - arm);
    ctx.lineTo(bx, by + bh);
    ctx.lineTo(bx + arm, by + bh);
    // Bottom-right
    ctx.moveTo(bx + bw - arm, by + bh);
    ctx.lineTo(bx + bw, by + bh);
    ctx.lineTo(bx + bw, by + bh - arm);
    ctx.stroke();

    // Subtle midpoint ticks on the 4 edges
    if (bw > 48 && bh > 48) {
      ctx.fillStyle = '#FFFFFF';
      const tickLen = 14;
      const tickThick = 2.5;
      ctx.fillRect(bx + bw / 2 - tickLen / 2, by - tickThick / 2, tickLen, tickThick);
      ctx.fillRect(bx + bw / 2 - tickLen / 2, by + bh - tickThick / 2, tickLen, tickThick);
      ctx.fillRect(bx - tickThick / 2, by + bh / 2 - tickLen / 2, tickThick, tickLen);
      ctx.fillRect(bx + bw - tickThick / 2, by + bh / 2 - tickLen / 2, tickThick, tickLen);
    }
  }, [rect, stageSize]);

  useEffect(() => {
    drawStage();
  }, [drawStage]);

  // Draw the live cropped square preview.
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img || !rect) return;

    const size = 240;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(size * dpr) || canvas.height !== Math.round(size * dpr)) {
      canvas.width = Math.round(size * dpr);
      canvas.height = Math.round(size * dpr);
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, size, size);

    const pad = 12;
    const avail = size - pad * 2;
    const scale = Math.min(avail / rect.width, avail / rect.height);
    const dw = rect.width * scale;
    const dh = rect.height * scale;
    const dx = (size - dw) / 2;
    const dy = (size - dh) / 2;

    ctx.imageSmoothingEnabled = scale < 1;
    if (scale < 1) ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, rect.x, rect.y, rect.width, rect.height, dx, dy, dw, dh);
  }, [rect, imgDims]);

  // Debounced live QR readability check for the current crop region.
  useEffect(() => {
    const img = imgRef.current;
    if (!open || !img || !rect) return;
    setScanState((prev) => (prev.status === 'checking' ? prev : { status: 'checking' }));
    const timer = window.setTimeout(() => {
      if (!imgRef.current || imgRef.current !== img) return;
      const check = validateQrInImageRect(img, rect);
      setScanState(check.valid ? { status: 'ok', data: check.data } : { status: 'fail' });
    }, 220);
    return () => window.clearTimeout(timer);
  }, [open, rect]);

  const hitTestHandle = useCallback(
    (clientX: number, clientY: number): HandleKind => {
      const canvas = stageCanvasRef.current;
      if (!canvas || !rect) return 'draw';
      const bounds = canvas.getBoundingClientRect();
      const px = clientX - bounds.left;
      const py = clientY - bounds.top;
      const { offsetX, offsetY, scale } = transformRef.current;
      const bx = offsetX + rect.x * scale;
      const by = offsetY + rect.y * scale;
      const br = bx + rect.width * scale;
      const bb = by + rect.height * scale;

      const nearL = Math.abs(px - bx) <= CORNER_HIT_RADIUS;
      const nearR = Math.abs(px - br) <= CORNER_HIT_RADIUS;
      const nearT = Math.abs(py - by) <= CORNER_HIT_RADIUS;
      const nearB = Math.abs(py - bb) <= CORNER_HIT_RADIUS;

      if (nearL && nearT) return 'nw';
      if (nearR && nearT) return 'ne';
      if (nearL && nearB) return 'sw';
      if (nearR && nearB) return 'se';

      if (px > bx && px < br) {
        if (Math.abs(py - by) <= EDGE_HIT_HALF) return 'n';
        if (Math.abs(py - bb) <= EDGE_HIT_HALF) return 's';
      }
      if (py > by && py < bb) {
        if (Math.abs(px - bx) <= EDGE_HIT_HALF) return 'w';
        if (Math.abs(px - br) <= EDGE_HIT_HALF) return 'e';
      }
      if (px > bx && px < br && py > by && py < bb) return 'move';
      return 'draw';
    },
    [rect]
  );

  const clientToImage = useCallback((clientX: number, clientY: number) => {
    const canvas = stageCanvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img) return { x: 0, y: 0 };
    const bounds = canvas.getBoundingClientRect();
    const { offsetX, offsetY, scale } = transformRef.current;
    const rawX = (clientX - bounds.left - offsetX) / scale;
    const rawY = (clientY - bounds.top - offsetY) / scale;
    return {
      x: clamp(rawX, 0, img.naturalWidth),
      y: clamp(rawY, 0, img.naturalHeight),
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!rect || !imgRef.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const handle = hitTestHandle(e.clientX, e.clientY);
    const pt = clientToImage(e.clientX, e.clientY);
    dragRef.current = {
      handle,
      startImgX: pt.x,
      startImgY: pt.y,
      startRect: rect,
      moved: false,
    };
    isDraggingRef.current = true;
    setDetectHint(null);
    setCursorClass(cursorForHandle(handle));
    drawStage();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const img = imgRef.current;
    if (!img || !rect) return;
    const drag = dragRef.current;
    if (!drag) {
      setCursorClass(cursorForHandle(hitTestHandle(e.clientX, e.clientY)));
      return;
    }

    const pt = clientToImage(e.clientX, e.clientY);
    const dx = pt.x - drag.startImgX;
    const dy = pt.y - drag.startImgY;
    if (!drag.moved && Math.hypot(dx, dy) < 3) return;
    drag.moved = true;

    const natW = img.naturalWidth;
    const natH = img.naturalHeight;
    const minS = getMinCropSize(natW, natH);
    const sr = drag.startRect;
    const sRight = sr.x + sr.width;
    const sBottom = sr.y + sr.height;

    if (drag.handle === 'move') {
      setRect({
        x: Math.round(clamp(sr.x + dx, 0, natW - sr.width)),
        y: Math.round(clamp(sr.y + dy, 0, natH - sr.height)),
        width: sr.width,
        height: sr.height,
      });
      return;
    }

    if (drag.handle === 'draw') {
      const signX = dx >= 0 ? 1 : -1;
      const signY = dy >= 0 ? 1 : -1;
      if (lockSquare) {
        const maxAvailX = signX > 0 ? natW - drag.startImgX : drag.startImgX;
        const maxAvailY = signY > 0 ? natH - drag.startImgY : drag.startImgY;
        const maxSide = Math.min(maxAvailX, maxAvailY);
        const side = Math.round(clamp(Math.max(Math.abs(dx), Math.abs(dy)), Math.min(minS, maxSide), maxSide));
        if (side >= minS) {
          setRect({
            x: Math.round(signX > 0 ? drag.startImgX : drag.startImgX - side),
            y: Math.round(signY > 0 ? drag.startImgY : drag.startImgY - side),
            width: side,
            height: side,
          });
        }
      } else {
        const x1 = Math.min(drag.startImgX, pt.x);
        const y1 = Math.min(drag.startImgY, pt.y);
        const w = Math.abs(dx);
        const h = Math.abs(dy);
        if (w >= minS || h >= minS) {
          const fw = Math.round(clamp(w, minS, natW - x1));
          const fh = Math.round(clamp(h, minS, natH - y1));
          setRect(clampRectToImage({ x: x1, y: y1, width: fw, height: fh }, natW, natH));
        }
      }
      return;
    }

    if (lockSquare) {
      let side = sr.width;
      let nx = sr.x;
      let ny = sr.y;
      const cx = sr.x + sr.width / 2;
      const cy = sr.y + sr.height / 2;

      switch (drag.handle) {
        case 'nw': {
          const maxS = Math.min(sRight, sBottom);
          side = clamp(Math.max(sRight - pt.x, sBottom - pt.y), minS, maxS);
          nx = sRight - side;
          ny = sBottom - side;
          break;
        }
        case 'ne': {
          const maxS = Math.min(natW - sr.x, sBottom);
          side = clamp(Math.max(pt.x - sr.x, sBottom - pt.y), minS, maxS);
          nx = sr.x;
          ny = sBottom - side;
          break;
        }
        case 'sw': {
          const maxS = Math.min(sRight, natH - sr.y);
          side = clamp(Math.max(sRight - pt.x, pt.y - sr.y), minS, maxS);
          nx = sRight - side;
          ny = sr.y;
          break;
        }
        case 'se': {
          const maxS = Math.min(natW - sr.x, natH - sr.y);
          side = clamp(Math.max(pt.x - sr.x, pt.y - sr.y), minS, maxS);
          nx = sr.x;
          ny = sr.y;
          break;
        }
        case 'n': {
          const maxS = Math.min(sBottom, natW);
          side = clamp(sBottom - pt.y, minS, maxS);
          nx = clamp(cx - side / 2, 0, natW - side);
          ny = sBottom - side;
          break;
        }
        case 's': {
          const maxS = Math.min(natH - sr.y, natW);
          side = clamp(pt.y - sr.y, minS, maxS);
          nx = clamp(cx - side / 2, 0, natW - side);
          ny = sr.y;
          break;
        }
        case 'w': {
          const maxS = Math.min(sRight, natH);
          side = clamp(sRight - pt.x, minS, maxS);
          nx = sRight - side;
          ny = clamp(cy - side / 2, 0, natH - side);
          break;
        }
        case 'e': {
          const maxS = Math.min(natW - sr.x, natH);
          side = clamp(pt.x - sr.x, minS, maxS);
          nx = sr.x;
          ny = clamp(cy - side / 2, 0, natH - side);
          break;
        }
      }
      setRect({
        x: Math.round(nx),
        y: Math.round(ny),
        width: Math.round(side),
        height: Math.round(side),
      });
      return;
    }

    // Free aspect ratio resizing
    let left = sr.x;
    let right = sRight;
    let top = sr.y;
    let bottom = sBottom;

    if (drag.handle.includes('w')) left = clamp(pt.x, 0, sRight - minS);
    if (drag.handle.includes('e')) right = clamp(pt.x, sr.x + minS, natW);
    if (drag.handle.includes('n')) top = clamp(pt.y, 0, sBottom - minS);
    if (drag.handle.includes('s')) bottom = clamp(pt.y, sr.y + minS, natH);

    setRect({
      x: Math.round(left),
      y: Math.round(top),
      width: Math.round(right - left),
      height: Math.round(bottom - top),
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragRef.current = null;
    isDraggingRef.current = false;
    setCursorClass(cursorForHandle(hitTestHandle(e.clientX, e.clientY)));
    drawStage();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLCanvasElement>) => {
    const img = imgRef.current;
    if (!img || !rect) return;
    const step = e.shiftKey ? Math.max(16, Math.round(img.naturalWidth * 0.04)) : 6;
    const natW = img.naturalWidth;
    const natH = img.naturalHeight;
    const minS = getMinCropSize(natW, natH);

    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setRect({ ...rect, x: Math.max(0, rect.x - step) });
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      setRect({ ...rect, x: Math.min(natW - rect.width, rect.x + step) });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setRect({ ...rect, y: Math.max(0, rect.y - step) });
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setRect({ ...rect, y: Math.min(natH - rect.height, rect.y + step) });
    } else if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      const nw = clamp(rect.width + step * 2, minS, natW);
      const nh = lockSquare ? nw : clamp(rect.height + step * 2, minS, natH);
      const maxSq = Math.min(natW, natH);
      const fw = lockSquare ? Math.min(nw, maxSq) : nw;
      const fh = lockSquare ? fw : nh;
      const cx = rect.x + rect.width / 2;
      const cy = rect.y + rect.height / 2;
      setRect({
        x: clamp(Math.round(cx - fw / 2), 0, natW - fw),
        y: clamp(Math.round(cy - fh / 2), 0, natH - fh),
        width: Math.round(fw),
        height: Math.round(fh),
      });
    } else if (e.key === '-' || e.key === '_') {
      e.preventDefault();
      const fw = Math.max(minS, rect.width - step * 2);
      const fh = lockSquare ? fw : Math.max(minS, rect.height - step * 2);
      const cx = rect.x + rect.width / 2;
      const cy = rect.y + rect.height / 2;
      setRect({
        x: clamp(Math.round(cx - fw / 2), 0, natW - fw),
        y: clamp(Math.round(cy - fh / 2), 0, natH - fh),
        width: Math.round(fw),
        height: Math.round(fh),
      });
    }
  };

  const handleToggleRatio = (nextSquare: boolean) => {
    setLockSquare(nextSquare);
    setDetectHint(null);
    if (nextSquare && rect && imgDims.width > 0) {
      setRect(convertToSquare(rect, imgDims.width, imgDims.height));
    }
  };

  const handleAutoDetect = () => {
    const img = imgRef.current;
    if (!img) return;
    const detected = detectQrRegionFromImage(img);
    if (detected.found && detected.rect) {
      setLockSquare(true);
      setRect(detected.rect);
      setScanState({ status: 'ok', data: detected.data });
      setDetectHint('found');
    } else {
      setDetectHint('not-found');
    }
  };

  const handleSelectAll = () => {
    if (imgDims.width <= 0 || imgDims.height <= 0) return;
    setDetectHint(null);
    setLockSquare(Math.abs(imgDims.width - imgDims.height) <= 2);
    setRect({ x: 0, y: 0, width: imgDims.width, height: imgDims.height });
  };

  const handleApply = async () => {
    if (!imageSrc || !rect) return;
    setApplying(true);
    try {
      const cropped = await cropImageRectDataUrl(imageSrc, rect, 1200);
      const finalCheck =
        scanState.status === 'ok'
          ? { state: 'ok' as const, data: scanState.data }
          : imgRef.current
            ? (() => {
                const res = validateQrInImageRect(imgRef.current, rect);
                return res.valid
                  ? { state: 'ok' as const, data: res.data }
                  : { state: 'fail' as const };
              })()
            : { state: 'idle' as const };

      onConfirmCrop({
        dataUrl: cropped.dataUrl,
        rect,
        validation: finalCheck,
      });
      onOpenChange(false);
    } finally {
      setApplying(false);
    }
  };

  const handleUseOriginalClick = () => {
    if (!imageSrc) return;
    onUseOriginal(imageSrc);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>{c.title}</DialogTitle>
          <DialogDescription>{c.subtitle}</DialogDescription>
        </DialogHeader>

        <div className="grid min-h-0 flex-1 grid-cols-1 gap-5 overflow-y-auto p-5 md:grid-cols-[1fr_240px]">
          {/* Interactive crop stage */}
          <div className="flex min-w-0 flex-col gap-2">
            <div
              ref={setStageEl}
              className="relative h-[46vh] min-h-[260px] max-h-[440px] w-full overflow-hidden rounded-xl border border-[#EAE0D2] bg-[#1E1B18]"
            >
              <canvas
                ref={stageCanvasRef}
                tabIndex={0}
                role="region"
                aria-label={c.canvasAria}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                onKeyDown={handleKeyDown}
                className={`block h-full w-full touch-none select-none focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#E7B84B] ${cursorClass}`}
              />
            </div>
            <p className="text-xs text-[#665E57]">
              {detectHint === 'found'
                ? c.autoFound
                : detectHint === 'not-found'
                  ? c.autoNotFound
                  : c.stageHint}
            </p>
          </div>

          {/* Right sidebar: live preview & crop controls */}
          <div className="flex flex-col gap-4">
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-[#665E57]">{c.previewLabel}</p>
              <div className="flex aspect-square w-full max-w-[180px] items-center justify-center overflow-hidden rounded-xl border border-[#EAE0D2] bg-white md:max-w-none">
                <canvas ref={previewCanvasRef} className="block h-full w-full" />
              </div>

              <div className="space-y-1 pt-1">
                {rect && (() => {
                  const outScale = Math.min(1, 1200 / Math.max(rect.width, rect.height));
                  const outW = Math.max(1, Math.round(rect.width * outScale));
                  const outH = Math.max(1, Math.round(rect.height * outScale));
                  return (
                    <p className="text-xs text-[#665E57] tabular-nums">
                      {c.sizeLabel}: {outW} × {outH} px
                    </p>
                  );
                })()}
                {scanState.status === 'checking' && (
                  <p className="text-xs text-[#665E57]">{c.checking}</p>
                )}
                {scanState.status === 'ok' && (
                  <div className="flex items-start gap-1.5 text-xs text-emerald-800">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" />
                    <div className="min-w-0">
                      <p className="font-medium">{c.scanOk}</p>
                      {scanState.data && (
                        <p className="truncate text-[11px] text-emerald-700">{scanState.data}</p>
                      )}
                    </div>
                  </div>
                )}
                {scanState.status === 'fail' && (
                  <div className="flex items-start gap-1.5 text-xs text-[#9F1D25]">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D92D32]" />
                    <p className="leading-snug">{c.scanFail}</p>
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-2 border-t border-[#EAE0D2] pt-3">
              <p className="text-xs font-medium text-[#665E57]">{c.ratioLabel}</p>
              <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#FFF9F0] p-1 border border-[#EAE0D2]">
                <button
                  type="button"
                  onClick={() => handleToggleRatio(true)}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    lockSquare
                      ? 'bg-white text-[#252525] shadow-xs'
                      : 'text-[#665E57] hover:text-[#252525]'
                  }`}
                >
                  {c.ratioSquare}
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleRatio(false)}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    !lockSquare
                      ? 'bg-white text-[#252525] shadow-xs'
                      : 'text-[#665E57] hover:text-[#252525]'
                  }`}
                >
                  {c.ratioFree}
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <Button size="sm" variant="secondary" className="w-full" onClick={handleAutoDetect}>
                <ScanSearch className="h-3.5 w-3.5" />
                {c.autoDetect}
              </Button>
              <Button size="sm" variant="outline" className="w-full" onClick={handleSelectAll}>
                <Maximize2 className="h-3.5 w-3.5" />
                {c.selectAll}
              </Button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EAE0D2] bg-[#FFF9F0]/60 px-5 py-3.5">
          <Button size="sm" variant="ghost" onClick={handleUseOriginalClick} disabled={!imageSrc || applying}>
            {c.useOriginal}
          </Button>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => onOpenChange(false)} disabled={applying}>
              {c.cancel}
            </Button>
            <Button size="sm" variant="primary" onClick={handleApply} disabled={!rect || applying}>
              <Crop className="h-3.5 w-3.5" />
              {c.apply}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
