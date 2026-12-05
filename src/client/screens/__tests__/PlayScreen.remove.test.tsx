// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LEVELS } from '../../../shared/levels';
import { simulateRun } from '../../../shared/sim';
import type { Action, DailyStateResponse } from '../../../shared/types';
import { PlayScreen } from '../PlayScreen';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const daily: DailyStateResponse = {
  dayKey: '',
  level: { ...LEVELS[0]!, isPractice: true },
  isPractice: true,
  username: null,
  canPostComment: false,
  userProgress: {
    hasPlayedToday: false, attemptsCount: 0, catchesCount: 0, escaped: false,
    bestSteps: null, rank: null, streak: 0, attemptHistory: [], catchTiles: [],
  },
};

let container: HTMLDivElement;
let root: Root;

const button = (label: string): HTMLButtonElement => {
  const found = [...container.querySelectorAll('button')].find(
    (b) => b.getAttribute('aria-label') === label || b.textContent === label,
  );
  if (!found) throw new Error(`button not found: ${label}`);
  return found;
};
const click = (label: string) => act(() => { button(label).click(); });
const planned = () => container.querySelector('.dd-counter')?.getAttribute('aria-label');

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => { root.render(<PlayScreen daily={daily} onToast={() => {}} />); });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

describe('PlayScreen: removing a selected step', () => {
  it('keeps Undo and omits the separate timeline Delete last button', () => {
    const undo = button('Undo last step');
    expect(container.querySelector('[aria-label="Delete last move"]')).toBeNull();
    expect(undo.disabled).toBe(true);
    expect(planned()).toBe('0 of 14 steps planned');

    click('Plan step down');
    click('Plan step up');
    expect(planned()).toBe('2 of 14 steps planned');
    expect(button('Undo last step').disabled).toBe(false);

    click('Undo last step');
    expect(planned()).toBe('1 of 14 steps planned');
    expect(button('Step 1: down')).toBeTruthy();

    click('Undo last step');
    expect(planned()).toBe('0 of 14 steps planned');
    expect(button('Undo last step').disabled).toBe(true);
  });

  it('labels the in-place action Hide/Wait in controls and the timeline', () => {
    expect(button('Plan hide/wait').textContent).toContain('Hide/Wait');
    click('Plan hide/wait');
    expect(button('Step 1: hide/wait')).toBeTruthy();
    expect(container.textContent).toContain('Hide/Wait only hides you on a fern.');
  });

  it('lets the next arrow add a new step instead of overwriting another slot', () => {
    // Park #001's par path starts D U L, so these three are legal.
    click('Plan step down');
    click('Plan step up');
    click('Plan step left');
    expect(planned()).toBe('3 of 14 steps planned');

    click('Step 2: up');        // select slot 2
    click('Remove step 2');     // plan is now D L
    expect(planned()).toBe('2 of 14 steps planned');

    click('Plan step down');    // should add step 3, not replace slot 2
    expect(planned()).toBe('3 of 14 steps planned');
    expect(button('Step 2: left')).toBeTruthy(); // the step after the removed one is untouched
  });
});

describe('PlayScreen: Clear all and select mode', () => {
  const planFour = () => {
    click('Plan step down');
    click('Plan step up');
    click('Plan step left');
    click('Plan step left'); // D U L L
    expect(planned()).toBe('4 of 14 steps planned');
  };

  it('Clear all opens an "Are you sure?" pop-up; "Yes, clear" empties the plan', () => {
    planFour();
    click('Clear all');
    const dialog = container.querySelector('[role="alertdialog"]');
    expect(dialog?.getAttribute('aria-modal')).toBe('true');
    expect(dialog?.textContent).toContain('Are you sure?');
    expect(dialog?.textContent).toContain('This deletes all 4 steps in your plan.');
    expect(document.activeElement?.textContent).toBe('Keep'); // focus starts on the safe button
    expect(planned()).toBe('4 of 14 steps planned'); // nothing deleted yet
    expect(button('Plan step down').disabled).toBe(true); // paused while asking
    click('Yes, clear');
    expect(container.querySelector('[role="alertdialog"]')).toBeNull();
    expect(planned()).toBe('0 of 14 steps planned');
    click('Plan step down');
    expect(planned()).toBe('1 of 14 steps planned');
  });

  it('"Keep", Esc and tapping outside all close the pop-up and keep the plan', () => {
    planFour();
    click('Clear all');
    click('Keep');
    expect(container.querySelector('[role="alertdialog"]')).toBeNull();
    expect(planned()).toBe('4 of 14 steps planned');

    click('Clear all');
    act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
    expect(container.querySelector('[role="alertdialog"]')).toBeNull();

    click('Clear all');
    act(() => { (container.querySelector('.dd-confirm-scrim') as HTMLElement).click(); });
    expect(container.querySelector('[role="alertdialog"]')).toBeNull();
    expect(planned()).toBe('4 of 14 steps planned');
    expect(button('Plan step down').disabled).toBe(false);
  });

  it('deletes exactly the picked steps and keeps the rest in order', () => {
    planFour();
    click('Select');
    expect(button('Plan step down').disabled).toBe(true); // arrows pause while picking
    click('Step 2: up');
    click('Step 4: left');
    expect(button('Step 2: up, marked to delete').getAttribute('aria-pressed')).toBe('true');
    click('Step 4: left, marked to delete'); // untick 4
    click('Step 3: left');
    click('Delete 2 steps');
    expect(planned()).toBe('2 of 14 steps planned');
    expect(button('Step 1: down')).toBeTruthy();
    expect(button('Step 2: left')).toBeTruthy(); // old step 4 survives
    expect(button('Plan step down').disabled).toBe(false);
  });

  it('Cancel leaves the plan unchanged', () => {
    planFour();
    click('Select');
    click('Step 1: down');
    click('Cancel');
    expect(planned()).toBe('4 of 14 steps planned');
    expect(button('Step 1: down').getAttribute('aria-pressed')).toBe('false');
  });

  it('Cancel drops the step focus Select mode set, so Enter runs instead of clicking a step', () => {
    planFour();
    click('Select');
    button('Step 1: down').focus(); // what Select mode does on the next frame
    click('Cancel');
    expect(document.activeElement?.hasAttribute('data-slot-index')).toBe(false);
  });
});

