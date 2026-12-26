// D64 (N6): every gradient a cover paints, drawn once per page. The covers point at these ids, so
// no cover carries gradients or ids of its own. The SVG is rendered out of sight with no size,
// never with display: none, which would stop Chrome from painting the gradients it holds.
import { memo } from 'react';
import { COVER_GRADIENTS, type CoverGradient } from './cover-art';

function Stops({ gradient }: { readonly gradient: CoverGradient }) {
  return gradient.stops.map((stop) => (
    <stop
      key={stop.offset}
      offset={stop.offset}
      stopColor={stop.color}
      {...(stop.opacity === undefined ? {} : { stopOpacity: stop.opacity })}
    />
  ));
}

function Gradient({ gradient }: { readonly gradient: CoverGradient }) {
  return gradient.radial === undefined ? (
    <linearGradient id={gradient.id} x1="0" y1="0" x2="0" y2="1">
      <Stops gradient={gradient} />
    </linearGradient>
  ) : (
    <radialGradient
      id={gradient.id}
      cx={gradient.radial.cx}
      cy={gradient.radial.cy}
      r={gradient.radial.r}
    >
      <Stops gradient={gradient} />
    </radialGradient>
  );
}

function SharedGradients() {
  return (
    <svg className="rn-cover-defs" width="0" height="0" aria-hidden="true" focusable="false">
      <defs>
        {COVER_GRADIENTS.map((gradient) => (
          <Gradient key={gradient.id} gradient={gradient} />
        ))}
      </defs>
    </svg>
  );
}

export const CoverDefs = memo(SharedGradients);
