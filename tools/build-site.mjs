// Builds dist-site/: the landing page at the root, the installable game (the normal build) under play/.
import { execSync } from 'node:child_process';
import { copyFileSync, cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { chain, siteArt } from './site-art.mjs';

execSync('npm run build', { stdio: 'inherit' });

const vegText = JSON.parse(readFileSync('data/text/en.json', 'utf8')).powerup;
const { supportUrl } = JSON.parse(readFileSync('data/config/launch.json', 'utf8'));
const biggest = Math.max(...chain.map((f) => f.radius));

// One row of the colour-blind comparison: every fruit at the same size, in chain order.
const row = (suffix) =>
  chain
    .map(
      (f) =>
        `<li><img src="./assets/art/${f.id}${suffix}.svg" width="224" height="228" loading="lazy" alt="${f.name}" /></li>`,
    )
    .join('\n');

const values = {
  ...JSON.parse(readFileSync('site/site.json', 'utf8')),
  supportUrl,
  fruitNames: chain.map((f) => f.name).join(', '),
  // Each fruit is drawn as wide as it is in the jar, against the others.
  ladder: chain
    .map(
      (f) =>
        `<li><img src="./assets/art/${f.id}.svg" width="224" height="228" style="--size:${((f.radius / biggest) * 3.2).toFixed(2)}" alt="${f.name}" /></li>`,
    )
    .join('\n'),
  fullRow: row(''),
  deutanRow: row('-deutan'),
  veg: Object.entries(vegText)
    .filter(([, v]) => typeof v === 'object')
    .map(
      ([id, v]) =>
        `<li><img src="./assets/art/veg-${id}.svg" width="228" height="232" loading="lazy" alt="" /><p><b>${v.short}</b><br />${v.text.replace(/\.?$/, '.')}</p></li>`,
    )
    .join('\n'),
};

const fill = (file) =>
  readFileSync(file, 'utf8').replace(/\{\{(\w+)\}\}/g, (_, key) => {
    if (!values[key]) throw new Error(`${file}: nothing to fill "${key}" with`);
    return values[key];
  });

rmSync('dist-site', { recursive: true, force: true });
mkdirSync('dist-site');
cpSync('dist', 'dist-site/play', { recursive: true });
cpSync('site/assets', 'dist-site/assets', { recursive: true });
mkdirSync('dist-site/assets/art');
for (const [name, svg] of Object.entries(siteArt())) {
  writeFileSync(`dist-site/assets/art/${name}.svg`, svg);
}
for (const file of ['index.html', 'llms.txt', 'sitemap.xml']) {
  writeFileSync(`dist-site/${file}`, fill(`site/${file}`));
}
copyFileSync('site/root-sw.js', 'dist-site/sw.js');
writeFileSync('dist-site/.nojekyll', '');
console.log('dist-site/ ready');
