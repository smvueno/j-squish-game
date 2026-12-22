import 'pixi.js/unsafe-eval';
import { Application, Container, Graphics, Sprite } from 'pixi.js';
import { spriteFrame, type BlockArt, type Cast } from '../art';
import type { BlockSkin, FeelTuning, FruitDef } from '../content';
import type { FruitState, Snapshot } from '../sim';
import { createBlockTextures } from './block-textures';
import { createFruitSprite, setBlock, setLook, setTurn, type FruitSprite } from './fruit-sprite';
import { createFxLayer, dotTexture } from './fx-layer';
import { computeLayout, toScreenX, toScreenY, toWorldX, toWorldY } from './layout';
import { drawGuide, drawJar, drawLine, type JarSpec } from './scene';
import { createTrail } from './trail';
import { buildTextures, destroyTextures, type TierTextures } from './textures';
import { drawWaiting } from './waiting';
import { ALPHA, COLOR, SIZE } from './tokens';
import type { Layout, RenderView } from './types';

/** The rock of a block hit too softly: how long, how fast, how far it leans and shifts (world units). */
const WOBBLE = { seconds: 0.55, rate: 34, lean: 0.2, shift: 0.07 };

export interface RendererConfig {
  /** Element the canvas fills. */
  host: HTMLElement;
  chain: readonly FruitDef[];
  cast: Cast;
  /** The blocks round trapped fruit, every look. */
  blocks: BlockArt;
  jar: JarSpec & { dropY: number };
  trail: FeelTuning['trail'];
  /** Game-over line, or null when the mode has none. */
  lineY: number | null;
  /** Height of the HUD above the jar, in CSS pixels. */
  hudHeight: () => number;
  /** Height of the bar under the jar (the power-up tray), in CSS pixels; 0 when there is none. */
  footHeight?: () => number;
}

export interface Renderer {
  /** Give the renderer the newest sim snapshot. The one before it is kept for interpolation. */
  push(snapshot: Snapshot): void;
  /** Draw between the last two pushed snapshots. alpha: 0 = older, 1 = newer. */
  draw(alpha: number, view: RenderView): void;
  /** Forget every fruit, for a new run. */
  reset(): void;
  /** A different jar (a level with a thinner one). Redraws and refits at once. */
  setJar(jar: RendererConfig['jar']): void;
  /** The look of this level's blocks (null = it has none); their pictures are made at once. */
  setBlocks(skin: BlockSkin | null): void;
  /** The block round this fruit rocks for a moment (it was hit too softly). */
  wobble(id: number): void;
  /** The colours behind the jar and inside it (#rrggbb): the world's backdrop. */
  setBackground(hex: string, jarHex: string): void;
  /** Fit the jar again, after the bar above it changed height. */
  refit(): void;
  /** Screen x (CSS pixels) to world x. */
  worldX(clientX: number): number;
  worldY(clientY: number): number;
  /** Where a world height is on the page, in CSS pixels from the top of the page. */
  screenY(worldY: number): number;
  /** Where a world x is on the page, in CSS pixels from the left of the page. */
  screenX(worldX: number): number;
  /** CSS pixels per world unit right now. */
  pixelsPerUnit(): number;
  destroy(): void;
}

const colorOf = (hex: string) => Number.parseInt(hex.replace('#', ''), 16);

/**
 * How much bigger the canvas is in the page's own pixels than on screen: above 1 when the whole UI is
 * zoomed out (see app/fit.ts). Pointer and rect values are on screen; layout and CSS are in page pixels.
 */
const zoomOf = (canvas: HTMLCanvasElement, rect: DOMRect) =>
  rect.width > 0 ? canvas.clientWidth / rect.width : 1;

