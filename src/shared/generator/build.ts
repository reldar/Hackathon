/**
 * Twig & Fang — Structured Park Candidate Builder & Fast Fairness Prefilter (Stages 1–6)
 *
 * Constructs natural, readable Sticker Park layouts:
 * 1. Archetype-driven anchor placement (start on perimeter, non-collinear backpack & helipad)
 * 2. Clustered boulder groups forming corridors instead of random noise
 * 3. Flood-fill connectivity verification (<= 6 unreachable pocket tiles)
 * 4. Patrol templates (ping-pong lines, 2x2 loops, L-shapes, optional sentries) biased across route
 * 5. Strategic ferns on/near the route and twigs within alert radius 2 of patrols
 * 6. Fast fairness prefilter: naive plan MUST get caught, >= 2 safe first actions
 */

import { createInitialState, isLegalMove, simulateRun, simulateStep } from '../sim';
import { findNaivePlan } from '../solver';
import {
  ACTIONS,
  coordsEqual,
  DIRECTIONS,
  GRID_COLS,
  GRID_ROWS,
  isInBounds,
  TWIG_ALERT_RADIUS,
  type Coord,
  type DinoDefinition,
  type DinoKind,
  type Direction,
  type LevelDefinition,
  type TileType,
} from '../types';
import type { Rng } from './prng';
import type { DifficultyProfile } from './profiles';

export interface CandidateDraft {
  readonly grid: TileType[][];
  readonly start: Coord;
  readonly backpack: Coord;
  readonly helipad: Coord;
  readonly dinos: readonly DinoDefinition[];
}

export interface PrefilterResult {
  readonly ok: boolean;
  readonly naiveLen: number;
  readonly firstStepSafeCount: number;
}

const DIR_DELTAS: Readonly<Record<Direction, Coord>> = {
  U: { x: 0, y: -1 },
  D: { x: 0, y: 1 },
  L: { x: -1, y: 0 },
  R: { x: 1, y: 0 },
};

const PERIMETER_TILES: readonly Coord[] = (() => {
  const out: Coord[] = [];
  for (let x = 0; x < GRID_COLS; x += 1) {
    out.push({ x, y: 0 });
    out.push({ x, y: GRID_ROWS - 1 });
  }
  for (let y = 1; y < GRID_ROWS - 1; y += 1) {
    out.push({ x: 0, y });
    out.push({ x: GRID_COLS - 1, y });
  }
  return out;
})();

const ALL_TILES: readonly Coord[] = (() => {
  const out: Coord[] = [];
  for (let y = 0; y < GRID_ROWS; y += 1) {
    for (let x = 0; x < GRID_COLS; x += 1) {
      out.push({ x, y });
    }
  }
  return out;
})();

function manhattan(a: Coord, b: Coord): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

function chebyshev(a: Coord, b: Coord): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

function directionBetween(from: Coord, to: Coord): Direction {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx >= 0 ? 'R' : 'L';
  }
  return dy >= 0 ? 'D' : 'U';
}

function keyOf(c: Coord): string {
  return `${c.x},${c.y}`;
}

function isAnchorProtected(c: Coord, anchors: readonly Coord[]): boolean {
  return anchors.some((a) => manhattan(a, c) <= 1);
}

function pickAnchors(
  rng: Rng,
  profile: DifficultyProfile,
): { start: Coord; backpack: Coord; helipad: Coord } | null {
  const archetype = rng.pick(['corner-to-corner', 'out-and-back', 'zigzag'] as const);
  const minNaive = Math.max(5, profile.parRange[0] - 4);
  const maxNaive = Math.max(minNaive, profile.parRange[1] - profile.minDetour);

  for (let tries = 0; tries < 50; tries += 1) {
    const start = rng.pick(PERIMETER_TILES);
    const backpack = rng.pick(ALL_TILES);
    const helipad = rng.pick(ALL_TILES);

    if (manhattan(start, backpack) < 3) continue;
    if (manhattan(backpack, helipad) < 3) continue;
    if (manhattan(start, helipad) < 2) continue;
    // Reject all-collinear anchors so every park has a real turn
    if (
      (start.x === backpack.x && backpack.x === helipad.x) ||
      (start.y === backpack.y && backpack.y === helipad.y)
    ) {
      continue;
    }

    const totalDist = manhattan(start, backpack) + manhattan(backpack, helipad);
    if (totalDist < minNaive || totalDist > maxNaive) continue;

    if (archetype === 'corner-to-corner' && manhattan(start, helipad) < 5) continue;
    if (archetype === 'out-and-back' && manhattan(start, helipad) > 5) continue;

    return { start, backpack, helipad };
  }

  return null;
}

