import type { TemplateBackground } from '../types';

export interface BackgroundPreset {
  id: string;
  label: string;
  value: TemplateBackground;
}

export const SOLID_BACKGROUNDS: BackgroundPreset[] = [
  { id: 'bg-cream', label: 'Kem Tết', value: '#FFF9F0' },
  { id: 'bg-red', label: 'Đỏ son', value: '#D92D32' },
  { id: 'bg-deep', label: 'Đỏ đô', value: '#9F1D25' },
  { id: 'bg-burgundy', label: 'Đỏ rượu', value: '#6E141B' },
  { id: 'bg-gold-soft', label: 'Vàng nhạt', value: '#FDF3D7' },
  { id: 'bg-blush', label: 'Hồng đào', value: '#FCE8EA' },
  { id: 'bg-jade', label: 'Xanh ngọc bích', value: '#174A43' },
  { id: 'bg-navy', label: 'Xanh lam trầm', value: '#1B2A4A' },
  { id: 'bg-charcoal', label: 'Than đậm', value: '#252525' },
  { id: 'bg-white', label: 'Trắng tinh', value: '#FFFFFF' },
];

export const GRADIENT_BACKGROUNDS: BackgroundPreset[] = [
  {
    id: 'grad-crimson',
    label: 'Đỏ hoàng kim',
    value: {
      type: 'linear',
      angle: 135,
      stops: [
        { offset: 0, color: '#D92D32' },
        { offset: 1, color: '#84161D' },
      ],
    },
  },
  {
    id: 'grad-lantern',
    label: 'Đèn lồng ấm',
    value: {
      type: 'linear',
      angle: 180,
      stops: [
        { offset: 0, color: '#B81F26' },
        { offset: 0.6, color: '#D92D32' },
        { offset: 1, color: '#7A131A' },
      ],
    },
  },
  {
    id: 'grad-ivory-gold',
    label: 'Giấy dó ánh vàng',
    value: {
      type: 'linear',
      angle: 160,
      stops: [
        { offset: 0, color: '#FFFDF8' },
        { offset: 1, color: '#F6E4BE' },
      ],
    },
  },
  {
    id: 'grad-peach',
    label: 'Sắc hoa đào',
    value: {
      type: 'linear',
      angle: 145,
      stops: [
        { offset: 0, color: '#FFF5F6' },
        { offset: 1, color: '#F9D1D7' },
      ],
    },
  },
  {
    id: 'grad-jade',
    label: 'Bánh chưng xuân',
    value: {
      type: 'linear',
      angle: 135,
      stops: [
        { offset: 0, color: '#1F5C52' },
        { offset: 1, color: '#0F332E' },
      ],
    },
  },
  {
    id: 'grad-sunrise',
    label: 'Bình minh mùng 1',
    value: {
      type: 'linear',
      angle: 160,
      stops: [
        { offset: 0, color: '#D92D32' },
        { offset: 1, color: '#E8833A' },
      ],
    },
  },
];

export const TEXT_PHRASE_PRESETS = [
  'Chúc Mừng Năm Mới',
  'An Khang Thịnh Vượng',
  'Vạn Sự Như Ý',
  'Tấn Tài Tấn Lộc',
  'Xuân Đinh Mùi 2027',
  'Bình An & Hạnh Phúc',
  'Lì Xì Lấy Hên',
  'Đong Đầy Yêu Thương',
];
