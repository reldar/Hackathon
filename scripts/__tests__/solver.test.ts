import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import { createInitialState, simulateRun, simulateStep } from '../../src/shared/sim';
import {
  GRID_COLS,
  GRID_ROWS,
  type Coord,
  type DinoDefinition,
  type LevelDefinition,
  type TileType,
  type WeekdayIndex,
} from '../../src/shared/types';
import { encodeStateKey, solveLevel, validateLevelSchema } from '../solver';
import { validateLevelsDirectory } from '../validate-levels';

// ---------------------------------------------------------------------------
// ASCII Grid Builder Helper (8x8)
// Legend:
//   '.' = ground   '#' = rock     'F' = fern     'T' = twig
//   'S' = start    'B' = backpack 'H' = helipad
// ---------------------------------------------------------------------------

const CHAR_TO_TILE: Readonly<Record<string, TileType>> = {
  '.': 'ground',
  '#': 'rock',
  F: 'fern',
  T: 'twig',
  S: 'start',
  B: 'backpack',
  H: 'helipad',
};

interface BuildParkOptions {
  readonly parkNumber?: number;
  readonly weekday?: WeekdayIndex;
  readonly par?: number;
  readonly dinos?: readonly DinoDefinition[];
}

function buildParkFromAscii(
  rows: readonly string[],
  options: BuildParkOptions = {},
): LevelDefinition {
  if (rows.length !== GRID_ROWS) {
    throw new Error(`Expected ${GRID_ROWS} rows, got ${rows.length}`);
  }

  let start: Coord | null = null;
  let backpack: Coord | null = null;
  let helipad: Coord | null = null;

  const grid: TileType[][] = rows.map((rowStr, y) => {
    if (rowStr.length !== GRID_COLS) {
      throw new Error(
        `Row ${y} expected length ${GRID_COLS}, got ${rowStr.length}`,
      );
    }
    return Array.from(rowStr).map((ch, x) => {
      const tile = CHAR_TO_TILE[ch];
      if (!tile) {
        throw new Error(`Unknown ASCII tile '${ch}' at (${x},${y})`);
      }
      if (tile === 'start') start = { x, y };
      if (tile === 'backpack') backpack = { x, y };
      if (tile === 'helipad') helipad = { x, y };
      return tile;
    });
  });

  if (!start || !backpack || !helipad) {
    throw new Error('ASCII park must include S, B, and H tiles');
  }

  return {
    parkNumber: options.parkNumber ?? 1,
    weekday: options.weekday ?? 0,
    par: options.par ?? 6,
    grid,
    start,
    backpack,
    helipad,
    dinos: options.dinos ?? [],
  };
}

// ---------------------------------------------------------------------------
// 1. Shortest-Path BFS Solver Tests
// ---------------------------------------------------------------------------

