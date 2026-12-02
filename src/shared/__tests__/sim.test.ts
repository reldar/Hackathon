import { describe, expect, it } from 'vitest';
import {
  computeDinoVision,
  createInitialState,
  directionToward,
  getNextDinoPatrolPos,
  getPreviewState,
  getTileAt,
  isLegalMove,
  manhattanDistance,
  simulateRun,
  simulateStep,
  stepCoord,
} from '../sim';
import {
  GRID_COLS,
  GRID_ROWS,
  MAX_STEPS,
  TWIG_ALERT_RADIUS,
  toCoordKey,
  type Action,
  type Coord,
  type DinoDefinition,
  type Direction,
  type Grid,
  type LevelDefinition,
  type TileType,
} from '../types';

// ---------------------------------------------------------------------------
// Pure Test Builders & Helpers (Zero DOM / Zero Node Globals)
// ---------------------------------------------------------------------------

interface TilePlacement {
  readonly coord: Coord;
  readonly tile: TileType;
}

function makeGrid(placements: readonly TilePlacement[] = []): Grid {
  const rows: TileType[][] = Array.from({ length: GRID_ROWS }, () =>
    Array.from({ length: GRID_COLS }, () => 'ground' as TileType),
  );
  for (const { coord, tile } of placements) {
    const row = rows[coord.y];
    if (row && coord.x >= 0 && coord.x < GRID_COLS) {
      row[coord.x] = tile;
    }
  }
  return rows;
}

interface MakeLevelOptions {
  readonly parkNumber?: number;
  readonly par?: number;
  readonly start?: Coord;
  readonly backpack?: Coord;
  readonly helipad?: Coord;
  readonly tiles?: readonly TilePlacement[];
  readonly dinos?: readonly DinoDefinition[];
}

function makeLevel(options: MakeLevelOptions = {}): LevelDefinition {
  const start = options.start ?? { x: 0, y: 0 };
  const backpack = options.backpack ?? { x: 7, y: 0 };
  const helipad = options.helipad ?? { x: 7, y: 7 };

  const basePlacements: TilePlacement[] = [
    { coord: start, tile: 'start' },
    { coord: backpack, tile: 'backpack' },
    { coord: helipad, tile: 'helipad' },
    ...(options.tiles ?? []),
  ];

  return {
    parkNumber: options.parkNumber ?? 1,
    weekday: 0,
    par: options.par ?? 8,
    grid: makeGrid(basePlacements),
    start,
    backpack,
    helipad,
    dinos: options.dinos ?? [],
  };
}

function makeTrex(
  id: string,
  patrol: readonly Coord[],
  initialFacing: Direction = 'R',
): DinoDefinition {
  return {
    id,
    kind: 'trex',
    name: 'Big Rex',
    patrol,
    initialFacing,
  };
}

function makeRaptor(
  id: string,
  patrol: readonly Coord[],
  initialFacing: Direction = 'L',
): DinoDefinition {
  return {
    id,
    kind: 'raptor',
    name: 'Dot',
    patrol,
    initialFacing,
  };
}

function coordKeys(coords: readonly Coord[]): string[] {
  return coords.map(toCoordKey).sort();
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object') {
    Object.freeze(value);
    for (const prop of Object.values(value as Record<string, unknown>)) {
      deepFreeze(prop);
    }
  }
  return value;
}

function assertNoNegativeZero(coord: Coord): void {
  expect(Object.is(coord.x, -0)).toBe(false);
  expect(Object.is(coord.y, -0)).toBe(false);
}

// ---------------------------------------------------------------------------
// 1. Grid & Movement Primitives (R1, R2)
// ---------------------------------------------------------------------------

