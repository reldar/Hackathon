/**
 * Dino Dash — Deterministic Shared Simulation Engine (`src/shared/sim.ts`)
 *
 * Pure, zero-DOM TypeScript engine shared identically by `src/client`, `src/server`,
 * and `scripts/solver.ts` (PRD R1–R8, R11, N3, N4).
 *
 * Invariants:
 * - Zero browser (`window`, `document`) or server/Node imports (`tsconfig.shared.json`: ES2023 only).
 * - 100% pure and deterministic: no randomness, clocks, or input mutation.
 * - Exact R3 step resolution order:
 *   1. Player action (move or Hide; blocked by rocks and 8x8 bounds; backpack pickup)
 *   2. Twig noise (stepping onto a twig alerts dinos within Manhattan radius <= 2 to face twig & hold tile)
 *   3. Dinosaurs move along fixed cyclic patrols; recompute rock-occluded vision tiles
 *   4. Caught check (`same_tile` -> `head_on_swap` -> `cone` when `!isHidden`)
 *   5. Win check (`!caught && hasBackpack && on helipad`, within `<= MAX_STEPS`)
 */

import {
  coordsEqual,
  isDirection,
  isInBounds,
  MAX_STEPS,
  TWIG_ALERT_RADIUS,
  type Action,
  type CaughtDetails,
  type Coord,
  type DinoDefinition,
  type DinoKind,
  type DinoRuntimeState,
  type Direction,
  type Grid,
  type LevelDefinition,
  type SimulationResult,
  type StepTrace,
  type TileType,
} from './types';

// ---------------------------------------------------------------------------
// State & Output Contracts
// ---------------------------------------------------------------------------

export interface SimulationState {
  readonly step: number;
  readonly playerPos: Coord;
  readonly playerFacing: Direction;
  readonly hasBackpack: boolean;
  readonly isHidden: boolean;
  readonly dinos: readonly DinoRuntimeState[];
}

export interface SimulateStepResult {
  readonly state: SimulationState;
  readonly trace: StepTrace;
}

/**
 * Non-spoiler ghost preview state at a timeline step (R11, BG §9.5).
 * Deliberately omits `caught`, `escaped`, and any "you'd be seen" flags.
 */
export interface PreviewState {
  readonly step: number;
  readonly totalSteps: number;
  readonly playerPos: Coord;
  readonly playerFacing: Direction;
  readonly hasBackpack: boolean;
  readonly isHidden: boolean;
  readonly dinos: readonly DinoRuntimeState[];
}

// ---------------------------------------------------------------------------
// Internal Geometry Tables & Pure Helpers
// ---------------------------------------------------------------------------

interface DirectionAxes {
  readonly fx: -1 | 0 | 1;
  readonly fy: -1 | 0 | 1;
  readonly px: -1 | 0 | 1;
  readonly py: -1 | 0 | 1;
}

/**
 * Forward `(fx, fy)` and perpendicular `(-fy, fx)` unit vectors per cardinal direction.
 * Explicit integers avoid `-0` under `Object.is` comparisons.
 */
const DIRECTION_AXES: Readonly<Record<Direction, DirectionAxes>> = {
  U: { fx: 0, fy: -1, px: 1, py: 0 },
  D: { fx: 0, fy: 1, px: -1, py: 0 },
  L: { fx: -1, fy: 0, px: 0, py: -1 },
  R: { fx: 1, fy: 0, px: 0, py: 1 },
};

function normalizeZero(n: number): number {
  return n === 0 ? 0 : n;
}

function cloneCoord(coord: Coord): Coord {
  return {
    x: normalizeZero(coord.x),
    y: normalizeZero(coord.y),
  };
}

function cloneDinoState(
  dino: DinoRuntimeState,
  patrolIndex: number,
): DinoRuntimeState {
  return {
    id: dino.id,
    kind: dino.kind,
    name: dino.name,
    pos: cloneCoord(dino.pos),
    facing: dino.facing,
    patrolIndex,
    alertedByTwig: dino.alertedByTwig,
    visionTiles: dino.visionTiles.map(cloneCoord),
  };
}

