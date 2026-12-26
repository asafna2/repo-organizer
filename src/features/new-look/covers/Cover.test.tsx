// D64 (N6): a cover is an inline SVG, hidden from assistive technology, with no id and no filter of
// its own: every gradient it paints is drawn once per page by CoverDefs.
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { coverSpec } from './cover-art';
import { Cover } from './Cover';
import { CoverDefs } from './CoverDefs';

function referencedIds(root: Element): readonly string[] {
  return Array.from(root.querySelectorAll('[fill], [stroke]')).flatMap((element) =>
    ['fill', 'stroke']
      .map((name) => /^url\(#([\w-]+)\)$/.exec(element.getAttribute(name) ?? '')?.[1])
      .filter((id): id is string => id !== undefined),
  );
}

describe('Cover', () => {
  it('draws the cover of the repository as a decorative inline SVG', () => {
    const { container } = render(<Cover fullName="excalidraw/excalidraw" variant="card" />);
    const svg = container.querySelector('svg');

    expect(svg).not.toBeNull();
    expect(svg?.getAttribute('aria-hidden')).toBe('true');
    expect(svg?.getAttribute('focusable')).toBe('false');
    expect(svg?.getAttribute('viewBox')).toBe('0 0 320 160');
    expect(svg?.getAttribute('preserveAspectRatio')).toBe('xMidYMid slice');
    expect(svg?.classList.contains('rn-cover')).toBe(true);
  });

  it('draws each layer of the spec, with no rim line along its edge (round 19)', () => {
    const spec = coverSpec('ollama/ollama', 'sheet');
    const { container } = render(<Cover fullName="ollama/ollama" variant="sheet" />);
    const paths = Array.from(container.querySelectorAll('path'));
    const papers = paths.filter((path) => path.getAttribute('fill') !== 'none');
    const strokes = paths.filter((path) => path.getAttribute('fill') === 'none');

    expect(papers.map((path) => path.getAttribute('d'))).toEqual(spec.layers.map((l) => l.area));
    // Only the shade on the layer behind each edge is stroked: three strokes per layer but the first.
    expect(strokes).toHaveLength((spec.layers.length - 1) * 3);
    expect(strokes.every((path) => path.getAttribute('stroke') === '#02040a')).toBe(true);
  });

  it('draws a crisp, dark shade: narrower strokes darker, dark at the edge (round 22)', () => {
    const spec = coverSpec('ollama/ollama', 'card');
    const { container } = render(<Cover fullName="ollama/ollama" variant="card" />);
    const shade = Array.from(container.querySelectorAll('path[fill="none"]'))
      .slice(0, 3)
      .map((path) => ({
        width: Number(path.getAttribute('stroke-width')) / spec.height,
        opacity: Number(path.getAttribute('stroke-opacity')),
      }));
    const atEdge = 1 - shade.reduce((clear, stroke) => clear * (1 - stroke.opacity), 1);

    expect(shade.map((stroke) => stroke.width)).toEqual(
      [...shade.map((stroke) => stroke.width)].sort((a, b) => b - a),
    );
    expect(shade.map((stroke) => stroke.opacity)).toEqual(
      [...shade.map((stroke) => stroke.opacity)].sort((a, b) => a - b),
    );
    // Half the widest stroke shows above the edge: at most 4% of the cover's height.
    expect(shade[0]?.width).toBeLessThanOrEqual(0.08);
    expect(atEdge).toBeGreaterThanOrEqual(0.45);
  });

  it('has no id and no filter of its own, and no text', () => {
    const { container } = render(<Cover fullName="vercel/next.js" variant="due" />);

    expect(container.querySelectorAll('[id]')).toHaveLength(0);
    expect(container.querySelectorAll('filter, [filter]')).toHaveLength(0);
    expect(container.textContent).toBe('');
  });

  it('mirrors the cover of the source for a fork, when asked', () => {
    const { container } = render(<Cover fullName="excalidraw/excalidraw" variant="card" mirror />);
    expect(container.querySelector('svg')?.classList.contains('rn-cover-mirror')).toBe(true);
  });

  it('paints only gradients that the shared defs draw', () => {
    const { container } = render(
      <>
        <CoverDefs />
        <Cover fullName="excalidraw/excalidraw" variant="card" />
        <Cover fullName="ollama/ollama" variant="due" />
        <Cover fullName="x/y" variant="banner" />
      </>,
    );
    const defs = container.querySelector('svg.rn-cover-defs');
    const ids = new Set(Array.from(defs?.querySelectorAll('[id]') ?? [], (element) => element.id));
    const covers = Array.from(container.querySelectorAll('svg.rn-cover'));

    expect(covers).toHaveLength(3);
    covers.forEach((cover) => {
      const used = referencedIds(cover);
      expect(used.length).toBeGreaterThan(4);
      used.forEach((id) => {
        expect(ids.has(id), id).toBe(true);
      });
    });
  });
});

describe('CoverDefs', () => {
  it('draws every shared gradient once, out of sight but rendered', () => {
    const { container } = render(<CoverDefs />);
    const svg = container.querySelector('svg');
    const ids = Array.from(container.querySelectorAll('[id]'), (element) => element.id);

    expect(svg?.getAttribute('aria-hidden')).toBe('true');
    expect(svg?.getAttribute('width')).toBe('0');
    expect(svg?.getAttribute('height')).toBe('0');
    expect(svg?.getAttribute('style') ?? '').not.toMatch(/display:\s*none/);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every((id) => id.startsWith('rn-cover-'))).toBe(true);
  });
});
