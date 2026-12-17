import type { Canvas } from 'fabric';

export interface ExportOptions {
  format: 'png' | 'jpeg';
  multiplier: 1 | 2;
  quality: number; // 0.5..1
  transparentBackground: boolean;
}

export function exportCanvasToDataUrl(
  canvas: Canvas,
  logicalWidth: number,
  logicalHeight: number,
  options: ExportOptions
): string {
  const prevZoom = canvas.getZoom();
  const prevVpt = canvas.viewportTransform ? ([...canvas.viewportTransform] as [number, number, number, number, number, number]) : null;
  const prevWidth = canvas.getWidth();
  const prevHeight = canvas.getHeight();
  const prevActive = canvas.getActiveObject();
  const prevBg = canvas.backgroundColor;

  try {
    canvas.discardActiveObject();
    canvas.setViewportTransform([1, 0, 0, 1, 0, 0]);
    canvas.setDimensions({ width: logicalWidth, height: logicalHeight });

    if (options.format === 'png' && options.transparentBackground) {
      canvas.backgroundColor = '';
    } else if (options.format === 'jpeg' && !canvas.backgroundColor) {
      canvas.backgroundColor = '#FFFFFF';
    }

    canvas.renderAll();

    return canvas.toDataURL({
      format: options.format,
      quality: options.format === 'jpeg' ? options.quality : 1,
      multiplier: options.multiplier,
      enableRetinaScaling: false,
    });
  } finally {
    canvas.backgroundColor = prevBg;
    canvas.setDimensions({ width: prevWidth, height: prevHeight });
    if (prevVpt) {
      canvas.setViewportTransform(prevVpt);
    } else {
      canvas.setZoom(prevZoom);
    }
    if (prevActive) {
      canvas.setActiveObject(prevActive);
    }
    canvas.renderAll();
  }
}