function resolvePatrolIndex(
  dinoState: DinoRuntimeState,
  dinoDef: DinoDefinition,
): number {
  const len = dinoDef.patrol.length;
  if (len <= 1) {
    return 0;
  }
  if (
    typeof dinoState.patrolIndex === 'number' &&
    Number.isInteger(dinoState.patrolIndex) &&
    dinoState.patrolIndex >= 0 &&
    dinoState.patrolIndex < len
  ) {
    return dinoState.patrolIndex;
  }
  const foundIndex = dinoDef.patrol.findIndex((coord) =>
    coordsEqual(coord, dinoState.pos),
  );
  return foundIndex >= 0 ? foundIndex : 0;
}

// ---------------------------------------------------------------------------
// Public Grid, Movement & Vision Primitives (R1, R2, R6, R7)
// ---------------------------------------------------------------------------

/** Manhattan (`L1`) tile distance `|a.x - b.x| + |a.y - b.y|`. */
export function manhattanDistance(a: Coord, b: Coord): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

/**
 * Chooses the primary cardinal direction from `from` toward `to`:
 * `'R'/'L'` when `|dx| >= |dy|`, else `'D'/'U'`; returns `fallback` when `from` equals `to`.
 */
export function directionToward(
  from: Coord,
  to: Coord,
  fallback: Direction = 'R',
): Direction {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (dx === 0 && dy === 0) {
    return fallback;
  }
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx > 0 ? 'R' : 'L';
  }
  return dy > 0 ? 'D' : 'U';
}

/**
 * Returns the `TileType` at `coord` on the 8x8 `grid`, or `null` when out of bounds.
 */
export function getTileAt(grid: Grid, coord: Coord): TileType | null {
  if (!isInBounds(coord)) {
    return null;
  }
  const row = grid[coord.y];
  if (!row || coord.x >= row.length) {
    return null;
  }
  return row[coord.x] ?? null;
}

/**
 * Returns the adjacent coordinate one tile in direction `dir` (`U`: y-1, `D`: y+1, `L`: x-1, `R`: x+1).
 */
export function stepCoord(coord: Coord, dir: Direction): Coord {
  const { fx, fy } = DIRECTION_AXES[dir];
  return {
    x: normalizeZero(coord.x + fx),
    y: normalizeZero(coord.y + fy),
  };
}

/**
 * Checks whether `action` is legal from `pos` on `level` (R2):
 * `'HIDE'` is always legal; `'U' | 'D' | 'L' | 'R'` is legal iff the destination is in bounds and not `'rock'`.
 */
export function isLegalMove(
  level: LevelDefinition,
  pos: Coord,
  action: Action,
): boolean {
  if (action === 'HIDE') {
    return true;
  }
  if (!isDirection(action)) {
    return false;
  }
  const next = stepCoord(pos, action);
  const tile = getTileAt(level.grid, next);
  return tile !== null && tile !== 'rock';
}

/**
 * Returns the next patrol coordinate a non-alerted dinosaur will step onto from `patrolIndex`.
 */
export function getNextDinoPatrolPos(
  dinoDef: DinoDefinition,
  patrolIndex: number,
): Coord {
  const len = dinoDef.patrol.length;
  if (len === 0) {
    return { x: 0, y: 0 };
  }
  if (len === 1) {
    return cloneCoord(dinoDef.patrol[0]!);
  }
  const normalizedIndex = ((Math.trunc(patrolIndex) % len) + len) % len;
  const nextIndex = (normalizedIndex + 1) % len;
  return cloneCoord(dinoDef.patrol[nextIndex]!);
}