describe('Grid & movement primitives (R1, R2)', () => {
  it('getTileAt reads all 7 tile types inside 0..7 and returns null out of bounds', () => {
    const level = makeLevel({
      start: { x: 0, y: 0 },
      backpack: { x: 1, y: 0 },
      helipad: { x: 2, y: 0 },
      tiles: [
        { coord: { x: 3, y: 0 }, tile: 'rock' },
        { coord: { x: 4, y: 0 }, tile: 'fern' },
        { coord: { x: 5, y: 0 }, tile: 'twig' },
      ],
    });

    expect(getTileAt(level.grid, { x: 0, y: 0 })).toBe('start');
    expect(getTileAt(level.grid, { x: 1, y: 0 })).toBe('backpack');
    expect(getTileAt(level.grid, { x: 2, y: 0 })).toBe('helipad');
    expect(getTileAt(level.grid, { x: 3, y: 0 })).toBe('rock');
    expect(getTileAt(level.grid, { x: 4, y: 0 })).toBe('fern');
    expect(getTileAt(level.grid, { x: 5, y: 0 })).toBe('twig');
    expect(getTileAt(level.grid, { x: 7, y: 7 })).toBe('ground');

    // Out-of-bounds and non-integer coordinates
    expect(getTileAt(level.grid, { x: -1, y: 0 })).toBeNull();
    expect(getTileAt(level.grid, { x: 0, y: -1 })).toBeNull();
    expect(getTileAt(level.grid, { x: 8, y: 0 })).toBeNull();
    expect(getTileAt(level.grid, { x: 0, y: 8 })).toBeNull();
    expect(getTileAt(level.grid, { x: 2.5, y: 1 })).toBeNull();
    expect(getTileAt(level.grid, { x: Number.NaN, y: 0 })).toBeNull();

    // Defensive check against malformed ragged grids
    const raggedGrid: Grid = [['ground']];
    expect(getTileAt(raggedGrid, { x: 0, y: 0 })).toBe('ground');
    expect(getTileAt(raggedGrid, { x: 1, y: 0 })).toBeNull();
    expect(getTileAt(raggedGrid, { x: 0, y: 1 })).toBeNull();
  });

  it('stepCoord advances one tile in each cardinal direction without -0 artifacts', () => {
    const origin: Coord = { x: 3, y: 3 };
    expect(stepCoord(origin, 'U')).toEqual({ x: 3, y: 2 });
    expect(stepCoord(origin, 'D')).toEqual({ x: 3, y: 4 });
    expect(stepCoord(origin, 'L')).toEqual({ x: 2, y: 3 });
    expect(stepCoord(origin, 'R')).toEqual({ x: 4, y: 3 });

    const steppedToZero = stepCoord({ x: 1, y: 1 }, 'L');
    const steppedUpToZero = stepCoord({ x: 0, y: 1 }, 'U');
    assertNoNegativeZero(steppedToZero);
    assertNoNegativeZero(steppedUpToZero);
  });

  it('manhattanDistance and directionToward compute exact L1 distances and horizontal tie-breaks', () => {
    expect(TWIG_ALERT_RADIUS).toBe(2);
    expect(manhattanDistance({ x: 3, y: 3 }, { x: 3, y: 3 })).toBe(0);
    expect(manhattanDistance({ x: 3, y: 3 }, { x: 3, y: 1 })).toBe(2);
    expect(manhattanDistance({ x: 3, y: 3 }, { x: 4, y: 4 })).toBe(2);
    expect(manhattanDistance({ x: 1, y: 2 }, { x: 5, y: 6 })).toBe(8);

    // Strictly vertical vs horizontal
    expect(directionToward({ x: 3, y: 3 }, { x: 3, y: 1 })).toBe('U');
    expect(directionToward({ x: 3, y: 3 }, { x: 3, y: 5 })).toBe('D');
    expect(directionToward({ x: 3, y: 3 }, { x: 1, y: 3 })).toBe('L');
    expect(directionToward({ x: 3, y: 3 }, { x: 6, y: 3 })).toBe('R');

    // Diagonal tie-break (|dx| === |dy|) prefers horizontal ('R' / 'L')
    expect(directionToward({ x: 3, y: 3 }, { x: 4, y: 4 })).toBe('R');
    expect(directionToward({ x: 3, y: 3 }, { x: 4, y: 2 })).toBe('R');
    expect(directionToward({ x: 3, y: 3 }, { x: 2, y: 4 })).toBe('L');
    expect(directionToward({ x: 3, y: 3 }, { x: 2, y: 2 })).toBe('L');

    // Same coordinate falls back to supplied facing
    expect(directionToward({ x: 3, y: 3 }, { x: 3, y: 3 }, 'U')).toBe('U');
  });

  it('isLegalMove enforces 0..7 bounds, rock blocking, and always-legal HIDE', () => {
    const level = makeLevel({
      start: { x: 0, y: 0 },
      backpack: { x: 2, y: 0 },
      helipad: { x: 7, y: 7 },
      tiles: [
        { coord: { x: 1, y: 0 }, tile: 'rock' },
        { coord: { x: 0, y: 1 }, tile: 'fern' },
        { coord: { x: 1, y: 1 }, tile: 'twig' },
      ],
    });

    // Top-left corner (0,0): U and L out of bounds, R blocked by rock, D legal onto fern, HIDE legal
    expect(isLegalMove(level, { x: 0, y: 0 }, 'U')).toBe(false);
    expect(isLegalMove(level, { x: 0, y: 0 }, 'L')).toBe(false);
    expect(isLegalMove(level, { x: 0, y: 0 }, 'R')).toBe(false);
    expect(isLegalMove(level, { x: 0, y: 0 }, 'D')).toBe(true);
    expect(isLegalMove(level, { x: 0, y: 0 }, 'HIDE')).toBe(true);

    // Bottom-right corner (7,7): D and R out of bounds, U and L legal, HIDE legal
    expect(isLegalMove(level, { x: 7, y: 7 }, 'D')).toBe(false);
    expect(isLegalMove(level, { x: 7, y: 7 }, 'R')).toBe(false);
    expect(isLegalMove(level, { x: 7, y: 7 }, 'U')).toBe(true);
    expect(isLegalMove(level, { x: 7, y: 7 }, 'L')).toBe(true);
    expect(isLegalMove(level, { x: 7, y: 7 }, 'HIDE')).toBe(true);

    // Walkable onto twig, backpack, start, helipad
    expect(isLegalMove(level, { x: 0, y: 1 }, 'R')).toBe(true); // -> twig (1,1)
    expect(isLegalMove(level, { x: 0, y: 1 }, 'U')).toBe(true); // -> start (0,0)
    expect(isLegalMove(level, { x: 2, y: 1 }, 'U')).toBe(true); // -> backpack (2,0)
    expect(isLegalMove(level, { x: 7, y: 6 }, 'D')).toBe(true); // -> helipad (7,7)

    // Unknown runtime action rejected safely
    expect(isLegalMove(level, { x: 3, y: 3 }, 'JUMP' as Action)).toBe(false);
  });

  it('illegal moves during simulateRun hold player on playerBefore without phasing into rocks or out of bounds', () => {
    const level = makeLevel({
      start: { x: 0, y: 0 },
      backpack: { x: 0, y: 2 },
      helipad: { x: 0, y: 3 },
      tiles: [{ coord: { x: 1, y: 0 }, tile: 'rock' }],
      dinos: [
        makeTrex(
          'rex-far',
          [
            { x: 6, y: 6 },
            { x: 6, y: 7 },
          ],
          'D',
        ),
      ],
    });

    // Step 1: 'U' (off top edge), Step 2: 'L' (off left edge), Step 3: 'R' (into rock at (1,0)),
    // Step 4..6: 'D','D','D' -> collects backpack at (0,2) and escapes on helipad (0,3).
    const result = simulateRun(level, ['U', 'L', 'R', 'D', 'D', 'D']);

    expect(result.outcome).toBe('escaped');
    expect(result.stepsUsed).toBe(6);

    // Verify steps 1..3 held position (0,0), updated facing, and still ticked dino patrol
    expect(result.steps[0]?.playerBefore).toEqual({ x: 0, y: 0 });
    expect(result.steps[0]?.playerAfter).toEqual({ x: 0, y: 0 });
    expect(result.steps[0]?.playerFacing).toBe('U');
    expect(result.steps[0]?.dinosAfter[0]?.pos).toEqual({ x: 6, y: 7 });

    expect(result.steps[1]?.playerAfter).toEqual({ x: 0, y: 0 });
    expect(result.steps[1]?.playerFacing).toBe('L');
    expect(result.steps[1]?.dinosAfter[0]?.pos).toEqual({ x: 6, y: 6 });

    expect(result.steps[2]?.playerAfter).toEqual({ x: 0, y: 0 });
    expect(result.steps[2]?.playerFacing).toBe('R');
    expect(result.steps[2]?.dinosAfter[0]?.pos).toEqual({ x: 6, y: 7 });
  });
});

// ---------------------------------------------------------------------------
// 2. Twig Noise Mechanics (R3)
// ---------------------------------------------------------------------------