/** Draws sim snapshots with PixiJS. It reads snapshots and a view; it never touches the sim. */
export async function createRenderer(
  canvas: HTMLCanvasElement,
  cfg: RendererConfig,
): Promise<Renderer> {
  const app = new Application();
  await app.init({
    canvas,
    resizeTo: cfg.host,
    background: COLOR.background,
    antialias: true,
    autoDensity: true,
    resolution: window.devicePixelRatio,
    preference: 'webgl',
    autoStart: false,
    sharedTicker: false,
  });

  const world = new Container();
  /** The combo counter, and above it a copy of the world's frame for the held fruit, never covered. */
  const hud = new Container();
  const front = new Container();
  const jarG = new Graphics();
  const lineG = new Graphics();
  const guideG = new Graphics();
  const trailLayer = new Container();
  const fruitLayer = new Container();
  /** Halos of fruits waiting for a partner, over the pile. */
  const haloG = new Graphics();
  let haloTime = 0;
  const ghostLayer = new Container();
  const fx = createFxLayer();
  const held = createFruitSprite(0, 0);
  world.addChild(jarG, lineG, guideG, trailLayer, fruitLayer, haloG, ghostLayer, fx.world);
  front.addChild(held.container);
  hud.addChild(fx.combo);
  app.stage.addChild(world, hud, front, fx.screen);

  const frameOf = (tier: number) => {
    const f = cfg.chain[tier];
    if (!f) throw new Error(`No fruit at tier ${String(tier)}`);
    return spriteFrame(cfg.cast, f.radius);
  };
  const anchor = frameOf(0);
  for (const s of [held.back, held.base, held.face, held.front])
    s.anchor.set(anchor.anchorX, anchor.anchorY);

  let jar = cfg.jar;
  let layout: Layout = computeLayout(1, 1, 0, jar);
  let textures: TierTextures[] = [];
  let texturePpu = 0;
  let building = false;
  const blocks = createBlockTextures(cfg.cast, cfg.blocks, cfg.chain);
  let blockSkin: BlockSkin | null = null;
  /** Seconds since each rocking block was hit. */
  const wobbles = new Map<number, number>();

  const dot = dotTexture();
  const live = new Map<number, FruitSprite>();
  const spare: FruitSprite[] = [];
  const ghostPool: FruitSprite[] = [];
  let cur: Snapshot | null = null;
  const prevById = new Map<number, FruitState>();
  const poseById = new Map<number, RenderView['poses'][number]>();
  const trail = createTrail(cfg.trail);
  const trailDots: Sprite[] = [];
  let guideKey = '';

  function placeSize(s: FruitSprite, tier: number, situation: keyof TierTextures['faces']) {
    const t = textures[tier];
    if (!t) return false;
    const fr = frameOf(tier);
    setLook(s, t, situation, fr.width * layout.ppu, fr.height * layout.ppu);
    return true;
  }

  async function rebuildTextures() {
    // Device pixels per world unit: a 3x phone gets 3x the pixels, so edges stay sharp.
    const wanted = layout.ppu * app.renderer.resolution;
    blocks.use(blockSkin, wanted);
    if (building || Math.abs(wanted - texturePpu) < texturePpu * 0.02) return;
    building = true;
    const made = await buildTextures(cfg.cast, cfg.chain, wanted);
    const old = textures;
    textures = made;
    texturePpu = wanted;
    building = false;
    destroyTextures(old);
    if (Math.abs(layout.ppu * app.renderer.resolution - texturePpu) >= texturePpu * 0.02) {
      await rebuildTextures();
    }
  }

  let jarInside: number = COLOR.jarInside;
  function relayout() {
    layout = computeLayout(
      app.screen.width,
      app.screen.height,
      cfg.hudHeight(),
      jar,
      cfg.footHeight?.() ?? 0,
    );
    drawJar(jarG, layout, jar, jarInside);
    if (cfg.lineY !== null) drawLine(lineG, layout, jar, cfg.lineY);
    guideKey = '';
  }
  app.renderer.on('resize', () => {
    relayout();
    // A resize keeps drawing with the old art until the new size is ready.
    void rebuildTextures();
  });
  relayout();
  await rebuildTextures();

  function acquire(): FruitSprite {
    const s = spare.pop() ?? createFruitSprite(anchor.anchorX, anchor.anchorY);
    fruitLayer.addChild(s.container);
    return s;
  }

  function release(s: FruitSprite) {
    fruitLayer.removeChild(s.container);
    spare.push(s);
  }

  function syncFruits(snap: Snapshot) {
    const present = new Set<number>();
    for (const f of snap.fruits) {
      present.add(f.id);
      if (!live.has(f.id)) live.set(f.id, acquire());
    }
    for (const [id, s] of live) {
      if (!present.has(id)) {
        release(s);
        live.delete(id);
      }
    }
  }

  function drawFruits(snap: Snapshot, alpha: number, view: RenderView) {
    poseById.clear();
    for (const p of view.poses) poseById.set(p.id, p);
    haloG.clear();
    haloTime += view.dt;
    for (const f of snap.fruits) {
      const s = live.get(f.id);
      const p = poseById.get(f.id);
      if (!s) continue;
      if (!p?.visible || view.hidden?.has(f.id) || !placeSize(s, f.tier, p.situation)) {
        s.container.visible = false;
        continue;
      }
      s.container.visible = true;
      const before = prevById.get(f.id) ?? f;
      const x = before.x + (f.x - before.x) * alpha;
      const y = before.y + (f.y - before.y) * alpha;
      const angle = before.angle + (f.angle - before.angle) * alpha;
      s.container.position.set(toScreenX(layout, x), toScreenY(layout, y));
      // Squash happens in a frame turned to the hit direction; the art turns back with the fruit.
      s.container.rotation = -p.axis;
      s.container.scale.set(p.along, p.across);
      setTurn(s, p.axis - angle, p.axis - angle * SIZE.faceFollow);
      // A block only rocks with the roll and never turns over: the castle stays a castle.
      let lean = p.axis - Math.sin(angle) * SIZE.blockLean;
      const age = wobbles.get(f.id);
      if (age !== undefined) {
        const rock = Math.sin(age * WOBBLE.rate) * Math.max(0, 1 - age / WOBBLE.seconds);
        lean += rock * WOBBLE.lean;
        s.container.x += rock * WOBBLE.shift * layout.ppu;
        if (age > WOBBLE.seconds) wobbles.delete(f.id);
        else wobbles.set(f.id, age + view.dt);
      }
      const block = f.trapped ? blocks.get(f.tier, f.trapped) : null;
      setBlock(s, block, blocks.fruitScale(), lean);
      if (f.tier === view.waitingTier) {
        const r = (cfg.chain[f.tier]?.radius ?? 0) * layout.ppu;
        drawWaiting(haloG, s.container.x, s.container.y, r, haloTime);
      }
    }
  }

  /** Fast fruits leave coloured points; resting ones leave none. */
  function drawTrail(snap: Snapshot, alpha: number, dt: number) {
    for (const f of snap.fruits) {
      const before = prevById.get(f.id);
      if (!before || f.sleeping) continue;
      const speed = Math.hypot(f.x - before.x, f.y - before.y) * 60;
      const def = cfg.chain[f.tier];
      if (!def) continue;
      trail.follow({
        x: before.x + (f.x - before.x) * alpha,
        y: before.y + (f.y - before.y) * alpha,
        radius: def.radius,
        color: colorOf(def.color),
        speed,
      });
    }
    trail.update(dt);
    while (trailDots.length < trail.count) {
      const d = new Sprite(dot);
      d.anchor.set(0.5);
      trailLayer.addChild(d);
      trailDots.push(d);
    }
    trailDots.forEach((d, i) => {
      d.visible = i < trail.count;
      if (i >= trail.count) return;
      d.position.set(toScreenX(layout, trail.x[i] ?? 0), toScreenY(layout, trail.y[i] ?? 0));
      d.width = d.height = (trail.size[i] ?? 0) * 2 * layout.ppu;
      d.tint = trail.color[i] ?? 0xffffff;
      d.alpha = trail.alpha[i] ?? 0;
    });
  }

  function drawGhosts(view: RenderView) {
    while (ghostPool.length < view.ghosts.length) {
      const g = createFruitSprite(anchor.anchorX, anchor.anchorY);
      ghostLayer.addChild(g.container);
      ghostPool.push(g);
    }
    ghostPool.forEach((g, i) => {
      const src = view.ghosts[i];
      g.container.visible = !!src && placeSize(g, src.tier, 'merge');
      if (!src) return;
      setTurn(g, 0, 0);
      g.container.position.set(toScreenX(layout, src.x), toScreenY(layout, src.y));
      g.container.scale.set(src.scale);
    });
  }

  function drawHeld(view: RenderView) {
    const a = view.aim;
    held.container.visible = !!a && a.scale > 0 && placeSize(held, a.tier, 'idle');
    if (a) {
      setTurn(held, 0, 0);
      const block = a.trapped > 0 ? blocks.get(a.tier, a.trapped) : null;
      setBlock(held, block, blocks.fruitScale(), 0);
      held.container.scale.set(a.scale);
      held.container.position.set(toScreenX(layout, a.x), toScreenY(layout, a.y));
      const last = a.path[a.path.length - 1];
      const key = `${a.x.toFixed(3)} ${a.y.toFixed(3)} ${String(a.path.length)} ${last?.x.toFixed(3) ?? ''} ${last?.y.toFixed(3) ?? ''}`;
      if (key !== guideKey) {
        drawGuide(guideG, layout, a, a.path);
        guideKey = key;
      }
    } else {
      guideG.clear();
      guideKey = '';
    }
  }

  return {
    push(snapshot) {
      prevById.clear();
      for (const f of cur?.fruits ?? []) prevById.set(f.id, f);
      cur = snapshot;
      syncFruits(snapshot);
    },
    draw(alpha, view) {
      if (!cur) return;
      const cam = view.fx.camera;
      // Zoom around the hit: that world point stays where it is on screen.
      const z = cam.zoom.scale;
      const zx = toScreenX(layout, cam.zoom.x);
      const zy = toScreenY(layout, cam.zoom.y);
      world.scale.set(z);
      world.position.set(
        zx * (1 - z) + cam.shake.x * layout.ppu,
        zy * (1 - z) - cam.shake.y * layout.ppu,
      );
      front.scale.copyFrom(world.scale);
      front.position.copyFrom(world.position);
      drawFruits(cur, alpha, view);
      drawTrail(cur, alpha, view.dt);
      drawGhosts(view);
      fx.draw(view.fx, layout, jar.height, cfg.lineY);
      drawHeld(view);
      lineG.alpha = cur.danger > 0 ? 0.6 + 0.4 * Math.sin(cur.tick * ALPHA.pulseRate) : ALPHA.line;
      app.render();
    },
    setJar(next) {
      jar = next;
      relayout();
    },
    wobble(id) {
      wobbles.set(id, 0);
    },
    setBlocks(skin) {
      blockSkin = skin;
      blocks.use(skin, layout.ppu * app.renderer.resolution);
    },
    refit: relayout,
    reset() {
      cur = null;
      trail.update(10);
      prevById.clear();
      wobbles.clear();
      for (const s of live.values()) release(s);
      live.clear();
    },
    worldY(clientY) {
      const rect = canvas.getBoundingClientRect();
      return toWorldY(layout, (clientY - rect.top) * zoomOf(canvas, rect));
    },
    screenY(y) {
      const rect = canvas.getBoundingClientRect();
      return rect.top * zoomOf(canvas, rect) + toScreenY(layout, y);
    },
    screenX(x) {
      const rect = canvas.getBoundingClientRect();
      return rect.left * zoomOf(canvas, rect) + toScreenX(layout, x);
    },
    setBackground(hex, jarHex) {
      app.renderer.background.color = colorOf(hex);
      jarInside = colorOf(jarHex);
      relayout();
    },
    pixelsPerUnit: () => layout.ppu,
    worldX(clientX) {
      const rect = canvas.getBoundingClientRect();
      return toWorldX(layout, (clientX - rect.left) * zoomOf(canvas, rect));
    },
    destroy() {
      destroyTextures(textures);
      blocks.destroy();
      app.destroy(false, { children: true });
    },
  };
}
