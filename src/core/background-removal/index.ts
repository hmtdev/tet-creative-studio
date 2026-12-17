import { imglyProvider } from './imglyProvider';
import { smartBackdropProvider } from './smartBackdropProvider';
import type {
  BackgroundRemovalMethod,
  BackgroundRemovalOptions,
  BackgroundRemovalProvider,
  BackgroundRemovalResult,
} from './types';

export type {
  BackgroundRemovalMethod,
  BackgroundRemovalOptions,
  BackgroundRemovalProvider,
  BackgroundRemovalResult,
};

const PROVIDERS: Record<BackgroundRemovalMethod, BackgroundRemovalProvider> = {
  'ai-imgly': imglyProvider,
  'smart-backdrop': smartBackdropProvider,
};

export async function removeImageBackground(
  imageDataUrl: string,
  options: BackgroundRemovalOptions
): Promise<BackgroundRemovalResult> {
  const provider = PROVIDERS[options.method];
  if (!provider) {
    throw new Error(`Phương pháp tách nền không hợp lệ: ${options.method}`);
  }
  return provider.removeBackground(imageDataUrl, options);
}
