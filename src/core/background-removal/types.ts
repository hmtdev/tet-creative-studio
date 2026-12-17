export type BackgroundRemovalMethod = 'ai-imgly' | 'smart-backdrop';

export interface BackgroundRemovalOptions {
  method: BackgroundRemovalMethod;
  /** 0..100 color distance tolerance for smart-backdrop mode */
  tolerance?: number;
  /** 0..12 feather softness for smart-backdrop mode */
  feather?: number;
  /** Also remove low-saturation enclosed gaps matching the backdrop (e.g. between arm and waist) */
  removeEnclosedGaps?: boolean;
  onProgress?: (progress: number, stage: string) => void;
}

export interface BackgroundRemovalResult {
  dataUrl: string;
  width: number;
  height: number;
  methodUsed: BackgroundRemovalMethod;
}

export interface BackgroundRemovalProvider {
  id: BackgroundRemovalMethod;
  removeBackground(
    imageDataUrl: string,
    options: BackgroundRemovalOptions
  ): Promise<BackgroundRemovalResult>;
}