/**
 * Computes rock-occluded vision tiles for a dinosaur at `pos` with `facing` (R4, R6, R7).
 * Rocks block line of sight and are never included in `visionTiles`.
 *
 * - `'trex'` (R6): 2-tile forward cone (`d1` + depth-2 `d2c`, `d2l`, `d2r`).
 *   If `d1` is out of bounds or `'rock'`, the entire cone is blocked (`[]`).
 *   Depth-2 left/right wings are also blocked when their adjacent side tile `(x+fx∓px, y+fy∓py)` is `'rock'`.
 * - `'raptor'` (R7): 8-neighbor 1-tile ring; a diagonal `(dx, dy)` is blocked when BOTH
 *   adjacent orthogonal tiles `(x+dx, y)` and `(x, y+dy)` are `'rock'`.
 */
export function computeDinoVision(
  grid: Grid,
  pos: Coord,
  facing: Direction,
  kind: DinoKind,
): readonly Coord[] {
  if (kind === 'trex') {
    const { fx, fy, px, py } = DIRECTION_AXES[facing];
    const d1 = cloneCoord({ x: pos.x + fx, y: pos.y + fy });
    const d1Tile = getTileAt(grid, d1);
    if (d1Tile === null || d1Tile === 'rock') {
      return [];
    }

    const vision: Coord[] = [d1];

    const d2c = cloneCoord({ x: pos.x + 2 * fx, y: pos.y + 2 * fy });
    const d2cTile = getTileAt(grid, d2c);
    if (d2cTile !== null && d2cTile !== 'rock') {
      vision.push(d2c);
    }

    const d2l = cloneCoord({ x: pos.x + 2 * fx - px, y: pos.y + 2 * fy - py });
    const sideL = cloneCoord({ x: pos.x + fx - px, y: pos.y + fy - py });
    const d2lTile = getTileAt(grid, d2l);
    if (
      d2lTile !== null &&
      d2lTile !== 'rock' &&
      getTileAt(grid, sideL) !== 'rock'
    ) {
      vision.push(d2l);
    }

    const d2r = cloneCoord({ x: pos.x + 2 * fx + px, y: pos.y + 2 * fy + py });
    const sideR = cloneCoord({ x: pos.x + fx + px, y: pos.y + fy + py });
    const d2rTile = getTileAt(grid, d2r);
    if (
      d2rTile !== null &&
      d2rTile !== 'rock' &&
      getTileAt(grid, sideR) !== 'rock'
    ) {
      vision.push(d2r);
    }

    return vision;
  }

  const vision: Coord[] = [];
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      if (dx === 0 && dy === 0) {
        continue;
      }
      const neighbor = cloneCoord({ x: pos.x + dx, y: pos.y + dy });
      const neighborTile = getTileAt(grid, neighbor);
      if (neighborTile === null || neighborTile === 'rock') {
        continue;
      }
      if (dx !== 0 && dy !== 0) {
        const orthXTile = getTileAt(grid, { x: pos.x + dx, y: pos.y });
        const orthYTile = getTileAt(grid, { x: pos.x, y: pos.y + dy });
        if (orthXTile === 'rock' && orthYTile === 'rock') {
          continue;
        }
      }
      vision.push(neighbor);
    }
  }

  return vision;
}

// ---------------------------------------------------------------------------
// Step-0 Initialization, Single-Step Resolution, Full Run & Ghost Preview
// ---------------------------------------------------------------------------

/**
 * Creates the deterministic step-0 simulation state for `level`.
 */
export function createInitialState(level: LevelDefinition): SimulationState {
  const playerPos = cloneCoord(level.start);
  const hasBackpack = coordsEqual(playerPos, level.backpack);
  const dinos: DinoRuntimeState[] = level.dinos.map((dinoDef) => {
    const initialPos =
      dinoDef.patrol.length > 0
        ? cloneCoord(dinoDef.patrol[0]!)
        : { x: 0, y: 0 };
    const facing = dinoDef.initialFacing;
    return {
      id: dinoDef.id,
      kind: dinoDef.kind,
      name: dinoDef.name,
      pos: initialPos,
      facing,
      patrolIndex: 0,
      alertedByTwig: false,
      visionTiles: computeDinoVision(
        level.grid,
        initialPos,
        facing,
        dinoDef.kind,
      ),
    };
  });

  return {
    step: 0,
    playerPos,
    playerFacing: 'R',
    hasBackpack,
    isHidden: false,
    dinos,
  };
}

