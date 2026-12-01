/**
 * Shipped daily parks #001–#007 (M6 · R18–R19), Monday → Sunday difficulty curve.
 * Every file is solver-verified by `npm run validate-levels -- --require-levels`
 * (also run in `npm test`), which is why the JSON cast below is safe.
 */
import type { LevelDefinition } from '../types';
import park001 from './park-001.json';
import park002 from './park-002.json';
import park003 from './park-003.json';
import park004 from './park-004.json';
import park005 from './park-005.json';
import park006 from './park-006.json';
import park007 from './park-007.json';

export const LEVELS = [park001, park002, park003, park004, park005, park006, park007] as unknown as readonly LevelDefinition[];