describe('Twig noise mechanics (R3)', () => {
  it('alerts dinos at Manhattan distance 1 and 2 (cardinal & diagonal) and ignores dinos at distance 3', () => {
    // Player steps 'R' from (2,3) onto twig at (3,3).
    // Place rocks around (3,3) or orient so we inspect step 1 trace cleanly:
    // - d1North at (3,2): |0|+|1| = 1 -> alerted, faces 'D'
    // - d2West at (1,3):  |2|+|0| = 2 -> alerted, faces 'R'
    // - d2Diag at (4,4):  |1|+|1| = 2 -> alerted, faces 'L' (horizontal tie-break)
    // - d3North at (3,0): |0|+|3| = 3 -> NOT alerted, advances patrol (3,0)->(4,0)
    // - d3Diag at (5,4):  |2|+|1| = 3 -> NOT alerted, advances patrol (5,4)->(5,5)
    const level = makeLevel({
      start: { x: 2, y: 3 },
      backpack: { x: 0, y: 7 },
      helipad: { x: 7, y: 7 },
      tiles: [{ coord: { x: 3, y: 3 }, tile: 'twig' }],
      dinos: [
        makeTrex(
          'd1-north',
          [
            { x: 3, y: 2 },
            { x: 2, y: 2 },
          ],
          'U',
        ),
        makeTrex(
          'd2-west',
          [
            { x: 1, y: 3 },
            { x: 1, y: 2 },
          ],
          'L',
        ),
        makeRaptor(
          'd2-diag',
          [
            { x: 4, y: 4 },
            { x: 5, y: 4 },
          ],
          'U',
        ),
        makeTrex(
          'd3-north',
          [
            { x: 3, y: 0 },
            { x: 4, y: 0 },
          ],
          'U',
        ),
        makeRaptor(
          'd3-diag',
          [
            { x: 5, y: 4 },
            { x: 5, y: 5 },
          ],
          'D',
        ),
      ],
    });

    const initial = createInitialState(level);
    const { trace } = simulateStep(level, initial, 'R', 1);

    expect(trace.playerAfter).toEqual({ x: 3, y: 3 });
    expect(trace.triggeredTwig).toBe(true);
    expect(trace.alertedDinoIds).toEqual(['d1-north', 'd2-west', 'd2-diag']);

    const [d1North, d2West, d2Diag, d3North, d3Diag] = trace.dinosAfter;

    // Alerted dinos hold their current patrol tile and patrolIndex, snapping facing toward (3,3)
    expect(d1North?.pos).toEqual({ x: 3, y: 2 });
    expect(d1North?.facing).toBe('D');
    expect(d1North?.patrolIndex).toBe(0);
    expect(d1North?.alertedByTwig).toBe(true);

    expect(d2West?.pos).toEqual({ x: 1, y: 3 });
    expect(d2West?.facing).toBe('R');
    expect(d2West?.patrolIndex).toBe(0);
    expect(d2West?.alertedByTwig).toBe(true);

    expect(d2Diag?.pos).toEqual({ x: 4, y: 4 });
    expect(d2Diag?.facing).toBe('L');
    expect(d2Diag?.patrolIndex).toBe(0);
    expect(d2Diag?.alertedByTwig).toBe(true);

    // Distance-3 dinos are unaffected and advance along their patrols
    expect(d3North?.pos).toEqual({ x: 4, y: 0 });
    expect(d3North?.facing).toBe('R');
    expect(d3North?.patrolIndex).toBe(1);
    expect(d3North?.alertedByTwig).toBe(false);

    expect(d3Diag?.pos).toEqual({ x: 5, y: 5 });
    expect(d3Diag?.facing).toBe('D');
    expect(d3Diag?.patrolIndex).toBe(1);
    expect(d3Diag?.alertedByTwig).toBe(false);
  });

  it('applies horizontal tie-break across all 4 diagonal d=2 twig positions', () => {
    // Player steps 'D' from (3,2) onto twig at (3,3).
    // Four stationary T-Rexes sit at the 4 diagonal corners around (3,3):
    // NW (2,2) -> dx=+1, dy=+1 -> 'R'
    // NE (4,2) -> dx=-1, dy=+1 -> 'L'
    // SW (2,4) -> dx=+1, dy=-1 -> 'R'
    // SE (4,4) -> dx=-1, dy=-1 -> 'L'
    const level = makeLevel({
      start: { x: 3, y: 2 },
      backpack: { x: 0, y: 7 },
      helipad: { x: 7, y: 7 },
      tiles: [{ coord: { x: 3, y: 3 }, tile: 'twig' }],
      dinos: [
        makeTrex('nw', [{ x: 2, y: 2 }], 'U'),
        makeTrex('ne', [{ x: 4, y: 2 }], 'U'),
        makeTrex('sw', [{ x: 2, y: 4 }], 'D'),
        makeTrex('se', [{ x: 4, y: 4 }], 'D'),
      ],
    });

    const step1 = simulateStep(level, createInitialState(level), 'D', 1);
    expect(step1.trace.triggeredTwig).toBe(true);
    expect(step1.trace.dinosAfter.map((d) => d.facing)).toEqual([
      'R',
      'L',
      'R',
      'L',
    ]);
    // None of those horizontal cones contains (3,3), so player survives step 1!
    expect(step1.trace.caught).toBeNull();
  });

  it('resumes normal patrol on the next step and restores initialFacing for stationary 1-tile dinos', () => {
    // Twig at (3,3), rock at (3,2) so T-Rex at (3,1) facing 'U' gets alerted to face 'D'
    // on step 1 without seeing through the rock at (3,2)!
    // Also a multi-tile patrol T-Rex at (5,3) patrolling [(5,3), (5,2), (5,1)], shielded by rock at (4,3).
    const level = makeLevel({
      start: { x: 3, y: 4 },
      backpack: { x: 0, y: 7 },
      helipad: { x: 7, y: 7 },
      tiles: [
        { coord: { x: 3, y: 3 }, tile: 'twig' },
        { coord: { x: 3, y: 2 }, tile: 'rock' },
        { coord: { x: 4, y: 3 }, tile: 'rock' },
      ],
      dinos: [
        makeTrex('stationary-rex', [{ x: 3, y: 1 }], 'L'),
        makeTrex(
          'patrol-rex',
          [
            { x: 5, y: 3 },
            { x: 5, y: 2 },
            { x: 5, y: 1 },
          ],
          'U',
        ),
      ],
    });

    // Step 1: player steps 'U' onto twig (3,3) -> both dinos (d=2) turn toward twig & hold tile
    const s1 = simulateStep(level, createInitialState(level), 'U', 1);
    expect(s1.trace.triggeredTwig).toBe(true);
    expect(s1.trace.caught).toBeNull(); // rocks at (3,2) and (4,3) block both d1 cones!

    expect(s1.state.dinos[0]?.pos).toEqual({ x: 3, y: 1 });
    expect(s1.state.dinos[0]?.facing).toBe('D');
    expect(s1.state.dinos[0]?.alertedByTwig).toBe(true);

    expect(s1.state.dinos[1]?.pos).toEqual({ x: 5, y: 3 });
    expect(s1.state.dinos[1]?.facing).toBe('L');
    expect(s1.state.dinos[1]?.patrolIndex).toBe(0);
    expect(s1.state.dinos[1]?.alertedByTwig).toBe(true);

    // Step 2: player steps 'D' back to (3,4) (no twig) ->
    // stationary-rex restores initialFacing 'L'; patrol-rex advances 0 -> 1 ((5,2), facing 'U')!
    const s2 = simulateStep(level, s1.state, 'D', 2);
    expect(s2.trace.triggeredTwig).toBe(false);
    expect(s2.trace.alertedDinoIds).toEqual([]);

    expect(s2.state.dinos[0]?.pos).toEqual({ x: 3, y: 1 });
    expect(s2.state.dinos[0]?.facing).toBe('L');
    expect(s2.state.dinos[0]?.alertedByTwig).toBe(false);

    expect(s2.state.dinos[1]?.pos).toEqual({ x: 5, y: 2 });
    expect(s2.state.dinos[1]?.facing).toBe('U');
    expect(s2.state.dinos[1]?.patrolIndex).toBe(1);
    expect(s2.state.dinos[1]?.alertedByTwig).toBe(false);
  });

  it('does NOT re-trigger twig noise when Hiding or blocked on the same twig tile, only on stepping onto a twig', () => {
    // Player starts at (0,2), steps 'U' onto twig at (0,1).
    // (1,1) is rock so 'R' from (0,1) is blocked, and 'L' from (0,1) is out of bounds.
    // (0,0) is a second twig tile to verify stepping twig -> adjacent twig DOES trigger.
    const level = makeLevel({
      start: { x: 0, y: 2 },
      backpack: { x: 7, y: 0 },
      helipad: { x: 7, y: 7 },
      tiles: [
        { coord: { x: 0, y: 1 }, tile: 'twig' },
        { coord: { x: 0, y: 0 }, tile: 'twig' },
        { coord: { x: 1, y: 1 }, tile: 'rock' },
        { coord: { x: 1, y: 0 }, tile: 'rock' },
      ],
      dinos: [
        makeTrex(
          'rex',
          [
            { x: 2, y: 1 },
            { x: 2, y: 2 },
            { x: 2, y: 3 },
          ],
          'R',
        ),
      ],
    });

    // Step 1: step onto twig (0,1) -> triggers twig (rex at (2,1) is d=2, turns 'L', blocked by rock at (1,1))
    const s1 = simulateStep(level, createInitialState(level), 'U', 1);
    expect(s1.trace.triggeredTwig).toBe(true);
    expect(s1.trace.alertedDinoIds).toEqual(['rex']);
    expect(s1.state.dinos[0]?.pos).toEqual({ x: 2, y: 1 });

    // Step 2: HIDE on twig (0,1) -> does NOT trigger twig; rex advances to (2,2)
    const s2 = simulateStep(level, s1.state, 'HIDE', 2);
    expect(s2.trace.playerAfter).toEqual({ x: 0, y: 1 });
    expect(s2.trace.triggeredTwig).toBe(false);
    expect(s2.trace.alertedDinoIds).toEqual([]);
    expect(s2.state.dinos[0]?.pos).toEqual({ x: 2, y: 2 });

    // Step 3: blocked 'R' into rock (1,1) while still on twig (0,1) -> does NOT trigger twig; rex advances to (2,3)
    const s3 = simulateStep(level, s2.state, 'R', 3);
    expect(s3.trace.playerAfter).toEqual({ x: 0, y: 1 });
    expect(s3.trace.triggeredTwig).toBe(false);
    expect(s3.trace.alertedDinoIds).toEqual([]);
    expect(s3.state.dinos[0]?.pos).toEqual({ x: 2, y: 3 });

    // Step 4: blocked 'L' into left wall while on twig (0,1) -> does NOT trigger twig; rex wraps to (2,1)
    const s4 = simulateStep(level, s3.state, 'L', 4);
    expect(s4.trace.playerAfter).toEqual({ x: 0, y: 1 });
    expect(s4.trace.triggeredTwig).toBe(false);
    expect(s4.state.dinos[0]?.pos).toEqual({ x: 2, y: 1 });

    // Step 5: step 'U' onto adjacent twig (0,0) -> new tile IS a twig (d=3 from (2,1), so triggeredTwig true, 0 dinos in range)
    const s5 = simulateStep(level, s4.state, 'U', 5);
    expect(s5.trace.playerAfter).toEqual({ x: 0, y: 0 });
    expect(s5.trace.triggeredTwig).toBe(true);
    expect(s5.trace.alertedDinoIds).toEqual([]);
  });

  it('evaluates twig noise BEFORE dinosaur movement so an alerted T-Rex snaps cone onto the twig on the same beat', () => {
    // T-Rex starts at (3,3) facing 'U' with patrol [(3,3), (3,2)].
    // If T-Rex moved first to (3,2), twig at (3,5) would be d=3 (unalerted, player safe).
    // Under R3 order: player steps onto twig (3,5) -> T-Rex at (3,3) is d=2 -> snaps 'D' on (3,3)
    // -> cone covers (3,4), (3,5), (4,5), (2,5) -> catches player on (3,5) via 'cone'!
    const level = makeLevel({
      start: { x: 2, y: 5 },
      backpack: { x: 0, y: 0 },
      helipad: { x: 7, y: 7 },
      tiles: [{ coord: { x: 3, y: 5 }, tile: 'twig' }],
      dinos: [
        makeTrex(
          'rex',
          [
            { x: 3, y: 3 },
            { x: 3, y: 2 },
          ],
          'U',
        ),
      ],
    });

    const result = simulateRun(level, ['R']);
    expect(result.outcome).toBe('caught');
    expect(result.stepsUsed).toBe(1);
    expect(result.caught).toEqual({
      reason: 'cone',
      step: 1,
      tile: { x: 3, y: 5 },
      dinoId: 'rex',
      dinoKind: 'trex',
      dinoName: 'Big Rex',
    });
  });
});