/**
 * Resolves a single step `stepNumber` (`1..MAX_STEPS`) following the exact R3 5-phase order:
 * 1. Player action -> 2. Twig noise -> 3. Dinosaurs move -> 4. Caught check -> 5. Win check.
 */
export function simulateStep(
  level: LevelDefinition,
  state: SimulationState,
  action: Action,
  stepNumber: number = state.step + 1,
): SimulateStepResult {
  const playerBefore = cloneCoord(state.playerPos);

  // Snapshot dinosaurs at start of step in deterministic `level.dinos` order.
  const dinosBefore: DinoRuntimeState[] = level.dinos.map((dinoDef, idx) => {
    const matching =
      state.dinos[idx]?.id === dinoDef.id
        ? state.dinos[idx]!
        : state.dinos.find((d) => d.id === dinoDef.id);

    if (matching) {
      const resolvedIdx = resolvePatrolIndex(matching, dinoDef);
      return cloneDinoState(matching, resolvedIdx);
    }

    const fallbackPos =
      dinoDef.patrol.length > 0
        ? cloneCoord(dinoDef.patrol[0]!)
        : { x: 0, y: 0 };
    return {
      id: dinoDef.id,
      kind: dinoDef.kind,
      name: dinoDef.name,
      pos: fallbackPos,
      facing: dinoDef.initialFacing,
      patrolIndex: 0,
      alertedByTwig: false,
      visionTiles: computeDinoVision(
        level.grid,
        fallbackPos,
        dinoDef.initialFacing,
        dinoDef.kind,
      ),
    };
  });

  // Phase 1 — Player action (R2, R5)
  let playerAfter: Coord = playerBefore;
  let playerFacing: Direction = state.playerFacing;
  let isHidden = false;

  if (action === 'HIDE') {
    playerAfter = playerBefore;
    isHidden = getTileAt(level.grid, playerAfter) === 'fern';
  } else if (isDirection(action)) {
    playerFacing = action;
    const candidate = stepCoord(playerBefore, action);
    const candidateTile = getTileAt(level.grid, candidate);
    if (candidateTile !== null && candidateTile !== 'rock') {
      playerAfter = candidate;
    }
    isHidden = false;
  }

  const pickedUpBackpack =
    !state.hasBackpack && coordsEqual(playerAfter, level.backpack);
  const hasBackpack = state.hasBackpack || pickedUpBackpack;

  // Phase 2 — Twig noise (R3)
  const triggeredTwig =
    action !== 'HIDE' &&
    !coordsEqual(playerBefore, playerAfter) &&
    getTileAt(level.grid, playerAfter) === 'twig';

  const alertedDinoIds: string[] = [];
  const twigFacingByIndex = new Map<number, Direction>();

  if (triggeredTwig) {
    for (let i = 0; i < dinosBefore.length; i += 1) {
      const dinoBefore = dinosBefore[i]!;
      if (manhattanDistance(dinoBefore.pos, playerAfter) <= TWIG_ALERT_RADIUS) {
        alertedDinoIds.push(dinoBefore.id);
        twigFacingByIndex.set(
          i,
          directionToward(dinoBefore.pos, playerAfter, dinoBefore.facing),
        );
      }
    }
  }

  // Phase 3 — Dinosaurs move & recompute vision (R3, R6, R7)
  const dinosAfter: DinoRuntimeState[] = level.dinos.map((dinoDef, i) => {
    const dinoBefore = dinosBefore[i]!;
    const currentPatrolIndex = dinoBefore.patrolIndex ?? 0;
    const alertedFacing = twigFacingByIndex.get(i);

    if (alertedFacing !== undefined) {
      const heldPos = cloneCoord(dinoBefore.pos);
      return {
        id: dinoDef.id,
        kind: dinoDef.kind,
        name: dinoDef.name,
        pos: heldPos,
        facing: alertedFacing,
        patrolIndex: currentPatrolIndex,
        alertedByTwig: true,
        visionTiles: computeDinoVision(
          level.grid,
          heldPos,
          alertedFacing,
          dinoDef.kind,
        ),
      };
    }

    if (dinoDef.patrol.length > 1) {
      const nextIndex = (currentPatrolIndex + 1) % dinoDef.patrol.length;
      const nextPos = cloneCoord(dinoDef.patrol[nextIndex]!);
      const nextFacing = !coordsEqual(nextPos, dinoBefore.pos)
        ? directionToward(dinoBefore.pos, nextPos, dinoBefore.facing)
        : dinoBefore.facing;

      return {
        id: dinoDef.id,
        kind: dinoDef.kind,
        name: dinoDef.name,
        pos: nextPos,
        facing: nextFacing,
        patrolIndex: nextIndex,
        alertedByTwig: false,
        visionTiles: computeDinoVision(
          level.grid,
          nextPos,
          nextFacing,
          dinoDef.kind,
        ),
      };
    }

    const stationaryPos = cloneCoord(dinoBefore.pos);
    const stationaryFacing = dinoBefore.alertedByTwig
      ? dinoDef.initialFacing
      : dinoBefore.facing;

    return {
      id: dinoDef.id,
      kind: dinoDef.kind,
      name: dinoDef.name,
      pos: stationaryPos,
      facing: stationaryFacing,
      patrolIndex: currentPatrolIndex,
      alertedByTwig: false,
      visionTiles: computeDinoVision(
        level.grid,
        stationaryPos,
        stationaryFacing,
        dinoDef.kind,
      ),
    };
  });

  // Phase 4 — Caught check (R4, deterministic `level.dinos` order)
  let caught: CaughtDetails | null = null;

  for (let i = 0; i < dinosAfter.length; i += 1) {
    const dinoBefore = dinosBefore[i]!;
    const dinoAfter = dinosAfter[i]!;

    if (coordsEqual(playerAfter, dinoAfter.pos)) {
      caught = {
        reason: 'same_tile',
        step: stepNumber,
        tile: cloneCoord(playerAfter),
        dinoId: dinoAfter.id,
        dinoKind: dinoAfter.kind,
        dinoName: dinoAfter.name,
      };
      break;
    }

    if (
      coordsEqual(playerBefore, dinoAfter.pos) &&
      coordsEqual(playerAfter, dinoBefore.pos)
    ) {
      caught = {
        reason: 'head_on_swap',
        step: stepNumber,
        tile: cloneCoord(playerAfter),
        dinoId: dinoAfter.id,
        dinoKind: dinoAfter.kind,
        dinoName: dinoAfter.name,
      };
      break;
    }

    if (
      !isHidden &&
      dinoAfter.visionTiles.some((visionTile) =>
        coordsEqual(visionTile, playerAfter),
      )
    ) {
      caught = {
        reason: 'cone',
        step: stepNumber,
        tile: cloneCoord(playerAfter),
        dinoId: dinoAfter.id,
        dinoKind: dinoAfter.kind,
        dinoName: dinoAfter.name,
      };
      break;
    }
  }

  // Phase 5 — Win check (R5)
  const escaped =
    caught === null &&
    hasBackpack &&
    stepNumber <= MAX_STEPS &&
    coordsEqual(playerAfter, level.helipad);

  const nextState: SimulationState = {
    step: stepNumber,
    playerPos: cloneCoord(playerAfter),
    playerFacing,
    hasBackpack,
    isHidden,
    dinos: dinosAfter,
  };

  const trace: StepTrace = {
    step: stepNumber,
    action,
    playerBefore,
    playerAfter: cloneCoord(playerAfter),
    playerFacing,
    hasBackpack,
    isHidden,
    pickedUpBackpack,
    triggeredTwig,
    alertedDinoIds,
    dinosBefore,
    dinosAfter,
    caught,
    escaped,
  };

  return { state: nextState, trace };
}

