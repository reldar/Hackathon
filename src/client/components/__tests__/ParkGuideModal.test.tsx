// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ParkGuideModal } from '../ParkGuideModal';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

describe('ParkGuideModal', () => {
  it('explains the dinosaurs and board features using the board sprite canvases', () => {
    act(() => root.render(<ParkGuideModal open onClose={() => {}} />));
    for (const label of ['Big Rex', 'Dot', 'Rock', 'Fern', 'Twig', 'Backpack', 'Helipad', 'Ranger start']) {
      expect(container.textContent).toContain(label);
    }
    expect(container.textContent).not.toContain('Overlapping vision');
    expect(container.querySelector('canvas[data-guide-visual="fern"]')).not.toBeNull();
    expect(container.querySelector('canvas[data-guide-visual="twig"]')).not.toBeNull();
    expect(container.querySelectorAll('.dd-guide-entry')).toHaveLength(8);
  });

  it('closes on Escape', () => {
    const onClose = vi.fn();
    act(() => root.render(<ParkGuideModal open onClose={onClose} />));
    act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })));
    expect(onClose).toHaveBeenCalledOnce();
  });
});
