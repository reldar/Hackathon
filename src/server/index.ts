/**
 * Dino Dash — Devvit Web Server Entry (`src/server/index.ts`)
 *
 * Wires the real `@devvit/web/server` runtime (`context`, `reddit`, `redis`,
 * `createServer`, `getServerPort`) into `createApp` (`src/server/app.ts`)
 * and starts the `@hono/node-server` HTTP bridge.
 */

import { serve } from '@hono/node-server';
import {
  context,
  createServer,
  getServerPort,
  reddit,
  redis,
} from '@devvit/web/server';
import { LEVELS } from '../shared/levels';
import { createApp } from './app';

export { createApp } from './app';
export {
  DEFAULT_LEVELS,
  STARTER_PARK,
  STARTER_PARK_2,
  findLevelByParkNumber,
  getArchiveParks,
  selectDailyLevel,
} from './levels';

const app = createApp({
  redis,
  reddit,
  context,
  levels: LEVELS,
});

serve({
  fetch: app.fetch,
  createServer,
  port: getServerPort(),
});