describe('PlayScreen: checkpoint after a "safe so far" run', () => {
  it('Keep going returns to planning with played steps kept; editing a played step drops the checkpoint', async () => {
    const queue: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => queue.push(cb));
    vi.stubGlobal('cancelAnimationFrame', () => {});
    const safePlan: Action[] = ['D', 'U', 'L']; // start of park #001's par path: nobody sees you
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      json: async () => ({
        dayKey: '', parkNumber: 1, isPractice: true, result: simulateRun(daily.level, safePlan),
        userProgress: { ...daily.userProgress, hasPlayedToday: true, attemptsCount: 1 },
      }),
    })));

    click('Plan step down');
    click('Plan step up');
    click('Plan step left');
    click('Run');
    await act(async () => {
      queue.splice(0).forEach((cb) => cb(0));
      queue.splice(0).forEach((cb) => cb(60_000)); // play to the end
      await Promise.resolve();
    });
    await act(async () => { await Promise.resolve(); });

    expect(container.textContent).toContain('Safe so far!');
    expect(container.textContent).toContain('3 steps in and nobody saw you.');
    click('Keep going');

    expect(container.textContent).toContain('Checkpoint saved. Add steps, then press Run.');
    expect(planned()).toBe('3 of 14 steps planned');
    expect(button('Step 1: down, played')).toBeTruthy();
    expect(button('Step 3: left, played')).toBeTruthy();

    click('Plan step left'); // add step 4 after the checkpoint
    expect(planned()).toBe('4 of 14 steps planned');
    expect(button('Step 4: left')).toBeTruthy(); // new step, not played

    click('Step 1: down, played');
    click('Remove step 1'); // editing a played step drops the checkpoint
    expect([...container.querySelectorAll('button')].some((b) => b.getAttribute('aria-label')?.includes('played'))).toBe(false);
    vi.unstubAllGlobals();
  });
});

describe('PlayScreen: keyboard WASD and Space for Hide/Wait', () => {
  const press = (key: string, target: EventTarget = window) => {
    act(() => {
      target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    });
  };

  it('supports W/A/S/D for directions and Space for Hide/Wait even when an action key is focused', () => {
    // Park #001 starts at (1, 1) -> s (down), w (up), a (left), d (right) are all legal.
    press('s');
    press('w');
    press('a');
    press('d');
    const downBtn = button('Plan step down');
    downBtn.focus();
    press(' ', downBtn);

    expect(planned()).toBe('5 of 14 steps planned');
    expect(button('Step 1: down')).toBeTruthy();
    expect(button('Step 2: up')).toBeTruthy();
    expect(button('Step 3: left')).toBeTruthy();
    expect(button('Step 4: right')).toBeTruthy();
    expect(button('Step 5: hide/wait')).toBeTruthy();
  });

  it('opens Clear all on Shift+Delete and toggles Select mode on Shift+/', () => {
    press('s');
    press('w');
    expect(planned()).toBe('2 of 14 steps planned');

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: '?', code: 'Slash', shiftKey: true, bubbles: true, cancelable: true }));
    });
    expect(container.textContent).toContain('Tap the steps you want to delete.');

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: '?', code: 'Slash', shiftKey: true, bubbles: true, cancelable: true }));
    });
    expect(container.textContent).not.toContain('Tap the steps you want to delete.');

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', shiftKey: true, bubbles: true, cancelable: true }));
    });
    expect(container.textContent).toContain('Are you sure?');
    expect(document.activeElement?.textContent).toBe('Keep');
    press('d');
    expect(document.activeElement?.textContent).toBe('Yes, clear');
    press('a');
    expect(document.activeElement?.textContent).toBe('Keep');
    press('ArrowRight');
    expect(document.activeElement?.textContent).toBe('Yes, clear');
    click('Yes, clear');
    expect(planned()).toBe('0 of 14 steps planned');
  });

  it('navigates Select mode with WASD/arrows, toggles with Enter, and deletes on Backspace', () => {
    press('s');
    press('w');
    press('a');
    expect(planned()).toBe('3 of 14 steps planned');

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: '?', code: 'Slash', shiftKey: true, bubbles: true, cancelable: true }));
    });
    button('Step 1: down').focus();
    const boardLabel = () => container.querySelector('canvas')?.getAttribute('aria-label') ?? '';
    expect(boardLabel()).toContain('Previewing step 1 of 3.');
    press('d');
    expect(document.activeElement).toBe(button('Step 2: up'));
    expect(boardLabel()).toContain('Previewing step 2 of 3.');
    press('Enter');
    expect(button('Step 2: up, marked to delete')).toBeTruthy();
    press('Backspace');

    expect(planned()).toBe('2 of 14 steps planned');
    expect(button('Step 1: down')).toBeTruthy();
    expect(button('Step 2: left')).toBeTruthy();
  });
});
