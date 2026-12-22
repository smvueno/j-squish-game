import { describe, expect, it } from 'vitest';
import { checkPrecache, hashOf, listOfWorker, versionOf, workerSource } from '../../vite.worker';

const page =
  '<script src="./assets/app-1.js"></script><link href="./assets/app-1.css"><link rel="manifest" href="./manifest.webmanifest">';
const manifest = JSON.stringify({ icons: [{ src: 'icons/a.png' }] });
const files = [
  { name: 'index.html', content: page },
  { name: 'assets/app-1.js', content: 'import("./lazy-2.js"); fetch("./sw.js")' },
  { name: 'assets/lazy-2.js', content: 'export const x = 1;' },
  { name: 'assets/app-1.css', content: 'a{background:url(./pic-3.png)}' },
  { name: 'assets/pic-3.png', content: 'png' },
  { name: 'manifest.webmanifest', content: manifest },
  { name: 'icons/a.png', content: 'icon' },
  { name: 'sw.js', content: 'worker' },
];
const listOf = (fs: typeof files) =>
  fs.filter((f) => f.name !== 'sw.js').map((f): [string, string] => [f.name, hashOf(f.content)]);

describe('precache check', () => {
  it('passes when the list is every built file and everything referred to is in it', () => {
    expect(checkPrecache(files, listOf(files))).toEqual([]);
  });

  it('fails when a built file is missing from the list', () => {
    const list = listOf(files).filter(([n]) => n !== 'assets/lazy-2.js');
    const problems = checkPrecache(files, list);
    expect(problems).toContain('assets/lazy-2.js is built but not in the precache list');
    expect(problems).toContain(
      'assets/app-1.js refers to assets/lazy-2.js, which is not precached',
    );
  });

  it('fails when the list names a file that is not built, or a hash is stale', () => {
    expect(checkPrecache(files, [...listOf(files), ['gone.js', 'x']])).toContain(
      'gone.js is in the precache list but not built',
    );
    const stale = listOf(files).map(([n, h]): [string, string] => [
      n,
      n === 'icons/a.png' ? 'old' : h,
    ]);
    expect(checkPrecache(files, stale)).toContain('icons/a.png differs from its hash in the list');
  });

  it('fails when the page refers to a file that is not built', () => {
    const more = [
      ...files,
      { name: 'index.html', content: page + '<img src="./missing.png">' },
    ].slice(1);
    const problems = checkPrecache(more, listOf(more));
    expect(problems).toContain('index.html refers to missing.png, which is not precached');
  });

  it('writes a worker whose list can be read back, with a version that changes with the content', () => {
    const list = listOf(files);
    expect(listOfWorker(workerSource(versionOf(list), list))).toEqual(list);
    const changed = list.map(([n, h]): [string, string] => [n, n === 'index.html' ? 'other' : h]);
    expect(versionOf(changed)).not.toBe(versionOf(list));
  });
});
