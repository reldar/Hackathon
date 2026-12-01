/**
 * Dino Dash — Exact Shortest-Path BFS Level Solver & Schema Validator (`scripts/solver.ts`)
 *
 * Pure, zero-DOM, zero-FS module built directly on `src/shared/sim.ts` (PRD R18, §8, §9).
 * Never re-implements movement, twig, vision, caught, or win rules.
 */

import {
  createInitialState,
  getTileAt,
  isLegalMove,
  simulateRun,
  simulateStep,
  type SimulationState,
} from '../src/shared/sim';
import {
  ACTIONS,
  coordsEqual,
  DINO_KINDS,
  GRID_COLS,
  GRID_ROWS,
  isDirection,
  isInBounds,
  isTileType,
  MAX_STEPS,
  type Action,
  type Coord,
  type DinoDefinition,
  type DinoKind,
  type DinoName,
  type Grid,
  type LevelDefinition,
  type TileType,
  type WeekdayIndex,
} from '../src/shared/types';

// ---------------------------------------------------------------------------
// Public Solver & Validator Contracts
// ---------------------------------------------------------------------------

export interface SolveResult {
  readonly solvable: boolean;
  readonly par: number | null;
  readonly solution: readonly Action[] | null;
  readonly exploredStates: number;
}

export interface LevelSchemaValidationResult {
  readonly valid: boolean;
  readonly errors: string[];
  readonly level?: LevelDefinition;
}

// ---------------------------------------------------------------------------
// BFS State Encoding & Path Reconstruction
// ---------------------------------------------------------------------------

interface BfsNode {
  readonly state: SimulationState;
  readonly parentIndex: number;
  readonly action: Action | null;
}

/**
 * Encodes all causally relevant fields of `SimulationState` for BFS deduplication.
 *
 * Includes full dinosaur runtime state (`pos`, `facing`, `patrolIndex`, `alertedByTwig`)
 * alongside `(playerPos, hasBackpack)` so valid twig-turn patrol desynchronizations
 * are never falsely pruned by a naive `(playerPos, hasBackpack, step)` key.
 */
export function encodeStateKey(state: SimulationState): string {
  let key = `${state.playerPos.x},${state.playerPos.y},${state.hasBackpack ? 1 : 0}`;
  for (let i = 0; i < state.dinos.length; i += 1) {
    const dino = state.dinos[i]!;
    key += `|${dino.pos.x},${dino.pos.y},${dino.facing},${dino.patrolIndex ?? 0},${dino.alertedByTwig ? 1 : 0}`;
  }
  return key;
}

function reconstructSolution(
  queue: readonly BfsNode[],
  parentIndex: number,
  finalAction: Action,
): Action[] {
  const reversed: Action[] = [finalAction];
  let cursor = parentIndex;
  while (cursor >= 0) {
    const node = queue[cursor]!;
    if (node.action !== null) {
      reversed.push(node.action);
    }
    cursor = node.parentIndex;
  }
  reversed.reverse();
  return reversed;
}

// ---------------------------------------------------------------------------
// Exact Shortest-Path BFS Solver (PRD R18, §8)
// ---------------------------------------------------------------------------

/**
 * Finds the exact minimum-step escape plan (`par`) for `level` within `maxSteps`
 * (clamped to `0..MAX_STEPS`) using breadth-first search over `sim.ts`.
 *
 * Actions are explored in deterministic `['U', 'D', 'L', 'R', 'HIDE']` order:
 * - Cardinal moves blocked by rocks or bounds are filtered via `isLegalMove`.
 * - `'HIDE'` is always explored (waiting 1 step even off a fern can let a patrol pass).
 * - Caught states (`trace.caught !== null`) are pruned immediately.
 * - Because every step has unit cost 1, the first state with `trace.escaped === true`
 *   is guaranteed to achieve the optimal minimum `par`.
 */