/**
 * Executes a full planned action sequence (`0..MAX_STEPS`, capped cleanly at `MAX_STEPS`)
 * against `level` and returns the deterministic `SimulationResult` + per-step trace.
 */
export function simulateRun(
  level: LevelDefinition,
  moves: readonly Action[],
): SimulationResult {
  const cappedMoves = Array.isArray(moves) ? moves.slice(0, MAX_STEPS) : [];
  let state = createInitialState(level);
  const steps: StepTrace[] = [];

  for (let i = 0; i < cappedMoves.length; i += 1) {
    const stepNumber = i + 1;
    const action = cappedMoves[i]!;
    const { state: nextState, trace } = simulateStep(
      level,
      state,
      action,
      stepNumber,
    );
    state = nextState;
    steps.push(trace);

    if (trace.caught !== null) {
      return {
        outcome: 'caught',
        escaped: false,
        stepsUsed: stepNumber,
        hasBackpack: state.hasBackpack,
        playerPos: cloneCoord(state.playerPos),
        playerFacing: state.playerFacing,
        dinos: state.dinos,
        steps,
        caught: trace.caught,
      };
    }

    if (trace.escaped) {
      return {
        outcome: 'escaped',
        escaped: true,
        stepsUsed: stepNumber,
        hasBackpack: state.hasBackpack,
        playerPos: cloneCoord(state.playerPos),
        playerFacing: state.playerFacing,
        dinos: state.dinos,
        steps,
        caught: null,
      };
    }
  }

  const outOfStepsCaught: CaughtDetails = {
    reason: 'out_of_steps',
    step: cappedMoves.length,
    tile: cloneCoord(state.playerPos),
    dinoId: null,
    dinoKind: null,
    dinoName: null,
  };

  return {
    outcome: 'caught',
    escaped: false,
    stepsUsed: cappedMoves.length,
    hasBackpack: state.hasBackpack,
    playerPos: cloneCoord(state.playerPos),
    playerFacing: state.playerFacing,
    dinos: state.dinos,
    steps,
    caught: outOfStepsCaught,
  };
}

