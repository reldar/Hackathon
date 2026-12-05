/**
 * Twig & Fang — Canonical 8-Symmetry Park Fingerprinting & Deduplication
 *
 * Ensures rotated or mirrored copies of a layout produce the exact same fingerprint,
 * so the daily bank never serves visually recycled parks.
 */

import {
  GRID_COLS,
  GRID_ROWS,
  type Coord,
  type Direction,
  type LevelDefinition,
  type TileType,
} from '../types';
import { hashSeed } from './prng';

const MAX_IDX = GRID_COLS - 1;

const ROTATE_CW_DIR: Readonly<Record<Direction, Direction>> = {
  U: 'R',
  R: 'D',
  D: 'L',
  L: 'U',
};

const MIRROR_X_DIR: Readonly<Record<Direction, Direction>> = {
  U: 'U',
  D: 'D',
  L: 'R',
  R: 'L',
};

function transformCoord(coord: Coord, rot: number, mirror: boolean): Coord {
  let x = mirror ? MAX_IDX - coord.x : coord.x;
  let y = coord.y;
  for (let r = 0; r < rot; r += 1) {
    const nx = MAX_IDX - y;
    const ny = x;
    x = nx;
    y = ny;
  }
  return { x, y };
}

function transformDir(dir: Direction, rot: number, mirror: boolean): Direction {
  let d: Direction = mirror ? MIRROR_X_DIR[dir] : dir;
  for (let r = 0; r < rot; r += 1) {
    d = ROTATE_CW_DIR[d];
  }
  return d;
}

const TILE_CODE: Readonly<Record<TileType, string>> = {
  ground: '.',
  rock: '#',
  fern: 'f',
  twig: 't',
  start: 'S',
  backpack: 'B',
  helipad: 'H',
};

function serializeSymmetry(
  level: Pick<LevelDefinition, 'grid' | 'start' | 'backpack' | 'helipad' | 'dinos'>,
  rot: number,
  mirror: boolean,
): string {
  const cells = Array<string>(GRID_COLS * GRID_ROWS).fill('.');
  for (let y = 0; y < GRID_ROWS; y += 1) {
    for (let x = 0; x < GRID_COLS; x += 1) {
      const dst = transformCoord({ x, y }, rot, mirror);
      cells[dst.y * GRID_COLS + dst.x] = TILE_CODE[level.grid[y]![x]!];
    }
  }

  const dinos = level.dinos
    .map((d) => {
      const patrol = d.patrol
        .map((p) => {
          const t = transformCoord(p, rot, mirror);
          return `${t.x},${t.y}`;
        })
        .join(';');
      const facing = transformDir(d.initialFacing, rot, mirror);
      return `${d.kind[0]}:${facing}:${patrol}`;
    })
    .sort()
    .join('|');

  const s = transformCoord(level.start, rot, mirror);
  const b = transformCoord(level.backpack, rot, mirror);
  const h = transformCoord(level.helipad, rot, mirror);

  return `${cells.join('')}|${s.x},${s.y}|${b.x},${b.y}|${h.x},${h.y}|${dinos}`;
}

/**
 * Returns a canonical 8-symmetry fingerprint (`8`-char lowercase hex string) for `level`.
 * Any rotation or mirror of `level` yields the exact same fingerprint.
 */
export function fingerprintLevel(
  level: Pick<LevelDefinition, 'grid' | 'start' | 'backpack' | 'helipad' | 'dinos'>,
): string {
  let canonical: string | null = null;
  for (let rot = 0; rot < 4; rot += 1) {
    for (const mirror of [false, true] as const) {
      const serialized = serializeSymmetry(level, rot, mirror);
      if (canonical === null || serialized < canonical) {
        canonical = serialized;
      }
    }
  }
  const h1 = hashSeed(canonical!);
  const h2 = hashSeed(`fp2|${canonical!}`);
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

/**
 * Canonical 8-symmetry signature of just `(start, backpack, helipad)` anchors.
 * Used as a soft penalty so consecutive days don't repeat the same anchor geometry.
 */
export function anchorSignature(
  level: Pick<LevelDefinition, 'start' | 'backpack' | 'helipad'>,
): string {
  let canonical: string | null = null;
  for (let rot = 0; rot < 4; rot += 1) {
    for (const mirror of [false, true] as const) {
      const s = transformCoord(level.start, rot, mirror);
      const b = transformCoord(level.backpack, rot, mirror);
      const h = transformCoord(level.helipad, rot, mirror);
      const sig = `${s.x},${s.y}-${b.x},${b.y}-${h.x},${h.y}`;
      if (canonical === null || sig < canonical) {
        canonical = sig;
      }
    }
  }
  return canonical!;
}

/** Returns `[0, 1]` symmetry score measuring how horizontally/vertically mirrored the rock grid is. */
export function gridSymmetryRatio(level: Pick<LevelDefinition, 'grid'>): number {
  let rocks = 0;
  let matchX = 0;
  let matchY = 0;
  for (let y = 0; y < GRID_ROWS; y += 1) {
    for (let x = 0; x < GRID_COLS; x += 1) {
      if (level.grid[y]![x] === 'rock') {
        rocks += 1;
        if (level.grid[y]![MAX_IDX - x] === 'rock') matchX += 1;
        if (level.grid[MAX_IDX - y]![x] === 'rock') matchY += 1;
      }
    }
  }
  if (rocks === 0) return 0;
  return Math.max(matchX / rocks, matchY / rocks);
}
