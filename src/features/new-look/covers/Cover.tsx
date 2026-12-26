// D64 (N6): the cover of a repository, drawn inline from its frozen spec. It has no id, no filter
// and no text, and it is hidden from assistive technology: the card names the repository. The
// design's soft shadow on the layer behind each edge (a blur filter per layer) is drawn as three
// strokes along the edge under the layer, wide and faint to narrow and darker: the layer covers
// their lower halves, so the shade falls only on the layer behind it, darkest at the edge. Round
// 19: the edges have no light rim line any more. Round 22: a crisper, darker shade (the design's
// blur from 0.032 to 0.02 of the height, its opacity from 0.6 to 0.78), tuned against the design's
// pixels in Chromium (38 to 41 dB PSNR over cards, the sheet and the reminder of today).
import { memo } from 'react';
import {
  COVER_GLOSS_ID,
  COVER_LIGHT_ID,
  COVER_VIGNETTE_ID,
  coverSpec,
  type CoverLayer,
  type CoverVariant,
} from './cover-art';
import { fixed } from './cover-edges';

const SHADE = '#02040a';

/** The strokes of the shade, widest first, as shares of the cover's height. */
const SHADES = [
  { width: 0.078, opacity: '0.13' },
  { width: 0.046, opacity: '0.21' },
  { width: 0.023, opacity: '0.23' },
] as const;

export interface CoverProps {
  /** The repository's full name, owner/name; a fork of yours passes its source's. */
  readonly fullName: string;
  readonly variant: CoverVariant;
  /** A fork of yours wears its source's cover, mirrored. */
  readonly mirror?: boolean;
}

interface LayerProps {
  readonly layer: CoverLayer;
  readonly shaded: boolean;
  readonly height: number;
}

function Layer({ layer, shaded, height }: LayerProps) {
  return (
    <>
      {shaded
        ? SHADES.map((shade) => (
            <path
              key={shade.opacity}
              d={layer.edge}
              fill="none"
              stroke={SHADE}
              strokeOpacity={shade.opacity}
              strokeWidth={fixed(height * shade.width)}
              strokeLinejoin="round"
            />
          ))
        : null}
      <path d={layer.area} fill={`url(#${layer.gradient})`} />
    </>
  );
}

function CoverArt({ fullName, variant, mirror = false }: CoverProps) {
  const spec = coverSpec(fullName, variant);
  const { width, height } = spec;
  return (
    <svg
      className={mirror ? 'rn-cover rn-cover-mirror' : 'rn-cover'}
      viewBox={`0 0 ${String(width)} ${String(height)}`}
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
    >
      <rect width={width} height={height} fill={`url(#${spec.sky})`} />
      {spec.layers.map((layer, index) => (
        <Layer key={layer.gradient} layer={layer} shaded={index > 0} height={height} />
      ))}
      <rect width={width} height={height} fill={`url(#${COVER_LIGHT_ID})`} />
      <rect width={width} height={height} fill={`url(#${COVER_VIGNETTE_ID})`} />
      <rect width={width} height={height} fill={`url(#${COVER_GLOSS_ID})`} />
    </svg>
  );
}

export const Cover = memo(CoverArt);
