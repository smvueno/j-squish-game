// Makes the site installable: manifest, icons from the approved fruit art, and a service worker that
// caches the app for offline play. Only for the normal build; the single-file build skips all of it.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { chromium } from 'playwright-core';
import type { Plugin } from 'vite';
import {
  checkPrecache,
  hashOf,
  listOfWorker,
  type PrecacheEntry,
  versionOf,
  workerSource,
} from './vite.worker';

const SITE = JSON.parse(readFileSync('site/site.json', 'utf8')) as { url: string };
const PLUM = '#241626';
const ICON_BG = '#ff4f8b';
const ICON_RAY = '#ff73a3';
const ICON_CHEEK = '#ff7f9a';

interface Cast {
  viewBox: [number, number, number, number];
  shared: string;
  fruits: Record<string, { base: string; faces: Record<string, string> }>;
}

/**
 * The watermelon with its white sticker edge and crown, in the art's own units (cast.json, fruit 200
 * wide): the sticker circle (centre 100,106, radius 76, edge 10.5) and the crown top at y 8. So the
 * whole character spans x 13.5 to 186.5 and y -2.5 to 192.5; its smallest enclosing circle has radius
 * 97.5 around (100, 95).
 */
const MARK = { cx: 100, cy: 95, r: 97.5, height: 195 };

function rays(size: number): string {
  const c = size / 2;
  const far = size * 1.5;
  const wedge = (i: number): string => {
    const a = (i * 30 * Math.PI) / 180;
    const b = ((i * 30 + 15) * Math.PI) / 180;
    const pt = (t: number) =>
      `${(c + far * Math.cos(t)).toFixed(1)} ${(c + far * Math.sin(t)).toFixed(1)}`;
    return `<path d="M${String(c)} ${String(c)} L${pt(a)} L${pt(b)} Z" fill="${ICON_RAY}"/>`;
  };
  return Array.from({ length: 12 }, (_, i) => wedge(i)).join('');
}

/**
 * The icon as SVG: the watermelon on a pink sunburst. `round` gives the rounded square. `fit` is how much
 * of the square the character takes: 'tall' = its height is 88% (6% air above and below), 'safe' = its
 * enclosing circle fills 80% of the square's width, so a circle mask of the Android safe zone keeps the
 * whole white edge.
 */
export function iconSvg(round: boolean, fit: 'tall' | 'safe'): string {
  const cast = JSON.parse(readFileSync('data/art/cast.json', 'utf8')) as Cast;
  const fruit = cast.fruits.watermelon;
  if (!fruit) throw new Error('No art for watermelon');
  const size = 512;
  const k = fit === 'tall' ? (size * 0.88) / MARK.height : (size * 0.39) / MARK.r;
  const tx = size / 2 - MARK.cx * k;
  const ty = size / 2 - MARK.cy * k;
  const n = String;
  // Flat sticker: no drop shadow under the white edge, so nothing blurs past the margin.
  const base = fruit.base.replace(' filter="url(#ds)"', '');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${n(size)}" height="${n(size)}" viewBox="0 0 ${n(size)} ${n(size)}" style="--cheek:${ICON_CHEEK}">` +
    `<rect width="${n(size)}" height="${n(size)}" rx="${round ? '112' : '0'}" fill="${ICON_BG}"/>` +
    `<clipPath id="card"><rect width="${n(size)}" height="${n(size)}" rx="${round ? '112' : '0'}"/></clipPath><g clip-path="url(#card)">${rays(size)}</g>` +
    `<defs>${cast.shared}</defs><g transform="translate(${tx.toFixed(2)} ${ty.toFixed(2)}) scale(${k.toFixed(4)})">${base}${fruit.faces.idle ?? ''}</g></svg>`
  );
}

const ICONS = [
  { file: 'icons/icon-192.png', size: 192, round: true, fit: 'tall' as const },
  { file: 'icons/icon-512.png', size: 512, round: true, fit: 'tall' as const },
  // Full square with the whole character inside the central 80%, for phones that crop icons to their own shape.
  { file: 'icons/icon-maskable-512.png', size: 512, round: false, fit: 'safe' as const },
  // No transparency: iOS rounds the square itself.
  { file: 'icons/apple-touch-icon.png', size: 180, round: false, fit: 'tall' as const },
];