function placeClusteredRocks(
  rng: Rng,
  grid: TileType[][],
  anchors: readonly Coord[],
  targetRocks: number,
): void {
  let placed = 0;
  const clusters = rng.int(2, 4);

  for (let c = 0; c < clusters && placed < targetRocks; c += 1) {
    let seed: Coord | null = null;
    for (let t = 0; t < 24; t += 1) {
      const cand = rng.pick(ALL_TILES);
      if (grid[cand.y]![cand.x] === 'ground' && !isAnchorProtected(cand, anchors)) {
        seed = cand;
        break;
      }
    }
    if (!seed) continue;

    const clusterSize = Math.min(targetRocks - placed, rng.int(1, 3));
    let cur = seed;
    for (let k = 0; k < clusterSize; k += 1) {
      if (grid[cur.y]![cur.x] === 'ground' && !isAnchorProtected(cur, anchors)) {
        grid[cur.y]![cur.x] = 'rock';
        placed += 1;
      }
      const dirs = rng.shuffle([...DIRECTIONS]);
      let moved = false;
      for (const dir of dirs) {
        const d = DIR_DELTAS[dir];
        const next: Coord = { x: cur.x + d.x, y: cur.y + d.y };
        if (
          isInBounds(next) &&
          grid[next.y]![next.x] === 'ground' &&
          !isAnchorProtected(next, anchors)
        ) {
          cur = next;
          moved = true;
          break;
        }
      }
      if (!moved) break;
    }
  }

  // Top up if cluster walks stopped short
  for (let t = 0; t < 40 && placed < targetRocks; t += 1) {
    const cand = rng.pick(ALL_TILES);
    if (grid[cand.y]![cand.x] === 'ground' && !isAnchorProtected(cand, anchors)) {
      grid[cand.y]![cand.x] = 'rock';
      placed += 1;
    }
  }
}

function checkConnectivity(
  grid: TileType[][],
  start: Coord,
  backpack: Coord,
  helipad: Coord,
): boolean {
  let walkableCount = 0;
  for (let y = 0; y < GRID_ROWS; y += 1) {
    for (let x = 0; x < GRID_COLS; x += 1) {
      if (grid[y]![x] !== 'rock') walkableCount += 1;
    }
  }

  const visited = new Set<string>([keyOf(start)]);
  const queue: Coord[] = [start];
  let head = 0;
  while (head < queue.length) {
    const cur = queue[head]!;
    head += 1;
    for (const dir of DIRECTIONS) {
      const d = DIR_DELTAS[dir];
      const next: Coord = { x: cur.x + d.x, y: cur.y + d.y };
      if (!isInBounds(next)) continue;
      if (grid[next.y]![next.x] === 'rock') continue;
      const k = keyOf(next);
      if (visited.has(k)) continue;
      visited.add(k);
      queue.push(next);
    }
  }

  if (!visited.has(keyOf(backpack)) || !visited.has(keyOf(helipad))) {
    return false;
  }
  return walkableCount - visited.size <= 6;
}

function traceRouteCoords(start: Coord, plan: readonly Direction[]): Coord[] {
  const coords: Coord[] = [start];
  let cur = start;
  for (const dir of plan) {
    const d = DIR_DELTAS[dir];
    cur = { x: cur.x + d.x, y: cur.y + d.y };
    coords.push(cur);
  }
  return coords;
}

function isValidPatrolTile(
  grid: TileType[][],
  c: Coord,
  start: Coord,
  anchors: readonly Coord[],
): boolean {
  if (!isInBounds(c)) return false;
  if (grid[c.y]![c.x] === 'rock') return false;
  if (anchors.some((a) => coordsEqual(a, c))) return false;
  if (manhattan(c, start) < 2) return false;
  return true;
}