/**
 * "Safe so far": the plan ran out before step 14 with no catch and no escape. The player can keep going
 * from here (checkpoint). The server counts it as an attempt, not as being eaten.
 */
export function isSafePartialRun(result: SimulationResult): boolean {
  return !result.escaped && result.caught?.reason === 'out_of_steps' && result.stepsUsed < MAX_STEPS;
}

/**
 * Computes the non-spoiler ghost preview state at `stepIndex` (clamped `0..Math.min(moves.length, MAX_STEPS)`)
 * for R11 / BG §9.5 timeline preview. Never halts early or leaks caught/escaped flags.
 */
export function getPreviewState(
  level: LevelDefinition,
  moves: readonly Action[],
  stepIndex: number,
): PreviewState {
  const safeMoves = Array.isArray(moves) ? moves.slice(0, MAX_STEPS) : [];
  const normalizedIndex = Number.isFinite(stepIndex)
    ? Math.trunc(stepIndex)
    : 0;
  const targetStep = Math.max(0, Math.min(normalizedIndex, safeMoves.length));

  let state = createInitialState(level);
  for (let k = 1; k <= targetStep; k += 1) {
    state = simulateStep(level, state, safeMoves[k - 1]!, k).state;
  }

  return {
    step: targetStep,
    totalSteps: safeMoves.length,
    playerPos: cloneCoord(state.playerPos),
    playerFacing: state.playerFacing,
    hasBackpack: state.hasBackpack,
    isHidden: state.isHidden,
    dinos: state.dinos,
  };
}