async function renderPng(svg: string, size: number): Promise<Buffer> {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME ?? '/usr/bin/google-chrome',
    args: ['--no-sandbox'],
  });
  try {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    await page.setContent(
      `<body style="margin:0"><img style="display:block;width:${String(size)}px;height:${String(size)}px" src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}"></body>`,
    );
    return await page.screenshot({ type: 'png', omitBackground: true });
  } finally {
    await browser.close();
  }
}

export function pwa(): Plugin {
  const enabled = process.env.VITE_SINGLE !== '1';
  let icons = true;
  let outDir = 'dist';
  return {
    name: 'j-squish-pwa',
    apply: 'build',
    transformIndexHtml() {
      if (!enabled) return [];
      return [
        {
          tag: 'link',
          attrs: { rel: 'canonical', href: `${SITE.url}play/` },
          injectTo: 'head',
        },
        {
          tag: 'link',
          attrs: { rel: 'manifest', href: './manifest.webmanifest' },
          injectTo: 'head',
        },
        {
          tag: 'link',
          attrs: { rel: 'icon', type: 'image/svg+xml', href: './icons/icon.svg' },
          injectTo: 'head',
        },
        {
          tag: 'link',
          attrs: { rel: 'apple-touch-icon', href: './icons/apple-touch-icon.png' },
          injectTo: 'head',
        },
      ];
    },
    configResolved(config) {
      outDir = config.build.outDir;
    },
    generateBundle: {
      // After Vite has emitted the page, so the list holds it too.
      order: 'post',
      async handler(_, bundle) {
        if (!enabled) return;
        const emitted = new Map<string, string | Uint8Array>();
        const emit = (fileName: string, source: string | Uint8Array) => {
          emitted.set(fileName, source);
          this.emitFile({ type: 'asset', fileName, source });
        };
        emit('icons/icon.svg', iconSvg(true, 'tall'));
        for (const i of ICONS) {
          try {
            emit(i.file, await renderPng(iconSvg(i.round, i.fit), i.size));
          } catch (e) {
            icons = false;
            this.warn(`Icon ${i.file} not made (headless Chrome needed, set CHROME): ${String(e)}`);
          }
        }
        const png = (file: string, sizes: string, purpose: string) => ({
          src: file,
          sizes,
          type: 'image/png',
          purpose,
        });
        emit(
          'manifest.webmanifest',
          JSON.stringify(
            {
              name: 'J-SQUISH',
              short_name: 'J-SQUISH',
              description: 'Squish and merge fruit. A fruit merge game for your phone.',
              start_url: './',
              scope: './',
              display: 'standalone',
              orientation: 'portrait',
              theme_color: PLUM,
              background_color: PLUM,
              icons: icons
                ? [
                    png('icons/icon-192.png', '192x192', 'any'),
                    png('icons/icon-512.png', '512x512', 'any'),
                    png('icons/icon-maskable-512.png', '512x512', 'maskable'),
                  ]
                : [{ src: 'icons/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
            },
            null,
            2,
          ),
        );
        // Every file the game needs, with its content hash: the worker downloads all of them at install.
        const hashes = new Map<string, string>();
        for (const [name, item] of Object.entries(bundle)) {
          hashes.set(name, hashOf(item.type === 'chunk' ? item.code : item.source));
        }
        for (const [name, source] of emitted) hashes.set(name, hashOf(source));
        hashes.delete('sw.js');
        const list: PrecacheEntry[] = [...hashes];
        list.sort((x, y) => x[0].localeCompare(y[0]));
        emit('sw.js', workerSource(versionOf(list), list));
      },
    },
    closeBundle() {
      if (!enabled) return;
      const files = readDir(outDir).map((name) => ({
        name,
        content: readFileSync(join(outDir, name)),
      }));
      const sw = files.find((f) => f.name === 'sw.js');
      if (!sw) throw new Error('dist has no sw.js');
      const problems = checkPrecache(files, listOfWorker(sw.content.toString('utf8')));
      if (problems.length > 0) throw new Error(`Offline check failed:\n${problems.join('\n')}`);
    },
  };
}

function readDir(dir: string, root = dir): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? readDir(join(dir, e.name), root)
      : [relative(root, join(dir, e.name)).split('\\').join('/')],
  );
}