function buildPatrolForDino(
  rng: Rng,
  grid: TileType[][],
  kind: DinoKind,
  start: Coord,
  anchors: readonly Coord[],
  routeCoords: readonly Coord[],
  occupiedStarts: ReadonlySet<string>,
  allowSentry: boolean,
): { patrol: Coord[]; initialFacing: Direction } | null {
  const candidates = ALL_TILES.filter(
    (c) =>
      isValidPatrolTile(grid, c, start, anchors) &&
      !occupiedStarts.has(keyOf(c)) &&
      routeCoords.some((rc) => manhattan(rc, c) <= 2),
  );
  if (candidates.length === 0) return null;

  const templates =
    kind === 'raptor'
      ? (['rect2x2', 'pingpong', 'lshape', ...(allowSentry ? ['sentry'] : [])] as const)
      : (['pingpong', 'lshape', 'rect2x2', ...(allowSentry ? ['sentry'] : [])] as const);

  for (let tries = 0; tries < 36; tries += 1) {
    const origin = rng.pick(candidates);
    const tpl = rng.pick(templates);

    if (tpl === 'sentry') {
      // Face toward the nearest route tile
      let nearest = routeCoords[0]!;
      let bestDist = Infinity;
      for (const rc of routeCoords) {
        const d = manhattan(origin, rc);
        if (d > 0 && d < bestDist) {
          bestDist = d;
          nearest = rc;
        }
      }
      return {
        patrol: [origin],
        initialFacing: directionBetween(origin, nearest),
      };
    }

    if (tpl === 'rect2x2') {
      const dx = rng.chance(0.5) ? 1 : -1;
      const dy = rng.chance(0.5) ? 1 : -1;
      const loop: Coord[] = [
        origin,
        { x: origin.x + dx, y: origin.y },
        { x: origin.x + dx, y: origin.y + dy },
        { x: origin.x, y: origin.y + dy },
      ];
      if (rng.chance(0.5)) {
        loop.reverse();
      }
      if (loop.every((p) => isValidPatrolTile(grid, p, start, anchors))) {
        return {
          patrol: loop,
          initialFacing: directionBetween(loop[0]!, loop[1]!),
        };
      }
    }

    if (tpl === 'pingpong') {
      const dir = rng.pick(DIRECTIONS);
      const d = DIR_DELTAS[dir];
      const len = rng.int(2, 4);
      const line: Coord[] = [origin];
      let ok = true;
      for (let i = 1; i < len; i += 1) {
        const next: Coord = { x: origin.x + d.x * i, y: origin.y + d.y * i };
        if (!isValidPatrolTile(grid, next, start, anchors)) {
          ok = false;
          break;
        }
        line.push(next);
      }
      if (ok && line.length >= 2) {
        const patrol = [...line];
        for (let i = line.length - 2; i >= 1; i -= 1) {
          patrol.push(line[i]!);
        }
        return {
          patrol,
          initialFacing: directionBetween(patrol[0]!, patrol[1]!),
        };
      }
    }

    if (tpl === 'lshape') {
      const dir1 = rng.pick(DIRECTIONS);
      const perpDirs: readonly Direction[] =
        dir1 === 'U' || dir1 === 'D' ? ['L', 'R'] : ['U', 'D'];
      const dir2 = rng.pick(perpDirs);
      const d1 = DIR_DELTAS[dir1];
      const d2 = DIR_DELTAS[dir2];
      const p1: Coord = { x: origin.x + d1.x, y: origin.y + d1.y };
      const p2: Coord = { x: p1.x + d2.x, y: p1.y + d2.y };
      const p3: Coord = { x: p2.x + d2.x, y: p2.y + d2.y };
      const arm = rng.chance(0.5) ? [origin, p1, p2, p3] : [origin, p1, p2];
      if (arm.every((p) => isValidPatrolTile(grid, p, start, anchors))) {
        const patrol = [...arm];
        for (let i = arm.length - 2; i >= 1; i -= 1) {
          patrol.push(arm[i]!);
        }
        return {
          patrol,
          initialFacing: directionBetween(patrol[0]!, patrol[1]!),
        };
      }
    }
  }

  return null;
}

/**
 * Stages 1–5: constructs a candidate park layout (`grid`, anchors, `dinos`, ferns, twigs).
 * Returns `null` if anchor/connectivity/patrol constraints cannot be satisfied for this seed.
 */
