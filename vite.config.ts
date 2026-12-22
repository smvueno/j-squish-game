import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { privateLaunch } from './vite.launch';
import { pwa } from './vite.pwa';

const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };

// A relative base lets the site live in any folder of a static host.
export default defineConfig({
  base: './',
  build: { target: 'es2022' },
  define: { __APP_VERSION__: JSON.stringify(version) },
  plugins: [privateLaunch(), pwa()],
});