// ---------------------------------------------------------------------------
// 3. Dinosaur Patrols & Vision Occlusion (computeDinoVision, R4, R6, R7)
// ---------------------------------------------------------------------------

describe('Dinosaur patrols & rock-occluded vision (R4, R6, R7)', () => {
  it('computes exact 4-tile T-Rex forward cones across all 4 facings (U, D, L, R)', () => {
    const emptyGrid = makeGrid();
    const center: Coord = { x: 3, y: 3 };

    expect(coordKeys(computeDinoVision(emptyGrid, center, 'U', 'trex'))).toEqual(
      coordKeys([
        { x: 3, y: 2 }, // d1
        { x: 3, y: 1 }, // d2c
        { x: 2, y: 1 }, // d2l
        { x: 4, y: 1 }, // d2r
      ]),
    );

    expect(coordKeys(computeDinoVision(emptyGrid, center, 'D', 'trex'))).toEqual(
      coordKeys([
        { x: 3, y: 4 }, // d1
        { x: 3, y: 5 }, // d2c
        { x: 4, y: 5 }, // d2l
        { x: 2, y: 5 }, // d2r
      ]),
    );

    expect(coordKeys(computeDinoVision(emptyGrid, center, 'L', 'trex'))).toEqual(
      coordKeys([
        { x: 2, y: 3 }, // d1
        { x: 1, y: 3 }, // d2c
        { x: 1, y: 4 }, // d2l
        { x: 1, y: 2 }, // d2r
      ]),
    );

    expect(coordKeys(computeDinoVision(emptyGrid, center, 'R', 'trex'))).toEqual(
      coordKeys([
        { x: 4, y: 3 }, // d1
        { x: 5, y: 3 }, // d2c
        { x: 5, y: 2 }, // d2l
        { x: 5, y: 4 }, // d2r
      ]),
    );
  });

  it('blocks the entire T-Rex cone ([]) when d1 is a rock or out of bounds across all 4 facings', () => {
    const pos: Coord = { x: 3, y: 3 };

    expect(
      computeDinoVision(
        makeGrid([{ coord: { x: 3, y: 2 }, tile: 'rock' }]),
        pos,
        'U',
        'trex',
      ),
    ).toEqual([]);
    expect(
      computeDinoVision(
        makeGrid([{ coord: { x: 3, y: 4 }, tile: 'rock' }]),
        pos,
        'D',
        'trex',
      ),
    ).toEqual([]);
    expect(
      computeDinoVision(
        makeGrid([{ coord: { x: 2, y: 3 }, tile: 'rock' }]),
        pos,
        'L',
        'trex',
      ),
    ).toEqual([]);
    expect(
      computeDinoVision(
        makeGrid([{ coord: { x: 4, y: 3 }, tile: 'rock' }]),
        pos,
        'R',
        'trex',
      ),
    ).toEqual([]);

    // Facing off the board edge at depth 1 and depth 2
    const emptyGrid = makeGrid();
    expect(computeDinoVision(emptyGrid, { x: 7, y: 3 }, 'R', 'trex')).toEqual(
      [],
    );
    expect(computeDinoVision(emptyGrid, { x: 6, y: 3 }, 'R', 'trex')).toEqual([
      { x: 7, y: 3 },
    ]);
  });

  it('occludes individual T-Rex wings via side rocks, omits d2c rock while preserving wings, and never includes rocks', () => {
    const pos: Coord = { x: 3, y: 3 };

    // Facing 'R': d1=(4,3), d2c=(5,3), sideL=(4,2)->d2l=(5,2), sideR=(4,4)->d2r=(5,4)
    const sideLeftRockGrid = makeGrid([{ coord: { x: 4, y: 2 }, tile: 'rock' }]);
    expect(
      coordKeys(computeDinoVision(sideLeftRockGrid, pos, 'R', 'trex')),
    ).toEqual(
      coordKeys([
        { x: 4, y: 3 },
        { x: 5, y: 3 },
        { x: 5, y: 4 },
      ]),
    );

    const sideRightRockGrid = makeGrid([
      { coord: { x: 4, y: 4 }, tile: 'rock' },
    ]);
    expect(
      coordKeys(computeDinoVision(sideRightRockGrid, pos, 'R', 'trex')),
    ).toEqual(
      coordKeys([
        { x: 4, y: 3 },
        { x: 5, y: 3 },
        { x: 5, y: 2 },
      ]),
    );

    // Facing 'U': sideL=(2,2)->blocks d2l=(2,1); sideR=(4,2)->blocks d2r=(4,1)
    const bothSideRocksUpGrid = makeGrid([
      { coord: { x: 2, y: 2 }, tile: 'rock' },
      { coord: { x: 4, y: 2 }, tile: 'rock' },
    ]);
    expect(
      coordKeys(computeDinoVision(bothSideRocksUpGrid, pos, 'U', 'trex')),
    ).toEqual(
      coordKeys([
        { x: 3, y: 2 },
        { x: 3, y: 1 },
      ]),
    );

    // Rock at d2c (5,3) omits d2c while keeping d1 (4,3), d2l (5,2), and d2r (5,4)
    const d2cRockGrid = makeGrid([{ coord: { x: 5, y: 3 }, tile: 'rock' }]);
    expect(coordKeys(computeDinoVision(d2cRockGrid, pos, 'R', 'trex'))).toEqual(
      coordKeys([
        { x: 4, y: 3 },
        { x: 5, y: 2 },
        { x: 5, y: 4 },
      ]),
    );

    // Rocks placed directly on d2l and d2r are never returned in visionTiles
    const wingRocksGrid = makeGrid([
      { coord: { x: 5, y: 2 }, tile: 'rock' },
      { coord: { x: 5, y: 4 }, tile: 'rock' },
    ]);
    const wingVision = computeDinoVision(wingRocksGrid, pos, 'R', 'trex');
    expect(coordKeys(wingVision)).toEqual(
      coordKeys([
        { x: 4, y: 3 },
        { x: 5, y: 3 },
      ]),
    );
    for (const tile of wingVision) {
      expect(getTileAt(wingRocksGrid, tile)).not.toBe('rock');
    }
  });

  it('computes Raptor 8-neighbor ring, omits rocks, blocks dual-orthogonal rock pinch, and allows single-rock diagonal peek', () => {
    const emptyGrid = makeGrid();
    const center: Coord = { x: 3, y: 3 };

    const openRing = computeDinoVision(emptyGrid, center, 'U', 'raptor');
    expect(openRing).toHaveLength(8);
    expect(openRing.some((c) => c.x === 3 && c.y === 3)).toBe(false);
    // Identical 8-tile ring regardless of Raptor facing
    expect(coordKeys(openRing)).toEqual(
      coordKeys(computeDinoVision(emptyGrid, center, 'R', 'raptor')),
    );

    // Corner clipping at (0,0) -> only 3 neighbors
    expect(
      coordKeys(computeDinoVision(emptyGrid, { x: 0, y: 0 }, 'D', 'raptor')),
    ).toEqual(
      coordKeys([
        { x: 1, y: 0 },
        { x: 0, y: 1 },
        { x: 1, y: 1 },
      ]),
    );

    // Single orthogonal rock at (4,3) omits (4,3) ONLY — diagonal (4,4) and (4,2) remain visible!
    const singleOrthRock = makeGrid([{ coord: { x: 4, y: 3 }, tile: 'rock' }]);
    const singleRockVision = computeDinoVision(
      singleOrthRock,
      center,
      'R',
      'raptor',
    );
    expect(singleRockVision).toHaveLength(7);
    expect(coordKeys(singleRockVision)).not.toContain('4,3');
    expect(coordKeys(singleRockVision)).toContain('4,4');
    expect(coordKeys(singleRockVision)).toContain('4,2');

    // Dual-orthogonal rock pinch: rocks at BOTH (4,3) and (3,4) block SE diagonal (4,4),
    // while NE (4,2) and SW (2,4) each border only ONE rock and remain visible!
    const pinchedSeGrid = makeGrid([
      { coord: { x: 4, y: 3 }, tile: 'rock' },
      { coord: { x: 3, y: 4 }, tile: 'rock' },
    ]);
    const pinchedSeVision = computeDinoVision(
      pinchedSeGrid,
      center,
      'L',
      'raptor',
    );
    expect(coordKeys(pinchedSeVision)).toEqual(
      coordKeys([
        { x: 2, y: 2 },
        { x: 3, y: 2 },
        { x: 4, y: 2 },
        { x: 2, y: 3 },
        { x: 2, y: 4 },
      ]),
    );

    // Boxing all 4 orthogonal neighbors with rocks pinches all 4 diagonals too -> []
    const fullyBoxedGrid = makeGrid([
      { coord: { x: 4, y: 3 }, tile: 'rock' },
      { coord: { x: 3, y: 4 }, tile: 'rock' },
      { coord: { x: 2, y: 3 }, tile: 'rock' },
      { coord: { x: 3, y: 2 }, tile: 'rock' },
    ]);
    expect(computeDinoVision(fullyBoxedGrid, center, 'U', 'raptor')).toEqual(
      [],
    );
  });

  it('wraps cyclic patrols cleanly and updates facing on each patrol beat', () => {
    const patrol: readonly Coord[] = [
      { x: 2, y: 2 },
      { x: 3, y: 2 },
      { x: 3, y: 3 },
      { x: 2, y: 3 },
    ];
    const rexDef = makeTrex('loop-rex', patrol, 'R');

    expect(getNextDinoPatrolPos(rexDef, 0)).toEqual({ x: 3, y: 2 });
    expect(getNextDinoPatrolPos(rexDef, 1)).toEqual({ x: 3, y: 3 });
    expect(getNextDinoPatrolPos(rexDef, 2)).toEqual({ x: 2, y: 3 });
    expect(getNextDinoPatrolPos(rexDef, 3)).toEqual({ x: 2, y: 2 });
    expect(getNextDinoPatrolPos(rexDef, -1)).toEqual({ x: 2, y: 2 });
    expect(getNextDinoPatrolPos(makeTrex('empty', [], 'R'), 0)).toEqual({
      x: 0,
      y: 0,
    });
    expect(
      getNextDinoPatrolPos(makeTrex('one', [{ x: 5, y: 5 }], 'U'), 0),
    ).toEqual({ x: 5, y: 5 });

    const level = makeLevel({
      start: { x: 0, y: 7 },
      backpack: { x: 7, y: 0 },
      helipad: { x: 7, y: 7 },
      dinos: [rexDef],
    });

    const run = simulateRun(level, ['HIDE', 'HIDE', 'HIDE', 'HIDE', 'HIDE']);
    const positions = run.steps.map((s) => s.dinosAfter[0]?.pos);
    const facings = run.steps.map((s) => s.dinosAfter[0]?.facing);

    expect(positions).toEqual([
      { x: 3, y: 2 }, // step 1: idx 1
      { x: 3, y: 3 }, // step 2: idx 2
      { x: 2, y: 3 }, // step 3: idx 3
      { x: 2, y: 2 }, // step 4: wraps to idx 0
      { x: 3, y: 2 }, // step 5: idx 1
    ]);
    expect(facings).toEqual(['R', 'D', 'L', 'U', 'R']);
  });
});

