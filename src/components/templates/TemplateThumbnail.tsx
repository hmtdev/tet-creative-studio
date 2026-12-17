import { memo, useId } from 'react';
import { useCommunity } from '../../app/providers/CommunityProvider';
import { getVectorAsset, getVectorAssetSrc } from '../../data/decorations/tetDecorations';
import type { TemplateElement, TetTemplate } from '../../types';

interface TemplateThumbnailProps {
  template: TetTemplate;
  className?: string;
}

function renderQrPlaceholder(x: number, y: number, size: number, borderColor = '#E7B84B', borderWidth = 8, rx = 24) {
  const pad = size * 0.14;
  const inner = size - pad * 2;
  const cell = inner / 7;
  return (
    <g>
      <rect x={x} y={y} width={size} height={size} rx={rx} fill="#FFFFFF" stroke={borderColor} strokeWidth={borderWidth} />
      {/* Three finder patterns */}
      {[
        [0, 0],
        [4, 0],
        [0, 4],
      ].map(([cx, cy], i) => (
        <g key={i} transform={`translate(${x + pad + cx * cell}, ${y + pad + cy * cell})`}>
          <rect width={cell * 2.4} height={cell * 2.4} fill="#181818" rx={cell * 0.18} />
          <rect x={cell * 0.42} y={cell * 0.42} width={cell * 1.56} height={cell * 1.56} fill="#FFFFFF" />
          <rect x={cell * 0.8} y={cell * 0.8} width={cell * 0.8} height={cell * 0.8} fill="#181818" />
        </g>
      ))}
      {/* Data dots */}
      {[
        [3.1, 1.2], [3.1, 2.5], [2.9, 3.6], [4.2, 3.6], [5.4, 3.6],
        [4.2, 4.9], [5.4, 5.5], [3.1, 5.3], [1.2, 3.1], [5.4, 4.3],
      ].map(([dx, dy], i) => (
        <rect
          key={i}
          x={x + pad + dx * cell}
          y={y + pad + dy * cell}
          width={cell * 0.78}
          height={cell * 0.78}
          fill="#181818"
          rx={cell * 0.1}
        />
      ))}
    </g>
  );
}

