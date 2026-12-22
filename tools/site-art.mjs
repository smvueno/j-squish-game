// The game's own vector art as stand-alone SVG files, for the landing page and its pictures.
import { readFileSync } from 'node:fs';
import { simulateSvg } from './colour-vision.mjs';

const load = (name) => JSON.parse(readFileSync(`data/art/${name}.json`, 'utf8'));
const cast = load('cast');
const veg = load('veg');
const blocks = load('blocks').blocks;

export const chain = JSON.parse(readFileSync('data/fruits/chain.json', 'utf8')).chain;

const svg = (viewBox, shared, body) => {
  const box = Array.isArray(viewBox) ? viewBox : JSON.parse(viewBox);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${box[2]}" height="${box[3]}" viewBox="${box.join(' ')}"><defs>${shared}</defs>${body}</svg>`;
};

export function fruitSvg(id, face = 'idle') {
  const f = cast.fruits[id];
  return svg(cast.viewBox, cast.shared, f.base + f.faces[face]);
}

export function vegSvg(id) {
  const v = veg.veg[id];
  return svg(veg.viewBox, veg.shared, v.base + v.faces.idle);
}

/** A fruit trapped in a crate or a sandcastle, unhit. */
export function blockSvg(skin, fruitId) {
  const art = blocks[skin];
  const { back, front } = art.stages.at(-1);
  const { cx, cy } = cast.body;
  const f = cast.fruits[fruitId];
  const inside = `<g transform="translate(${cx} ${cy}) scale(${art.fruitScale}) translate(${-cx} ${-cy})">${f.base}${f.faces.idle}</g>`;
  return svg(cast.viewBox, cast.shared, back + inside + front);
}

/** File name to SVG text: every piece of art the landing page shows. */
export function siteArt() {
  const files = {};
  for (const f of chain) {
    files[f.id] = fruitSvg(f.id);
    // The same drawing as a red-green colour-blind player (deuteranopia) sees it.
    files[`${f.id}-deutan`] = simulateSvg(files[f.id], 'deutan');
  }
  files['watermelon-happy'] = fruitSvg('watermelon', 'merge');
  for (const id of Object.keys(veg.veg)) files[`veg-${id}`] = vegSvg(id);
  files.crate = blockSvg('crate', 'grape');
  files.sand = blockSvg('sand', 'lemon');
  return files;
}