// ---------------------------------------------------------------------------
// 4. Caught Rules & Priority (R4)
// ---------------------------------------------------------------------------

describe('Caught rules & deterministic priority (R4)', () => {
  it('same_tile catches the player even when using HIDE on a fern', () => {
    const fernTile: Coord = { x: 2, y: 2 };
    const level = makeLevel({
      start: fernTile,
      backpack: { x: 7, y: 0 },
      helipad: { x: 7, y: 7 },
      tiles: [{ coord: fernTile, tile: 'fern' }],
      dinos: [
        makeRaptor(
          'dot',
          [
            { x: 3, y: 2 },
            { x: 2, y: 2 },
          ],
          'L',
        ),
      ],
    });

    const result = simulateRun(level, ['HIDE']);
    expect(result.steps[0]?.isHidden).toBe(true);
    expect(result.outcome).toBe('caught');
    expect(result.caught).toEqual({
      reason: 'same_tile',
      step: 1,
      tile: { x: 2, y: 2 },
      dinoId: 'dot',
      dinoKind: 'raptor',
      dinoName: 'Dot',
    });
  });

  it('head_on_swap catches player and dino swapping tiles on the same beat, even onto a fern', () => {
    // Player at (2,2) moves 'R' onto fern at (3,2) while Big Rex at (3,2) moves 'L' onto (2,2).
    const level = makeLevel({
      start: { x: 2, y: 2 },
      backpack: { x: 7, y: 0 },
      helipad: { x: 7, y: 7 },
      tiles: [
        { coord: { x: 2, y: 2 }, tile: 'fern' },
        { coord: { x: 3, y: 2 }, tile: 'fern' },
      ],
      dinos: [
        makeTrex(
          'rex',
          [
            { x: 3, y: 2 },
            { x: 2, y: 2 },
          ],
          'L',
        ),
      ],
    });

    const result = simulateRun(level, ['R']);
    expect(result.outcome).toBe('caught');
    expect(result.caught).toEqual({
      reason: 'head_on_swap',
      step: 1,
      tile: { x: 3, y: 2 },
      dinoId: 'rex',
      dinoKind: 'trex',
      dinoName: 'Big Rex',
    });
  });

  it('allows stepping safely onto a tile vacated by a dinosaur when not swapping head-on', () => {
    // Big Rex at (2,2) moves 'D' to (2,3) facing 'D' (cone points toward y=4,5).
    // Player at (1,2) moves 'R' onto (2,2) on the same beat -> neither same_tile nor head_on_swap nor cone!
    const level = makeLevel({
      start: { x: 1, y: 2 },
      backpack: { x: 2, y: 2 },
      helipad: { x: 3, y: 2 },
      dinos: [
        makeTrex(
          'rex',
          [
            { x: 2, y: 2 },
            { x: 2, y: 3 },
            { x: 2, y: 4 },
          ],
          'D',
        ),
      ],
    });

    const result = simulateRun(level, ['R', 'R']);
    expect(result.outcome).toBe('escaped');
    expect(result.stepsUsed).toBe(2);
  });

  it('keeps player SAFE when Hiding on a fern inside T-Rex cone or Raptor ring, but catches HIDE off a fern and walking onto a fern without HIDE', () => {
    // 1) SAFE when Hiding on a fern inside BOTH a T-Rex cone AND a Raptor ring simultaneously!
    const fernPos: Coord = { x: 3, y: 3 };
    const safeFernLevel = makeLevel({
      start: fernPos,
      backpack: { x: 3, y: 3 },
      helipad: { x: 7, y: 7 },
      tiles: [{ coord: fernPos, tile: 'fern' }],
      dinos: [
        makeTrex('rex', [{ x: 1, y: 3 }], 'R'), // d2c = (3,3)
        makeRaptor('dot', [{ x: 4, y: 4 }], 'U'), // diagonal neighbor = (3,3)
      ],
    });

    const hiddenStep = simulateStep(
      safeFernLevel,
      createInitialState(safeFernLevel),
      'HIDE',
      1,
    );
    expect(hiddenStep.trace.isHidden).toBe(true);
    expect(hiddenStep.trace.caught).toBeNull();

    // 2) CAUGHT when walking onto a fern WITHOUT HIDE while inside a vision cone
    const walkOntoFernLevel = makeLevel({
      start: { x: 3, y: 2 },
      backpack: { x: 7, y: 0 },
      helipad: { x: 7, y: 7 },
      tiles: [{ coord: { x: 3, y: 3 }, tile: 'fern' }],
      dinos: [makeTrex('rex', [{ x: 1, y: 3 }], 'R')], // cone covers (2,3), (3,3), (3,2), (3,4)
    });
    const walkedRes = simulateRun(walkOntoFernLevel, ['D']);
    expect(walkedRes.steps[0]?.isHidden).toBe(false);
    expect(walkedRes.outcome).toBe('caught');
    expect(walkedRes.caught?.reason).toBe('cone');

    // 3) CAUGHT when using HIDE off a fern (ground, twig, start, backpack, helipad)
    const nonFernTiles: readonly TileType[] = [
      'ground',
      'twig',
      'start',
      'backpack',
      'helipad',
    ];
    for (const tileType of nonFernTiles) {
      const target: Coord = { x: 2, y: 3 };
      const offFernLevel = makeLevel({
        start: target,
        backpack: tileType === 'backpack' ? target : { x: 7, y: 0 },
        helipad: tileType === 'helipad' ? target : { x: 7, y: 7 },
        tiles: [{ coord: target, tile: tileType }],
        dinos: [makeRaptor('dot', [{ x: 3, y: 3 }], 'L')], // ring covers (2,3)
      });

      const res = simulateRun(offFernLevel, ['HIDE']);
      expect(res.steps[0]?.isHidden).toBe(false);
      expect(res.outcome).toBe('caught');
      expect(res.caught?.reason).toBe('cone');
      expect(res.caught?.dinoId).toBe('dot');
    }
  });

  it('enforces deterministic level.dinos check order when multiple dinosaurs catch the player on the same beat', () => {
    const rex = makeTrex('rex-1', [{ x: 1, y: 3 }], 'R'); // cone covers (2,3), (3,3)
    const dot = makeRaptor('dot-2', [{ x: 4, y: 3 }], 'L'); // ring covers (3,3)

    const rexFirstLevel = makeLevel({
      start: { x: 3, y: 2 },
      backpack: { x: 7, y: 0 },
      helipad: { x: 7, y: 7 },
      dinos: [rex, dot],
    });
    const dotFirstLevel = makeLevel({
      start: { x: 3, y: 2 },
      backpack: { x: 7, y: 0 },
      helipad: { x: 7, y: 7 },
      dinos: [dot, rex],
    });

    const resRexFirst = simulateRun(rexFirstLevel, ['D']);
    expect(resRexFirst.caught?.dinoId).toBe('rex-1');
    expect(resRexFirst.caught?.dinoName).toBe('Big Rex');

    const resDotFirst = simulateRun(dotFirstLevel, ['D']);
    expect(resDotFirst.caught?.dinoId).toBe('dot-2');
    expect(resDotFirst.caught?.dinoName).toBe('Dot');
  });
});

