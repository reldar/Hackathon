/**
 * Twig & Fang — Weekly Park Review CLI (`npm run preview-parks`)
 *
 * Prints an ASCII overview of 7 days from `src/server/bank/bank-v1.json` and writes
 * a self-contained HTML contact sheet for quick weekly human review.
 *
 * Usage:
 *   npm run preview-parks -- --week 2026-12-07
 *   npm run preview-parks -- --week 2026-11-30 --days 14 --out .devvit/preview-2w.html
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { dayKeyFromDate, shiftDayKey, weekdayFromDayKey } from '../src/shared/daily';
import { solveLevel } from '../src/shared/solver';
import {
  formatParkNumber,
  GRID_COLS,
  GRID_ROWS,
  type LevelDefinition,
  type TileType,
} from '../src/shared/types';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SCRIPT_DIR, '..');
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

const ASCII_TILE: Readonly<Record<TileType, string>> = {
  ground: '.',
  rock: '#',
  fern: 'f',
  twig: 't',
  start: 'S',
  backpack: 'B',
  helipad: 'H',
};

function parseArgs(argv: readonly string[]): {
  weekStart: string;
  days: number;
  bankPath: string;
  outPath: string;
} {
  const today = dayKeyFromDate(new Date());
  const wd = weekdayFromDayKey(today);
  let weekStart = shiftDayKey(today, -wd); // Monday of current UTC week
  let days = 7;
  let bankPath = path.join(REPO_ROOT, 'src/server/bank/bank-v1.json');
  let outPath = path.join(REPO_ROOT, '.devvit/preview-week.html');

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]!;
    const next = argv[i + 1];
    if (arg === '--week' && next) {
      weekStart = next;
      i += 1;
    } else if (arg === '--days' && next) {
      days = Math.max(1, Math.trunc(Number(next)));
      i += 1;
    } else if (arg === '--bank' && next) {
      bankPath = path.resolve(REPO_ROOT, next);
      i += 1;
    } else if (arg === '--out' && next) {
      outPath = path.resolve(REPO_ROOT, next);
      i += 1;
    }
  }

  return { weekStart, days, bankPath, outPath };
}

function renderAscii(level: LevelDefinition): string {
  const dinoAt = new Map<string, string>();
  for (const d of level.dinos) {
    const p0 = d.patrol[0]!;
    dinoAt.set(`${p0.x},${p0.y}`, d.kind === 'trex' ? 'R' : 'D');
  }
  const lines: string[] = [];
  for (let y = 0; y < GRID_ROWS; y += 1) {
    const row: string[] = [];
    for (let x = 0; x < GRID_COLS; x += 1) {
      row.push(dinoAt.get(`${x},${y}`) ?? ASCII_TILE[level.grid[y]![x]!]);
    }
    lines.push(row.join(' '));
  }
  return lines.join('\n');
}

function renderSvgBoard(level: LevelDefinition): string {
  const tile = 32;
  const size = tile * GRID_COLS;
  const cells: string[] = [];

  for (let y = 0; y < GRID_ROWS; y += 1) {
    for (let x = 0; x < GRID_COLS; x += 1) {
      const bg = (x + y) % 2 === 0 ? '#FBF6E9' : '#EEDFB8';
      cells.push(`<rect x="${x * tile}" y="${y * tile}" width="${tile}" height="${tile}" fill="${bg}" />`);
      const cell = level.grid[y]![x]!;
      const cx = x * tile + tile / 2;
      const cy = y * tile + tile / 2;
      if (cell === 'rock') {
        cells.push(`<rect x="${x * tile + 4}" y="${y * tile + 5}" width="${tile - 8}" height="${tile - 9}" rx="7" fill="#7C766B" stroke="#10291F" stroke-width="2" />`);
      } else if (cell === 'fern') {
        cells.push(`<circle cx="${cx}" cy="${cy}" r="10" fill="#4CAF6A" stroke="#10291F" stroke-width="2" />`);
      } else if (cell === 'twig') {
        cells.push(`<line x1="${x * tile + 7}" y1="${y * tile + 22}" x2="${x * tile + 25}" y2="${y * tile + 10}" stroke="#8A5A2E" stroke-width="3.5" stroke-linecap="round" />`);
      } else if (cell === 'start') {
        cells.push(`<circle cx="${cx}" cy="${cy}" r="10" fill="#FFFFFF" stroke="#10291F" stroke-width="2" /><text x="${cx}" y="${cy + 4}" text-anchor="middle" font-size="11" font-weight="800" fill="#10291F">S</text>`);
      } else if (cell === 'backpack') {
        cells.push(`<rect x="${x * tile + 7}" y="${y * tile + 6}" width="18" height="20" rx="5" fill="#2F80ED" stroke="#10291F" stroke-width="2" />`);
      } else if (cell === 'helipad') {
        cells.push(`<circle cx="${cx}" cy="${cy}" r="11" fill="#FF7A1A" stroke="#10291F" stroke-width="2" /><text x="${cx}" y="${cy + 4}" text-anchor="middle" font-size="12" font-weight="900" fill="#10291F">H</text>`);
      }
    }
  }

  for (const d of level.dinos) {
    if (d.patrol.length > 1) {
      const pts = [...d.patrol, d.patrol[0]!].map((p) => `${p.x * tile + tile / 2},${p.y * tile + tile / 2}`).join(' ');
      cells.push(`<polyline points="${pts}" fill="none" stroke="#10291F" stroke-width="1.5" stroke-dasharray="3 3" opacity="0.55" />`);
    }
    const p0 = d.patrol[0]!;
    const cx = p0.x * tile + tile / 2;
    const cy = p0.y * tile + tile / 2;
    const fill = d.kind === 'trex' ? '#D9653B' : '#3B7EA1';
    const glyph = d.kind === 'trex' ? 'R' : 'D';
    cells.push(`<circle cx="${cx}" cy="${cy}" r="11" fill="${fill}" stroke="#10291F" stroke-width="2" /><text x="${cx}" y="${cy + 4}" text-anchor="middle" font-size="11" font-weight="900" fill="#FFFFFF">${glyph}</text>`);
  }

  return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" style="border:2px solid #10291F;border-radius:10px;display:block">${cells.join('')}</svg>`;
}

function main(): void {
  const opts = parseArgs(process.argv.slice(2));
  if (!fs.existsSync(opts.bankPath)) {
    console.error(`[preview-parks] Bank not found at ${opts.bankPath}. Run \`npm run generate-parks\` first.`);
    process.exit(1);
  }
  const bank = JSON.parse(fs.readFileSync(opts.bankPath, 'utf8')) as Record<string, LevelDefinition>;
  const cards: string[] = [];

  for (let i = 0; i < opts.days; i += 1) {
    const dayKey = shiftDayKey(opts.weekStart, i);
    const level = bank[dayKey];
    if (!level) {
      console.log(`--- ${dayKey}: not in bank ---\n`);
      continue;
    }
    const solved = solveLevel(level);
    const pathStr = solved.solution ? solved.solution.join(' ') : 'UNSOLVABLE';
    const safariBadge =
      level.specialEvent === 'sunday_safari'
        ? '<span style="background:#F2B134;color:#10291F;border:2px solid #10291F;border-radius:999px;padding:1px 8px;font-size:11px;font-weight:800">Sunday Safari · 2x pts</span>'
        : '';

    console.log(
      `Park #${formatParkNumber(level.parkNumber)} · ${WEEKDAYS[level.weekday]} ${dayKey} · Par ${level.par}` +
        `${level.specialEvent === 'sunday_safari' ? ' · SUNDAY SAFARI (2x pts)' : ''}`,
    );
    console.log(`Dinos: ${level.dinos.map((d) => `${d.name}(${d.patrol.length})`).join(', ')}`);
    console.log(`Optimal (${solved.par ?? '-'}): ${pathStr}`);
    console.log(renderAscii(level));
    console.log('');

    cards.push(`
      <article style="background:#FFFFFF;border:2px solid #10291F;border-radius:14px;padding:12px;box-shadow:0 3px 0 #10291F;display:flex;flex-direction:column;gap:8px">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap">
          <strong style="font-size:15px">Park #${formatParkNumber(level.parkNumber)} · ${WEEKDAYS[level.weekday]} ${dayKey}</strong>
          ${safariBadge}
        </div>
        <div style="font-size:12px;color:#1F4D3A;font-weight:700">Par ${level.par} · Dinos: ${level.dinos.map((d) => `${d.name}(${d.patrol.length})`).join(', ')}</div>
        ${renderSvgBoard(level)}
        <code style="font-size:11px;background:#FBF6E9;padding:4px 6px;border-radius:6px;border:1px solid #E2CD98">${pathStr}</code>
      </article>
    `);
  }

  fs.mkdirSync(path.dirname(opts.outPath), { recursive: true });
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Twig &amp; Fang — Weekly Review (${opts.weekStart})</title></head>
<body style="margin:0;padding:20px;background:#EAF4EC;color:#10291F;font-family:system-ui,-apple-system,sans-serif">
  <h1 style="margin:0 0 6px">Twig &amp; Fang — Weekly Park Contact Sheet (${opts.weekStart})</h1>
  <p style="margin:0 0 16px;color:#1F4D3A;font-size:13px">S = Start · Blue = Backpack · Orange H = Helipad · Green = Fern · Brown = Twig · R = Big Rex · D = Dot. Reject any day in <code>src/server/bank/bank-reject.json</code> and re-run <code>npm run generate-parks</code>.</p>
  <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(284px,1fr));gap:16px">${cards.join('')}</div>
</body></html>`;
  fs.writeFileSync(opts.outPath, html, 'utf8');
  console.log(`[preview-parks] Contact sheet written to ${path.relative(REPO_ROOT, opts.outPath)}`);
}

main();
