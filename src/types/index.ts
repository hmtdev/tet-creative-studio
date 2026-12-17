export type Language = 'vi' | 'en';

export type ToolCategory =
  | 'avatar'
  | 'qr-lixi'
  | 'people-counter'
  | 'greeting-card'
  | 'meme';

export type ElementType = 'image' | 'text' | 'qr' | 'sticker' | 'shape' | 'decoration';

export type TemplateBackground =
  | string
  | {
      type: 'linear';
      angle: number;
      stops: Array<{ offset: number; color: string }>;
    };

export type ElementRole =
  | 'generic'
  | 'title'
  | 'subtitle'
  | 'greeting'
  | 'sender'
  | 'recipient'
  | 'qr'
  | 'person'
  | 'people-count'
  | 'people-count-label'
  | 'avatar-slot'
  | 'meme-top'
  | 'meme-bottom'
  | 'meme-image';

export interface BaseTemplateElement {
  id: string;
  type: ElementType;
  name?: string;
  role?: ElementRole;
  x: number;
  y: number;
  width?: number;
  height?: number;
  rotation?: number;
  opacity?: number;
  locked?: boolean;
}

export interface TextTemplateElement extends BaseTemplateElement {
  type: 'text';
  text: string;
  fontSize: number;
  fontFamily?: string;
  fontWeight?: 'normal' | 'bold' | number;
  fontStyle?: 'normal' | 'italic';
  fill: string;
  align?: 'left' | 'center' | 'right';
  lineHeight?: number;
  letterSpacing?: number;
  stroke?: string;
  strokeWidth?: number;
  backgroundColor?: string;
  countPrefix?: string;
  countSuffix?: string;
}

export interface ShapeTemplateElement extends BaseTemplateElement {
  type: 'shape';
  shape: 'rect' | 'circle' | 'ellipse' | 'line' | 'diamond';
  width: number;
  height: number;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  rx?: number;
  strokeDashArray?: number[];
}

export interface StickerTemplateElement extends BaseTemplateElement {
  type: 'sticker' | 'decoration';
  assetId: string;
  width: number;
  height: number;
}

export interface ImageTemplateElement extends BaseTemplateElement {
  type: 'image';
  src?: string;
  width: number;
  height: number;
  clipShape?: 'circle' | 'rounded' | 'none';
  rx?: number;
  placeholderLabel?: string;
  stroke?: string;
  strokeWidth?: number;
}

export interface QrTemplateElement extends BaseTemplateElement {
  type: 'qr';
  value: string;
  size: number;
  showWhiteBg?: boolean;
  borderColor?: string;
  borderWidth?: number;
  borderRadius?: number;
  fgColor?: string;
  bgColor?: string;
}

export type TemplateElement =
  | TextTemplateElement
  | ShapeTemplateElement
  | StickerTemplateElement
  | ImageTemplateElement
  | QrTemplateElement;

export interface TetTemplate {
  id: string;
  name: string;
  nameEn: string;
  category: ToolCategory;
  canvasWidth: number;
  canvasHeight: number;
  background: TemplateBackground;
  elements: TemplateElement[];
  featured?: boolean;
  trending?: boolean;
  source?: 'builtin' | 'community' | 'admin';
  isCommunity?: boolean;
  authorName?: string;
  thumbnailDataUrl?: string;
  fabricJson?: Record<string, unknown>;
  status?: 'pending' | 'approved' | 'rejected';
  countTemplate?: {
    singular: string;
    plural: string;
    format?: 'number-only' | 'full';
  };
}

export interface VectorAsset {
  id: string;
  name: string;
  nameEn: string;
  group: 'flower' | 'food' | 'luck' | 'calligraphy' | 'frame' | 'corner' | 'badge' | 'meme';
  svg: string;
  imageDataUrl?: string;
  defaultWidth: number;
  defaultHeight: number;
}

export interface SessionUpload {
  id: string;
  anonymousId?: string;
  name: string;
  dataUrl: string;
  width: number;
  height: number;
  createdAt: number;
}

export interface SessionSticker {
  id: string;
  anonymousId?: string;
  name: string;
  dataUrl: string;
  originalDataUrl: string;
  width: number;
  height: number;
  hasTransparentBg: boolean;
  borderWidth: number;
  shadowEnabled: boolean;
  createdAt: number;
}

export interface SavedProject {
  id: string;
  anonymousId?: string;
  name: string;
  category: ToolCategory;
  templateId: string | null;
  canvasWidth: number;
  canvasHeight: number;
  fabricJson: Record<string, unknown>;
  thumbnailDataUrl?: string;
  updatedAt: number;
}

export interface LayerItem {
  id: string;
  name: string;
  type: string;
  role: ElementRole;
  visible: boolean;
  locked: boolean;
  index: number;
  personName?: string;
}

export interface SelectedObjectProps {
  id: string;
  name: string;
  type: string;
  role: ElementRole;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  opacity: number;
  locked: boolean;
  visible: boolean;
  isText: boolean;
  text?: string;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: string | number;
  fontStyle?: string;
  fill?: string;
  textAlign?: 'left' | 'center' | 'right';
  lineHeight?: number;
  stroke?: string;
  strokeWidth?: number;
  isShape: boolean;
  shapeFill?: string;
  isPerson: boolean;
  personName?: string;
  isQr: boolean;
  qrValue?: string;
  qrBorderColor?: string;
  qrBorderWidth?: number;
  qrShowWhiteBg?: boolean;
}

export interface PersonEntry {
  id: string;
  name: string;
  previewSrc?: string;
}

export type EditorTab =
  | 'tool'
  | 'templates'
  | 'uploads'
  | 'stickers'
  | 'text'
  | 'qr'
  | 'backgrounds'
  | 'decorations';

export interface QrMeta {
  mode: 'generated' | 'uploaded';
  value: string;
  originalImageSrc?: string;
  showWhiteBg: boolean;
  borderColor: string;
  borderWidth: number;
  borderRadius: number;
  fgColor: string;
  bgColor: string;
}

export const CANVAS_FONTS = [
  { label: 'Be Vietnam Pro', value: 'Be Vietnam Pro' },
  { label: 'Baloo 2', value: 'Baloo 2' },
  { label: 'Playfair Display', value: 'Playfair Display' },
  { label: 'Lora', value: 'Lora' },
  { label: 'Dancing Script', value: 'Dancing Script' },
  { label: 'Pacifico', value: 'Pacifico' },
  { label: 'Oswald', value: 'Oswald' },
] as const;

export const CUSTOM_FABRIC_PROPS = [
  'customId',
  'customName',
  'customRole',
  'personName',
  'isPerson',
  'isQr',
  'qrMeta',
  'countPrefix',
  'countSuffix',
  'isPlaceholder',
  'lockMovementX',
  'lockMovementY',
  'lockScalingX',
  'lockScalingY',
  'lockRotation',
  'hasControls',
] as const;