// ---------------------------------------------------------------------------
// 5. Win Rules, Backpack Order & Step-14 Boundaries (R5)
// ---------------------------------------------------------------------------

describe('Win rules, backpack order & step-14 boundaries (R5)', () => {
  it('does NOT win when reaching helipad without the backpack, then wins after collecting backpack and returning', () => {
    // Start (0,0) -> Helipad (1,0) -> Backpack (2,0)
    const level = makeLevel({
      start: { x: 0, y: 0 },
      helipad: { x: 1, y: 0 },
      backpack: { x: 2, y: 0 },
    });

    // Stopping on helipad WITHOUT backpack ends in out_of_steps loss
    const premature = simulateRun(level, ['R']);
    expect(premature.outcome).toBe('caught');
    expect(premature.escaped).toBe(false);
    expect(premature.hasBackpack).toBe(false);
    expect(premature.steps[0]?.escaped).toBe(false);
    expect(premature.caught).toEqual({
      reason: 'out_of_steps',
      step: 1,
      tile: { x: 1, y: 0 },
      dinoId: null,
      dinoKind: null,
      dinoName: null,
    });

    // Crossing helipad (step 1) -> picking up backpack (step 2) -> revisiting backpack via rock bounce or walking back to helipad (step 3) wins immediately and ignores trailing moves!
    const fullRun = simulateRun(level, ['R', 'R', 'L', 'L', 'D']);
    expect(fullRun.outcome).toBe('escaped');
    expect(fullRun.escaped).toBe(true);
    expect(fullRun.caught).toBeNull();
    expect(fullRun.stepsUsed).toBe(3); // Trailing ['L', 'D'] are NOT executed!
    expect(fullRun.steps).toHaveLength(3);
    expect(fullRun.playerPos).toEqual({ x: 1, y: 0 });
    expect(fullRun.steps[0]?.pickedUpBackpack).toBe(false);
    expect(fullRun.steps[1]?.pickedUpBackpack).toBe(true);
    expect(fullRun.steps[2]?.pickedUpBackpack).toBe(false);
    expect(fullRun.steps[2]?.hasBackpack).toBe(true);
  });

  it('marks pickedUpBackpack true only on the first visit to the backpack tile', () => {
    const level = makeLevel({
      start: { x: 0, y: 0 },
      backpack: { x: 1, y: 0 },
      helipad: { x: 7, y: 7 },
    });

    const res = simulateRun(level, ['R', 'L', 'R']);
    expect(res.steps[0]?.pickedUpBackpack).toBe(true);
    expect(res.steps[1]?.pickedUpBackpack).toBe(false);
    expect(res.steps[2]?.pickedUpBackpack).toBe(false);
    expect(res.hasBackpack).toBe(true);
  });

  it('prioritizes Phase 4 caught check over Phase 5 win check if caught on the helipad with the backpack', () => {
    const level = makeLevel({
      start: { x: 0, y: 0 },
      backpack: { x: 1, y: 0 },
      helipad: { x: 2, y: 0 },
      dinos: [makeTrex('helipad-guard', [{ x: 2, y: 1 }], 'U')], // d1 cone covers only (2,0); d2 is off top edge
    });

    const res = simulateRun(level, ['R', 'R']);
    expect(res.stepsUsed).toBe(2);
    expect(res.hasBackpack).toBe(true);
    expect(res.playerPos).toEqual({ x: 2, y: 0 });
    expect(res.outcome).toBe('caught');
    expect(res.escaped).toBe(false);
    expect(res.caught?.reason).toBe('cone');
    expect(res.caught?.step).toBe(2);
    expect(res.caught?.dinoId).toBe('helipad-guard');
  });

  it('allows exact step-14 escape, caps plans > 14 at MAX_STEPS = 14, and handles 0-move plans cleanly', () => {
    expect(MAX_STEPS).toBe(14);

    // Start (0,0) -> 7 'R' to backpack (7,0) -> 7 'D' to helipad (7,7) = exact 14 steps!
    const cornerLevel = makeLevel({
      start: { x: 0, y: 0 },
      backpack: { x: 7, y: 0 },
      helipad: { x: 7, y: 7 },
    });

    const exact14Moves: readonly Action[] = [
      'R',
      'R',
      'R',
      'R',
      'R',
      'R',
      'R',
      'D',
      'D',
      'D',
      'D',
      'D',
      'D',
      'D',
    ];
    const winAt14 = simulateRun(cornerLevel, exact14Moves);
    expect(winAt14.outcome).toBe('escaped');
    expect(winAt14.escaped).toBe(true);
    expect(winAt14.stepsUsed).toBe(14);
    expect(winAt14.caught).toBeNull();

    // 15-step plan ('HIDE' + 14 moves): capped at step 14 at (7,6), move 15 ignored -> out_of_steps!
    const fifteenMoves: readonly Action[] = ['HIDE', ...exact14Moves];
    const cappedLoss = simulateRun(cornerLevel, fifteenMoves);
    expect(cappedLoss.outcome).toBe('caught');
    expect(cappedLoss.escaped).toBe(false);
    expect(cappedLoss.stepsUsed).toBe(14);
    expect(cappedLoss.steps).toHaveLength(14);
    expect(cappedLoss.hasBackpack).toBe(true);
    expect(cappedLoss.playerPos).toEqual({ x: 7, y: 6 });
    expect(cappedLoss.caught).toEqual({
      reason: 'out_of_steps',
      step: 14,
      tile: { x: 7, y: 6 },
      dinoId: null,
      dinoKind: null,
      dinoName: null,
    });

    // 0-move plan returns step-0 out_of_steps at level.start
    const zeroMoves = simulateRun(cornerLevel, []);
    expect(zeroMoves.outcome).toBe('caught');
    expect(zeroMoves.escaped).toBe(false);
    expect(zeroMoves.stepsUsed).toBe(0);
    expect(zeroMoves.steps).toEqual([]);
    expect(zeroMoves.caught).toEqual({
      reason: 'out_of_steps',
      step: 0,
      tile: { x: 0, y: 0 },
      dinoId: null,
      dinoKind: null,
      dinoName: null,
    });
  });
});

