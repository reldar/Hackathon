import { describe, expect, it } from 'vitest';
import { LEVELS } from '../../../shared/levels';
import { createInitialState, getPreviewState, simulateRun } from '../../../shared/sim';
import type { Action } from '../../../shared/types';
import { buildBoardAriaLabel } from '../boardRenderer';

const PARK_1 = LEVELS[0]!;
const PARK_1_PAR_MOVES: readonly Action[] = ['D', 'U', 'L', 'L', 'D', 'D', 'D', 'D', 'R'];

// Same computation PlayScreen uses for the planned-path trail.
const planPathFor = (moves: readonly Action[]) =>
  moves.map((_, i) => getPreviewState(PARK_1, moves, i + 1).playerPos);

describe('planned-path trail', () => {
  it('matches where the real run puts the ranger after each step', () => {
    const trail = planPathFor(PARK_1_PAR_MOVES);
    const run = simulateRun(PARK_1, PARK_1_PAR_MOVES);
    expect(trail).toEqual(run.steps.map((s) => s.playerAfter));
  });

  it('keeps going past a step where the ranger would be caught (no spoiler)', () => {
    const caught: readonly Action[] = ['D', 'D', 'L']; // Big Rex sees park #001's ranger at step 2
    expect(simulateRun(PARK_1, caught).steps).toHaveLength(2);
    expect(planPathFor(caught)).toHaveLength(3);
  });

  it('describes the trail for screen readers', () => {
    const state = createInitialState(PARK_1);
    const trail = planPathFor(PARK_1_PAR_MOVES);
    const end = trail[trail.length - 1]!;
    const label = buildBoardAriaLabel(PARK_1, state, null, false, null, trail);
    expect(label).toContain(`Planned path: 9 steps, ending at row ${end.y + 1}, column ${end.x + 1}.`);
    expect(buildBoardAriaLabel(PARK_1, state, null, false, null, [])).not.toContain('Planned path');
  });
});
