import type { VectorAsset } from '../../types';
import { TET_STICKERS } from '../stickers/tetStickers';

export const TET_DECORATIONS: VectorAsset[] = [
  {
    id: 'dec-canh-mai',
    name: 'Cành mai vàng',
    nameEn: 'Ochna branch',
    group: 'flower',
    defaultWidth: 320,
    defaultHeight: 200,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 220">
      <path d="M10,20 C95,62 185,95 332,76" fill="none" stroke="#5B3420" stroke-width="9" stroke-linecap="round"/>
      <path d="M110,64 C140,98 164,132 178,186" fill="none" stroke="#5B3420" stroke-width="6" stroke-linecap="round"/>
      <path d="M210,84 C242,56 268,38 308,28" fill="none" stroke="#5B3420" stroke-width="5" stroke-linecap="round"/>
      <ellipse cx="148" cy="108" rx="16" ry="8" fill="#5D8C3E" transform="rotate(-32 148 108)"/>
      <ellipse cx="256" cy="96" rx="16" ry="7" fill="#5D8C3E" transform="rotate(24 256 96)"/>
      <g transform="translate(88,58) scale(0.42)">
        <circle cx="0" cy="-34" r="24" fill="#FFD23F"/><circle cx="32" cy="-10" r="24" fill="#FFCA28"/><circle cx="20" cy="28" r="24" fill="#FFD23F"/><circle cx="-20" cy="28" r="24" fill="#FFCA28"/><circle cx="-32" cy="-10" r="24" fill="#FFD859"/><circle cx="0" cy="0" r="14" fill="#C94A1A"/>
      </g>
      <g transform="translate(192,82) scale(0.5)">
        <circle cx="0" cy="-34" r="24" fill="#FFD23F"/><circle cx="32" cy="-10" r="24" fill="#FFCA28"/><circle cx="20" cy="28" r="24" fill="#FFD23F"/><circle cx="-20" cy="28" r="24" fill="#FFCA28"/><circle cx="-32" cy="-10" r="24" fill="#FFD859"/><circle cx="0" cy="0" r="14" fill="#C94A1A"/>
      </g>
      <g transform="translate(290,34) scale(0.36)">
        <circle cx="0" cy="-34" r="24" fill="#FFD23F"/><circle cx="32" cy="-10" r="24" fill="#FFCA28"/><circle cx="20" cy="28" r="24" fill="#FFD23F"/><circle cx="-20" cy="28" r="24" fill="#FFCA28"/><circle cx="-32" cy="-10" r="24" fill="#FFD859"/><circle cx="0" cy="0" r="14" fill="#C94A1A"/>
      </g>
      <g transform="translate(174,166) scale(0.4)">
        <circle cx="0" cy="-34" r="24" fill="#FFD23F"/><circle cx="32" cy="-10" r="24" fill="#FFCA28"/><circle cx="20" cy="28" r="24" fill="#FFD23F"/><circle cx="-20" cy="28" r="24" fill="#FFCA28"/><circle cx="-32" cy="-10" r="24" fill="#FFD859"/><circle cx="0" cy="0" r="14" fill="#C94A1A"/>
      </g>
      <circle cx="332" cy="76" r="9" fill="#FFCA28"/>
      <circle cx="136" cy="144" r="7" fill="#FFD859"/>
    </svg>`,
  },
  {
    id: 'dec-canh-dao',
    name: 'Cành đào hồng',
    nameEn: 'Peach branch',
    group: 'flower',
    defaultWidth: 320,
    defaultHeight: 200,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 220">
      <path d="M350,22 C265,64 176,94 28,74" fill="none" stroke="#5E3A30" stroke-width="9" stroke-linecap="round"/>
      <path d="M250,64 C218,104 196,136 182,188" fill="none" stroke="#5E3A30" stroke-width="6" stroke-linecap="round"/>
      <path d="M148,84 C118,54 90,38 52,28" fill="none" stroke="#5E3A30" stroke-width="5" stroke-linecap="round"/>
      <g transform="translate(272,58) scale(0.44)">
        <circle cx="0" cy="-32" r="23" fill="#F998AC"/><circle cx="30" cy="-10" r="23" fill="#F6829B"/><circle cx="19" cy="26" r="23" fill="#F998AC"/><circle cx="-19" cy="26" r="23" fill="#F6829B"/><circle cx="-30" cy="-10" r="23" fill="#FDB1C1"/><circle cx="0" cy="0" r="13" fill="#B52B4B"/>
      </g>
      <g transform="translate(164,82) scale(0.5)">
        <circle cx="0" cy="-32" r="23" fill="#F998AC"/><circle cx="30" cy="-10" r="23" fill="#F6829B"/><circle cx="19" cy="26" r="23" fill="#F998AC"/><circle cx="-19" cy="26" r="23" fill="#F6829B"/><circle cx="-30" cy="-10" r="23" fill="#FDB1C1"/><circle cx="0" cy="0" r="13" fill="#B52B4B"/>
      </g>
      <g transform="translate(72,36) scale(0.36)">
        <circle cx="0" cy="-32" r="23" fill="#F998AC"/><circle cx="30" cy="-10" r="23" fill="#F6829B"/><circle cx="19" cy="26" r="23" fill="#F998AC"/><circle cx="-19" cy="26" r="23" fill="#F6829B"/><circle cx="-30" cy="-10" r="23" fill="#FDB1C1"/><circle cx="0" cy="0" r="13" fill="#B52B4B"/>
      </g>
      <g transform="translate(186,166) scale(0.4)">
        <circle cx="0" cy="-32" r="23" fill="#F998AC"/><circle cx="30" cy="-10" r="23" fill="#F6829B"/><circle cx="19" cy="26" r="23" fill="#F998AC"/><circle cx="-19" cy="26" r="23" fill="#F6829B"/><circle cx="-30" cy="-10" r="23" fill="#FDB1C1"/><circle cx="0" cy="0" r="13" fill="#B52B4B"/>
      </g>
      <circle cx="28" cy="74" r="9" fill="#F6829B"/>
      <circle cx="220" cy="142" r="7" fill="#FDB1C1"/>
    </svg>`,
  },
  {
    id: 'dec-may-vang',
    name: 'Mây cát tường vàng',
    nameEn: 'Gold lucky cloud',
    group: 'corner',
    defaultWidth: 220,
    defaultHeight: 100,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 110">
      <path d="M26,82 C10,82 8,54 30,52 C38,32 68,26 84,42 C102,16 154,14 174,40 C196,28 228,40 226,64 C248,66 248,88 224,88 L34,88 C28,88 26,85 26,82 Z" fill="#E7B84B" stroke="#B68018" stroke-width="3"/>
      <path d="M54,68 C74,56 106,56 126,68 C148,54 182,56 202,68" fill="none" stroke="#FFF4BE" stroke-width="3.5" stroke-linecap="round"/>
    </svg>`,
  },
  {
    id: 'dec-may-kem',
    name: 'Mây cát tường kem',
    nameEn: 'Ivory lucky cloud',
    group: 'corner',
    defaultWidth: 220,
    defaultHeight: 100,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 110">
      <path d="M26,82 C10,82 8,54 30,52 C38,32 68,26 84,42 C102,16 154,14 174,40 C196,28 228,40 226,64 C248,66 248,88 224,88 L34,88 Z" fill="#FFF9F0" stroke="#E7B84B" stroke-width="3" opacity="0.92"/>
      <path d="M64,68 C84,56 112,56 132,68 C154,54 184,56 202,68" fill="none" stroke="#E7B84B" stroke-width="3" stroke-linecap="round"/>
    </svg>`,
  },
  {
    id: 'dec-goc-truyen-thong',
    name: 'Góc hoa văn vàng',
    nameEn: 'Gold corner ornament',
    group: 'corner',
    defaultWidth: 160,
    defaultHeight: 160,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 180">
      <path d="M12,168 L12,12 L168,12" fill="none" stroke="#E7B84B" stroke-width="6" stroke-linecap="square"/>
      <path d="M28,136 L28,28 L136,28" fill="none" stroke="#E7B84B" stroke-width="2.5"/>
      <rect x="28" y="28" width="28" height="28" fill="none" stroke="#E7B84B" stroke-width="3"/>
      <circle cx="42" cy="42" r="5" fill="#E7B84B"/>
      <path d="M56,28 L56,42 L74,42" fill="none" stroke="#E7B84B" stroke-width="2.5"/>
      <path d="M28,56 L42,56 L42,74" fill="none" stroke="#E7B84B" stroke-width="2.5"/>
    </svg>`,
  },
  {
    id: 'dec-khung-tron-vang',
    name: 'Vòng tròn hoàng kim',
    nameEn: 'Gold circle frame',
    group: 'frame',
    defaultWidth: 520,
    defaultHeight: 520,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">
      <circle cx="200" cy="200" r="184" fill="none" stroke="#E7B84B" stroke-width="8"/>
      <circle cx="200" cy="200" r="168" fill="none" stroke="#E7B84B" stroke-width="2.5" stroke-dasharray="10 8"/>
      <circle cx="200" cy="16" r="10" fill="#E7B84B"/>
      <circle cx="200" cy="384" r="10" fill="#E7B84B"/>
      <circle cx="16" cy="200" r="10" fill="#E7B84B"/>
      <circle cx="384" cy="200" r="10" fill="#E7B84B"/>
    </svg>`,
  },
  {
    id: 'dec-khung-bat-giac',
    name: 'Khung bát giác cổ điển',
    nameEn: 'Octagon heritage frame',
    group: 'frame',
    defaultWidth: 460,
    defaultHeight: 460,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">
      <polygon points="120,20 280,20 380,120 380,280 280,380 120,380 20,280 20,120" fill="none" stroke="#E7B84B" stroke-width="8"/>
      <polygon points="130,36 270,36 364,130 364,270 270,364 130,364 36,270 36,130" fill="none" stroke="#E7B84B" stroke-width="2.5"/>
    </svg>`,
  },
  {
    id: 'dec-duong-ke-vang',
    name: 'Đường phân cách vàng',
    nameEn: 'Gold divider',
    group: 'corner',
    defaultWidth: 360,
    defaultHeight: 40,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 44">
      <line x1="16" y1="22" x2="164" y2="22" stroke="#E7B84B" stroke-width="3"/>
      <line x1="236" y1="22" x2="384" y2="22" stroke="#E7B84B" stroke-width="3"/>
      <polygon points="200,8 214,22 200,36 186,22" fill="#E7B84B"/>
      <circle cx="172" cy="22" r="4" fill="#E7B84B"/>
      <circle cx="228" cy="22" r="4" fill="#E7B84B"/>
    </svg>`,
  },
  {
    id: 'dec-song-nuoc',
    name: 'Hoa văn sóng thủy ba',
    nameEn: 'Traditional wave border',
    group: 'frame',
    defaultWidth: 640,
    defaultHeight: 110,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 100">
      <g fill="none" stroke="#E7B84B" stroke-width="2.5" opacity="0.65">
        <path d="M0,100 A50,50 0 0,1 100,100 M12,100 A38,38 0 0,1 88,100 M26,100 A24,24 0 0,1 74,100"/>
        <path d="M100,100 A50,50 0 0,1 200,100 M112,100 A38,38 0 0,1 188,100 M126,100 A24,24 0 0,1 174,100"/>
        <path d="M200,100 A50,50 0 0,1 300,100 M212,100 A38,38 0 0,1 288,100 M226,100 A24,24 0 0,1 274,100"/>
        <path d="M300,100 A50,50 0 0,1 400,100 M312,100 A38,38 0 0,1 388,100 M326,100 A24,24 0 0,1 374,100"/>
        <path d="M400,100 A50,50 0 0,1 500,100 M412,100 A38,38 0 0,1 488,100 M426,100 A24,24 0 0,1 474,100"/>
        <path d="M500,100 A50,50 0 0,1 600,100 M512,100 A38,38 0 0,1 588,100 M526,100 A24,24 0 0,1 574,100"/>
      </g>
    </svg>`,
  },
  {
    id: 'dec-ruy-bang-do',
    name: 'Dải ruy-băng đỏ vàng',
    nameEn: 'Red ribbon banner',
    group: 'badge',
    defaultWidth: 420,
    defaultHeight: 110,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 460 110">
      <polygon points="10,24 68,24 68,86 10,86 30,55" fill="#9F1D25" stroke="#E7B84B" stroke-width="2.5"/>
      <polygon points="450,24 392,24 392,86 450,86 430,55" fill="#9F1D25" stroke="#E7B84B" stroke-width="2.5"/>
      <rect x="52" y="14" width="356" height="82" rx="10" fill="#D92D32" stroke="#E7B84B" stroke-width="4"/>
      <rect x="64" y="24" width="332" height="62" rx="6" fill="none" stroke="#E7B84B" stroke-width="1.8"/>
    </svg>`,
  },
  {
    id: 'dec-vong-hao-quang',
    name: 'Mặt trời tia vàng',
    nameEn: 'Golden sunburst',
    group: 'frame',
    defaultWidth: 500,
    defaultHeight: 500,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">
      <g transform="translate(200,200)" stroke="#E7B84B" stroke-width="3" opacity="0.55">
        <line x1="0" y1="-120" x2="0" y2="-190"/>
        <line x1="0" y1="-120" x2="0" y2="-190" transform="rotate(15)"/>
        <line x1="0" y1="-120" x2="0" y2="-190" transform="rotate(30)"/>
        <line x1="0" y1="-120" x2="0" y2="-190" transform="rotate(45)"/>
        <line x1="0" y1="-120" x2="0" y2="-190" transform="rotate(60)"/>
        <line x1="0" y1="-120" x2="0" y2="-190" transform="rotate(75)"/>
        <line x1="0" y1="-120" x2="0" y2="-190" transform="rotate(90)"/>
        <line x1="0" y1="-120" x2="0" y2="-190" transform="rotate(105)"/>
        <line x1="0" y1="-120" x2="0" y2="-190" transform="rotate(120)"/>
        <line x1="0" y1="-120" x2="0" y2="-190" transform="rotate(135)"/>
        <line x1="0" y1="-120" x2="0" y2="-190" transform="rotate(150)"/>
        <line x1="0" y1="-120" x2="0" y2="-190" transform="rotate(165)"/>
        <line x1="0" y1="-120" x2="0" y2="-190" transform="rotate(180)"/>
        <line x1="0" y1="-120" x2="0" y2="-190" transform="rotate(195)"/>
        <line x1="0" y1="-120" x2="0" y2="-190" transform="rotate(210)"/>
        <line x1="0" y1="-120" x2="0" y2="-190" transform="rotate(225)"/>
        <line x1="0" y1="-120" x2="0" y2="-190" transform="rotate(240)"/>
        <line x1="0" y1="-120" x2="0" y2="-190" transform="rotate(255)"/>
        <line x1="0" y1="-120" x2="0" y2="-190" transform="rotate(270)"/>
        <line x1="0" y1="-120" x2="0" y2="-190" transform="rotate(285)"/>
        <line x1="0" y1="-120" x2="0" y2="-190" transform="rotate(300)"/>
        <line x1="0" y1="-120" x2="0" y2="-190" transform="rotate(315)"/>
        <line x1="0" y1="-120" x2="0" y2="-190" transform="rotate(330)"/>
        <line x1="0" y1="-120" x2="0" y2="-190" transform="rotate(345)"/>
      </g>
    </svg>`,
  },
  {
    id: 'dec-day-den',
    name: 'Dây pháo dây treo',
    nameEn: 'Festive hanging cord',
    group: 'badge',
    defaultWidth: 100,
    defaultHeight: 240,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 240">
      <line x1="50" y1="0" x2="50" y2="200" stroke="#E7B84B" stroke-width="5"/>
      <rect x="20" y="34" width="60" height="18" rx="4" fill="#D92D32" stroke="#E7B84B" stroke-width="2" transform="rotate(-14 50 43)"/>
      <rect x="20" y="64" width="60" height="18" rx="4" fill="#D92D32" stroke="#E7B84B" stroke-width="2" transform="rotate(14 50 73)"/>
      <rect x="20" y="94" width="60" height="18" rx="4" fill="#D92D32" stroke="#E7B84B" stroke-width="2" transform="rotate(-14 50 103)"/>
      <rect x="20" y="124" width="60" height="18" rx="4" fill="#D92D32" stroke="#E7B84B" stroke-width="2" transform="rotate(14 50 133)"/>
      <rect x="20" y="154" width="60" height="18" rx="4" fill="#D92D32" stroke="#E7B84B" stroke-width="2" transform="rotate(-14 50 163)"/>
      <circle cx="50" cy="204" r="10" fill="#E7B84B"/>
      <line x1="44" y1="212" x2="40" y2="236" stroke="#D92D32" stroke-width="4"/>
      <line x1="56" y1="212" x2="60" y2="236" stroke="#D92D32" stroke-width="4"/>
    </svg>`,
  },
];

export const ALL_VECTOR_ASSETS: VectorAsset[] = [...TET_STICKERS, ...TET_DECORATIONS];

const ASSET_MAP = new Map<string, VectorAsset>(ALL_VECTOR_ASSETS.map((a) => [a.id, a]));
let DYNAMIC_ASSET_MAP = new Map<string, VectorAsset>();

export function setDynamicVectorAssets(assets: VectorAsset[]): void {
  DYNAMIC_ASSET_MAP = new Map(assets.map((a) => [a.id, a]));
}

export function getVectorAsset(id: string): VectorAsset | undefined {
  return DYNAMIC_ASSET_MAP.get(id) ?? ASSET_MAP.get(id);
}

export function svgToDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.trim())}`;
}

export function getVectorAssetSrc(asset: Pick<VectorAsset, 'svg' | 'imageDataUrl'>): string {
  if (
    asset.imageDataUrl &&
    (asset.imageDataUrl.startsWith('data:image/png;base64,') ||
      asset.imageDataUrl.startsWith('data:image/webp;base64,'))
  ) {
    return asset.imageDataUrl;
  }
  return svgToDataUrl(asset.svg);
}