// ---------------------------------------------------------------------------
// 6. Non-Spoiler Ghost Preview (getPreviewState, R11 / BG §9.5)
// ---------------------------------------------------------------------------

describe('Ghost preview (getPreviewState, R11 / BG §9.5)', () => {
  it('clamps stepIndex (< 0, 0, > moves.length, > MAX_STEPS, fractional, NaN) accurately', () => {
    const level = makeLevel({
      start: { x: 1, y: 1 },
      backpack: { x: 3, y: 1 },
      helipad: { x: 7, y: 7 },
    });
    const moves: readonly Action[] = ['R', 'R', 'D'];

    const negPreview = getPreviewState(level, moves, -5);
    expect(negPreview.step).toBe(0);
    expect(negPreview.totalSteps).toBe(3);
    expect(negPreview.playerPos).toEqual({ x: 1, y: 1 });

    const nanPreview = getPreviewState(level, moves, Number.NaN);
    expect(nanPreview.step).toBe(0);
    expect(nanPreview.playerPos).toEqual({ x: 1, y: 1 });

    const fracPreview = getPreviewState(level, moves, 2.9);
    expect(fracPreview.step).toBe(2);
    expect(fracPreview.playerPos).toEqual({ x: 3, y: 1 });
    expect(fracPreview.hasBackpack).toBe(true);

    const pastEndPreview = getPreviewState(level, moves, 99);
    expect(pastEndPreview.step).toBe(3);
    expect(pastEndPreview.totalSteps).toBe(3);
    expect(pastEndPreview.playerPos).toEqual({ x: 3, y: 2 });

    const eighteenMoves: readonly Action[] = Array.from(
      { length: 18 },
      () => 'HIDE' as Action,
    );
    const maxClamped = getPreviewState(level, eighteenMoves, 18);
    expect(maxClamped.step).toBe(MAX_STEPS);
    expect(maxClamped.totalSteps).toBe(MAX_STEPS);
  });

  it('omits caught/escaped spoiler fields and projects positions & vision cones past fatal or winning steps', () => {
    // At step 1, player walks 'R' onto (2,1), directly into Big Rex's cone (rex at (2,3) moving to (2,2) facing 'U').
    // simulateRun halts at step 1 (caught), whereas getPreviewState(level, moves, 3) MUST continue
    // projecting steps 2 and 3 without halting or exposing any caught/escaped spoiler properties!
    const level = makeLevel({
      start: { x: 1, y: 1 },
      backpack: { x: 3, y: 1 },
      helipad: { x: 4, y: 1 },
      dinos: [
        makeTrex(
          'rex',
          [
            { x: 2, y: 3 },
            { x: 2, y: 2 },
            { x: 2, y: 3 },
            { x: 2, y: 4 },
          ],
          'U',
        ),
      ],
    });

    const moves: readonly Action[] = ['R', 'R', 'R', 'D'];

    // Confirm real run halts at step 1
    const run = simulateRun(level, moves);
    expect(run.outcome).toBe('caught');
    expect(run.stepsUsed).toBe(1);

    // Ghost preview at step 4 projects all 4 steps (past step-1 catch AND step-3 helipad!)
    const preview4 = getPreviewState(level, moves, 4);
    expect(preview4.step).toBe(4);
    expect(preview4.totalSteps).toBe(4);
    expect(preview4.playerPos).toEqual({ x: 4, y: 2 });
    expect(preview4.playerFacing).toBe('D');
    expect(preview4.hasBackpack).toBe(true);
    expect(preview4.dinos[0]?.pos).toEqual({ x: 2, y: 3 });
    expect(preview4.dinos[0]?.visionTiles.length).toBeGreaterThan(0);

    // Strict BG §9.5 non-spoiler contract: zero caught/escaped/outcome fields on PreviewState
    expect('caught' in preview4).toBe(false);
    expect('escaped' in preview4).toBe(false);
    expect('outcome' in preview4).toBe(false);
    expect(Object.keys(preview4).sort()).toEqual([
      'dinos',
      'hasBackpack',
      'isHidden',
      'playerFacing',
      'playerPos',
      'step',
      'totalSteps',
    ]);
  });
});