export function solveLevel(
  level: LevelDefinition,
  maxSteps: number = MAX_STEPS,
): SolveResult {
  const effectiveMaxSteps = Number.isFinite(maxSteps)
    ? Math.min(Math.max(0, Math.trunc(maxSteps)), MAX_STEPS)
    : MAX_STEPS;

  if (effectiveMaxSteps < 1) {
    return {
      solvable: false,
      par: null,
      solution: null,
      exploredStates: 0,
    };
  }

  const initialState = createInitialState(level);
  const visited = new Set<string>([encodeStateKey(initialState)]);
  const queue: BfsNode[] = [
    {
      state: initialState,
      parentIndex: -1,
      action: null,
    },
  ];

  let head = 0;
  let exploredStates = 0;

  while (head < queue.length) {
    const currentIndex = head;
    const current = queue[head]!;
    head += 1;
    exploredStates += 1;

    const nextStep = current.state.step + 1;
    if (nextStep > effectiveMaxSteps) {
      continue;
    }

    for (let a = 0; a < ACTIONS.length; a += 1) {
      const action = ACTIONS[a]!;

      if (
        action !== 'HIDE' &&
        !isLegalMove(level, current.state.playerPos, action)
      ) {
        continue;
      }

      const { state: nextState, trace } = simulateStep(
        level,
        current.state,
        action,
        nextStep,
      );

      if (trace.caught !== null) {
        continue;
      }

      if (trace.escaped) {
        const solution = reconstructSolution(queue, currentIndex, action);
        const verification = simulateRun(level, solution);
        if (
          verification.escaped &&
          verification.outcome === 'escaped' &&
          verification.stepsUsed === solution.length
        ) {
          return {
            solvable: true,
            par: solution.length,
            solution,
            exploredStates,
          };
        }
        continue;
      }

      if (nextStep < effectiveMaxSteps) {
        const key = encodeStateKey(nextState);
        if (!visited.has(key)) {
          visited.add(key);
          queue.push({
            state: nextState,
            parentIndex: currentIndex,
            action,
          });
        }
      }
    }
  }

  return {
    solvable: false,
    par: null,
    solution: null,
    exploredStates,
  };
}

// ---------------------------------------------------------------------------
// Level JSON Schema & Structural Validator
// ---------------------------------------------------------------------------

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isDinoKind(value: unknown): value is DinoKind {
  return (
    typeof value === 'string' &&
    (DINO_KINDS as readonly string[]).includes(value)
  );
}

function isDinoName(value: unknown): value is DinoName {
  return value === 'Big Rex' || value === 'Dot';
}

function isWeekdayIndex(value: unknown): value is WeekdayIndex {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= 6
  );
}

function parseCoordField(
  rawCoord: unknown,
  label: string,
  errors: string[],
): Coord | null {
  if (!isPlainObject(rawCoord)) {
    errors.push(`${label} must be a coordinate object { x, y }.`);
    return null;
  }
  const { x, y } = rawCoord;
  if (
    typeof x !== 'number' ||
    typeof y !== 'number' ||
    !Number.isInteger(x) ||
    !Number.isInteger(y)
  ) {
    errors.push(`${label} must have integer x and y coordinates.`);
    return null;
  }
  const coord: Coord = { x: x === 0 ? 0 : x, y: y === 0 ? 0 : y };
  if (!isInBounds(coord)) {
    errors.push(
      `${label} (${coord.x},${coord.y}) is out of bounds for the ${GRID_COLS}x${GRID_ROWS} park grid.`,
    );
    return null;
  }
  return coord;
}

/**
 * Validates an untrusted JSON value against the `LevelDefinition` contract:
 * - 8x8 `grid` of valid `TileType` cells (`isTileType`)
 * - `start`, `backpack`, `helipad` in bounds, not `'rock'`, and matching grid tile markers
 * - `parkNumber` positive integer, `weekday` `0..6`, `par` integer `1..14`
 * - `dinos` with unique `id`, valid `kind`/`name`/`initialFacing`, and non-empty in-bounds non-rock `patrol`
 */
