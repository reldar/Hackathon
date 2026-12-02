import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { devvit } from '@devvit/start/vite';

export default defineConfig({
  plugins: [
    react(),
    devvit({
      // No source maps in the upload (client 1.2 MB, server 6.3 MB). Trade-off: minified stack traces
      // in `devvit logs`; set `sourcemap: true` here when debugging.
      server: { build: { sourcemap: false } },
      client: {
        build: {
          sourcemap: false,
          rollupOptions: {
            onwarn(warning, warn) {
              if (warning.code === 'MODULE_LEVEL_DIRECTIVE') return;
              warn(warning);
            },
          },
        },
      },
    }),
  ],
});