// ---------------------------------------------------------------------------
// 7. Determinism & Input Immutability (N3, N4)
// ---------------------------------------------------------------------------

describe('Determinism & immutability invariants (N3, N4)', () => {
  it('produces identical deep-equal results across repeated runs and never mutates frozen inputs', () => {
    const frozenLevel = deepFreeze(
      makeLevel({
        parkNumber: 14,
        par: 7,
        start: { x: 1, y: 5 },
        backpack: { x: 3, y: 4 },
        helipad: { x: 6, y: 2 },
        tiles: [
          { coord: { x: 2, y: 5 }, tile: 'twig' },
          { coord: { x: 2, y: 4 }, tile: 'rock' },
          { coord: { x: 4, y: 4 }, tile: 'fern' },
        ],
        dinos: [
          makeTrex(
            'rex-a',
            [
              { x: 2, y: 3 },
              { x: 3, y: 3 },
              { x: 4, y: 3 },
            ],
            'R',
          ),
          makeRaptor(
            'dot-b',
            [
              { x: 5, y: 3 },
              { x: 5, y: 4 },
            ],
            'D',
          ),
        ],
      }),
    );

    const frozenMoves: readonly Action[] = deepFreeze([
      'R',
      'U',
      'R',
      'U',
      'R',
      'HIDE',
      'R',
      'U',
    ]);

    const levelSnapshotBefore = JSON.stringify(frozenLevel);
    const movesSnapshotBefore = JSON.stringify(frozenMoves);

    // Deep-frozen inputs will throw TypeError in strict mode if sim.ts attempts any mutation
    const runA = simulateRun(frozenLevel, frozenMoves);
    const runB = simulateRun(frozenLevel, frozenMoves);
    const previewA = getPreviewState(frozenLevel, frozenMoves, 6);
    const previewB = getPreviewState(frozenLevel, frozenMoves, 6);

    expect(runA).toEqual(runB);
    expect(JSON.stringify(runA)).toBe(JSON.stringify(runB));
    expect(previewA).toEqual(previewB);

    // Also verify frozen intermediate SimulationState in simulateStep
    const frozenStep0 = deepFreeze(createInitialState(frozenLevel));
    const step1A = simulateStep(frozenLevel, frozenStep0, 'R', 1);
    const step1B = simulateStep(frozenLevel, frozenStep0, 'R', 1);
    expect(step1A).toEqual(step1B);

    // Confirm inputs remain byte-for-byte identical
    expect(JSON.stringify(frozenLevel)).toBe(levelSnapshotBefore);
    expect(JSON.stringify(frozenMoves)).toBe(movesSnapshotBefore);

    // Mutating returned output objects cannot corrupt subsequent runs
    const mutableInit = createInitialState(frozenLevel);
    (mutableInit.playerPos as { x: number }).x = 99;
    (mutableInit.dinos[0]!.pos as { x: number }).x = 99;

    const freshInit = createInitialState(frozenLevel);
    expect(freshInit.playerPos).toEqual({ x: 1, y: 5 });
    expect(freshInit.dinos[0]?.pos).toEqual({ x: 2, y: 3 });
  });
});

describe('isSafePartialRun (checkpoint)', () => {
  it('is true only when a short plan ends with no catch and no escape', async () => {
    const { isSafePartialRun, simulateRun } = await import('../sim');
    const { LEVELS } = await import('../levels');
    const park1 = LEVELS[0]!;
    const par: Action[] = ['D', 'U', 'L', 'L', 'D', 'D', 'D', 'D', 'R'];
    const safe = simulateRun(park1, par.slice(0, 3));
    expect(isSafePartialRun(safe)).toBe(true);
    expect(isSafePartialRun(simulateRun(park1, par))).toBe(false); // escaped
    expect(isSafePartialRun(simulateRun(park1, ['D', 'D']))).toBe(false); // caught by Big Rex
    expect(isSafePartialRun({ ...safe, stepsUsed: 14 })).toBe(false); // all 14 used: out of steps
  });
});
