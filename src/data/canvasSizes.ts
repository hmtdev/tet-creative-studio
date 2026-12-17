export type SocialPlatformId =
  | 'avatar'
  | 'facebook'
  | 'tiktok'
  | 'youtube'
  | 'instagram'
  | 'zalo';

export interface CanvasSizePreset {
  id: string;
  group: 'ratio' | 'social';
  label: string;
  labelEn: string;
  ratio: string;
  width: number;
  height: number;
  platform?: SocialPlatformId;
  sublabel?: string;
  sublabelEn?: string;
}

export const RATIO_PRESETS: CanvasSizePreset[] = [
  { id: 'ratio-1-1', group: 'ratio', label: 'Vuông', labelEn: 'Square', ratio: '1:1', width: 1080, height: 1080 },
  { id: 'ratio-4-3', group: 'ratio', label: 'Ngang', labelEn: 'Landscape', ratio: '4:3', width: 1200, height: 900 },
  { id: 'ratio-3-4', group: 'ratio', label: 'Dọc', labelEn: 'Portrait', ratio: '3:4', width: 1080, height: 1440 },
  { id: 'ratio-4-5', group: 'ratio', label: 'Bài đăng', labelEn: 'Feed post', ratio: '4:5', width: 1080, height: 1350 },
  { id: 'ratio-16-9', group: 'ratio', label: 'Màn ảnh rộng', labelEn: 'Widescreen', ratio: '16:9', width: 1920, height: 1080 },
  { id: 'ratio-9-16', group: 'ratio', label: 'Dọc toàn màn', labelEn: 'Vertical', ratio: '9:16', width: 1080, height: 1920 },
  { id: 'ratio-3-2', group: 'ratio', label: 'Ảnh ngang', labelEn: 'Classic photo', ratio: '3:2', width: 1500, height: 1000 },
  { id: 'ratio-2-3', group: 'ratio', label: 'Poster dọc', labelEn: 'Tall poster', ratio: '2:3', width: 1000, height: 1500 },
];

export const SOCIAL_PRESETS: CanvasSizePreset[] = [
  {
    id: 'social-avatar',
    group: 'social',
    platform: 'avatar',
    label: 'Avatar',
    labelEn: 'Avatar',
    sublabel: 'Ảnh đại diện',
    sublabelEn: 'Profile photo',
    ratio: '1:1',
    width: 1080,
    height: 1080,
  },
  {
    id: 'social-fb-post',
    group: 'social',
    platform: 'facebook',
    label: 'Facebook',
    labelEn: 'Facebook',
    sublabel: 'Bài đăng dọc',
    sublabelEn: 'Feed post',
    ratio: '4:5',
    width: 1080,
    height: 1350,
  },
  {
    id: 'social-fb-story',
    group: 'social',
    platform: 'facebook',
    label: 'Facebook',
    labelEn: 'Facebook',
    sublabel: 'Story / Reels',
    sublabelEn: 'Story / Reels',
    ratio: '9:16',
    width: 1080,
    height: 1920,
  },
  {
    id: 'social-fb-cover',
    group: 'social',
    platform: 'facebook',
    label: 'Facebook',
    labelEn: 'Facebook',
    sublabel: 'Ảnh bìa',
    sublabelEn: 'Cover photo',
    ratio: '2.6:1',
    width: 1640,
    height: 624,
  },
  {
    id: 'social-tiktok',
    group: 'social',
    platform: 'tiktok',
    label: 'TikTok',
    labelEn: 'TikTok',
    sublabel: 'Video / Ảnh bìa',
    sublabelEn: 'Video / Cover',
    ratio: '9:16',
    width: 1080,
    height: 1920,
  },
  {
    id: 'social-yt-thumb',
    group: 'social',
    platform: 'youtube',
    label: 'YouTube',
    labelEn: 'YouTube',
    sublabel: 'Thumbnail',
    sublabelEn: 'Thumbnail',
    ratio: '16:9',
    width: 1280,
    height: 720,
  },
  {
    id: 'social-yt-shorts',
    group: 'social',
    platform: 'youtube',
    label: 'YouTube',
    labelEn: 'YouTube',
    sublabel: 'Shorts',
    sublabelEn: 'Shorts',
    ratio: '9:16',
    width: 1080,
    height: 1920,
  },
  {
    id: 'social-yt-banner',
    group: 'social',
    platform: 'youtube',
    label: 'YouTube',
    labelEn: 'YouTube',
    sublabel: 'Ảnh bìa kênh',
    sublabelEn: 'Channel banner',
    ratio: '16:9',
    width: 2048,
    height: 1152,
  },
  {
    id: 'social-ig-post',
    group: 'social',
    platform: 'instagram',
    label: 'Instagram',
    labelEn: 'Instagram',
    sublabel: 'Bài đăng',
    sublabelEn: 'Feed post',
    ratio: '4:5',
    width: 1080,
    height: 1350,
  },
  {
    id: 'social-ig-story',
    group: 'social',
    platform: 'instagram',
    label: 'Instagram',
    labelEn: 'Instagram',
    sublabel: 'Story / Reels',
    sublabelEn: 'Story / Reels',
    ratio: '9:16',
    width: 1080,
    height: 1920,
  },
  {
    id: 'social-zalo-avatar',
    group: 'social',
    platform: 'zalo',
    label: 'Zalo',
    labelEn: 'Zalo',
    sublabel: 'Ảnh đại diện',
    sublabelEn: 'Avatar',
    ratio: '1:1',
    width: 1080,
    height: 1080,
  },
  {
    id: 'social-zalo-cover',
    group: 'social',
    platform: 'zalo',
    label: 'Zalo',
    labelEn: 'Zalo',
    sublabel: 'Ảnh bìa',
    sublabelEn: 'Cover photo',
    ratio: '16:9',
    width: 1280,
    height: 720,
  },
];

export const ALL_CANVAS_PRESETS: CanvasSizePreset[] = [...RATIO_PRESETS, ...SOCIAL_PRESETS];

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

export function formatAspectRatio(width: number, height: number): string {
  if (!width || !height) return '1:1';
  const matched = ALL_CANVAS_PRESETS.find((p) => p.width === width && p.height === height);
  if (matched) return matched.ratio;
  const d = gcd(width, height);
  const rw = Math.round(width / d);
  const rh = Math.round(height / d);
  if (rw <= 20 && rh <= 20) return `${rw}:${rh}`;
  if (width >= height) {
    return `${Number((width / height).toFixed(1))}:1`;
  }
  return `1:${Number((height / width).toFixed(1))}`;
}
