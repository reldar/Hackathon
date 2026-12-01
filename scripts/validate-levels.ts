/**
 * Dino Dash — CLI Park Validator (`scripts/validate-levels.ts`)
 *
 * Usage:
 *   npm run validate-levels
 *   npx tsx scripts/validate-levels.ts [--require-levels] [--dir <path>]
 *
 * Scans `src/shared/levels/*.json` sorted by filename, validates every level's
 * schema, proves solvability via `solveLevel` within <= 14 steps, cross-verifies
 * the optimal plan through `simulateRun`, and verifies `level.par === result.par`.
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';

import { simulateRun } from '../src/shared/sim';
import { formatParkNumber, MAX_STEPS, type Action } from '../src/shared/types';
import { solveLevel, validateLevelSchema } from './solver';

// ---------------------------------------------------------------------------
// Public CLI Contracts (Exported for Programmatic Verification)
// ---------------------------------------------------------------------------

export interface LevelValidationRow {
  readonly parkLabel: string;
  readonly filename: string;
  readonly declaredPar: string;
  readonly solverPar: string;
  readonly exploredStates: string;
  readonly status: 'PASS' | 'FAIL';
  readonly shortestPath: string;
  readonly errors: readonly string[];
}

export interface ValidateLevelsOptions {
  readonly levelsDir?: string;
  readonly requireLevels?: boolean;
  readonly log?: (line: string) => void;
  readonly error?: (line: string) => void;
}

export interface ValidateLevelsReport {
  readonly exitCode: 0 | 1;
  readonly rows: readonly LevelValidationRow[];
  readonly elapsedMs: number;
}

const DEFAULT_LEVELS_DIR = fileURLToPath(
  new URL('../src/shared/levels', import.meta.url),
);

function padCell(value: string, width: number, alignRight = false): string {
  if (value.length >= width) {
    return value;
  }
  const pad = ' '.repeat(width - value.length);
  return alignRight ? `${pad}${value}` : `${value}${pad}`;
}

function formatTable(rows: readonly LevelValidationRow[]): string[] {
  const headers = {
    parkLabel: 'Park',
    filename: 'Filename',
    declaredPar: 'Declared Par',
    solverPar: 'Solver Par',
    exploredStates: 'Explored',
    status: 'Status',
    shortestPath: 'Shortest Path',
  };

  const widths = {
    parkLabel: Math.max(
      headers.parkLabel.length,
      ...rows.map((r) => r.parkLabel.length),
    ),
    filename: Math.max(
      headers.filename.length,
      ...rows.map((r) => r.filename.length),
    ),
    declaredPar: Math.max(
      headers.declaredPar.length,
      ...rows.map((r) => r.declaredPar.length),
    ),
    solverPar: Math.max(
      headers.solverPar.length,
      ...rows.map((r) => r.solverPar.length),
    ),
    exploredStates: Math.max(
      headers.exploredStates.length,
      ...rows.map((r) => r.exploredStates.length),
    ),
    status: Math.max(
      headers.status.length,
      ...rows.map((r) => r.status.length),
    ),
    shortestPath: Math.max(
      headers.shortestPath.length,
      ...rows.map((r) => r.shortestPath.length),
    ),
  };

  const renderRow = (
    cols: typeof headers,
    numericRightAlign: boolean,
  ): string =>
    [
      padCell(cols.parkLabel, widths.parkLabel),
      padCell(cols.filename, widths.filename),
      padCell(cols.declaredPar, widths.declaredPar, numericRightAlign),
      padCell(cols.solverPar, widths.solverPar, numericRightAlign),
      padCell(cols.exploredStates, widths.exploredStates, numericRightAlign),
      padCell(cols.status, widths.status),
      padCell(cols.shortestPath, widths.shortestPath),
    ].join(' | ');

  const headerLine = renderRow(headers, false);
  const dividerLine = [
    '-'.repeat(widths.parkLabel),
    '-'.repeat(widths.filename),
    '-'.repeat(widths.declaredPar),
    '-'.repeat(widths.solverPar),
    '-'.repeat(widths.exploredStates),
    '-'.repeat(widths.status),
    '-'.repeat(widths.shortestPath),
  ].join('-+-');

  const dataLines = rows.map((row) => renderRow(row, true));
  return [headerLine, dividerLine, ...dataLines];
}

function formatMoves(moves: readonly Action[] | null): string {
  if (!moves || moves.length === 0) {
    return '-';
  }
  return moves.join(' ');
}

export function validateLevelsDirectory(
  options: ValidateLevelsOptions = {},
): ValidateLevelsReport {
  const startMs = performance.now();
  const levelsDir = options.levelsDir ?? DEFAULT_LEVELS_DIR;
  const requireLevels = options.requireLevels ?? false;
  const log = options.log ?? ((line: string) => console.log(line));
  const error = options.error ?? ((line: string) => console.error(line));

  if (!fs.existsSync(levelsDir)) {
    const elapsedMs = performance.now() - startMs;
    if (requireLevels) {
      error(
        `[validate-levels] FAIL: Levels directory not found at ${levelsDir} (--require-levels set).`,
      );
      return { exitCode: 1, rows: [], elapsedMs };
    }
    log(
      `[validate-levels] Levels directory (${levelsDir}) does not exist yet (0 JSON files). Exiting 0.`,
    );
    return { exitCode: 0, rows: [], elapsedMs };
  }

  const jsonFiles = fs
    .readdirSync(levelsDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.json'))
    .map((entry) => entry.name)
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

  if (jsonFiles.length === 0) {
    const elapsedMs = performance.now() - startMs;
    if (requireLevels) {
      error(
        `[validate-levels] FAIL: Found 0 level JSON files in ${levelsDir} (--require-levels set).`,
      );
      return { exitCode: 1, rows: [], elapsedMs };
    }
    log(
      `[validate-levels] Found 0 level JSON files in ${levelsDir}. Exiting 0.`,
    );
    return { exitCode: 0, rows: [], elapsedMs };
  }

  const rows: LevelValidationRow[] = [];
  const seenParkNumbers = new Map<number, string>();
  let hasFailure = false;

  for (const filename of jsonFiles) {
    const fullPath = path.join(levelsDir, filename);
    const fileErrors: string[] = [];

    let rawJson: unknown;
    try {
      const content = fs.readFileSync(fullPath, 'utf8');
      rawJson = JSON.parse(content) as unknown;
    } catch (parseErr) {
      const msg =
        parseErr instanceof Error ? parseErr.message : String(parseErr);
      hasFailure = true;
      rows.push({
        parkLabel: '???',
        filename,
        declaredPar: '-',
        solverPar: '-',
        exploredStates: '0',
        status: 'FAIL',
        shortestPath: '-',
        errors: [`Invalid JSON: ${msg}`],
      });
      continue;
    }

    const schemaResult = validateLevelSchema(rawJson);
    if (!schemaResult.valid || !schemaResult.level) {
      hasFailure = true;
      const rawObj =
        typeof rawJson === 'object' && rawJson !== null
          ? (rawJson as Record<string, unknown>)
          : {};
      const parkLabel =
        typeof rawObj.parkNumber === 'number' &&
        Number.isInteger(rawObj.parkNumber) &&
        rawObj.parkNumber >= 1
          ? `#${formatParkNumber(rawObj.parkNumber)}`
          : '???';
      const declaredPar =
        typeof rawObj.par === 'number' ? String(rawObj.par) : '-';

      rows.push({
        parkLabel,
        filename,
        declaredPar,
        solverPar: '-',
        exploredStates: '0',
        status: 'FAIL',
        shortestPath: '-',
        errors: schemaResult.errors,
      });
      continue;
    }

    const level = schemaResult.level;
    const parkLabel = `#${formatParkNumber(level.parkNumber)}`;

    const previousFile = seenParkNumbers.get(level.parkNumber);
    if (previousFile !== undefined) {
      fileErrors.push(
        `Duplicate parkNumber ${level.parkNumber} (already declared in ${previousFile}).`,
      );
    } else {
      seenParkNumbers.set(level.parkNumber, filename);
    }

    const solveResult = solveLevel(level, MAX_STEPS);

    if (
      !solveResult.solvable ||
      solveResult.par === null ||
      solveResult.solution === null
    ) {
      fileErrors.push(
        `Unsolvable within ${MAX_STEPS} steps (explored ${solveResult.exploredStates} states).`,
      );
    } else {
      if (solveResult.par > MAX_STEPS) {
        fileErrors.push(
          `Minimum solution requires ${solveResult.par} steps, exceeding MAX_STEPS (${MAX_STEPS}).`,
        );
      }

      const simResult = simulateRun(level, solveResult.solution);
      if (
        !simResult.escaped ||
        simResult.outcome !== 'escaped' ||
        simResult.caught !== null ||
        simResult.stepsUsed !== solveResult.par
      ) {
        fileErrors.push(
          `Cross-verification via simulateRun failed (outcome=${simResult.outcome}, stepsUsed=${simResult.stepsUsed}, expected=${solveResult.par}).`,
        );
      }

      if (level.par !== solveResult.par) {
        fileErrors.push(
          `Declared par (${level.par}) does not match exact minimum solver par (${solveResult.par}). Shortest path: ${formatMoves(solveResult.solution)}`,
        );
      }
    }

    const status: 'PASS' | 'FAIL' = fileErrors.length === 0 ? 'PASS' : 'FAIL';
    if (status === 'FAIL') {
      hasFailure = true;
    }

    rows.push({
      parkLabel,
      filename,
      declaredPar: String(level.par),
      solverPar: solveResult.par !== null ? String(solveResult.par) : 'NONE',
      exploredStates: String(solveResult.exploredStates),
      status,
      shortestPath: formatMoves(solveResult.solution),
      errors: fileErrors,
    });
  }

  const elapsedMs = performance.now() - startMs;

  for (const line of formatTable(rows)) {
    log(line);
  }

  if (hasFailure) {
    error('');
    for (const row of rows) {
      if (row.errors.length > 0) {
        for (const errMsg of row.errors) {
          error(`[validate-levels] FAIL ${row.filename} (${row.parkLabel}): ${errMsg}`);
        }
      }
    }
    error(
      `[validate-levels] Validation FAILED across ${rows.length} park(s) in ${elapsedMs.toFixed(1)} ms.`,
    );
    return { exitCode: 1, rows, elapsedMs };
  }

  log(
    `[validate-levels] All ${rows.length} park(s) verified in ${elapsedMs.toFixed(1)} ms.`,
  );
  return { exitCode: 0, rows, elapsedMs };
}

function parseCliArgs(argv: readonly string[]): {
  requireLevels: boolean;
  levelsDir?: string;
} {
  let requireLevels = false;
  let levelsDir: string | undefined;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--require-levels') {
      requireLevels = true;
    } else if (arg === '--dir' && typeof argv[i + 1] === 'string') {
      levelsDir = path.resolve(argv[i + 1]!);
      i += 1;
    }
  }

  return {
    requireLevels,
    ...(levelsDir !== undefined ? { levelsDir } : {}),
  };
}

function isExecutedDirectly(): boolean {
  const entryArg = process.argv[1];
  if (!entryArg) {
    return false;
  }
  const modulePath = fileURLToPath(import.meta.url);
  try {
    return fs.realpathSync(entryArg) === fs.realpathSync(modulePath);
  } catch {
    return path.resolve(entryArg) === path.resolve(modulePath);
  }
}

if (isExecutedDirectly()) {
  const cliArgs = parseCliArgs(process.argv.slice(2));
  const report = validateLevelsDirectory(cliArgs);
  process.exit(report.exitCode);
}