export function buildCandidate(
  rng: Rng,
  profile: DifficultyProfile,
): CandidateDraft | null {
  const anchorsObj = pickAnchors(rng, profile);
  if (!anchorsObj) return null;
  const { start, backpack, helipad } = anchorsObj;
  const anchors = [start, backpack, helipad] as const;

  const grid: TileType[][] = Array.from({ length: GRID_ROWS }, () =>
    Array<TileType>(GRID_COLS).fill('ground'),
  );
  grid[start.y]![start.x] = 'start';
  grid[backpack.y]![backpack.x] = 'backpack';
  grid[helipad.y]![helipad.x] = 'helipad';

  const targetRocks = rng.int(profile.rockCount[0], profile.rockCount[1]);
  placeClusteredRocks(rng, grid, anchors, targetRocks);

  if (!checkConnectivity(grid, start, backpack, helipad)) {
    return null;
  }

  const naivePlan = findNaivePlan({ grid, start, backpack, helipad });
  if (!naivePlan) return null;
  if (naivePlan.length > profile.parRange[1] - profile.minDetour) {
    return null;
  }
  const routeCoords = traceRouteCoords(start, naivePlan);

  // Stage 4: dinosaur patrols
  const dinoCount = rng.int(profile.dinoCount[0], profile.dinoCount[1]);
  const dinos: DinoDefinition[] = [];
  const occupiedStarts = new Set<string>();
  let rexSeq = 0;
  let raptorSeq = 0;
  let sentryCount = 0;

  for (let i = 0; i < dinoCount; i += 1) {
    const kind: DinoKind = rng.chance(profile.raptorChance) ? 'raptor' : 'trex';
    const allowSentry = profile.allowSentry && sentryCount === 0;
    const built = buildPatrolForDino(
      rng,
      grid,
      kind,
      start,
      anchors,
      routeCoords,
      occupiedStarts,
      allowSentry,
    );
    if (!built) return null;
    if (built.patrol.length === 1) sentryCount += 1;
    occupiedStarts.add(keyOf(built.patrol[0]!));

    if (kind === 'trex') {
      rexSeq += 1;
      dinos.push({
        id: `rex-${rexSeq}`,
        kind: 'trex',
        name: 'Big Rex',
        patrol: built.patrol,
        initialFacing: built.initialFacing,
      });
    } else {
      raptorSeq += 1;
      dinos.push({
        id: `raptor-${raptorSeq}`,
        kind: 'raptor',
        name: 'Dot',
        patrol: built.patrol,
        initialFacing: built.initialFacing,
      });
    }
  }

  // Stage 5: place ferns on/near the route and twigs within alert radius 2 of patrols
  const allPatrolTiles = dinos.flatMap((d) => d.patrol);
  const fernPool = ALL_TILES.filter(
    (c) =>
      grid[c.y]![c.x] === 'ground' &&
      routeCoords.some((rc) => manhattan(rc, c) <= 1) &&
      allPatrolTiles.some((pt) => manhattan(pt, c) <= 3),
  );
  rng.shuffle(fernPool);
  const targetFerns = rng.int(profile.fernCount[0], profile.fernCount[1]);
  for (let i = 0; i < Math.min(targetFerns, fernPool.length); i += 1) {
    const f = fernPool[i]!;
    grid[f.y]![f.x] = 'fern';
  }

  const twigPool = ALL_TILES.filter(
    (c) =>
      grid[c.y]![c.x] === 'ground' &&
      allPatrolTiles.some((pt) => chebyshev(pt, c) <= TWIG_ALERT_RADIUS) &&
      routeCoords.some((rc) => manhattan(rc, c) <= 2),
  );
  rng.shuffle(twigPool);
  const targetTwigs = rng.int(profile.twigCount[0], profile.twigCount[1]);
  for (let i = 0; i < Math.min(targetTwigs, twigPool.length); i += 1) {
    const tw = twigPool[i]!;
    grid[tw.y]![tw.x] = 'twig';
  }

  return { grid, start, backpack, helipad, dinos };
}

/**
 * Stage 6: cheap fairness prefilter before running full BFS:
 * - Naive dino-ignoring plan MUST get caught (otherwise dinos don't affect play)
 * - At least 2 of the 5 possible first actions survive step 1 (fair opening)
 */
export function runPrefilter(
  level: LevelDefinition,
  profile: DifficultyProfile,
): PrefilterResult {
  const naivePlan = findNaivePlan(level);
  if (!naivePlan) {
    return { ok: false, naiveLen: 0, firstStepSafeCount: 0 };
  }
  if (naivePlan.length > profile.parRange[1] - profile.minDetour) {
    return { ok: false, naiveLen: naivePlan.length, firstStepSafeCount: 0 };
  }

  const naiveRes = simulateRun(level, naivePlan);
  if (naiveRes.escaped) {
    return { ok: false, naiveLen: naivePlan.length, firstStepSafeCount: 0 };
  }

  const init = createInitialState(level);
  let firstStepSafeCount = 0;
  for (const action of ACTIONS) {
    if (action !== 'HIDE' && !isLegalMove(level, init.playerPos, action)) continue;
    const { trace } = simulateStep(level, init, action, 1);
    if (trace.caught === null) firstStepSafeCount += 1;
  }

  if (firstStepSafeCount < 2) {
    return { ok: false, naiveLen: naivePlan.length, firstStepSafeCount };
  }

  return {
    ok: true,
    naiveLen: naivePlan.length,
    firstStepSafeCount,
  };
}
