import { loadImageElement } from '../image-processing/imageUtils';
import type {
  BackgroundRemovalOptions,
  BackgroundRemovalProvider,
  BackgroundRemovalResult,
} from './types';

function colorDistance(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number
): number {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11);
}

/**
 * Fast, zero-download local backdrop remover using border-seeded BFS flood fill
 * with multi-sample border color estimation and soft edge feathering.
 * Works cleanly on solid/studio portraits without altering interior subject pixels.
 */
export const smartBackdropProvider: BackgroundRemovalProvider = {
  id: 'smart-backdrop',
  async removeBackground(
    imageDataUrl: string,
    options: BackgroundRemovalOptions
  ): Promise<BackgroundRemovalResult> {
    options.onProgress?.(15, 'analyzing');
    const img = await loadImageElement(imageDataUrl);
    const width = img.naturalWidth;
    const height = img.naturalHeight;

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Trình duyệt không hỗ trợ Canvas 2D.');
    ctx.drawImage(img, 0, 0);

    const imageData = ctx.getImageData(0, 0, width, height);
    const data = imageData.data;

    // Sample corner and perimeter pixels to estimate dominant backdrop colors
    const samples: Array<[number, number, number]> = [];
    const stepX = Math.max(1, Math.floor(width / 24));
    const stepY = Math.max(1, Math.floor(height / 24));
    const pushPixel = (x: number, y: number) => {
      const idx = (y * width + x) * 4;
      if (data[idx + 3] > 20) {
        samples.push([data[idx], data[idx + 1], data[idx + 2]]);
      }
    };
    for (let x = 0; x < width; x += stepX) {
      pushPixel(x, 0);
      pushPixel(x, Math.min(2, height - 1));
    }
    for (let y = 0; y < Math.floor(height * 0.65); y += stepY) {
      pushPixel(0, y);
      pushPixel(width - 1, y);
    }

    if (samples.length === 0) {
      throw new Error('Không thể lấy mẫu màu nền từ ảnh này.');
    }

    // Average backdrop tone + corner cluster samples
    let avgR = 0;
    let avgG = 0;
    let avgB = 0;
    for (const [r, g, b] of samples) {
      avgR += r;
      avgG += g;
      avgB += b;
    }
    avgR /= samples.length;
    avgG /= samples.length;
    avgB /= samples.length;

    const corners: Array<[number, number, number]> = [[avgR, avgG, avgB]];
    const cornerCoords = [
      [1, 1],
      [width - 2, 1],
      [Math.floor(width / 2), 1],
      [1, Math.floor(height * 0.35)],
      [width - 2, Math.floor(height * 0.35)],
    ];
    for (const [cx, cy] of cornerCoords) {
      const idx = (Math.max(0, cy) * width + Math.max(0, cx)) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      if (colorDistance(r, g, b, avgR, avgG, avgB) < 42) {
        corners.push([r, g, b]);
      }
    }

    const tolerance = ((options.tolerance ?? 32) / 100) * 115;
    const featherRange = Math.max(4, (options.feather ?? 4) * 5.5);

    options.onProgress?.(45, 'segmenting');

    const total = width * height;
    const visited = new Uint8Array(total);
    const bgMask = new Uint8Array(total); // 255 = full bg, 0 = fg
    const queue = new Int32Array(total);
    let head = 0;
    let tail = 0;

    const minDistToBackdrop = (r: number, g: number, b: number) => {
      let best = Infinity;
      for (let i = 0; i < corners.length; i++) {
        const d = colorDistance(r, g, b, corners[i][0], corners[i][1], corners[i][2]);
        if (d < best) best = d;
      }
      return best;
    };

    const seed = (x: number, y: number) => {
      const p = y * width + x;
      if (visited[p]) return;
      const idx = p * 4;
      if (data[idx + 3] < 20 || minDistToBackdrop(data[idx], data[idx + 1], data[idx + 2]) <= tolerance + featherRange) {
        visited[p] = 1;
        queue[tail++] = p;
      }
    };

    for (let x = 0; x < width; x++) {
      seed(x, 0);
      seed(x, height - 1);
    }
    for (let y = 0; y < height; y++) {
      seed(0, y);
      seed(width - 1, y);
    }

    const neighbors = [-1, 1, -width, width];
    let removedCount = 0;

    while (head < tail) {
      const p = queue[head++];
      const x = p % width;
      const y = (p - x) / width;
      const idx = p * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const dist = minDistToBackdrop(r, g, b);

      if (data[idx + 3] < 20 || dist <= tolerance) {
        bgMask[p] = 255;
        removedCount++;
      } else if (dist <= tolerance + featherRange) {
        const ratio = (dist - tolerance) / featherRange;
        bgMask[p] = Math.round((1 - ratio) * 255);
        continue; // don't aggressively flood past soft boundary
      } else {
        continue;
      }

      for (let n = 0; n < 4; n++) {
        const np = p + neighbors[n];
        if (np < 0 || np >= total || visited[np]) continue;
        const nx = np % width;
        const ny = (np - nx) / width;
        if (Math.abs(nx - x) + Math.abs(ny - y) !== 1) continue;
        const nIdx = np * 4;
        const nd = minDistToBackdrop(data[nIdx], data[nIdx + 1], data[nIdx + 2]);
        const localDiff = colorDistance(r, g, b, data[nIdx], data[nIdx + 1], data[nIdx + 2]);
        if (data[nIdx + 3] < 20 || (nd <= tolerance + featherRange && localDiff < 48)) {
          visited[np] = 1;
          queue[tail++] = np;
        }
      }
    }

    if (removedCount < total * 0.01) {
      throw new Error(
        'Ảnh có nền phức tạp hoặc nhiều màu, chế độ tách nền đồng màu không tìm thấy vùng nền rõ ràng. Hãy thử tăng độ nhạy màu hoặc dùng chế độ AI.'
      );
    }

    options.onProgress?.(78, 'refining');

    // Optional conservative pass for enclosed backdrop gaps (e.g. between elbow and waist)
    // Only engages when the backdrop itself is near-neutral so it never pokes holes in skin/clothing.
    const bgSpread = Math.max(avgR, avgG, avgB) - Math.min(avgR, avgG, avgB);
    if (options.removeEnclosedGaps !== false && bgSpread < 26) {
      const tightTol = Math.min(20, tolerance * 0.58);
      for (let p = 0; p < total; p++) {
        if (bgMask[p] === 255) continue;
        const idx = p * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        const spread = Math.max(r, g, b) - Math.min(r, g, b);
        if (spread < 20 && minDistToBackdrop(r, g, b) <= tightTol) {
          bgMask[p] = 255;
        }
      }
    }

    // Apply alpha mask
    for (let p = 0; p < total; p++) {
      if (bgMask[p] > 0) {
        const idx = p * 4 + 3;
        data[idx] = Math.round((data[idx] * (255 - bgMask[p])) / 255);
      }
    }

    ctx.putImageData(imageData, 0, 0);
    options.onProgress?.(100, 'done');

    return {
      dataUrl: canvas.toDataURL('image/png'),
      width,
      height,
      methodUsed: 'smart-backdrop',
    };
  },
};