export function validateLevelSchema(
  raw: unknown,
): LevelSchemaValidationResult {
  const errors: string[] = [];

  if (!isPlainObject(raw)) {
    return {
      valid: false,
      errors: ['Level definition must be a JSON object.'],
    };
  }

  const rawParkNumber = raw.parkNumber;
  if (
    typeof rawParkNumber !== 'number' ||
    !Number.isInteger(rawParkNumber) ||
    rawParkNumber < 1
  ) {
    errors.push('parkNumber must be a positive integer (>= 1).');
  }

  const rawWeekday = raw.weekday;
  if (!isWeekdayIndex(rawWeekday)) {
    errors.push('weekday must be an integer between 0 (Monday) and 6 (Sunday).');
  }

  const rawPar = raw.par;
  if (
    typeof rawPar !== 'number' ||
    !Number.isInteger(rawPar) ||
    rawPar < 1 ||
    rawPar > MAX_STEPS
  ) {
    errors.push(`par must be an integer between 1 and ${MAX_STEPS}.`);
  }

  const rawIsPractice = raw.isPractice;
  if (rawIsPractice !== undefined && typeof rawIsPractice !== 'boolean') {
    errors.push('isPractice must be a boolean when provided.');
  }

  let parsedGrid: Grid | null = null;
  if (!Array.isArray(raw.grid) || raw.grid.length !== GRID_ROWS) {
    const actualRows = Array.isArray(raw.grid) ? raw.grid.length : 'non-array';
    errors.push(
      `grid must have exactly ${GRID_ROWS} rows (got ${actualRows}).`,
    );
  } else {
    const rows: TileType[][] = [];
    let gridValid = true;
    for (let y = 0; y < GRID_ROWS; y += 1) {
      const rawRow: unknown = raw.grid[y];
      if (!Array.isArray(rawRow) || rawRow.length !== GRID_COLS) {
        const actualCols = Array.isArray(rawRow)
          ? rawRow.length
          : 'non-array';
        errors.push(
          `grid[${y}] must have exactly ${GRID_COLS} columns (got ${actualCols}).`,
        );
        gridValid = false;
        continue;
      }
      const typedRow: TileType[] = [];
      for (let x = 0; x < GRID_COLS; x += 1) {
        const cell: unknown = rawRow[x];
        if (!isTileType(cell)) {
          errors.push(
            `grid[${y}][${x}] has invalid TileType ${JSON.stringify(cell)}.`,
          );
          gridValid = false;
        } else {
          typedRow.push(cell);
        }
      }
      rows.push(typedRow);
    }
    if (gridValid) {
      parsedGrid = rows;
    }
  }

  const startCoord = parseCoordField(raw.start, 'start', errors);
  const backpackCoord = parseCoordField(raw.backpack, 'backpack', errors);
  const helipadCoord = parseCoordField(raw.helipad, 'helipad', errors);

  if (parsedGrid !== null) {
    const checkMarkerCoord = (
      coord: Coord | null,
      fieldName: 'start' | 'backpack' | 'helipad',
    ): void => {
      if (coord === null) {
        return;
      }
      const tile = getTileAt(parsedGrid, coord);
      if (tile === 'rock') {
        errors.push(
          `${fieldName} (${coord.x},${coord.y}) cannot be placed on a 'rock' tile.`,
        );
      } else if (tile !== fieldName) {
        errors.push(
          `${fieldName} (${coord.x},${coord.y}) does not match grid tile '${tile ?? 'null'}' (expected '${fieldName}').`,
        );
      }
    };

    checkMarkerCoord(startCoord, 'start');
    checkMarkerCoord(backpackCoord, 'backpack');
    checkMarkerCoord(helipadCoord, 'helipad');

    for (let y = 0; y < GRID_ROWS; y += 1) {
      for (let x = 0; x < GRID_COLS; x += 1) {
        const cell = parsedGrid[y]![x]!;
        const here: Coord = { x, y };
        if (
          cell === 'start' &&
          startCoord !== null &&
          !coordsEqual(here, startCoord)
        ) {
          errors.push(
            `grid[${y}][${x}] has 'start' tile marker, which does not match start (${startCoord.x},${startCoord.y}).`,
          );
        } else if (
          cell === 'backpack' &&
          backpackCoord !== null &&
          !coordsEqual(here, backpackCoord)
        ) {
          errors.push(
            `grid[${y}][${x}] has 'backpack' tile marker, which does not match backpack (${backpackCoord.x},${backpackCoord.y}).`,
          );
        } else if (
          cell === 'helipad' &&
          helipadCoord !== null &&
          !coordsEqual(here, helipadCoord)
        ) {
          errors.push(
            `grid[${y}][${x}] has 'helipad' tile marker, which does not match helipad (${helipadCoord.x},${helipadCoord.y}).`,
          );
        }
      }
    }
  }

  const parsedDinos: DinoDefinition[] = [];
  if (!Array.isArray(raw.dinos)) {
    errors.push('dinos must be an array of DinoDefinition objects.');
  } else {
    const seenIds = new Set<string>();
    for (let i = 0; i < raw.dinos.length; i += 1) {
      const rawDino: unknown = raw.dinos[i];
      const prefix = `dinos[${i}]`;
      if (!isPlainObject(rawDino)) {
        errors.push(`${prefix} must be an object.`);
        continue;
      }

      const rawId = rawDino.id;
      let validId: string | null = null;
      if (typeof rawId !== 'string' || rawId.trim().length === 0) {
        errors.push(`${prefix}.id must be a non-empty string.`);
      } else if (seenIds.has(rawId)) {
        errors.push(`${prefix}.id '${rawId}' is duplicated.`);
      } else {
        seenIds.add(rawId);
        validId = rawId;
      }

      const rawKind = rawDino.kind;
      const validKind = isDinoKind(rawKind) ? rawKind : null;
      if (validKind === null) {
        errors.push(
          `${prefix}.kind must be 'trex' or 'raptor' (got ${JSON.stringify(rawKind)}).`,
        );
      }

      const rawName = rawDino.name;
      const validName = isDinoName(rawName) ? rawName : null;
      if (validName === null) {
        errors.push(
          `${prefix}.name must be 'Big Rex' or 'Dot' (got ${JSON.stringify(rawName)}).`,
        );
      } else if (validKind !== null) {
        const expectedName: DinoName =
          validKind === 'trex' ? 'Big Rex' : 'Dot';
        if (validName !== expectedName) {
          errors.push(
            `${prefix}.name '${validName}' does not match kind '${validKind}' (expected '${expectedName}').`,
          );
        }
      }

      const rawFacing = rawDino.initialFacing;
      const validFacing = isDirection(rawFacing) ? rawFacing : null;
      if (validFacing === null) {
        errors.push(
          `${prefix}.initialFacing must be 'U', 'D', 'L', or 'R' (got ${JSON.stringify(rawFacing)}).`,
        );
      }

      const patrolCoords: Coord[] = [];
      let patrolValid = true;
      if (!Array.isArray(rawDino.patrol) || rawDino.patrol.length === 0) {
        errors.push(`${prefix}.patrol must be a non-empty array of coordinates.`);
        patrolValid = false;
      } else {
        for (let j = 0; j < rawDino.patrol.length; j += 1) {
          const stepCoord = parseCoordField(
            rawDino.patrol[j],
            `${prefix}.patrol[${j}]`,
            errors,
          );
          if (stepCoord === null) {
            patrolValid = false;
            continue;
          }
          if (
            parsedGrid !== null &&
            getTileAt(parsedGrid, stepCoord) === 'rock'
          ) {
            errors.push(
              `${prefix}.patrol[${j}] (${stepCoord.x},${stepCoord.y}) cannot be on a 'rock' tile.`,
            );
            patrolValid = false;
            continue;
          }
          patrolCoords.push(stepCoord);
        }
      }

      if (
        validId !== null &&
        validKind !== null &&
        validName !== null &&
        validFacing !== null &&
        patrolValid
      ) {
        parsedDinos.push({
          id: validId,
          kind: validKind,
          name: validName,
          patrol: patrolCoords,
          initialFacing: validFacing,
        });
      }
    }
  }

  if (
    errors.length > 0 ||
    parsedGrid === null ||
    startCoord === null ||
    backpackCoord === null ||
    helipadCoord === null ||
    typeof rawParkNumber !== 'number' ||
    !isWeekdayIndex(rawWeekday) ||
    typeof rawPar !== 'number'
  ) {
    return {
      valid: false,
      errors,
    };
  }

  const validatedLevel: LevelDefinition = {
    parkNumber: rawParkNumber,
    weekday: rawWeekday,
    par: rawPar,
    grid: parsedGrid,
    start: startCoord,
    backpack: backpackCoord,
    helipad: helipadCoord,
    dinos: parsedDinos,
    ...(typeof rawIsPractice === 'boolean'
      ? { isPractice: rawIsPractice }
      : {}),
  };

  return {
    valid: true,
    errors: [],
    level: validatedLevel,
  };
}