describe('solveLevel — shortest-path BFS', () => {
  it('computes exact shortest path and par on an open park and matches simulateRun', () => {
    // S at (1,6) -> B at (4,6) (3 steps R) -> H at (4,3) (3 steps U) => exact par = 6
    const level = buildParkFromAscii(
      [
        '........',
        '........',
        '........',
        '....H...',
        '........',
        '........',
        '.S..B...',
        '........',
      ],
      { par: 6 },
    );

    const schemaCheck = validateLevelSchema(level);
    expect(schemaCheck.valid).toBe(true);

    const result = solveLevel(level);
    expect(result.solvable).toBe(true);
    expect(result.par).toBe(6);
    expect(result.solution).toEqual(['R', 'R', 'R', 'U', 'U', 'U']);
    expect(result.exploredStates).toBeGreaterThan(0);

    const sim = simulateRun(level, result.solution!);
    expect(sim.outcome).toBe('escaped');
    expect(sim.escaped).toBe(true);
    expect(sim.caught).toBeNull();
    expect(sim.stepsUsed).toBe(result.par);
  });

  it('detours to collect backpack first even when helipad lies directly adjacent to start', () => {
    // Helipad at (2,4) is 1 step right of Start (1,4), but Backpack is at (1,2).
    // Optimal route: U, U (grab B at (1,2)), D, D, R (reach H at (2,4)) = 5 steps
    // (or U, U, R, D, D — 'U' precedes 'R'/'D' in ['U','D','L','R','HIDE'], so U,U,D,D,R wins tie-break).
    const level = buildParkFromAscii(
      [
        '........',
        '........',
        '.B......',
        '........',
        '.SH.....',
        '........',
        '........',
        '........',
      ],
      { par: 5 },
    );

    const result = solveLevel(level);
    expect(result.solvable).toBe(true);
    expect(result.par).toBe(5);
    expect(result.solution).toEqual(['U', 'U', 'D', 'D', 'R']);

    const sim = simulateRun(level, result.solution!);
    expect(sim.escaped).toBe(true);
    expect(sim.stepsUsed).toBe(5);
  });

  it('solves a park requiring HIDE on a fern to survive a T-Rex vision cone', () => {
    // Narrow dead-end corridor on row y=2:
    //   (1,2)=S, (2,2)=F, (3,2)=., (4,2)=., with alcove (4,1)=B, (5,1)=H.
    // Big Rex patrols [(6,2), (5,2), (4,2), (3,2), (4,2), (5,2)] facing L then R:
    //   Step 1: Rex -> (5,2) L [cone (4,2),(3,2)] | Ranger -> (2,2) fern
    //   Step 2: Rex -> (4,2) L [cone (3,2),(2,2)] | Ranger HIDEs on (2,2) fern!
    //   Step 3: Rex -> (3,2) L [cone (2,2),(1,2)] | Ranger HIDEs on (2,2) fern! (Entire west corridor swept!)
    //   Step 4: Rex -> (4,2) R [cone (5,2),(6,2)] | Ranger slips behind tail -> (3,2)
    //   Step 5: Rex -> (5,2) R                    | Ranger -> (4,2)
    //   Step 6: Rex -> (6,2) R                    | Ranger -> (4,1) Backpack
    //   Step 7: Rex -> (5,2) L                    | Ranger -> (5,1) Helipad => ESCAPED!
    const fernPark = buildParkFromAscii(
      [
        '########',
        '####BH##',
        '#SF....#',
        '########',
        '########',
        '########',
        '########',
        '########',
      ],
      {
        par: 7,
        dinos: [
          {
            id: 'rex-corridor',
            kind: 'trex',
            name: 'Big Rex',
            initialFacing: 'L',
            patrol: [
              { x: 6, y: 2 },
              { x: 5, y: 2 },
              { x: 4, y: 2 },
              { x: 3, y: 2 },
              { x: 4, y: 2 },
              { x: 5, y: 2 },
            ],
          },
        ],
      },
    );

    expect(validateLevelSchema(fernPark).valid).toBe(true);

    const solved = solveLevel(fernPark);
    expect(solved.solvable).toBe(true);
    expect(solved.par).toBe(7);
    expect(solved.solution).toContain('HIDE');

    const sim = simulateRun(fernPark, solved.solution!);
    expect(sim.escaped).toBe(true);
    expect(sim.stepsUsed).toBe(7);
    expect(sim.steps.some((s) => s.action === 'HIDE' && s.isHidden)).toBe(true);

    // Proves the fern is genuinely required: replacing 'F' with '.' makes the park unsolvable.
    const withoutFern = buildParkFromAscii(
      [
        '########',
        '####BH##',
        '#S.....#',
        '########',
        '########',
        '########',
        '########',
        '########',
      ],
      {
        par: 7,
        dinos: fernPark.dinos,
      },
    );
    const unsolvableWithoutFern = solveLevel(withoutFern);
    expect(unsolvableWithoutFern.solvable).toBe(false);
    expect(unsolvableWithoutFern.par).toBeNull();
    expect(unsolvableWithoutFern.solution).toBeNull();
  });

  it('allows HIDE off a fern to wait 1 beat for a Raptor patrol to clear an intersection', () => {
    // Single-file corridor y=3 with NO ferns anywhere: (1,3)=S, (2,3)=., (3,3)=B, (4,3)=H.
    // Dot (Raptor, 8-way 1-tile ring) patrols vertically on x=3: [(3,1), (3,2), (3,5), (3,6)]?
    // Keep realistic 1-tile steps: [(3,1), (3,2), (3,1), (3,0)] where y=3..7 are blocked except corridor.
    // Step 0: Dot at (3,1)
    // Step 1: Dot -> (3,2) [ring covers (2,3), (3,3), (4,3)!].
    //         If Ranger stepped R to (2,3), caught in Raptor ring!
    //         Instead Ranger uses HIDE on 'start' (1,3) (isHidden=false, but outside ring!).
    // Step 2: Dot -> (3,1) [ring covers y=0..2 only]. Ranger -> (2,3)
    // Step 3: Dot -> (3,0) [ring covers y=0..1 only]. Ranger -> (3,3) Backpack
    // Step 4: Dot -> (3,1) [ring covers y=0..2 only]. Ranger -> (4,3) Helipad => ESCAPED in 4 steps!
    const waitOffFernPark = buildParkFromAscii(
      [
        '###.####',
        '###.####',
        '###.####',
        '#S.BH###',
        '########',
        '########',
        '########',
        '########',
      ],
      {
        par: 4,
        dinos: [
          {
            id: 'dot-crossing',
            kind: 'raptor',
            name: 'Dot',
            initialFacing: 'D',
            patrol: [
              { x: 3, y: 1 },
              { x: 3, y: 2 },
              { x: 3, y: 1 },
              { x: 3, y: 0 },
            ],
          },
        ],
      },
    );

    const solved = solveLevel(waitOffFernPark);
    expect(solved.solvable).toBe(true);
    expect(solved.par).toBe(4);
    expect(solved.solution).toEqual(['HIDE', 'R', 'R', 'R']);

    const sim = simulateRun(waitOffFernPark, solved.solution!);
    expect(sim.escaped).toBe(true);
    expect(sim.stepsUsed).toBe(4);
    expect(sim.steps[0]?.action).toBe('HIDE');
    expect(sim.steps[0]?.isHidden).toBe(false);
  });

  it('solves a twig-desync park and does NOT prune twig-altered dino states at identical (playerPos, hasBackpack, step)', () => {
    // Chokepoint at (4,2) is guarded by TWO out-of-phase T-Rexes:
    //   - rex-north patrols [(4,0), (4,1)]: covers (4,2) on EVERY ODD step (1, 3, 5, ...).
    //   - rex-south patrols [(4,3), (4,4)]: covers (4,2) on EVERY EVEN step (2, 4, 6, ...).
    // Without triggering a twig, (4,2) is covered on 100% of steps forever (waiting never helps!).
    //
    // Start room {(1,2), (2,2), (1,3)=S, (2,3)=T}:
    //   - Path A ['U', 'R'] is explored FIRST in ['U','D','L','R','HIDE'] order and reaches
    //     (2,2) at step 2 WITHOUT stepping on the twig -> doomed!
    //   - Path B ['R', 'U'] is explored SECOND: steps on twig (2,3) at step 1 (distance 2 from
    //     rex-south at (4,3), distance 5 from rex-north at (4,0)), holding rex-south on (4,3)
    //     for 1 beat (facing L into rock (3,3)), then reaches the EXACT SAME (2,2) at step 2!
    //   - Both rex-north and rex-south are now IN PHASE, leaving (4,2) wide open on step 4!
    const twigGatePark = buildParkFromAscii(
      [
        '####.###',
        '####.###',
        '#....BH#',
        '#ST#.###',
        '####.###',
        '########',
        '########',
        '########',
      ],
      {
        par: 6,
        dinos: [
          {
            id: 'rex-north',
            kind: 'trex',
            name: 'Big Rex',
            initialFacing: 'D',
            patrol: [
              { x: 4, y: 0 },
              { x: 4, y: 1 },
            ],
          },
          {
            id: 'rex-south',
            kind: 'trex',
            name: 'Big Rex',
            initialFacing: 'U',
            patrol: [
              { x: 4, y: 3 },
              { x: 4, y: 4 },
            ],
          },
        ],
      },
    );

    expect(validateLevelSchema(twigGatePark).valid).toBe(true);

    // Explicitly verify Path A ['U','R'] and Path B ['R','U'] collide on (playerPos, hasBackpack, step)
    // while `encodeStateKey` distinguishes them via `rex-south`'s twig-desynced patrol state!
    const init = createInitialState(twigGatePark);
    const pathAStep1 = simulateStep(twigGatePark, init, 'U', 1).state;
    const pathAStep2 = simulateStep(twigGatePark, pathAStep1, 'R', 2).state;

    const pathBStep1 = simulateStep(twigGatePark, init, 'R', 1).state;
    const pathBStep2 = simulateStep(twigGatePark, pathBStep1, 'U', 2).state;

    expect(pathAStep2.playerPos).toEqual({ x: 2, y: 2 });
    expect(pathBStep2.playerPos).toEqual({ x: 2, y: 2 });
    expect(pathAStep2.hasBackpack).toBe(false);
    expect(pathBStep2.hasBackpack).toBe(false);
    expect(pathAStep2.step).toBe(2);
    expect(pathBStep2.step).toBe(2);
    expect(encodeStateKey(pathAStep2)).not.toBe(encodeStateKey(pathBStep2));

    // Solver finds the exact 6-step twig-desync solution ['R', 'U', 'R', 'R', 'R', 'R']
    const solved = solveLevel(twigGatePark);
    expect(solved.solvable).toBe(true);
    expect(solved.par).toBe(6);
    expect(solved.solution).toEqual(['R', 'U', 'R', 'R', 'R', 'R']);

    const sim = simulateRun(twigGatePark, solved.solution!);
    expect(sim.escaped).toBe(true);
    expect(sim.stepsUsed).toBe(6);
    expect(sim.steps[0]?.triggeredTwig).toBe(true);
    expect(sim.steps[0]?.alertedDinoIds).toEqual(['rex-south']);

    // Removing the twig proves waiting alone can NEVER solve this dual-patrol gate
    const withoutTwig = buildParkFromAscii(
      [
        '####.###',
        '####.###',
        '#....BH#',
        '#S.#.###',
        '####.###',
        '########',
        '########',
        '########',
      ],
      {
        par: 6,
        dinos: twigGatePark.dinos,
      },
    );
    const impossibleResult = solveLevel(withoutTwig);
    expect(impossibleResult.solvable).toBe(false);
    expect(impossibleResult.par).toBeNull();
    expect(impossibleResult.solution).toBeNull();
  });

  it('finds an exact 14-step boundary solution and rejects >14-step or rock-walled parks', () => {
    // 1) Exact 14-step path: (0,0)->(7,0) [7 R] -> (7,7) [7 D] = 14 steps!
    const exact14Park = buildParkFromAscii(
      [
        'S......B',
        '#######.',
        '#######.',
        '#######.',
        '#######.',
        '#######.',
        '#######.',
        '#######H',
      ],
      { par: 14 },
    );

    const solved14 = solveLevel(exact14Park);
    expect(solved14.solvable).toBe(true);
    expect(solved14.par).toBe(14);
    expect(solved14.solution).toHaveLength(14);
    expect(simulateRun(exact14Park, solved14.solution!).escaped).toBe(true);

    // 2) 17-step serpentine path (> 14 steps): reachable geometrically, unsolvable within MAX_STEPS=14
    //    (0,0)->(7,0) [7] -> (7,6) [6] -> (4,6) [3] -> (4,7) [1] = 17 steps
    const connected17Park = buildParkFromAscii(
      [
        'S......B',
        '#######.',
        '#######.',
        '#######.',
        '#######.',
        '#######.',
        '........',
        '....H###',
      ],
      { par: 14 },
    );
    const over14Result = solveLevel(connected17Park);
    expect(over14Result.solvable).toBe(false);
    expect(over14Result.par).toBeNull();
    expect(over14Result.solution).toBeNull();

    // 3) Helipad walled off by rocks -> unsolvable
    const walledHelipadPark = buildParkFromAscii(
      [
        '........',
        '...###..',
        '...#H#..',
        '...###..',
        '.S....B.',
        '........',
        '........',
        '........',
      ],
      { par: 6 },
    );
    expect(solveLevel(walledHelipadPark)).toMatchObject({
      solvable: false,
      par: null,
      solution: null,
    });

    const walledBackpackPark = buildParkFromAscii(
      [
        '........',
        '...###..',
        '...#B#..',
        '...###..',
        '.S....H.',
        '........',
        '........',
        '........',
      ],
      { par: 6 },
    );
    expect(solveLevel(walledBackpackPark)).toMatchObject({
      solvable: false,
      par: null,
      solution: null,
    });
  });
});

