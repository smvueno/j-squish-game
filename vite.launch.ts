// The statistics target of an official build. data/config/launch.json ships empty (nothing is sent);
// when data/config/launch.private.json is there, a build takes its `stats` from it.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';

const file = (name: string) => fileURLToPath(new URL(`./data/config/${name}`, import.meta.url));
export const PRIVATE_LAUNCH = file('launch.private.json');

/** The launch settings as a build gets them: the public file, with the private values over it. */
export function launchFor(privateFile: string = PRIVATE_LAUNCH): Record<string, unknown> {
  const read = (path: string) => JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>;
  const open = read(file('launch.json'));
  if (!existsSync(privateFile)) return open;
  const own = read(privateFile);
  return { ...open, stats: { ...(open.stats as object), ...(own.stats as object) } };
}

/** Builds only: the dev server sends nothing. */
export function privateLaunch(privateFile: string = PRIVATE_LAUNCH): Plugin {
  return {
    name: 'private-launch',
    apply: 'build',
    load(id) {
      return id.endsWith('/data/config/launch.json')
        ? JSON.stringify(launchFor(privateFile))
        : null;
    },
  };
}