function renderElement(el: TemplateElement, tplId: string) {
  const key = `${tplId}-${el.id}`;
  if (el.type === 'shape') {
    const dash = el.strokeDashArray?.join(' ');
    if (el.shape === 'circle') {
      const r = Math.min(el.width, el.height) / 2;
      return (
        <circle
          key={key}
          cx={el.x + r}
          cy={el.y + r}
          r={r}
          fill={el.fill ?? 'none'}
          stroke={el.stroke}
          strokeWidth={el.strokeWidth ?? 0}
          strokeDasharray={dash}
          opacity={el.opacity ?? 1}
        />
      );
    }
    if (el.shape === 'ellipse') {
      return (
        <ellipse
          key={key}
          cx={el.x + el.width / 2}
          cy={el.y + el.height / 2}
          rx={el.width / 2}
          ry={el.height / 2}
          fill={el.fill ?? 'none'}
          stroke={el.stroke}
          strokeWidth={el.strokeWidth ?? 0}
          opacity={el.opacity ?? 1}
        />
      );
    }
    return (
      <rect
        key={key}
        x={el.x}
        y={el.y}
        width={el.width}
        height={el.height}
        rx={el.rx ?? 0}
        fill={el.fill ?? 'none'}
        stroke={el.stroke}
        strokeWidth={el.strokeWidth ?? 0}
        strokeDasharray={dash}
        opacity={el.opacity ?? 1}
      />
    );
  }

  if (el.type === 'sticker' || el.type === 'decoration') {
    const asset = getVectorAsset(el.assetId);
    if (!asset) return null;
    return (
      <image
        key={key}
        href={getVectorAssetSrc(asset)}
        x={el.x}
        y={el.y}
        width={el.width}
        height={el.height}
        preserveAspectRatio="xMidYMid meet"
        opacity={el.opacity ?? 1}
      />
    );
  }

  if (el.type === 'image') {
    const clipId = `clip-${key}`;
    if (el.src) {
      return (
        <g key={key}>
          <defs>
            <clipPath id={clipId}>
              {el.clipShape === 'circle' ? (
                <circle cx={el.x + el.width / 2} cy={el.y + el.height / 2} r={Math.min(el.width, el.height) / 2} />
              ) : (
                <rect x={el.x} y={el.y} width={el.width} height={el.height} rx={el.clipShape === 'rounded' ? el.rx ?? 24 : 0} />
              )}
            </clipPath>
          </defs>
          <image
            href={el.src}
            x={el.x}
            y={el.y}
            width={el.width}
            height={el.height}
            preserveAspectRatio="xMidYMin slice"
            clipPath={`url(#${clipId})`}
          />
        </g>
      );
    }
    return (
      <g key={key}>
        {el.clipShape === 'circle' ? (
          <circle cx={el.x + el.width / 2} cy={el.y + el.height / 2} r={Math.min(el.width, el.height) / 2} fill="#F3EAE0" />
        ) : (
          <rect x={el.x} y={el.y} width={el.width} height={el.height} rx={el.clipShape === 'rounded' ? el.rx ?? 24 : 0} fill="#F3EAE0" />
        )}
        <circle cx={el.x + el.width / 2} cy={el.y + el.height * 0.42} r={Math.min(el.width, el.height) * 0.14} fill="#D5C7B6" />
        <ellipse cx={el.x + el.width / 2} cy={el.y + el.height * 0.72} rx={el.width * 0.24} ry={el.height * 0.14} fill="#D5C7B6" />
      </g>
    );
  }

  if (el.type === 'qr') {
    return (
      <g key={key}>
        {renderQrPlaceholder(el.x, el.y, el.size, el.borderColor, el.borderWidth, el.borderRadius)}
      </g>
    );
  }

  if (el.type === 'text') {
    const lines = el.text.split('\n');
    const maxW = el.width ?? 600;
    // Rough visual wrap so long greeting text fits nicely inside preview SVG
    const wrapped: string[] = [];
    const avgChar = el.fontSize * 0.52;
    const maxChars = Math.max(10, Math.floor(maxW / avgChar));
    for (const raw of lines) {
      if (raw.length <= maxChars) {
        wrapped.push(raw);
      } else {
        const words = raw.split(' ');
        let line = '';
        for (const w of words) {
          if ((line + ' ' + w).trim().length > maxChars && line) {
            wrapped.push(line);
            line = w;
          } else {
            line = (line + ' ' + w).trim();
          }
        }
        if (line) wrapped.push(line);
      }
    }

    const anchor = el.align === 'center' ? 'middle' : el.align === 'right' ? 'end' : 'start';
    const tx = el.align === 'center' ? el.x + maxW / 2 : el.align === 'right' ? el.x + maxW : el.x;
    const lh = (el.lineHeight ?? 1.25) * el.fontSize;

    return (
      <text
        key={key}
        x={tx}
        y={el.y + el.fontSize * 0.88}
        textAnchor={anchor}
        fill={el.fill}
        fontSize={el.fontSize}
        fontFamily={(() => {
          const fam = el.fontFamily ?? 'Be Vietnam Pro';
          if (fam.includes(',')) return fam;
          if (fam === 'Baloo 2') {
            return `'Baloo 2', 'Be Vietnam Pro', system-ui, sans-serif`;
          }
          if (fam === 'Playfair Display' || fam === 'Lora') {
            return `'${fam}', 'Times New Roman', serif`;
          }
          if (fam === 'Dancing Script' || fam === 'Pacifico') {
            return `'${fam}', 'Times New Roman', cursive`;
          }
          return `'${fam}', system-ui, sans-serif`;
        })()}
        fontWeight={el.fontWeight ?? 'normal'}
        fontStyle={el.fontStyle ?? 'normal'}
        stroke={el.stroke}
        strokeWidth={el.strokeWidth ? el.strokeWidth * 0.9 : 0}
        paintOrder="stroke"
      >
        {wrapped.slice(0, 6).map((line, idx) => (
          <tspan key={idx} x={tx} dy={idx === 0 ? 0 : lh}>
            {line}
          </tspan>
        ))}
      </text>
    );
  }

  return null;
}

export const TemplateThumbnail = memo(function TemplateThumbnail({
  template,
  className,
}: TemplateThumbnailProps) {
  const uid = useId().replace(/:/g, '');
  const { catalogVersion } = useCommunity();
  void catalogVersion;
  if (template.thumbnailDataUrl) {
    return (
      <img
        src={template.thumbnailDataUrl}
        alt={template.name}
        referrerPolicy="no-referrer"
        className={className ? `object-contain ${className}` : 'object-contain'}
      />
    );
  }
  const gradId = `bg-${uid}-${template.id}`;
  const isGrad = typeof template.background !== 'string';

  return (
    <svg
      viewBox={`0 0 ${template.canvasWidth} ${template.canvasHeight}`}
      className={className}
      role="img"
      aria-label={template.name}
    >
      {isGrad && typeof template.background !== 'string' && (
        <defs>
          <linearGradient
            id={gradId}
            x1="0%"
            y1="0%"
            x2={`${Math.round(Math.cos(((template.background.angle - 90) * Math.PI) / 180) * 50 + 50)}%`}
            y2={`${Math.round(Math.sin(((template.background.angle - 90) * Math.PI) / 180) * 50 + 50)}%`}
          >
            {template.background.stops.map((s, i) => (
              <stop key={i} offset={`${Math.round(s.offset * 100)}%`} stopColor={s.color} />
            ))}
          </linearGradient>
        </defs>
      )}
      <rect
        x={0}
        y={0}
        width={template.canvasWidth}
        height={template.canvasHeight}
        fill={isGrad ? `url(#${gradId})` : (template.background as string)}
      />
      {template.elements.map((el) => renderElement(el, `${uid}-${template.id}`))}
    </svg>
  );
});