// ---------------------------------------------------------------------------
// 2. Schema Validator Tests
// ---------------------------------------------------------------------------

describe('validateLevelSchema', () => {
  const validBasePark = buildParkFromAscii(
    [
      '........',
      '........',
      '....H...',
      '........',
      '....B...',
      '........',
      '.S......',
      '........',
    ],
    {
      parkNumber: 3,
      weekday: 2,
      par: 7,
      dinos: [
        {
          id: 'rex-1',
          kind: 'trex',
          name: 'Big Rex',
          initialFacing: 'R',
          patrol: [
            { x: 2, y: 2 },
            { x: 3, y: 2 },
          ],
        },
      ],
    },
  );

  it('accepts a valid LevelDefinition', () => {
    const res = validateLevelSchema(validBasePark);
    expect(res.valid).toBe(true);
    expect(res.errors).toEqual([]);
    expect(res.level).toBeDefined();
    expect(res.level?.parkNumber).toBe(3);
  });

  it('catches bad grid dimensions and invalid tile types', () => {
    const sevenRows = {
      ...validBasePark,
      grid: validBasePark.grid.slice(0, 7),
    };
    const resRows = validateLevelSchema(sevenRows);
    expect(resRows.valid).toBe(false);
    expect(resRows.errors.some((e) => e.includes('8 rows'))).toBe(true);

    const shortColumn = {
      ...validBasePark,
      grid: validBasePark.grid.map((row, y) => (y === 3 ? row.slice(0, 7) : row)),
    };
    const resCols = validateLevelSchema(shortColumn);
    expect(resCols.valid).toBe(false);
    expect(resCols.errors.some((e) => e.includes('grid[3]'))).toBe(true);

    const badCellGrid = validBasePark.grid.map((row, y) =>
      row.map((cell, x) => (x === 0 && y === 0 ? ('lava' as TileType) : cell)),
    );
    const resCell = validateLevelSchema({ ...validBasePark, grid: badCellGrid });
    expect(resCell.valid).toBe(false);
    expect(resCell.errors.some((e) => e.includes('invalid TileType'))).toBe(true);
  });

  it('catches start, backpack, or helipad placed on rock tiles', () => {
    const rockGrid = validBasePark.grid.map((row, y) =>
      row.map((cell, x) => {
        if (x === validBasePark.start.x && y === validBasePark.start.y) {
          return 'rock';
        }
        if (x === validBasePark.backpack.x && y === validBasePark.backpack.y) {
          return 'rock';
        }
        return cell;
      }),
    );

    const res = validateLevelSchema({ ...validBasePark, grid: rockGrid });
    expect(res.valid).toBe(false);
    expect(
      res.errors.some((e) => e.includes('start') && e.includes('rock')),
    ).toBe(true);
    expect(
      res.errors.some((e) => e.includes('backpack') && e.includes('rock')),
    ).toBe(true);
  });

  it('catches mismatched tile markers on grid vs start/backpack/helipad coordinates', () => {
    // 1) start coordinate points to a 'ground' cell while 'start' marker sits elsewhere
    const resShiftedStart = validateLevelSchema({
      ...validBasePark,
      start: { x: 0, y: 0 },
    });
    expect(resShiftedStart.valid).toBe(false);
    expect(
      resShiftedStart.errors.some((e) =>
        e.includes("does not match grid tile 'ground' (expected 'start')"),
      ),
    ).toBe(true);
    expect(
      resShiftedStart.errors.some((e) =>
        e.includes("has 'start' tile marker, which does not match start"),
      ),
    ).toBe(true);

    // 2) Extra stray 'helipad' marker on the grid
    const duplicateHelipadGrid = validBasePark.grid.map((row, y) =>
      row.map((cell, x) => (x === 7 && y === 7 ? 'helipad' : cell)),
    );
    const resExtraHelipad = validateLevelSchema({
      ...validBasePark,
      grid: duplicateHelipadGrid,
    });
    expect(resExtraHelipad.valid).toBe(false);
    expect(
      resExtraHelipad.errors.some((e) =>
        e.includes("grid[7][7] has 'helipad' tile marker"),
      ),
    ).toBe(true);
  });

  it('catches out-of-bounds patrol coordinates, rock patrol tiles, duplicate dino IDs, and bad metadata', () => {
    const rockAt22Grid = validBasePark.grid.map((row, y) =>
      row.map((cell, x) => (x === 2 && y === 2 ? 'rock' : cell)),
    );

    const badPark = {
      ...validBasePark,
      parkNumber: 0,
      weekday: 9,
      par: 15,
      grid: rockAt22Grid,
      dinos: [
        {
          id: 'dup-id',
          kind: 'trex',
          name: 'Big Rex',
          initialFacing: 'R',
          patrol: [
            { x: 2, y: 2 }, // rock!
            { x: 8, y: 2 }, // out of bounds!
          ],
        },
        {
          id: 'dup-id', // duplicate!
          kind: 'raptor',
          name: 'Big Rex', // wrong name for raptor!
          initialFacing: 'U',
          patrol: [], // empty patrol!
        },
      ],
    };

    const res = validateLevelSchema(badPark);
    expect(res.valid).toBe(false);
    expect(res.errors.some((e) => e.includes('parkNumber'))).toBe(true);
    expect(res.errors.some((e) => e.includes('weekday'))).toBe(true);
    expect(res.errors.some((e) => e.includes('par'))).toBe(true);
    expect(res.errors.some((e) => e.includes('out of bounds'))).toBe(true);
    expect(
      res.errors.some((e) => e.includes('patrol[0]') && e.includes('rock')),
    ).toBe(true);
    expect(res.errors.some((e) => e.includes('duplicated'))).toBe(true);
    expect(res.errors.some((e) => e.includes("expected 'Dot'"))).toBe(true);
    expect(res.errors.some((e) => e.includes('non-empty array'))).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// 3. CLI Directory Validator Tests
// ---------------------------------------------------------------------------

describe('validateLevelsDirectory CLI behavior', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop()!;
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  function makeTempLevelsDir(): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dino-dash-levels-'));
    tempDirs.push(dir);
    return dir;
  }

  it('exits 0 when directory is missing or empty unless --require-levels is set', () => {
    const missingDir = path.join(os.tmpdir(), 'dino-dash-nonexistent-levels-xyz');
    const logs: string[] = [];
    const errors: string[] = [];

    const resDefault = validateLevelsDirectory({
      levelsDir: missingDir,
      log: (l) => logs.push(l),
      error: (e) => errors.push(e),
    });
    expect(resDefault.exitCode).toBe(0);
    expect(logs.length).toBeGreaterThan(0);

    const resRequired = validateLevelsDirectory({
      levelsDir: missingDir,
      requireLevels: true,
      log: (l) => logs.push(l),
      error: (e) => errors.push(e),
    });
    expect(resRequired.exitCode).toBe(1);
    expect(errors.length).toBeGreaterThan(0);
  });

  it('passes when JSON levels match exact solver par and fails on par mismatch', () => {
    const dir = makeTempLevelsDir();
    const park = buildParkFromAscii(
      [
        '........',
        '........',
        '........',
        '....H...',
        '........',
        '........',
        '.S..B...',
        '........',
      ],
      { parkNumber: 1, weekday: 0, par: 6 },
    );

    const filePath = path.join(dir, 'park-001.json');
    fs.writeFileSync(filePath, JSON.stringify(park, null, 2), 'utf8');

    const logs: string[] = [];
    const errors: string[] = [];
    const passReport = validateLevelsDirectory({
      levelsDir: dir,
      requireLevels: true,
      log: (l) => logs.push(l),
      error: (e) => errors.push(e),
    });
    expect(passReport.exitCode).toBe(0);
    expect(passReport.rows).toHaveLength(1);
    expect(passReport.rows[0]?.status).toBe('PASS');
    expect(passReport.rows[0]?.solverPar).toBe('6');

    // Write wrong par (declared 8 vs actual 6) -> must fail with exitCode 1
    fs.writeFileSync(
      filePath,
      JSON.stringify({ ...park, par: 8 }, null, 2),
      'utf8',
    );
    const failReport = validateLevelsDirectory({
      levelsDir: dir,
      requireLevels: true,
      log: () => {},
      error: (e) => errors.push(e),
    });
    expect(failReport.exitCode).toBe(1);
    expect(failReport.rows[0]?.status).toBe('FAIL');
    expect(
      errors.some((e) => e.includes('Declared par (8) does not match')),
    ).toBe(true);
  });
});

describe('shipped parks (M6)', () => {
  it('every src/shared/levels park is solvable with exact declared par', async () => {
    const { validateLevelsDirectory } = await import('../validate-levels');
    const report = validateLevelsDirectory({ requireLevels: true, log: () => {}, error: () => {} });
    expect(report.rows.map((r) => [r.filename, r.status, ...r.errors])).toEqual(
      report.rows.map((r) => [r.filename, 'PASS']),
    );
    expect(report.rows.length).toBeGreaterThanOrEqual(7);
    expect(report.exitCode).toBe(0);
  });
});
