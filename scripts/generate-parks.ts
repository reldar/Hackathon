/**
 * Twig & Fang — Offline Daily Park Bank Generator CLI (`npm run generate-parks`)
 *
 * Generates a validated, deduplicated daily bank (`src/server/bank/bank-v1.json`)
 * using a secret seed salt (`TWIG_AND_FANG_SEED_SALT` from env / `.env.local` / `--salt`).
 *
 * Usage:
 *   npm run generate-parks -- --from 2026-11-30 --days 90 --attempts 240
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { shiftDayKey } from '../src/shared/daily';
import { fingerprintLevel } from '../src/shared/generator/fingerprint';
import { generateDailyPark } from '../src/shared/generator/generate';
import { LEVELS as TUTORIAL_PARKS } from '../src/shared/levels';
import { simulateRun } from '../src/shared/sim';
import { solveLevel, validateLevelSchema } from '../src/shared/solver';
import { formatParkNumber, type LevelDefinition } from '../src/shared/types';

interface CliOptions {
  readonly from: string;
  readonly days: number;
  readonly attempts: number;
  readonly outPath: string;
  readonly rejectPath: string;
  readonly reportPath: string;
  readonly salt: string | null;
  readonly devSalt: boolean;
}

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SCRIPT_DIR, '..');

function loadEnvLocalSalt(): string | null {
  for (const filename of ['.env.local', '.env']) {
    const p = path.join(REPO_ROOT, filename);
    if (!fs.existsSync(p)) continue;
    const raw = fs.readFileSync(p, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq < 0) continue;
      const key = trimmed.slice(0, eq).trim();
      if (key !== 'TWIG_AND_FANG_SEED_SALT') continue;
      let val = trimmed.slice(eq + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (val.length > 0 && val !== 'replace-with-random-secret-salt') {
        return val;
      }
    }
  }
  return null;
}

function parseArgs(argv: readonly string[]): CliOptions {
  let from = '2026-11-30';
  let days = 90;
  let attempts = 240;
  let outPath = path.join(REPO_ROOT, 'src/server/bank/bank-v1.json');
  let rejectPath = path.join(REPO_ROOT, 'src/server/bank/bank-reject.json');
  let reportPath = path.join(REPO_ROOT, '.devvit/bank-v1.report.csv');
  let salt: string | null = null;
  let devSalt = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]!;
    const next = argv[i + 1];
    if (arg === '--from' && next) {
      from = next;
      i += 1;
    } else if (arg === '--days' && next) {
      days = Math.max(1, Math.trunc(Number(next)));
      i += 1;
    } else if (arg === '--attempts' && next) {
      attempts = Math.max(10, Math.trunc(Number(next)));
      i += 1;
    } else if (arg === '--out' && next) {
      outPath = path.resolve(REPO_ROOT, next);
      i += 1;
    } else if (arg === '--reject' && next) {
      rejectPath = path.resolve(REPO_ROOT, next);
      i += 1;
    } else if (arg === '--report' && next) {
      reportPath = path.resolve(REPO_ROOT, next);
      i += 1;
    } else if (arg === '--salt' && next) {
      salt = next;
      i += 1;
    } else if (arg === '--dev-salt') {
      devSalt = true;
    }
  }

  return { from, days, attempts, outPath, rejectPath, reportPath, salt, devSalt };
}

function loadRejectedAttempts(rejectPath: string): Map<string, Set<number>> {
  const map = new Map<string, Set<number>>();
  if (!fs.existsSync(rejectPath)) return map;
  const parsed = JSON.parse(fs.readFileSync(rejectPath, 'utf8')) as Record<string, unknown>;
  for (const [dayKey, entry] of Object.entries(parsed)) {
    const nums: number[] = [];
    if (Array.isArray(entry)) {
      for (const n of entry) {
        if (typeof n === 'number' && Number.isInteger(n) && n >= 0) nums.push(n);
      }
    } else if (typeof entry === 'object' && entry !== null) {
      const rec = entry as Record<string, unknown>;
      if (Array.isArray(rec.rejectAttempts)) {
        for (const n of rec.rejectAttempts) {
          if (typeof n === 'number' && Number.isInteger(n) && n >= 0) nums.push(n);
        }
      }
    }
    if (nums.length > 0) map.set(dayKey, new Set(nums));
  }
  return map;
}

function main(): void {
  const opts = parseArgs(process.argv.slice(2));
  const resolvedSalt =
    opts.salt ??
    process.env.TWIG_AND_FANG_SEED_SALT ??
    loadEnvLocalSalt() ??
    (opts.devSalt ? 'dev-local-dry-run-salt' : null);

  if (!resolvedSalt) {
    console.error(
      '[generate-parks] Missing secret seed salt.\n' +
        'Set TWIG_AND_FANG_SEED_SALT in `.env.local` (gitignored) or pass `--salt "<secret>"`.\n' +
        'See `.env.example` for setup, or pass `--dev-salt` for a local dry run.',
    );
    process.exit(1);
  }

  const startedAt = performance.now();
  const rejectedByDay = loadRejectedAttempts(opts.rejectPath);
  const usedFingerprints = new Set<string>(
    TUTORIAL_PARKS.map((lvl) => fingerprintLevel(lvl)),
  );

  const bank: Record<string, LevelDefinition> = {};
  const csvRows: string[] = [
    'dayKey,parkNumber,weekday,tier,event,multiplier,par,naiveLen,detour,dinos,optimalCount,nearCount,fernEssential,twigEssential,attempt,score,ms',
  ];

  let prevAnchorSig: string | null = null;
  let safariCount = 0;

  for (let offset = 0; offset < opts.days; offset += 1) {
    const dayKey = shiftDayKey(opts.from, offset);
    const t0 = performance.now();
    const res = generateDailyPark(dayKey, {
      salt: resolvedSalt,
      attempts: opts.attempts,
      ...(rejectedByDay.has(dayKey) ? { rejectedAttempts: rejectedByDay.get(dayKey)! } : {}),
      isKnownFingerprint: (fp) => usedFingerprints.has(fp),
      previousAnchorSignature: prevAnchorSig,
    });
    const elapsedMs = performance.now() - t0;

    if (!res) {
      console.error(`[generate-parks] FAILED to generate a valid park for ${dayKey}.`);
      process.exit(1);
    }

    // Independent authoritative cross-check
    const schema = validateLevelSchema(res.level);
    const verifySolve = solveLevel(res.level);
    const verifySim = verifySolve.solution ? simulateRun(res.level, verifySolve.solution) : null;
    if (
      !schema.valid ||
      !verifySolve.solvable ||
      verifySolve.par !== res.level.par ||
      !verifySim?.escaped ||
      verifySim.stepsUsed !== res.level.par
    ) {
      console.error(`[generate-parks] Cross-verification failed for ${dayKey}:`, schema.errors);
      process.exit(1);
    }

    usedFingerprints.add(res.fingerprint);
    prevAnchorSig = res.anchorSig;
    bank[dayKey] = res.level;
    if (res.level.specialEvent === 'sunday_safari') safariCount += 1;

    const m = res.metrics;
    csvRows.push(
      [
        dayKey,
        res.level.parkNumber,
        res.level.weekday,
        res.profile.tier,
        res.level.specialEvent ?? '',
        res.level.pointsMultiplier ?? 1,
        res.level.par,
        m.naiveLen,
        m.detour,
        res.level.dinos.length,
        m.optimalCount,
        m.nearCount,
        m.fernEssential ? 1 : 0,
        m.twigEssential ? 1 : 0,
        res.attempt,
        res.score.toFixed(2),
        elapsedMs.toFixed(1),
      ].join(','),
    );

    const tag = res.level.specialEvent === 'sunday_safari' ? ' [SUNDAY SAFARI 2x]' : '';
    console.log(
      `[generate-parks] #${formatParkNumber(res.level.parkNumber)} ${dayKey} (${res.profile.label})${tag} ` +
        `par=${res.level.par} dinos=${res.level.dinos.length} opt=${m.optimalCount} score=${res.score.toFixed(2)} ` +
        `attempt=${res.attempt} (${elapsedMs.toFixed(0)} ms)`,
    );
  }

  fs.mkdirSync(path.dirname(opts.outPath), { recursive: true });
  fs.writeFileSync(opts.outPath, `${JSON.stringify(bank)}\n`, 'utf8');

  fs.mkdirSync(path.dirname(opts.reportPath), { recursive: true });
  fs.writeFileSync(opts.reportPath, `${csvRows.join('\n')}\n`, 'utf8');

  const totalSec = ((performance.now() - startedAt) / 1000).toFixed(2);
  const sizeKb = (fs.statSync(opts.outPath).size / 1024).toFixed(1);
  console.log(
    `\n[generate-parks] Wrote ${opts.days} validated parks (${safariCount} Sunday Safari events) ` +
      `to ${path.relative(REPO_ROOT, opts.outPath)} (${sizeKb} KB) in ${totalSec}s.`,
  );
  console.log(`[generate-parks] Report saved to ${path.relative(REPO_ROOT, opts.reportPath)}.`);
}

main();
