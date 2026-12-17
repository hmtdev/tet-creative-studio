import { loadImageElement } from '../image-processing/imageUtils';
import type {
  BackgroundRemovalOptions,
  BackgroundRemovalProvider,
  BackgroundRemovalResult,
} from './types';

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Không thể chuyển đổi kết quả tách nền.'));
    reader.readAsDataURL(blob);
  });
}

/**
 * In-browser AI segmentation powered by @imgly/background-removal.
 * Downloads ONNX model weights directly in the browser on first use.
 * Fails honestly if the runtime/model cannot be loaded.
 */
export const imglyProvider: BackgroundRemovalProvider = {
  id: 'ai-imgly',
  async removeBackground(
    imageDataUrl: string,
    options: BackgroundRemovalOptions
  ): Promise<BackgroundRemovalResult> {
    options.onProgress?.(5, 'loading-module');
    type RemoveBgFn = (
      image: string | Blob,
      config?: Record<string, unknown>
    ) => Promise<Blob>;
    let removeBackgroundFn: RemoveBgFn | undefined;

    try {
      const mod = (await import('@imgly/background-removal')) as unknown as {
        removeBackground?: RemoveBgFn;
        default?: RemoveBgFn;
      };
      removeBackgroundFn = mod.removeBackground ?? mod.default;
    } catch (err) {
      throw new Error(
        `Không thể nạp mô-đun AI tách nền trên trình duyệt (${err instanceof Error ? err.message : 'unknown'}).`
      );
    }

    if (typeof removeBackgroundFn !== 'function') {
      throw new Error('Mô-đun @imgly/background-removal không khả dụng trong môi trường hiện tại.');
    }

    options.onProgress?.(12, 'downloading-model');
    try {
      const blob = await removeBackgroundFn(imageDataUrl, {
        model: 'isnet_fp16',
        output: { format: 'image/png', quality: 0.95 },
        progress: (key: string, current: number, total: number) => {
          if (total > 0) {
            const pct = Math.min(96, Math.max(12, Math.round(12 + (current / total) * 82)));
            options.onProgress?.(pct, key);
          }
        },
      });

      const resultDataUrl = await blobToDataUrl(blob);
      const img = await loadImageElement(resultDataUrl);
      options.onProgress?.(100, 'done');
      return {
        dataUrl: resultDataUrl,
        width: img.naturalWidth,
        height: img.naturalHeight,
        methodUsed: 'ai-imgly',
      };
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      throw new Error(
        `Không thể tải hoặc chạy mô hình AI tách nền (${reason}). Hãy kiểm tra kết nối mạng hoặc chọn chế độ tách nền đồng màu nhanh.`
      );
    }
  },
};
